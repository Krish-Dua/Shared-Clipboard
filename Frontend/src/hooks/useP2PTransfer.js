import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { socket } from '../socket';

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };
const MAX_BUF = 4 * 1024 * 1024;

function saveFile(chunks, name, type) {
  const url = URL.createObjectURL(new Blob(chunks, { type: type || 'application/octet-stream' }));
  chunks.length = 0;
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function sendChunks(dc, file, maxMsg) {
  const chunk = Math.min(maxMsg || 65536, 256 * 1024);
  for (let offset = 0; offset < file.size; ) {
    if (dc.bufferedAmount > MAX_BUF) await new Promise((r) => { dc.onbufferedamountlow = dc.onclose = r; });
    if (dc.readyState !== 'open') return;
    const buf = await file.slice(offset, offset + chunk).arrayBuffer();
    if (dc.readyState !== 'open') return;
    dc.send(buf);
    offset += buf.byteLength;
  }
  if (dc.readyState === 'open') dc.send(JSON.stringify({ type: 'EOF' }));
}

export function useP2PTransfer({ roomId, username, clipsRef, setClips }) {
  const [p2pProgress, setP2PProgress] = useState({});
  const files = useRef(new Map());
  const peers = useRef(new Map());
  const buffers = useRef(new Map());

  const cancel = (clipId) => {
    const chunks = buffers.current.get(clipId);
    if (chunks) { chunks.length = 0; buffers.current.delete(clipId); }
    files.current.delete(clipId);

    for (const [k, pc] of peers.current) {
      if (k === clipId || k.startsWith(`${clipId}-`)) {
        try { pc.close(); } catch {}
        peers.current.delete(k);
      }
    }

    setP2PProgress((prev) => {
      if (!['downloading', 'connecting'].includes(prev[clipId]?.status)) return prev;
      toast.warn('Download cancelled: Sender disconnected.', { toastId: `p2p-cancel-${clipId}` });
      const next = { ...prev };
      delete next[clipId];
      return next;
    });
  };

  useEffect(() => {
    if (!username) return;
    const ice = new Map();

    const makePeer = (clipId, targetSocketId) => {
      const pc = new RTCPeerConnection(ICE);
      pc.onicecandidate = ({ candidate }) =>
        candidate && socket.emit('p2p-signal', { targetSocketId, signalData: { candidate }, clipId });
      return pc;
    };

    const flushIce = async (pc, key) => {
      const list = ice.get(key);
      ice.delete(key);
      if (list) for (const c of list) await pc.addIceCandidate(c).catch(() => {});
    };

    const onRequest = async ({ clipId, senderName, requesterSocketId }) => {
      const file = senderName === username && files.current.get(clipId);
      if (!file) return;

      const key = `${clipId}-${requesterSocketId}`;
      try { peers.current.get(key)?.close(); } catch {}
      ice.delete(key);

      const pc = makePeer(clipId, requesterSocketId);
      peers.current.set(key, pc);

      const dc = pc.createDataChannel('fileTransfer');
      dc.binaryType = 'arraybuffer';
      dc.bufferedAmountLowThreshold = 1024 * 1024;
      dc.onopen = () => sendChunks(dc, file, pc.sctp?.maxMessageSize);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('p2p-signal', { targetSocketId: requesterSocketId, signalData: { sdp: offer }, clipId });
    };

    const onSignal = async ({ senderSocketId, signalData, clipId }) => {
      const key = `${clipId}-${senderSocketId}`;

      if (signalData.sdp?.type === 'offer') {
        try { peers.current.get(clipId)?.close(); } catch {}
        const pc = makePeer(clipId, senderSocketId);
        peers.current.set(clipId, pc);
        pc.oniceconnectionstatechange = () =>
          ['failed', 'closed'].includes(pc.iceConnectionState) && peers.current.get(clipId) === pc && cancel(clipId);

        const chunks = [];
        buffers.current.set(clipId, chunks);
        let bytes = 0;

        pc.ondatachannel = ({ channel: dc }) => {
          dc.binaryType = 'arraybuffer';
          dc.onmessage = ({ data }) => {
            const clip = clipsRef.current.find((c) => c.id === clipId);
            if (typeof data === 'string') {
              try {
                if (JSON.parse(data).type === 'EOF') {
                  const name = clip?.file?.name || 'downloaded-file';
                  saveFile(chunks, name, clip?.file?.mimeType);
                  buffers.current.delete(clipId);
                  setP2PProgress((p) => ({ ...p, [clipId]: { progress: 100, status: 'completed' } }));
                  toast.success(`"${name}" downloaded!`);
                  try { pc.close(); } catch {}
                  peers.current.delete(clipId);
                  return;
                }
              } catch {}
            }
            chunks.push(data);
            bytes += data.byteLength || 0;
            const progress = Math.min(99, Math.round((bytes / (clip?.file?.size || 1)) * 100));
            setP2PProgress((p) => ({ ...p, [clipId]: { progress, status: 'downloading' } }));
          };
        };

        await pc.setRemoteDescription(signalData.sdp);
        await flushIce(pc, key);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('p2p-signal', { targetSocketId: senderSocketId, signalData: { sdp: answer }, clipId });
        return;
      }

      const peer = peers.current.get(key) || peers.current.get(clipId);
      if (signalData.sdp && peer) {
        await peer.setRemoteDescription(signalData.sdp);
        await flushIce(peer, key);
      } else if (signalData.candidate) {
        if (peer?.remoteDescription) await peer.addIceCandidate(signalData.candidate).catch(() => {});
        else ice.set(key, [...(ice.get(key) || []), signalData.candidate]);
      }
    };

    const onDeleted = ({ clipId }) => cancel(clipId);

    socket.on('p2p-request-file', onRequest);
    socket.on('p2p-signal', onSignal);
    socket.on('clip-deleted', onDeleted);

    return () => {
      socket.off('p2p-request-file', onRequest);
      socket.off('p2p-signal', onSignal);
      socket.off('clip-deleted', onDeleted);
      peers.current.forEach((pc) => { try { pc.close(); } catch {} });
      peers.current.clear();
      files.current.clear();
      buffers.current.forEach((c) => { c.length = 0; });
      buffers.current.clear();
      setP2PProgress({});
    };
  }, [roomId, username]);

  const shareP2PFile = (file) => {
    const clipId = `p2p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    files.current.set(clipId, file);
    const clip = {
      id: clipId,
      sender: username,
      type: 'file',
      content: '',
      file: { name: file.name, size: file.size, mimeType: file.type || 'application/octet-stream', isP2P: true },
      createdAt: Date.now(),
    };
    setClips((prev) => [clip, ...prev]);
    socket.emit('send-clip', clip);
    toast.info(`"${file.name}" shared via P2P. Keep tab open.`);
  };

  const downloadP2PFile = (clip) => {
    setP2PProgress((prev) => ({ ...prev, [clip.id]: { progress: 0, status: 'connecting' } }));
    socket.emit('p2p-request-file', { clipId: clip.id, senderName: clip.sender });
  };

  return { p2pProgress, shareP2PFile, downloadP2PFile };
}

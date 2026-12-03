import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { socket } from '../socket';

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const CHUNK = 256 * 1024;
const MAX_BUF = 4 * 1024 * 1024;

function saveFile(chunks, name, type) {
  const blob = new Blob(chunks, { type: type || 'application/octet-stream' });
  chunks.length = 0;
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function sendChunks(dc, file) {
  for (let offset = 0; offset < file.size; ) {
    if (dc.bufferedAmount > MAX_BUF) await new Promise((r) => { dc.onbufferedamountlow = r; });
    if (dc.readyState !== 'open') return;
    const buf = await file.slice(offset, offset + CHUNK).arrayBuffer();
    dc.send(buf);
    offset += buf.byteLength;
  }
  if (dc.readyState === 'open') dc.send(JSON.stringify({ type: 'EOF' }));
}

export function useP2PTransfer({ roomId, username, clipsRef, setClips }) {
  const [p2pProgress, setP2PProgress] = useState({});
  const hostedFiles = useRef(new Map());
  const activePeers = useRef(new Map());
  const incomingChunks = useRef(new Map());

  const cancelTransfer = (clipId) => {
    const chunks = incomingChunks.current.get(clipId);
    if (chunks) {
      chunks.length = 0;
      incomingChunks.current.delete(clipId);
    }
    hostedFiles.current.delete(clipId);

    for (const [key, pc] of activePeers.current) {
      if (key === clipId || key.startsWith(`${clipId}-`)) {
        try { pc.close(); } catch {}
        activePeers.current.delete(key);
      }
    }

    setP2PProgress((prev) => {
      const s = prev[clipId]?.status;
      if (s !== 'downloading' && s !== 'connecting') return prev;
      toast.warn('Download cancelled: Sender disconnected.', { toastId: `p2p-cancel-${clipId}` });
      const next = { ...prev };
      delete next[clipId];
      return next;
    });
  };

  useEffect(() => {
    if (!username) return;

    const createPeer = (clipId, targetSocketId) => {
      const pc = new RTCPeerConnection(ICE);
      pc.onicecandidate = ({ candidate }) =>
        candidate && socket.emit('p2p-signal', { targetSocketId, signalData: { candidate }, clipId });
      return pc;
    };

    const onRequestFile = async ({ clipId, senderName, requesterSocketId }) => {
      const file = senderName === username && hostedFiles.current.get(clipId);
      if (!file) return;

      const pc = createPeer(clipId, requesterSocketId);
      activePeers.current.set(`${clipId}-${requesterSocketId}`, pc);

      const dc = pc.createDataChannel('fileTransfer');
      dc.binaryType = 'arraybuffer';
      dc.bufferedAmountLowThreshold = 1024 * 1024;
      dc.onopen = () => sendChunks(dc, file);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('p2p-signal', { targetSocketId: requesterSocketId, signalData: { sdp: offer }, clipId });
    };

    const onSignal = async ({ senderSocketId, signalData, clipId }) => {
      if (signalData.sdp?.type === 'offer') {
        const pc = createPeer(clipId, senderSocketId);
        activePeers.current.set(clipId, pc);
        pc.oniceconnectionstatechange = () =>
          ['disconnected', 'failed', 'closed'].includes(pc.iceConnectionState) && cancelTransfer(clipId);

        const chunks = [];
        incomingChunks.current.set(clipId, chunks);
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
                  incomingChunks.current.delete(clipId);
                  setP2PProgress((p) => ({ ...p, [clipId]: { progress: 100, status: 'completed' } }));
                  toast.success(`"${name}" downloaded!`);
                  try { pc.close(); } catch {}
                  activePeers.current.delete(clipId);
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

        await pc.setRemoteDescription(new RTCSessionDescription(signalData.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('p2p-signal', { targetSocketId: senderSocketId, signalData: { sdp: answer }, clipId });
        return;
      }

      const peer = activePeers.current.get(clipId) || activePeers.current.get(`${clipId}-${senderSocketId}`);
      if (!peer) return;
      if (signalData.sdp) await peer.setRemoteDescription(new RTCSessionDescription(signalData.sdp));
      if (signalData.candidate) await peer.addIceCandidate(new RTCIceCandidate(signalData.candidate)).catch(() => {});
    };

    const onClipDeleted = ({ clipId }) => cancelTransfer(clipId);

    socket.on('p2p-request-file', onRequestFile);
    socket.on('p2p-signal', onSignal);
    socket.on('clip-deleted', onClipDeleted);

    return () => {
      socket.off('p2p-request-file', onRequestFile);
      socket.off('p2p-signal', onSignal);
      socket.off('clip-deleted', onClipDeleted);
      activePeers.current.forEach((pc) => { try { pc.close(); } catch {} });
      activePeers.current.clear();
      hostedFiles.current.clear();
      incomingChunks.current.forEach((c) => { c.length = 0; });
      incomingChunks.current.clear();
      setP2PProgress({});
    };
  }, [roomId, username]);

  const shareP2PFile = (file) => {
    const clipId = `p2p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    hostedFiles.current.set(clipId, file);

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

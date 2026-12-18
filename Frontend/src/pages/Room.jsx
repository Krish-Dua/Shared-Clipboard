import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { socket } from '../socket';
import UsernameModal from '../components/UsernameModal';
import { useP2PTransfer } from '../hooks/useP2PTransfer';
import { QRCodeSVG } from 'qrcode.react';
import { 
  Clipboard, 
  ClipboardPaste,
  Paperclip,
  Download,
  FileText,
  Moon, 
  Sun,
  Copy, 
  Check, 
  Send, 
  LogOut, 
  Link as LinkIcon, 
  Share2,
  ExternalLink,
  QrCodeIcon,
  X,
  ChevronDown,
  BellOff,
  Bell,
  UploadCloud,
  Trash2,
  Loader2,
  Crown,
  UserX,
  Lock,
  Unlock,
} from 'lucide-react';

const COLORS = [
  'bg-indigo-500', 'bg-emerald-500', 'bg-violet-500', 'bg-amber-500',
  'bg-rose-500',   'bg-cyan-500',    'bg-teal-500',   'bg-blue-500'
];

const getSenderColor = (name = '') => {
  let sum = 0;
  for (let i = 0; i < name.length; i++) {
    sum += name.charCodeAt(i);
  }
  return COLORS[sum % COLORS.length];
};

const detectContentType = (content) => {
  const trimmed = content.trim();
  if (/^(http|https):\/\/[^ "]+$/.test(trimmed)) return 'link';
  if (
    trimmed.includes('const ') || 
    trimmed.includes('function') || 
    trimmed.includes('{') || 
    trimmed.includes('=>') || 
    trimmed.includes('import ') || 
    trimmed.includes('export ') ||
    trimmed.includes('npm ') ||
    trimmed.includes('git ')
  ) {
    return 'code';
  }
  return 'text';
};

const formatFileSize = (bytes) => {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
};

const notificationAudio = typeof window !== 'undefined' ? new Audio('/notification-tone.mp3') : null;
const userConnectAudio = typeof window !== 'undefined' ? new Audio('/userConnect.mp3') : null;
const userDisconnectAudio = typeof window !== 'undefined' ? new Audio('/userDisconnect.mp3') : null;

export default function Room({ username, setUsername }) {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const [clips, setClips] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newContent, setNewContent] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [usersOnline, setUsersOnline] = useState([]);
  const [copiedRoomLink, setCopiedRoomLink] = useState(false);
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "light");
  const [isQrCodeOpen, setIsQrCodeOpen] = useState(false);
  const [isNotificationsMuted, setIsNotificationsMuted] = useState(false);
  const [showUsers, setShowUsers] = useState(false);
  const isMutedRef = useRef(false);
  isMutedRef.current = isNotificationsMuted;
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isInputExpanded, setIsInputExpanded] = useState(false);
  const dragCounter = useRef(0);

  const [isRoomCreator, setIsRoomCreator] = useState(false);
  const [currentSocketId, setCurrentSocketId] = useState(socket.id || null);
  const [isRoomLocked, setIsRoomLocked] = useState(false);
  const [isWaitingApproval, setIsWaitingApproval] = useState(false);
  const [knockRequests, setKnockRequests] = useState([]);
  const clipsRef = useRef([]);
  clipsRef.current = clips;
  const { p2pProgress, shareP2PFile, downloadP2PFile } = useP2PTransfer({
    roomId,
    username,
    clipsRef,
    setClips,
  });

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
    if (!newContent || (newContent.length < 35 && !newContent.includes('\n'))) {
      setIsInputExpanded(false);
    } else if (newContent.includes('\n') || el.scrollHeight > 48) {
      setIsInputExpanded(true);
    }
  }, [newContent, isInputExpanded]);

  if (theme === "dark") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }

  const handleSaveUsername = (clean) => {
    setUsername(clean);
    localStorage.setItem("username", clean);
  };

  const getMemberKey = () => {
    const storageKey = `room_member_${roomId}`;
    let key = localStorage.getItem(storageKey);
    if (!key) {
      key = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `mem_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      localStorage.setItem(storageKey, key);
    }
    return key;
  };

  const playSound = (audio) => {
    try {
      if (audio && !isMutedRef.current) {
        audio.currentTime = 0;
        audio.volume = 1.0;
        audio.play().catch(() => {});
      }
    } catch (err) {
      console.error(err);
    }
  };

  const playNotificationSound = () => {
    playSound(notificationAudio);
  };

  const handlePaste = (event) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    const pastedFiles = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].kind === 'file') {
        const file = items[i].getAsFile();
        if (file) pastedFiles.push(file);
      }
    }
    if (pastedFiles.length > 0) {
      event.preventDefault();
      processFiles(pastedFiles);
    }
  };

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!username) return; 

    const handleConnect = () => {
      console.log("Connected / Reconnected:", socket.id);
      setCurrentSocketId(socket.id);
      const creatorKey = localStorage.getItem(`room_creator_${roomId}`);
      const memberKey = getMemberKey();
      socket.emit("join-room", { roomId, username, creatorKey, memberKey });
    };

    socket.connect();
    socket.on("connect", handleConnect);
    if (socket.connected) {
      handleConnect();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (!socket.connected) {
          socket.connect();
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    socket.on("room-users-count", (onlineUsers) => {
      setUsersOnline((prev) => {
        if (prev.length > 0) {
          if (onlineUsers.length > prev.length) {
            playSound(userConnectAudio);
          } else if (onlineUsers.length < prev.length) {
            playSound(userDisconnectAudio);
          }
        }
        return onlineUsers;
      });
    });

    socket.on("get-clips", (clips) => {
      setClips(clips);
      setIsLoading(false);
    });

    socket.on("receive-clip", (clip) => {
      setClips((prev) => {
        const index = prev.findIndex((c) => c.id === clip.id);
        if (index !== -1) {
          if (prev[index].file?.dataUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(prev[index].file.dataUrl);
          }
          const updated = [...prev];
          updated[index] = clip;
          return updated;
        }
        return [clip, ...prev].slice(0, 100);
      });

      if (!isMutedRef.current && clip.sender !== username) {
        playNotificationSound();
      }
    });

    socket.on("room-creator-status", ({ isCreator }) => {
      setIsRoomCreator(isCreator);
      if (!isCreator) {
        localStorage.removeItem(`room_creator_${roomId}`);
      }
    });

    socket.on("room-lock-status", ({ isLocked }) => {
      setIsRoomLocked(Boolean(isLocked));
    });

    socket.on("room-locked-waiting", () => {
      setIsWaitingApproval(true);
      setIsLoading(false);
    });

    socket.on("knock-approved", () => {
      setIsWaitingApproval(false);
      setIsLoading(false);
      toast.success("Host admitted you to the room!");
    });

    socket.on("knock-denied", ({ message }) => {
      setIsWaitingApproval(false);
      localStorage.removeItem(`room_member_${roomId}`);
      toast.error(message || "The host declined your request to join.");
      navigate('/');
    });

    socket.on("knock-request", ({ socketId: requesterId, username: requesterName, memberKey: requesterMemberKey, isNew }) => {
      setKnockRequests((prev) => {
        const key = requesterMemberKey || requesterId;
        const filtered = prev.filter((r) => (r.memberKey || r.socketId) !== key);
        return [
          ...filtered,
          { socketId: requesterId, username: requesterName, memberKey: requesterMemberKey },
        ];
      });
      setShowUsers(true);
      if (isNew) {
        playNotificationSound();
      }
    });

    socket.on("knock-canceled", ({ socketId: canceledId, memberKey: canceledMemberKey }) => {
      setKnockRequests((prev) =>
        prev.filter((r) => {
          if (canceledMemberKey && r.memberKey === canceledMemberKey) return false;
          if (canceledId && r.socketId === canceledId) return false;
          return true;
        })
      );
    });

    socket.on("clip-deleted", ({ clipId }) => {
      setClips((prev) => prev.filter((c) => c.id !== clipId));
    });

    socket.on("room-not-found", ({ message }) => {
      localStorage.removeItem(`room_creator_${roomId}`);
      localStorage.removeItem(`room_member_${roomId}`);
      toast.error(message || `Room #${roomId} does not exist or has expired.`, {
        toastId: 'room-not-found',
        position: "top-right",
        autoClose: 2000,
        hideProgressBar: true,
        closeOnClick: true,
        pauseOnHover: false,
        draggable: false,
      });
      navigate('/');
    });

    socket.on("username-taken", ({ message }) => {
      toast.error(message || "This username is already taken in the room.", {
        toastId: 'username-taken',
        position: "top-right",
        autoClose: 3500,
        hideProgressBar: true,
        closeOnClick: true,
        pauseOnHover: false,
        draggable: false,
      });
      setUsername("");
      localStorage.removeItem("username");
    });

    socket.on("kicked-from-room", ({ message }) => {
      localStorage.removeItem(`room_member_${roomId}`);
      toast.error(message || "You have been kicked from this room.", {
        toastId: 'kicked-from-room',
        position: "top-right",
        autoClose: 3500,
        hideProgressBar: true,
        closeOnClick: true,
        pauseOnHover: false,
        draggable: false,
      });
      navigate('/');
    });

    window.addEventListener("paste", handlePaste);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      socket.off("connect", handleConnect);
      socket.off("username-taken");
      socket.off("room-creator-status");
      socket.off("room-lock-status");
      socket.off("room-locked-waiting");
      socket.off("knock-approved");
      socket.off("knock-denied");
      socket.off("knock-request");
      socket.off("knock-canceled");
      socket.off("room-users-count");
      socket.off("get-clips");
      socket.off("receive-clip");
      socket.off("clip-deleted");
      socket.off("room-not-found");
      socket.off("kicked-from-room");
      window.removeEventListener("paste", handlePaste);
      socket.disconnect();
    };
  }, [roomId, username, navigate]);

  const handleToggleLock = () => {
    const creatorKey = localStorage.getItem(`room_creator_${roomId}`);
    socket.emit("toggle-lock-room", { creatorKey });
  };

  const handleApproveKnock = (targetSocketId, memberKey) => {
    const creatorKey = localStorage.getItem(`room_creator_${roomId}`);
    socket.emit("approve-knock", { targetSocketId, memberKey, creatorKey });
    setKnockRequests((prev) =>
      prev.filter((r) => (memberKey ? r.memberKey !== memberKey : r.socketId !== targetSocketId))
    );
  };

  const handleDenyKnock = (targetSocketId, memberKey) => {
    const creatorKey = localStorage.getItem(`room_creator_${roomId}`);
    socket.emit("deny-knock", { targetSocketId, memberKey, creatorKey });
    setKnockRequests((prev) =>
      prev.filter((r) => (memberKey ? r.memberKey !== memberKey : r.socketId !== targetSocketId))
    );
  };

  const handleKickUser = (targetSocketId, targetName) => {
    if (!window.confirm(`Kick "${targetName}" from the room?`)) return;
    const creatorKey = localStorage.getItem(`room_creator_${roomId}`);
    socket.emit("kick-user", { targetSocketId, creatorKey });
    toast.info(`Kicked ${targetName}`);
  };

  const handleDeleteClip = (clipId) => {
    const creatorKey = localStorage.getItem(`room_creator_${roomId}`);
    socket.emit("delete-clip", { clipId, creatorKey });
  };

  const handleCopy = (id, text) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCopyRoomLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedRoomLink(true);
    setTimeout(() => setCopiedRoomLink(false), 2000);
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setNewContent((prev) => (prev ? `${prev}\n${text}` : text));
        textareaRef.current?.focus();
      } else {
        toast.info("Clipboard is empty.", {
          autoClose: 1500,
          hideProgressBar: true,
        });
      }
    } catch (err) {
      console.error("Failed to read clipboard:", err);
      toast.error("Permission to access clipboard was denied.", {
        autoClose: 2000,
        hideProgressBar: true,
      });
    }
  };

  const handlePaperclipClick = () => {
    if (!username) return;
    fileInputRef.current?.click();
  };

  function processFiles(files) {
    if (!username) return;
    const MAX_SERVER_SIZE = 500 * 1024 * 1024; // 500 MB server limit
    const MAX_BROWSER_SIZE = 2 * 1024 * 1024 * 1024; // 2 GB browser memory limit

    files.forEach((file) => {
      if (file.size > MAX_BROWSER_SIZE) {
        toast.error(`"${file.name}" exceeds 2GB browser limit.`);
        return;
      }

      if (file.size > MAX_SERVER_SIZE) {
        shareP2PFile(file);
        return;
      }

      const clipId = `clip-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      const isMedia = isImage || isVideo;
      const previewUrl = isMedia ? URL.createObjectURL(file) : null;

      setClips((prev) => [
        {
          id: clipId,
          sender: username,
          type: isImage ? 'image' : isVideo ? 'video' : 'file',
          content: '',
          file: {
            name: file.name,
            size: file.size,
            mimeType: file.type || 'application/octet-stream',
            dataUrl: previewUrl,
          },
          createdAt: Date.now(),
          isUploading: true,
          progress: 0,
        },
        ...prev,
      ]);

      const formData = new FormData();
      formData.append('file', file);

      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/api/upload?roomId=${encodeURIComponent(roomId)}`);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const progress = Math.round((e.loaded / e.total) * 100);
          setClips((prev) =>
            prev.map((c) => (c.id === clipId ? { ...c, progress } : c))
          );
        }
      };

      xhr.onload = () => {
        if (xhr.status === 200) {
          try {
            const data = JSON.parse(xhr.responseText);
            setClips((prev) =>
              prev.map((c) => (c.id === clipId ? { ...c, progress: 100 } : c))
            );

            socket.emit("send-clip", {
              id: clipId,
              sender: username,
              type: isImage ? 'image' : isVideo ? 'video' : 'file',
              content: '',
              file: {
                name: file.name,
                size: file.size,
                mimeType: file.type || 'application/octet-stream',
                dataUrl: data.fileUrl,
              },
              createdAt: Date.now(),
            });
          } catch (err) {
            toast.error(`Failed to process upload response for "${file.name}"`);
            if (previewUrl) URL.revokeObjectURL(previewUrl);
            setClips((prev) => prev.filter((c) => c.id !== clipId));
          }
        } else {
          try {
            const errRes = JSON.parse(xhr.responseText);
            toast.error(errRes.message || `Failed to upload "${file.name}"`);
          } catch {
            toast.error(`Failed to upload "${file.name}"`);
          }
          if (previewUrl) URL.revokeObjectURL(previewUrl);
          setClips((prev) => prev.filter((c) => c.id !== clipId));
        }
      };

      xhr.onerror = () => {
        toast.error(`Network error uploading "${file.name}"`);
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setClips((prev) => prev.filter((c) => c.id !== clipId));
      };

      xhr.send(formData);
    });
  }

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    processFiles(files);
    e.target.value = '';
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!username) return;
    dragCounter.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!username) return;
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      setIsDragging(false);
      dragCounter.current = 0;
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounter.current = 0;
    if (!username) return;

    const droppedFiles = Array.from(e.dataTransfer.files || []);
    if (droppedFiles.length > 0) {
      processFiles(droppedFiles);
    }
  };

  const handlePostClip = (e) => {
    e.preventDefault();
    if (!username) return;
    if (!newContent.trim()) return;

    const newClip = {
      id: `clip-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      sender: username,
      content: newContent.trim(),
      createdAt: Date.now()
    };

    socket.emit("send-clip", newClip);
    setNewContent('');
  };

  return (
    <div 
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className="h-dvh overflow-hidden bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body flex flex-col transition-colors duration-200 relative"
    >
      <UsernameModal 
        isOpen={!username} 
        username="" 
        onSave={handleSaveUsername} 
        onClose={() => navigate('/')} 
      />

      {isDragging && (
        <div className="fixed inset-0 z-50 bg-dark-surface-container-lowest/75 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-none transition-all">
          <div className="w-full max-w-md bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 border-2 border-dashed border-light-primary dark:border-dark-primary rounded-xl p-8 sm:p-10 shadow-2xl flex flex-col items-center justify-center text-center gap-4">
            <div className="w-16 h-16 rounded-xl bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center animate-bounce shadow-sm">
              <UploadCloud className="w-8 h-8" />
            </div>
            <div>
              <h3 className="font-headline text-lg sm:text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
                Drop files anywhere to share
              </h3>
              <p className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                Images, documents, or PDFs up to 500MB each
              </p>
            </div>
          </div>
        </div>
      )}

      {isQrCodeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-xs sm:max-w-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-xl border border-light-outline-variant dark:border-dark-outline-variant p-6 shadow-xl relative">
            <X onClick={() => setIsQrCodeOpen(false)} className="absolute cursor-pointer top-3 right-3 w-5 h-5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface" />
            <p className="mt-4 mb-2 text-center font-headline font-semibold text-light-on-surface dark:text-dark-on-surface">Scan the QR code to join the room</p>
            <div className="mt-4 mb-4 flex items-center justify-center"> 
              <div className="bg-white p-3 rounded-lg">
                <QRCodeSVG value={window.location.href} size={220} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Waiting Room Modal (when room is locked) */}
      {isWaitingApproval && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-dark-surface-container-lowest/85 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-xl p-6 sm:p-8 border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl text-center space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-14 h-14 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center animate-pulse">
              <Lock className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-headline text-base sm:text-lg font-bold text-light-on-surface dark:text-dark-on-surface">
                Room is Locked
              </h3>
              <p className="font-body text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1.5 leading-relaxed">
                Waiting for the host to admit you into <span className="font-mono font-semibold text-light-primary dark:text-dark-primary">#{roomId}</span>...
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                socket.emit("cancel-knock", { roomId, memberKey: getMemberKey() });
                navigate('/');
              }}
              className="px-4 py-2 text-xs font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container rounded-full transition cursor-pointer"
            >
              Cancel and Leave
            </button>
          </div>
        </div>
      )}

      <div className={`flex-1 min-h-0 flex flex-col transition-all duration-200 ${!username || isWaitingApproval ? 'pointer-events-none select-none blur-xs opacity-50' : ''}`}>
        <header className="shrink-0 relative z-40 w-full border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface/90 dark:bg-dark-surface/90 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-0 sm:h-14 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
            <div className="flex items-center justify-between sm:justify-start gap-2 sm:gap-3 shrink min-w-0 w-full sm:w-auto">
              <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
                <span className="flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface font-headline font-bold tracking-tight shrink-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
                    <Clipboard className="w-4 h-4" />
                  </div>
                  <span className="hidden md:inline text-base font-semibold">Shared Clipboard</span>
                </span>

                <span className="hidden sm:inline text-light-outline-variant dark:text-dark-outline-variant">/</span>

                <div className="flex items-center gap-1 sm:gap-1.5 bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant px-2 sm:px-2.5 py-1 rounded-full shrink-0">
                  <span className="text-xs font-mono font-semibold text-light-primary dark:text-dark-primary truncate max-w-24 sm:max-w-none">
                    #{roomId}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyRoomLink}
                    className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface p-0.5 rounded-full transition cursor-pointer shrink-0"
                    title="Copy Room Link"
                  >
                    {copiedRoomLink ? <Check className="w-3.5 h-3.5 text-accent" /> : <Share2 className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsQrCodeOpen(true)}
                  className="p-1.5 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container rounded-full transition cursor-pointer shrink-0"
                  title="Show QR Code"
                >
                  <QrCodeIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="flex select-none items-center flex-col relative shrink-0">
                <div 
                  onClick={() => setShowUsers(!showUsers)} 
                  className={`cursor-pointer flex items-center gap-1 sm:gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition ${
                    knockRequests.length > 0 && isRoomCreator
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-600 dark:text-amber-400 shadow-xs'
                      : 'text-light-on-secondary-container dark:text-dark-on-secondary-container bg-light-secondary-container dark:bg-dark-secondary-container border-light-outline-variant dark:border-dark-outline-variant'
                  }`}
                  title="Click to view online users"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${knockRequests.length > 0 && isRoomCreator ? 'bg-amber-500 animate-ping' : 'bg-light-primary dark:bg-dark-primary animate-pulse'}`} />
                  <span>{usersOnline.length} <span className="hidden sm:inline">Online</span></span>
                  {knockRequests.length > 0 && isRoomCreator && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white font-bold text-[10px] leading-none animate-pulse">
                      {knockRequests.length} waiting
                    </span>
                  )}
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showUsers ? 'rotate-180' : ''}`} />
                </div>
                {showUsers && (
                  <div className="absolute top-9 right-0 sm:right-auto sm:left-0 w-72 max-w-[calc(100vw-1.5rem)] bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl shadow-xl p-1.5 max-h-72 overflow-y-auto sleek-scrollbar space-y-1 z-50">
                    {/* Knock Requests Section for Host */}
                    {knockRequests.length > 0 && isRoomCreator && (
                      <div className="border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 pb-1.5 mb-1.5 space-y-1">
                        <div className="px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase text-amber-600 dark:text-amber-400 flex items-center justify-between">
                          <span>Requests to Join</span>
                          <span className="text-[10px] font-normal normal-case text-amber-500">
                            {knockRequests.length} pending
                          </span>
                        </div>
                        {knockRequests.map((req) => (
                          <div
                            key={req.memberKey || req.socketId}
                            className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200/60 dark:border-amber-800/40"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-6 h-6 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center font-bold text-[10px] shrink-0">
                                {req.username.charAt(0).toUpperCase()}
                              </div>
                              <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                                {req.username}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleDenyKnock(req.socketId, req.memberKey)}
                                className="px-2 py-0.5 text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container rounded-full transition cursor-pointer"
                              >
                                Deny
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApproveKnock(req.socketId, req.memberKey)}
                                className="px-2.5 py-0.5 text-[11px] font-semibold bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:opacity-90 active:scale-95 rounded-full transition cursor-pointer"
                              >
                                Admit
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {usersOnline.map((userItem, index) => {
                      const userObj = typeof userItem === 'string'
                        ? { socketId: '', username: userItem, isAdmin: false }
                        : userItem;
                      const name = userObj.username || 'Unknown';
                      const isMe = userObj.socketId ? userObj.socketId === currentSocketId : name === username;
                      const isAdmin = Boolean(userObj.isAdmin);
                      const canKick = isRoomCreator && !isMe && !isAdmin;

                      return (
                        <div 
                          key={userObj.socketId || index} 
                          className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition group"
                        >
                          <div className={`w-6 h-6 rounded-full ${getSenderColor(name)} text-white flex items-center justify-center font-bold text-[10px] shrink-0`}>
                            {(name).charAt(0).toUpperCase()}
                          </div>
                          <div className="flex items-center justify-between min-w-0 flex-1 gap-1.5">
                            <span className="text-xs font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                              {name}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {isAdmin && (
                                <span className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded-full border border-amber-200/40 dark:border-amber-800/40" title="Room Admin">
                                  <Crown className="w-2.5 h-2.5 text-amber-500" />
                                  Admin
                                </span>
                              )}
                              {isMe && (
                                <span className="text-[10px] font-semibold text-light-on-secondary-container dark:text-dark-on-secondary-container bg-light-secondary-container dark:bg-dark-secondary-container px-1.5 py-0.5 rounded-full">
                                  You
                                </span>
                              )}
                              {canKick && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleKickUser(userObj.socketId, name);
                                  }}
                                  className="p-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-full transition cursor-pointer"
                                  title={`Kick ${name}`}
                                >
                                  <UserX className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 w-full sm:w-auto pt-1.5 sm:pt-0 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 sm:border-0 shrink-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* Admin Lock / Unlock Room Button */}
                {isRoomCreator && (
                  <button
                    type="button"
                    onClick={handleToggleLock}
                    className={`p-1.5 sm:p-2 rounded-full border transition cursor-pointer shrink-0 flex items-center justify-center ${
                      isRoomLocked
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-600 dark:text-amber-400'
                        : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant'
                    }`}
                    title={isRoomLocked ? "Room is Locked (New users must ask to join). Click to Unlock" : "Room is Open. Click to Lock"}
                  >
                    {isRoomLocked ? <Lock className="w-4 h-4 text-amber-500" /> : <Unlock className="w-4 h-4" />}
                  </button>
                )}

                <button 
                  type="button"
                  className="p-1.5 sm:p-2 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant transition cursor-pointer"
                  title={isNotificationsMuted ? "Unmute Notifications" : "Mute Notifications"}
                  onClick={() => setIsNotificationsMuted(!isNotificationsMuted)}
                >
                  {isNotificationsMuted ? <BellOff className="w-4 h-4 text-amber-500" /> : <Bell className="w-4 h-4" />}
                </button>

                <button 
                  type="button"
                  className="p-1.5 sm:p-2 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant transition cursor-pointer"
                  title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                  onClick={() => {
                    if (theme === "dark") {
                      setTheme("light");
                      localStorage.setItem("theme", "light");
                    } else {
                      setTheme("dark");
                      localStorage.setItem("theme", "dark");
                    }
                  }}
                >
                  {theme === "dark" ? <Sun className="w-4 h-4 text-dark-primary" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="inline-flex items-center gap-1.5 sm:gap-2 pl-1 pr-2.5 py-0.5 sm:py-1 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant" title={`Logged in as ${username}`}>
                  <div className="w-6 h-6 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md flex items-center justify-center shrink-0">
                    {(username || '?').charAt(0).toUpperCase()}
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface max-w-22.5 truncate">
                    {username}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 border border-red-200/60 dark:border-red-800/60 transition cursor-pointer"
                  title="Leave Room"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        <div className="shrink-0 w-full border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40 z-30">
          <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3.5">
            <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-low rounded-2xl p-2 sm:p-2.5 border border-light-outline-variant dark:border-dark-outline-variant focus-within:border-light-primary dark:focus-within:border-dark-primary focus-within:ring-1 focus-within:ring-light-primary dark:focus-within:ring-dark-primary transition-colors">
              <form onSubmit={handlePostClip} className={`flex flex-col gap-2 ${isInputExpanded ? 'items-stretch' : 'sm:flex-row sm:items-center'}`}>
                <div className="flex-1 flex items-center min-w-0">
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileChange} 
                    multiple 
                    className="hidden" 
                  />
                  <textarea
                    ref={textareaRef}
                    value={newContent}
                    disabled={!username}
                    onChange={(e) => setNewContent(e.target.value)}
                    placeholder="Type or paste text, code, or link..."
                    rows={1}
                    className="w-full px-2.5 sm:px-3 py-1.5 bg-transparent border-0 text-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:outline-none focus:ring-0 resize-none sleek-scrollbar overflow-y-auto max-h-36 font-body min-h-9 disabled:opacity-50 disabled:cursor-not-allowed leading-relaxed"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handlePostClip(e);
                      }
                    }}
                  />
                </div>

                <div className={`flex items-center gap-2 sm:gap-1.5 justify-end shrink-0 pt-2 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40 ${isInputExpanded ? '' : 'sm:border-0 sm:pt-0'}`}>
                  <button
                    type="button"
                    onClick={handlePasteFromClipboard}
                    disabled={!username}
                    className="flex-1 sm:flex-none justify-center h-8 sm:h-9 px-3 sm:px-3.5 bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-secondary-container dark:hover:bg-dark-secondary-container text-light-on-surface dark:text-dark-on-surface hover:text-light-on-secondary-container dark:hover:text-dark-on-secondary-container rounded-full border border-light-outline-variant dark:border-dark-outline-variant hover:border-transparent transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium shrink-0"
                    title="Paste from device clipboard"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary" />
                    <span>Paste</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePaperclipClick}
                    disabled={!username}
                    className="flex-1 sm:flex-none justify-center h-8 sm:h-9 px-3 sm:px-3.5 bg-light-surface-container-low dark:bg-dark-surface-container hover:bg-light-secondary-container dark:hover:bg-dark-secondary-container text-light-on-surface dark:text-dark-on-surface hover:text-light-on-secondary-container dark:hover:text-dark-on-secondary-container rounded-full border border-light-outline-variant dark:border-dark-outline-variant hover:border-transparent transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium shrink-0"
                    title="Attach file (up to 2GB; files over 500MB stream via P2P)"
                  >
                    <Paperclip className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary" />
                    <span>Attach</span>
                  </button>

                  <button
                    type="submit"
                    disabled={!username || !newContent.trim()}
                    className="flex-1 sm:flex-none justify-center h-8 sm:h-9 px-3 sm:px-4 bg-light-primary dark:bg-dark-primary hover:bg-light-primary-container dark:hover:opacity-90 text-light-on-primary dark:text-dark-on-primary rounded-full transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>

        <main className="flex-1 min-h-0 overflow-y-auto sleek-scrollbar w-full">
          <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 pt-3 pb-5 flex flex-col">

          {isLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center py-20 text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <Loader2 className="w-8 h-8 animate-spin text-light-primary dark:text-dark-primary mb-3" />
              <p className="text-sm">Loading clips...</p>
            </div>
          ) : clips.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-xl bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center mb-4">
                <Clipboard className="w-8 h-8" />
              </div>
              <h3 className="font-headline text-base font-semibold text-light-on-surface dark:text-dark-on-surface">No clips shared yet</h3>
              <p className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 max-w-xs">
                Be the first to share text, code, images, or files in this room!
              </p>
            </div>
          ) : (
            <div className="columns-1 sm:columns-2 lg:columns-3 gap-3.5">
              {clips.map((clip) => {
                const isImage = clip.type === 'image';
                const isVideo = clip.type === 'video';
                const isFile = clip.type === 'file';
                const isUploading = Boolean(clip.isUploading);
                const clipType = clip.type || detectContentType(clip.content || '');

                return (
                  <div
                    key={clip.id}
                    className={`break-inside-avoid mb-3.5 w-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest rounded-xl p-4 flex flex-col gap-3 group relative transition-colors duration-200 hover:border-light-primary/60 dark:hover:border-dark-primary/60 max-h-96 overflow-hidden ${
                      isUploading
                        ? 'border-2 border-dashed border-light-primary dark:border-dark-primary bg-light-secondary-container/20 dark:bg-dark-secondary-container/20'
                        : 'border border-light-outline-variant dark:border-dark-outline-variant'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50 pb-2.5 shrink-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full ${getSenderColor(clip.sender)} text-white flex items-center justify-center text-[10px] font-bold shrink-0`}>
                          {(clip.sender || '?').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex items-center gap-1.5 leading-none">
                          <span className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                            {clip.sender}
                          </span>
                          <span className="w-1 h-1 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant shrink-0" />
                          <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 font-medium leading-none">
                            {isUploading 
                              ? (clip.progress >= 100 ? "Syncing..." : "Uploading...") 
                              : (typeof clip.createdAt === 'number' 
                                  ? new Date(clip.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) 
                                  : (clip.createdAt || 'Just now'))}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isUploading ? (
                          <div className="flex items-center gap-1.5 text-[11px] font-mono text-light-on-secondary-container dark:text-dark-on-secondary-container font-semibold px-2 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container leading-none">
                            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                            <span>{clip.progress >= 100 ? "Syncing..." : `${clip.progress || 0}%`}</span>
                          </div>
                        ) : (
                          <>
                            {isRoomCreator && (
                              <button
                                type="button"
                                onClick={() => handleDeleteClip(clip.id)}
                                className="p-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-full transition cursor-pointer"
                                title="Delete Clip (Admin only)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {clip.file?.dataUrl && (
                              <a
                                href={`${clip.file.dataUrl}?download=true`}
                                download={clip.file.name}
                                className="p-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-secondary-container/60 dark:hover:bg-dark-secondary-container/60 rounded-full transition cursor-pointer"
                                title="Download original file"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                            )}

                            {clip.content && (
                              <button
                                type="button"
                                onClick={() => handleCopy(clip.id, clip.content)}
                                className="p-1 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container rounded-full transition cursor-pointer"
                                title="Copy text"
                              >
                                {copiedId === clip.id ? (
                                  <Check className="w-3.5 h-3.5 text-accent" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto sleek-scrollbar flex flex-col justify-start">
                      {clip.file?.isP2P ? (
                        <div className="space-y-2">
                          <div className="bg-light-surface-container-low dark:bg-dark-surface-container p-3 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                                {clip.file.name}
                              </p>
                              <p className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                                {formatFileSize(clip.file.size)}
                              </p>
                            </div>
                          </div>

                          {clip.sender === username ? (
                            <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant px-1 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0" />
                              Hosting file • Keep tab open
                            </p>
                          ) : (
                            <div>
                              {p2pProgress[clip.id]?.status === 'downloading' ? (
                                <div className="space-y-1.5 p-2 bg-light-surface-container-low dark:bg-dark-surface-container rounded-lg border border-light-outline-variant dark:border-dark-outline-variant">
                                  <div className="flex justify-between text-[11px] font-medium text-light-on-surface dark:text-dark-on-surface">
                                    <span className="flex items-center gap-1.5">
                                      <Loader2 className="w-3.5 h-3.5 animate-spin text-light-primary dark:text-dark-primary" />
                                      Receiving...
                                    </span>
                                    <span className="font-mono font-semibold text-light-primary dark:text-dark-primary">
                                      {p2pProgress[clip.id]?.progress || 0}%
                                    </span>
                                  </div>
                                  <div className="w-full bg-light-surface-container-high dark:bg-dark-surface-container-highest h-1.5 rounded-full overflow-hidden">
                                    <div
                                      className="bg-light-primary dark:bg-dark-primary h-full rounded-full transition-all duration-150"
                                      style={{ width: `${p2pProgress[clip.id]?.progress || 0}%` }}
                                    />
                                  </div>
                                </div>
                              ) : p2pProgress[clip.id]?.status === 'connecting' ? (
                                <div className="p-2 bg-light-surface-container-low dark:bg-dark-surface-container rounded-lg border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-2 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-light-primary dark:text-dark-primary" />
                                  <span>Connecting to sender...</span>
                                </div>
                              ) : p2pProgress[clip.id]?.status === 'completed' ? (
                                <div className="p-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container text-xs text-light-on-surface dark:text-dark-on-surface font-medium flex items-center justify-between border border-light-outline-variant dark:border-dark-outline-variant">
                                  <span className="flex items-center gap-1.5 text-light-primary dark:text-dark-primary font-semibold">
                                    <Check className="w-3.5 h-3.5" /> Downloaded
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => downloadP2PFile(clip)}
                                    className="text-[11px] text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                                  >
                                    Re-download
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => downloadP2PFile(clip)}
                                  className="w-full py-2 px-3 bg-light-primary dark:bg-dark-primary hover:bg-light-primary-container dark:hover:opacity-90 text-light-on-primary dark:text-dark-on-primary text-xs font-semibold rounded-full flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Download via P2P
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ) : isImage && clip.file?.dataUrl ? (
                        <div className="space-y-2">
                          <div className="relative rounded-lg overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container max-h-60 flex items-center justify-center">
                            <img
                              src={clip.file.dataUrl}
                              alt={clip.file.name}
                              draggable={false}
                              className="w-full h-auto max-h-60 object-contain"
                            />
                            {isUploading && (
                              <div className="absolute inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center">
                                <Loader2 className="w-6 h-6 animate-spin text-white" />
                              </div>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <span className="truncate max-w-[70%] font-medium">{clip.file.name}</span>
                            <span className="font-mono">{formatFileSize(clip.file.size)}</span>
                          </div>
                          {isUploading && (
                            <div className="px-1 space-y-1">
                              <div className="w-full bg-light-surface-container-high dark:bg-dark-surface-container-highest h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-light-primary dark:bg-dark-primary h-full rounded-full transition-all duration-150 ease-out"
                                  style={{ width: `${clip.progress || 0}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium">
                                <span>{clip.progress >= 100 ? "Syncing to room..." : "Uploading..."}</span>
                                <span className="font-mono">{clip.progress || 0}%</span>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : isVideo && clip.file?.dataUrl ? (
                        <div className="space-y-2">
                          <div className="relative rounded-lg overflow-hidden bg-black max-h-64 flex items-center justify-center">
                            <video
                              src={clip.file.dataUrl}
                              controls
                              playsInline
                              preload="metadata"
                              className="w-full h-auto max-h-64 rounded-lg"
                            />
                            {isUploading && (
                              <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center pointer-events-none">
                                <Loader2 className="w-6 h-6 animate-spin text-white" />
                              </div>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <span className="truncate max-w-[70%] font-medium">{clip.file.name}</span>
                            <span className="font-mono">{formatFileSize(clip.file.size)}</span>
                          </div>
                          {isUploading && (
                            <div className="px-1 space-y-1">
                              <div className="w-full bg-light-surface-container-high dark:bg-dark-surface-container-highest h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-light-primary dark:bg-dark-primary h-full rounded-full transition-all duration-150 ease-out"
                                  style={{ width: `${clip.progress || 0}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium">
                                <span>{clip.progress >= 100 ? "Syncing to room..." : "Uploading..."}</span>
                                <span className="font-mono">{clip.progress || 0}%</span>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : isFile && clip.file ? (
                        <div className="space-y-2">
                          <div className="bg-light-surface-container-low dark:bg-dark-surface-container p-3 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                              {isUploading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <FileText className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                                {clip.file.name}
                              </p>
                              <p className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                {formatFileSize(clip.file.size)}
                              </p>
                            </div>
                          </div>

                          {isUploading && (
                            <div className="px-1 space-y-1">
                              <div className="w-full bg-light-surface-container-high dark:bg-dark-surface-container-highest h-1.5 rounded-full overflow-hidden">
                                <div
                                  className="bg-light-primary dark:bg-dark-primary h-full rounded-full transition-all duration-150 ease-out"
                                  style={{ width: `${clip.progress || 0}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium">
                                <span>{clip.progress >= 100 ? "Syncing to room..." : "Uploading..."}</span>
                                <span className="font-mono">{clip.progress || 0}%</span>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : clipType === 'code' ? (
                        <div className="bg-dark-surface-container-lowest rounded-lg p-3 text-dark-on-surface text-xs font-mono overflow-auto sleek-scrollbar leading-relaxed border border-dark-outline-variant max-h-64">
                          <pre><code>{clip.content}</code></pre>
                        </div>
                      ) : clipType === 'link' ? (
                        <div className="bg-light-surface-container-low dark:bg-dark-surface-container p-2.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant">
                          <a
                            href={clip.content}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-light-primary dark:text-dark-primary hover:underline break-all flex items-center gap-1.5 font-medium"
                          >
                            <LinkIcon className="w-3.5 h-3.5 shrink-0" />
                            <span className="flex-1">{clip.content}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                          </a>
                        </div>
                      ) : (
                        <p className="text-xs sm:text-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-wrap leading-relaxed wrap-break-word font-body">
                          {clip.content}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </main>

        <div className="shrink-0 px-3 sm:px-6 py-1.5 text-right border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
          <span className="font-body text-[10px] sm:text-[11px] text-light-on-surface-variant/75 dark:text-dark-on-surface-variant/75 select-none">
            Made with ❤️ by Krish
          </span>
        </div>
      </div>
    </div>
  );
}

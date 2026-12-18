import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import UsernameModal from '../components/UsernameModal';
import { 
  Clipboard, 
  Moon, 
  Sun, 
  User, 
  Sparkles, 
  Dices, 
  LogIn, 
  ArrowRight,
  X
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

export default function Home({ username, setUsername }) {
  const [createRoomId, setCreateRoomId] = useState(username || '');
  const [joinRoomId, setJoinRoomId] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "light") ;
  const navigate = useNavigate();

  if(theme === "dark"){
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }

  const toggleModal = () => {
    setIsModalOpen(!isModalOpen);
  };

  const handleSaveUsername = (clean) => {
    setUsername(clean);
    setIsModalOpen(false);
    localStorage.setItem("username", clean);
  };

  const handleGenerateRandomId = () => {
    const randomNum = Math.floor(100000 + Math.random() * 900000);
    setCreateRoomId(`${randomNum}`);
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if(!username){
      toggleModal();
      return;
    }

    const trimmedId = createRoomId.trim();
    if (trimmedId.length < 6 || trimmedId.length > 10) {
      return;
    }

    const res = await fetch('/api/checkRoomAvailability',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          roomId: trimmedId
        })
      }
    );
    const data = await res.json();

    console.log(data);
    if (!data.success) {
      toast.error(data.message, {
        position: "top-right",
        autoClose: 1500,
        hideProgressBar: true,
        closeOnClick: true,
        pauseOnHover: false,
        draggable: false,
      });
      return;
    }
    if (data.creatorKey) {
      localStorage.setItem(`room_creator_${trimmedId}`, data.creatorKey);
    }
    navigate(`/room/${trimmedId}`);
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    if(!username){
      toggleModal();
      return;
    }

    const trimmedId = joinRoomId.trim();
    if (trimmedId.length < 6 || trimmedId.length > 10) {
      return;
    } 

    const res = await fetch('/api/checkIfRoomExistToJoin',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          roomId: trimmedId
        })
      }
    );
    const data = await res.json();

    console.log(data);
    if (!data.success) {
      toast.error(data.message, {
        position: "top-right",
        autoClose: 1500,
        hideProgressBar: true,
        closeOnClick: true,
        pauseOnHover: false,
        draggable: false,
      });
      return;
    }
    navigate(`/room/${trimmedId}`);
  };

  return (
    <div className="min-h-screen md:h-dvh md:overflow-hidden flex flex-col justify-between bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface font-body transition-colors duration-200 overflow-x-hidden">
      <UsernameModal 
        isOpen={isModalOpen} 
        username={username} 
        onSave={handleSaveUsername} 
        onClose={toggleModal} 
      />

      <header className="shrink-0 w-full max-w-[1200px] mx-auto px-4 sm:px-8 pt-3.5 sm:pt-4 pb-1 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
            <Clipboard className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <span className="font-headline text-base sm:text-title-lg text-light-on-surface dark:text-dark-on-surface truncate">
            Shared Clipboard
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <button 
            type="button"
            className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container transition-colors duration-100 cursor-pointer"
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            onClick={()=>{
              if(theme === "dark"){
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

          {username ? (
            <button
              type="button"
              onClick={toggleModal} 
              className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors cursor-pointer"
              title={`Logged in as ${username} (Click to change)`}
            >
              <div className="w-6 h-6 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md flex items-center justify-center shrink-0">
                {username.charAt(0).toUpperCase()}
              </div>
              <span className="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface max-w-28 truncate">
                {username}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleModal} 
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:bg-light-primary-container dark:hover:opacity-90 transition-colors cursor-pointer"
              title="Set your display username"
            >
              <span>Set Username</span>
            </button>
          )} 
        </div>
      </header>

      <main className="w-full max-w-[1080px] mx-auto px-4 sm:px-8 py-6 sm:py-5 flex-1 min-h-0 flex flex-col justify-center gap-6 sm:gap-8 lg:gap-9">
        <div className="flex flex-col items-center text-center gap-3.5 sm:gap-4 md:gap-5 max-w-2xl mx-auto">
          <h1 className="font-headline text-[26px] leading-[34px] sm:text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
            Share clipboard snippets{' '}
            <span className="text-light-primary dark:text-dark-primary underline decoration-light-secondary-container dark:decoration-dark-secondary-container decoration-4 underline-offset-4 md:underline-offset-6">
              effortlessly with your team.
            </span>
          </h1>

          <p className="font-body text-sm sm:text-body-lg leading-relaxed text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty max-w-xl">
            Paste text, code snippets, or links to share instantly with your team. Everything syncs in real time and auto-cleans 10 minutes after the room is empty.
          </p>
        </div>

        <div className="relative w-full rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant p-3.5 sm:p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6 items-stretch">
            <div className="flex flex-col h-full">
              <div className="relative z-20 flex justify-center -mb-3" aria-hidden="true">
                <div className="w-24 h-6 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
                  <span className="w-8 h-1.5 rounded-full bg-light-primary/30 dark:bg-dark-primary/30" />
                  <span className="w-2 h-2 rounded-full bg-light-primary dark:bg-dark-primary" />
                </div>
              </div>

              <div className="relative z-10 flex-1 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-4 pt-6 sm:p-5 sm:pt-7 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3.5 mb-2.5">
                    <div className="w-10 h-10 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                        Create Room
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Start a new session and invite peers
                      </p>
                    </div>
                  </div>

                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3.5">
                    Pick a custom room name or generate a random code to get started.
                  </p>

                  <form id="create-room-form" onSubmit={handleCreateRoom} className="space-y-3">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="font-label text-label-md uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Room Name / ID
                        </label>
                        <span className={`font-mono text-mono-sm tabular-nums ${createRoomId.length >= 10 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}>
                          {createRoomId.length}/10
                        </span>
                      </div>
                      <div className={`flex items-center gap-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border p-1 transition-colors duration-100 ${
                        createRoomId.length >= 10 
                          ? 'border-amber-500 focus-within:ring-1 focus-within:ring-amber-500' 
                          : 'border-light-outline-variant dark:border-dark-outline-variant focus-within:border-light-primary dark:focus-within:border-dark-primary focus-within:ring-1 focus-within:ring-light-primary dark:focus-within:ring-dark-primary'
                      }`}>
                        <input
                          type="text"
                          maxLength={10}
                          value={createRoomId}
                          onChange={(e) => setCreateRoomId(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                          placeholder="Enter room code"
                          className="w-full bg-transparent border-0 px-2.5 py-1.5 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:ring-0 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleGenerateRandomId}
                          className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md hover:bg-light-secondary-container dark:hover:bg-dark-secondary-container hover:text-light-on-secondary-container dark:hover:text-dark-on-secondary-container transition-colors duration-100 cursor-pointer"
                        >
                          <Dices className="w-3.5 h-3.5 text-light-primary dark:text-dark-primary" />
                          Random
                        </button>
                      </div>
                      <p className={`font-body text-body-sm mt-1 h-4 ${
                        createRoomId.length >= 10
                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}>
                        {createRoomId.length >= 10
                          ? 'Maximum 10 characters reached'
                          : createRoomId.length > 0 && createRoomId.length < 6
                          ? 'Minimum 6 characters required'
                          : '\u00A0'}
                      </p>
                    </div>
                  </form>
                </div>

                <button
                  type="submit"
                  form="create-room-form"
                  disabled={createRoomId.trim().length < 6}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-10 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:opacity-90 transition-colors duration-100 group cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>Create Room</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>

            <div className="flex flex-col h-full">
              <div className="relative z-20 flex justify-center -mb-3" aria-hidden="true">
                <div className="w-24 h-6 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-light-outline dark:bg-dark-outline" />
                  <span className="w-8 h-1.5 rounded-full bg-light-outline-variant dark:bg-dark-outline-variant" />
                  <span className="w-2 h-2 rounded-full bg-light-outline dark:bg-dark-outline" />
                </div>
              </div>

              <div className="relative z-10 flex-1 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-4 pt-6 sm:p-5 sm:pt-7 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3.5 mb-2.5">
                    <div className="w-10 h-10 rounded-lg bg-light-surface-container dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                      <LogIn className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                        Join Room
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Connect to an existing workspace
                      </p>
                    </div>
                  </div>

                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mb-3.5">
                    Enter the room code or custom room name shared by your teammate.
                  </p>

                  <form id="join-room-form" onSubmit={handleJoinRoom} className="space-y-3">
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="font-label text-label-md uppercase tracking-wider text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Room Code / ID
                        </label>
                        <span className={`font-mono text-mono-sm tabular-nums ${joinRoomId.length >= 10 ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'}`}>
                          {joinRoomId.length}/10
                        </span>
                      </div>
                      <div className={`flex items-center rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container border p-1 transition-colors duration-100 ${
                        joinRoomId.length >= 10
                          ? 'border-amber-500 focus-within:ring-1 focus-within:ring-amber-500'
                          : 'border-light-outline-variant dark:border-dark-outline-variant focus-within:border-light-primary dark:focus-within:border-dark-primary focus-within:ring-1 focus-within:ring-light-primary dark:focus-within:ring-dark-primary'
                      }`}>
                        <input
                          type="text"
                          maxLength={10}
                          value={joinRoomId}
                          onChange={(e) => setJoinRoomId(e.target.value.replace(/[^a-zA-Z0-9]/g, ''))}
                          placeholder="Enter room code"
                          className="w-full bg-transparent border-0 px-2.5 py-1.5 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:ring-0 focus:outline-none"
                        />
                      </div>
                      <p className={`font-body text-body-sm mt-1 h-4 ${
                        joinRoomId.length >= 10
                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}>
                        {joinRoomId.length >= 10
                          ? 'Maximum 10 characters reached'
                          : joinRoomId.length > 0 && joinRoomId.length < 6
                          ? 'Minimum 6 characters required'
                          : '\u00A0'}
                      </p>
                    </div>
                  </form>
                </div>

                <button
                  type="submit"
                  form="join-room-form"
                  disabled={joinRoomId.trim().length < 6}
                  className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 min-h-10 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-lg hover:bg-light-secondary-container dark:hover:bg-dark-secondary-container hover:text-light-on-secondary-container dark:hover:text-dark-on-secondary-container hover:border-transparent transition-colors duration-100 group cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>Join Room</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="shrink-0 w-full border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 pt-3 pb-2">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-1.5 sm:gap-4 font-body text-[11px] sm:text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-center sm:text-left">
          <p className="flex items-center justify-center sm:justify-start gap-1.5">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">Shared Clipboard</span>
            <span className="text-light-outline dark:text-dark-outline">&middot;</span>
            <span>Instant Real-Time Sharing</span>
          </p>
          <p className="text-light-on-surface-variant/80 dark:text-dark-on-surface-variant/80">
            No sign-up required <span className="mx-1">&middot;</span> Auto-cleans 10m after empty
          </p>
        </div>
        <div className="px-4 sm:px-8 pt-1.5 text-right">
          <span className="font-body text-[10px] sm:text-[11px] text-light-on-surface-variant/75 dark:text-dark-on-surface-variant/75 select-none">
            Made with ❤️ by Krish
          </span>
        </div>
      </footer>
    </div>
  );
}

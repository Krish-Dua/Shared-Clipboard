# Shared Clipboard

A fast, zero-login **real-time shared clipboard and P2P file-sharing web application**. Create or join a room in seconds to instantly share text, code, links, media, and large files up to **2 GB** across devices or with a group—with no accounts, no database persistence, and automatic cleanup.

---

## Why Shared Clipboard?

Every day, people waste time emailing themselves links, logging into cloud drives on shared computers, or using personal chat apps just to move a note, command, or file from one device to another. **Shared Clipboard** solves this with ephemeral, browser-first rooms:

- **Zero Friction, Zero Sign-Up:** No accounts, passwords, or app downloads. Pick a display name, enter a 6–10 character room ID (or generate a random one), and start sharing immediately.
- **Instant Cross-Device Transfers:** Open a room on your laptop, scan the built-in **QR code** from your phone, and send files, links, or notes straight across devices.
- **Built for Developers, Students & Teams:** Share commands, snippets, links, documents, and media in one live workspace—ideal for pair programming, hackathons, classrooms, and quick collaboration.
- **Privacy & Ephemeral by Design:** Nothing is saved to a permanent database. Rooms live strictly in memory, uploaded files live temporarily on disk only while active, and everything is wiped automatically once everyone leaves.

---

## Real-World Use Cases

- **Phone ↔ PC Bridge:** Move photos, copied links, or documents between mobile and desktop without cables or cloud sync.
- **Temporary Team Board:** Spin up a room during a meeting, workshop, or study session so everyone can drop notes, links, and files in one shared space.
- **Large File Sharing Without Cloud Limits:** Transfer installers, video exports, archives, or datasets between **500 MB and 2 GB** directly browser-to-browser via WebRTC—no cloud upload wait or storage quota required.
- **Public / Lab Computers:** Share what you need without signing into personal accounts on someone else's machine, then lock or leave the room when done.

---

## Core Functionality

### Real-Time Clipboard & Input
- **Live Room Sync:** Text, code, links, media, and files broadcast instantly across all connected participants over WebSockets.
- **Quick Sharing:** Drag and drop files anywhere in the room, paste files/screenshots directly with `Ctrl+V`, or use the file picker.
- **QR Code & Link Sharing:** Generate a room QR code or copy the room URL in one click so other devices can join immediately.

### Hybrid File Transfer Architecture (Up to 2 GB)
Shared Clipboard automatically chooses the best path based on file size:

| File Size | Transfer Path | How It Works |
| :--- | :--- | :--- |
| **Up to 500 MB** | **Server-Assisted (HTTP + Disk)** | Uploaded directly to temporary room storage so anyone in the room can preview or download it—even if the uploader leaves later. |
| **500 MB – 2 GB** | **Direct WebRTC P2P (`RTCDataChannel`)** | Bypasses the server completely. Files stream directly browser-to-browser from the sender's device in adaptive chunks (up to 256 KB) with backpressure control, keeping host memory usage minimal. |

**Automatic Cleanup & Safeguards:**
- **Instant P2P cleanup:** Receiver buffers are freed immediately after saving or cancelling, and if the host refreshes or closes their tab, the P2P file is automatically removed from the room.
- **Room quotas & expiry:** Rooms retain up to 100 clips and cap server-side file storage at 510 MB per room. Once all users leave, the room and its uploaded files are purged after 10 minutes.

### Room Access & Moderation
- **Host Admin Controls:** Room creators can lock/unlock the room, delete any clip, and kick disruptive users.
- **Waiting Room (Knock to Join):** When a room is locked, new visitors wait in a lobby until the host admits or denies them.
- **Session Protection:** Prevents duplicate usernames while allowing active members to reconnect smoothly on page reload.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router, Socket.IO Client, native WebRTC (`RTCPeerConnection` / `RTCDataChannel`)
- **Backend:** Node.js, Express 5, Socket.IO, Multer, `dotenv`, `cors`, `cookie-parser`

---

## Project Structure

```text
├── src/
│   ├── server.js                  # Express API, Socket.IO room/signaling & cleanup lifecycle
│   └── middlewares/               # 404 and error handling middleware
└── Frontend/
    ├── src/
    │   ├── pages/
    │   │   ├── Home.jsx           # Room creation & joining
    │   │   └── Room.jsx           # Live clipboard room & file input handlers
    │   ├── hooks/
    │   │   └── useP2PTransfer.js  # WebRTC peer connection, chunk streaming & cleanup
    │   ├── components/
    │   │   └── UsernameModal.jsx  # Display-name prompt
    │   └── socket.js              # Socket.IO client configuration
    └── package.json
```

---

## Getting Started (For Developers)

```bash
# Install dependencies (root + Frontend)
npm install && npm install --prefix Frontend

# Run dev servers (backend on :3000, frontend Vite proxy on :5173)
npm run dev
cd Frontend && npm run dev

# Or build & serve production bundle from Express
npm run build && npm start
```

Optional root `.env`: `PORT` (default `3000`) and `MASTER_KEY` (global admin override key).

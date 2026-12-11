# Phase 4 — Real-time Panel Room with mediasoup ⭐

**Goal:** Working video/audio room where multiple interviewers and a candidate can see/hear each other through a mediasoup SFU, with screen sharing and media controls.

**What you'll learn:** WebRTC fundamentals (ICE, DTLS, SDP, RTP), SFU architecture, mediasoup server and client APIs, Socket.IO signaling, `getUserMedia`/`getDisplayMedia` browser APIs, responsive video layouts.

**Estimated time:** 10–14 days (this is the largest and hardest phase — take it slow)

**Prerequisite:** Phase 3 complete (drives/panels exist, users assigned to panels)

---

## Concepts to Understand First

> [!IMPORTANT]
> **Don't skip this section.** You MUST understand these concepts before writing code, or you'll be debugging blindly. Read each concept, then read the linked resources.

### WebRTC — The Big Picture

WebRTC lets browsers send audio/video streams to each other in real-time, WITHOUT going through a traditional web server. But browsers can't just connect directly — they need help discovering each other and negotiating the connection.

**The three things WebRTC needs:**
1. **Signaling** — Exchanging connection metadata between peers (we use Socket.IO for this)
2. **NAT Traversal** — Getting through firewalls/routers (STUN/TURN servers help)
3. **Media negotiation** — Agreeing on codecs, resolutions, etc. (SDP — Session Description Protocol)

### How the SFU Changes Things

In peer-to-peer WebRTC, each browser connects to every other browser (mesh topology). With an SFU:

```
Without SFU (mesh):                  With SFU:
  A ←→ B                              A → SFU → B
  A ←→ C                              B → SFU → A
  B ←→ C                              C → SFU → A, B
  (6 connections for 3 peers)          (3 up + 6 down = more efficient)
```

The SFU receives each stream once and forwards it. Client upload bandwidth is constant (just your 1 stream), regardless of room size.

### mediasoup Architecture

```
Node.js Process
  └── mediasoup
       ├── Worker 1 (C++ subprocess on CPU core 0)
       │    ├── Router (= "Room A")
       │    │    ├── WebRtcTransport (User 1 send)
       │    │    │    └── Producer (User 1 camera)
       │    │    │    └── Producer (User 1 mic)
       │    │    ├── WebRtcTransport (User 1 receive)
       │    │    │    └── Consumer (User 2 camera)
       │    │    │    └── Consumer (User 2 mic)
       │    │    ├── WebRtcTransport (User 2 send)
       │    │    └── WebRtcTransport (User 2 receive)
       │    └── Router (= "Room B")
       └── Worker 2 (C++ subprocess on CPU core 1)
            └── Router (= "Room C")
```

- **Worker**: A C++ process that does the actual media handling. Create 1 per CPU core.
- **Router**: Represents a room. Handles media routing between transports. Each panel gets its own Router.
- **WebRtcTransport**: A WebRTC connection between a client and the server. Each client gets TWO: one for sending (producing) and one for receiving (consuming).
- **Producer**: An audio or video track being sent TO the server.
- **Consumer**: An audio or video track being received FROM the server.

### ICE, DTLS, STUN — The Connection Dance

When a client creates a WebRtcTransport, mediasoup generates **ICE candidates** (possible network paths) and **DTLS parameters** (encryption config). The client uses these to connect:

1. **ICE (Interactive Connectivity Establishment)**: Finds the best network path between client and server. Tries direct connection first, then uses STUN server to discover the public IP, then falls back to TURN server to relay traffic.

2. **STUN (Session Traversal Utilities for NAT)**: A server that tells you your public IP address. Free to use (Google runs one at `stun:stun.l.google.com:19302`).

3. **DTLS (Datagram Transport Layer Security)**: Encrypts the media streams. The client and server exchange "fingerprints" to verify each other.

4. **TURN (Traversal Using Relays around NAT)**: A relay server for when direct connection fails. You'll likely need this in production but not on a local network.

### RTP Capabilities
Each Router has "RTP capabilities" — a list of codecs it supports (VP8, VP9, H264 for video; Opus for audio). The client must load these capabilities into its `mediasoup-client Device` before it can produce or consume media. Think of it as the client and server agreeing on a common language.

> [!TIP]
> **Required reading before you code:**
> - [mediasoup documentation — Overview](https://mediasoup.org/documentation/v3/mediasoup/design/) — 20 min
> - [mediasoup communication between client and server](https://mediasoup.org/documentation/v3/communication-between-client-and-server/) — key page
> - [WebRTC for the Curious](https://webrtcforthecurious.com/) — optional, deep dive

---

## Step-by-Step Guide

> [!IMPORTANT]
> **Build incrementally!** Don't try to build the entire room at once. Follow this exact order — each sub-step verifies one concept before moving on:
>
> **Step 4a** → Audio only between 2 browser tabs
> **Step 4b** → Add video
> **Step 4c** → Multiple participants (3+)
> **Step 4d** → Screen sharing
> **Step 4e** → Media controls (mute/unmute, camera on/off)
> **Step 4f** → Pre-join screen
> **Step 4g** → Full room UI

### Step 4.1 — Install mediasoup

```bash
cd server
npm install mediasoup
```

```bash
cd client
npm install mediasoup-client
```

> [!WARNING]
> **mediasoup requires C++ build tools.** On Windows, you need:
> - Visual Studio Build Tools with "Desktop development with C++" workload
> - Python 3.x
>
> On Linux/Mac: `gcc`, `make`, `python3`. If `npm install mediasoup` fails with build errors, check the [mediasoup installation guide](https://mediasoup.org/documentation/v3/mediasoup/installation/).
>
> If you're using Docker, the build tools are handled inside the container.

---

### Step 4.2 — mediasoup Server Config (`server/src/config/mediasoup.js`)

**How to proceed:**

Create a config file that defines:
1. **Worker settings** — How many workers to create, log level, RTC port range
2. **Router codecs** — Which audio/video codecs to support
3. **Transport settings** — Listen IPs, initial bandwidth, etc.

```js
const os = require('os');

module.exports = {
  // Create one worker per CPU core
  numWorkers: os.cpus().length,

  worker: {
    logLevel: 'warn',        // 'debug' for troubleshooting
    logTags: ['info', 'ice', 'dtls', 'rtp', 'srtp', 'rtcp'],
    rtcMinPort: 40000,       // UDP port range for media
    rtcMaxPort: 49999,       // Must be open in firewall
  },

  // Codecs the router will support
  router: {
    mediaCodecs: [
      {
        kind: 'audio',
        mimeType: 'audio/opus',
        clockRate: 48000,
        channels: 2,
      },
      {
        kind: 'video',
        mimeType: 'video/VP8',
        clockRate: 90000,
        parameters: {
          'x-google-start-bitrate': 1000, // kbps
        },
      },
      // VP9 and H264 are optional — VP8 + Opus is the safest baseline
    ],
  },

  // WebRtcTransport settings
  webRtcTransport: {
    listenInfos: [
      {
        protocol: 'udp',
        ip: '0.0.0.0',             // Listen on all interfaces
        announcedAddress: null,     // Set to your public IP in production
      },
      {
        protocol: 'tcp',
        ip: '0.0.0.0',
        announcedAddress: null,
      },
    ],
    initialAvailableOutgoingBitrate: 1000000, // 1 Mbps
    maxIncomingBitrate: 1500000,              // 1.5 Mbps
  },
};
```

> [!WARNING]
> **`announcedAddress` is critical in production.** When running on a server with a public IP, set `announcedAddress` to that public IP. Otherwise clients will try to connect to `0.0.0.0` or a Docker-internal IP and fail. For local development, `null` is fine.

---

### Step 4.3 — mediasoup Service (`server/src/services/mediasoup.service.js`)

This service manages the mediasoup workers and routers. Think of it as the "room infrastructure manager."

**How to proceed — implement these functions:**

#### `createWorkers()`
Called once at server startup. Creates a pool of mediasoup Workers.

```js
const mediasoup = require('mediasoup');
const config = require('../config/mediasoup');
const logger = require('../utils/logger');

const workers = [];
let nextWorkerIndex = 0;

async function createWorkers() {
  for (let i = 0; i < config.numWorkers; i++) {
    const worker = await mediasoup.createWorker(config.worker);

    worker.on('died', () => {
      logger.error(`mediasoup Worker died [pid:${worker.pid}]`);
      // In production, you'd want to restart the worker
      // For now, exit the process and let Docker/PM2 restart it
      process.exit(1);
    });

    workers.push(worker);
    logger.info(`mediasoup Worker created [pid:${worker.pid}]`);
  }
}
```

#### `getNextWorker()`
Round-robin worker selection for load balancing across CPU cores.

```js
function getNextWorker() {
  const worker = workers[nextWorkerIndex];
  nextWorkerIndex = (nextWorkerIndex + 1) % workers.length;
  return worker;
}
```

#### `createRouter(panelId)`
Creates a Router (room) on a worker. Store the mapping `panelId → router`.

```js
const routers = new Map(); // panelId → mediasoup Router

async function createRouter(panelId) {
  // Don't create duplicate routers
  if (routers.has(panelId)) return routers.get(panelId);

  const worker = getNextWorker();
  const router = await worker.createRouter({
    mediaCodecs: config.router.mediaCodecs,
  });

  routers.set(panelId, router);
  logger.info(`Router created for panel ${panelId}`);

  // Clean up when the router closes
  router.on('close', () => routers.delete(panelId));

  return router;
}
```

#### `createWebRtcTransport(router)`
Creates a transport on a router. Returns the transport + its params (for the client).

```js
async function createWebRtcTransport(router) {
  const transport = await router.createWebRtcTransport(
    config.webRtcTransport
  );

  // Return info the client needs to connect
  return {
    transport,
    params: {
      id: transport.id,
      iceParameters: transport.iceParameters,
      iceCandidates: transport.iceCandidates,
      dtlsParameters: transport.dtlsParameters,
    },
  };
}
```

#### `closeRouter(panelId)`
Closes a router when a panel ends. This automatically closes all transports, producers, and consumers.

```js
function closeRouter(panelId) {
  const router = routers.get(panelId);
  if (router) {
    router.close();
    routers.delete(panelId);
  }
}
```

**Export all functions.**

---

### Step 4.4 — Socket.IO Signaling Handlers

This is the heart of the WebRTC communication. The client and server exchange messages via Socket.IO to set up the mediasoup transports, producers, and consumers.

#### `server/src/socket/handlers/signaling.handler.js`

**How to proceed — implement these event handlers:**

Each handler is a function called when the client emits a specific event. The client sends data and a **callback** function to receive the response (Socket.IO acknowledgements).

```js
// Pattern for every handler:
socket.on('eventName', async (data, callback) => {
  try {
    // ... do stuff
    callback({ success: true, ...responseData });
  } catch (err) {
    callback({ error: err.message });
  }
});
```

**1. `ms:getRouterCapabilities`**
- Client sends: `{ panelId }`
- Server: Get or create the router for this panel
- Server returns: `router.rtpCapabilities` (the codec list)
- Client uses this to initialize its `mediasoup-client Device`

**2. `ms:createTransport`**
- Client sends: `{ panelId, direction: 'send' | 'recv' }`
- Server: Call `createWebRtcTransport(router)`, store reference keyed by `{ socketId, direction }`
- Server returns: `{ id, iceParameters, iceCandidates, dtlsParameters }`

**3. `ms:connectTransport`**
- Client sends: `{ transportId, dtlsParameters }` (client's DTLS params)
- Server: Find the transport, call `transport.connect({ dtlsParameters })`
- Server returns: `{ success: true }`

**4. `ms:produce`**
- Client sends: `{ transportId, kind: 'audio'|'video', rtpParameters, appData }` (`appData` can contain `{ source: 'camera' }` or `{ source: 'screen' }`)
- Server: Find the send transport, call `transport.produce({ kind, rtpParameters, appData })`
- Server: Store the producer, notify all other participants that a new producer exists
- Server returns: `{ producerId: producer.id }`

**5. `ms:consume`**
- Client sends: `{ producerId, rtpCapabilities }` (client's device capabilities)
- Server: Check `router.canConsume({ producerId, rtpCapabilities })`
- Server: Find the client's receive transport, call `transport.consume({ producerId, rtpCapabilities })`
- Server returns: `{ consumerId, producerId, kind, rtpParameters }`

**6. `ms:closeProducer`**
- Client sends: `{ producerId }`
- Server: Find and close the producer
- Server: Notify other participants that this producer is gone

**7. `ms:newProducer` (server → client)**
- When a new producer is created, the server emits this to all other sockets in the room
- Client receives: `{ producerId, peerId, kind, appData }`
- Client then calls `ms:consume` to start receiving that stream

> [!TIP]
> **Track everything per socket.** Create a `Map` to track each socket's resources:
> ```js
> // Per-socket tracking
> const peers = new Map(); // socketId → { panelId, userId, transports: Map, producers: Map, consumers: Map }
> ```
> On disconnect, iterate through the socket's producers and consumers to clean up.

#### `server/src/socket/handlers/room.handler.js`

**Handle room join/leave:**

**`room:join`**
1. Client sends: `{ panelId }`
2. Verify the user is authorized for this panel (is an assigned interviewer, or the current candidate, or an admin)
3. `socket.join(`panel:${panelId}`)` — Socket.IO room join
4. Store participant info in Redis: `room:{panelId}:participants`
5. Notify others: `socket.to(`panel:${panelId}`).emit('room:participant-joined', { userId, name, role })`
6. Return the list of existing participants (so the new joiner knows who's already there)

**`disconnect`**
1. Remove from Redis participant set
2. Close all mediasoup resources (transports → which closes producers/consumers)
3. Notify others: `room:participant-left`

---

### Step 4.5 — Client mediasoup Hook (`client/src/hooks/useMediasoup.js`)

This custom React hook encapsulates ALL mediasoup-client logic. Components just call `joinRoom()`, `toggleAudio()`, etc.

**How to proceed — the hook's state:**

```js
import { useRef, useState, useCallback } from 'react';
import { Device } from 'mediasoup-client';

function useMediasoup(socket) {
  const deviceRef = useRef(null);           // mediasoup-client Device
  const sendTransportRef = useRef(null);    // For producing (sending our streams)
  const recvTransportRef = useRef(null);    // For consuming (receiving others' streams)
  const producersRef = useRef(new Map());   // producerId → Producer
  const consumersRef = useRef(new Map());   // consumerId → Consumer

  const [localStream, setLocalStream] = useState(null);     // Our camera/mic
  const [remoteStreams, setRemoteStreams] = useState([]);    // Others' streams
  const [screenStream, setScreenStream] = useState(null);   // Screen share
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);

  // ... implement functions below

  return {
    localStream, remoteStreams, screenStream,
    isAudioEnabled, isVideoEnabled,
    joinRoom, leaveRoom, toggleAudio, toggleVideo,
    startScreenShare, stopScreenShare,
  };
}
```

**Implement these functions:**

#### `joinRoom(panelId)`
This is the big one. Here's the sequence:

```js
async function joinRoom(panelId) {
  // 1. Get router capabilities from server
  const { rtpCapabilities } = await emitWithAck('ms:getRouterCapabilities', { panelId });

  // 2. Create and load the Device
  const device = new Device();
  await device.load({ routerRtpCapabilities: rtpCapabilities });
  deviceRef.current = device;

  // 3. Create send transport
  const sendParams = await emitWithAck('ms:createTransport', { panelId, direction: 'send' });
  const sendTransport = device.createSendTransport(sendParams);

  // 4. Wire up the send transport events
  sendTransport.on('connect', ({ dtlsParameters }, callback, errback) => {
    // The transport needs to connect to the server
    socket.emit('ms:connectTransport', {
      transportId: sendTransport.id,
      dtlsParameters,
    }, (response) => {
      if (response.error) errback(new Error(response.error));
      else callback();
    });
  });

  sendTransport.on('produce', ({ kind, rtpParameters, appData }, callback, errback) => {
    // A new producer is being created — tell the server
    socket.emit('ms:produce', {
      transportId: sendTransport.id,
      kind,
      rtpParameters,
      appData,
    }, (response) => {
      if (response.error) errback(new Error(response.error));
      else callback({ id: response.producerId });
    });
  });

  sendTransportRef.current = sendTransport;

  // 5. Create receive transport (similar pattern)
  // ... (same as above but direction: 'recv' and createRecvTransport)

  // 6. Get local media and produce
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: { width: { ideal: 1280 }, height: { ideal: 720 } }
  });
  setLocalStream(stream);

  // 7. Produce each track
  const audioTrack = stream.getAudioTracks()[0];
  const videoTrack = stream.getVideoTracks()[0];

  if (audioTrack) {
    const producer = await sendTransport.produce({ track: audioTrack });
    producersRef.current.set(producer.id, producer);
  }

  if (videoTrack) {
    const producer = await sendTransport.produce({ track: videoTrack });
    producersRef.current.set(producer.id, producer);
  }

  // 8. Listen for new producers from other participants
  socket.on('ms:newProducer', async ({ producerId, peerId, kind, appData }) => {
    await consumeStream(producerId);
  });

  // 9. Consume existing producers (people already in the room)
  // Server should return a list of existing producers when you join
}
```

> [!NOTE]
> **`emitWithAck`** is a helper that wraps Socket.IO's callback pattern into a Promise:
> ```js
> function emitWithAck(event, data) {
>   return new Promise((resolve, reject) => {
>     socket.emit(event, data, (response) => {
>       if (response.error) reject(new Error(response.error));
>       else resolve(response);
>     });
>   });
> }
> ```
> Socket.IO v4.6+ also has built-in `socket.emitWithAck()`.

#### `consumeStream(producerId)`
```js
async function consumeStream(producerId) {
  const { consumerId, kind, rtpParameters, peerId } = await emitWithAck('ms:consume', {
    producerId,
    rtpCapabilities: deviceRef.current.rtpCapabilities,
  });

  const consumer = await recvTransportRef.current.consume({
    id: consumerId,
    producerId,
    kind,
    rtpParameters,
  });

  consumersRef.current.set(consumerId, consumer);

  // Create a MediaStream from the consumer's track
  const stream = new MediaStream([consumer.track]);

  // Add to remoteStreams state
  setRemoteStreams(prev => [...prev, { peerId, kind, stream, consumerId }]);

  // IMPORTANT: Resume the consumer (it starts paused by default)
  await emitWithAck('ms:resumeConsumer', { consumerId });
}
```

#### `toggleAudio()` / `toggleVideo()`
```js
function toggleAudio() {
  const audioProducer = [...producersRef.current.values()]
    .find(p => p.kind === 'audio');

  if (audioProducer) {
    if (audioProducer.paused) {
      audioProducer.resume();
      // Tell server: socket.emit('ms:resumeProducer', { producerId })
    } else {
      audioProducer.pause();
      // Tell server: socket.emit('ms:pauseProducer', { producerId })
    }
    setIsAudioEnabled(!audioProducer.paused);
  }
}
```

#### `startScreenShare()`
```js
async function startScreenShare() {
  const screenStream = await navigator.mediaDevices.getDisplayMedia({
    video: { cursor: 'always' },
    audio: false,
  });

  const screenTrack = screenStream.getVideoTracks()[0];

  // Produce with appData to identify this as a screen share
  const producer = await sendTransportRef.current.produce({
    track: screenTrack,
    appData: { source: 'screen' },
  });

  producersRef.current.set(producer.id, producer);
  setScreenStream(screenStream);

  // Handle user clicking "Stop sharing" in the browser UI
  screenTrack.onended = () => stopScreenShare();
}
```

---

### Step 4.6 — Pre-Join Screen (`client/src/components/video/PreJoinScreen.jsx`)

**How to proceed:**

Build a page that shows BEFORE the user enters the room:

```
+--------------------------------------------------+
|                                                    |
|        ┌─────────────────────┐                    |
|        │                     │                    |
|        │    Camera Preview   │                    |
|        │                     │                    |
|        └─────────────────────┘                    |
|                                                    |
|   Camera: [Built-in Webcam ▼]                     |
|   Mic:    [Built-in Mic    ▼]                     |
|   Speaker:[Default         ▼]                     |
|                                                    |
|   🎤 Mic On       📷 Camera On                   |
|                                                    |
|          [ Join Room ]                             |
+--------------------------------------------------+
```

**Steps:**
1. Call `navigator.mediaDevices.getUserMedia({ audio: true, video: true })` to get the stream
2. Display it in a `<video ref={videoRef} autoPlay muted playsInline />` element (muted to avoid feedback)
3. Call `navigator.mediaDevices.enumerateDevices()` to list available cameras, mics, speakers
4. Populate `<select>` dropdowns with device labels
5. When user changes device, stop old tracks and get new stream with the selected `deviceId`
6. Toggle buttons to test mute/camera off
7. "Join Room" button calls `joinRoom(panelId)` from the mediasoup hook

```js
// Get list of devices
const devices = await navigator.mediaDevices.enumerateDevices();
const cameras = devices.filter(d => d.kind === 'videoinput');
const mics = devices.filter(d => d.kind === 'audioinput');
const speakers = devices.filter(d => d.kind === 'audiooutput');

// Switch to a specific camera
const stream = await navigator.mediaDevices.getUserMedia({
  video: { deviceId: { exact: selectedCameraId } },
  audio: { deviceId: { exact: selectedMicId } },
});
```

> [!TIP]
> **`playsInline` is critical** for mobile browsers (especially iOS Safari). Without it, the video opens in fullscreen.

---

### Step 4.7 — Video Grid (`client/src/components/video/VideoGrid.jsx`)

**How to proceed:**

Display all participants' video streams in a responsive grid:

- 1 participant: full width
- 2 participants: side by side
- 3-4: 2×2 grid
- 5-6: 3×2 grid

**CSS approach:**
```css
.video-grid {
  display: grid;
  gap: 8px;
  height: 100%;
  padding: 8px;
}

/* Dynamic grid based on participant count — set via CSS variable */
.video-grid[data-count="1"] { grid-template-columns: 1fr; }
.video-grid[data-count="2"] { grid-template-columns: 1fr 1fr; }
.video-grid[data-count="3"],
.video-grid[data-count="4"] { grid-template-columns: 1fr 1fr; }
.video-grid[data-count="5"],
.video-grid[data-count="6"] { grid-template-columns: 1fr 1fr 1fr; }
```

Each `VideoTile` component:
- Renders a `<video>` element with the participant's stream
- Shows participant name as an overlay label at the bottom
- Shows a muted icon if audio is paused
- Highlights the active speaker (optional, advanced — use audio analysis)
- Has a special "screen share" style that's larger/highlighted

```jsx
function VideoTile({ stream, name, isLocal, isMuted, isScreenShare }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className={`video-tile ${isScreenShare ? 'video-tile--screen' : ''}`}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isLocal} // Always mute local video to prevent echo
      />
      <div className="video-tile__name">
        {isMuted && '🔇 '}{name}{isLocal && ' (You)'}
      </div>
    </div>
  );
}
```

---

### Step 4.8 — Media Controls Bar (`client/src/components/video/MediaControls.jsx`)

A toolbar at the bottom of the room:

```
+--------------------------------------------------------------------+
|  🎤 Mute   📷 Camera Off   🖥️ Share Screen   💬 Chat   🚪 Leave  |
+--------------------------------------------------------------------+
```

**How to proceed:**
- Each button is a toggle that calls the corresponding function from `useMediasoup`
- Active state styling (e.g., muted = red background)
- "Leave" button calls `leaveRoom()` and navigates back to dashboard
- Screen share button: when active, changes to "Stop Sharing" with a different style

**Design tips:**
```css
.media-controls {
  display: flex;
  justify-content: center;
  gap: var(--space-md);
  padding: var(--space-md);
  background: var(--bg-secondary);
  border-top: 1px solid var(--border);
}

.media-btn {
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius-full);
  border: none;
  cursor: pointer;
  background: var(--bg-tertiary);
  color: var(--text-primary);
  transition: all 0.2s ease;
}

.media-btn:hover { background: var(--bg-elevated); }
.media-btn--active { background: var(--error); } /* Red when muted/camera off */
.media-btn--leave { background: var(--error); }
.media-btn--leave:hover { background: #ff6b6b; }
```

---

### Step 4.9 — Room Page Layout (`client/src/pages/interviewer/PanelRoom.jsx`)

**How to proceed:**

Compose the room page from the components:

```
+------------------------------------------------------------------+
| Panel Header: Panel Name | Drive Name | Participant Count        |
+------------------------------------------------------------------+
|                                          |                        |
|                                          |  Sidebar (togglable):  |
|           Video Grid                     |  - Chat Panel          |
|           (fills remaining space)        |  - Candidate Queue     |
|                                          |  - (Phase 5)           |
|                                          |                        |
+------------------------------------------------------------------+
| Media Controls Bar                                                |
+------------------------------------------------------------------+
```

**Layout approach:**
```css
.room-layout {
  display: grid;
  grid-template-rows: auto 1fr auto; /* header, main, controls */
  height: 100vh;
}

.room-main {
  display: grid;
  grid-template-columns: 1fr 350px; /* video grid + sidebar */
  overflow: hidden;
}

/* When sidebar is hidden */
.room-main--no-sidebar {
  grid-template-columns: 1fr;
}
```

---

## Sub-step Verification Checklist

Work through these one at a time. Don't proceed until each works:

### Step 4a — Audio Only
- [ ] Open two browser tabs, both "join" the same panel
- [ ] You can hear yourself in the other tab (use headphones to avoid feedback!)
- [ ] Server logs show: worker created, router created, 2 transports per client, producers and consumers created

### Step 4b — Add Video
- [ ] Both tabs show each other's camera feed
- [ ] Video plays smoothly (no freezing)
- [ ] `<video>` elements are rendering correctly

### Step 4c — Multiple Participants
- [ ] Open 3-4 tabs, all join the same panel
- [ ] All participants see/hear everyone else
- [ ] New joiners see existing participants
- [ ] When someone leaves, their video tile disappears for everyone

### Step 4d — Screen Sharing
- [ ] Click "Share Screen" → browser shows screen picker → stream appears for others
- [ ] Only one person can share at a time
- [ ] Screen share appears in a distinct tile
- [ ] Clicking "Stop Sharing" (or the browser's stop button) removes the share

### Step 4e — Media Controls
- [ ] Mute audio → microphone icon shows muted, others can't hear you
- [ ] Disable camera → video tile shows placeholder, others see black/placeholder
- [ ] Controls toggle correctly on/off

### Step 4f — Pre-Join Screen
- [ ] Camera preview shows before joining
- [ ] Device dropdowns list available devices
- [ ] Switching devices updates the preview
- [ ] "Join Room" transitions to the room view

---

## Common Pitfalls

1. **`Cannot read property 'rtpCapabilities' of undefined`** — You're trying to use the Device before loading it. Make sure `device.load()` completes before any produce/consume calls.

2. **No audio/video in consumer** — Consumer starts **paused** by default. You must call `consumer.resume()` on the server side AND the client side. The server side is the one people forget.

3. **Echo/feedback** — Always set `muted` on the local `<video>` element. Your own audio comes back through the SFU.

4. **Black video tiles** — Check that `srcObject` is being set AFTER the `<video>` element renders. Use a `useEffect` with the stream as a dependency.

5. **ICE connection failures** — Check that the RTC port range (40000-49999) is open in your firewall. In Docker, you need to expose these ports. For local dev, this usually isn't an issue.

6. **Transport already connected** — The `'connect'` event on a transport fires only ONCE. If you wire up the handler inside a render loop, it'll try to connect multiple times. Use refs to ensure one-time setup.

7. **mediasoup Worker crashes on Windows** — mediasoup's C++ worker needs to be built for your platform. If you see crashes, try running the server inside Docker instead.

> [!IMPORTANT]
> **Debugging tip:** Enable mediasoup debug logging by setting the environment variable: `DEBUG=mediasoup* node src/index.js`. This gives you incredibly detailed logs about every transport, producer, and consumer lifecycle event.

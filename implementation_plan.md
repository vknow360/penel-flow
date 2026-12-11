# PanelFlow — Implementation Plan

A WebRTC-powered interview management platform for college societies. Replaces Google Meet with a custom-built solution featuring panel-based interview rooms, candidate queuing, real-time chat, and structured evaluations.

---

## Tech Stack Summary

| Layer | Technology | Why |
|---|---|---|
| **Frontend** | Vite + React (JS) | Fast dev server, SPA for real-time app |
| **Backend** | Express.js | Flexible, widely supported, works with mediasoup |
| **Database** | PostgreSQL + Prisma ORM | Relational data model, type-safe queries |
| **SFU (Video)** | mediasoup | Node.js-native SFU, full control, great docs |
| **Signaling + Chat** | Socket.IO | Built-in rooms, auto-reconnect, event namespacing |
| **Cache + Scaling** | Redis | Socket.IO adapter, room state cache, rate limiting |
| **Email** | Nodemailer | Account credential delivery |
| **Auth** | JWT (access + refresh tokens) | Stateless, works with Socket.IO |
| **Deployment** | Docker Compose | PostgreSQL + Redis + Node.js bundled together |
| **Theme** | Dark mode only | Premium dev-oriented aesthetic |

---

## Architecture Overview

```mermaid
graph TB
    subgraph Client["Client (Vite + React)"]
        UI["React SPA"]
        OIOW["mediasoup-client"]
    end

    subgraph Server["Node.js Server"]
        API["Express REST API"]
        SIO["Socket.IO Server"]
        MS["mediasoup Workers"]
        EMAIL["Nodemailer"]
    end

    subgraph Data["Data Layer"]
        PG["PostgreSQL"]
        RD["Redis"]
    end

    UI --> API
    UI <--> SIO
    OIOW <--> MS
    SIO <--> RD
    API --> PG
    API --> EMAIL
    SIO --> PG
    MS --> OIOW
```

### How mediasoup Works (Learning Guide)

> [!NOTE]
> **SFU Concept**: In a mesh topology, every peer sends their streams to every other peer (N×N connections). An SFU (Selective Forwarding Unit) acts as a central hub — each peer sends their stream **once** to the server, and the server **forwards** it to all other peers. This means each client only has 1 upload + N downloads, drastically reducing bandwidth.

**mediasoup key concepts you'll learn:**
1. **Worker** — A C++ subprocess that handles media. You create 1 worker per CPU core.
2. **Router** — Represents a "room". Each panel gets its own Router. A Router can receive/forward media.
3. **Transport** — A connection between a client and the Router. Each client needs a **send transport** (to publish) and a **receive transport** (to consume).
4. **Producer** — A media stream being sent TO the server (e.g., your camera/mic).
5. **Consumer** — A media stream being received FROM the server (e.g., another person's camera/mic).

**Signaling flow (what Socket.IO handles):**
```
Client A wants to share camera:
1. Client A → Server: "getRouterRtpCapabilities" (what codecs does this room support?)
2. Client A → Server: "createTransport" (I need a send transport)
3. Server → Client A: Here are the transport params (ICE candidates, DTLS)
4. Client A → Server: "connectTransport" (here's my DTLS params)
5. Client A → Server: "produce" (I'm sending a video track with these RTP params)
6. Server → All other clients: "newProducer" (Client A is sharing video!)
7. Client B → Server: "createTransport" (I need a receive transport)
8. Client B → Server: "consume" (I want Client A's video)
9. Server → Client B: Here's the consumer with RTP params to decode the stream
```

---

## Data Model

```mermaid
erDiagram
    User {
        uuid id PK
        string email UK
        string passwordHash
        enum role "ADMIN | INTERVIEWER | CANDIDATE"
        string name
        boolean mustChangePassword
        timestamp createdAt
        timestamp updatedAt
    }

    Drive {
        uuid id PK
        string name
        string description
        enum status "DRAFT | ACTIVE | COMPLETED"
        uuid createdBy FK
        json evaluationCriteria "Array of criterion names"
        timestamp createdAt
        timestamp updatedAt
    }

    Panel {
        uuid id PK
        uuid driveId FK
        string name
        enum status "PENDING | ACTIVE | COMPLETED"
        timestamp activatedAt
        timestamp completedAt
        timestamp createdAt
    }

    PanelInterviewer {
        uuid id PK
        uuid panelId FK
        uuid userId FK
        timestamp assignedAt
    }

    PanelCandidate {
        uuid id PK
        uuid panelId FK
        uuid userId FK
        int queueOrder
        enum status "WAITING | IN_ROOM | COMPLETED | SKIPPED"
        timestamp joinedAt
        timestamp leftAt
        timestamp assignedAt
    }

    ChatMessage {
        uuid id PK
        uuid panelId FK
        uuid senderId FK
        string content
        timestamp sentAt
    }

    Evaluation {
        uuid id PK
        uuid panelId FK
        uuid candidateId FK
        uuid interviewerId FK
        json scores "Record of criterion:score (1-5)"
        string notes
        enum verdict "SELECT | REJECT | HOLD"
        timestamp createdAt
        timestamp updatedAt
    }

    User ||--o{ Drive : "creates"
    Drive ||--o{ Panel : "contains"
    Panel ||--o{ PanelInterviewer : "has"
    Panel ||--o{ PanelCandidate : "has"
    Panel ||--o{ ChatMessage : "has"
    Panel ||--o{ Evaluation : "has"
    User ||--o{ PanelInterviewer : "assigned as"
    User ||--o{ PanelCandidate : "assigned as"
    User ||--o{ ChatMessage : "sends"
    User ||--o{ Evaluation : "evaluates"
    User ||--o{ Evaluation : "is evaluated"
```

### Redis State (Volatile, Real-time)

Stored in Redis (not PostgreSQL) because it changes rapidly:

```
room:{panelId}:participants  → Set of { userId, role, socketId, producerIds }
room:{panelId}:currentCandidate → userId of the candidate currently in the room
room:{panelId}:queue → Ordered list of candidate userIds waiting
room:{panelId}:interviewTimes → List of durations (ms) for wait-time estimation
```

---

## Monorepo Structure

```
panelflow/
├── docker-compose.yml
├── .env.example
├── README.md
│
├── client/                          # Vite + React frontend
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── index.css                # Global styles + CSS variables (dark theme)
│       ├── api/                     # Axios instance + API call functions
│       │   ├── axios.js
│       │   ├── auth.js
│       │   ├── drives.js
│       │   ├── panels.js
│       │   ├── users.js
│       │   └── evaluations.js
│       ├── context/                 # React contexts
│       │   ├── AuthContext.jsx
│       │   └── SocketContext.jsx
│       ├── hooks/                   # Custom hooks
│       │   ├── useAuth.js
│       │   ├── useSocket.js
│       │   └── useMediasoup.js      # All mediasoup-client logic
│       ├── pages/                   # Route-level components
│       │   ├── LoginPage.jsx
│       │   ├── ChangePasswordPage.jsx
│       │   ├── admin/
│       │   │   ├── AdminDashboard.jsx
│       │   │   ├── DriveManager.jsx
│       │   │   ├── PanelManager.jsx
│       │   │   ├── UserManager.jsx
│       │   │   ├── LiveMonitor.jsx
│       │   │   └── EvaluationReport.jsx
│       │   ├── interviewer/
│       │   │   ├── InterviewerDashboard.jsx
│       │   │   └── PanelRoom.jsx
│       │   └── candidate/
│       │       ├── CandidateDashboard.jsx
│       │       └── WaitingRoom.jsx
│       ├── components/              # Reusable UI components
│       │   ├── common/
│       │   │   ├── Button.jsx
│       │   │   ├── Modal.jsx
│       │   │   ├── Toast.jsx
│       │   │   ├── Spinner.jsx
│       │   │   └── ProtectedRoute.jsx
│       │   ├── video/
│       │   │   ├── VideoGrid.jsx
│       │   │   ├── VideoTile.jsx
│       │   │   ├── PreJoinScreen.jsx
│       │   │   ├── MediaControls.jsx
│       │   │   └── ScreenShareView.jsx
│       │   ├── chat/
│       │   │   ├── ChatPanel.jsx
│       │   │   └── ChatMessage.jsx
│       │   ├── queue/
│       │   │   ├── CandidateQueue.jsx
│       │   │   └── QueueCard.jsx
│       │   └── evaluation/
│       │       ├── EvaluationForm.jsx
│       │       └── EvaluationTable.jsx
│       └── utils/
│           ├── constants.js
│           └── helpers.js
│
├── server/                          # Express.js backend
│   ├── package.json
│   ├── Dockerfile
│   └── src/
│       ├── index.js                 # Entry point — Express + HTTP + Socket.IO + mediasoup
│       ├── config/
│       │   ├── env.js               # Environment variable validation
│       │   ├── mediasoup.js         # mediasoup worker/router/transport settings
│       │   └── redis.js             # Redis client setup
│       ├── prisma/
│       │   └── schema.prisma        # Prisma schema (all tables defined here)
│       ├── middleware/
│       │   ├── auth.js              # JWT verification middleware
│       │   ├── rbac.js              # Role-based access control
│       │   ├── validate.js          # Request body validation (Joi/Zod)
│       │   └── errorHandler.js      # Global error handler
│       ├── routes/
│       │   ├── auth.routes.js       # POST /login, POST /refresh, POST /logout
│       │   ├── user.routes.js       # CRUD users (admin only)
│       │   ├── drive.routes.js      # CRUD drives (admin only)
│       │   ├── panel.routes.js      # CRUD panels, assign interviewers/candidates
│       │   └── evaluation.routes.js # CRUD evaluations, export CSV
│       ├── controllers/
│       │   ├── auth.controller.js
│       │   ├── user.controller.js
│       │   ├── drive.controller.js
│       │   ├── panel.controller.js
│       │   └── evaluation.controller.js
│       ├── services/
│       │   ├── auth.service.js      # Password hashing, JWT generation
│       │   ├── email.service.js     # Nodemailer — send credentials
│       │   ├── mediasoup.service.js  # Worker pool, router management
│       │   └── queue.service.js     # Candidate queue logic + wait time calc
│       ├── socket/
│       │   ├── index.js             # Socket.IO setup + auth middleware
│       │   ├── handlers/
│       │   │   ├── room.handler.js       # Join/leave room, participant tracking
│       │   │   ├── signaling.handler.js  # mediasoup signaling (transport, produce, consume)
│       │   │   ├── chat.handler.js       # Send/receive messages
│       │   │   ├── queue.handler.js      # Queue operations (next, prev, kick, reorder)
│       │   │   └── media.handler.js      # Mute/unmute, screen share start/stop
│       │   └── middleware/
│       │       └── socketAuth.js    # Verify JWT on socket connection
│       └── utils/
│           ├── constants.js
│           ├── errors.js            # Custom error classes
│           └── logger.js            # Winston/Pino logger
│
└── shared/                          # Shared between client & server
    ├── package.json
    ├── socketEvents.js              # All Socket.IO event name constants
    ├── roles.js                     # Role enums
    └── validation.js                # Shared validation schemas (Joi/Zod)
```

---

## Phased Implementation

Each phase has a **detailed guide** with step-by-step instructions, code skeletons, conceptual explanations, and verification checklists. These are designed so you can write the code yourself with enough context to proceed confidently.

| Phase | Focus | Timeline | Detailed Guide |
|---|---|---|---|
| **1** | Foundation — monorepo, Docker, Prisma, Express, React shell | Week 1 | [phase1_foundation.md](file:///C:/Users/vknow/.gemini/antigravity-ide/brain/d6dd1680-8809-4dea-8bd5-a8c9f8d9d305/phase1_foundation.md) |
| **2** | Auth — JWT, user management, email, RBAC, React auth | Week 2 | [phase2_auth.md](file:///C:/Users/vknow/.gemini/antigravity-ide/brain/d6dd1680-8809-4dea-8bd5-a8c9f8d9d305/phase2_auth.md) |
| **3** | Admin Dashboard — drives, panels, assignments, queue ordering | Week 3 | [phase3_admin_dashboard.md](file:///C:/Users/vknow/.gemini/antigravity-ide/brain/d6dd1680-8809-4dea-8bd5-a8c9f8d9d305/phase3_admin_dashboard.md) |
| **4** | ⭐ Panel Room — mediasoup SFU, video/audio, screen share | Weeks 4–5 | [phase4_panel_room.md](file:///C:/Users/vknow/.gemini/antigravity-ide/brain/d6dd1680-8809-4dea-8bd5-a8c9f8d9d305/phase4_panel_room.md) |
| **5** | Queue & Chat — waiting room, live queue, chat, controls | Week 6 | [phase5_queue_chat.md](file:///C:/Users/vknow/.gemini/antigravity-ide/brain/d6dd1680-8809-4dea-8bd5-a8c9f8d9d305/phase5_queue_chat.md) |
| **6** | Evaluations & Polish — scoring, CSV export, edge cases | Week 7 | [phase6_evaluations_polish.md](file:///C:/Users/vknow/.gemini/antigravity-ide/brain/d6dd1680-8809-4dea-8bd5-a8c9f8d9d305/phase6_evaluations_polish.md) |

Each guide includes:
- 📖 **Concepts to understand** before writing code
- 🔨 **Step-by-step tasks** with code skeletons and "how to proceed" pointers
- ⚠️ **Common pitfalls** specific to that phase
- ✅ **Verification checklist** to confirm the phase is complete

---

## Key Design Decisions & Rationale

### Why mediasoup over other SFUs?
- **Node.js native** — no separate server process, deeply integrated with your Express/Socket.IO app
- **Fine-grained control** — you decide when to create/destroy transports, producers, consumers
- **Learning value** — you understand every WebRTC concept because nothing is abstracted away

### Why Redis for room state instead of PostgreSQL?
- Room state changes **multiple times per second** (participants joining/leaving, queue updates, media state)
- PostgreSQL writes would be too slow and create unnecessary disk I/O
- Redis is in-memory, supports pub/sub (for Socket.IO adapter), and data naturally expires when rooms close

### Why Socket.IO over raw WebSockets?
- **Rooms** — `socket.join('panel:uuid')` + `io.to('panel:uuid').emit(...)` maps perfectly to panels
- **Auto-reconnect** — critical for video calls where network blips are common
- **Event-based API** — `socket.on('nextCandidate', ...)` is much cleaner than parsing raw WS messages
- **Fallback** — automatically falls back to HTTP long-polling if WebSocket fails

### Auth on Socket.IO connections
- JWT is sent as a query param or in the `auth` object during `socket.connect()`
- Server validates it in Socket.IO middleware before allowing the connection
- On token expiry, client disconnects, refreshes the JWT via HTTP, and reconnects

---

## Verification Plan

### Per-Phase Testing

| Phase | Verification |
|---|---|
| 1 - Foundation | `docker compose up` boots all services, Prisma migrations run, client loads at localhost:5173 |
| 2 - Auth | Login flow works, protected routes redirect, refresh token rotation works, admin can create users |
| 3 - Admin Dashboard | Full CRUD for drives/panels, candidate assignment with ordering, interviewer assignment |
| 4 - Panel Room | 2+ browser tabs can video chat through mediasoup SFU, screen sharing works, media controls work |
| 5 - Queue & Chat | Candidate sees queue position updating live, "Join Now" appears at their turn, chat messages persist from join-time, interviewer can next/prev/kick |
| 6 - Evaluations | Form submits correctly, admin sees all evaluations, CSV export downloads correctly |

### Manual Verification
- Open 4 browser tabs: 1 admin, 2 interviewers, 1 candidate
- Admin creates drive → creates panel → assigns interviewers and candidates
- Interviewers join and activate panel
- Candidate sees queue → gets "Join Now" → joins room → video/audio/screen share works
- Interviewers evaluate → kick → next candidate enters
- Admin views evaluation report and exports CSV

### Automated Tests
```bash
# Server unit tests (Jest)
cd server && npm test

# API integration tests (Supertest)
cd server && npm run test:integration

# Client component tests (Vitest + React Testing Library)
cd client && npm test
```

---

## Future Enhancements (Post-MVP)

These are explicitly **out of scope** for the initial build but documented for future phases:

- 🎥 **Session recording** — Server-side recording with mediasoup + FFmpeg
- 📊 **Analytics dashboard** — Interview duration stats, wait time trends, pass rates
- 🔐 **OAuth/SSO** — Login via college Google Workspace
- 📱 **Mobile app** — React Native wrapper for candidates
- 🌐 **TURN server** — Deploy Coturn for NAT traversal in restrictive networks
- 🤖 **AI features** — Auto-transcription, sentiment analysis during interviews

> [!WARNING]
> **TURN Server Note**: mediasoup uses WebRTC which requires STUN/TURN servers for NAT traversal. For local/campus networks, free STUN servers (Google's `stun:stun.l.google.com:19302`) usually suffice. For production over the internet, you'll need to deploy a TURN server (Coturn) or use a service like Twilio's TURN. This is a Phase 4 concern — start with STUN and add TURN if you encounter connectivity issues.

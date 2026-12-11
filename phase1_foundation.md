# Phase 1 — Foundation & Dev Environment

**Goal:** Get the monorepo scaffolded, Docker Compose running, database schema migrated, Express server responding, and React shell rendering with dark theme.

**What you'll learn:** Docker Compose orchestration, Prisma ORM fundamentals, monorepo project structuring, CSS custom properties for theming.

**Estimated time:** 5–7 days

---

## Concepts to Understand First

### Docker Compose
Docker Compose lets you define multiple services (PostgreSQL, Redis, your Node server) in one `docker-compose.yml` and start them all with `docker compose up`. Each service runs in an isolated container but they can talk to each other via a shared network.

> [!TIP]
> **Read before starting:**
> - [Docker Compose quickstart](https://docs.docker.com/compose/gettingstarted/) — 10 min read
> - [Prisma getting started with PostgreSQL](https://www.prisma.io/docs/getting-started/setup-prisma/start-from-scratch/relational-databases-typescript-postgresql) — follow along

### Prisma ORM
Prisma is a database toolkit. You write your schema in a `.prisma` file (like a blueprint), then run `npx prisma migrate dev` to create the actual tables. You then use the generated `PrismaClient` to query the DB with JS — no raw SQL needed (but you can if you want).

### Monorepo Structure
We're using a simple monorepo — one root `package.json` with npm workspaces pointing to `/client`, `/server`, and `/shared`. This lets packages import from each other.

---

## Step-by-Step Guide

### Step 1.1 — Initialize the Root Monorepo

Create the root directory and initialize it:

```bash
mkdir panelflow && cd panelflow
npm init -y
```

Edit `package.json` to add workspaces:

```json
{
  "name": "panelflow",
  "private": true,
  "workspaces": ["client", "server", "shared"]
}
```

Create the subdirectories:

```bash
mkdir client server shared
```

**Pointer:** npm workspaces let you run commands in child packages from the root, e.g., `npm run dev -w server` runs the `dev` script in the server package.

---

### Step 1.2 — Scaffold the Shared Package

```bash
cd shared && npm init -y
```

Create three files here:

#### `shared/socketEvents.js`
Define ALL Socket.IO event names as constants. This prevents typos when the same event name is used on both client and server.

```js
// Organize by feature domain
module.exports = {
  // Connection
  CONNECTION: 'connection',
  DISCONNECT: 'disconnect',

  // Room lifecycle
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  ROOM_PARTICIPANT_JOINED: 'room:participant-joined',
  ROOM_PARTICIPANT_LEFT: 'room:participant-left',

  // mediasoup signaling (you'll use these in Phase 4)
  MS_GET_ROUTER_CAPABILITIES: 'ms:getRouterCapabilities',
  MS_CREATE_TRANSPORT: 'ms:createTransport',
  MS_CONNECT_TRANSPORT: 'ms:connectTransport',
  MS_PRODUCE: 'ms:produce',
  MS_CONSUME: 'ms:consume',
  MS_CLOSE_PRODUCER: 'ms:closeProducer',
  MS_NEW_PRODUCER: 'ms:newProducer',

  // Chat
  CHAT_SEND: 'chat:send',
  CHAT_RECEIVE: 'chat:receive',

  // Queue
  QUEUE_UPDATE: 'queue:update',
  QUEUE_NEXT: 'queue:next',
  QUEUE_PREV: 'queue:prev',
  QUEUE_KICK: 'queue:kick',
  QUEUE_REORDER: 'queue:reorder',
  QUEUE_YOUR_TURN: 'queue:yourTurn',
  QUEUE_SKIPPED: 'queue:skipped',

  // Media controls
  MEDIA_TOGGLE_AUDIO: 'media:toggleAudio',
  MEDIA_TOGGLE_VIDEO: 'media:toggleVideo',
  MEDIA_SCREEN_SHARE_START: 'media:screenShareStart',
  MEDIA_SCREEN_SHARE_STOP: 'media:screenShareStop',
};
```

#### `shared/roles.js`
```js
const ROLES = {
  ADMIN: 'ADMIN',
  INTERVIEWER: 'INTERVIEWER',
  CANDIDATE: 'CANDIDATE',
};

module.exports = { ROLES };
```

#### `shared/validation.js`
Leave this mostly empty for now. You'll add Zod/Joi schemas here in Phase 2.

```js
// Shared validation schemas — to be populated in Phase 2
module.exports = {};
```

**Pointer:** The shared package is intentionally simple. Its main value is preventing the bug where the client emits `"room:join"` but the server listens for `"room:Join"` — a typo you'd spend hours debugging.

---

### Step 1.3 — Scaffold the Server

```bash
cd server && npm init -y
```

Install core dependencies:

```bash
npm install express cors dotenv prisma @prisma/client socket.io ioredis winston
npm install -D nodemon
```

Set up the folder structure:

```
server/
├── src/
│   ├── index.js              # Entry point
│   ├── config/
│   │   ├── env.js            # Load & validate env vars
│   │   └── redis.js          # Redis client
│   ├── prisma/
│   │   └── schema.prisma     # Database schema
│   ├── middleware/
│   │   └── errorHandler.js   # Global error handler
│   ├── routes/               # (empty for now, Phase 2)
│   ├── controllers/          # (empty for now, Phase 2)
│   ├── services/             # (empty for now, Phase 2)
│   ├── socket/
│   │   └── index.js          # Socket.IO bootstrap (basic)
│   └── utils/
│       ├── errors.js         # Custom error classes
│       └── logger.js         # Winston logger setup
```

#### `server/src/utils/logger.js` — How to proceed:
- Use the `winston` library to create a logger with two transports: `Console` (for dev) and optionally `File` (for production)
- Set the log level from an env var (`LOG_LEVEL` defaulting to `'info'`)
- Export the logger instance so every file can `const logger = require('./utils/logger')`

#### `server/src/utils/errors.js` — How to proceed:
- Create a base `AppError` class extending `Error` with `statusCode` and `isOperational` properties
- Create subclasses: `BadRequestError(400)`, `UnauthorizedError(401)`, `ForbiddenError(403)`, `NotFoundError(404)`
- These let you `throw new NotFoundError('Panel not found')` anywhere and the error handler catches it

```js
// Skeleton to get you started
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true; // vs programmer bugs
    Error.captureStackTrace(this, this.constructor);
  }
}
```

#### `server/src/middleware/errorHandler.js` — How to proceed:
- This is an Express error middleware (`(err, req, res, next)` — 4 args)
- If `err.isOperational`, respond with `err.statusCode` and `err.message`
- Otherwise, log the full error and respond with 500 "Internal Server Error"
- In development, include the stack trace in the response; in production, don't

#### `server/src/config/env.js` — How to proceed:
- Use `dotenv` to load `.env`
- Export an object with all required env vars: `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `PORT`, `SMTP_HOST`, etc.
- Validate that required vars are present; throw at startup if not (fail fast!)

#### `server/src/config/redis.js` — How to proceed:
- Create a Redis client using `ioredis`: `new Redis(process.env.REDIS_URL)`
- Listen for `'connect'`, `'error'` events and log them
- Export the client instance

#### `server/src/index.js` — How to proceed:
This is the main entry point. The order of setup matters:

```js
// 1. Load env vars FIRST
require('./config/env');

// 2. Create Express app
const express = require('express');
const { createServer } = require('http');
const app = express();
const httpServer = createServer(app);

// 3. Middleware
app.use(express.json());
app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));

// 4. Routes (empty for now — add a health check)
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// 5. Error handler (MUST be last middleware)
app.use(errorHandler);

// 6. Start server
httpServer.listen(PORT, () => logger.info(`Server running on port ${PORT}`));
```

> [!IMPORTANT]
> **Why `createServer(app)`?** Socket.IO and mediasoup both need the raw `http.Server` instance, not the Express `app`. Express normally creates one internally, but we need to pass the same server to both Express and Socket.IO.

Add a `dev` script to `package.json`:

```json
"scripts": {
  "dev": "nodemon src/index.js"
}
```

---

### Step 1.4 — Write the Prisma Schema

Initialize Prisma:

```bash
cd server
npx prisma init
```

This creates `prisma/schema.prisma` and a `.env` with `DATABASE_URL`.

Now write the full schema. Here's how to approach each model:

#### Users
```prisma
model User {
  id                String   @id @default(uuid())
  email             String   @unique
  passwordHash      String
  name              String
  role              Role
  mustChangePassword Boolean @default(true)
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  // Relations — add these after defining the other models
}

enum Role {
  ADMIN
  INTERVIEWER
  CANDIDATE
}
```

**Pointer for the remaining models:**

- **Drive** — Has `name`, `description`, `status` (enum: `DRAFT`, `ACTIVE`, `COMPLETED`), `evaluationCriteria` (use `Json` type — this stores the array of criterion names like `["Communication", "Technical", "Problem Solving"]`), and a `createdBy` relation to User.

- **Panel** — Belongs to a Drive. Has `name`, `status` (enum: `PENDING`, `ACTIVE`, `COMPLETED`), `activatedAt` and `completedAt` (both optional DateTime).

- **PanelInterviewer** — Join table. Has `panelId` + `userId` + `assignedAt`. Add a `@@unique([panelId, userId])` to prevent duplicate assignments.

- **PanelCandidate** — Has `panelId` + `userId` + `queueOrder` (Int) + `status` (enum: `WAITING`, `IN_ROOM`, `COMPLETED`, `SKIPPED`) + `joinedAt`/`leftAt` (optional). Add `@@unique([panelId, userId])`.

- **ChatMessage** — Has `panelId` + `senderId` (relation to User) + `content` (String) + `sentAt` (DateTime).

- **Evaluation** — Has `panelId` + `candidateId` + `interviewerId` (both relations to User) + `scores` (Json — `{"Communication": 4, "Technical": 5}`) + `notes` (String, optional) + `verdict` (enum: `SELECT`, `REJECT`, `HOLD`). Add `@@unique([panelId, candidateId, interviewerId])` to ensure one evaluation per interviewer per candidate per panel.

> [!TIP]
> **Prisma relations:** When defining relations, both sides need a field. For example, a Panel belongs to a Drive:
> ```prisma
> model Panel {
>   driveId String
>   drive   Drive @relation(fields: [driveId], references: [id])
> }
> model Drive {
>   panels Panel[] // The other side
> }
> ```
> Think of it as: the model with the foreign key (`driveId`) has `@relation(fields, references)`, the other side just has the array.

After writing the schema, run:

```bash
npx prisma migrate dev --name init
```

This creates the tables in PostgreSQL. Verify with:

```bash
npx prisma studio
```

This opens a GUI at `localhost:5555` where you can browse your tables.

---

### Step 1.5 — Scaffold the Client

From the root:

```bash
npm create vite@latest client -- --template react
cd client && npm install
npm install react-router-dom axios socket.io-client
```

Set up the folder structure:

```
client/src/
├── main.jsx              # ReactDOM.createRoot
├── App.jsx               # Router setup
├── index.css             # Global styles + dark theme
├── api/                  # (empty for now)
├── context/              # (empty for now)
├── hooks/                # (empty for now)
├── pages/
│   └── LoginPage.jsx     # Placeholder
├── components/
│   └── common/
│       └── Spinner.jsx   # Simple loading spinner
└── utils/
    └── constants.js
```

#### `client/src/index.css` — Dark Theme System

This is where you define your design system. Use CSS custom properties (variables) so every component uses consistent colors:

```css
/* Approach: Define all colors, spacing, radii, shadows as variables on :root */
:root {
  /* Background layers (darkest to lightest) */
  --bg-primary: #0a0a0f;        /* Page background */
  --bg-secondary: #12121a;      /* Cards, panels */
  --bg-tertiary: #1a1a2e;       /* Inputs, hover states */
  --bg-elevated: #22223a;       /* Modals, dropdowns */

  /* Text */
  --text-primary: #e8e8ed;
  --text-secondary: #8888a0;
  --text-muted: #55556a;

  /* Accent — pick a vibrant primary color */
  --accent: #6c5ce7;            /* Purple — feels premium/techy */
  --accent-hover: #7c6ef7;
  --accent-glow: rgba(108, 92, 231, 0.3);

  /* Status colors */
  --success: #00d48a;
  --warning: #ffc107;
  --error: #ff4757;

  /* Borders */
  --border: #2a2a3e;
  --border-hover: #3a3a52;

  /* Spacing scale */
  --space-xs: 4px;
  --space-sm: 8px;
  --space-md: 16px;
  --space-lg: 24px;
  --space-xl: 32px;
  --space-2xl: 48px;

  /* Border radius */
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 16px;
  --radius-full: 9999px;

  /* Shadows */
  --shadow-sm: 0 2px 8px rgba(0, 0, 0, 0.3);
  --shadow-md: 0 4px 16px rgba(0, 0, 0, 0.4);
  --shadow-lg: 0 8px 32px rgba(0, 0, 0, 0.5);

  /* Typography */
  --font-sans: 'Inter', -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', 'Fira Code', monospace;
}
```

**Pointer:** Import Inter font in `index.html`:
```html
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
```

Then add base reset styles:
```css
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: var(--font-sans);
  background: var(--bg-primary);
  color: var(--text-primary);
  line-height: 1.6;
}
```

#### `client/src/App.jsx` — How to proceed:
- Set up `react-router-dom` with `BrowserRouter` and define placeholder routes:
  - `/` → LoginPage
  - `/change-password` → placeholder
  - `/admin/*` → placeholder
  - `/interviewer/*` → placeholder
  - `/candidate/*` → placeholder
- Each page can just be a `<div>` with the page name for now

> [!TIP]
> **Vite proxy:** Configure `vite.config.js` to proxy `/api` requests to your Express server so you don't deal with CORS during development:
> ```js
> export default defineConfig({
>   plugins: [react()],
>   server: {
>     proxy: {
>       '/api': 'http://localhost:3001',
>       '/socket.io': { target: 'http://localhost:3001', ws: true }
>     }
>   }
> })
> ```

---

### Step 1.6 — Docker Compose

Create `docker-compose.yml` at the project root:

**How to proceed:**
- Define 3 services: `postgres`, `redis`, and `server`
- For `postgres`: use `postgres:16-alpine` image, set `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` env vars, mount a volume for data persistence, expose port 5432
- For `redis`: use `redis:7-alpine` image, expose port 6379
- For `server`: build from `./server/Dockerfile` (or use `node:20-alpine` image with a volume mount for hot reload during dev)
- Define a shared network so services can reach each other by name (e.g., the server connects to postgres at `postgres://postgres:password@postgres:5432/panelflow`)
- Add a `depends_on` so the server waits for postgres and redis

Also create a `server/Dockerfile`:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npx prisma generate
EXPOSE 3001
CMD ["npm", "run", "dev"]
```

Create a `.env.example` at the root with all required variables documented:

```env
# Database
DATABASE_URL=postgresql://postgres:password@localhost:5432/panelflow

# Redis
REDIS_URL=redis://localhost:6379

# Server
PORT=3001
NODE_ENV=development
JWT_SECRET=your-secret-key-change-in-production
JWT_REFRESH_SECRET=another-secret-key

# Client
CLIENT_URL=http://localhost:5173

# Email (Phase 2)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

> [!TIP]
> **Dev workflow tip:** During active development, you might prefer running only Postgres and Redis in Docker, and running the Node server + client directly on your machine (faster hot-reload). You can create a `docker-compose.dev.yml` that only has postgres and redis, and use `docker compose -f docker-compose.dev.yml up`.

---

### Step 1.7 — Basic Socket.IO Setup

Create `server/src/socket/index.js`:

**How to proceed:**
- Import `Server` from `socket.io`
- Import `createAdapter` from `@socket.io/redis-adapter` and your redis client
- Create a function `initializeSocket(httpServer)` that:
  1. Creates a Socket.IO server with CORS config
  2. Attaches the Redis adapter (this is what lets Socket.IO scale across multiple Node processes later)
  3. Listens for `connection` event and logs it
  4. Returns the `io` instance
- Call this function from `server/src/index.js` after creating the HTTP server

```js
// Skeleton
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');

function initializeSocket(httpServer, redisClient) {
  const io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL, credentials: true },
  });

  // Redis adapter for scaling
  const pubClient = redisClient.duplicate();
  const subClient = redisClient.duplicate();
  io.adapter(createAdapter(pubClient, subClient));

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);
    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.id}`);
    });
  });

  return io;
}
```

Install the adapter:
```bash
npm install @socket.io/redis-adapter
```

---

## Checkpoint — How to Verify Phase 1 is Complete

Run through this checklist:

- [ ] `docker compose up` starts PostgreSQL, Redis, and server without errors
- [ ] `curl http://localhost:3001/api/health` returns `{"status":"ok"}`
- [ ] `npx prisma studio` opens and shows all your tables (empty but correctly structured)
- [ ] `cd client && npm run dev` loads the React app at `localhost:5173` with dark background
- [ ] Navigating to `/` shows the login page placeholder
- [ ] Server logs show "Socket connected" when you open the client (add a test connection in main.jsx temporarily)
- [ ] The shared package's constants are importable from both client and server

> [!NOTE]
> **Don't try to make things perfect.** Phase 1 is about getting the skeleton up. You'll refine and add to it in every subsequent phase. If your health check works and Prisma Studio shows your tables, you're done!

---

## Common Pitfalls

1. **Prisma `generate` vs `migrate`** — `prisma generate` creates the JS client code. `prisma migrate dev` creates the actual DB tables AND runs generate. Always migrate first.

2. **Docker networking** — Inside Docker, services talk via service names (`postgres`, `redis`), not `localhost`. Your `DATABASE_URL` in docker should use `postgres` as the host. Outside Docker (running server directly), use `localhost`.

3. **npm workspaces gotcha** — When installing a package in a specific workspace, use `npm install <pkg> -w server`. Installing from root without `-w` installs in the root `node_modules`.

4. **Vite proxy** — The proxy only works during `npm run dev`. In production, you'd serve the built client from the Express server or a reverse proxy like nginx.

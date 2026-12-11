# Phase 5 — Candidate Queue, Chat & Room Controls

**Goal:** Candidates see a waiting room with live queue position and estimated wait time, interviewers manage the queue (next/prev/kick/reorder), in-room chat works with join-time visibility, and admin can monitor all active panels.

**What you'll learn:** Real-time state synchronization patterns, queue data structures in Redis, optimistic UI updates, event-driven architecture, time estimation algorithms.

**Estimated time:** 7–9 days

**Prerequisite:** Phase 4 complete (video/audio room working with mediasoup)

---

## Concepts to Understand First

### Real-time State Sync
The candidate queue exists in two places:
1. **Redis** — The source of truth for volatile state (who's waiting, who's in the room, current position)
2. **PostgreSQL** — Persistent record (candidate assignment, final status: COMPLETED/SKIPPED)

When an interviewer clicks "Next", the server updates Redis, broadcasts the change via Socket.IO, and asynchronously updates PostgreSQL. Clients receive the Socket.IO event and update their UI immediately.

### Event-Driven Queue Flow
```
Interviewer clicks "Next"
  → Client emits 'queue:next' via Socket.IO
  → Server: updates Redis queue, marks current candidate as COMPLETED
  → Server: emits 'queue:update' to all in the room (interviewers see new queue)
  → Server: emits 'queue:yourTurn' to the next candidate's socket
  → Server: emits 'queue:update' to all waiting candidates (positions shift)
  → Server: asynchronously updates PostgreSQL (PanelCandidate status)
```

---

## Step-by-Step Guide

### Step 5.1 — Queue Service (`server/src/services/queue.service.js`)

This service manages queue state in Redis.

**Redis data structures used:**

```
room:{panelId}:queue           → Redis List (ordered candidate IDs)
room:{panelId}:currentCandidate → Redis String (userId of candidate in room)
room:{panelId}:interviewTimes   → Redis List (durations in ms for completed interviews)
room:{panelId}:candidateJoinedAt → Redis String (timestamp when current candidate joined)
```

**Functions to implement:**

#### `initializeQueue(panelId)`
Called when a panel is activated. Loads the candidate list from PostgreSQL into Redis.

```js
async function initializeQueue(panelId) {
  const candidates = await prisma.panelCandidate.findMany({
    where: { panelId, status: 'WAITING' },
    orderBy: { queueOrder: 'asc' },
    select: { userId: true },
  });

  const redis = getRedisClient();
  const key = `room:${panelId}:queue`;

  // Clear any existing queue
  await redis.del(key);

  // Push all candidate IDs into a Redis list
  if (candidates.length > 0) {
    await redis.rpush(key, ...candidates.map(c => c.userId));
  }
}
```

#### `getQueueState(panelId)`
Returns the full queue state for broadcasting.

```js
async function getQueueState(panelId) {
  const redis = getRedisClient();
  const queue = await redis.lrange(`room:${panelId}:queue`, 0, -1);
  const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
  const estimatedTime = await calculateEstimatedWaitTime(panelId);

  return {
    queue,               // Ordered list of waiting candidate IDs
    currentCandidate,    // Who's currently in the room (or null)
    estimatedTimePerCandidate: estimatedTime, // in seconds
  };
}
```

#### `nextCandidate(panelId)`
Move to the next candidate.

```js
async function nextCandidate(panelId) {
  const redis = getRedisClient();

  // 1. Record the duration of the current interview
  const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
  if (currentCandidate) {
    const joinedAt = await redis.get(`room:${panelId}:candidateJoinedAt`);
    if (joinedAt) {
      const duration = Date.now() - parseInt(joinedAt);
      await redis.rpush(`room:${panelId}:interviewTimes`, duration);
    }

    // Update PostgreSQL: mark as COMPLETED
    await prisma.panelCandidate.update({
      where: { panelId_userId: { panelId, userId: currentCandidate } },
      data: { status: 'COMPLETED', leftAt: new Date() },
    });
  }

  // 2. Pop the next candidate from the queue
  const nextId = await redis.lpop(`room:${panelId}:queue`);

  if (nextId) {
    await redis.set(`room:${panelId}:currentCandidate`, nextId);
    await redis.set(`room:${panelId}:candidateJoinedAt`, Date.now().toString());
  } else {
    await redis.del(`room:${panelId}:currentCandidate`);
    await redis.del(`room:${panelId}:candidateJoinedAt`);
  }

  return { previousCandidate: currentCandidate, nextCandidate: nextId };
}
```

#### `previousCandidate(panelId)`
Bring back the previous candidate (re-interview).

```js
async function previousCandidate(panelId) {
  // 1. Push current candidate back to the FRONT of the queue
  const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
  if (currentCandidate) {
    await redis.lpush(`room:${panelId}:queue`, currentCandidate);
  }

  // 2. Find the last COMPLETED candidate for this panel
  const lastCompleted = await prisma.panelCandidate.findFirst({
    where: { panelId, status: 'COMPLETED' },
    orderBy: { leftAt: 'desc' },
  });

  if (lastCompleted) {
    // 3. Set them as current, change status back to IN_ROOM
    await redis.set(`room:${panelId}:currentCandidate`, lastCompleted.userId);
    await prisma.panelCandidate.update({
      where: { id: lastCompleted.id },
      data: { status: 'IN_ROOM', leftAt: null },
    });
    return { restoredCandidate: lastCompleted.userId };
  }

  return { restoredCandidate: null };
}
```

#### `kickCandidate(panelId)`
Remove current candidate without completing them (they skip).

```js
async function kickCandidate(panelId) {
  const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
  if (currentCandidate) {
    await prisma.panelCandidate.update({
      where: { panelId_userId: { panelId, userId: currentCandidate } },
      data: { status: 'SKIPPED', leftAt: new Date() },
    });
    // Don't record interview time for kicked candidates
  }

  // Auto-advance to next
  return nextCandidate(panelId);
}
```

#### `reorderQueue(panelId, newOrder)`
Reorder the waiting list.

```js
async function reorderQueue(panelId, newOrder) {
  // newOrder is an array of userIds in the desired order
  const redis = getRedisClient();
  const key = `room:${panelId}:queue`;

  // Verify all IDs exist in the current queue
  const currentQueue = await redis.lrange(key, 0, -1);
  const currentSet = new Set(currentQueue);
  const valid = newOrder.every(id => currentSet.has(id)) && newOrder.length === currentQueue.length;

  if (!valid) throw new Error('Invalid reorder: IDs do not match current queue');

  // Replace the queue
  await redis.del(key);
  if (newOrder.length > 0) {
    await redis.rpush(key, ...newOrder);
  }

  // Also update PostgreSQL queueOrder for persistence
  await prisma.$transaction(
    newOrder.map((userId, index) =>
      prisma.panelCandidate.update({
        where: { panelId_userId: { panelId, userId } },
        data: { queueOrder: index + 1 },
      })
    )
  );
}
```

#### `calculateEstimatedWaitTime(panelId)`
Rolling average of completed interview durations.

```js
async function calculateEstimatedWaitTime(panelId) {
  const times = await redis.lrange(`room:${panelId}:interviewTimes`, 0, -1);

  if (times.length === 0) return null; // No data yet

  const durations = times.map(Number);
  const avg = durations.reduce((a, b) => a + b, 0) / durations.length;

  return Math.round(avg / 1000); // Return in seconds
}
```

> [!TIP]
> **Improvement idea:** Weight recent interviews higher for more accurate estimates. Use the last 5 interviews only, or apply exponential weighted average.

---

### Step 5.2 — Queue Socket Handlers (`server/src/socket/handlers/queue.handler.js`)

**How to proceed:**

Wire up socket events that call the queue service and broadcast results.

```js
// Pattern: receive event → call service → broadcast update

socket.on('queue:next', async (data, callback) => {
  const { panelId } = data;
  // Verify socket user is an interviewer/admin for this panel

  const result = await queueService.nextCandidate(panelId);

  // Disconnect the previous candidate from the room
  if (result.previousCandidate) {
    // Find their socket and force-disconnect from the panel
    const prevSocket = findSocketByUserId(result.previousCandidate);
    if (prevSocket) {
      prevSocket.emit('room:kicked', { reason: 'Interview complete' });
      // Also close their mediasoup transports
    }
  }

  // Notify the next candidate it's their turn
  if (result.nextCandidate) {
    const nextSocket = findSocketByUserId(result.nextCandidate);
    if (nextSocket) {
      nextSocket.emit('queue:yourTurn', {
        panelId,
        timeout: 30000, // 30 seconds to join
      });
    }
  }

  // Broadcast updated queue to everyone
  const queueState = await queueService.getQueueState(panelId);
  io.to(`panel:${panelId}`).emit('queue:update', queueState);

  // Also broadcast to the waiting room
  io.to(`waiting:${panelId}`).emit('queue:update', queueState);

  callback({ success: true });
});
```

**Handling the 30-second join timeout:**
```js
// When 'queue:yourTurn' is emitted, start a server-side timer
if (result.nextCandidate) {
  setTimeout(async () => {
    // Check if the candidate actually joined
    const currentCandidate = await redis.get(`room:${panelId}:currentCandidate`);
    const candidateInRoom = /* check if they're in the Socket.IO room */;

    if (!candidateInRoom) {
      // Auto-skip
      await queueService.kickCandidate(panelId);
      // Broadcast updated queue
      // Emit 'queue:skipped' to the candidate
    }
  }, 30000);
}
```

> [!NOTE]
> **Socket rooms for queue:** Use two Socket.IO rooms per panel:
> - `panel:{panelId}` — For people IN the video room (interviewers + current candidate)
> - `waiting:{panelId}` — For candidates in the waiting room
>
> When a candidate's turn comes, they leave `waiting:` and join `panel:`.

**Finding sockets by userId:**
When a user connects, store their mapping in Redis: `socket:{userId} → socketId`. Use this to look up sockets when you need to send targeted events.

---

### Step 5.3 — Candidate Waiting Room (`client/src/pages/candidate/WaitingRoom.jsx`)

**What the candidate sees:**

```
+--------------------------------------------------+
|                   PanelFlow                       |
|                                                    |
|          ┌──────────────────────────┐             |
|          │                          │             |
|          │     Your Position: #3    │             |
|          │                          │             |
|          │  Estimated Wait: ~15 min │             |
|          │                          │             |
|          │  ████████░░░░ 60%        │  (progress) |
|          │                          │             |
|          └──────────────────────────┘             |
|                                                    |
|          Panel: Technical Round A                  |
|          Candidates ahead: 2                       |
|                                                    |
|       ┌─────────────────────────────────┐         |
|       │  When it's your turn, a "Join"  │         |
|       │  button will appear here.       │         |
|       │  You'll have 30 seconds to join │         |
|       └─────────────────────────────────┘         |
|                                                    |
+--------------------------------------------------+
```

**When it's their turn:**

```
+--------------------------------------------------+
|                                                    |
|        🎉 IT'S YOUR TURN!                         |
|                                                    |
|        [ JOIN ROOM NOW ]     ← big, pulsing       |
|                                                    |
|        Time remaining: 0:24  ← countdown          |
|                                                    |
+--------------------------------------------------+
```

**How to proceed:**

1. On mount, connect to Socket.IO and join `waiting:{panelId}` room
2. Listen for `queue:update` events to update position and estimated time
3. Calculate wait time: `position × estimatedTimePerCandidate`
4. Listen for `queue:yourTurn` event
5. On `yourTurn`: show the "Join Room Now" button and start a 30-second countdown timer
6. If they click "Join": navigate to the PreJoinScreen / PanelRoom
7. If countdown hits 0: emit a `queue:joinTimeout` event, show "You were skipped" message

```jsx
function WaitingRoom() {
  const [position, setPosition] = useState(null);
  const [estimatedWait, setEstimatedWait] = useState(null);
  const [isMyTurn, setIsMyTurn] = useState(false);
  const [countdown, setCountdown] = useState(30);

  useEffect(() => {
    socket.emit('room:joinWaiting', { panelId });

    socket.on('queue:update', (queueState) => {
      const myPosition = queueState.queue.indexOf(userId);
      setPosition(myPosition + 1); // 1-indexed
      if (queueState.estimatedTimePerCandidate) {
        setEstimatedWait(myPosition * queueState.estimatedTimePerCandidate);
      }
    });

    socket.on('queue:yourTurn', () => {
      setIsMyTurn(true);
      // Start countdown
    });

    socket.on('queue:skipped', () => {
      // Show "skipped" message
    });

    return () => { /* cleanup listeners */ };
  }, []);

  // Countdown timer when it's your turn
  useEffect(() => {
    if (!isMyTurn) return;
    const interval = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isMyTurn]);

  // ... render based on state
}
```

**Design tips:**
- Use a large, centered card for the queue position — make the number huge (48px+ font)
- Add a subtle pulse animation to the "Join Room Now" button
- The countdown should feel urgent — maybe change color from green → yellow → red
- Show a progress bar based on `(totalCandidates - position) / totalCandidates`

---

### Step 5.4 — Interviewer Queue Panel (Sidebar Component)

**Integrate into the PanelRoom sidebar:**

```
┌─────────────────────────┐
│ Candidate Queue     [↕] │
├─────────────────────────┤
│ 🟢 In Room:             │
│    Alice Johnson         │
│    [Kick] [◀ Prev]       │
├─────────────────────────┤
│ Up Next:                 │
│ 1. Bob Smith             │
│ 2. Carol Williams        │
│ 3. Dave Brown            │
│                          │
│ [Next Candidate ▶]       │
├─────────────────────────┤
│ Completed: 3             │
│ Skipped: 1               │
│ Remaining: 3             │
└─────────────────────────┘
```

**How to proceed:**

- Listen for `queue:update` socket events to keep the list in sync
- "Next Candidate" button emits `queue:next`
- "Prev" button emits `queue:prev`
- "Kick" button emits `queue:kick` (show a confirmation modal first!)
- Drag-to-reorder the waiting list emits `queue:reorder`
- Show candidate status with colored indicators

---

### Step 5.5 — Chat System

#### Server: `server/src/socket/handlers/chat.handler.js`

**How to proceed:**

**`chat:send`**
1. Receive: `{ panelId, content }`
2. Save to PostgreSQL: `prisma.chatMessage.create({ ... })`
3. Broadcast to room: `io.to(`panel:${panelId}`).emit('chat:receive', { senderId, senderName, content, sentAt })`

**`chat:history`** (when a user joins)
1. Receive: `{ panelId, since: timestamp }` (the timestamp when the user joined the room)
2. Query: `prisma.chatMessage.findMany({ where: { panelId, sentAt: { gte: since } } })`
3. Return the messages

```js
socket.on('chat:send', async ({ panelId, content }, callback) => {
  const message = await prisma.chatMessage.create({
    data: {
      panelId,
      senderId: socket.userId,
      content,
      sentAt: new Date(),
    },
  });

  // Broadcast to room (including sender, so they see it in the chat too)
  io.to(`panel:${panelId}`).emit('chat:receive', {
    id: message.id,
    senderId: socket.userId,
    senderName: socket.userName, // stored during auth
    content,
    sentAt: message.sentAt,
  });

  callback({ success: true });
});
```

#### Client: `client/src/components/chat/ChatPanel.jsx`

**How to proceed:**

```
┌─────────────────────────┐
│ Chat                [×] │
├─────────────────────────┤
│                          │
│ Alice (12:34)            │
│ Can you tell us about    │
│ your experience with...  │
│                          │
│ Bob (12:35)              │
│ I've worked with React   │
│ for 2 years...           │
│                          │
│ ─── You joined ───       │  ← visual separator
│                          │
│ Alice (12:36)            │
│ Great, what about...     │
│                          │
├─────────────────────────┤
│ [Type a message...] [➤] │
└─────────────────────────┘
```

- On mount, request chat history from server (messages since `joinedAt`)
- Listen for `chat:receive` events and append to the list
- Auto-scroll to bottom when new messages arrive
- Show a "you joined" separator at the top (since they don't see earlier messages)

```jsx
function ChatPanel({ panelId, joinedAt }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    // Load history since join time
    socket.emit('chat:history', { panelId, since: joinedAt }, (response) => {
      setMessages(response.messages);
    });

    // Listen for new messages
    socket.on('chat:receive', (message) => {
      setMessages(prev => [...prev, message]);
    });

    return () => socket.off('chat:receive');
  }, []);

  // Auto-scroll on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function sendMessage(e) {
    e.preventDefault();
    if (!input.trim()) return;
    socket.emit('chat:send', { panelId, content: input.trim() });
    setInput('');
  }

  // Render messages + input form
}
```

**Design tips:**
- Your messages align right with accent background, others' align left with `--bg-tertiary`
- Timestamps in small `--text-muted` color
- Input box has a subtle border that glows on focus

---

### Step 5.6 — Admin Live Monitor (`client/src/pages/admin/LiveMonitor.jsx`)

**How to proceed:**

A dashboard showing all active panels in real-time:

```
+------------------------------------------------------------------------+
| Live Monitor                                          [Refresh: Auto]   |
+------------------------------------------------------------------------+
|                                                                         |
| ┌─────────────────────────┐  ┌─────────────────────────┐              |
| │ Panel A         🟢 LIVE │  │ Panel B         🟢 LIVE │              |
| │                          │  │                          │              |
| │ Interviewers: 3/3       │  │ Interviewers: 2/2       │              |
| │ Current: Alice Johnson  │  │ Current: Eve Wilson     │              |
| │ Queue: 5 remaining      │  │ Queue: 8 remaining      │              |
| │ Completed: 4            │  │ Completed: 2            │              |
| │                          │  │                          │              |
| │ Avg time: 8 min         │  │ Avg time: 12 min        │              |
| │ Est. finish: 2:45 PM    │  │ Est. finish: 4:00 PM    │              |
| │                          │  │                          │              |
| │ [ Join Panel ]           │  │ [ Join Panel ]           │              |
| └─────────────────────────┘  └─────────────────────────┘              |
+------------------------------------------------------------------------+
```

- Fetch all active panels on mount
- Subscribe to Socket.IO events for real-time updates (create a namespace or room like `admin:monitor`)
- Each panel card shows live stats
- "Join Panel" navigates admin to the PanelRoom page (they join as a super-interviewer)
- Estimated finish = `avgTime × remainingCandidates + now`

---

### Step 5.7 — Panel Activation Flow

**When interviewer clicks "Start Panel":**

1. Client calls `PATCH /api/panels/:id/status` with `{ status: 'ACTIVE' }`
2. Server:
   - Updates panel status in PostgreSQL
   - Calls `queueService.initializeQueue(panelId)` to load candidates into Redis
   - Creates the mediasoup Router for this panel
   - Emits `panel:activated` to relevant sockets (candidates in this panel get notified that they can now see the waiting room)
3. Sets `activatedAt` timestamp

**When the panel ends (last interviewer leaves or admin closes):**
1. Update status to `COMPLETED`
2. Close the mediasoup Router
3. Clean up Redis keys
4. Mark any remaining WAITING candidates as `SKIPPED` (or keep them for re-activation?)

---

## Checkpoint — How to Verify Phase 5 is Complete

- [ ] Panel activation initializes the queue in Redis
- [ ] Candidates see their queue position updating in real-time
- [ ] Estimated wait time calculates correctly and updates as interviews complete
- [ ] "Join Now" button appears for the next candidate when "Next" is clicked
- [ ] 30-second timeout auto-skips a candidate who doesn't join
- [ ] Interviewer can click Next/Previous/Kick and queue updates for everyone
- [ ] Queue reordering works (drag or buttons)
- [ ] Chat messages appear in real-time for all room participants
- [ ] Users only see messages from after they joined
- [ ] Admin Live Monitor shows all active panels with live stats
- [ ] Admin can join any active panel and has full interviewer controls
- [ ] Kicked/completed candidates are disconnected from the video room

---

## Common Pitfalls

1. **Race conditions on "Next"** — Two interviewers clicking "Next" simultaneously could skip a candidate. Use Redis WATCH/MULTI or a simple mutex (a Redis lock key) to serialize queue operations.

2. **Socket disconnection ≠ intentional leave** — A candidate's internet might drop briefly. Don't immediately mark them as skipped. Give a grace period (e.g., 10 seconds to reconnect) before treating it as a leave.

3. **Redis data expiry** — Set TTL on Redis keys (`room:*`) so they don't accumulate forever. `EXPIRE room:{panelId}:queue 86400` (24 hours) is a good safety net.

4. **Chat message ordering** — Use the server's `sentAt` timestamp for ordering, not the client's. Client clocks can be wrong.

5. **Stale waiting room** — If a candidate opens the waiting room and the panel hasn't been activated yet, show a "Panel not yet active" message. Listen for `panel:activated` event to switch to the queue view.

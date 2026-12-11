# Phase 6 — Evaluations, Export & Polish

**Goal:** Interviewers can evaluate candidates with structured forms, admin views all evaluations with filters and exports to CSV, and the entire app gets polished with loading states, error handling, animations, and edge case coverage.

**What you'll learn:** Dynamic form generation, CSV generation, data aggregation queries, error boundaries in React, rate limiting, production hardening.

**Estimated time:** 5–7 days

**Prerequisite:** Phase 5 complete (queue, chat, admin monitor working)

---

## Step-by-Step Guide

### Step 6.1 — Evaluation API

#### Routes (`server/src/routes/evaluation.routes.js`)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/evaluations` | Interviewer/Admin | Submit evaluation |
| PUT | `/api/evaluations/:id` | Interviewer/Admin | Update evaluation |
| GET | `/api/panels/:panelId/evaluations` | Interviewer/Admin | Get evaluations for a panel |
| GET | `/api/drives/:driveId/evaluations` | Admin | Get ALL evaluations for a drive |
| GET | `/api/drives/:driveId/evaluations/export` | Admin | Download CSV |

#### Controller — How to proceed:

**Submit evaluation:**
1. Extract `panelId`, `candidateId`, `scores`, `notes`, `verdict` from body
2. Verify the caller is an interviewer assigned to this panel (or admin)
3. Validate `scores` against the drive's `evaluationCriteria`:
   - The drive has `evaluationCriteria: ["Communication", "Technical", "Problem Solving"]`
   - `scores` should be: `{ "Communication": 4, "Technical": 5, "Problem Solving": 3 }`
   - Each score must be 1-5
   - All criteria must be present
4. Check for existing evaluation (same panel + candidate + interviewer) — if exists, update instead of create
5. Use Prisma's `upsert`:

```js
const evaluation = await prisma.evaluation.upsert({
  where: {
    panelId_candidateId_interviewerId: {
      panelId,
      candidateId,
      interviewerId: req.user.userId,
    },
  },
  update: { scores, notes, verdict, updatedAt: new Date() },
  create: {
    panelId,
    candidateId,
    interviewerId: req.user.userId,
    scores,
    notes,
    verdict,
  },
});
```

**Get evaluations for a drive (admin):**
```js
const evaluations = await prisma.evaluation.findMany({
  where: { panel: { driveId } },
  include: {
    candidate: { select: { name: true, email: true } },
    interviewer: { select: { name: true } },
    panel: { select: { name: true } },
  },
  orderBy: [
    { panel: { name: 'asc' } },
    { candidate: { name: 'asc' } },
  ],
});
```

**Pointer:** For the drive evaluations view, the admin probably wants to see **aggregated** data per candidate — average scores across interviewers, consensus verdict. Compute this in the API response or on the client:

```js
// Group evaluations by candidateId
const grouped = evaluations.reduce((acc, eval) => {
  if (!acc[eval.candidateId]) {
    acc[eval.candidateId] = {
      candidate: eval.candidate,
      evaluations: [],
    };
  }
  acc[eval.candidateId].evaluations.push(eval);
  return acc;
}, {});

// For each candidate, compute averages
Object.values(grouped).forEach(group => {
  const evals = group.evaluations;
  const criteria = Object.keys(evals[0].scores);

  group.averageScores = {};
  criteria.forEach(criterion => {
    const avg = evals.reduce((sum, e) => sum + e.scores[criterion], 0) / evals.length;
    group.averageScores[criterion] = Math.round(avg * 10) / 10; // 1 decimal
  });

  group.overallAverage = Object.values(group.averageScores).reduce((a, b) => a + b, 0) / criteria.length;

  // Consensus verdict: majority wins
  const verdicts = evals.map(e => e.verdict);
  group.consensusVerdict = mode(verdicts); // most frequent
});
```

---

### Step 6.2 — CSV Export

**Endpoint:** `GET /api/drives/:driveId/evaluations/export`

**How to proceed:**

1. Fetch all evaluations for the drive (with relations)
2. Build CSV rows
3. Set response headers for CSV download
4. Stream the CSV data

```js
async function exportEvaluations(req, res) {
  const { driveId } = req.params;

  const drive = await prisma.drive.findUnique({
    where: { id: driveId },
    select: { name: true, evaluationCriteria: true },
  });

  const evaluations = await prisma.evaluation.findMany({
    where: { panel: { driveId } },
    include: {
      candidate: { select: { name: true, email: true } },
      interviewer: { select: { name: true } },
      panel: { select: { name: true } },
    },
  });

  // Build CSV
  const criteria = drive.evaluationCriteria;
  const headers = [
    'Candidate Name',
    'Candidate Email',
    'Panel',
    'Interviewer',
    ...criteria,
    'Notes',
    'Verdict',
  ];

  const rows = evaluations.map(evaluation => [
    evaluation.candidate.name,
    evaluation.candidate.email,
    evaluation.panel.name,
    evaluation.interviewer.name,
    ...criteria.map(c => evaluation.scores[c] || ''),
    evaluation.notes || '',
    evaluation.verdict,
  ]);

  // Convert to CSV string
  const csvContent = [
    headers.join(','),
    ...rows.map(row =>
      row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\n');

  // Set headers for download
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${drive.name}_evaluations.csv"`);
  res.send(csvContent);
}
```

> [!TIP]
> **For Excel support**, use the `exceljs` library (`npm install exceljs`). It lets you create `.xlsx` files with formatting, multiple sheets, and styled headers. A nice touch for admin UX.

---

### Step 6.3 — Evaluation Form UI (`client/src/components/evaluation/EvaluationForm.jsx`)

**The form renders dynamically based on the drive's evaluation criteria:**

```
+------------------------------------------+
| Evaluate: Alice Johnson                  |
+------------------------------------------+
|                                          |
| Communication          ★ ★ ★ ★ ☆  (4)  |
|                                          |
| Technical Skills       ★ ★ ★ ★ ★  (5)  |
|                                          |
| Problem Solving        ★ ★ ★ ☆ ☆  (3)  |
|                                          |
| Notes:                                   |
| ┌──────────────────────────────────────┐ |
| │ Strong communication skills.         │ |
| │ Excellent React knowledge.           │ |
| │ Could improve on system design.      │ |
| └──────────────────────────────────────┘ |
|                                          |
| Verdict:                                 |
| (●) Select  ( ) Reject  ( ) Hold        |
|                                          |
|          [ Submit Evaluation ]           |
+------------------------------------------+
```

**How to proceed:**

1. Receive `evaluationCriteria` (array of strings) and `candidateName` as props
2. Initialize state: `scores = {}` (empty, all criteria start unrated), `notes = ''`, `verdict = null`
3. For each criterion, render a star rating component (1-5)
4. Validate: all criteria must have scores, verdict must be selected
5. On submit, call `POST /api/evaluations`
6. If an existing evaluation exists (interviewer already evaluated this candidate), pre-fill the form

**Star rating component:**
```jsx
function StarRating({ value, onChange, max = 5 }) {
  return (
    <div className="star-rating">
      {Array.from({ length: max }, (_, i) => (
        <button
          key={i}
          className={`star ${i < value ? 'star--filled' : ''}`}
          onClick={() => onChange(i + 1)}
        >
          ★
        </button>
      ))}
      <span className="star-rating__value">({value || '-'})</span>
    </div>
  );
}
```

**When to show the form:**
- After an interviewer clicks "Next" (interview with current candidate ended), auto-open the evaluation form as a modal/slide-over
- Also accessible from a "Evaluate" button in the queue sidebar next to completed candidates
- The form should be saveable as draft (partial scores) and submittable (all fields required)

---

### Step 6.4 — Admin Evaluation Report (`client/src/pages/admin/EvaluationReport.jsx`)

**How to proceed:**

Build a comprehensive report page:

```
+----------------------------------------------------------------+
| Evaluations: Tech Inductions 2026        [Export CSV] [Export XLS] |
+----------------------------------------------------------------+
| Filters: Panel [All ▼]  Verdict [All ▼]  Search [________]    |
+----------------------------------------------------------------+
| Candidate       | Panel   | Comm | Tech | PS  | Avg  | Verdict |
|-----------------|---------|------|------|-----|------|---------|
| Alice Johnson   | Panel A | 4.5  | 4.0  | 3.5 | 4.0  | SELECT  |
|   └ Interviewer1|         |  5   |  4   |  3  |      |  SELECT |
|   └ Interviewer2|         |  4   |  4   |  4  |      |  SELECT |
| Bob Smith       | Panel A | 2.5  | 3.0  | 2.0 | 2.5  | REJECT  |
|   └ Interviewer1|         |  3   |  3   |  2  |      |  REJECT |
|   └ Interviewer2|         |  2   |  3   |  2  |      |  HOLD   |
| Carol Williams  | Panel B | 4.0  | 5.0  | 4.5 | 4.5  | SELECT  |
+----------------------------------------------------------------+
| Summary: 15 candidates | 8 SELECT | 5 REJECT | 2 HOLD         |
+----------------------------------------------------------------+
```

**Features:**
- **Expandable rows**: Click a candidate to see individual interviewer evaluations
- **Filters**: By panel, by verdict
- **Search**: By candidate name
- **Sorting**: Click column headers to sort by score
- **Summary bar**: Quick stats at the bottom
- **Export buttons**: Trigger CSV/Excel download

**Verdict styling:**
- SELECT → green badge
- REJECT → red badge
- HOLD → amber badge

---

### Step 6.5 — UI Polish

This is where you make the app feel premium. Go through every page and add:

#### Loading States
- **Skeleton screens** instead of spinners where possible (for data tables, cards)
- **Button loading states** (spinner inside button, disabled while loading)
- **Page-level loading** (full-page spinner on initial data fetch)

```css
/* Skeleton animation */
.skeleton {
  background: linear-gradient(
    90deg,
    var(--bg-tertiary) 25%,
    var(--bg-elevated) 50%,
    var(--bg-tertiary) 75%
  );
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: var(--radius-sm);
}

@keyframes shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}
```

#### Error Boundaries
Wrap major sections in React error boundaries so one broken component doesn't crash the whole app:

```jsx
class ErrorBoundary extends React.Component {
  state = { hasError: false, error: null };

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-card">
          <h3>Something went wrong</h3>
          <p>{this.state.error?.message}</p>
          <button onClick={() => this.setState({ hasError: false })}>
            Try Again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
```

#### Toast Notifications
A global toast system for success/error messages:

```jsx
// ToastContext.jsx — provides `showToast(message, type)`
// Toast component renders fixed-position notifications
// Auto-dismiss after 4 seconds with a progress bar animation
```

#### Micro-Animations
- **Page transitions**: Fade-in when navigating between pages
- **Card hover**: Subtle lift effect (`transform: translateY(-2px)`)
- **Button press**: Scale down slightly on click (`transform: scale(0.98)`)
- **Modal open**: Fade + scale from 0.95 to 1
- **Toast slide-in**: Slide from right edge

```css
/* Hover lift for cards */
.card {
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-md);
}

/* Button press */
.btn:active {
  transform: scale(0.98);
}

/* Modal animation */
.modal-overlay { animation: fadeIn 0.2s ease; }
.modal-content { animation: scaleIn 0.2s ease; }

@keyframes fadeIn { from { opacity: 0; } }
@keyframes scaleIn { from { opacity: 0; transform: scale(0.95); } }
```

#### Empty States
For every list/table, design an empty state:
- Nice illustration or icon
- Helpful text: "No evaluations yet. They'll appear here after interviewers submit their feedback."
- CTA button if applicable

---

### Step 6.6 — Edge Case Handling

Handle these scenarios:

#### Interviewer disconnects mid-interview
- Don't kick the candidate — other interviewers are still there
- Show "Interviewer X lost connection" notification
- If ALL interviewers disconnect, pause the queue and show "Waiting for interviewers to reconnect"
- After 60 seconds with no interviewers, auto-pause the panel

#### Candidate disconnects during their turn
- Start a 15-second grace period
- If they reconnect within 15 seconds, resume (their mediasoup transports may need to be re-created)
- If not, auto-kick and move to next candidate

#### Last candidate completes
- Show a "All candidates have been interviewed" message
- Display a summary: total completed, total skipped
- "End Panel" button to set status to COMPLETED

#### Panel activated with no candidates
- Show a warning but allow activation (interviewers might want to test)
- Empty queue shows "No candidates assigned"

---

### Step 6.7 — Rate Limiting & Security

**Install:** `npm install express-rate-limit`

```js
const rateLimit = require('express-rate-limit');

// Strict limit on auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // 20 attempts per window
  message: { error: 'Too many login attempts. Try again in 15 minutes.' },
});
app.use('/api/auth', authLimiter);

// General API limit
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // 100 requests per minute
});
app.use('/api', apiLimiter);
```

**Socket.IO rate limiting:**
```js
// Limit how fast a user can send chat messages
const chatCooldowns = new Map();
socket.on('chat:send', (data, callback) => {
  const lastSent = chatCooldowns.get(socket.userId) || 0;
  if (Date.now() - lastSent < 500) { // 500ms cooldown
    return callback({ error: 'Slow down!' });
  }
  chatCooldowns.set(socket.userId, Date.now());
  // ... process message
});
```

**Input sanitization:**
- Sanitize chat messages to prevent XSS (use `DOMPurify` on the client or `sanitize-html` on the server)
- Validate all socket event payloads with Zod schemas

---

### Step 6.8 — Responsive Design

The main concern is the PanelRoom — candidates might join from mobile/tablet.

**Breakpoints:**
```css
/* Tablet */
@media (max-width: 1024px) {
  .room-main {
    grid-template-columns: 1fr; /* Sidebar becomes a bottom drawer */
  }
  .sidebar {
    position: fixed;
    bottom: 0;
    width: 100%;
    max-height: 50vh;
    transform: translateY(100%);
    transition: transform 0.3s ease;
  }
  .sidebar--open {
    transform: translateY(0);
  }
}

/* Mobile */
@media (max-width: 640px) {
  .video-grid {
    grid-template-columns: 1fr; /* Stack all videos vertically */
  }
  .media-controls {
    gap: var(--space-sm);
    padding: var(--space-sm);
  }
  .media-btn span { display: none; } /* Icons only on mobile */
}
```

---

## Checkpoint — How to Verify Phase 6 is Complete

- [ ] Interviewer can submit evaluation with scores for all criteria + notes + verdict
- [ ] Evaluation form pre-fills if the interviewer already evaluated this candidate
- [ ] Admin sees all evaluations grouped by candidate with average scores
- [ ] Filters work (by panel, by verdict, by search)
- [ ] CSV export downloads correctly with all data
- [ ] Loading states show skeleton screens, not blank pages
- [ ] Error boundaries catch and display errors gracefully
- [ ] Toast notifications work for success/error actions
- [ ] Disconnection edge cases are handled (interviewer disconnect, candidate disconnect)
- [ ] Rate limiting prevents brute-force login and chat spam
- [ ] The app looks polished — animations, hover effects, consistent styling
- [ ] Room UI is usable on a tablet-sized screen

---

## Final Integration Test

Run this end-to-end scenario to verify everything works together:

1. **Admin setup:**
   - Log in as admin
   - Create 3 users: 2 interviewers, 3 candidates (verify emails sent)
   - Create a drive "Tech Inductions 2026" with criteria: Communication, Technical, Problem Solving
   - Create Panel A, assign both interviewers and all 3 candidates
   - Activate the drive

2. **Interviewer A:**
   - Log in, see assigned panel
   - Activate the panel (click "Start Panel")
   - Arrive at PreJoin screen, test camera/mic, join the room

3. **Interviewer B:**
   - Log in, join the same panel

4. **Candidate 1:**
   - Log in, see waiting room, position #1
   - "Join Now" appears → click → enter room
   - Video/audio working with both interviewers
   - Screen share works
   - Chat works

5. **Interviewers click "Next":**
   - Candidate 1 is disconnected
   - Evaluation form pops up → both interviewers fill it out
   - Candidate 2 gets "Your Turn" notification → joins

6. **Admin monitors:**
   - Admin sees both panels live on the monitor dashboard
   - Admin joins Panel A mid-interview
   - Admin views evaluation report → exports CSV

7. **Queue completes:**
   - All candidates interviewed
   - Panel auto-completes
   - Final CSV has all evaluations

🎉 **If this works, PanelFlow is ready for your society!**

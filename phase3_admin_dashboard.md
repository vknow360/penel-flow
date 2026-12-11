# Phase 3 — Admin Dashboard & Drive/Panel Management

**Goal:** Admin can create drives, create panels within drives, assign interviewers and candidates to panels, and set candidate queue order.

**What you'll learn:** Complex relational CRUD with Prisma (nested writes, transactions), building admin UIs with data tables, drag-and-drop ordering, CSV parsing, React state management patterns.

**Estimated time:** 5–7 days

**Prerequisite:** Phase 2 complete (auth working, admin can log in, user CRUD functional)

---

## Concepts to Understand First

### Prisma Nested Writes & Transactions
Prisma lets you create related records in a single query:
```js
await prisma.drive.create({
  data: {
    name: 'Tech Inductions 2026',
    createdBy: { connect: { id: adminUserId } },
    panels: {
      create: [
        { name: 'Panel A' },
        { name: 'Panel B' },
      ]
    }
  }
});
```

For operations that must succeed or fail together (e.g., assigning 10 candidates to a panel), use transactions:
```js
await prisma.$transaction([
  prisma.panelCandidate.deleteMany({ where: { panelId } }),
  prisma.panelCandidate.createMany({ data: newAssignments }),
]);
```

### Admin UI Patterns
Admin dashboards follow a common structure:
- **Overview page** with summary cards (total counts, status breakdowns)
- **List pages** with searchable, filterable data tables
- **Detail/Edit pages** for individual resources
- **Modal forms** for quick create/edit actions

---

## Step-by-Step Guide

### Step 3.1 — Drive API

#### Routes (`server/src/routes/drive.routes.js`)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/drives` | Create drive |
| GET | `/api/drives` | List all drives |
| GET | `/api/drives/:id` | Get drive with panels |
| PUT | `/api/drives/:id` | Update drive |
| DELETE | `/api/drives/:id` | Delete drive (and cascade) |
| PATCH | `/api/drives/:id/status` | Change drive status |

All routes: `authenticate` → `authorize('ADMIN')` → controller

#### Controller — How to proceed:

**Create drive:**
1. Extract `name`, `description`, `evaluationCriteria` from body
2. `evaluationCriteria` is an array of strings, e.g., `["Communication", "Technical Skills", "Problem Solving"]`
3. Create with `prisma.drive.create()`, set `status: 'DRAFT'`, connect `createdBy` to `req.user.userId`
4. Return the created drive

**List drives:**
- Include count of panels per drive: use Prisma's `_count` relation
- Include status filter: `?status=ACTIVE`
- Sort by `createdAt` descending

```js
const drives = await prisma.drive.findMany({
  where: status ? { status } : {},
  include: {
    _count: { select: { panels: true } },
    createdByUser: { select: { name: true } },
  },
  orderBy: { createdAt: 'desc' },
});
```

**Get drive detail:**
- Include panels with their interviewer and candidate counts
- This is the "drill down" view

```js
const drive = await prisma.drive.findUnique({
  where: { id },
  include: {
    panels: {
      include: {
        _count: {
          select: { interviewers: true, candidates: true }
        }
      }
    }
  }
});
```

**Change status — transition rules:**
- `DRAFT → ACTIVE`: Validate that the drive has at least one panel with interviewers and candidates assigned
- `ACTIVE → COMPLETED`: Mark all panels as completed too
- No going backwards (`COMPLETED → ACTIVE` is not allowed)

> [!TIP]
> **Validation pattern:** Create a helper function `validateDriveStatusTransition(currentStatus, newStatus)` that throws if the transition is invalid. Keep validation logic separate from the controller.

---

### Step 3.2 — Panel API

#### Routes (`server/src/routes/panel.routes.js`)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/drives/:driveId/panels` | Create panel under a drive |
| GET | `/api/drives/:driveId/panels` | List panels in a drive |
| GET | `/api/panels/:id` | Get panel detail (interviewers + candidates) |
| PUT | `/api/panels/:id` | Update panel name |
| DELETE | `/api/panels/:id` | Delete panel |
| POST | `/api/panels/:id/interviewers` | Assign interviewers to panel |
| POST | `/api/panels/:id/candidates` | Assign candidates to panel (with order) |
| PUT | `/api/panels/:id/candidates/reorder` | Reorder candidate queue |

#### Controller — How to proceed:

**Create panel:**
1. Extract `name` from body and `driveId` from params
2. Verify the drive exists and is in `DRAFT` or `ACTIVE` status
3. Create: `prisma.panel.create({ data: { name, driveId, status: 'PENDING' } })`

**Assign interviewers:**
1. Receive `{ interviewerIds: ['uuid1', 'uuid2'] }` in body
2. Verify all IDs belong to users with role `INTERVIEWER`
3. Use a transaction to: delete existing assignments, create new ones

```js
// This is a "sync" pattern — replace all assignments with the new list
await prisma.$transaction([
  prisma.panelInterviewer.deleteMany({ where: { panelId } }),
  prisma.panelInterviewer.createMany({
    data: interviewerIds.map(userId => ({
      panelId,
      userId,
      assignedAt: new Date(),
    })),
  }),
]);
```

**Assign candidates (with queue order):**
1. Receive `{ candidateIds: ['uuid1', 'uuid2', 'uuid3'] }` — the ORDER of the array IS the queue order
2. Verify all IDs are users with role `CANDIDATE`
3. Check candidates aren't already assigned to another panel in the same drive (a candidate should only be in one panel per drive)
4. Transaction: delete existing, create with `queueOrder` based on array index

```js
await prisma.$transaction([
  prisma.panelCandidate.deleteMany({ where: { panelId } }),
  prisma.panelCandidate.createMany({
    data: candidateIds.map((userId, index) => ({
      panelId,
      userId,
      queueOrder: index + 1,
      status: 'WAITING',
      assignedAt: new Date(),
    })),
  }),
]);
```

**Reorder candidates:**
1. Receive `{ candidateIds: ['uuid3', 'uuid1', 'uuid2'] }` — new order
2. Only allowed when panel is `PENDING` or `ACTIVE`
3. Update `queueOrder` for each candidate

```js
// Use a transaction to update all at once
await prisma.$transaction(
  candidateIds.map((userId, index) =>
    prisma.panelCandidate.update({
      where: { panelId_userId: { panelId, userId } },
      data: { queueOrder: index + 1 },
    })
  )
);
```

**Get panel detail:**
```js
const panel = await prisma.panel.findUnique({
  where: { id },
  include: {
    drive: { select: { name: true, evaluationCriteria: true } },
    interviewers: {
      include: { user: { select: { id: true, name: true, email: true } } }
    },
    candidates: {
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { queueOrder: 'asc' },
    },
  },
});
```

> [!NOTE]
> **Why `panelId_userId` compound unique?** In the Prisma schema we defined `@@unique([panelId, userId])` on `PanelCandidate`. Prisma auto-generates a compound unique helper named `panelId_userId` that you can use in `where` clauses. This ensures a candidate can't be assigned to the same panel twice.

---

### Step 3.3 — Bulk User Creation (CSV Upload)

**How to proceed:**

Create an endpoint: `POST /api/users/bulk`

1. Accept a CSV file upload (use `multer` middleware for file upload)
2. Parse CSV with a library like `csv-parse` or `papaparse`
3. Expected CSV columns: `name, email, role`
4. For each row: generate temp password, hash it, create user, queue credential emails
5. Return a summary: `{ created: 15, skipped: 2 (duplicate email), errors: [] }`

```bash
npm install multer csv-parse
```

**Pointer:** Process rows in batches to avoid overwhelming the DB or email service:
```js
const BATCH_SIZE = 10;
for (let i = 0; i < rows.length; i += BATCH_SIZE) {
  const batch = rows.slice(i, i + BATCH_SIZE);
  await Promise.all(batch.map(row => createUserFromRow(row)));
}
```

> [!TIP]
> **Alternative:** If you prefer simplicity, skip CSV upload for now and use a JSON array endpoint: `POST /api/users/bulk` with body `{ users: [{ name, email, role }, ...] }`. Add CSV later.

---

### Step 3.4 — Admin Dashboard UI

Now build the React pages. Here's the page map:

```
/admin                    → AdminDashboard (overview cards)
/admin/drives             → DriveManager (list + create)
/admin/drives/:id         → DriveDetail (panels list + panel management)
/admin/drives/:id/panels/:panelId → PanelDetail (interviewers, candidates, queue)
/admin/users              → UserManager (list + create + bulk import)
```

#### AdminDashboard — How to proceed:

Build an overview page with summary cards:
- **Total Drives** (with breakdown: Draft / Active / Completed)
- **Active Panels** (how many panels are currently ACTIVE)
- **Total Users** by role (Admins / Interviewers / Candidates)
- **Quick Actions**: "Create Drive" button, "Add Users" button

**API calls:** Create summary endpoints or reuse existing list endpoints with counts.

**Design tips:**
- Use a grid of cards (CSS Grid, `grid-template-columns: repeat(auto-fit, minmax(250px, 1fr))`)
- Each card has a number, label, and subtle icon
- Use your accent color for highlights, `--bg-secondary` for card backgrounds
- Add a subtle `border: 1px solid var(--border)` and `border-radius: var(--radius-md)`

#### DriveManager — How to proceed:

- **List view**: Show drives in cards or a table with columns: Name, Status (colored badge), Panels count, Created date, Actions (Edit, Delete)
- **Create form**: Modal with fields: Name (text), Description (textarea), Evaluation Criteria (dynamic list — user can add/remove criteria names)
- **Status badge**: `DRAFT` → grey, `ACTIVE` → green, `COMPLETED` → blue

**The evaluation criteria input is interesting:**
```
+--------------------------------------+
| Evaluation Criteria                  |
| [Communication       ] [×]          |
| [Technical Skills    ] [×]          |
| [Problem Solving     ] [×]          |
| [+ Add Criterion]                    |
+--------------------------------------+
```

**How to proceed:**
- Store criteria in a `useState` array
- "Add" button pushes an empty string, render an input for each
- "×" button removes that index
- On form submit, filter out empty strings

#### PanelDetail (most complex page) — How to proceed:

This page manages a single panel. Two main sections:

**Section 1: Interviewer Assignment**
- Show a list of currently assigned interviewers
- "Add Interviewers" button opens a modal with a searchable multi-select of all INTERVIEWER users
- Selecting/deselecting and hitting "Save" calls `POST /api/panels/:id/interviewers`

**Section 2: Candidate Queue**
- Show candidates in a **draggable list** ordered by `queueOrder`
- "Add Candidates" button opens a similar modal
- Implement drag-and-drop reordering

**Drag-and-drop approach:**
- Use the HTML5 Drag and Drop API (built-in, no library needed) or a library like `@dnd-kit/core`
- On drop, calculate the new order and call `PUT /api/panels/:id/candidates/reorder`

```
+------------------------------------------+
| Candidate Queue                          |
| ≡  1. Alice Johnson     [WAITING]  [×]  |
| ≡  2. Bob Smith         [WAITING]  [×]  |
| ≡  3. Carol Williams    [WAITING]  [×]  |
|                                          |
| [+ Add Candidates]                       |
+------------------------------------------+
```

> [!TIP]
> **For your first pass**, skip drag-and-drop. Just use "Move Up" / "Move Down" buttons next to each candidate. Add drag-and-drop as polish later — it's not critical for the core workflow.

#### UserManager — How to proceed:

- **Data table** with columns: Name, Email, Role (badge), Created, Actions
- **Filters**: Role dropdown, search input
- **Create user modal**: Name, Email, Role select
- **Bulk import**: File input accepting `.csv`, parse preview table showing first 5 rows, "Import" button

**Design tips for data tables:**
```css
.data-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
}
.data-table th {
  background: var(--bg-tertiary);
  color: var(--text-secondary);
  font-weight: 600;
  text-transform: uppercase;
  font-size: 0.75rem;
  letter-spacing: 0.05em;
  padding: var(--space-sm) var(--space-md);
  text-align: left;
}
.data-table td {
  padding: var(--space-sm) var(--space-md);
  border-bottom: 1px solid var(--border);
}
.data-table tr:hover td {
  background: var(--bg-tertiary);
}
```

---

### Step 3.5 — Reusable UI Components

Build these small components as you work through the pages:

#### Modal
- Full-screen overlay with centered content card
- Close on overlay click or Escape key
- Smooth fade-in animation (`opacity` transition)

#### Toast/Notification
- Fixed-position notification at top-right
- Success (green), Error (red), Info (blue) variants
- Auto-dismiss after 4 seconds
- Use a ToastContext/provider so any component can trigger `showToast('User created!', 'success')`

#### Button
- Variants: `primary` (accent bg), `secondary` (outline), `danger` (red), `ghost` (transparent)
- Sizes: `sm`, `md`, `lg`
- Loading state (spinner + disabled)

#### Badge
- Small colored label for status values
- Pass `variant` prop: `draft`, `active`, `completed`, `waiting`, etc.
- Each variant maps to a color

```css
.badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: var(--radius-full);
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.badge--active { background: rgba(0, 212, 138, 0.15); color: var(--success); }
.badge--draft { background: rgba(136, 136, 160, 0.15); color: var(--text-secondary); }
```

---

## Checkpoint — How to Verify Phase 3 is Complete

- [ ] Admin can create a drive with evaluation criteria
- [ ] Admin can create panels within a drive
- [ ] Admin can assign interviewers to a panel (from a list of INTERVIEWER users)
- [ ] Admin can assign candidates to a panel with a queue order
- [ ] Admin can reorder the candidate queue
- [ ] Admin dashboard shows correct counts/summaries
- [ ] Bulk user import works (at minimum JSON array, ideally CSV)
- [ ] Drive status transitions work (DRAFT → ACTIVE → COMPLETED)
- [ ] Deleting a drive cascades to panels, assignments, etc.
- [ ] All admin pages look polished with consistent styling

---

## Common Pitfalls

1. **Prisma cascading deletes** — By default, Prisma does NOT cascade deletes. If you delete a Drive that has Panels, it'll fail with a foreign key constraint error. Add `onDelete: Cascade` to your Prisma relations:
   ```prisma
   model Panel {
     drive Drive @relation(fields: [driveId], references: [id], onDelete: Cascade)
   }
   ```

2. **Candidate assigned to multiple panels** — Add a check in the "assign candidates" endpoint to verify a candidate isn't already in another panel within the same drive. Query `PanelCandidate` joined with `Panel` where `driveId` matches.

3. **Stale data on the frontend** — After creating/updating/deleting, remember to refetch the list. A simple pattern: call `fetchDrives()` after every mutation. For a better UX, optimistically update the local state and refetch in the background.

4. **Empty states** — Don't forget to handle the case where there are no drives, no panels, no users yet. Show a friendly message and a CTA button ("Create your first drive →"). Empty states are a big part of admin UX.

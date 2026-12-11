# Phase 2 — Authentication & User Management

**Goal:** Complete auth system with JWT, admin user CRUD, email credential delivery, and React protected routes.

**What you'll learn:** JWT mechanics (how access + refresh tokens work together), bcrypt password hashing, Express middleware chains, role-based access control, React context for global state, axios interceptors.

**Estimated time:** 5–7 days

**Prerequisite:** Phase 1 complete (server running, Prisma schema migrated, client shell rendering)

---

## Concepts to Understand First

### JWT (JSON Web Tokens)

A JWT is a signed string containing a payload (e.g., `{ userId, role }`). The server signs it with a secret key — anyone can decode it, but only the server can verify it wasn't tampered with.

**Why two tokens?**
- **Access token** — Short-lived (15 min). Sent in the `Authorization: Bearer <token>` header on every API request. If stolen, the damage window is small.
- **Refresh token** — Long-lived (7 days). Stored in an `httpOnly` cookie (JS can't read it — XSS-proof). Used ONLY to get a new access token when the current one expires.

**The flow:**
```
1. User logs in → Server returns access token (in response body) + refresh token (in httpOnly cookie)
2. Client stores access token in memory (React state, NOT localStorage)
3. Every API call includes `Authorization: Bearer <accessToken>`
4. Access token expires (15 min) → API returns 401
5. Axios interceptor catches 401 → calls POST /api/auth/refresh (cookie sent automatically)
6. Server verifies refresh token → returns new access token
7. Axios retries the original request with the new access token
8. User never notices any of this
```

### bcrypt
Never store plain-text passwords. `bcrypt.hash(password, 10)` hashes the password with 10 salt rounds. `bcrypt.compare(input, hash)` verifies a login attempt. The hash includes the salt, so each password gets a unique hash even if two users have the same password.

### Middleware Chain
Express processes requests through a chain of middleware functions. For a protected admin route:

```
Request → cors → json parser → auth middleware → rbac('ADMIN') → controller → response
```

Each middleware either calls `next()` to pass to the next one, or sends a response (stopping the chain).

---

## Step-by-Step Guide

### Step 2.1 — Auth Service (`server/src/services/auth.service.js`)

This file handles the crypto and token operations. No Express/HTTP logic here — pure business logic.

**What to implement:**

1. **`hashPassword(plainPassword)`** — Uses `bcrypt.hash()` with 10 salt rounds. Returns the hash.

2. **`comparePassword(plainPassword, hash)`** — Uses `bcrypt.compare()`. Returns boolean.

3. **`generateAccessToken(user)`** — Uses `jsonwebtoken.sign()` with payload `{ userId: user.id, role: user.role }`, signed with `JWT_SECRET`, expires in `'15m'`.

4. **`generateRefreshToken(user)`** — Same but signed with `JWT_REFRESH_SECRET`, expires in `'7d'`.

5. **`verifyAccessToken(token)`** — Uses `jwt.verify()` with `JWT_SECRET`. Returns the decoded payload or throws.

6. **`verifyRefreshToken(token)`** — Same but with `JWT_REFRESH_SECRET`.

**How to proceed:**
```js
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

// Install: npm install bcrypt jsonwebtoken

const SALT_ROUNDS = 10;

async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

// ... implement the rest following the same pattern
// jwt.sign(payload, secret, { expiresIn: '15m' })
// jwt.verify(token, secret) — throws if expired/invalid
```

> [!TIP]
> **Testing tip:** Write a quick scratch script that generates a token, decodes it, and verifies it. Understanding JWT by seeing it work will make debugging auth issues 10x easier.
> ```js
> const token = jwt.sign({ test: true }, 'secret', { expiresIn: '10s' });
> console.log(jwt.decode(token)); // See the payload + exp timestamp
> setTimeout(() => jwt.verify(token, 'secret'), 11000); // Watch it throw
> ```

---

### Step 2.2 — Auth Middleware (`server/src/middleware/auth.js`)

This middleware runs before every protected route.

**What it does:**
1. Read the `Authorization` header from the request
2. Extract the token (format: `Bearer <token>`)
3. Verify it with `verifyAccessToken()`
4. If valid, attach the decoded user to `req.user = { userId, role }`
5. Call `next()`
6. If invalid/missing, throw `UnauthorizedError`

**How to proceed:**
```js
const { verifyAccessToken } = require('../services/auth.service');
const { UnauthorizedError } = require('../utils/errors');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('No token provided');
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = verifyAccessToken(token);
    req.user = decoded; // { userId, role }
    next();
  } catch (err) {
    throw new UnauthorizedError('Invalid or expired token');
  }
}
```

---

### Step 2.3 — RBAC Middleware (`server/src/middleware/rbac.js`)

This runs AFTER the auth middleware (so `req.user` already exists).

**How to proceed:**
- Create a function `authorize(...allowedRoles)` that returns a middleware
- The middleware checks if `req.user.role` is in `allowedRoles`
- If not, throw `ForbiddenError`

```js
// Usage in routes:
// router.get('/admin-only', authenticate, authorize('ADMIN'), controller)
// router.get('/staff', authenticate, authorize('ADMIN', 'INTERVIEWER'), controller)

function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!allowedRoles.includes(req.user.role)) {
      throw new ForbiddenError('Insufficient permissions');
    }
    next();
  };
}
```

> [!NOTE]
> **Why separate auth and RBAC?** Separation of concerns. `authenticate` answers "who are you?" and `authorize` answers "are you allowed?". Some routes need auth but no specific role (any logged-in user), others need specific roles.

---

### Step 2.4 — Auth Routes & Controller

#### `server/src/routes/auth.routes.js`

Define three endpoints:

| Method | Path | Purpose | Auth? |
|---|---|---|---|
| POST | `/api/auth/login` | Login with email + password | No |
| POST | `/api/auth/refresh` | Get new access token using refresh cookie | No (cookie-based) |
| POST | `/api/auth/logout` | Clear refresh token cookie | No |

**How to proceed:**
```js
const router = require('express').Router();
const authController = require('../controllers/auth.controller');

router.post('/login', authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);

module.exports = router;
```

#### `server/src/controllers/auth.controller.js`

**Login handler — how to proceed:**
1. Extract `email` and `password` from `req.body`
2. Find user by email in DB (`prisma.user.findUnique({ where: { email } })`)
3. If not found, throw `UnauthorizedError('Invalid credentials')` — don't reveal whether the email exists
4. Compare password with hash using `comparePassword()`
5. If mismatch, throw `UnauthorizedError('Invalid credentials')`
6. Generate access token and refresh token
7. Set the refresh token as an `httpOnly` cookie:
```js
res.cookie('refreshToken', refreshToken, {
  httpOnly: true,       // JS can't access this cookie
  secure: process.env.NODE_ENV === 'production', // HTTPS only in prod
  sameSite: 'strict',   // CSRF protection
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
});
```
8. Return the access token + user info (name, role, mustChangePassword) in the response body

**Refresh handler — how to proceed:**
1. Read `refreshToken` from `req.cookies` (install `cookie-parser` middleware!)
2. If no cookie, throw `UnauthorizedError`
3. Verify the refresh token
4. Find the user in DB (they might have been deleted since the token was issued)
5. Generate a new access token
6. Return it

**Logout handler:**
1. Clear the refresh cookie: `res.clearCookie('refreshToken')`
2. Return success

> [!IMPORTANT]
> **Install cookie-parser:** `npm install cookie-parser` and add `app.use(cookieParser())` in your Express setup. Without this, `req.cookies` is undefined.

---

### Step 2.5 — User CRUD Routes (Admin Only)

#### `server/src/routes/user.routes.js`

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/users` | Create a new user (admin only) |
| GET | `/api/users` | List all users with filters (admin only) |
| GET | `/api/users/:id` | Get single user (admin only) |
| PUT | `/api/users/:id` | Update user (admin only) |
| DELETE | `/api/users/:id` | Delete user (admin only) |

All routes need: `authenticate` → `authorize('ADMIN')` → controller

#### `server/src/controllers/user.controller.js`

**Create user — how to proceed:**
1. Extract `email`, `name`, `role` from `req.body`
2. Generate a random temporary password (e.g., `crypto.randomBytes(4).toString('hex')` → 8 chars)
3. Hash it with `hashPassword()`
4. Create user in DB with `mustChangePassword: true`
5. Send email with credentials (call the email service — next step)
6. Return the created user (without the password hash!)

**List users — how to proceed:**
- Accept query params: `?role=CANDIDATE&search=john`
- Use Prisma's `where` with `role` filter and `name`/`email` `contains` search
- Select only the fields you need (exclude `passwordHash`)
- Add pagination: `?page=1&limit=20` → Prisma's `skip` and `take`

**Pointer:** Use Prisma's `select` or `omit` to exclude `passwordHash` from all responses:
```js
const user = await prisma.user.findUnique({
  where: { id },
  select: { id: true, email: true, name: true, role: true, createdAt: true }
  // passwordHash is NOT included
});
```

---

### Step 2.6 — Email Service (`server/src/services/email.service.js`)

**How to proceed:**
1. Install `nodemailer`: `npm install nodemailer`
2. Create a transporter using SMTP config from env vars
3. Create a function `sendCredentials(email, name, tempPassword)` that sends a formatted email

```js
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

async function sendCredentials(to, name, tempPassword) {
  await transporter.sendMail({
    from: '"PanelFlow" <noreply@panelflow.dev>',
    to,
    subject: 'Your PanelFlow Account',
    html: `
      <h2>Welcome to PanelFlow, ${name}!</h2>
      <p>Your account has been created. Use these credentials to log in:</p>
      <p><strong>Email:</strong> ${to}</p>
      <p><strong>Temporary Password:</strong> ${tempPassword}</p>
      <p>You will be asked to change your password on first login.</p>
    `,
  });
}
```

> [!TIP]
> **For development**, use [Ethereal](https://ethereal.email/) — a fake SMTP service that catches emails without actually sending them. Nodemailer has built-in support:
> ```js
> const testAccount = await nodemailer.createTestAccount();
> // Use testAccount.smtp config — emails go to ethereal.email where you can view them
> ```

---

### Step 2.7 — Change Password Flow

**Add a route:** `PUT /api/auth/change-password` (requires auth — any role)

**How to proceed:**
1. Extract `currentPassword` and `newPassword` from `req.body`
2. Find the user, compare `currentPassword` with stored hash
3. Hash `newPassword`, update in DB, set `mustChangePassword: false`
4. Return success

**On the client side:** After login, if `mustChangePassword` is `true`, redirect to `/change-password` instead of the dashboard.

---

### Step 2.8 — Seed Script

Create `server/prisma/seed.js`:

**How to proceed:**
- Use Prisma client to upsert a default admin:
  - Email: `admin@panelflow.dev`
  - Password: hash of `admin123` (or whatever you want)
  - Role: `ADMIN`
  - `mustChangePassword: false` (so you can log in during development)

Add to `server/package.json`:
```json
"prisma": {
  "seed": "node prisma/seed.js"
}
```

Run with: `npx prisma db seed`

---

### Step 2.9 — Client-Side Auth

#### `client/src/context/AuthContext.jsx`

**How to proceed:**
1. Create a context with `createContext()`
2. Store `user` (object with name, role, etc.) and `accessToken` in state
3. Provide functions: `login(email, password)`, `logout()`, `refreshToken()`
4. On mount, try to refresh the token (in case the user has a valid refresh cookie from a previous session)
5. Expose an `isLoading` state while checking auth on mount — show a spinner until resolved

```jsx
// Skeleton
const AuthContext = createContext(null);

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [loading, setLoading] = useState(true); // true until initial auth check

  // On mount, try to refresh token
  useEffect(() => {
    tryRefresh().finally(() => setLoading(false));
  }, []);

  async function login(email, password) {
    const res = await axios.post('/api/auth/login', { email, password });
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
  }

  // ... logout, tryRefresh

  return (
    <AuthContext.Provider value={{ user, accessToken, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}
```

#### `client/src/api/axios.js`

Create an axios instance with an interceptor for automatic token refresh:

**How to proceed:**
1. Create `const api = axios.create({ baseURL: '/api' })`
2. Add a **request interceptor** that attaches `Authorization: Bearer <token>` to every request
3. Add a **response interceptor** that catches 401 errors, calls the refresh endpoint, and retries the original request

```js
// The tricky part: the interceptor needs access to the current token
// and the setAccessToken function. Two approaches:
//
// A) Store token in a module-level variable (simpler, slightly hacky)
// B) Pass the auth context into the axios setup (cleaner, more wiring)
//
// Approach A is fine for learning. Store the token in a variable that
// AuthContext updates whenever the token changes.
```

> [!WARNING]
> **Concurrent refresh race condition:** If two API calls fail with 401 simultaneously, you don't want two refresh requests. Use a "refresh promise" pattern: the first 401 triggers a refresh and stores the promise; subsequent 401s wait on the same promise.

#### `client/src/components/common/ProtectedRoute.jsx`

**How to proceed:**
- Takes a `roles` prop (array of allowed roles)
- If `loading`, show a spinner
- If no `user`, redirect to `/`
- If `user.mustChangePassword`, redirect to `/change-password`
- If `user.role` not in `roles`, redirect to unauthorized page
- Otherwise, render `<Outlet />` (react-router nested routes)

```jsx
// Usage in App.jsx:
// <Route element={<ProtectedRoute roles={['ADMIN']} />}>
//   <Route path="/admin" element={<AdminDashboard />} />
// </Route>
```

#### `client/src/pages/LoginPage.jsx`

**How to proceed:**
- Simple form: email input, password input, submit button
- On submit, call `login()` from AuthContext
- On success, redirect based on role:
  - `ADMIN` → `/admin`
  - `INTERVIEWER` → `/interviewer`
  - `CANDIDATE` → `/candidate`
- Show error toast on failure
- Style it to feel premium — centered card on a dark background with your accent color, subtle box shadow, the PanelFlow name/logo at the top

---

### Step 2.10 — Request Validation Middleware

Install `zod` (or `joi`): `npm install zod`

Create `server/src/middleware/validate.js`:

**How to proceed:**
- Create a middleware factory: `validate(schema)` returns a middleware
- The middleware runs `schema.parse(req.body)` (Zod) or `schema.validate(req.body)` (Joi)
- If validation fails, throw `BadRequestError` with the error details
- Use it like: `router.post('/login', validate(loginSchema), authController.login)`

Example schemas (define in the route file or a separate schemas file):
```js
const { z } = require('zod');

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(100),
  role: z.enum(['ADMIN', 'INTERVIEWER', 'CANDIDATE']),
});
```

---

## Checkpoint — How to Verify Phase 2 is Complete

- [ ] Seed script creates admin user, `npx prisma db seed` succeeds
- [ ] `POST /api/auth/login` with correct credentials returns an access token + sets a refresh cookie
- [ ] `POST /api/auth/login` with wrong credentials returns 401
- [ ] Accessing a protected route without a token returns 401
- [ ] Accessing an admin route with a CANDIDATE token returns 403
- [ ] `POST /api/auth/refresh` returns a new access token (verify by waiting 15+ min or reducing token expiry during testing)
- [ ] `POST /api/users` (as admin) creates a user with a hashed password
- [ ] Email is sent with temporary credentials (check Ethereal inbox)
- [ ] Client login page works — logging in redirects to the correct dashboard based on role
- [ ] Refreshing the browser page doesn't log the user out (refresh token kicks in)
- [ ] `mustChangePassword: true` users are redirected to change-password page
- [ ] After changing password, `mustChangePassword` is set to `false` and user proceeds to dashboard

---

## Common Pitfalls

1. **Storing JWT in localStorage** — Don't. It's vulnerable to XSS. Store the access token in React state (memory) and the refresh token in an httpOnly cookie.

2. **Forgetting `credentials: 'include'`** — Axios won't send cookies to cross-origin requests unless you set `withCredentials: true`. Since you're using Vite's proxy during dev, this isn't an issue, but add it anyway for production.

3. **Prisma connection in Docker** — If your server runs in Docker but Prisma CLI runs on your host, the `DATABASE_URL` needs to point to `localhost` for CLI operations (migrations, seed) and `postgres` (the Docker service name) for the running server. Use two `.env` files or override with env vars.

4. **bcrypt in Docker** — `bcrypt` has native bindings. If you install it on Mac/Windows and copy `node_modules` into a Linux Docker container, it'll crash. Always run `npm install` inside the container (the Dockerfile does this correctly).

5. **Refresh token rotation** — For extra security, consider generating a new refresh token with each refresh request (and invalidating the old one). This limits the damage if a refresh token is leaked. For learning purposes, reusing the same refresh token is fine.

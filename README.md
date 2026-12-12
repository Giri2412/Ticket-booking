# Event Ticket Booking System

Production-ready full-stack Event Ticket Booking application built on branch `feat/tdd-implementation` following strict **Test-Driven Development (Red–Green–Refactor)**.

## Tech Stack
- **Backend:** Node.js, TypeScript, Express, Prisma ORM, SQLite, bcryptjs, JSON Web Tokens (`jsonwebtoken`)
- **Testing:** Vitest + Supertest (`backend/tests/*.test.ts` — 5 suites, 28 tests)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Containers:** Multi-stage Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile` with Nginx `/api` proxy) and `compose.yaml`

## Key Features & Production Hardening
- **Authentication & RBAC:** Email/password registration and login (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`) with bcrypt password hashing, JWT Bearer auth, and `USER` / `ADMIN` role enforcement.
- **Security Hardening:** Defensive HTTP headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`), `X-Powered-By` disabled, JSON payload size limits (`100kb`), configurable `CORS_ORIGIN`, auth rate limiting (`429`), and production `JWT_SECRET` guard + graceful `SIGTERM`/`SIGINT` shutdown.
- **Events Discovery & Admin CRUD:** Search (`?q=`), availability filter (`?availableOnly=true`), sorting (`date_asc`, `price_asc`, `price_desc`), and pagination (`?page=&limit=`) on `GET /api/events`; Admin create/edit/delete (`POST/PUT/DELETE /api/events`) preventing seat reduction below booked count and blocking deletion (`409`) when bookings exist.
- **Transactional Bookings & Digital Ticket Passes:** Atomic seat reservations (`POST /api/bookings`), past-event booking guard (`409`), cancellation with seat restoration (`PATCH /api/bookings/:id/cancel`), booking receipt details with `TKT-XXXXXX` reference codes (`GET /api/bookings/:id`), and Admin revenue/occupancy analytics (`GET /api/bookings/stats`).
- **Health Check:** `GET /api/health` verifies live SQLite connectivity (`SELECT 1`) and returns uptime.

## Local Setup

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npx prisma migrate dev
npm run seed
npm run dev
```
- API runs on `http://localhost:4000` (health check: `GET /api/health`).
- Seeded demo admin: `admin@eventora.local` / `Admin123!`.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
- Vite dev server runs on `http://localhost:5173` and proxies `/api` requests to `http://localhost:4000`.

### 3. Production Docker Run
```bash
JWT_SECRET="your-strong-32-char-secret" docker compose up --build
```
- Serves the built React SPA and proxies `/api` on `http://localhost:8080`.

## Running Tests & Builds
```bash
# Backend integration tests (Vitest + Supertest against isolated SQLite test.db)
cd backend
npm test
npm run build

# Frontend typecheck & production build
cd ../frontend
npm run build
```

## My AI Usage
- **Gemini:** Used for architecture analysis, TDD execution planning, strict Red–Green–Refactor guardrails, and initial scaffolding blueprints (see `prompts/gemini-session-1.md`).
- **Google Antigravity:** Used for local file generation, Prisma migration setup, incremental Red–Green–Refactor test and implementation cycles, production hardening, Docker packaging, terminal test/build verification, live browser verification, and Git commit/PR workflow (see `prompts/antigravity-session-1.md`).
- Every AI-assisted commit on `feat/tdd-implementation` includes `Co-authored-by: Google Antigravity <antigravity@users.noreply.github.com>`.
- **Candidate reflection:** Review the commit history, test cases, and transaction logic before merging `feat/tdd-implementation` into `main` using **"Create a merge commit"** (never Squash) to preserve the Red–Green–Refactor TDD commit trail.

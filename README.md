# Event Ticket Booking System

Full-stack Event Ticket Booking application built on branch `feat/tdd-implementation` following strict **Test-Driven Development (Red–Green–Refactor)**.

## Tech Stack
- **Backend:** Node.js, TypeScript, Express, Prisma ORM, SQLite, bcryptjs, JSON Web Tokens (`jsonwebtoken`)
- **Testing:** Vitest + Supertest (`backend/tests/*.test.ts`)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4

## Key Features & Guarantees
- **Authentication & RBAC:** Email/password registration and login (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`) with bcrypt password hashing, JWT Bearer auth, and `USER` / `ADMIN` role enforcement. Public registration always creates `USER`.
- **Events Management:** Public event discovery and search (`GET /api/events?q=...`, `GET /api/events/:id`), plus Admin-only creation, updates, and deletion (`POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`). Updating `totalSeats` prevents reducing capacity below already booked seats, and deletion is blocked (`409`) if booking history exists.
- **Transactional Ticket Bookings:** Atomic seat reservation (`POST /api/bookings`) and cancellation (`PATCH /api/bookings/:id/cancel`) executed inside `prisma.$transaction` with conditional `availableSeats >= seats` updates to prevent concurrent overselling. Includes user booking history (`GET /api/bookings/me`) and Admin overview (`GET /api/bookings`).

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
- **Google Antigravity:** Used for local file generation, Prisma migration setup, incremental Red–Green–Refactor test and implementation cycles, terminal test/build verification, and Git commit/branch workflow (see `prompts/antigravity-session-1.md`).
- Every AI-assisted commit on `feat/tdd-implementation` includes `Co-authored-by: Google Antigravity <antigravity@users.noreply.github.com>`.
- **Candidate reflection:** Review the commit history, test cases, and transaction logic before merging `feat/tdd-implementation` into `main` using **"Create a merge commit"** (not Squash) to preserve the Red–Green–Refactor TDD commit trail.

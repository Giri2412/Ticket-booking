# Eventora Box Office — Event Ticket Booking System

Full-stack **Event Ticket Booking System** built on branch `feat/tdd-implementation` following strict **Test-Driven Development (Red–Green–Refactor)** for the Incubyte TDD Kata.

## Tech Stack
- **Backend:** Node.js, TypeScript, Express, Prisma ORM, SQLite (`file:./dev.db` / `file:./prod.db`), bcryptjs, JSON Web Tokens (`jsonwebtoken`)
- **Testing:** Vitest + Supertest (`backend/tests/*.test.ts` — 8 suites, 45 integration tests)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4 (Crisp Cool Paper & Cobalt Blue UI)
- **Deployment / Containers:** Render single-URL Express + SPA hosting (`render.yaml`), multi-stage Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile`), and `compose.yaml`

## Application Screenshots

### Events Discovery & Filters
![Eventora Box Office Events Dashboard](./docs/screenshots/events-dashboard.png)

### Box Office Administration & Capacity Management
![Eventora Box Office Admin Dashboard](./docs/screenshots/admin-dashboard.png)

## Core API Endpoints & Business Rules

### Authentication
- `POST /api/auth/register` — Register user (`name`, `email`, `password`), hashes password with bcrypt, always assigns `USER` role, returns `{ user, token }`
- `POST /api/auth/login` — Authenticate with `email` and `password`, returns JWT `{ user, token }`
- `GET /api/auth/me` — Retrieve authenticated user profile (`Authorization: Bearer <token>`)

### Events
- `GET /api/events` — List upcoming events with pagination (`?page=&limit=`) and sorting (`date_asc`, `price_asc`, `price_desc`)
- `GET /api/events/search` — Search/filter events by `?q=` (name/venue/description/code), `?category=`, date range (`?from=&to=`), price range (`?minPrice=&maxPrice=` in cents), and `?availableOnly=true`
- `GET /api/events/:id` — Get single event details
- `POST /api/events` *(Admin only)* — Create event with unique `code`, `title`, `description`, `venue`, `category`, `date`, `totalSeats`, and `priceCents` (rejects duplicate `code` with `409`)
- `PUT /api/events/:id` *(Admin only)* — Update event details, enforcing unique `code` and preventing `totalSeats` below already-booked seats
- `POST /api/events/:id/add-seats` *(Admin only)* — Increment `totalSeats` and `availableSeats` (`{ "seats": 50 }`)
- `DELETE /api/events/:id` *(Admin only)* — Delete event (blocked with `409` if booking history exists)

### Bookings & Payments
- `POST /api/coupons/validate` — Validate promo coupon codes (e.g., `WELCOME10` for 10% off, `EARLY5` for $5.00 off) against ticket subtotal
- `GET /api/coupons` & `POST /api/coupons` *(Admin only)* — List and create promo coupons
- `POST /api/payments/create-intent` — Create an HMAC-signed payment intent (`QR_UPI`, `UPI_ID`, or `CARD`), apply coupon discount, and return `PAY-XXXXXXXX` ref and `upi://pay` QR URI
- `POST /api/events/:id/book` *(and `POST /api/bookings`)* — Verify signed payment intent (`QR_UPI`, `UPI_ID` collect approval, or `CARD` Visa/RuPay/Mastercard Luhn + expiry + CVV validation) and atomically book whole-number `tickets >= 1` inside `prisma.$transaction`, enforcing `availableSeats >= tickets` and future event date (`409` if sold out or started), storing `discountCents`, `couponCode`, `paymentMethod`, `paymentBrand`, `paymentRef`, `paymentStatus`, `cardLast4`, `totalPriceCents`, and `status: "CONFIRMED"`
- `GET /api/bookings/me` — List logged-in user's bookings with `TKT-XXXXXX` reference codes
- `GET /api/bookings/:id` — View individual booking receipt (owner or Admin)
- `GET /api/bookings` & `GET /api/bookings/stats` *(Admin only)* — View all bookings and revenue/occupancy totals
- `POST /api/bookings/:id/cancel` *(and `PATCH /api/bookings/:id/cancel`)* — Cancel booking (owner only, strictly before event starts, cannot cancel twice) and atomically restore `availableSeats`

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
- API runs on `http://localhost:4000` (health check: `GET /api/health` and `GET /health`).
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
See [test-report.txt](./test-report.txt) for the latest test execution report.

## My AI Usage
- **Tools Used:** **Gemini** (`https://share.gemini.google/rL0oZhmqlQ6r`) and **Google Antigravity**.
- **How They Were Used:**
  - **Gemini:** Used for initial architecture analysis, TDD execution planning, strict Red–Green–Refactor guardrails, and scaffolding blueprints (saved in `prompts/gemini-session-1.md`).
  - **Google Antigravity:** Used for local file scaffolding, Prisma SQLite schema migrations, writing failing tests first and minimal implementations across Red–Green–Refactor cycles, frontend React + TypeScript + Tailwind UI crafting and theming, production hardening, Docker/Render configuration, and running tests/builds and live browser verification (saved unedited in `prompts/antigravity-session-1.jsonl` and `prompts/antigravity-session-1.md`).
- **Commit Attribution:** Every AI-assisted commit on `feat/tdd-implementation` ends with two empty lines and `Co-authored-by: Google Antigravity <antigravity@users.noreply.github.com>`.
- **Reflection:** Enforcing strict Red–Green–Refactor commits prevented AI code generation from one-shotting unverified logic, caught real edge cases early (concurrent booking race conditions, malformed JSON `500` responses, null date coercion, and missing kata routes), and produced a clean, auditable Git history.

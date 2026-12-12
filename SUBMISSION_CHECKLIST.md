# Incubyte Assessment Requirements Checklist

## 1. Backend API (RESTful)
- [x] Node.js / TypeScript + Express + Prisma ORM
- [x] Persistent SQLite database with Prisma migrations (not in-memory)
- [x] `POST /api/auth/register` and `POST /api/auth/login` with JWT authentication (`GET /api/auth/me` included)
- [x] Event model includes unique `id`, unique `code`, `title`, `venue`, `category`, `date`, `priceCents`, `totalSeats`, `availableSeats`
- [x] `POST /api/events` (Admin only) with unique event code enforcement (`409` on duplicate)
- [x] `GET /api/events` (upcoming events list with sorting & pagination)
- [x] `GET /api/events/search` (search/filter by name, venue, code, category, date range `from`/`to`, and price range `minPrice`/`maxPrice`)
- [x] `PUT /api/events/:id` (Admin only, enforces unique `code` and prevents lowering `totalSeats` below booked seats)
- [x] `DELETE /api/events/:id` (Admin only, protects booking history with `409`)
- [x] `POST /api/events/:id/book` with `{ tickets }` (`POST /api/bookings` also supported)
- [x] `POST /api/events/:id/add-seats` with `{ seats }` (Admin only)
- [x] `GET /api/bookings/me` (logged-in user's bookings)
- [x] `POST /api/bookings/:id/cancel` (owner-only, before event starts, blocks double cancel, restores `availableSeats`)
- [x] Business rules verified by integration tests: unique code, whole-number ticket count >= 1 and <= available, past-event guard, booking record totals/timestamps/status, concurrent oversell protection

## 2. Frontend Application (React + TypeScript + Tailwind)
- [x] User registration and login forms
- [x] Upcoming events dashboard displaying event code, category, venue, date, price, availability
- [x] Search & filter controls (text search, category, date range, price range, availability, sort)
- [x] "Book" button with Secure Checkout Payment Modal (`QR Code` SVG generator, `UPI ID / GPay` mobile collect pop-up, `Visa` / `RuPay` / `Mastercard` card form, and promo coupons), disabled when sold out or started
- [x] "My Bookings" page with Digital Ticket Pass and "Cancel" button (hidden/blocked after event start or cancellation)
- [x] Admin UI to add, update, delete events and add seats (`POST /api/events/:id/add-seats`)

## 3. Process, Git & AI Usage Policy
- [x] Strict Red–Green–Refactor commit history on `feat/tdd-implementation` (45 passing backend tests across 8 files; full SOLID Controller → Service → Prisma layering across Auth, Events, Bookings, and Payments)
- [x] Two empty lines + `Co-authored-by: Google Antigravity <antigravity@users.noreply.github.com>` on every commit
- [x] Detailed `## My AI Usage` section in `README.md` covering tools, usage, and reflection
- [x] Raw unedited AI session logs saved in `prompts/` (`antigravity-session-1.jsonl`, `antigravity-session-1.md`, `gemini-session-1.md`)
- [x] Application screenshots added to `docs/screenshots/` (`events-dashboard.png`, `admin-dashboard.png`) and embedded in `README.md`
- [x] `test-report.txt` updated with verified results (`8 test files, 45 tests passed`)
- [x] Live deployment configured (`https://eventora-backend-352f.onrender.com` serving both React UI + Express API)

## 4. Candidate Action Before Final Submission
- [ ] Merge [PR #3](https://github.com/Giri2412/Ticket-booking/pull/3) into `main` using **"Create a merge commit"** (never Squash) and trigger Render deploy on `main`
- [ ] **Fresh repository check (Assessment Page 4):** Verify with Incubyte whether `Giri2412/Ticket-booking` (which has earlier `main` commits from May–Dec 11, 2026) is acceptable, or create a fresh GitHub repository/bundle whose first commit is dated after you received the assessment

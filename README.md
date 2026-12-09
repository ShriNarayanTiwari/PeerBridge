# PeerBridge — Peer-to-Peer Learning Platform

PeerBridge is a full-stack peer-to-peer learning platform that connects learners with volunteer peer tutors by subject, experience level, and upcoming availability, and manages the complete session lifecycle from booking request through completion and learner feedback.

## Smart Match AI Disclosure

**Smart Match uses the real Gemini API (`gemini-4-hydrogen`, a free-tier-eligible model called exclusively on the server via `@google/genai` using `GEMINI_API_KEY`) to rank and explain candidate tutors fetched directly from PostgreSQL, and automatically falls back to deterministic keyword ranking with a visible `Basic match (AI unavailable)` badge if `GEMINI_API_KEY` is missing, rate-limited, or unreachable.**

- **Cost profile**: `gemini-4-hydrogen` is free-tier-eligible in Google AI Studio and does not require a paid API key; usage-based billing applies only if your configured `GEMINI_API_KEY` is linked to a billing-enabled Google Cloud project.
- **Anti-hallucination guarantee**: Every Smart Match request queries PostgreSQL first and validates every returned `tutorId` against that live candidate list, so invented tutors, ratings, or time slots are structurally impossible.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4 (Crisp Slate & Calm Indigo with Light/Dark mode)
- **Backend**: Express (`server.ts` / `src/app.ts`), Zod server-side input validation, Drizzle ORM
- **Database**: Cloud SQL for PostgreSQL (`pg` Pool using Object Method)
- **Authentication**: Firebase Auth (Sign in with Google via popup) verified server-side with `firebase-admin`
- **AI Ranking**: `@google/genai` server-side (`gemini-4-hydrogen`) with keyword fallback

---

## Setup & Local Development

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Environment variables**:
   See `.env.example`. In Google AI Studio / Cloud Run, Cloud SQL (`SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`), `GEMINI_API_KEY`, and `firebase-applet-config.json` are provisioned automatically.
3. **Push database schema**:
   Schema is defined in `src/db/schema.ts` and managed by Drizzle Kit (`src/db/drizzle.config.ts`).
4. **Seed demo tutors**:
   ```bash
   npm run seed
   ```
5. **Run the application**:
   ```bash
   npm run dev
   ```
   The Express + Vite server listens on port `3000`.
6. **Build for production**:
   ```bash
   npm run build
   npm start
   ```

---

## Seed Data Instructions

Run the idempotent seed script at any time:

```bash
npm run seed
```

- Populates **16 demo tutors** and **3 demo learners** across general and technical subjects including Mathematics, Spoken English, Hindi, Physics, Chemistry, Biology, Hindustani & Carnatic Music, Guitar, Art & Sketching, French & German, Career & Interview Prep, plus Programming & Data Analytics.
- Includes **Ananya Deshmukh**, a beginner-level **Python** tutor explicitly offering help with **Python loops (`for` and `while` loops)** and upcoming future UTC slots.
- Every seeded row across `profiles`, `skills`, `slots`, `requests`, and `feedback` is flagged with `is_demo = true` in PostgreSQL, with a clear sample-data disclosure displayed on the landing page's About section and footer.
- On a freshly deployed database with no tutors yet, the backend automatically runs the idempotent seed on the first tutor query. Re-running `npm run seed` manually refreshes only rows where `is_demo = true` inside a transaction and never modifies real user records (`is_demo = false`).

---

## How Profiles & Data Are Stored

All data is stored in five normalized PostgreSQL tables defined in `src/db/schema.ts`:

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| `profiles` | `id` (PK = Firebase Auth UID), `display_name`, `bio`, `is_demo`, `created_at` | Primary key is the user's Firebase UID (`TEXT`). |
| `skills` | `id` (PK), `tutor_id` (FK → `profiles.id`), `subject`, `level`, `is_demo`, `created_at` | Index `idx_skills_subject` on `subject`; index on `tutor_id`. |
| `slots` | `id` (PK), `tutor_id` (FK → `profiles.id`), `start`, `end`, `is_demo`, `created_at` | Stored as `TIMESTAMPTZ` in UTC; rendered in each viewer's local timezone. |
| `requests` | `id` (PK), `learner_id` (FK → `profiles.id`), `slot_id` (FK → `slots.id`), `status`, `is_demo`, `created_at` | Status in `pending`, `accepted`, `declined`, `completed`. Unique `(learner_id, slot_id)` prevents duplicate requests per learner/slot. Partial unique index `uq_requests_slot_active` enforces at most one `accepted`/`completed` request per slot. |
| `feedback` | `id` (PK), `request_id` (FK → `requests.id`, UNIQUE), `rating` (1–5), `comment`, `is_demo`, `created_at` | One feedback entry per completed request. |

**Unified Learner + Tutor Accounts**: When a user signs in with Google, the backend middleware (`src/middleware/auth.ts`) verifies their Firebase ID token and automatically upserts their row in `profiles` using their Firebase UID as `profiles.id`. Every signed-in user starts as a learner and automatically becomes discoverable as a tutor once they add skills and open future slots on the **Become a Tutor** screen—using the exact same account.

---

## Server-Enforced Permission Model

All authorization rules are enforced on the Express backend (`src/middleware/auth.ts`, `src/db/repository.ts`, and `src/app.ts`) and return clear HTTP status codes with user-friendly messages:

- **Authentication (`401 Unauthorized`)**: All profile mutations, skill/slot management, session requests, status transitions, and feedback endpoints require a valid `Authorization: Bearer <Firebase ID Token>` header verified via `firebase-admin`.
- **Own Profile Only (`403 Forbidden`)**: Users may edit only their own profile (`PUT /api/profile/me` or `PUT /api/profiles/:id` where `:id === req.user.uid`) and delete only their own skills and slots.
- **No Self-Booking (`403 Forbidden`)**: Learners cannot request their own availability slot (`slot.tutorId === learnerId`).
- **Tutor-Only Accept / Decline (`403 Forbidden`)**: Only the tutor who owns a slot may call `POST /api/requests/:id/accept` or `/decline`. Accepting runs inside a PostgreSQL transaction that checks for active conflicts, marks the target request `accepted`, and atomically marks all competing `pending` requests for the same `slot_id` as `declined`.
- **Participant-Only Visibility & Completion (`403 Forbidden`)**: `GET /api/requests` strictly filters to rows where the caller is the learner or the slot's tutor. `GET /api/requests/:id` and `POST /api/requests/:id/complete` reject non-participants with `403`.
- **Learner-Only Post-Completion Feedback (`400` / `403` / `409`)**: Only the request's learner may submit feedback (`403` for tutor/outsider), only after the session is `completed` (`400`), with integer rating `1–5` (`400`), and at most once per request (`409`).
- **Validation & Scheduling Guards (`400` / `409`)**: Past slots, overlapping tutor slots, duplicate `(learner_id, slot_id)` requests, and bookings on already-accepted slots are blocked server-side.

---

## Running Verification Tests

Run the six end-to-end backend tests (search, booking, double-booking blocked, transactional accept flow, permissions, and validation/error handling):

```bash
npm run test:api
```

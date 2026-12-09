# PeerBridge — Peer-to-Peer Learning Platform

PeerBridge helps learners find volunteer peer tutors for a specific topic, skill level, and time. Tutors can review requests and see what the learner is stuck on before the session starts.

[Open the live PeerBridge demo](https://peerbridge.ai.studio/)

## Demo walkthrough

1. Open **Find Tutors** and search for `Python`, `Maths`, or `Chess`. For Smart Match, try `I’m stuck on Python for loops`.
2. Sign in with Google, choose a future slot, and optionally add a one-line topic note. To verify acceptance, use a second account that has listed a skill and opened its own slot.
3. Have the tutor accept the request. In **My Sessions**, refresh and confirm that the learner still sees the accepted booking. The accepted session can show a Session Prep Brief, meeting details, and a calendar download.
4. After the scheduled end time, a participant can mark the session completed and the learner can leave feedback.

The live link may run an earlier revision than this repository. The walkthrough describes the features implemented in the source.

## Smart Match AI Disclosure

Smart Match queries PostgreSQL for tutor candidates, then uses `gemini-4-hydrogen` on the server to rank and explain the matches. The server checks returned tutor IDs against the candidate list. When Gemini is unavailable or returns unusable results, deterministic keyword ranking runs and the app displays **Basic match (AI unavailable)**.

On acceptance, Session Prep Brief uses the subject, level, duration, and optional learner note to create a short agenda and practice question. The app identifies whether the brief came from Gemini or the built-in fallback.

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
3. **Prepare a development database**. Create it and apply the schema defined in [`src/db/schema.ts`](src/db/schema.ts). For a new development database with the Drizzle credentials configured, run:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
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

- Populates **50 demo tutors** and **5 demo learners** across general and technical subjects including Mathematics, Spoken English, Hindi, Physics, Chemistry, Biology, Hindustani & Carnatic Music, Guitar, Art & Sketching, French & German, Career & Interview Prep, plus Programming & Data Analytics.
- Includes **Ananya Deshmukh**, a beginner-level **Python** tutor explicitly offering help with **Python loops (`for` and `while` loops)** and upcoming future UTC slots.
- Every seeded row across `profiles`, `skills`, `slots`, `requests`, and `feedback` is flagged with `is_demo = true` in PostgreSQL, with a clear sample-data disclosure displayed on the landing page's About section and footer.
- The backend checks the demo catalogue at startup. The seed adds missing demo records and is safe to rerun without inserting duplicates.

---

## How Profiles & Data Are Stored

All data is stored in five normalized PostgreSQL tables defined in `src/db/schema.ts`:

| Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| `profiles` | `id` (PK = Firebase Auth UID), `display_name`, `bio`, `is_demo`, `created_at` | Primary key is the user's Firebase UID (`TEXT`). |
| `skills` | `id` (PK), `tutor_id` (FK → `profiles.id`), `subject`, `level`, `is_demo`, `created_at` | Index `idx_skills_subject` on `subject`; index on `tutor_id`. |
| `slots` | `id` (PK), `tutor_id` (FK → `profiles.id`), `start`, `end`, `is_demo`, `created_at` | Stored as `TIMESTAMPTZ` in UTC; rendered in each viewer's local timezone. |
| `requests` | `id` (PK), `learner_id` (FK → `profiles.id`), `slot_id` (FK → `slots.id`), `status`, `topic_note`, `prep_brief`, `meeting_details`, `is_demo`, `created_at` | Status in `pending`, `accepted`, `declined`, `completed`. Unique `(learner_id, slot_id)` prevents duplicate requests per learner/slot. Partial unique index `uq_requests_slot_active` enforces at most one `accepted`/`completed` request per slot. |
| `feedback` | `id` (PK), `request_id` (FK → `requests.id`, UNIQUE), `rating` (1–5), `comment`, `is_demo`, `created_at` | One feedback entry per completed request. |

**Unified Learner + Tutor Accounts**: When a user signs in with Google, the backend middleware (`src/middleware/auth.ts`) verifies their Firebase ID token and automatically upserts their row in `profiles` using their Firebase UID as `profiles.id`. Every signed-in user starts as a learner and automatically becomes discoverable as a tutor once they add skills and open future slots on the **Become a Tutor** screen—using the exact same account.

---

## Server-Enforced Permission Model

All authorization rules are enforced on the Express backend (`src/middleware/auth.ts`, `src/db/repository.ts`, and `src/app.ts`) and return clear HTTP status codes with user-friendly messages:

- **Authentication (`401 Unauthorized`)**: All profile mutations, skill/slot management, session requests, status transitions, and feedback endpoints require a valid `Authorization: Bearer <Firebase ID Token>` header verified via `firebase-admin`.
- **Own Profile Only (`403 Forbidden`)**: Users may edit only their own profile (`PUT /api/profile/me` or `PUT /api/profiles/:id` where `:id === req.user.uid`) and delete only their own skills and slots.
- **No Self-Booking (`403 Forbidden`)**: Learners cannot request their own availability slot (`slot.tutorId === learnerId`).
- **Tutor-Only Accept / Decline (`403 Forbidden`)**: Only the tutor who owns a slot may call `POST /api/requests/:id/accept` or `/decline`. Accepting runs inside a PostgreSQL transaction that checks for active conflicts, marks the target request `accepted`, and atomically marks all competing `pending` requests for the same `slot_id` as `declined`.
- **Participant-Only Visibility & Completion (`403 Forbidden`)**: `GET /api/requests` strictly filters to rows where the caller is the learner or the slot's tutor. Request details, prep briefs, and meeting details are restricted to participants. Completion is allowed after the scheduled end time. The tutor manages meeting details.
- **Learner-Only Post-Completion Feedback (`400` / `403` / `409`)**: Only the request's learner may submit feedback (`403` for tutor/outsider), only after the session is `completed` (`400`), with integer rating `1–5` (`400`), and at most once per request (`409`).
- **Validation & Scheduling Guards (`400` / `409`)**: Past slots, overlapping tutor slots, duplicate `(learner_id, slot_id)` requests, and bookings on already-accepted slots are blocked server-side.

---

## Read-only admin console

The source includes an `/admin` dashboard for aggregate counts, paginated records, and ratings and reviews. It uses the existing Google sign-in. Configure a comma-separated `ADMIN_EMAILS` allowlist in the server environment, using the placeholder in [`.env.example`](.env.example). An empty allowlist disables admin access.

Express verifies the Firebase ID token and the verified email before returning admin data. Signed-out callers receive `401`, and signed-in accounts outside the allowlist receive `403` from the admin data endpoints. The table viewer uses an allowlist of tables and caps pages at 25 rows.

## Running verification tests

Run these commands with a development database. The API suite seeds demo records and creates and removes test records.

```bash
npm run lint
npm run build
npm run test:api
```

The nine API checks cover search and Smart Match, booking, double-booking, request acceptance, permissions, validation, Prep Brief, meeting details and completion timing, and read-only admin access.

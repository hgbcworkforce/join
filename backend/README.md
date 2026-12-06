# HGBC First-Timer Portal — Backend API

Production-ready Node.js (Express) & Supabase (PostgreSQL) backend API for the HGBC First-Timer and Guest Management Portal.

---

## 1. Supabase Database Setup

Database changes are managed with the Supabase CLI. Migration files are in `../supabase/migrations/`; do not apply or maintain parallel SQL in `backend/migrations/`.

For a new local database:

```bash
npm run db:start
npm run db:reset
npm run db:status
npm run db:test
```

For a hosted project:

1. Link the project from the repository root:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   ```
2. Inspect migration status and preview changes:
   ```bash
   npx supabase migration list --remote
   npx supabase db push --dry-run --remote
   ```
3. Apply only a reviewed migration set:
   ```bash
   npx supabase db push --remote
   ```
4. In **Project Settings** > **API**:
   - Copy your **Project URL** (`SUPABASE_URL`)
   - Copy your **service_role** secret (`SUPABASE_SERVICE_ROLE_KEY`)
   - Keep the service-role secret private; it bypasses database row-level security.

### Existing projects with manual schema changes

This repository previously used manually applied SQL files and a live migration history may not exist. Do not run the baseline migration over live data without reconciliation.

Before adopting the migration chain:

1. Dump only schema metadata or use Supabase Studio to inventory the existing tables, types, constraints, indexes, triggers, functions, RLS policies, grants, and `cron.job` entries.
2. Compare the inventory with `schema.sql` and `../supabase/migrations/`.
3. For changes already verified in production, repair only the matching migration-history rows as applied:
   ```bash
   npx supabase migration repair --status applied --remote <migration-version>
   ```
4. For missing verified changes, add or apply a forward migration; never edit an applied migration or use repair to conceal missing schema objects.
5. Re-run `migration list --remote` and verify the live catalog, RLS policies, retention job, and dashboard function before deployment.

No project backups are retained by the application. Migration rollback is therefore a forward schema repair, not a data recovery mechanism.

The schema enables RLS on submissions, users, and follow-up notes without granting anonymous or authenticated table access. Public intake is submitted to the backend API, which validates the request and writes using the service-role key. Do not add a direct anonymous insert policy.

---

## 2. Local Development

Use Node.js 22 or newer, as required by the Supabase client runtime.

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
4. Fill in your Supabase credentials in `.env`:
   ```env
   PORT=5000
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
   JWT_SECRET=<output of openssl rand -base64 48>
   ```
5. Start the server in watch mode:
   ```bash
   npm run dev
   ```
6. Run the backend authorization tests:
   ```bash
   npm test
   ```

---

## 3. Deploying to Render

1. Push this repository to GitHub.
2. Log in to [Render](https://render.com) and click **New +** > **Web Service**.
3. Connect your GitHub repository.
4. Set the following configuration:
   - **Name**: `hgbc-firsttimer-api`
   - **Root Directory**: `backend` (if in monorepo) or leave blank if deployed from separate repo.
   - **Environment**: `Node` (Node.js 22 or newer; enforced by `package.json`)
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
5. Under **Environment Variables**, add:
   - `SUPABASE_URL`: (Your Supabase Project URL)
   - `SUPABASE_SERVICE_ROLE_KEY`: (Your Supabase Service Role Key)
   - `JWT_SECRET`: a unique value generated with `openssl rand -base64 48` (at least 32 bytes)
   - `NODE_ENV`: `production`
6. Click **Create Web Service**.
7. Once deployed, copy your Render URL (e.g., `https://hgbc-firsttimer-api.onrender.com/api`) and set it as `VITE_API_BASE_URL` in your frontend!

### JWT secret rotation and sessions

The backend refuses to start if `JWT_SECRET` is missing or shorter than 32 bytes. Generate a different secret for each environment and store it only in that environment's secret configuration; never commit it.

For the T2 deployment:
1. Apply `../supabase/migrations/20261129000000_add_session_version.sql`.
2. Set a newly generated `JWT_SECRET` in the production environment.
3. Deploy the updated backend and confirm it starts successfully.
4. Require users to sign in again. Rotating the secret invalidates all existing access tokens.

The `session_version` database trigger also invalidates a user's existing tokens after a password change, role change, or active-status change. Deleted or inactive accounts are rejected on every protected request. Do not roll back to a backend version that does not verify session versions.

### Supabase credential and RLS checks

The backend requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; it does not accept anon keys or legacy generic key variables. Startup verifies the credentials can query the `users` table. Apply the database migrations before deploying the backend. Keep the service-role key only in the backend's secret environment, and never add it to frontend variables (including `VITE_*`) or logs.

After applying the RLS migration, verify that it left no policies on these tables:

```sql
SELECT schemaname, tablename, policyname, roles, cmd
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('first_timers', 'users', 'follow_up_notes');
```

The query should return no rows. Then use only the public anon key from a non-privileged client to attempt a direct read and insert against `first_timers`; both should be denied. Confirm public intake still succeeds through `POST /api/first-timers`.

### Dashboard metrics

`GET /api/metrics?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` returns aggregate-only analytics for the inclusive date range in `Africa/Lagos`. Date boundaries are local midnight through (but excluding) midnight after `endDate`. Both query parameters must be supplied together; if omitted, the endpoint defaults to the latest 30 calendar days. The response includes the immediately preceding period of equal length for comparison.

The analytics query runs in PostgreSQL and does not fetch paginated submission records. Its metric definitions are:

| Metric | Definition |
| --- | --- |
| New submissions | Submissions whose `created_at` falls in the selected local-date range. |
| Pending follow-ups | Selected-period submissions whose current follow-up status is `pending`. This is a period cohort, not the full current backlog. |
| Follow-up coverage | Selected-period submissions with a first logged contact attempt within 24 hours, divided by submissions whose 24-hour deadline has elapsed or that already have a first attempt. Submissions still inside the SLA window with no attempt are excluded and reported as not yet due. |
| Pending follow-up age | Currently pending submissions from the selected cohort, grouped by elapsed age at query time: under 1 day, 1–3 days, 4–7 days, and over 7 days. |
| Attempts and connected contacts | Distinct selected-period submissions with a logged interaction, and the subset with an outcome of `reached`, `callback_requested`, or `not_interested`. Follow-up status alone is not evidence of contact. |
| Median first-attempt response time | Median minutes from submission to its earliest associated follow-up note, among submissions with a note. |
| Discovery source | Selected-period submissions grouped by canonical categories. Known social-network, friend/referral, family, search-engine, and poster/billboard aliases are normalized; blank values are “Not specified” and unknown values are “Other / unrecognized” so arbitrary text is never echoed in analytics. All seven categories are returned, including zero-count categories. |
| Source-level performance | For each discovery source, reports submission counts, 24-hour coverage, and connected outcomes among submissions with a logged attempt. Coverage excludes submissions still inside the SLA window with no attempt; connected outcomes use the same definitions as the aggregate follow-up metrics. Each rate includes its numerator and denominator; denominators below 10 are flagged as small samples, and no rate is shown when its denominator is zero. |
| Membership interest | Selected-period responses grouped by `interested`, `more_info`, `not_now`, or `no_response`; legacy null/blank values are “No response.” Chart percentages use all selected-period submissions, including “No response,” as the denominator. Percentages are unavailable when the period has no submissions. These responses are not confirmed membership or proof of contact, visits, or integration. |
| Guest engagement journey | Selected-period submissions grouped into monthly Africa/Lagos cohorts. Stages are submission, first contact attempt, return visit, explicit connection with a follow-up team, and formal membership confirmed against the official member register. Each stage counts distinct guests observed within 90 days of submission; stages may be skipped. Percentages use all submissions in a fully mature selected-period cohort. Until every submission has a complete 90-day window, only observed counts are shown and rates are withheld. |

Source is self-reported attribution; source-level comparisons are descriptive and do not establish causation, attendance, or membership. The membership-interest response “Yes, please contact me” applies to the submitted request and is not consent to broader communications. Before enabling or deploying the membership-interest chart, verify that `20261128000000_add_membership_interest.sql` is applied in every environment; the analytics function depends on that column. The submission trend and follow-up analytics use `created_at` in the same timezone and selected range. The trend chooses daily buckets for ranges of up to 90 days, weekly buckets (Monday through Sunday) for 91–365 days, and monthly buckets for longer ranges. The first and last bucket ranges are clipped to the selected dates and marked partial when they do not represent a full calendar interval. Zero-count buckets are returned, and their counts sum to the selected-period submission total. The 24-hour follow-up target is measured from the submission timestamp; an attempt exactly at the deadline is on time. Pending age bands use elapsed time, with the 7-day boundary included in the 4–7 day band.

Journey events are append-only and timestamped. Assigned team members may record return visits and explicit team connections for guests they can access; pastors and administrators may record them for any guest. Only pastors and administrators may record formal membership, after checking the official member register. A contact outcome, assignment, or legacy `integrated` follow-up status is not evidence of a return visit, team connection, integration, or formal membership. Integration is intentionally not tracked as a journey stage. Event history remains available to authorized users even when an event is outside the 90-day analytics window; only events after submission and within that window count in a cohort. Analytics responses contain aggregate counts only, without guest or staff identifiers or free-text notes. Retention limits these metrics and event histories to records still within the 13-month period. Apply `../supabase/migrations/20261206180000_add_discovery_source_performance.sql`, `../supabase/migrations/20261206210000_add_guest_engagement_journey.sql`, and `../supabase/migrations/20261206220000_require_follow_up_interaction_for_team_status.sql` (after prior migrations) before deploying the updated backend. If the endpoint is unavailable, the dashboard displays an explicit error rather than presenting partial totals.

Team members can mark an assigned guest as followed only by submitting a non-empty interaction note, contact method, and outcome with the status change. The backend records the interaction and updates the status atomically; direct status-only requests are rejected. Pastors and administrators retain their existing status controls.

### Privacy, data use, and retention

The intake information is used for individual guest follow-up and analysis of outreach, church growth, and retention. Prayer requests are optional and used for pastoral care. Administrators and pastors can access all submissions; team members can access only submissions assigned to them. Data is not shared with other organizations; Supabase and Render process it to provide the hosted service.

| Data | Purpose | Retention |
| --- | --- | --- |
| Name, phone, email, residence, preferred contact method, and contact time | Guest follow-up | 13 months from submission |
| Gender, date of birth, current status, student/professional details, and other-status details | Outreach and church growth/retention analysis and follow-up context | 13 months from submission |
| Discovery source, membership interest, and experience feedback | Outreach, growth, and retention analysis | 13 months from submission |
| Optional prayer requests | Pastoral care | 13 months from submission |
| Follow-up status, assignment, and interaction notes | Staff follow-up workflow | 13 months from submission |
| Journey event type, occurrence/recording timestamps, and recording staff reference | Auditable guest journey tracking and aggregate funnel analytics | 13 months from submission |
| Submission identifiers and timestamps | Record management, follow-up, and enforcing the retention cutoff | 13 months from submission |

An hourly `pg_cron` job permanently deletes submissions once they are at least 13 months old. The database foreign key cascades deletion to associated follow-up notes. No backups or post-expiry statistics are retained, so dashboard totals and analysis cover only records still within the retention period. Correction or deletion requests can be sent to [contacthgbc@gmail.com](mailto:contacthgbc@gmail.com).

Verify the scheduled job and its recent status without querying guest records:

```sql
SELECT jobid, jobname, schedule, active
FROM cron.job
WHERE jobname = 'delete-expired-first-timer-data';

SELECT status, start_time, end_time, return_message
FROM cron.job_run_details
WHERE jobid = (
    SELECT jobid
    FROM cron.job
    WHERE jobname = 'delete-expired-first-timer-data'
)
ORDER BY start_time DESC
LIMIT 10;
```

Downloaded CSV exports must also be handled under the same 13-month limit and not kept as separate backups.

---

## 4. API Endpoints Reference

### Public Endpoints
- `POST /api/first-timers` — Submit First Timer guest intake form
- `POST /api/auth/signin` — Sign into staff/admin dashboard
- `GET /api/health` — Healthcheck endpoint

Public account signup is disabled. Administrators provision staff accounts through the protected user-management API.

### Protected Endpoints (Requires `Authorization: Bearer <token>`)
- `GET /api/first-timers` — Get paginated submissions (`?page=1&limit=10&search=john`)
- `GET /api/first-timers/:id` — Get single first-timer details with notes
- `GET /api/first-timers/:id/follow-up-notes` — Get chronological interaction history
- `POST /api/first-timers/:id/follow-up-notes` — Record a follow-up interaction
- `GET /api/first-timers/:id/engagement-events` — Get chronological journey event history for an accessible submission
- `POST /api/first-timers/:id/engagement-events` — Record an authorized return visit, team connection, or formal-membership event
- `PATCH /api/first-timers/:id` — Update status / assigned team member; team members must include interaction details when marking a guest as followed
- `DELETE /api/first-timers/:id` — Delete a first-timer submission (admin only)
- `GET /api/first-timers/export` — Download submissions as CSV
- `GET /api/metrics?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD` — Aggregate-only analytics for a shared reporting period
- `GET /api/auth/me` — Current logged-in user profile

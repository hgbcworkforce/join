# HGBC First-Timer Portal — Backend API

Production-ready Node.js (Express) & Supabase (PostgreSQL) backend API for the HGBC First-Timer and Guest Management Portal.

---

## 1. Supabase Database Setup

1. Log into your [Supabase Dashboard](https://supabase.com).
2. Create a new project (e.g. `hgbc-firsttimers`).
3. In the left navigation, go to the **SQL Editor**.
4. Open or copy the contents of `schema.sql` from this directory.
5. Click **Run** to execute the script.
6. For an existing database, run `migrations/20261128_add_membership_interest.sql` in the Supabase SQL Editor to add the optional membership-interest field without changing existing submissions.
7. Before deploying the session-revocation update, run `migrations/20261129_add_session_version.sql` in the Supabase SQL Editor.
8. Before deploying the database-access update, run `migrations/20261129_lock_down_supabase_rls.sql`.
9. Before deploying the dashboard-metrics update, run `migrations/20261130_add_dashboard_metrics.sql`.
10. Before deploying the privacy-retention update, run `migrations/20261130_add_first_timer_retention.sql`. This enables `pg_cron` and schedules an hourly deletion of submissions older than 13 months; related follow-up notes are deleted by the foreign-key cascade.
11. Before deploying follow-up interaction history, run `migrations/20261130_add_follow_up_note_outcomes.sql` to add the outcome field and chronological lookup index.
12. In **Project Settings** > **API**:
   - Copy your **Project URL** (`SUPABASE_URL`)
   - Copy your **service_role** secret (`SUPABASE_SERVICE_ROLE_KEY`)
   - Keep the service-role secret private; it bypasses database row-level security.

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
   CORS_ORIGIN=http://localhost:5173,https://join.hgbcinfluencers.org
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
   - `CORS_ORIGIN`: `https://join.hgbcinfluencers.org,http://localhost:5173`
   - `NODE_ENV`: `production`
6. Click **Create Web Service**.
7. Once deployed, copy your Render URL (e.g., `https://hgbc-firsttimer-api.onrender.com/api`) and set it as `VITE_API_BASE_URL` in your frontend!

### JWT secret rotation and sessions

The backend refuses to start if `JWT_SECRET` is missing or shorter than 32 bytes. Generate a different secret for each environment and store it only in that environment's secret configuration; never commit it.

For the T2 deployment:
1. Apply `migrations/20261129_add_session_version.sql`.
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

The dashboard metrics endpoint aggregates totals, follow-up counts, and discovery sources in PostgreSQL, avoiding the submissions endpoint's page size and REST row limit. The daily count uses the `Africa/Lagos` calendar day, from local midnight up to (but excluding) the following local midnight. Because the retention job deletes records after 13 months, these metrics only reflect records still within that retention period. Apply `migrations/20261130_add_dashboard_metrics.sql` to existing databases before deploying the backend. If the endpoint is unavailable, the dashboard displays an explicit unavailable state instead of presenting partial totals.

### Privacy, data use, and retention

The intake information is used for individual guest follow-up and analysis of outreach, church growth, and retention. Prayer requests are optional and used for pastoral care. Administrators and pastors can access all submissions; team members can access only submissions assigned to them. Data is not shared with other organizations; Supabase and Render process it to provide the hosted service.

| Data | Purpose | Retention |
| --- | --- | --- |
| Name, phone, email, residence, preferred contact method, and contact time | Guest follow-up | 13 months from submission |
| Gender, date of birth, current status, student/professional details, and other-status details | Outreach and church growth/retention analysis and follow-up context | 13 months from submission |
| Discovery source, membership interest, and experience feedback | Outreach, growth, and retention analysis | 13 months from submission |
| Optional prayer requests | Pastoral care | 13 months from submission |
| Follow-up status, assignment, and interaction notes | Staff follow-up workflow | 13 months from submission |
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
- `PATCH /api/first-timers/:id` — Update status / assigned team member
- `DELETE /api/first-timers/:id` — Delete a first-timer submission (admin only)
- `GET /api/first-timers/export` — Download submissions as CSV
- `GET /api/metrics` — Aggregated metrics for dashboard cards
- `GET /api/auth/me` — Current logged-in user profile

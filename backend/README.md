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
7. In **Project Settings** > **API**:
   - Copy your **Project URL** (`SUPABASE_URL`)
   - Copy your **service_role** secret or **anon** public key (`SUPABASE_SERVICE_ROLE_KEY`)

---

## 2. Local Development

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
   JWT_SECRET=your-secret-key-32chars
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
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
5. Under **Environment Variables**, add:
   - `SUPABASE_URL`: (Your Supabase Project URL)
   - `SUPABASE_SERVICE_ROLE_KEY`: (Your Supabase Service Role Key)
   - `JWT_SECRET`: (A strong random string)
   - `CORS_ORIGIN`: `https://join.hgbcinfluencers.org,http://localhost:5173`
   - `NODE_ENV`: `production`
6. Click **Create Web Service**.
7. Once deployed, copy your Render URL (e.g., `https://hgbc-firsttimer-api.onrender.com/api`) and set it as `VITE_API_BASE_URL` in your frontend!

---

## 4. API Endpoints Reference

### Public Endpoints
- `POST /api/first-timers` — Submit First Timer guest intake form
- `POST /api/auth/signin` — Sign into staff/admin dashboard
- `GET /api/health` — Healthcheck endpoint

### Account and role policy
- Public account signup is disabled. An administrator provisions team accounts through `POST /api/users`.
- Before deploying this policy, confirm at least one trusted administrator account is active and review existing team-member accounts; deactivate any accounts that have not been approved.
- Inactive accounts cannot sign in or use existing tokens. An administrator can activate or deactivate accounts through `PATCH /api/users/:id/status` with `{ "isActive": true|false }`.
- Team members can list, search, view, and update follow-up status only for submissions assigned to their account.
- Pastors can list, search, view, and update all submissions, view metrics, and read the team directory.
- Administrators can manage all submissions, export CSV, and provision, update, deactivate, or delete accounts.
- Public first-timer intake remains available through `POST /api/first-timers`; new submissions are always unassigned and pending follow-up.

All protected endpoints require `Authorization: Bearer <token>`:
- `GET /api/first-timers` — List/search submissions (`?page=1&limit=10&search=john`); team members see assigned records only
- `GET /api/first-timers/:id` — View a submission; team members must be assigned to it
- `PATCH /api/first-timers/:id` — Update follow-up status; pastors/admins can also assign it to an active team member
- `DELETE /api/first-timers/:id` — Delete a submission (administrator only)
- `GET /api/first-timers/export` — Download CSV (administrator only)
- `GET /api/metrics` — Dashboard metrics (pastor or administrator)
- `GET /api/users` — Team directory (pastor or administrator)
- `POST /api/users`, `PATCH /api/users/:id/role`, `PATCH /api/users/:id/status`, `DELETE /api/users/:id` — Account management (administrator only)
- `GET /api/auth/me` — Current logged-in user profile

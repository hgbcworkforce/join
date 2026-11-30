# Improvement Backlog

This backlog captures the engineering improvements identified in the project review. Tasks are ordered by risk and recommended execution sequence. It is a planning document; no implementation is implied by listing a task here.

## Summary

| ID | Priority | Task | Depends on |
|---|---|---|---|
| T1 | P1 — Critical | Restrict account creation and enforce an access policy | — |
| T2 | P1 — Critical | Remove the JWT fallback and make session revocation effective | — |
| T3 | P1 — Critical | Lock down Supabase credentials and row-level security | — |
| T4 | P2 — High | Establish automated tests and CI quality gates | — |
| T5 | P2 — High | Make dashboard metrics accurate and failure-transparent | T4 |
| T6 | P2 — High | Reconcile supported user roles with the database schema | T9 |
| T7 | P2 — High | Define privacy, data minimization, and retention controls | — |
| T8 | P2 — High | Implement follow-up interaction history | T1, T4 |
| T9 | P2 — High | Establish a database migration and documentation process | — |

## T1 — Restrict account creation and enforce an access policy

**Priority:** P1 — Critical  
**Problem:** Public signup creates a `team_member` account and returns a usable token. Authenticated team members can read submissions, export them, and view metrics. This permits unapproved accounts to access guest information.

**Work:**
- Replace open signup with admin-provisioned accounts, or a verified invitation/approval flow.
- Define which roles may list, search, view, export, update, and delete submissions.
- Enforce that access policy in backend routes; frontend-only route hiding is not authorization.
- Ensure pending or disabled accounts cannot authenticate or access protected data.

**Acceptance criteria:**
- Uninvited users cannot create an account that accesses dashboard data.
- Every protected endpoint has an explicit, tested role policy.
- Team-member access is limited to the intended workflow; administrative actions remain admin-only.
- Tests cover anonymous, pending/disabled, team-member, pastor, and admin access as applicable.

## T2 — Remove the JWT fallback and make session revocation effective

**Priority:** P1 — Critical  
**Problem:** The API uses a hard-coded JWT secret when `JWT_SECRET` is absent. Authorization trusts the role embedded in a token for up to seven days, so role changes or account removal may not take effect immediately.

**Work:**
- Remove the hard-coded fallback and fail startup when a strong `JWT_SECRET` is missing.
- Centralize JWT configuration so token issuance and verification cannot drift.
- Define how sessions are revoked after role changes, account deactivation, password changes, or account deletion. Options include checking current account state on protected requests or maintaining revocable sessions/token versions.
- Rotate the production signing secret when this change is deployed and document the expected session invalidation.

**Acceptance criteria:**
- Production cannot start without an explicitly configured secret.
- No shared default signing secret exists in the source.
- Revoked, deleted, disabled, or downgraded accounts lose protected access immediately or within a documented, short bound.
- Tests cover missing configuration, expiry, invalid tokens, and revoked/downgraded accounts.

## T3 — Lock down Supabase credentials and row-level security

**Priority:** P1 — Critical  
**Problem:** The backend can fall back to an anon key, while the schema includes broad `FOR ALL USING (true)` policies that do not restrict access to the service role. If the anon key is used, database access may be much broader than intended.

**Work:**
- Require the server-only Supabase service-role key for backend operation; remove anon-key fallbacks for server access.
- Fail startup when the required key is absent or invalid, without logging secret values.
- Review every RLS policy. Restrict policies to intended roles and operations; remove unnecessary direct anonymous access, especially to users and submissions.
- Confirm the service-role key is never included in the frontend bundle or exposed in public logs.
- Test direct anon/authenticated database access as well as API-mediated access.

**Acceptance criteria:**
- Backend refuses to start without its required server credential.
- Anonymous database clients cannot read, update, or delete submissions, users, or follow-up notes.
- Public intake works only through the intended API path, unless a separately reviewed database policy is explicitly required.
- A documented check confirms the production environment uses the service-role key only on the backend.

## T4 — Establish automated tests and CI quality gates

**Priority:** P2 — High  
**Problem:** No automated test files were found. The current repository-wide lint command fails, in part because the ESLint configuration applies browser globals to Node backend files. The deployment workflow builds the frontend but does not gate deployment on tests or lint.

**Work:**
- Split or scope ESLint configuration for browser/frontend and Node/backend code, then resolve the existing lint errors.
- Add focused backend tests for authentication/authorization, submission validation, deletion, metrics, and CSV export.
- Add focused frontend tests for submission behavior and critical dashboard states.
- Update CI to run lint, tests, and the production build before deployment. Include backend checks as well as frontend checks.

**Acceptance criteria:**
- The standard lint command exits successfully across the whole repository.
- Tests run reliably from a clean install and cover the highest-risk API behaviors.
- CI blocks deployment when lint, tests, or build fail.
- A documented local command exists for running each check.

## T5 — Make dashboard metrics accurate and failure-transparent

**Priority:** P2 — High  
**Depends on:** T4  
**Problem:** If the metrics endpoint fails, the frontend falls back to the submissions endpoint, which returns only one page (10 records by default). The fallback then presents that page as overall totals, producing plausible but incorrect figures.

**Work:**
- Remove the partial-page fallback or replace it with a genuinely aggregated endpoint/query.
- Display an explicit unavailable/error state if metrics cannot be loaded; do not show page-level counts as organization-wide totals.
- Define the timezone used for “today” and apply it consistently in the API and UI.
- Keep aggregation server-side or in the database as record counts grow.

**Acceptance criteria:**
- Metrics remain correct with more than 10 submissions.
- A metrics failure is visibly distinct from a valid zero.
- Daily totals use the agreed timezone and have tests around date boundaries.
- Tests verify totals against a dataset larger than one page.

## T6 — Reconcile supported user roles with the database schema

**Priority:** P2 — High  
**Depends on:** T9  
**Problem:** The API accepts `super_admin`, but the database `user_role_type` enum does not include that value. Creating or promoting a user to that role can fail at the database layer.

**Work:**
- Decide whether `super_admin` is a real supported role.
- If supported, add it using a database migration; if not, remove it from API validation, UI, and authorization checks.
- Maintain one canonical role definition across database, backend, and frontend.

**Acceptance criteria:**
- Every role accepted by the API can be stored in the database.
- Unsupported roles are rejected consistently before persistence.
- Role creation, promotion, authorization, and display behavior have tests.

## T7 — Define privacy, data minimization, and retention controls

**Priority:** P2 — High  
**Problem:** The form collects contact details, date of birth, residence, and prayer requests. The reviewed app and documentation do not provide a visible privacy/retention explanation.

**Work:**
- Agree with the church on the purpose and retention period for each collected field.
- Remove fields that are not needed for first-time guest follow-up; clearly mark optional questions.
- Add a concise, owner-approved privacy notice explaining use, access, retention, and how a person can request correction or deletion.
- Define and document how expired or deletion-requested records are handled, including backups where applicable.

**Acceptance criteria:**
- Each collected field has a documented purpose and retention rule.
- The form displays the approved notice before submission.
- Optional fields remain optional in both frontend and backend validation.
- The retention/deletion process is documented and can be verified without exposing unrelated records.

## T8 — Implement follow-up interaction history

**Priority:** P2 — High  
**Depends on:** T1, T4  
**Problem:** The schema has a `follow_up_notes` table, but the reviewed application does not provide a complete workflow for staff to record and review contact history. A single status toggle does not show what was done or by whom.

**Work:**
- Add authorized API operations to create and retrieve follow-up notes.
- Add a dashboard workflow for recording a note, contact method, and outcome, and display the history chronologically with staff attribution and timestamps.
- Define role permissions for creating and reading notes.
- Keep follow-up status separate from the interaction log so status changes do not erase history.

**Acceptance criteria:**
- Authorized staff can record a follow-up interaction against a submission.
- The detail view shows saved interactions in a clear chronological order.
- Every interaction records its author and timestamp.
- Unauthorized requests are rejected and tests cover permissions and persistence.

## T9 — Establish a database migration and documentation process

**Priority:** P2 — High  
**Problem:** `schema.sql` is used as a setup script, while live schema changes are applied manually. This makes schema drift and inconsistent deployments more likely. The root README remains the default Vite template.

**Work:**
- Adopt ordered, versioned database migrations with a clear development and production application process.
- Make fresh-database setup and existing-database upgrades reproducible; document rollback or recovery expectations.
- Keep the base schema and migrations consistent, including constraints, indexes, policies, and role definitions.
- Replace the root template README with project documentation covering architecture, local setup, environment variables, deployment, tests, and database operations.
- Align backend documentation with the actual required service-role key and supported deployment flow.

**Acceptance criteria:**
- A new database can be initialized from documented steps.
- An existing database can be upgraded from its current schema using ordered migrations.
- Migration status and required deployment steps are documented.
- Project documentation no longer describes the repository as an untouched Vite template.

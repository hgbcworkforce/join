BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(19);

SELECT ok(to_regclass('public.users') IS NOT NULL, 'users table exists');
SELECT ok(to_regclass('public.first_timers') IS NOT NULL, 'first_timers table exists');
SELECT ok(to_regclass('public.follow_up_notes') IS NOT NULL, 'follow_up_notes table exists');
SELECT ok(
    EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'first_timers' AND column_name = 'membership_interest'
    ),
    'membership interest column exists'
);
SELECT ok(
    EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'session_version'
    ),
    'session version column exists'
);
SELECT ok(
    EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'follow_up_notes' AND column_name = 'outcome'
    ),
    'follow-up outcome column exists'
);
SELECT ok(
    (
        SELECT array_agg(enumlabel::TEXT ORDER BY enumsortorder)
        FROM pg_enum
        WHERE enumtypid = 'public.user_role_type'::regtype
    ) = ARRAY['admin', 'team_member', 'pastor']::TEXT[],
    'database role enum matches supported application roles'
);
SELECT ok(
    EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.first_timers'::regclass
          AND conname = 'first_timers_membership_interest_check'
    ),
    'membership interest constraint exists'
);
SELECT ok(
    EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.follow_up_notes'::regclass
          AND conname = 'follow_up_notes_outcome_check'
    ),
    'follow-up outcome constraint exists'
);
SELECT ok(
    to_regclass('public.idx_follow_up_notes_first_timer_created_at') IS NOT NULL,
    'follow-up history index exists'
);
SELECT ok(
    (
        SELECT count(*) = 3
        FROM pg_class
        WHERE oid = ANY(ARRAY[
            'public.users'::regclass,
            'public.first_timers'::regclass,
            'public.follow_up_notes'::regclass
        ])
          AND relrowsecurity
    ),
    'row-level security is enabled on protected tables'
);
SELECT ok(
    NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('first_timers', 'users', 'follow_up_notes')
    ),
    'protected tables have no direct API policies'
);
SELECT ok(
    has_table_privilege('service_role', 'public.first_timers', 'SELECT')
      AND has_table_privilege('service_role', 'public.users', 'SELECT')
      AND has_table_privilege('service_role', 'public.follow_up_notes', 'SELECT'),
    'service_role retains database access'
);
SELECT ok(
    EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgrelid = 'public.users'::regclass
          AND tgname = 'users_bump_session_version'
          AND NOT tgisinternal
    ),
    'user session version trigger exists'
);
SELECT ok(
    to_regprocedure('public.get_dashboard_metrics(timestamp with time zone)') IS NOT NULL,
    'dashboard metrics function exists'
);
SELECT ok(
    to_regprocedure('public.delete_expired_first_timers()') IS NOT NULL,
    'retention function exists'
);
SELECT ok(
    EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron'),
    'pg_cron extension is installed'
);
SELECT ok(
    EXISTS (
        SELECT 1 FROM cron.job
        WHERE jobname = 'delete-expired-first-timer-data'
          AND schedule = '0 * * * *'
    ),
    'retention job is scheduled hourly'
);
SELECT ok(
    EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.follow_up_notes'::regclass
          AND contype = 'f'
          AND confrelid = 'public.first_timers'::regclass
          AND confdeltype = 'c'
    ),
    'follow-up notes are deleted with expired submissions'
);

SELECT * FROM finish();

ROLLBACK;

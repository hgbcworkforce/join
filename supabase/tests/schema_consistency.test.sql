BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(51);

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
    to_regprocedure('public.get_dashboard_analytics(date, date)') IS NOT NULL,
    'period-based dashboard analytics function exists'
);
SELECT ok(
    to_regprocedure('public.get_dashboard_submission_trend(date, date)') IS NOT NULL,
    'submission trend aggregation function exists'
);
SELECT ok(
    to_regprocedure('public.get_dashboard_analytics_with_trend(date, date)') IS NOT NULL,
    'combined dashboard analytics function exists'
);
SELECT ok(
    has_function_privilege('service_role', 'public.get_dashboard_analytics(date, date)', 'EXECUTE'),
    'service_role can execute dashboard analytics'
);
SELECT ok(
    has_function_privilege('service_role', 'public.get_dashboard_submission_trend(date, date)', 'EXECUTE')
      AND has_function_privilege('service_role', 'public.get_dashboard_analytics_with_trend(date, date)', 'EXECUTE'),
    'service_role can execute trend and combined analytics functions'
);
SELECT ok(
    NOT has_function_privilege('anon', 'public.get_dashboard_analytics(date, date)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.get_dashboard_analytics(date, date)', 'EXECUTE'),
    'client roles cannot execute dashboard analytics directly'
);
SELECT ok(
    NOT has_function_privilege('anon', 'public.get_dashboard_submission_trend(date, date)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.get_dashboard_submission_trend(date, date)', 'EXECUTE')
      AND NOT has_function_privilege('anon', 'public.get_dashboard_analytics_with_trend(date, date)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.get_dashboard_analytics_with_trend(date, date)', 'EXECUTE'),
    'client roles cannot execute trend aggregation functions directly'
);

INSERT INTO public.users (id, full_name, email, password_hash, role)
VALUES (
    '00000000-0000-4000-8000-000000000001',
    'Analytics Test User',
    'analytics-test@example.org',
    'test-hash',
    'pastor'
);

INSERT INTO public.first_timers (
    id, full_name, gender, phone_number, email, residence_address, status,
    follow_up_status, created_at, how_did_you_hear, membership_interest
)
VALUES
    (
        '00000000-0000-4000-8000-000000000011',
        'Boundary Start',
        'female',
        '0000000001',
        'boundary-start@example.org',
        'Private residence',
        'student',
        'pending',
        '2026-03-01 00:00:00+01',
        ' Friend ',
        'interested'
    ),
    (
        '00000000-0000-4000-8000-000000000012',
        'Before Boundary End',
        'male',
        '0000000002',
        'before-end@example.org',
        'Private residence',
        'professional',
        'contacted',
        '2026-03-03 23:59:59+01',
        NULL,
        NULL
    ),
    (
        '00000000-0000-4000-8000-000000000015',
        'Unknown Discovery Value',
        'female',
        '0000000005',
        'unknown-source@example.org',
        'Private residence',
        'other',
        'contacted',
        '2026-03-02 12:00:00+01',
        'guest@example.org',
        'not_now'
    ),
    (
        '00000000-0000-4000-8000-000000000013',
        'At Boundary End',
        'female',
        '0000000003',
        'at-end@example.org',
        'Private residence',
        'other',
        'pending',
        '2026-03-04 00:00:00+01',
        'Poster',
        'not_now'
    ),
    (
        '00000000-0000-4000-8000-000000000014',
        'Previous Period',
        'male',
        '0000000004',
        'previous-period@example.org',
        'Private residence',
        'student',
        'pending',
        '2026-02-28 12:00:00+01',
        'Friend',
        'more_info'
    );

INSERT INTO public.follow_up_notes (
    id, first_timer_id, user_id, note, contact_method, outcome, created_at
)
VALUES (
    '00000000-0000-4000-8000-000000000021',
    '00000000-0000-4000-8000-000000000011',
    '00000000-0000-4000-8000-000000000001',
    'Test interaction',
    'phone',
    'no_answer',
    '2026-03-01 01:00:00+01'
);

CREATE TEMP TABLE dashboard_analytics_test_result AS
SELECT public.get_dashboard_analytics_with_trend('2026-03-01', '2026-03-03') AS result;
CREATE TEMP TABLE dashboard_analytics_empty_test_result AS
SELECT public.get_dashboard_analytics('2040-01-01', '2040-01-02') AS result;
CREATE TEMP TABLE dashboard_trend_week_test_result AS
SELECT public.get_dashboard_submission_trend('2026-03-01', '2026-05-31') AS result;
CREATE TEMP TABLE dashboard_trend_month_test_result AS
SELECT public.get_dashboard_submission_trend('2025-01-01', '2026-01-01') AS result;
CREATE TEMP TABLE dashboard_trend_empty_test_result AS
SELECT public.get_dashboard_submission_trend('2040-01-01', '2040-01-02') AS result;

SELECT is(
    (SELECT result #>> '{period,timezone}' FROM dashboard_analytics_test_result),
    'Africa/Lagos',
    'analytics response identifies its reporting timezone'
);
SELECT is(
    (SELECT result #>> '{period,previousStartDate}' FROM dashboard_analytics_test_result),
    '2026-02-26',
    'previous period starts immediately before the selected period'
);
SELECT is(
    (SELECT result #>> '{current,submissions}' FROM dashboard_analytics_test_result),
    '3',
    'analytics includes the selected start and excludes the next local midnight'
);
SELECT is(
    (SELECT result #>> '{submissionTrend,interval}' FROM dashboard_analytics_test_result),
    'day',
    'short reporting periods use daily trend buckets'
);
SELECT is(
    (SELECT jsonb_array_length(result #> '{submissionTrend,buckets}') FROM dashboard_analytics_test_result),
    3,
    'daily trend includes one bucket for every selected day'
);
SELECT ok(
    (
        SELECT result #> '{submissionTrend,buckets}' @>
            '[{"startDate":"2026-03-01","endDate":"2026-03-01","count":1,"partial":false},{"startDate":"2026-03-02","endDate":"2026-03-02","count":1,"partial":false},{"startDate":"2026-03-03","endDate":"2026-03-03","count":1,"partial":false}]'::JSONB
        FROM dashboard_analytics_test_result
    ),
    'daily trend buckets follow the reporting timezone and range boundaries'
);
SELECT ok(
    (
        SELECT (result #>> '{submissionTrend,total}')::BIGINT
            = (result #>> '{current,submissions}')::BIGINT
        FROM dashboard_analytics_test_result
    ),
    'daily trend totals reconcile with the selected-period KPI'
);
SELECT ok(
    (
        SELECT result #>> '{interval}' = 'week'
            AND jsonb_array_length(result -> 'buckets') = 14
        FROM dashboard_trend_week_test_result
    ),
    'periods from 91 to 365 days use zero-filled weekly buckets'
);
SELECT ok(
    (
        SELECT result -> 'buckets' @>
            '[{"startDate":"2026-03-01","endDate":"2026-03-01","count":1,"partial":true},{"startDate":"2026-03-02","endDate":"2026-03-08","count":3,"partial":false}]'::JSONB
        FROM dashboard_trend_week_test_result
    ),
    'weekly buckets start Monday and mark a clipped first week partial'
);
SELECT is(
    (SELECT (result ->> 'total')::BIGINT FROM dashboard_trend_week_test_result),
    4::BIGINT,
    'weekly trend counts reconcile across multiple calendar weeks'
);
SELECT ok(
    (
        SELECT result ->> 'interval' = 'month'
            AND jsonb_array_length(result -> 'buckets') = 13
        FROM dashboard_trend_month_test_result
    ),
    'periods longer than 365 days use monthly buckets'
);
SELECT ok(
    (
        SELECT jsonb_array_length(result -> 'buckets') = 2
            AND COALESCE(
                (
                    SELECT BOOL_AND((bucket ->> 'count')::BIGINT = 0)
                    FROM jsonb_array_elements(result -> 'buckets') AS buckets(bucket)
                ),
                FALSE
            )
        FROM dashboard_trend_empty_test_result
    ),
    'empty daily periods retain every selected date as a zero-count bucket'
);
SELECT is(
    (SELECT result #>> '{current,pendingFollowUps}' FROM dashboard_analytics_test_result),
    '1',
    'pending follow-ups count only currently pending submissions in the selected cohort'
);
SELECT is(
    (SELECT result #>> '{current,followUpCoverage,covered}' FROM dashboard_analytics_test_result),
    '1',
    'follow-up coverage counts submissions with a recorded interaction'
);
SELECT is(
    (SELECT result #>> '{current,followUpCoverage,eligible}' FROM dashboard_analytics_test_result),
    '3',
    'follow-up coverage denominator is selected-period submissions'
);
SELECT is(
    (SELECT (result #>> '{current,followUpCoverage,percent}')::NUMERIC FROM dashboard_analytics_test_result),
    33.3::NUMERIC,
    'follow-up coverage uses the documented numerator and denominator'
);
SELECT is(
    (SELECT (result #>> '{current,medianResponseMinutes}')::NUMERIC FROM dashboard_analytics_test_result),
    60::NUMERIC,
    'median response time uses the first interaction timestamp'
);
SELECT ok(
    (
        SELECT result #> '{current,discoverySources}' @>
            '[{"source":"Friend","count":1},{"source":"Not specified","count":1},{"source":"Other / unrecognized","count":1}]'::JSONB
        FROM dashboard_analytics_test_result
    ),
    'discovery sources are canonicalized and unknown values do not expose free text'
);
SELECT ok(
    (
        SELECT result #> '{current,membershipInterest}' @>
            '[{"response":"interested","count":1},{"response":"no_response","count":1}]'::JSONB
        FROM dashboard_analytics_test_result
    ),
    'membership interest preserves no-response as a distinct aggregate'
);
SELECT is(
    (SELECT result #>> '{previous,submissions}' FROM dashboard_analytics_test_result),
    '1',
    'previous-period submissions use an equal-length preceding period'
);
SELECT ok(
    (
        SELECT result::TEXT !~* '(full_name|phone_number|email|residence_address|prayer_requests|note|guest@example.org)'
        FROM dashboard_analytics_test_result
    ),
    'analytics response contains no guest identifiers or free-text notes'
);
SELECT is(
    (SELECT result #>> '{current,submissions}' FROM dashboard_analytics_empty_test_result),
    '0',
    'empty date ranges return a legitimate zero submission count'
);
SELECT is(
    (SELECT (result #>> '{current,followUpCoverage,percent}')::NUMERIC FROM dashboard_analytics_empty_test_result),
    0::NUMERIC,
    'empty date ranges return zero coverage without division errors'
);
SELECT ok(
    (
        SELECT result #> '{current,medianResponseMinutes}' = 'null'::JSONB
        FROM dashboard_analytics_empty_test_result
    ),
    'empty date ranges distinguish unavailable response time from zero minutes'
);
SELECT ok(
    (
        SELECT result #> '{current,discoverySources}' = '[]'::JSONB
        FROM dashboard_analytics_empty_test_result
    ),
    'empty date ranges return an empty discovery-source aggregate'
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

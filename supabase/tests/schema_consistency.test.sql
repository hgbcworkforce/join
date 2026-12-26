BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(104);

SELECT ok(to_regclass('public.users') IS NOT NULL, 'users table exists');
SELECT ok(to_regclass('public.first_timers') IS NOT NULL, 'first_timers table exists');
SELECT ok(to_regclass('public.follow_up_notes') IS NOT NULL, 'follow_up_notes table exists');
SELECT ok(to_regclass('public.guest_engagement_events') IS NOT NULL, 'guest engagement events table exists');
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
        SELECT count(*) = 4
        FROM pg_class
        WHERE oid = ANY(ARRAY[
            'public.users'::regclass,
            'public.first_timers'::regclass,
            'public.follow_up_notes'::regclass,
            'public.guest_engagement_events'::regclass
        ])
          AND relrowsecurity
    ),
    'row-level security is enabled on protected tables'
);
SELECT ok(
    NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('first_timers', 'users', 'follow_up_notes', 'guest_engagement_events')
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
    has_table_privilege('service_role', 'public.guest_engagement_events', 'SELECT')
      AND has_table_privilege('service_role', 'public.guest_engagement_events', 'INSERT')
      AND NOT has_table_privilege('service_role', 'public.guest_engagement_events', 'UPDATE')
      AND NOT has_table_privilege('service_role', 'public.guest_engagement_events', 'DELETE')
      AND NOT has_table_privilege('anon', 'public.guest_engagement_events', 'SELECT')
      AND NOT has_table_privilege('authenticated', 'public.guest_engagement_events', 'INSERT'),
    'engagement events are service-role readable and append-only'
);
SELECT ok(
    EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.guest_engagement_events'::regclass
          AND conname = 'guest_engagement_events_event_type_check'
    ),
    'engagement event types are constrained'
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
    to_regprocedure('public.get_dashboard_follow_up_analytics(date, date)') IS NOT NULL,
    'aggregate follow-up analytics function exists'
);
SELECT ok(
    to_regprocedure('public.normalize_discovery_source(text)') IS NOT NULL,
    'discovery source normalization function exists'
);
SELECT ok(
    to_regprocedure('public.get_dashboard_discovery_source_performance(date, date)') IS NOT NULL,
    'source-level performance aggregation function exists'
);
SELECT ok(
    to_regprocedure('public.get_dashboard_engagement_journey(date, date)') IS NOT NULL,
    'engagement journey aggregation function exists'
);
SELECT ok(
    to_regprocedure('public.mark_first_timer_followed_with_interaction(uuid, uuid, text, text, text, text)') IS NOT NULL,
    'atomic followed-status and interaction function exists'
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
    has_function_privilege('service_role', 'public.get_dashboard_follow_up_analytics(date, date)', 'EXECUTE'),
    'service_role can execute follow-up analytics'
);
SELECT ok(
    has_function_privilege('service_role', 'public.normalize_discovery_source(text)', 'EXECUTE')
      AND has_function_privilege('service_role', 'public.get_dashboard_discovery_source_performance(date, date)', 'EXECUTE'),
    'service_role can execute source analytics functions'
);
SELECT ok(
    has_function_privilege('service_role', 'public.get_dashboard_engagement_journey(date, date)', 'EXECUTE'),
    'service_role can execute engagement journey analytics'
);
SELECT ok(
    has_function_privilege(
        'service_role',
        'public.mark_first_timer_followed_with_interaction(uuid, uuid, text, text, text, text)',
        'EXECUTE'
    ),
    'service_role can execute the followed-status and interaction function'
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
SELECT ok(
    NOT has_function_privilege('anon', 'public.get_dashboard_follow_up_analytics(date, date)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.get_dashboard_follow_up_analytics(date, date)', 'EXECUTE'),
    'client roles cannot execute follow-up analytics directly'
);
SELECT ok(
    NOT has_function_privilege('anon', 'public.normalize_discovery_source(text)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.normalize_discovery_source(text)', 'EXECUTE')
      AND NOT has_function_privilege('anon', 'public.get_dashboard_discovery_source_performance(date, date)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.get_dashboard_discovery_source_performance(date, date)', 'EXECUTE'),
    'client roles cannot execute source analytics functions directly'
);
SELECT ok(
    NOT has_function_privilege('anon', 'public.get_dashboard_engagement_journey(date, date)', 'EXECUTE')
      AND NOT has_function_privilege('authenticated', 'public.get_dashboard_engagement_journey(date, date)', 'EXECUTE'),
    'client roles cannot execute engagement journey analytics directly'
);
SELECT ok(
    NOT has_function_privilege(
        'anon',
        'public.mark_first_timer_followed_with_interaction(uuid, uuid, text, text, text, text)',
        'EXECUTE'
    )
      AND NOT has_function_privilege(
          'authenticated',
          'public.mark_first_timer_followed_with_interaction(uuid, uuid, text, text, text, text)',
          'EXECUTE'
      ),
    'client roles cannot execute the followed-status and interaction function directly'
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

INSERT INTO public.first_timers (
    id, full_name, gender, phone_number, email, residence_address, status,
    follow_up_status, created_at, membership_interest
)
VALUES
    (
        '00000000-0000-4000-8000-000000000061',
        'Membership Interest Yes',
        'female',
        '0000000061',
        'membership-yes@example.org',
        'Private residence',
        'student',
        'pending',
        '2039-04-01 10:00:00+01',
        'interested'
    ),
    (
        '00000000-0000-4000-8000-000000000062',
        'Membership Interest More Info',
        'male',
        '0000000062',
        'membership-more-info@example.org',
        'Private residence',
        'student',
        'pending',
        '2039-04-02 10:00:00+01',
        'more_info'
    ),
    (
        '00000000-0000-4000-8000-000000000063',
        'Membership Interest Not Now',
        'female',
        '0000000063',
        'membership-not-now@example.org',
        'Private residence',
        'student',
        'pending',
        '2039-04-03 10:00:00+01',
        'not_now'
    ),
    (
        '00000000-0000-4000-8000-000000000064',
        'Membership Interest Legacy Null',
        'male',
        '0000000064',
        'membership-null@example.org',
        'Private residence',
        'student',
        'pending',
        '2039-04-04 10:00:00+01',
        NULL
    ),
    (
        '00000000-0000-4000-8000-000000000065',
        'Membership Interest Second Legacy Null',
        'female',
        '0000000065',
        'membership-null-second@example.org',
        'Private residence',
        'student',
        'pending',
        '2039-04-05 10:00:00+01',
        NULL
    ),
    (
        '00000000-0000-4000-8000-000000000066',
        'Membership Interest Outside Range',
        'male',
        '0000000066',
        'membership-outside@example.org',
        'Private residence',
        'student',
        'pending',
        '2039-04-06 10:00:00+01',
        'interested'
    );

INSERT INTO public.follow_up_notes (
    id, first_timer_id, user_id, note, contact_method, outcome, created_at
)
VALUES
    (
        '00000000-0000-4000-8000-000000000021',
        '00000000-0000-4000-8000-000000000011',
        '00000000-0000-4000-8000-000000000001',
        'First contact attempt',
        'phone',
        'no_answer',
        '2026-03-01 01:00:00+01'
    ),
    (
        '00000000-0000-4000-8000-000000000022',
        '00000000-0000-4000-8000-000000000011',
        '00000000-0000-4000-8000-000000000001',
        'Connected on repeat attempt',
        'phone',
        'reached',
        '2026-03-01 02:00:00+01'
    ),
    (
        '00000000-0000-4000-8000-000000000023',
        '00000000-0000-4000-8000-000000000015',
        '00000000-0000-4000-8000-000000000001',
        'Attempt without connection',
        'whatsapp',
        'no_answer',
        '2026-03-02 13:00:00+01'
    );

INSERT INTO public.first_timers (
    id, full_name, gender, phone_number, email, residence_address, status,
    follow_up_status, created_at
)
SELECT
    fixture.id::UUID,
    fixture.full_name,
    'female',
    fixture.phone_number,
    fixture.email,
    'Private residence',
    'student',
    fixture.follow_up_status::public.follow_up_status_type,
    CURRENT_TIMESTAMP - fixture.age
FROM (VALUES
    ('00000000-0000-4000-8000-000000000031', 'SLA Exact Deadline', 'sla-exact@example.org', '0000000031', 'pending', INTERVAL '48 hours'),
    ('00000000-0000-4000-8000-000000000032', 'SLA Late Attempt', 'sla-late@example.org', '0000000032', 'contacted', INTERVAL '72 hours'),
    ('00000000-0000-4000-8000-000000000033', 'SLA Not Yet Due', 'sla-not-due@example.org', '0000000033', 'pending', INTERVAL '12 hours'),
    ('00000000-0000-4000-8000-000000000034', 'SLA Early Attempt', 'sla-early@example.org', '0000000034', 'pending', INTERVAL '12 hours'),
    ('00000000-0000-4000-8000-000000000035', 'Pending Age 1-3', 'age-1-3@example.org', '0000000035', 'pending', INTERVAL '48 hours'),
    ('00000000-0000-4000-8000-000000000036', 'Pending Age 4-7', 'age-4-7@example.org', '0000000036', 'pending', INTERVAL '120 hours'),
    ('00000000-0000-4000-8000-000000000037', 'Pending Age Exactly 7', 'age-exactly-7@example.org', '0000000037', 'pending', INTERVAL '168 hours'),
    ('00000000-0000-4000-8000-000000000038', 'Pending Age Over 7', 'age-over-7@example.org', '0000000038', 'pending', INTERVAL '168 hours 1 second')
) AS fixture(id, full_name, email, phone_number, follow_up_status, age);

INSERT INTO public.follow_up_notes (
    id, first_timer_id, user_id, note, contact_method, outcome, created_at
)
VALUES
    (
        '00000000-0000-4000-8000-000000000041',
        '00000000-0000-4000-8000-000000000031',
        '00000000-0000-4000-8000-000000000001',
        'Attempt at the 24-hour boundary',
        'phone',
        'no_answer',
        (
            SELECT created_at + INTERVAL '24 hours'
            FROM public.first_timers
            WHERE id = '00000000-0000-4000-8000-000000000031'
        )
    ),
    (
        '00000000-0000-4000-8000-000000000042',
        '00000000-0000-4000-8000-000000000032',
        '00000000-0000-4000-8000-000000000001',
        'Attempt one second after the deadline',
        'phone',
        'no_answer',
        (
            SELECT created_at + INTERVAL '24 hours 1 second'
            FROM public.first_timers
            WHERE id = '00000000-0000-4000-8000-000000000032'
        )
    ),
    (
        '00000000-0000-4000-8000-000000000043',
        '00000000-0000-4000-8000-000000000034',
        '00000000-0000-4000-8000-000000000001',
        'Early connected attempt',
        'whatsapp',
        'callback_requested',
        (
            SELECT created_at + INTERVAL '1 hour'
            FROM public.first_timers
            WHERE id = '00000000-0000-4000-8000-000000000034'
        )
    ),
    (
        '00000000-0000-4000-8000-000000000044',
        '00000000-0000-4000-8000-000000000035',
        '00000000-0000-4000-8000-000000000001',
        'Connected but outside the SLA',
        'phone',
        'not_interested',
        (
            SELECT created_at + INTERVAL '48 hours'
            FROM public.first_timers
            WHERE id = '00000000-0000-4000-8000-000000000035'
        )
    );

CREATE TEMP TABLE dashboard_engagement_journey_dates AS
SELECT
    (
        SELECT candidate::DATE
        FROM generate_series(
            (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Lagos')::DATE - 300,
            (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Lagos')::DATE - 150,
            INTERVAL '1 day'
        ) AS candidates(candidate)
        WHERE NOT EXISTS (
            SELECT 1
            FROM public.first_timers AS first_timers
            WHERE (first_timers.created_at AT TIME ZONE 'Africa/Lagos')::DATE = candidate::DATE
        )
          AND candidate::DATE NOT BETWEEN DATE '2026-03-01' AND DATE '2026-05-31'
        ORDER BY candidate
        LIMIT 1
    ) AS mature_date,
    (
        SELECT candidate::DATE
        FROM generate_series(
            (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Lagos')::DATE - 60,
            (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Lagos')::DATE - 5,
            INTERVAL '1 day'
        ) AS candidates(candidate)
        WHERE NOT EXISTS (
            SELECT 1
            FROM public.first_timers AS first_timers
            WHERE (first_timers.created_at AT TIME ZONE 'Africa/Lagos')::DATE = candidate::DATE
        )
          AND candidate::DATE NOT BETWEEN DATE '2026-03-01' AND DATE '2026-05-31'
        ORDER BY candidate
        LIMIT 1
    ) AS incomplete_date;

INSERT INTO public.first_timers (
    id, full_name, gender, phone_number, email, residence_address, status,
    follow_up_status, created_at
)
SELECT
    fixture.id::UUID,
    fixture.full_name,
    'female',
    fixture.phone_number,
    fixture.email,
    'Private residence',
    'student',
    'pending',
    fixture.created_at
FROM dashboard_engagement_journey_dates AS dates
CROSS JOIN LATERAL (VALUES
    (
        '00000000-0000-4000-8000-000000000081',
        'Journey Mature First',
        'journey-first@example.org',
        '0000000081',
        (dates.mature_date + TIME '12:00') AT TIME ZONE 'Africa/Lagos'
    ),
    (
        '00000000-0000-4000-8000-000000000082',
        'Journey Mature Skipped',
        'journey-skipped@example.org',
        '0000000082',
        (dates.mature_date + TIME '13:00') AT TIME ZONE 'Africa/Lagos'
    ),
    (
        '00000000-0000-4000-8000-000000000083',
        'Journey Mature Team',
        'journey-team@example.org',
        '0000000083',
        (dates.mature_date + TIME '14:00') AT TIME ZONE 'Africa/Lagos'
    ),
    (
        '00000000-0000-4000-8000-000000000084',
        'Journey Incomplete',
        'journey-incomplete@example.org',
        '0000000084',
        (dates.incomplete_date + TIME '12:00') AT TIME ZONE 'Africa/Lagos'
    )
) AS fixture(id, full_name, email, phone_number, created_at);

INSERT INTO public.follow_up_notes (
    id, first_timer_id, user_id, note, contact_method, outcome, created_at
)
SELECT
    '00000000-0000-4000-8000-000000000085',
    '00000000-0000-4000-8000-000000000081',
    '00000000-0000-4000-8000-000000000001',
    'Journey first contact',
    'phone',
    'no_answer',
    first_timers.created_at + INTERVAL '1 hour'
FROM public.first_timers
WHERE id = '00000000-0000-4000-8000-000000000081';

INSERT INTO public.guest_engagement_events (
    id, first_timer_id, event_type, occurred_at, recorded_by
)
SELECT
    fixture.id::UUID,
    fixture.first_timer_id::UUID,
    fixture.event_type,
    first_timers.created_at + fixture.event_offset,
    '00000000-0000-4000-8000-000000000001'
FROM (VALUES
    ('00000000-0000-4000-8000-000000000091', '00000000-0000-4000-8000-000000000081', 'return_visit', INTERVAL '20 days'),
    ('00000000-0000-4000-8000-000000000092', '00000000-0000-4000-8000-000000000081', 'return_visit', INTERVAL '30 days'),
    ('00000000-0000-4000-8000-000000000093', '00000000-0000-4000-8000-000000000082', 'return_visit', INTERVAL '91 days'),
    ('00000000-0000-4000-8000-000000000094', '00000000-0000-4000-8000-000000000082', 'formal_member', INTERVAL '60 days'),
    ('00000000-0000-4000-8000-000000000095', '00000000-0000-4000-8000-000000000083', 'connected_with_team', INTERVAL '45 days'),
    ('00000000-0000-4000-8000-000000000096', '00000000-0000-4000-8000-000000000084', 'return_visit', INTERVAL '1 day'),
    ('00000000-0000-4000-8000-000000000097', '00000000-0000-4000-8000-000000000084', 'formal_member', INTERVAL '2 days')
) AS fixture(id, first_timer_id, event_type, event_offset)
JOIN public.first_timers AS first_timers
    ON first_timers.id = fixture.first_timer_id::UUID;

CREATE TEMP TABLE dashboard_analytics_test_result AS
SELECT public.get_dashboard_analytics_with_trend('2026-03-01', '2026-03-03') AS result;
CREATE TEMP TABLE dashboard_analytics_empty_test_result AS
SELECT public.get_dashboard_analytics_with_trend('2040-01-01', '2040-01-02') AS result;
CREATE TEMP TABLE dashboard_membership_interest_test_result AS
SELECT public.get_dashboard_analytics_with_trend('2039-04-01', '2039-04-05') AS result;
CREATE TEMP TABLE dashboard_follow_up_sla_test_result AS
SELECT public.get_dashboard_follow_up_analytics(
    (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Lagos')::DATE - 10,
    (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Lagos')::DATE
) AS result;
CREATE TEMP TABLE dashboard_trend_week_test_result AS
SELECT public.get_dashboard_submission_trend('2026-03-01', '2026-05-31') AS result;
CREATE TEMP TABLE dashboard_trend_month_test_result AS
SELECT public.get_dashboard_submission_trend('2025-01-01', '2026-01-01') AS result;
CREATE TEMP TABLE dashboard_trend_empty_test_result AS
SELECT public.get_dashboard_submission_trend('2040-01-01', '2040-01-02') AS result;
CREATE TEMP TABLE dashboard_engagement_journey_mature_test_result AS
SELECT public.get_dashboard_engagement_journey(mature_date, mature_date) AS result
FROM dashboard_engagement_journey_dates;
CREATE TEMP TABLE dashboard_engagement_journey_incomplete_test_result AS
SELECT public.get_dashboard_engagement_journey(incomplete_date, incomplete_date) AS result
FROM dashboard_engagement_journey_dates;
CREATE TEMP TABLE dashboard_engagement_journey_empty_test_result AS
SELECT public.get_dashboard_engagement_journey(
    ((CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Lagos')::DATE + INTERVAL '100 years')::DATE,
    ((CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Lagos')::DATE + INTERVAL '100 years')::DATE
) AS result;

SELECT ok(
    (SELECT result ? 'engagementJourney' FROM dashboard_analytics_test_result),
    'combined dashboard analytics includes engagement journey data'
);
SELECT is(
    (SELECT jsonb_array_length(result -> 'cohorts') FROM dashboard_engagement_journey_mature_test_result),
    1,
    'mature selected period is returned as one cohort'
);
SELECT is(
    (SELECT result #>> '{cohorts,0,submissions}' FROM dashboard_engagement_journey_mature_test_result),
    '3',
    'mature journey cohort includes each submission once'
);
SELECT is(
    (SELECT result #>> '{cohorts,0,complete}' FROM dashboard_engagement_journey_mature_test_result),
    'true',
    'cohort is complete after every selected submission passes 90 days'
);
SELECT is(
    (SELECT result #> '{cohorts,0,stages}' FROM dashboard_engagement_journey_mature_test_result),
    '[
      {"stage":"submitted","label":"Submitted","reached":3,"denominator":3,"percent":100.0},
      {"stage":"first_contact_attempted","label":"First contact attempted","reached":1,"denominator":3,"percent":33.3},
      {"stage":"return_visit","label":"Returned for another service","reached":1,"denominator":3,"percent":33.3},
      {"stage":"connected_with_team","label":"Connected with a follow-up team","reached":1,"denominator":3,"percent":33.3},
      {"stage":"formal_member","label":"Formal member","reached":1,"denominator":3,"percent":33.3}
    ]'::JSONB,
    'stage counts deduplicate repeats, include skipped stages, and exclude events outside 90 days'
);
SELECT is(
    (
        SELECT result - ARRAY['timezone', 'observationWindowDays', 'rateDenominator', 'cohorts']::TEXT[]
        FROM dashboard_engagement_journey_mature_test_result
    ),
    '{}'::JSONB,
    'journey analytics contains aggregate fields only'
);
SELECT is(
    (SELECT result #>> '{cohorts,0,complete}' FROM dashboard_engagement_journey_incomplete_test_result),
    'false',
    'recent cohort is marked incomplete'
);
SELECT is(
    (SELECT result #> '{cohorts,0,stages}' FROM dashboard_engagement_journey_incomplete_test_result),
    '[
      {"stage":"submitted","label":"Submitted","reached":1,"denominator":null,"percent":null},
      {"stage":"first_contact_attempted","label":"First contact attempted","reached":0,"denominator":null,"percent":null},
      {"stage":"return_visit","label":"Returned for another service","reached":1,"denominator":null,"percent":null},
      {"stage":"connected_with_team","label":"Connected with a follow-up team","reached":0,"denominator":null,"percent":null},
      {"stage":"formal_member","label":"Formal member","reached":1,"denominator":null,"percent":null}
    ]'::JSONB,
    'incomplete cohorts expose observed counts while withholding all rates'
);
SELECT is(
    (SELECT result -> 'cohorts' FROM dashboard_engagement_journey_empty_test_result),
    '[]'::JSONB,
    'empty reporting periods return an empty cohort array'
);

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
    (SELECT result #>> '{current,followUpCoverage,onTime}' FROM dashboard_analytics_test_result),
    '2',
    'follow-up coverage counts distinct submissions with a first attempt inside the SLA'
);
SELECT is(
    (SELECT result #>> '{current,followUpCoverage,eligible}' FROM dashboard_analytics_test_result),
    '3',
    'follow-up coverage denominator is selected-period submissions'
);
SELECT is(
    (SELECT (result #>> '{current,followUpCoverage,percent}')::NUMERIC FROM dashboard_analytics_test_result),
    66.7::NUMERIC,
    'follow-up coverage uses the SLA numerator and eligible denominator'
);
SELECT ok(
    (
        SELECT (result #>> '{current,followUpOutcomes,attemptedSubmissions}')::BIGINT = 2
            AND (result #>> '{current,followUpOutcomes,connectedSubmissions}')::BIGINT = 1
        FROM dashboard_analytics_test_result
    ),
    'repeat attempts count once per submission and connected outcomes remain distinct'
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
SELECT is(
    public.normalize_discovery_source('TikTok'),
    'Social Media',
    'social network aliases map to the canonical social media category'
);
SELECT is(
    public.normalize_discovery_source('word-of-mouth'),
    'Friend',
    'word-of-mouth aliases map to Friend'
);
SELECT is(
    public.normalize_discovery_source('Relative'),
    'Family member',
    'relative aliases map to Family member'
);
SELECT is(
    public.normalize_discovery_source('Google Search'),
    'Online Search',
    'search engine aliases map to Online Search'
);
SELECT is(
    public.normalize_discovery_source('Poster'),
    'Billboard/poster',
    'poster aliases map to Billboard/poster'
);
SELECT is(
    public.normalize_discovery_source('   '),
    'Not specified',
    'blank source values map to Not specified'
);
SELECT is(
    public.normalize_discovery_source('guest@example.org'),
    'Other / unrecognized',
    'unrecognized source values are grouped without echoing free text'
);
SELECT is(
    jsonb_array_length(
        (SELECT result #> '{current,discoverySourcePerformance}' FROM dashboard_analytics_test_result)
    ),
    7,
    'source performance includes all canonical categories, including empty ones'
);
SELECT ok(
    (
        SELECT
            SUM((source ->> 'submissions')::BIGINT)
                = (result #>> '{current,submissions}')::BIGINT
            AND BOOL_AND(
                source ->> 'submissions'
                = (
                    SELECT item ->> 'count'
                    FROM jsonb_array_elements(result #> '{current,discoverySources}') AS breakdown(item)
                    WHERE item ->> 'source' = source ->> 'source'
                )
            )
        FROM dashboard_analytics_test_result
        CROSS JOIN LATERAL jsonb_array_elements(
            result #> '{current,discoverySourcePerformance}'
        ) AS performance(source)
        GROUP BY result
    ),
    'source-level submission totals reconcile with the dashboard and source breakdown'
);
SELECT ok(
    (
        SELECT source ->> 'submissions' = '1'
            AND source ->> 'onTime' = '1'
            AND source ->> 'eligible' = '1'
            AND source ->> 'coveragePercent' = '100.0'
            AND source ->> 'attemptedSubmissions' = '1'
            AND source ->> 'connectedSubmissions' = '1'
            AND source ->> 'connectedPercent' = '100.0'
        FROM dashboard_analytics_test_result
        CROSS JOIN LATERAL jsonb_array_elements(
            result #> '{current,discoverySourcePerformance}'
        ) AS performance(source)
        WHERE source ->> 'source' = 'Friend'
    ),
    'source-level SLA and connected rates use their defined denominators'
);
SELECT ok(
    (
        SELECT source ->> 'submissions' = '1'
            AND source ->> 'attemptedSubmissions' = '1'
            AND source ->> 'connectedSubmissions' = '0'
            AND source ->> 'connectedPercent' = '0.0'
            AND result::TEXT !~* 'guest@example.org'
        FROM dashboard_analytics_test_result
        CROSS JOIN LATERAL jsonb_array_elements(
            result #> '{current,discoverySourcePerformance}'
        ) AS performance(source)
        WHERE source ->> 'source' = 'Other / unrecognized'
    ),
    'unknown sources remain private and unsuccessful attempts are not connected outcomes'
);
SELECT ok(
    (
        SELECT result #> '{current,membershipInterest}' @>
            '[{"response":"interested","count":1},{"response":"no_response","count":1}]'::JSONB
        FROM dashboard_analytics_test_result
    ),
    'membership interest preserves no-response as a distinct aggregate'
);
SELECT ok(
    (
        SELECT result #> '{current,membershipInterest}' @>
            '[{"response":"interested","count":1},{"response":"more_info","count":1},{"response":"not_now","count":1},{"response":"no_response","count":2}]'::JSONB
        FROM dashboard_membership_interest_test_result
    ),
    'membership analytics includes all answers and groups legacy null values as no response'
);
SELECT ok(
    (
        SELECT result #>> '{current,submissions}' = '5'
            AND (
                SELECT SUM((response ->> 'count')::BIGINT)
                FROM jsonb_array_elements(result #> '{current,membershipInterest}') AS responses(response)
            ) = 5
            AND (
                SELECT response ->> 'count'
                FROM jsonb_array_elements(result #> '{current,membershipInterest}') AS responses(response)
                WHERE response ->> 'response' = 'interested'
            ) = '1'
        FROM dashboard_membership_interest_test_result
    ),
    'membership response counts reconcile to the selected date range and exclude later submissions'
);
SELECT is(
    (
        SELECT response ->> 'count'
        FROM dashboard_membership_interest_test_result
        CROSS JOIN LATERAL jsonb_array_elements(
            result #> '{current,membershipInterest}'
        ) AS responses(response)
        WHERE response ->> 'response' = 'no_response'
    ),
    '2',
    'legacy null membership-interest values share the no-response category'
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
        SELECT jsonb_array_length(result #> '{current,discoverySources}') = 7
            AND jsonb_array_length(result #> '{current,discoverySourcePerformance}') = 7
            AND COALESCE(
                (
                    SELECT BOOL_AND(
                        (source ->> 'submissions')::BIGINT = 0
                        AND source -> 'coveragePercent' = 'null'::JSONB
                        AND source -> 'connectedPercent' = 'null'::JSONB
                    )
                    FROM jsonb_array_elements(
                        result #> '{current,discoverySourcePerformance}'
                    ) AS performance(source)
                ),
                FALSE
            )
        FROM dashboard_analytics_empty_test_result
    ),
    'empty date ranges retain zero-filled source categories and omit undefined rates'
);
SELECT ok(
    (
        SELECT result #> '{current,followUpCoverage,targetHours}' = '24'::JSONB
            AND (result #>> '{current,followUpCoverage,eligible}')::BIGINT = 0
            AND (result #>> '{current,followUpCoverage,notYetDue}')::BIGINT = 0
            AND result #> '{current,pendingAgeBands}' @>
                '[{"band":"under_1_day","count":0},{"band":"1_3_days","count":0},{"band":"4_7_days","count":0},{"band":"over_7_days","count":0}]'::JSONB
        FROM dashboard_analytics_empty_test_result
    ),
    'empty periods retain the SLA target and all zero-count backlog bands'
);

SELECT ok(
    (
        SELECT (result #>> '{followUpCoverage,targetHours}')::INTEGER = 24
            AND (result #>> '{followUpCoverage,onTime}')::BIGINT = 2
        FROM dashboard_follow_up_sla_test_result
    ),
    'an attempt exactly at the 24-hour deadline is on time'
);
SELECT is(
    (SELECT (result #>> '{followUpCoverage,eligible}')::BIGINT FROM dashboard_follow_up_sla_test_result),
    7::BIGINT,
    'eligible coverage includes mature submissions and submissions already attempted'
);
SELECT is(
    (SELECT (result #>> '{followUpCoverage,notYetDue}')::BIGINT FROM dashboard_follow_up_sla_test_result),
    1::BIGINT,
    'untouched submissions inside the SLA window are reported separately'
);
SELECT is(
    (SELECT (result #>> '{followUpCoverage,percent}')::NUMERIC FROM dashboard_follow_up_sla_test_result),
    28.6::NUMERIC,
    'a first attempt one second after the SLA deadline is not on time'
);
SELECT ok(
    (
        SELECT (result #>> '{followUpOutcomes,attemptedSubmissions}')::BIGINT = 4
            AND (result #>> '{followUpOutcomes,connectedSubmissions}')::BIGINT = 2
        FROM dashboard_follow_up_sla_test_result
    ),
    'a connected outcome is counted separately from unsuccessful attempts'
);
SELECT ok(
    (
        SELECT result -> 'pendingAgeBands' @>
            '[{"band":"under_1_day","count":2},{"band":"1_3_days","count":2},{"band":"4_7_days","count":2},{"band":"over_7_days","count":1}]'::JSONB
        FROM dashboard_follow_up_sla_test_result
    ),
    'pending-age buckets include exact 7-day ages and separate ages over 7 days'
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

INSERT INTO public.users (id, full_name, email, password_hash, role, is_active)
VALUES (
    '00000000-0000-4000-8000-000000000099',
    'Follow-up Team Test User',
    'follow-up-team-test@example.org',
    'test-hash',
    'team_member',
    TRUE
);
UPDATE public.first_timers
SET assigned_to = '00000000-0000-4000-8000-000000000099'
WHERE id = '00000000-0000-4000-8000-000000000081';

SELECT throws_ok(
    $$
        SELECT public.mark_first_timer_followed_with_interaction(
            '00000000-0000-4000-8000-000000000081',
            '00000000-0000-4000-8000-000000000099',
            'contacted',
            'Attempted call.',
            'invalid_method',
            'reached'
        )
    $$,
    'P0001',
    'A valid contact method is required.',
    'atomic followed update rejects incomplete interaction details'
);
SELECT ok(
    (
        SELECT follow_up_status = 'pending'
            AND NOT EXISTS (
                SELECT 1
                FROM public.follow_up_notes
                WHERE first_timer_id = '00000000-0000-4000-8000-000000000081'
                  AND user_id = '00000000-0000-4000-8000-000000000099'
            )
        FROM public.first_timers
        WHERE id = '00000000-0000-4000-8000-000000000081'
    ),
    'invalid interaction details leave status and history unchanged'
);
CREATE TEMP TABLE dashboard_followed_with_interaction_test_result AS
SELECT public.mark_first_timer_followed_with_interaction(
    '00000000-0000-4000-8000-000000000081',
    '00000000-0000-4000-8000-000000000099',
    'contacted',
    'Called and invited the guest.',
    'phone',
    'reached'
) AS result;
SELECT is(
    (SELECT result #>> '{submission,follow_up_status}' FROM dashboard_followed_with_interaction_test_result),
    'contacted',
    'valid interaction details update the team member submission status'
);
SELECT ok(
    (
        SELECT result #>> '{interaction,note}' = 'Called and invited the guest.'
            AND result #>> '{interaction,contact_method}' = 'phone'
            AND result #>> '{interaction,outcome}' = 'reached'
            AND result #>> '{interaction,user_id}' = '00000000-0000-4000-8000-000000000099'
        FROM dashboard_followed_with_interaction_test_result
    ),
    'status update returns the interaction details recorded atomically'
);
CREATE TEMP TABLE dashboard_followed_unassigned_test_result AS
SELECT public.mark_first_timer_followed_with_interaction(
    '00000000-0000-4000-8000-000000000082',
    '00000000-0000-4000-8000-000000000099',
    'contacted',
    'Attempted call.',
    'phone',
    'no_answer'
) AS result;
SELECT ok(
    (SELECT result IS NULL FROM dashboard_followed_unassigned_test_result),
    'team members cannot mark an unassigned submission as followed'
);
SELECT is(
    (
        SELECT COUNT(*)
        FROM public.follow_up_notes
        WHERE first_timer_id = '00000000-0000-4000-8000-000000000082'
          AND user_id = '00000000-0000-4000-8000-000000000099'
    ),
    0::BIGINT,
    'unassigned status attempts do not create an interaction'
);

SELECT * FROM finish();

ROLLBACK;

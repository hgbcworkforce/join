-- =========================================================================
-- HGBC INFLUENCERS - FIRST TIMER & GUEST MANAGEMENT SYSTEM
-- SUPABASE / POSTGRESQL DATABASE SCHEMA
-- =========================================================================
-- Reference snapshot of the final schema. Versioned migrations in
-- ../supabase/migrations are the source of truth for database changes.

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. ENUM TYPES
DO $$ BEGIN
    CREATE TYPE gender_type AS ENUM ('male', 'female');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE status_type AS ENUM ('student', 'professional', 'other');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE follow_up_status_type AS ENUM ('pending', 'contacted', 'integrated', 'closed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE user_role_type AS ENUM ('admin', 'team_member', 'pastor');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. USERS TABLE (Team Members & Admins)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role user_role_type DEFAULT 'team_member',
    is_active BOOLEAN DEFAULT TRUE,
    session_version INTEGER NOT NULL DEFAULT 0 CHECK (session_version >= 0),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. FIRST TIMERS TABLE (Guest Submissions)
CREATE TABLE IF NOT EXISTS first_timers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    gender gender_type NOT NULL,
    date_of_birth DATE,
    phone_number TEXT NOT NULL,
    email TEXT NOT NULL,
    residence_address TEXT NOT NULL,
    status status_type NOT NULL,
    
    -- Student specific fields
    student_institution TEXT,
    student_faculty TEXT,
    student_department TEXT,
    student_level TEXT,
    
    -- Professional specific fields
    professional_organization TEXT,
    professional_occupation TEXT,
    
    -- Other status specific field
    other_status TEXT,
    
    -- Experience, Discovery & Feedback
    how_did_you_hear TEXT,
    membership_interest TEXT CONSTRAINT first_timers_membership_interest_check
        CHECK (membership_interest IS NULL OR membership_interest IN ('interested', 'more_info', 'not_now')),
    experience_today TEXT,
    best_contact_time TEXT,
    preferred_contact_method TEXT,
    prayer_requests TEXT,
    
    -- Follow-up CRM fields
    follow_up_status follow_up_status_type DEFAULT 'pending',
    assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. FOLLOW UP NOTES TABLE (Interaction logs)
CREATE TABLE IF NOT EXISTS follow_up_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_timer_id UUID NOT NULL REFERENCES first_timers(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note TEXT NOT NULL,
    contact_method TEXT, -- 'phone', 'whatsapp', 'in_person', 'email'
    outcome TEXT CONSTRAINT follow_up_notes_outcome_check
        CHECK (outcome IS NULL OR outcome IN ('reached', 'no_answer', 'message_left', 'callback_requested', 'not_interested', 'other')),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS guest_engagement_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_timer_id UUID NOT NULL REFERENCES first_timers(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (
        event_type IN ('return_visit', 'connected_with_team', 'formal_member')
    ),
    occurred_at TIMESTAMPTZ NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    recorded_by UUID REFERENCES users(id) ON DELETE SET NULL
);

-- 6. PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_first_timers_created_at ON first_timers (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_first_timers_follow_up_status ON first_timers (follow_up_status);
CREATE INDEX IF NOT EXISTS idx_first_timers_status ON first_timers (status);
CREATE INDEX IF NOT EXISTS idx_first_timers_email ON first_timers (email);
CREATE INDEX IF NOT EXISTS idx_first_timers_phone ON first_timers (phone_number);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_follow_up_notes_first_timer_created_at
    ON follow_up_notes (first_timer_id, created_at, id);
CREATE INDEX IF NOT EXISTS idx_guest_engagement_events_first_timer_type_time
    ON guest_engagement_events (first_timer_id, event_type, occurred_at);

-- 7. UPDATED_AT TRIGGER FUNCTION
CREATE OR REPLACE FUNCTION trigger_set_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.bump_user_session_version()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
      OR NEW.is_active IS DISTINCT FROM OLD.is_active
      OR NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN
    NEW.session_version := OLD.session_version + 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply triggers
DROP TRIGGER IF EXISTS set_timestamp_first_timers ON first_timers;
CREATE TRIGGER set_timestamp_first_timers
BEFORE UPDATE ON first_timers
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();

DROP TRIGGER IF EXISTS set_timestamp_users ON users;
CREATE TRIGGER set_timestamp_users
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE PROCEDURE trigger_set_timestamp();

DROP TRIGGER IF EXISTS users_bump_session_version ON users;
CREATE TRIGGER users_bump_session_version
BEFORE UPDATE OF role, is_active, password_hash ON users
FOR EACH ROW
EXECUTE FUNCTION public.bump_user_session_version();

-- 8. ROW LEVEL SECURITY
ALTER TABLE first_timers ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_up_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE guest_engagement_events ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    existing_policy RECORD;
BEGIN
    FOR existing_policy IN
        SELECT tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('first_timers', 'users', 'follow_up_notes', 'guest_engagement_events')
    LOOP
        EXECUTE format(
            'DROP POLICY %I ON public.%I',
            existing_policy.policyname,
            existing_policy.tablename
        );
    END LOOP;
END $$;

REVOKE ALL ON TABLE first_timers, users, follow_up_notes FROM anon, authenticated;
GRANT ALL ON TABLE first_timers, users, follow_up_notes TO service_role;
REVOKE ALL ON TABLE guest_engagement_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE guest_engagement_events TO service_role;

CREATE OR REPLACE FUNCTION public.get_dashboard_metrics(p_as_of TIMESTAMPTZ)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
    WITH local_day AS (
        SELECT (p_as_of AT TIME ZONE 'Africa/Lagos')::DATE AS local_date
    ),
    day_bounds AS (
        SELECT
            local_date::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS start_at,
            (local_date + 1)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS end_at
        FROM local_day
    ),
    totals AS (
        SELECT
            COUNT(*) AS total_submissions,
            COUNT(*) FILTER (
                WHERE first_timers.created_at > p_as_of - INTERVAL '13 months'
            ) AS retained_submissions,
            COUNT(*) FILTER (
                WHERE first_timers.created_at >= day_bounds.start_at
                  AND first_timers.created_at < day_bounds.end_at
            ) AS daily_submissions,
            COUNT(*) FILTER (
                WHERE first_timers.created_at > p_as_of - INTERVAL '13 months'
                  AND first_timers.follow_up_status <> 'pending'
            ) AS followed_up
        FROM public.first_timers
        CROSS JOIN day_bounds
    ),
    account_totals AS (
        SELECT COUNT(*) AS total_accounts
        FROM public.users
    ),
    source_counts AS (
        SELECT
            COALESCE(how_did_you_hear, 'Not Specified') AS source,
            COUNT(*) AS source_count
        FROM public.first_timers
        WHERE first_timers.created_at > p_as_of - INTERVAL '13 months'
        GROUP BY 1
    ),
    source_totals AS (
        SELECT
            COALESCE(
                jsonb_object_agg(source, source_count),
                '{}'::JSONB
            ) AS discovery_sources_breakdown,
            COALESCE(
                (array_agg(source ORDER BY source_count DESC, source))[1],
                'None'
            ) AS top_discovery_source,
            COALESCE(MAX(source_count), 0) AS top_discovery_count
        FROM source_counts
    )
    SELECT jsonb_build_object(
        'totalSubmissions', totals.total_submissions,
        'totalAccounts', account_totals.total_accounts,
        'retainedSubmissions', totals.retained_submissions,
        'dailySubmissions', totals.daily_submissions,
        'followedUp', totals.followed_up,
        'followUpCompletion', CASE
            WHEN totals.retained_submissions = 0 THEN 0
            ELSE ROUND((totals.followed_up::NUMERIC * 100 / totals.retained_submissions), 1)
        END,
        'topDiscoverySource', source_totals.top_discovery_source,
        'topDiscoveryCount', source_totals.top_discovery_count,
        'topDiscoveryShare', CASE
            WHEN totals.retained_submissions = 0 THEN 0
            ELSE ROUND((source_totals.top_discovery_count::NUMERIC * 100 / totals.retained_submissions), 1)
        END,
        'discoverySourcesBreakdown', source_totals.discovery_sources_breakdown
    )
    FROM totals
    CROSS JOIN account_totals
    CROSS JOIN source_totals;
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_metrics(TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_metrics(TIMESTAMPTZ)
TO service_role;

CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.delete_expired_first_timers()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    deleted_count BIGINT;
BEGIN
    DELETE FROM public.first_timers
    WHERE created_at <= CURRENT_TIMESTAMP - INTERVAL '13 months';

    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.delete_expired_first_timers()
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_expired_first_timers()
TO service_role;

DO $schedule$
DECLARE
    existing_job_id BIGINT;
BEGIN
    FOR existing_job_id IN
        SELECT jobid
        FROM cron.job
        WHERE jobname = 'delete-expired-first-timer-data'
    LOOP
        PERFORM cron.unschedule(existing_job_id);
    END LOOP;

    PERFORM cron.schedule(
        'delete-expired-first-timer-data',
        '0 * * * *',
        'SELECT public.delete_expired_first_timers();'
    );
END;
$schedule$;

CREATE OR REPLACE FUNCTION public.get_dashboard_analytics(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
    WITH requested_period AS (
        SELECT
            p_start_date AS start_date,
            p_end_date AS end_date,
            p_end_date - p_start_date + 1 AS period_days
    ),
    bounds AS (
        SELECT
            start_date,
            end_date,
            start_date - period_days AS previous_start_date,
            start_date - 1 AS previous_end_date,
            start_date::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS current_start,
            (end_date + 1)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS current_end,
            (start_date - period_days)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS previous_start
        FROM requested_period
    ),
    first_attempts AS (
        SELECT
            follow_up_notes.first_timer_id,
            MIN(follow_up_notes.created_at) AS first_attempt_at
        FROM public.follow_up_notes AS follow_up_notes
        JOIN public.first_timers AS first_timers
            ON first_timers.id = follow_up_notes.first_timer_id
        WHERE follow_up_notes.created_at >= first_timers.created_at
        GROUP BY follow_up_notes.first_timer_id
    ),
    period_submissions AS (
        SELECT
            first_timers.created_at,
            first_timers.follow_up_status,
            first_timers.how_did_you_hear,
            first_timers.membership_interest,
            first_attempts.first_attempt_at,
            CASE
                WHEN first_timers.created_at >= bounds.current_start THEN 'current'
                ELSE 'previous'
            END AS period_name
        FROM public.first_timers AS first_timers
        CROSS JOIN bounds
        LEFT JOIN first_attempts
            ON first_attempts.first_timer_id = first_timers.id
        WHERE first_timers.created_at >= bounds.previous_start
          AND first_timers.created_at < bounds.current_end
    ),
    current_summary AS (
        SELECT
            COUNT(*) AS submissions,
            COUNT(*) FILTER (
                WHERE follow_up_status = 'pending'
            ) AS pending_follow_ups,
            COUNT(*) FILTER (
                WHERE first_attempt_at IS NOT NULL
            ) AS submissions_with_attempt,
            COALESCE(
                ROUND(
                    (
                        COUNT(*) FILTER (WHERE first_attempt_at IS NOT NULL)::NUMERIC
                        * 100
                        / NULLIF(COUNT(*), 0)
                    ),
                    1
                ),
                0
            ) AS follow_up_coverage_percent,
            (
                SELECT ROUND(
                    percentile_cont(0.5) WITHIN GROUP (
                        ORDER BY EXTRACT(EPOCH FROM (first_attempt_at - created_at)) / 60
                    )::NUMERIC,
                    1
                )
                FROM period_submissions
                WHERE period_name = 'current'
                  AND first_attempt_at IS NOT NULL
            ) AS median_response_minutes
        FROM period_submissions
        WHERE period_name = 'current'
    ),
    previous_summary AS (
        SELECT COUNT(*) AS submissions
        FROM period_submissions
        WHERE period_name = 'previous'
    ),
    source_counts AS (
        SELECT
            CASE
                WHEN NULLIF(BTRIM(how_did_you_hear), '') IS NULL THEN 'Not specified'
                WHEN LOWER(BTRIM(how_did_you_hear)) = 'social media' THEN 'Social media'
                WHEN LOWER(BTRIM(how_did_you_hear)) = 'friend' THEN 'Friend'
                WHEN LOWER(BTRIM(how_did_you_hear)) = 'family' THEN 'Family member'
                WHEN LOWER(BTRIM(how_did_you_hear)) = 'search' THEN 'Online search'
                WHEN LOWER(BTRIM(how_did_you_hear)) = 'billboard' THEN 'Billboard/poster'
                ELSE 'Other / unrecognized'
            END AS source,
            COUNT(*) AS value_count
        FROM period_submissions
        WHERE period_name = 'current'
        GROUP BY 1
    ),
    membership_counts AS (
        SELECT
            COALESCE(NULLIF(BTRIM(membership_interest), ''), 'no_response') AS response,
            COUNT(*) AS value_count
        FROM period_submissions
        WHERE period_name = 'current'
        GROUP BY 1
    )
    SELECT jsonb_build_object(
        'period', jsonb_build_object(
            'startDate', bounds.start_date,
            'endDate', bounds.end_date,
            'previousStartDate', bounds.previous_start_date,
            'previousEndDate', bounds.previous_end_date,
            'timezone', 'Africa/Lagos'
        ),
        'current', jsonb_build_object(
            'submissions', current_summary.submissions,
            'pendingFollowUps', current_summary.pending_follow_ups,
            'followUpCoverage', jsonb_build_object(
                'covered', current_summary.submissions_with_attempt,
                'eligible', current_summary.submissions,
                'percent', current_summary.follow_up_coverage_percent
            ),
            'medianResponseMinutes', current_summary.median_response_minutes,
            'discoverySources', COALESCE(
                (
                    SELECT jsonb_agg(
                        jsonb_build_object('source', source, 'count', value_count)
                        ORDER BY source
                    )
                    FROM source_counts
                ),
                '[]'::JSONB
            ),
            'membershipInterest', COALESCE(
                (
                    SELECT jsonb_agg(
                        jsonb_build_object('response', response, 'count', value_count)
                        ORDER BY response
                    )
                    FROM membership_counts
                ),
                '[]'::JSONB
            )
        ),
        'previous', jsonb_build_object(
            'submissions', previous_summary.submissions
        )
    )
    FROM bounds
    CROSS JOIN current_summary
    CROSS JOIN previous_summary;
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_analytics(DATE, DATE)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_analytics(DATE, DATE)
TO service_role;

CREATE OR REPLACE FUNCTION public.get_dashboard_submission_trend(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
    WITH requested_period AS (
        SELECT
            p_start_date AS start_date,
            p_end_date AS end_date,
            CASE
                WHEN p_end_date - p_start_date + 1 <= 90 THEN 'day'
                WHEN p_end_date - p_start_date + 1 <= 365 THEN 'week'
                ELSE 'month'
            END AS bucket_interval,
            p_start_date::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS start_at,
            (p_end_date + 1)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS end_at
    ),
    bucket_calendar AS (
        SELECT
            requested_period.*,
            generated.bucket_start::DATE AS bucket_start
        FROM requested_period
        CROSS JOIN LATERAL generate_series(
            CASE requested_period.bucket_interval
                WHEN 'day' THEN requested_period.start_date::TIMESTAMP
                WHEN 'week' THEN DATE_TRUNC('week', requested_period.start_date::TIMESTAMP)
                ELSE DATE_TRUNC('month', requested_period.start_date::TIMESTAMP)
            END,
            CASE requested_period.bucket_interval
                WHEN 'day' THEN requested_period.end_date::TIMESTAMP
                WHEN 'week' THEN DATE_TRUNC('week', requested_period.end_date::TIMESTAMP)
                ELSE DATE_TRUNC('month', requested_period.end_date::TIMESTAMP)
            END,
            CASE requested_period.bucket_interval
                WHEN 'day' THEN INTERVAL '1 day'
                WHEN 'week' THEN INTERVAL '1 week'
                ELSE INTERVAL '1 month'
            END
        ) AS generated(bucket_start)
    ),
    bucket_ranges AS (
        SELECT
            bucket_calendar.bucket_start,
            GREATEST(bucket_calendar.bucket_start, bucket_calendar.start_date) AS bucket_start_date,
            LEAST(
                CASE bucket_calendar.bucket_interval
                    WHEN 'day' THEN bucket_calendar.bucket_start + 1
                    WHEN 'week' THEN bucket_calendar.bucket_start + 7
                    ELSE (bucket_calendar.bucket_start + INTERVAL '1 month')::DATE
                END - 1,
                bucket_calendar.end_date
            ) AS bucket_end_date,
            bucket_calendar.bucket_start < bucket_calendar.start_date
                OR CASE bucket_calendar.bucket_interval
                    WHEN 'day' THEN bucket_calendar.bucket_start + 1
                    WHEN 'week' THEN bucket_calendar.bucket_start + 7
                    ELSE (bucket_calendar.bucket_start + INTERVAL '1 month')::DATE
                END > bucket_calendar.end_date + 1 AS partial_bucket
        FROM bucket_calendar
    ),
    submission_counts AS (
        SELECT
            CASE requested_period.bucket_interval
                WHEN 'day' THEN (first_timers.created_at AT TIME ZONE 'Africa/Lagos')::DATE
                WHEN 'week' THEN DATE_TRUNC(
                    'week',
                    first_timers.created_at AT TIME ZONE 'Africa/Lagos'
                )::DATE
                ELSE DATE_TRUNC(
                    'month',
                    first_timers.created_at AT TIME ZONE 'Africa/Lagos'
                )::DATE
            END AS bucket_start,
            COUNT(*) AS submission_count
        FROM public.first_timers AS first_timers
        CROSS JOIN requested_period
        WHERE first_timers.created_at >= requested_period.start_at
          AND first_timers.created_at < requested_period.end_at
        GROUP BY 1
    ),
    trend_buckets AS (
        SELECT
            bucket_ranges.bucket_start_date,
            bucket_ranges.bucket_end_date,
            bucket_ranges.partial_bucket,
            COALESCE(submission_counts.submission_count, 0) AS submission_count
        FROM bucket_ranges
        LEFT JOIN submission_counts
            ON submission_counts.bucket_start = bucket_ranges.bucket_start
    )
    SELECT jsonb_build_object(
        'interval', requested_period.bucket_interval,
        'timezone', 'Africa/Lagos',
        'total', COALESCE(SUM(trend_buckets.submission_count), 0),
        'buckets', COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'startDate', trend_buckets.bucket_start_date,
                    'endDate', trend_buckets.bucket_end_date,
                    'count', trend_buckets.submission_count,
                    'partial', trend_buckets.partial_bucket
                )
                ORDER BY trend_buckets.bucket_start_date
            ),
            '[]'::JSONB
        )
    )
    FROM requested_period
    CROSS JOIN trend_buckets
    GROUP BY requested_period.bucket_interval;
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_submission_trend(DATE, DATE)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_submission_trend(DATE, DATE)
TO service_role;

CREATE OR REPLACE FUNCTION public.get_dashboard_follow_up_analytics(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
    WITH requested_period AS (
        SELECT
            p_start_date::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS start_at,
            (p_end_date + 1)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS end_at
    ),
    selected_submissions AS (
        SELECT
            first_timers.id,
            first_timers.created_at,
            first_timers.follow_up_status
        FROM public.first_timers AS first_timers
        CROSS JOIN requested_period
        WHERE first_timers.created_at >= requested_period.start_at
          AND first_timers.created_at < requested_period.end_at
    ),
    first_attempts AS (
        SELECT
            follow_up_notes.first_timer_id,
            MIN(follow_up_notes.created_at) AS first_attempt_at,
            MIN(follow_up_notes.created_at) FILTER (
                WHERE follow_up_notes.outcome IN ('reached', 'callback_requested', 'not_interested')
            ) AS first_connected_at
        FROM public.follow_up_notes AS follow_up_notes
        JOIN selected_submissions
            ON selected_submissions.id = follow_up_notes.first_timer_id
        WHERE follow_up_notes.created_at >= selected_submissions.created_at
        GROUP BY follow_up_notes.first_timer_id
    ),
    submissions_with_attempts AS (
        SELECT
            selected_submissions.created_at,
            selected_submissions.follow_up_status,
            first_attempts.first_attempt_at,
            first_attempts.first_connected_at
        FROM selected_submissions
        LEFT JOIN first_attempts
            ON first_attempts.first_timer_id = selected_submissions.id
    ),
    summary AS (
        SELECT
            COUNT(*) FILTER (
                WHERE created_at + INTERVAL '24 hours' <= CURRENT_TIMESTAMP
                   OR first_attempt_at IS NOT NULL
            ) AS eligible,
            COUNT(*) FILTER (
                WHERE first_attempt_at IS NOT NULL
                  AND first_attempt_at <= created_at + INTERVAL '24 hours'
            ) AS on_time,
            COUNT(*) FILTER (
                WHERE created_at + INTERVAL '24 hours' > CURRENT_TIMESTAMP
                  AND first_attempt_at IS NULL
            ) AS not_yet_due,
            COUNT(*) FILTER (
                WHERE first_attempt_at IS NOT NULL
            ) AS attempted_submissions,
            COUNT(*) FILTER (
                WHERE first_connected_at IS NOT NULL
            ) AS connected_submissions
        FROM submissions_with_attempts
    ),
    age_band_definitions AS (
        SELECT *
        FROM (VALUES
            ('under_1_day', 'Under 1 day', 1),
            ('1_3_days', '1-3 days', 2),
            ('4_7_days', '4-7 days', 3),
            ('over_7_days', 'Over 7 days', 4)
        ) AS definitions(band, label, sort_order)
    ),
    age_band_counts AS (
        SELECT
            CASE
                WHEN CURRENT_TIMESTAMP - created_at < INTERVAL '1 day' THEN 'under_1_day'
                WHEN CURRENT_TIMESTAMP - created_at < INTERVAL '4 days' THEN '1_3_days'
                WHEN CURRENT_TIMESTAMP - created_at <= INTERVAL '7 days' THEN '4_7_days'
                ELSE 'over_7_days'
            END AS band,
            COUNT(*) AS submission_count
        FROM submissions_with_attempts
        WHERE follow_up_status = 'pending'
        GROUP BY 1
    ),
    pending_age_bands AS (
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'band', age_band_definitions.band,
                    'label', age_band_definitions.label,
                    'count', COALESCE(age_band_counts.submission_count, 0)
                )
                ORDER BY age_band_definitions.sort_order
            ),
            '[]'::JSONB
        ) AS buckets
        FROM age_band_definitions
        LEFT JOIN age_band_counts
            ON age_band_counts.band = age_band_definitions.band
    )
    SELECT jsonb_build_object(
        'followUpCoverage', jsonb_build_object(
            'targetHours', 24,
            'onTime', summary.on_time,
            'eligible', summary.eligible,
            'notYetDue', summary.not_yet_due,
            'percent', COALESCE(
                ROUND(summary.on_time::NUMERIC * 100 / NULLIF(summary.eligible, 0), 1),
                0
            )
        ),
        'followUpOutcomes', jsonb_build_object(
            'attemptedSubmissions', summary.attempted_submissions,
            'connectedSubmissions', summary.connected_submissions
        ),
        'pendingAgeBands', pending_age_bands.buckets
    )
    FROM summary
    CROSS JOIN pending_age_bands;
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_follow_up_analytics(DATE, DATE)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_follow_up_analytics(DATE, DATE)
TO service_role;

CREATE OR REPLACE FUNCTION public.normalize_discovery_source(source_value TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
PARALLEL SAFE
SET search_path = ''
AS $function$
    WITH normalized AS (
        SELECT NULLIF(
            BTRIM(
                REGEXP_REPLACE(
                    LOWER(COALESCE(source_value, '')),
                    '[^[:alnum:]]+',
                    ' ',
                    'g'
                )
            ),
            ''
        ) AS source
    )
    SELECT CASE
        WHEN normalized.source IS NULL THEN 'Not specified'
        WHEN normalized.source IN (
            'social media',
            'social network',
            'social networks',
            'facebook',
            'instagram',
            'tiktok',
            'twitter',
            'youtube',
            'linkedin',
            'snapchat'
        ) THEN 'Social Media'
        WHEN normalized.source IN (
            'friend',
            'friends',
            'a friend',
            'friend referral',
            'referral',
            'referral from a friend',
            'word of mouth',
            'word of mouth referral'
        ) THEN 'Friend'
        WHEN normalized.source IN (
            'family',
            'family member',
            'a family member',
            'family referral',
            'relative',
            'relatives'
        ) THEN 'Family member'
        WHEN normalized.source IN (
            'search',
            'online search',
            'web search',
            'internet search',
            'search engine',
            'search engines',
            'google',
            'google search',
            'bing',
            'bing search',
            'yahoo search'
        ) THEN 'Online Search'
        WHEN normalized.source IN (
            'billboard',
            'poster',
            'billboard poster',
            'outdoor advertising',
            'outdoor advertisement',
            'outdoor sign'
        ) THEN 'Billboard/poster'
        ELSE 'Other / unrecognized'
    END
    FROM normalized;
$function$;

REVOKE ALL ON FUNCTION public.normalize_discovery_source(TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.normalize_discovery_source(TEXT)
TO service_role;

CREATE OR REPLACE FUNCTION public.get_dashboard_discovery_source_performance(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
    WITH requested_period AS (
        SELECT
            p_start_date::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS start_at,
            (p_end_date + 1)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS end_at
    ),
    canonical_sources AS (
        SELECT *
        FROM (VALUES
            ('Social Media', 1),
            ('Friend', 2),
            ('Family member', 3),
            ('Online Search', 4),
            ('Billboard/poster', 5),
            ('Not specified', 6),
            ('Other / unrecognized', 7)
        ) AS sources(source, sort_order)
    ),
    selected_submissions AS (
        SELECT
            first_timers.id,
            first_timers.created_at,
            public.normalize_discovery_source(first_timers.how_did_you_hear) AS source
        FROM public.first_timers AS first_timers
        CROSS JOIN requested_period
        WHERE first_timers.created_at >= requested_period.start_at
          AND first_timers.created_at < requested_period.end_at
    ),
    first_attempts AS (
        SELECT
            follow_up_notes.first_timer_id,
            MIN(follow_up_notes.created_at) AS first_attempt_at,
            MIN(follow_up_notes.created_at) FILTER (
                WHERE follow_up_notes.outcome IN ('reached', 'callback_requested', 'not_interested')
            ) AS first_connected_at
        FROM public.follow_up_notes AS follow_up_notes
        JOIN selected_submissions
            ON selected_submissions.id = follow_up_notes.first_timer_id
        WHERE follow_up_notes.created_at >= selected_submissions.created_at
        GROUP BY follow_up_notes.first_timer_id
    ),
    submissions_with_attempts AS (
        SELECT
            selected_submissions.source,
            selected_submissions.created_at,
            first_attempts.first_attempt_at,
            first_attempts.first_connected_at
        FROM selected_submissions
        LEFT JOIN first_attempts
            ON first_attempts.first_timer_id = selected_submissions.id
    ),
    source_stats AS (
        SELECT
            source,
            COUNT(*) AS submissions,
            COUNT(*) FILTER (
                WHERE created_at + INTERVAL '24 hours' <= CURRENT_TIMESTAMP
                   OR first_attempt_at IS NOT NULL
            ) AS eligible,
            COUNT(*) FILTER (
                WHERE first_attempt_at IS NOT NULL
                  AND first_attempt_at <= created_at + INTERVAL '24 hours'
            ) AS on_time,
            COUNT(*) FILTER (
                WHERE created_at + INTERVAL '24 hours' > CURRENT_TIMESTAMP
                  AND first_attempt_at IS NULL
            ) AS not_yet_due,
            COUNT(*) FILTER (
                WHERE first_attempt_at IS NOT NULL
            ) AS attempted_submissions,
            COUNT(*) FILTER (
                WHERE first_connected_at IS NOT NULL
            ) AS connected_submissions
        FROM submissions_with_attempts
        GROUP BY source
    ),
    source_rows AS (
        SELECT
            canonical_sources.source,
            canonical_sources.sort_order,
            COALESCE(source_stats.submissions, 0) AS submissions,
            COALESCE(source_stats.eligible, 0) AS eligible,
            COALESCE(source_stats.on_time, 0) AS on_time,
            COALESCE(source_stats.not_yet_due, 0) AS not_yet_due,
            COALESCE(source_stats.attempted_submissions, 0) AS attempted_submissions,
            COALESCE(source_stats.connected_submissions, 0) AS connected_submissions
        FROM canonical_sources
        LEFT JOIN source_stats
            ON source_stats.source = canonical_sources.source
    )
    SELECT jsonb_build_object(
        'discoverySources',
        jsonb_agg(
            jsonb_build_object(
                'source', source_rows.source,
                'count', source_rows.submissions
            )
            ORDER BY source_rows.sort_order
        ),
        'discoverySourcePerformance',
        jsonb_agg(
            jsonb_build_object(
                'source', source_rows.source,
                'submissions', source_rows.submissions,
                'onTime', source_rows.on_time,
                'eligible', source_rows.eligible,
                'notYetDue', source_rows.not_yet_due,
                'coveragePercent', CASE
                    WHEN source_rows.eligible = 0 THEN NULL
                    ELSE ROUND(source_rows.on_time::NUMERIC * 100 / source_rows.eligible, 1)
                END,
                'attemptedSubmissions', source_rows.attempted_submissions,
                'connectedSubmissions', source_rows.connected_submissions,
                'connectedPercent', CASE
                    WHEN source_rows.attempted_submissions = 0 THEN NULL
                    ELSE ROUND(
                        source_rows.connected_submissions::NUMERIC * 100
                        / source_rows.attempted_submissions,
                        1
                    )
                END
            )
            ORDER BY source_rows.sort_order
        )
    )
    FROM source_rows;
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_discovery_source_performance(DATE, DATE)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_discovery_source_performance(DATE, DATE)
TO service_role;

CREATE OR REPLACE FUNCTION public.get_dashboard_analytics_with_trend(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
    WITH analytics AS (
        SELECT public.get_dashboard_analytics(p_start_date, p_end_date) AS result
    ),
    submission_trend AS (
        SELECT public.get_dashboard_submission_trend(p_start_date, p_end_date) AS result
    ),
    follow_up_analytics AS (
        SELECT public.get_dashboard_follow_up_analytics(p_start_date, p_end_date) AS result
    ),
    source_performance AS (
        SELECT public.get_dashboard_discovery_source_performance(p_start_date, p_end_date) AS result
    )
    SELECT analytics.result
        || jsonb_build_object(
            'current',
            (analytics.result -> 'current')
                || follow_up_analytics.result
                || source_performance.result,
            'submissionTrend', submission_trend.result
        )
    FROM analytics
    CROSS JOIN submission_trend
    CROSS JOIN follow_up_analytics
    CROSS JOIN source_performance;
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_analytics_with_trend(DATE, DATE)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_analytics_with_trend(DATE, DATE)
TO service_role;

CREATE OR REPLACE FUNCTION public.mark_first_timer_followed_with_interaction(
    p_first_timer_id UUID,
    p_user_id UUID,
    p_follow_up_status TEXT,
    p_note TEXT,
    p_contact_method TEXT,
    p_outcome TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    updated_submission public.first_timers%ROWTYPE;
    inserted_note public.follow_up_notes%ROWTYPE;
BEGIN
    IF p_follow_up_status IS NULL OR p_follow_up_status NOT IN ('contacted', 'integrated') THEN
        RAISE EXCEPTION 'A followed status is required.';
    END IF;

    IF p_note IS NULL OR btrim(p_note) = '' OR length(btrim(p_note)) > 2000 THEN
        RAISE EXCEPTION 'A non-empty follow-up note of at most 2000 characters is required.';
    END IF;

    IF p_contact_method IS NULL
        OR p_contact_method NOT IN ('phone', 'whatsapp', 'in_person', 'email')
    THEN
        RAISE EXCEPTION 'A valid contact method is required.';
    END IF;

    IF p_outcome IS NULL
        OR p_outcome NOT IN ('reached', 'no_answer', 'message_left', 'callback_requested', 'not_interested', 'other')
    THEN
        RAISE EXCEPTION 'A valid contact outcome is required.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.users AS users
        WHERE users.id = p_user_id
          AND users.role = 'team_member'
          AND users.is_active
    ) THEN
        RETURN NULL;
    END IF;

    UPDATE public.first_timers AS first_timers
    SET
        follow_up_status = p_follow_up_status::public.follow_up_status_type,
        updated_at = CURRENT_TIMESTAMP
    WHERE first_timers.id = p_first_timer_id
      AND first_timers.assigned_to = p_user_id
    RETURNING first_timers.* INTO updated_submission;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.follow_up_notes (
        first_timer_id,
        user_id,
        note,
        contact_method,
        outcome
    )
    VALUES (
        p_first_timer_id,
        p_user_id,
        btrim(p_note),
        p_contact_method,
        p_outcome
    )
    RETURNING * INTO inserted_note;

    RETURN jsonb_build_object(
        'submission', to_jsonb(updated_submission),
        'interaction', to_jsonb(inserted_note)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.mark_first_timer_followed_with_interaction(UUID, UUID, TEXT, TEXT, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_first_timer_followed_with_interaction(UUID, UUID, TEXT, TEXT, TEXT, TEXT)
TO service_role;

CREATE OR REPLACE FUNCTION public.get_dashboard_engagement_journey(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
    WITH requested_period AS (
        SELECT
            p_start_date::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS start_at,
            (p_end_date + 1)::TIMESTAMP AT TIME ZONE 'Africa/Lagos' AS end_at
    ),
    selected_submissions AS (
        SELECT
            first_timers.id,
            first_timers.created_at,
            date_trunc(
                'month',
                first_timers.created_at AT TIME ZONE 'Africa/Lagos'
            )::DATE AS cohort_start_date
        FROM public.first_timers AS first_timers
        CROSS JOIN requested_period
        WHERE first_timers.created_at >= requested_period.start_at
          AND first_timers.created_at < requested_period.end_at
    ),
    first_contact_attempts AS (
        SELECT
            follow_up_notes.first_timer_id,
            MIN(follow_up_notes.created_at) AS first_attempt_at
        FROM public.follow_up_notes AS follow_up_notes
        JOIN selected_submissions
            ON selected_submissions.id = follow_up_notes.first_timer_id
        WHERE follow_up_notes.created_at >= selected_submissions.created_at
          AND follow_up_notes.created_at <= selected_submissions.created_at + INTERVAL '90 days'
          AND follow_up_notes.created_at <= CURRENT_TIMESTAMP
        GROUP BY follow_up_notes.first_timer_id
    ),
    submission_progress AS (
        SELECT
            selected_submissions.id,
            selected_submissions.created_at,
            selected_submissions.cohort_start_date,
            first_contact_attempts.first_attempt_at IS NOT NULL AS first_contact_attempted,
            EXISTS (
                SELECT 1
                FROM public.guest_engagement_events AS events
                WHERE events.first_timer_id = selected_submissions.id
                  AND events.event_type = 'return_visit'
                  AND events.occurred_at > selected_submissions.created_at
                  AND events.occurred_at <= selected_submissions.created_at + INTERVAL '90 days'
                  AND events.occurred_at <= CURRENT_TIMESTAMP
            ) AS returned_for_service,
            EXISTS (
                SELECT 1
                FROM public.guest_engagement_events AS events
                WHERE events.first_timer_id = selected_submissions.id
                  AND events.event_type = 'connected_with_team'
                  AND events.occurred_at > selected_submissions.created_at
                  AND events.occurred_at <= selected_submissions.created_at + INTERVAL '90 days'
                  AND events.occurred_at <= CURRENT_TIMESTAMP
            ) AS connected_with_team,
            EXISTS (
                SELECT 1
                FROM public.guest_engagement_events AS events
                WHERE events.first_timer_id = selected_submissions.id
                  AND events.event_type = 'formal_member'
                  AND events.occurred_at > selected_submissions.created_at
                  AND events.occurred_at <= selected_submissions.created_at + INTERVAL '90 days'
                  AND events.occurred_at <= CURRENT_TIMESTAMP
            ) AS formal_member
        FROM selected_submissions
        LEFT JOIN first_contact_attempts
            ON first_contact_attempts.first_timer_id = selected_submissions.id
    ),
    cohort_counts AS (
        SELECT
            cohort_start_date,
            COUNT(*) AS submissions,
            MAX(created_at) AS latest_submission_at,
            COUNT(*) FILTER (WHERE first_contact_attempted) AS first_contact_attempted,
            COUNT(*) FILTER (WHERE returned_for_service) AS returned_for_service,
            COUNT(*) FILTER (WHERE connected_with_team) AS connected_with_team,
            COUNT(*) FILTER (WHERE formal_member) AS formal_members
        FROM submission_progress
        GROUP BY cohort_start_date
    ),
    stage_definitions AS (
        SELECT *
        FROM (VALUES
            ('submitted', 'Submitted', 1),
            ('first_contact_attempted', 'First contact attempted', 2),
            ('return_visit', 'Returned for another service', 3),
            ('connected_with_team', 'Connected with a follow-up team', 4),
            ('formal_member', 'Formal member', 5)
        ) AS definitions(stage, label, sort_order)
    ),
    stage_counts AS (
        SELECT
            cohort_counts.*,
            stage_definitions.stage,
            stage_definitions.label,
            stage_definitions.sort_order,
            CASE stage_definitions.stage
                WHEN 'submitted' THEN cohort_counts.submissions
                WHEN 'first_contact_attempted' THEN cohort_counts.first_contact_attempted
                WHEN 'return_visit' THEN cohort_counts.returned_for_service
                WHEN 'connected_with_team' THEN cohort_counts.connected_with_team
                WHEN 'formal_member' THEN cohort_counts.formal_members
            END AS reached,
            cohort_counts.latest_submission_at + INTERVAL '90 days' <= CURRENT_TIMESTAMP AS complete
        FROM cohort_counts
        CROSS JOIN stage_definitions
    ),
    cohort_rows AS (
        SELECT
            cohort_start_date,
            submissions,
            complete,
            jsonb_agg(
                jsonb_build_object(
                    'stage', stage,
                    'label', label,
                    'reached', reached,
                    'denominator', CASE WHEN complete THEN submissions ELSE NULL END,
                    'percent', CASE
                        WHEN NOT complete THEN NULL
                        ELSE ROUND(reached::NUMERIC * 100 / submissions, 1)
                    END
                )
                ORDER BY sort_order
            ) AS stages
        FROM stage_counts
        GROUP BY cohort_start_date, submissions, complete
    )
    SELECT jsonb_build_object(
        'timezone', 'Africa/Lagos',
        'observationWindowDays', 90,
        'rateDenominator', 'mature_cohort_submissions',
        'cohorts',
        COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'cohortStartDate', cohort_start_date,
                    'submissions', submissions,
                    'complete', complete,
                    'stages', stages
                )
                ORDER BY cohort_start_date
            ),
            '[]'::JSONB
        )
    )
    FROM cohort_rows;
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_engagement_journey(DATE, DATE)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_engagement_journey(DATE, DATE)
TO service_role;

CREATE OR REPLACE FUNCTION public.get_dashboard_analytics_with_trend(
    p_start_date DATE,
    p_end_date DATE
)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY INVOKER
SET search_path = ''
AS $function$
    WITH analytics AS (
        SELECT public.get_dashboard_analytics(p_start_date, p_end_date) AS result
    ),
    submission_trend AS (
        SELECT public.get_dashboard_submission_trend(p_start_date, p_end_date) AS result
    ),
    follow_up_analytics AS (
        SELECT public.get_dashboard_follow_up_analytics(p_start_date, p_end_date) AS result
    ),
    source_performance AS (
        SELECT public.get_dashboard_discovery_source_performance(p_start_date, p_end_date) AS result
    ),
    engagement_journey AS (
        SELECT public.get_dashboard_engagement_journey(p_start_date, p_end_date) AS result
    )
    SELECT analytics.result
        || jsonb_build_object(
            'current',
            (analytics.result -> 'current')
                || follow_up_analytics.result
                || source_performance.result,
            'submissionTrend', submission_trend.result,
            'engagementJourney', engagement_journey.result
        )
    FROM analytics
    CROSS JOIN submission_trend
    CROSS JOIN follow_up_analytics
    CROSS JOIN source_performance
    CROSS JOIN engagement_journey;
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_analytics_with_trend(DATE, DATE)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_analytics_with_trend(DATE, DATE)
TO service_role;

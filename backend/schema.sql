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

-- 6. PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_first_timers_created_at ON first_timers (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_first_timers_follow_up_status ON first_timers (follow_up_status);
CREATE INDEX IF NOT EXISTS idx_first_timers_status ON first_timers (status);
CREATE INDEX IF NOT EXISTS idx_first_timers_email ON first_timers (email);
CREATE INDEX IF NOT EXISTS idx_first_timers_phone ON first_timers (phone_number);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_follow_up_notes_first_timer_created_at
    ON follow_up_notes (first_timer_id, created_at, id);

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

DO $$
DECLARE
    existing_policy RECORD;
BEGIN
    FOR existing_policy IN
        SELECT tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN ('first_timers', 'users', 'follow_up_notes')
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

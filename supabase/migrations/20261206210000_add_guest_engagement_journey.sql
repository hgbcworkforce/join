CREATE TABLE public.guest_engagement_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_timer_id UUID NOT NULL REFERENCES public.first_timers(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (
        event_type IN ('return_visit', 'connected_with_team', 'formal_member')
    ),
    occurred_at TIMESTAMPTZ NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL
);

CREATE INDEX idx_guest_engagement_events_first_timer_type_time
    ON public.guest_engagement_events(first_timer_id, event_type, occurred_at);

ALTER TABLE public.guest_engagement_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.guest_engagement_events
FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.guest_engagement_events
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

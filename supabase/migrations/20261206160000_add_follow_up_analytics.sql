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
    )
    SELECT analytics.result
        || jsonb_build_object(
            'current', (analytics.result -> 'current') || follow_up_analytics.result,
            'submissionTrend', submission_trend.result
        )
    FROM analytics
    CROSS JOIN submission_trend
    CROSS JOIN follow_up_analytics;
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_analytics_with_trend(DATE, DATE)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_analytics_with_trend(DATE, DATE)
TO service_role;

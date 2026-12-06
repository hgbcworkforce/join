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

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
            ELSE ROUND(
                (totals.followed_up::NUMERIC * 100 / totals.retained_submissions),
                1
            )
        END,
        'topDiscoverySource', source_totals.top_discovery_source,
        'topDiscoveryCount', source_totals.top_discovery_count,
        'topDiscoveryShare', CASE
            WHEN totals.retained_submissions = 0 THEN 0
            ELSE ROUND(
                (source_totals.top_discovery_count::NUMERIC * 100 / totals.retained_submissions),
                1
            )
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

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

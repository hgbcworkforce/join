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
    SELECT public.get_dashboard_analytics(p_start_date, p_end_date)
        || jsonb_build_object(
            'submissionTrend',
            public.get_dashboard_submission_trend(p_start_date, p_end_date)
        );
$function$;

REVOKE ALL ON FUNCTION public.get_dashboard_analytics_with_trend(DATE, DATE)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_analytics_with_trend(DATE, DATE)
TO service_role;

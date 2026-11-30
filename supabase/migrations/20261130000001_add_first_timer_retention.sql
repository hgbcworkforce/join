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

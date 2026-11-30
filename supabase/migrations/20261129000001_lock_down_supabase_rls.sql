-- Lock down direct Supabase access for protected application tables.
ALTER TABLE public.first_timers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_notes ENABLE ROW LEVEL SECURITY;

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

REVOKE ALL ON TABLE public.first_timers, public.users, public.follow_up_notes
FROM anon, authenticated;

GRANT ALL ON TABLE public.first_timers, public.users, public.follow_up_notes
TO service_role;

ALTER TABLE public.first_timers
ADD COLUMN IF NOT EXISTS membership_interest TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'first_timers_membership_interest_check'
          AND conrelid = 'public.first_timers'::regclass
    ) THEN
        ALTER TABLE public.first_timers
        ADD CONSTRAINT first_timers_membership_interest_check
        CHECK (
            membership_interest IS NULL
            OR membership_interest IN ('interested', 'more_info', 'not_now')
        );
    END IF;
END $$;

ALTER TABLE public.follow_up_notes
ADD COLUMN IF NOT EXISTS outcome TEXT;

DO $migration$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'follow_up_notes_outcome_check'
          AND conrelid = 'public.follow_up_notes'::regclass
    ) THEN
        ALTER TABLE public.follow_up_notes
        ADD CONSTRAINT follow_up_notes_outcome_check
        CHECK (
            outcome IS NULL
            OR outcome IN ('reached', 'no_answer', 'message_left', 'callback_requested', 'not_interested', 'other')
        );
    END IF;
END;
$migration$;

CREATE INDEX IF NOT EXISTS idx_follow_up_notes_first_timer_created_at
    ON public.follow_up_notes (first_timer_id, created_at, id);

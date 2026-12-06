CREATE OR REPLACE FUNCTION public.mark_first_timer_followed_with_interaction(
    p_first_timer_id UUID,
    p_user_id UUID,
    p_follow_up_status TEXT,
    p_note TEXT,
    p_contact_method TEXT,
    p_outcome TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
    updated_submission public.first_timers%ROWTYPE;
    inserted_note public.follow_up_notes%ROWTYPE;
BEGIN
    IF p_follow_up_status IS NULL OR p_follow_up_status NOT IN ('contacted', 'integrated') THEN
        RAISE EXCEPTION 'A followed status is required.';
    END IF;

    IF p_note IS NULL OR btrim(p_note) = '' OR length(btrim(p_note)) > 2000 THEN
        RAISE EXCEPTION 'A non-empty follow-up note of at most 2000 characters is required.';
    END IF;

    IF p_contact_method IS NULL
        OR p_contact_method NOT IN ('phone', 'whatsapp', 'in_person', 'email')
    THEN
        RAISE EXCEPTION 'A valid contact method is required.';
    END IF;

    IF p_outcome IS NULL
        OR p_outcome NOT IN ('reached', 'no_answer', 'message_left', 'callback_requested', 'not_interested', 'other')
    THEN
        RAISE EXCEPTION 'A valid contact outcome is required.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.users AS users
        WHERE users.id = p_user_id
          AND users.role = 'team_member'
          AND users.is_active
    ) THEN
        RETURN NULL;
    END IF;

    UPDATE public.first_timers AS first_timers
    SET
        follow_up_status = p_follow_up_status::public.follow_up_status_type,
        updated_at = CURRENT_TIMESTAMP
    WHERE first_timers.id = p_first_timer_id
      AND first_timers.assigned_to = p_user_id
    RETURNING first_timers.* INTO updated_submission;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.follow_up_notes (
        first_timer_id,
        user_id,
        note,
        contact_method,
        outcome
    )
    VALUES (
        p_first_timer_id,
        p_user_id,
        btrim(p_note),
        p_contact_method,
        p_outcome
    )
    RETURNING * INTO inserted_note;

    RETURN jsonb_build_object(
        'submission', to_jsonb(updated_submission),
        'interaction', to_jsonb(inserted_note)
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.mark_first_timer_followed_with_interaction(UUID, UUID, TEXT, TEXT, TEXT, TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_first_timer_followed_with_interaction(UUID, UUID, TEXT, TEXT, TEXT, TEXT)
TO service_role;

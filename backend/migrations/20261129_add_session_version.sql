ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0
CHECK (session_version >= 0);

CREATE OR REPLACE FUNCTION public.bump_user_session_version()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
      OR NEW.is_active IS DISTINCT FROM OLD.is_active
      OR NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN
    NEW.session_version := OLD.session_version + 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS users_bump_session_version ON public.users;
CREATE TRIGGER users_bump_session_version
BEFORE UPDATE OF role, is_active, password_hash ON public.users
FOR EACH ROW
EXECUTE FUNCTION public.bump_user_session_version();

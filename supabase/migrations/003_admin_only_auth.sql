-- Enforce administrator-only profiles for existing and future deployments.
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
DELETE FROM public.profiles WHERE role <> 'admin';
ALTER TABLE public.profiles ALTER COLUMN role SET DEFAULT 'admin';
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_role_check CHECK (role = 'admin');

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    );
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, name, email, role, specialty, avatar_url)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        NEW.email,
        'admin',
        COALESCE(NEW.raw_user_meta_data->>'specialty', 'Administração & Financeiro'),
        NEW.raw_user_meta_data->>'avatar_url'
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        updated_at = NOW();

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Bucket público de fotos de perfil dos administradores (Storage + RLS)

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'avatars',
    'avatars',
    TRUE,
    2097152,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS avatars_public_select ON storage.objects;
CREATE POLICY avatars_public_select ON storage.objects
    FOR SELECT
    TO anon, authenticated
    USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS avatars_admin_insert ON storage.objects;
CREATE POLICY avatars_admin_insert ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'avatars'
        AND public.is_admin()
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS avatars_admin_update ON storage.objects;
CREATE POLICY avatars_admin_update ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'avatars'
        AND public.is_admin()
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        bucket_id = 'avatars'
        AND public.is_admin()
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS avatars_admin_delete ON storage.objects;
CREATE POLICY avatars_admin_delete ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'avatars'
        AND public.is_admin()
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

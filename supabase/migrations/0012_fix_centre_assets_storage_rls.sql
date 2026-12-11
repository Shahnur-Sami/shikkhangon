-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) - Multi-Tenant Coaching Centre SaaS Platform
-- Migration 0012: Fix centre-assets Storage RLS Name Qualification
-- Description: Migration 0010 Section 12e referenced unqualified `name` inside
--   EXISTS subqueries joining `public.coaching_centres c`. Because
--   `coaching_centres` also has a `name` column, PostgreSQL resolved
--   `storage.foldername(name)` to `c.name` instead of `storage.objects.name`,
--   causing try_parse_uuid(...) to return NULL and blocking all centre-assets
--   INSERT, UPDATE, and DELETE operations.
--   This migration drops and recreates those three policies with explicit
--   `objects.name` qualification while preserving all existing security checks.
-- Dependencies: Requires Migrations 0001-0011.
-- ============================================================================

DROP POLICY IF EXISTS "Centre admins upload own centre assets" ON storage.objects;
DROP POLICY IF EXISTS "Centre admins upload centre assets" ON storage.objects;
CREATE POLICY "Centre admins upload own centre assets"
  ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'centre-assets'
    AND (storage.foldername(objects.name))[2] = 'assets'
    AND EXISTS (
      SELECT 1
      FROM public.coaching_centres c
      JOIN public.centre_memberships cm ON cm.centre_id = c.id
      WHERE c.id = public.try_parse_uuid((storage.foldername(objects.name))[1])
        AND c.status IN ('pending_approval', 'active')
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Centre admins update centre assets" ON storage.objects;
CREATE POLICY "Centre admins update centre assets"
  ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'centre-assets'
    AND (storage.foldername(objects.name))[2] = 'assets'
    AND EXISTS (
      SELECT 1
      FROM public.coaching_centres c
      JOIN public.centre_memberships cm ON cm.centre_id = c.id
      WHERE c.id = public.try_parse_uuid((storage.foldername(objects.name))[1])
        AND c.status IN ('pending_approval', 'active')
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  )
  WITH CHECK (
    bucket_id = 'centre-assets'
    AND (storage.foldername(objects.name))[2] = 'assets'
    AND EXISTS (
      SELECT 1
      FROM public.coaching_centres c
      JOIN public.centre_memberships cm ON cm.centre_id = c.id
      WHERE c.id = public.try_parse_uuid((storage.foldername(objects.name))[1])
        AND c.status IN ('pending_approval', 'active')
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  );

DROP POLICY IF EXISTS "Centre admins delete own centre assets" ON storage.objects;
DROP POLICY IF EXISTS "Centre admins delete centre assets" ON storage.objects;
CREATE POLICY "Centre admins delete own centre assets"
  ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'centre-assets'
    AND (storage.foldername(objects.name))[2] = 'assets'
    AND EXISTS (
      SELECT 1
      FROM public.coaching_centres c
      JOIN public.centre_memberships cm ON cm.centre_id = c.id
      WHERE c.id = public.try_parse_uuid((storage.foldername(objects.name))[1])
        AND c.status IN ('pending_approval', 'active')
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  );

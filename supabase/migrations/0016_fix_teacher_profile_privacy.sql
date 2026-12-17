-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Migration 0016
-- Fix HIGH-01: Restrict public.teacher_profiles Private PII Visibility
-- ============================================================================
-- Security Issue (HIGH-01):
--   Migration 0005 created the permissive SELECT policy:
--     "Centre members view active teacher profiles"
--   which allowed any active member of an active coaching centre (including
--   students and fellow teachers) to SELECT all rows where is_active = TRUE
--   and all columns of public.teacher_profiles — exposing private teacher
--   phone numbers, email addresses, user_id, membership_id, and cards marked
--   is_public = FALSE directly through PostgREST.
--
-- Remediation:
--   1. Drop the overly broad "Centre members view active teacher profiles"
--      SELECT policy on public.teacher_profiles.
--   2. Create a narrow replacement policy "Teachers view own teacher profile"
--      for authenticated users so a teacher can SELECT only their own linked
--      profile while holding an active 'teacher' membership in an active
--      centre (and validating membership_id consistency when present).
--   3. Preserve the existing "Centre admins manage teacher profiles" policy
--      (Migration 0005) unchanged for Centre Admins and Platform Super Admins.
--   4. Preserve public.public_centre_teachers (Migration 0008) unchanged as the
--      safe public/student faculty card view (excludes email, phone, user_id,
--      membership_id, and enforces c.status = 'active', tp.is_active = TRUE,
--      tp.is_public = TRUE).
--
-- Effective Access Model on public.teacher_profiles:
--   - anon:              Denied (no table grants; uses public_centre_teachers).
--   - student:           0 rows on direct SELECT; INSERT/UPDATE/DELETE denied
--                        (uses public_centre_teachers for public faculty info).
--   - teacher:           SELECT own profile row only within active centre &
--                        active 'teacher' membership; no peer PII; writes denied.
--   - centre_admin:      Full SELECT/INSERT/UPDATE/DELETE within own active
--                        centre via "Centre admins manage teacher profiles".
--   - super_admin:       Full global access via is_super_admin() inside
--                        "Centre admins manage teacher profiles".
--
-- Dependencies: Requires Migrations 0001-0015.
-- ============================================================================

DROP POLICY IF EXISTS "Centre members view active teacher profiles"
  ON public.teacher_profiles;

DROP POLICY IF EXISTS "Teachers view own teacher profile"
  ON public.teacher_profiles;

CREATE POLICY "Teachers view own teacher profile"
  ON public.teacher_profiles
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    AND public.has_centre_role(centre_id, ARRAY['teacher'])
    AND (
      membership_id IS NULL
      OR EXISTS (
        SELECT 1
        FROM public.centre_memberships cm
        WHERE cm.id = teacher_profiles.membership_id
          AND cm.centre_id = teacher_profiles.centre_id
          AND cm.user_id = auth.uid()
          AND cm.role = 'teacher'
          AND cm.status = 'active'
      )
    )
  );

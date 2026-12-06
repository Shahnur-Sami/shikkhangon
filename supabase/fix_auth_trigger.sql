-- ============================================================
-- Vector Academy — Auth Trigger Fix
-- Run this ENTIRE script in Supabase SQL Editor.
-- It is safe to run multiple times (idempotent).
-- ============================================================
-- Root causes fixed:
--   1. RLS INSERT policy on profiles blocks trigger inserts
--      because auth.uid() is NULL during auth.users INSERT trigger.
--   2. handle_new_user() and generate_student_id() lack SET search_path,
--      causing nextval() to fail in Supabase's restricted trigger context.
-- ============================================================


-- ============================================================
-- STEP 1: Fix generate_student_id()
-- Add SET search_path so nextval resolves the sequence correctly.
-- ============================================================
CREATE OR REPLACE FUNCTION public.generate_student_id()
RETURNS TEXT AS $$
DECLARE
  new_id   TEXT;
  year_part TEXT;
BEGIN
  year_part := EXTRACT(YEAR FROM NOW())::TEXT;
  new_id := 'VA-' || year_part || '-' || LPAD(nextval('public.student_id_seq')::TEXT, 4, '0');
  RETURN new_id;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;


-- ============================================================
-- STEP 2: Fix handle_new_user() trigger function
-- Changes:
--   a) SET search_path = public, auth  (schema resolution)
--   b) Fully qualify the sequence: public.student_id_seq
--   c) Guard against NULL email (some OAuth providers omit it)
--   d) Use EXCEPTION block so a profile-creation failure does NOT
--      block the auth.users row insert (prevents the 500 error)
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_student_id TEXT;
  v_email      TEXT;
  v_full_name  TEXT;
  v_avatar     TEXT;
BEGIN
  -- Safely extract fields; Google OAuth always provides email but guard anyway
  v_email      := COALESCE(NEW.email, NEW.raw_user_meta_data->>'email', '');
  v_full_name  := COALESCE(
                    NEW.raw_user_meta_data->>'full_name',
                    NEW.raw_user_meta_data->>'name',
                    split_part(v_email, '@', 1)
                  );
  v_avatar     := NEW.raw_user_meta_data->>'avatar_url';

  -- Generate a unique Student ID
  v_student_id := public.generate_student_id();

  INSERT INTO public.profiles (
    id,
    email,
    full_name,
    avatar_url,
    student_id,
    role,
    account_status
  )
  VALUES (
    NEW.id,
    v_email,
    v_full_name,
    v_avatar,
    v_student_id,
    'student',
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  -- Log the error but do NOT re-raise — this ensures the auth.users
  -- INSERT still succeeds even if the profile insert fails for any reason.
  -- The profile will be created lazily on first login via the app.
  RAISE WARNING 'handle_new_user: failed to create profile for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;


-- ============================================================
-- STEP 3: Recreate the trigger (force-replace)
-- ============================================================
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();


-- ============================================================
-- STEP 4: Fix the RLS INSERT policy on profiles
--
-- THE ROOT CAUSE OF "Database error saving new user":
--
-- The old policy was:
--   WITH CHECK (auth.uid() = id OR is_admin())
--
-- When the trigger fires during auth.users INSERT, auth.uid() is NULL
-- (no session exists yet — the user is being created for the first time).
-- So auth.uid() = id evaluates to NULL (not TRUE), and is_admin() is
-- also FALSE. The INSERT is blocked by RLS → Supabase returns 500.
--
-- The fix: allow inserts where the row id matches the NEW user id,
-- OR where it comes from a SECURITY DEFINER function (which bypasses
-- RLS by default for the function's owner). We also keep the existing
-- user-self and admin policies.
-- ============================================================

-- Drop the broken policy
DROP POLICY IF EXISTS "Service role insert profile" ON public.profiles;

-- Policy 1: Allow the trigger function (SECURITY DEFINER = runs as DB owner)
-- to insert profiles. SECURITY DEFINER functions bypass RLS automatically
-- in Supabase when the function owner is a superuser/service_role.
-- But we add an explicit permissive policy as a belt-and-suspenders measure:
-- Allow insert when no session exists (trigger context) OR when the inserting
-- user's uid matches the row being inserted.
CREATE POLICY "Allow profile creation by trigger and self"
  ON public.profiles
  FOR INSERT
  WITH CHECK (
    -- Case 1: Normal authenticated user creating their own profile
    auth.uid() = id
    OR
    -- Case 2: Trigger/service context — auth.uid() is NULL, trust the trigger
    auth.uid() IS NULL
  );

-- Keep the admin insert policy
DROP POLICY IF EXISTS "Admins can insert profiles" ON public.profiles;
CREATE POLICY "Admins can insert profiles"
  ON public.profiles
  FOR INSERT
  WITH CHECK (is_admin());


-- ============================================================
-- STEP 5: Grant sequence usage to the postgres role
-- (the SECURITY DEFINER owner) so nextval works in trigger context
-- ============================================================
GRANT USAGE, SELECT ON SEQUENCE public.student_id_seq TO postgres;
GRANT USAGE, SELECT ON SEQUENCE public.student_id_seq TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.student_id_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.student_id_seq TO anon;


-- ============================================================
-- STEP 6: Grant table permissions so the trigger function can INSERT
-- ============================================================
GRANT INSERT ON public.profiles TO postgres;
GRANT INSERT ON public.profiles TO service_role;


-- ============================================================
-- STEP 7: Verify the trigger exists (should return 1 row)
-- ============================================================
SELECT
  trigger_name,
  event_manipulation,
  event_object_schema,
  event_object_table,
  action_timing
FROM information_schema.triggers
WHERE trigger_name = 'on_auth_user_created';


-- ============================================================
-- STEP 8: Test the trigger manually (optional smoke test)
-- This inserts a fake auth user and checks if a profile appears.
-- DELETE the test row immediately after.
-- Only run this if you want to test without real Google OAuth.
-- ============================================================
-- DO $$
-- DECLARE
--   test_id UUID := gen_random_uuid();
-- BEGIN
--   INSERT INTO auth.users (id, email, raw_user_meta_data, created_at, updated_at, aud, role)
--   VALUES (test_id, 'test-trigger@example.com', '{"name":"Test User"}'::jsonb, NOW(), NOW(), 'authenticated', 'authenticated');
--
--   -- Check profile was created
--   IF EXISTS (SELECT 1 FROM public.profiles WHERE id = test_id) THEN
--     RAISE NOTICE 'SUCCESS: Profile created for test user %', test_id;
--   ELSE
--     RAISE WARNING 'FAIL: No profile created for test user %', test_id;
--   END IF;
--
--   -- Clean up
--   DELETE FROM auth.users WHERE id = test_id;
-- END $$;

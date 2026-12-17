-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Migration 0015
-- Fix Anonymous Public Read Policies for subscription_plans & platform_settings
-- ============================================================================
-- Root Cause:
--   Migration 0004 intentionally revoked EXECUTE on public.is_super_admin()
--   from PUBLIC and anon, granting EXECUTE only to authenticated.
--   Migration 0005 created two unscoped SELECT policies (applying to PUBLIC)
--   that referenced public.is_super_admin():
--     - "Anyone can view active plans" on public.subscription_plans
--     - "Anyone can read public platform settings" on public.platform_settings
--   When anon queried subscription_plans, PostgreSQL aborted with:
--     ERROR 42501: permission denied for function is_super_admin
--
-- Fix:
--   Split each SELECT policy into explicit anon (no is_super_admin() call)
--   and authenticated policies while preserving existing Super Admin management
--   policies and keeping public.is_super_admin() revoked from PUBLIC and anon.
-- ============================================================================

-- 1. public.subscription_plans
DROP POLICY IF EXISTS "Anyone can view active plans" ON public.subscription_plans;
DROP POLICY IF EXISTS "Anon can view active plans" ON public.subscription_plans;
DROP POLICY IF EXISTS "Authenticated users can view active plans" ON public.subscription_plans;

CREATE POLICY "Anon can view active plans"
  ON public.subscription_plans
  FOR SELECT
  TO anon
  USING (is_active = TRUE);

CREATE POLICY "Authenticated users can view active plans"
  ON public.subscription_plans
  FOR SELECT
  TO authenticated
  USING (is_active = TRUE OR public.is_super_admin());

-- 2. public.platform_settings
DROP POLICY IF EXISTS "Anyone can read public platform settings" ON public.platform_settings;
DROP POLICY IF EXISTS "Anon can read public platform settings" ON public.platform_settings;
DROP POLICY IF EXISTS "Authenticated users read public platform settings" ON public.platform_settings;

CREATE POLICY "Anon can read public platform settings"
  ON public.platform_settings
  FOR SELECT
  TO anon
  USING (is_public = TRUE);

CREATE POLICY "Authenticated users read public platform settings"
  ON public.platform_settings
  FOR SELECT
  TO authenticated
  USING (is_public = TRUE OR public.is_super_admin());

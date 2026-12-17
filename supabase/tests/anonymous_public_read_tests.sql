-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Migration 0015 Anonymous Public Read Regression Tests
-- ============================================================================
-- Verifies that anonymous and authenticated users can safely read active
-- subscription_plans and public platform_settings without granting EXECUTE on
-- public.is_super_admin() to PUBLIC or anon, while preserving Super Admin
-- access to inactive plans, private settings, and management policies.
--
-- Run after applying migrations 0001..0015. All fixtures and mutations occur
-- inside a single transaction rolled back unconditionally via ROLLBACK.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_super_admin              UUID := '99990000-0000-0000-0000-000000000001';
  v_regular_user             UUID := '99990000-0000-0000-0000-000000000002';

  v_expected_active_plans    INTEGER;
  v_expected_inactive_plans  INTEGER;
  v_expected_public_settings INTEGER;
  v_expected_priv_settings   INTEGER;

  v_count                    INTEGER;
  v_dummy_bool               BOOLEAN;
  v_failed                   BOOLEAN;
BEGIN
  -- --------------------------------------------------------------------------
  -- 0. Verify schema & privilege prerequisites (0004 + 0015)
  -- --------------------------------------------------------------------------
  IF has_function_privilege('anon', 'public.is_super_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'CHECK 0a FAILED: anon must NOT have EXECUTE on public.is_super_admin()';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'is_super_admin'
    AND p.pronargs = 0
    AND (
      p.proacl IS NULL
      OR EXISTS (
        SELECT 1
        FROM aclexplode(p.proacl) a
        WHERE a.grantee = 0
          AND a.privilege_type = 'EXECUTE'
      )
    );

  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 0b FAILED: PUBLIC must NOT have EXECUTE on public.is_super_admin()';
  END IF;

  IF NOT has_function_privilege('authenticated', 'public.is_super_admin()', 'EXECUTE') THEN
    RAISE EXCEPTION 'CHECK 0c FAILED: authenticated must have EXECUTE on public.is_super_admin()';
  END IF;

  -- Confirm legacy unscoped policies were replaced
  SELECT COUNT(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND (
      (tablename = 'subscription_plans' AND policyname = 'Anyone can view active plans')
      OR (tablename = 'platform_settings' AND policyname = 'Anyone can read public platform settings')
    );
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 0d FAILED: Legacy unscoped public SELECT policies still exist (%)', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- 1. Seed isolated temporary fixtures (rolled back at transaction end)
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);

  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at, aud, role)
  VALUES
    (v_super_admin,  'm15_sa@test.local',   NOW(), '{"name":"M15 Super Admin"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_regular_user, 'm15_user@test.local', NOW(), '{"name":"M15 Regular User"}'::jsonb, NOW(), NOW(), 'authenticated', 'authenticated');

  UPDATE public.profiles
  SET platform_role = 'super_admin'
  WHERE id = v_super_admin;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CHECK 1z FAILED: Expected profile row for Super Admin fixture %', v_super_admin;
  END IF;

  -- Ensure at least one inactive plan exists during this transaction
  UPDATE public.subscription_plans
  SET is_active = FALSE
  WHERE code = 'business';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CHECK 1a FAILED: Expected seeded business plan in public.subscription_plans';
  END IF;

  -- Seed one public and one private temporary platform setting
  INSERT INTO public.platform_settings (key, value_json, description, is_public)
  VALUES
    ('test_0015_public_setting',  '{"banner": "Shikkhangon"}'::jsonb, 'Temp public setting',  TRUE),
    ('test_0015_private_setting', '{"internal_flag": true}'::jsonb,   'Temp private setting', FALSE);

  SELECT COUNT(*) INTO v_expected_active_plans   FROM public.subscription_plans WHERE is_active = TRUE;
  SELECT COUNT(*) INTO v_expected_inactive_plans FROM public.subscription_plans WHERE is_active = FALSE;
  SELECT COUNT(*) INTO v_expected_public_settings FROM public.platform_settings WHERE is_public = TRUE;
  SELECT COUNT(*) INTO v_expected_priv_settings   FROM public.platform_settings WHERE is_public = FALSE;

  IF v_expected_active_plans < 2 OR v_expected_inactive_plans < 1 THEN
    RAISE EXCEPTION 'CHECK 1b FAILED: Unexpected plan counts (active=%, inactive=%)',
      v_expected_active_plans, v_expected_inactive_plans;
  END IF;

  IF v_expected_public_settings < 1 OR v_expected_priv_settings < 1 THEN
    RAISE EXCEPTION 'CHECK 1c FAILED: Unexpected platform_settings counts (public=%, private=%)',
      v_expected_public_settings, v_expected_priv_settings;
  END IF;

  -- --------------------------------------------------------------------------
  -- 2. Anonymous role (SET LOCAL ROLE anon, cleared JWT claims)
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  SET LOCAL ROLE anon;

  -- 2a. Anon reads active subscription plans without error 42501
  SELECT COUNT(*) INTO v_count
  FROM public.subscription_plans
  WHERE is_active = TRUE;
  IF v_count <> v_expected_active_plans THEN
    RAISE EXCEPTION 'CHECK 2a FAILED: anon expected % active plans, got %', v_expected_active_plans, v_count;
  END IF;

  -- 2b. Unfiltered anon query sees only active plans, zero inactive plans
  SELECT COUNT(*) INTO v_count
  FROM public.subscription_plans;
  IF v_count <> v_expected_active_plans THEN
    RAISE EXCEPTION 'CHECK 2b FAILED: anon unfiltered subscription_plans expected %, got %', v_expected_active_plans, v_count;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.subscription_plans
  WHERE is_active = FALSE OR code = 'business';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 2c FAILED: anon saw % inactive plan(s)', v_count;
  END IF;

  -- 2d. Anon reads public platform settings without error 42501
  SELECT COUNT(*) INTO v_count
  FROM public.platform_settings;
  IF v_count <> v_expected_public_settings THEN
    RAISE EXCEPTION 'CHECK 2d FAILED: anon platform_settings expected %, got %', v_expected_public_settings, v_count;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.platform_settings
  WHERE key = 'test_0015_public_setting';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 2e FAILED: anon could not read public setting (%)', v_count;
  END IF;

  -- 2f. Anon cannot read private platform settings
  SELECT COUNT(*) INTO v_count
  FROM public.platform_settings
  WHERE is_public = FALSE OR key = 'test_0015_private_setting';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 2f FAILED: anon saw % private platform setting(s)', v_count;
  END IF;

  -- 2g. Anon still cannot execute public.is_super_admin() directly
  v_failed := FALSE;
  BEGIN
    SELECT public.is_super_admin() INTO v_dummy_bool;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 2g FAILED: anon executed public.is_super_admin() directly';
  END IF;

  -- --------------------------------------------------------------------------
  -- 3. Authenticated non-super-admin (regular user)
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_regular_user::text, 'role', 'authenticated', 'email', 'm15_user@test.local')::text,
    true
  );
  SET LOCAL ROLE authenticated;

  -- 3a. Sees only active plans
  SELECT COUNT(*) INTO v_count FROM public.subscription_plans;
  IF v_count <> v_expected_active_plans THEN
    RAISE EXCEPTION 'CHECK 3a FAILED: authenticated user expected % active plans, got %', v_expected_active_plans, v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.subscription_plans WHERE is_active = FALSE;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3b FAILED: authenticated user saw % inactive plan(s)', v_count;
  END IF;

  -- 3c. Sees only public platform settings
  SELECT COUNT(*) INTO v_count FROM public.platform_settings;
  IF v_count <> v_expected_public_settings THEN
    RAISE EXCEPTION 'CHECK 3c FAILED: authenticated user expected % public settings, got %', v_expected_public_settings, v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.platform_settings WHERE is_public = FALSE;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3d FAILED: authenticated user saw % private setting(s)', v_count;
  END IF;

  -- 3e. Non-super-admin cannot insert or mutate plans/settings
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.platform_settings (key, value_json, is_public)
    VALUES ('test_0015_forged', 'true'::jsonb, TRUE);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 3e FAILED: non-super-admin inserted into platform_settings';
  END IF;

  UPDATE public.subscription_plans
  SET description_en = 'tampered'
  WHERE code = 'starter';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3f FAILED: non-super-admin updated % subscription_plans row(s)', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- 4. Authenticated Super Admin (read + management policies)
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_super_admin::text, 'role', 'authenticated', 'email', 'm15_sa@test.local')::text,
    true
  );
  SET LOCAL ROLE authenticated;

  -- 4a. Retains SELECT on both active and inactive plans
  SELECT COUNT(*) INTO v_count FROM public.subscription_plans;
  IF v_count <> (v_expected_active_plans + v_expected_inactive_plans) THEN
    RAISE EXCEPTION 'CHECK 4a FAILED: super admin expected % total plans, got %',
      (v_expected_active_plans + v_expected_inactive_plans), v_count;
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.subscription_plans WHERE code = 'business' AND is_active = FALSE;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4b FAILED: super admin could not view inactive business plan';
  END IF;

  -- 4c. Retains SELECT on both public and private platform_settings
  SELECT COUNT(*) INTO v_count FROM public.platform_settings;
  IF v_count <> (v_expected_public_settings + v_expected_priv_settings) THEN
    RAISE EXCEPTION 'CHECK 4c FAILED: super admin expected % total settings, got %',
      (v_expected_public_settings + v_expected_priv_settings), v_count;
  END IF;

  -- 4d. Existing Super Admin management policies remain effective
  UPDATE public.subscription_plans
  SET is_active = TRUE
  WHERE code = 'business';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4d FAILED: super admin could not update subscription_plans (rows=%)', v_count;
  END IF;

  INSERT INTO public.platform_settings (key, value_json, description, is_public)
  VALUES ('test_0015_sa_managed', '{"v":1}'::jsonb, 'SA managed setting', FALSE);

  UPDATE public.platform_settings
  SET value_json = '{"v":2}'::jsonb
  WHERE key = 'test_0015_sa_managed';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4e FAILED: super admin could not update platform_settings (rows=%)', v_count;
  END IF;

  DELETE FROM public.platform_settings
  WHERE key = 'test_0015_sa_managed';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4f FAILED: super admin could not delete platform_settings (rows=%)', v_count;
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'ALL MIGRATION 0015 ANONYMOUS PUBLIC READ TESTS PASSED';
END $$;

ROLLBACK;

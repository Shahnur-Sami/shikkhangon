-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 2 Additive Migration 0007
-- Optional Centre Registration Metadata Fields
-- ============================================================================
-- Preserves all Phase 1 (0001..0006) tables, RLS policies, and functions.
-- Adds owner_name, website_url, and expected_student_count to coaching_centres
-- and extends register_coaching_centre() with optional defaulted parameters.
-- ============================================================================

ALTER TABLE public.coaching_centres
  ADD COLUMN IF NOT EXISTS owner_name TEXT,
  ADD COLUMN IF NOT EXISTS website_url TEXT,
  ADD COLUMN IF NOT EXISTS expected_student_count INTEGER CHECK (
    expected_student_count IS NULL OR expected_student_count >= 0
  );

CREATE OR REPLACE FUNCTION public.register_coaching_centre(
  p_name                   TEXT,
  p_slug                   TEXT,
  p_name_bn                TEXT DEFAULT NULL,
  p_phone                  TEXT DEFAULT NULL,
  p_email                  TEXT DEFAULT NULL,
  p_district               TEXT DEFAULT NULL,
  p_address_bn             TEXT DEFAULT NULL,
  p_centre_type            TEXT DEFAULT 'academic',
  p_plan_code              TEXT DEFAULT 'starter',
  p_owner_name             TEXT DEFAULT NULL,
  p_website_url            TEXT DEFAULT NULL,
  p_expected_student_count INTEGER DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_user_id         UUID := auth.uid();
  v_clean_name      TEXT;
  v_clean_slug      TEXT;
  v_plan_id         UUID;
  v_trial_days      INTEGER;
  v_centre_id       UUID;
  v_membership_id   UUID;
  v_subscription_id UUID;
  v_reserved_slugs  TEXT[] := ARRAY[
    'admin', 'super-admin', 'login', 'register', 'register-centre', 'onboarding',
    'select-centre', 'pricing', 'support', 'api', 'auth', 'c', 'shikkhangon'
  ];
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to register a coaching centre' USING ERRCODE = '42501';
  END IF;

  v_clean_name := btrim(COALESCE(p_name, ''));
  IF char_length(v_clean_name) < 2 THEN
    RAISE EXCEPTION 'Centre name must be at least 2 characters' USING ERRCODE = '22023';
  END IF;

  v_clean_slug := lower(btrim(COALESCE(p_slug, '')));
  IF v_clean_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' OR char_length(v_clean_slug) < 3 OR char_length(v_clean_slug) > 64 THEN
    RAISE EXCEPTION 'Slug must be 3-64 lowercase alphanumeric characters or hyphens' USING ERRCODE = '22023';
  END IF;

  IF v_clean_slug = ANY(v_reserved_slugs) THEN
    RAISE EXCEPTION 'This slug is reserved by the platform' USING ERRCODE = '22023';
  END IF;

  IF p_centre_type NOT IN ('academic', 'admission', 'online', 'general') THEN
    RAISE EXCEPTION 'Invalid centre_type' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.coaching_centres
    WHERE created_by = v_user_id AND status = 'pending_approval'
  ) THEN
    RAISE EXCEPTION 'You already have a coaching centre pending Super Admin approval' USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (SELECT 1 FROM public.coaching_centres WHERE slug = v_clean_slug) THEN
    RAISE EXCEPTION 'Centre slug "%" is already taken', v_clean_slug USING ERRCODE = '23505';
  END IF;

  SELECT id, trial_days
  INTO v_plan_id, v_trial_days
  FROM public.subscription_plans
  WHERE code = COALESCE(NULLIF(btrim(p_plan_code), ''), 'starter')
    AND is_active = TRUE
  LIMIT 1;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Selected subscription plan is unavailable' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);

  INSERT INTO public.coaching_centres (
    name, name_bn, slug, phone_1, email, district, address_bn,
    centre_type, owner_name, website_url, expected_student_count,
    status, onboarding_completed, created_by
  )
  VALUES (
    v_clean_name,
    NULLIF(btrim(COALESCE(p_name_bn, '')), ''),
    v_clean_slug,
    NULLIF(btrim(COALESCE(p_phone, '')), ''),
    NULLIF(btrim(COALESCE(p_email, '')), ''),
    NULLIF(btrim(COALESCE(p_district, '')), ''),
    NULLIF(btrim(COALESCE(p_address_bn, '')), ''),
    p_centre_type,
    NULLIF(btrim(COALESCE(p_owner_name, '')), ''),
    NULLIF(btrim(COALESCE(p_website_url, '')), ''),
    p_expected_student_count,
    'pending_approval',
    FALSE,
    v_user_id
  )
  RETURNING id INTO v_centre_id;

  INSERT INTO public.centre_memberships (centre_id, user_id, role, status)
  VALUES (v_centre_id, v_user_id, 'centre_admin', 'active')
  RETURNING id INTO v_membership_id;

  INSERT INTO public.centre_subscriptions (
    centre_id, plan_id, billing_cycle, status,
    trial_ends_at, current_period_start, current_period_end
  )
  VALUES (
    v_centre_id,
    v_plan_id,
    'monthly',
    'trial',
    NOW() + make_interval(days => v_trial_days),
    NOW(),
    NOW() + make_interval(days => v_trial_days)
  )
  RETURNING id INTO v_subscription_id;

  UPDATE public.profiles
  SET last_centre_id = v_centre_id
  WHERE id = v_user_id;

  INSERT INTO public.audit_logs (centre_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    v_centre_id,
    v_user_id,
    'centre.registered',
    'coaching_centres',
    v_centre_id,
    jsonb_build_object(
      'slug', v_clean_slug,
      'plan_code', p_plan_code,
      'status', 'pending_approval',
      'expected_student_count', p_expected_student_count
    )
  );

  RETURN jsonb_build_object(
    'centre_id', v_centre_id,
    'slug', v_clean_slug,
    'status', 'pending_approval',
    'membership_id', v_membership_id,
    'subscription_id', v_subscription_id
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

REVOKE ALL ON FUNCTION public.register_coaching_centre(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.register_coaching_centre(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER
) TO authenticated;

-- ============================================================================
-- Migration 0014: Post-Audit Security Remediation
-- Shikkhangon (শিক্ষাঙ্গন) Multi-Tenant SaaS Platform
-- ============================================================================
-- Additive security hardening building on migrations 0001-0013 (already applied).
-- Covers:
--   SEC-011: Explicit REVOKE ALL on migration 0008 trigger functions
--   SEC-004: Safe save/restore of shikkhangon.trusted_rpc + atomic partial
--            unique index on pending centre registrations
--   SEC-001: Authoritative auth.users.email & email_confirmed_at verification
--            in accept_centre_invitation()
--   SEC-010: Founder (coaching_centres.created_by) protection in
--            protect_membership_security() across INSERT/UPDATE/DELETE
--   SEC-002: Strict path-segment, traversal, and ownership enforcement for
--            study_materials and assignments
--   SEC-003: MIME metadata allowlists on assignments & assignment-submissions
--            storage buckets
--
-- ============================================================================
-- REQUIRED READ-ONLY PREFLIGHT CHECKS (RUN BEFORE EXECUTING THIS MIGRATION)
-- ============================================================================
-- This migration assumes existing data complies with the new constraints and
-- triggers. It intentionally does NOT auto-delete or rewrite existing rows.
-- Run these read-only queries in the Supabase SQL Editor beforehand:
--
-- 1) Duplicate pending centres per creator (would cause CREATE UNIQUE INDEX
--    uq_coaching_centres_one_pending_per_owner to fail):
--      SELECT created_by, COUNT(*) AS pending_count
--      FROM public.coaching_centres
--      WHERE status = 'pending_approval' AND created_by IS NOT NULL
--      GROUP BY created_by
--      HAVING COUNT(*) > 1;
--
-- 2) Malformed study_materials.file_path values (not matching exact 4 segments
--    {centre_id}/materials/{canonical_uuid}/{filename}, containing '\',
--    empty/dot segments or control characters, or mismatched against non-NULL
--    uploaded_by):
--      SELECT id, centre_id, uploaded_by, file_path
--      FROM public.study_materials
--      WHERE file_path IS NULL
--         OR btrim(file_path) = ''
--         OR position(chr(92) IN file_path) > 0
--         OR file_path ~ '[[:cntrl:]]'
--         OR array_length(string_to_array(file_path, '/'), 1) IS DISTINCT FROM 4
--         OR '' = ANY(string_to_array(file_path, '/'))
--         OR '.' = ANY(string_to_array(file_path, '/'))
--         OR '..' = ANY(string_to_array(file_path, '/'))
--         OR (string_to_array(file_path, '/'))[1] <> centre_id::TEXT
--         OR (string_to_array(file_path, '/'))[2] <> 'materials'
--         OR public.try_parse_uuid((string_to_array(file_path, '/'))[3]) IS NULL
--         OR public.try_parse_uuid((string_to_array(file_path, '/'))[3])::TEXT
--              <> (string_to_array(file_path, '/'))[3]
--         OR btrim((string_to_array(file_path, '/'))[4]) = ''
--         OR (
--              uploaded_by IS NOT NULL
--              AND (string_to_array(file_path, '/'))[3] <> uploaded_by::TEXT
--            );
--
-- 3) Malformed assignments.file_path values (non-NULL paths not matching exact
--    3 segments {centre_id}/assignments/{filename}, or containing '\', empty
--    segments, dot segments, or control characters):
--      SELECT id, centre_id, created_by, file_path
--      FROM public.assignments
--      WHERE file_path IS NOT NULL
--        AND (
--          btrim(file_path) = ''
--          OR position(chr(92) IN file_path) > 0
--          OR file_path ~ '[[:cntrl:]]'
--          OR array_length(string_to_array(file_path, '/'), 1) IS DISTINCT FROM 3
--          OR '' = ANY(string_to_array(file_path, '/'))
--          OR '.' = ANY(string_to_array(file_path, '/'))
--          OR '..' = ANY(string_to_array(file_path, '/'))
--          OR (string_to_array(file_path, '/'))[1] <> centre_id::TEXT
--          OR (string_to_array(file_path, '/'))[2] <> 'assignments'
--          OR btrim((string_to_array(file_path, '/'))[3]) = ''
--        );
--
-- 4) Existing cross-creator duplicate assignment file_path references
--    (NULL-aware so NULL + non-NULL created_by counts as a collision):
--      SELECT
--        centre_id,
--        file_path,
--        COUNT(*) AS reference_count,
--        COUNT(DISTINCT created_by) AS distinct_nonnull_creators,
--        BOOL_OR(created_by IS NULL) AS has_null_creator
--      FROM public.assignments
--      WHERE file_path IS NOT NULL
--      GROUP BY centre_id, file_path
--      HAVING COUNT(DISTINCT COALESCE(created_by::TEXT, '<NULL>')) > 1
--          OR (COUNT(*) > 1 AND BOOL_OR(created_by IS NULL));
--
-- LOCKING NOTE:
--   CREATE UNIQUE INDEX below runs inside the migration transaction (CONCURRENTLY
--   cannot run inside a transaction block). PostgreSQL takes a SHARE lock on
--   public.coaching_centres, permitting concurrent SELECTs while briefly
--   blocking concurrent INSERT/UPDATE/DELETE during index build.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- SEC-011: Revoke direct EXECUTE privileges on migration 0008 trigger functions
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.populate_material_uploader_name() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.ensure_student_profile_code() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- SEC-004: Atomic partial unique index & safe trusted_rpc state management
-- ----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS uq_coaching_centres_one_pending_per_owner
  ON public.coaching_centres (created_by)
  WHERE status = 'pending_approval' AND created_by IS NOT NULL;

-- Replace register_coaching_centre() (0007 12-argument signature):
-- - Preserves exact signature, defaults, business logic, SECURITY DEFINER,
--   search_path, and ACLs.
-- - Does NOT enforce auth.users.email_confirmed_at (deferred by design to
--   preserve existing onboarding/test compatibility).
-- - Saves and restores previous shikkhangon.trusted_rpc value across both
--   normal execution and exception paths (centre_subscriptions, profiles,
--   and audit_logs do not consult trusted_rpc and run as table owner).
-- - Translates unique_violation on uq_coaching_centres_one_pending_per_owner
--   into SQLSTATE P0001.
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
  v_user_id          UUID := auth.uid();
  v_clean_name       TEXT;
  v_clean_slug       TEXT;
  v_plan_id          UUID;
  v_trial_days       INTEGER;
  v_centre_id        UUID;
  v_membership_id    UUID;
  v_subscription_id  UUID;
  v_prev_trusted_rpc TEXT := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  v_constraint       TEXT;
  v_reserved_slugs   TEXT[] := ARRAY[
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

  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);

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
EXCEPTION
  WHEN unique_violation THEN
    PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);
    GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
    IF v_constraint = 'uq_coaching_centres_one_pending_per_owner' THEN
      RAISE EXCEPTION 'You already have a coaching centre pending Super Admin approval' USING ERRCODE = 'P0001';
    END IF;
    RAISE;
  WHEN OTHERS THEN
    PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);
    RAISE;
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

-- Replace admin_add_centre_student() (0010 signature) to save/restore
-- shikkhangon.trusted_rpc safely across both normal return and exceptions.
CREATE OR REPLACE FUNCTION public.admin_add_centre_student(
  p_centre_id      UUID,
  p_email          TEXT,
  p_guardian_name  TEXT DEFAULT NULL,
  p_guardian_phone TEXT DEFAULT NULL,
  p_school         TEXT DEFAULT NULL,
  p_class_id       UUID DEFAULT NULL,
  p_batch_id       UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller             UUID := auth.uid();
  v_email              TEXT := LOWER(BTRIM(COALESCE(p_email, '')));
  v_target_user_id     UUID;
  v_existing_role      TEXT;
  v_membership_id      UUID;
  v_student_profile_id UUID;
  v_student_code       TEXT;
  v_invite             JSONB;
  v_prev_trusted_rpc   TEXT := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT public.has_centre_role(p_centre_id, ARRAY['centre_admin']) THEN
    RAISE EXCEPTION 'Permission denied: Centre Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF v_email = '' OR POSITION('@' IN v_email) = 0 THEN
    RAISE EXCEPTION 'Valid student email is required' USING ERRCODE = '22023';
  END IF;

  SELECT p.id
  INTO v_target_user_id
  FROM public.profiles p
  WHERE LOWER(p.email) = v_email
  LIMIT 1;

  IF v_target_user_id IS NULL THEN
    v_invite := public.create_centre_invitation(p_centre_id, v_email, 'student', p_guardian_phone);
    RETURN jsonb_build_object(
      'mode', 'invited',
      'email', v_email,
      'invitation', v_invite
    );
  END IF;

  SELECT cm.id, cm.role
  INTO v_membership_id, v_existing_role
  FROM public.centre_memberships cm
  WHERE cm.centre_id = p_centre_id
    AND cm.user_id = v_target_user_id;

  IF v_membership_id IS NOT NULL AND v_existing_role IN ('centre_admin', 'teacher') THEN
    RAISE EXCEPTION 'User already holds a staff role (%) in this centre', v_existing_role
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);

  IF v_membership_id IS NOT NULL THEN
    UPDATE public.centre_memberships
    SET status = 'active',
        approved_by = COALESCE(approved_by, v_caller),
        approved_at = COALESCE(approved_at, NOW()),
        updated_at = NOW()
    WHERE id = v_membership_id;
  ELSE
    INSERT INTO public.centre_memberships (
      centre_id, user_id, role, status, approved_by, approved_at
    )
    VALUES (
      p_centre_id, v_target_user_id, 'student', 'active', v_caller, NOW()
    )
    RETURNING id INTO v_membership_id;
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);

  SELECT sp.id, sp.student_code
  INTO v_student_profile_id, v_student_code
  FROM public.student_profiles sp
  WHERE sp.centre_id = p_centre_id
    AND sp.membership_id = v_membership_id;

  IF v_student_profile_id IS NULL THEN
    v_student_code := public.generate_centre_student_code(p_centre_id);
    INSERT INTO public.student_profiles (
      centre_id, membership_id, user_id, student_code,
      guardian_name, guardian_phone, school_or_college
    )
    VALUES (
      p_centre_id, v_membership_id, v_target_user_id, v_student_code,
      NULLIF(BTRIM(COALESCE(p_guardian_name, '')), ''),
      NULLIF(BTRIM(COALESCE(p_guardian_phone, '')), ''),
      NULLIF(BTRIM(COALESCE(p_school, '')), '')
    )
    RETURNING id INTO v_student_profile_id;
  ELSE
    UPDATE public.student_profiles
    SET guardian_name = COALESCE(NULLIF(BTRIM(COALESCE(p_guardian_name, '')), ''), guardian_name),
        guardian_phone = COALESCE(NULLIF(BTRIM(COALESCE(p_guardian_phone, '')), ''), guardian_phone),
        school_or_college = COALESCE(NULLIF(BTRIM(COALESCE(p_school, '')), ''), school_or_college),
        updated_at = NOW()
    WHERE id = v_student_profile_id;
  END IF;

  IF p_class_id IS NOT NULL THEN
    INSERT INTO public.student_enrollments (
      centre_id, student_membership_id, class_id, batch_id, status
    )
    VALUES (
      p_centre_id, v_membership_id, p_class_id, p_batch_id, 'active'
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'mode', 'enrolled',
    'membership_id', v_membership_id,
    'student_profile_id', v_student_profile_id,
    'student_code', v_student_code
  );
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_add_centre_student(UUID, TEXT, TEXT, TEXT, TEXT, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_add_centre_student(UUID, TEXT, TEXT, TEXT, TEXT, UUID, UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- SEC-001 (+ SEC-004): Verified email ownership in accept_centre_invitation()
-- - Queries authoritative auth.users.email and auth.users.email_confirmed_at.
-- - Requires email_confirmed_at IS NOT NULL before accepting invitations.
-- - Normalizes comparison with lower(btrim(...)).
-- - Preserves all token hashing, locking, centre status checks, staff-role
--   protections, membership upsert, student profile creation, invitation mark,
--   last_centre_id update, JSON response, and trusted_rpc save/restore.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_centre_invitation(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_user_id                UUID := auth.uid();
  v_user_email             TEXT;
  v_email_confirmed_at     TIMESTAMPTZ;
  v_token_hash             TEXT;
  v_inv                    RECORD;
  v_centre_status          TEXT;
  v_existing_membership_id UUID;
  v_existing_role          TEXT;
  v_membership_id          UUID;
  v_student_code           TEXT;
  v_prev_trusted_rpc       TEXT := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT u.email, u.email_confirmed_at
  INTO v_user_email, v_email_confirmed_at
  FROM auth.users u
  WHERE u.id = v_user_id;

  IF v_email_confirmed_at IS NULL OR NULLIF(btrim(COALESCE(v_user_email, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Verified email address required to accept an invitation' USING ERRCODE = '42501';
  END IF;

  v_token_hash := encode(digest(btrim(COALESCE(p_token, '')), 'sha256'), 'hex');

  SELECT * INTO v_inv
  FROM public.centre_invitations
  WHERE token_hash = v_token_hash
    AND accepted_at IS NULL
    AND expires_at > NOW()
  LIMIT 1
  FOR UPDATE;

  IF v_inv IS NULL THEN
    RAISE EXCEPTION 'Invitation is invalid or expired' USING ERRCODE = 'P0001';
  END IF;

  SELECT c.status INTO v_centre_status
  FROM public.coaching_centres c
  WHERE c.id = v_inv.centre_id;

  IF v_centre_status IS NULL OR v_centre_status NOT IN ('pending_approval', 'active') THEN
    RAISE EXCEPTION 'Target coaching centre is unavailable for invitations' USING ERRCODE = 'P0001';
  END IF;

  IF lower(btrim(v_inv.email)) <> lower(btrim(v_user_email)) THEN
    RAISE EXCEPTION 'Invitation email does not match signed-in account' USING ERRCODE = '42501';
  END IF;

  SELECT cm.id, cm.role
  INTO v_existing_membership_id, v_existing_role
  FROM public.centre_memberships cm
  WHERE cm.centre_id = v_inv.centre_id
    AND cm.user_id = v_user_id;

  IF v_existing_membership_id IS NOT NULL
     AND v_existing_role IN ('centre_admin', 'teacher')
     AND v_inv.role IS DISTINCT FROM v_existing_role THEN
    RAISE EXCEPTION 'Permission denied: cannot overwrite an existing % role with %', v_existing_role, v_inv.role
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);

  INSERT INTO public.centre_memberships (centre_id, user_id, role, status, approved_by, approved_at)
  VALUES (v_inv.centre_id, v_user_id, v_inv.role, 'active', v_inv.invited_by, NOW())
  ON CONFLICT (centre_id, user_id) DO UPDATE
    SET role = EXCLUDED.role,
        status = 'active',
        approved_by = COALESCE(public.centre_memberships.approved_by, EXCLUDED.approved_by),
        approved_at = COALESCE(public.centre_memberships.approved_at, NOW()),
        updated_at = NOW()
  RETURNING id INTO v_membership_id;

  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);

  IF v_inv.role = 'student' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.student_profiles sp
      WHERE sp.centre_id = v_inv.centre_id
        AND sp.user_id = v_user_id
    ) THEN
      v_student_code := public.generate_centre_student_code(v_inv.centre_id);
      INSERT INTO public.student_profiles (centre_id, membership_id, user_id, student_code)
      VALUES (v_inv.centre_id, v_membership_id, v_user_id, v_student_code)
      ON CONFLICT (centre_id, user_id) DO NOTHING;
    END IF;
  END IF;

  UPDATE public.centre_invitations
  SET accepted_at = NOW(),
      accepted_by = v_user_id
  WHERE id = v_inv.id;

  UPDATE public.profiles
  SET last_centre_id = v_inv.centre_id
  WHERE id = v_user_id;

  RETURN jsonb_build_object(
    'centre_id', v_inv.centre_id,
    'membership_id', v_membership_id,
    'role', v_inv.role
  );
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.accept_centre_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_centre_invitation(TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- SEC-010: Founder (coaching_centres.created_by) protection in
--          protect_membership_security() (0004)
-- - Preserves trusted_rpc, is_super_admin(), service_role, centre_admin
--   INSERT/UPDATE authorization, id/centre_id/user_id immutability, and
--   self-role/status lock.
-- - Adds UPDATE and DELETE protection for the centre founder membership and
--   blocks self-deletion by ordinary users/admins.
-- - Expands trigger to BEFORE INSERT OR UPDATE OR DELETE without touching NEW
--   on DELETE paths.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_membership_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_trusted_rpc BOOLEAN := COALESCE(current_setting('shikkhangon.trusted_rpc', true), '') = 'true';
  v_founder_id  UUID;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.role() IS DISTINCT FROM 'service_role'
     AND NOT public.is_super_admin() AND NOT v_trusted_rpc THEN
    IF TG_OP = 'INSERT' THEN
      IF NOT public.has_centre_role(NEW.centre_id, ARRAY['centre_admin']) THEN
        RAISE EXCEPTION 'Permission denied: unauthorized membership creation' USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.id IS DISTINCT FROM OLD.id
         OR NEW.centre_id IS DISTINCT FROM OLD.centre_id
         OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
        RAISE EXCEPTION 'Permission denied: cannot reassign membership centre or user' USING ERRCODE = '42501';
      END IF;
      IF NEW.user_id = auth.uid() AND (
        NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status
      ) THEN
        RAISE EXCEPTION 'Permission denied: cannot modify own role or membership status' USING ERRCODE = '42501';
      END IF;
      IF NOT public.has_centre_role(OLD.centre_id, ARRAY['centre_admin']) THEN
        RAISE EXCEPTION 'Permission denied: only centre admins can modify memberships' USING ERRCODE = '42501';
      END IF;

      SELECT c.created_by INTO v_founder_id
      FROM public.coaching_centres c
      WHERE c.id = OLD.centre_id;

      IF v_founder_id IS NOT NULL
         AND OLD.user_id = v_founder_id
         AND (NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status) THEN
        RAISE EXCEPTION 'Permission denied: cannot modify centre founder role or membership status'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'DELETE' THEN
      IF NOT public.has_centre_role(OLD.centre_id, ARRAY['centre_admin']) THEN
        RAISE EXCEPTION 'Permission denied: only centre admins can delete memberships' USING ERRCODE = '42501';
      END IF;
      IF OLD.user_id = auth.uid() THEN
        RAISE EXCEPTION 'Permission denied: cannot delete own membership' USING ERRCODE = '42501';
      END IF;

      SELECT c.created_by INTO v_founder_id
      FROM public.coaching_centres c
      WHERE c.id = OLD.centre_id;

      IF v_founder_id IS NOT NULL AND OLD.user_id = v_founder_id THEN
        RAISE EXCEPTION 'Permission denied: cannot delete centre founder membership'
          USING ERRCODE = '42501';
      END IF;

      RETURN OLD;
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_membership_security() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_membership_security ON public.centre_memberships;
CREATE TRIGGER trg_protect_membership_security
  BEFORE INSERT OR UPDATE OR DELETE ON public.centre_memberships
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_membership_security();

-- ----------------------------------------------------------------------------
-- SEC-002: File-path & ownership integrity on study_materials and assignments
-- ----------------------------------------------------------------------------

-- study_materials:
-- - Exact 4 segments: {centre_id}/materials/{uploader_uuid}/{filename}
-- - Rejects empty/dot/traversal/extra segments, control chars, backslashes
--   (via chr(92)), and malformed/noncanonical UUIDs.
-- - Uses trigger rather than a CHECK linking uploaded_by to path segment 3
--   so ON DELETE SET NULL on profiles(id) continues to work safely.
-- - Preserves Centre Admin file-replacement workflow by syncing uploaded_by
--   and uploader_name to auth.uid() when an admin replaces file_path using
--   their own storage folder.
CREATE OR REPLACE FUNCTION public.protect_study_material_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_parts    TEXT[];
  v_is_admin BOOLEAN;
BEGIN
  IF NEW.file_path IS NULL
     OR btrim(NEW.file_path) = ''
     OR position(chr(92) IN NEW.file_path) > 0
     OR NEW.file_path ~ '[[:cntrl:]]' THEN
    RAISE EXCEPTION 'Invalid study material file_path' USING ERRCODE = '22023';
  END IF;

  v_parts := string_to_array(NEW.file_path, '/');

  IF array_length(v_parts, 1) IS DISTINCT FROM 4
     OR '' = ANY(v_parts)
     OR '.' = ANY(v_parts)
     OR '..' = ANY(v_parts)
     OR v_parts[1] <> NEW.centre_id::TEXT
     OR v_parts[2] <> 'materials'
     OR public.try_parse_uuid(v_parts[3]) IS NULL
     OR public.try_parse_uuid(v_parts[3])::TEXT <> v_parts[3]
     OR btrim(v_parts[4]) = '' THEN
    RAISE EXCEPTION 'Study material file_path must match {centre_id}/materials/{uploader_uuid}/{file}'
      USING ERRCODE = '22023';
  END IF;

  IF auth.uid() IS NOT NULL AND auth.role() IS DISTINCT FROM 'service_role'
     AND NOT public.is_super_admin() THEN
    v_is_admin := public.has_centre_role(NEW.centre_id, ARRAY['centre_admin']);

    IF TG_OP = 'INSERT' THEN
      IF NEW.uploaded_by IS DISTINCT FROM auth.uid() OR v_parts[3] <> auth.uid()::TEXT THEN
        RAISE EXCEPTION 'Permission denied: uploaded_by and storage path owner must match authenticated uploader'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.id IS DISTINCT FROM OLD.id OR NEW.centre_id IS DISTINCT FROM OLD.centre_id THEN
        RAISE EXCEPTION 'Permission denied: cannot modify immutable study material identifiers'
          USING ERRCODE = '42501';
      END IF;

      IF NOT v_is_admin THEN
        IF NEW.uploaded_by IS DISTINCT FROM OLD.uploaded_by
           OR NEW.uploaded_by IS DISTINCT FROM auth.uid()
           OR v_parts[3] <> auth.uid()::TEXT THEN
          RAISE EXCEPTION 'Permission denied: cannot reassign material uploader or storage owner path'
            USING ERRCODE = '42501';
        END IF;
      ELSE
        IF NEW.file_path IS DISTINCT FROM OLD.file_path THEN
          IF v_parts[3] <> auth.uid()::TEXT THEN
            RAISE EXCEPTION 'Permission denied: replaced material file_path must use active admin storage folder'
              USING ERRCODE = '42501';
          END IF;
          NEW.uploaded_by := auth.uid();
          SELECT COALESCE(p.full_name, p.email) INTO NEW.uploader_name
          FROM public.profiles p
          WHERE p.id = auth.uid();
        ELSIF NEW.uploaded_by IS DISTINCT FROM OLD.uploaded_by THEN
          RAISE EXCEPTION 'Permission denied: cannot reassign material uploaded_by without replacing file'
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_study_material_security() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_study_material_security ON public.study_materials;
CREATE TRIGGER trg_protect_study_material_security
  BEFORE INSERT OR UPDATE ON public.study_materials
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_study_material_security();

-- assignments:
-- - Exact 3 segments when non-NULL: {centre_id}/assignments/{filename}; NULL allowed.
-- - Rejects empty/dot/traversal/extra segments, control chars, and backslashes
--   (via chr(92)).
-- - Preserves 0010 UPDATE immutability (id, centre_id, created_by) and expands
--   enforcement to BEFORE INSERT OR UPDATE.
-- - Blocks ordinary teachers from referencing a file_path already attached to
--   another creator's assignment row.
-- - KNOWN LIMITATION: Because assignment storage paths omit an uploader UUID
--   folder segment ({centre_id}/assignments/{filename}) and this EXISTS check
--   runs under standard transaction isolation without a serialized path claim
--   table, two concurrent same-centre inserts or an unreferenced orphan object
--   are not strictly isolated by uploader at the path layer until migrated to
--   4-segment uploader-scoped paths in a future breaking release.
CREATE OR REPLACE FUNCTION public.protect_assignment_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_parts    TEXT[];
  v_is_admin BOOLEAN;
BEGIN
  IF NEW.file_path IS NOT NULL THEN
    IF btrim(NEW.file_path) = ''
       OR position(chr(92) IN NEW.file_path) > 0
       OR NEW.file_path ~ '[[:cntrl:]]' THEN
      RAISE EXCEPTION 'Invalid assignment file_path' USING ERRCODE = '22023';
    END IF;

    v_parts := string_to_array(NEW.file_path, '/');

    IF array_length(v_parts, 1) IS DISTINCT FROM 3
       OR '' = ANY(v_parts)
       OR '.' = ANY(v_parts)
       OR '..' = ANY(v_parts)
       OR v_parts[1] <> NEW.centre_id::TEXT
       OR v_parts[2] <> 'assignments'
       OR btrim(v_parts[3]) = '' THEN
      RAISE EXCEPTION 'Assignment file_path must match {centre_id}/assignments/{file}'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF auth.uid() IS NOT NULL AND auth.role() IS DISTINCT FROM 'service_role'
     AND NOT public.is_super_admin() THEN
    v_is_admin := public.has_centre_role(NEW.centre_id, ARRAY['centre_admin']);

    IF TG_OP = 'INSERT' THEN
      IF NEW.created_by IS NULL THEN
        NEW.created_by := auth.uid();
      ELSIF NOT v_is_admin AND NEW.created_by IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Permission denied: created_by must match authenticated user'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.id IS DISTINCT FROM OLD.id
         OR NEW.centre_id IS DISTINCT FROM OLD.centre_id
         OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
        RAISE EXCEPTION 'Permission denied: cannot reassign centre_id or created_by on assignment'
          USING ERRCODE = '42501';
      END IF;
    END IF;

    IF NOT v_is_admin AND NEW.file_path IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.file_path IS DISTINCT FROM OLD.file_path) THEN
      IF EXISTS (
        SELECT 1
        FROM public.assignments a
        WHERE a.centre_id = NEW.centre_id
          AND a.file_path = NEW.file_path
          AND a.id IS DISTINCT FROM NEW.id
          AND a.created_by IS DISTINCT FROM auth.uid()
      ) THEN
        RAISE EXCEPTION 'Permission denied: cannot reference another user assignment file_path'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_assignment_security() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_assignment_security ON public.assignments;
CREATE TRIGGER trg_protect_assignment_security
  BEFORE INSERT OR UPDATE ON public.assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_assignment_security();

-- ----------------------------------------------------------------------------
-- SEC-003: Restrict allowed MIME types on assignments and assignment-submissions
-- NOTE: Supabase Storage enforces this allowlist against the client-supplied
-- Content-Type header, not by inspecting binary file contents or magic bytes.
-- ----------------------------------------------------------------------------
UPDATE storage.buckets
SET allowed_mime_types = ARRAY[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'application/zip',
  'application/x-zip-compressed',
  'image/jpeg',
  'image/png',
  'image/webp'
]
WHERE id IN ('assignments', 'assignment-submissions');

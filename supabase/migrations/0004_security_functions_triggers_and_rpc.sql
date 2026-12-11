-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 1 Migration 0004
-- Helper Security Functions, Protection Triggers & Trusted RPCs
-- ============================================================================

-- ============================================================================
-- 1. GENERIC UPDATED_AT TRIGGER & UUID PARSER
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.try_parse_uuid(p_text TEXT)
RETURNS UUID AS $$
BEGIN
  IF p_text IS NULL OR btrim(p_text) = '' THEN
    RETURN NULL;
  END IF;
  RETURN p_text::UUID;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

GRANT EXECUTE ON FUNCTION public.try_parse_uuid(TEXT) TO authenticated;

-- ============================================================================
-- 2. MULTI-TENANT SECURITY HELPER FUNCTIONS (SECURITY DEFINER, FIXED search_path)
-- ============================================================================

-- 2a. Is current user a Platform Super Admin?
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.platform_role = 'super_admin'
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   STABLE
   SET search_path = public, auth;

-- 2b. Is coaching centre active and in good subscription standing?
CREATE OR REPLACE FUNCTION public.is_centre_active(p_centre_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  v_centre_status TEXT;
  v_sub_status    TEXT;
  v_period_end    TIMESTAMPTZ;
  v_grace_end     TIMESTAMPTZ;
BEGIN
  IF p_centre_id IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT c.status INTO v_centre_status
  FROM public.coaching_centres c
  WHERE c.id = p_centre_id;

  IF v_centre_status IS DISTINCT FROM 'active' THEN
    RETURN FALSE;
  END IF;

  -- Check current/latest subscription if present; allow active trial/active/past_due/grace_period
  SELECT cs.status, cs.current_period_end, cs.grace_period_ends_at
  INTO v_sub_status, v_period_end, v_grace_end
  FROM public.centre_subscriptions cs
  WHERE cs.centre_id = p_centre_id
  ORDER BY cs.created_at DESC
  LIMIT 1;

  IF v_sub_status IS NULL THEN
    RETURN FALSE;
  END IF;

  IF v_sub_status IN ('trial', 'active', 'past_due') THEN
    RETURN TRUE;
  END IF;

  IF v_sub_status = 'grace_period' AND (v_grace_end IS NULL OR v_grace_end > NOW()) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   STABLE
   SET search_path = public, auth;

-- 2c. Does current user have an active membership in an active centre?
CREATE OR REPLACE FUNCTION public.is_centre_member(p_centre_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  IF auth.uid() IS NULL OR p_centre_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF NOT public.is_centre_active(p_centre_id) THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.centre_memberships cm
    WHERE cm.centre_id = p_centre_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'active'
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   STABLE
   SET search_path = public, auth;

-- 2d. Does current user hold one of p_roles (active) in an active centre?
CREATE OR REPLACE FUNCTION public.has_centre_role(p_centre_id UUID, p_roles TEXT[])
RETURNS BOOLEAN AS $$
BEGIN
  IF auth.uid() IS NULL OR p_centre_id IS NULL OR p_roles IS NULL THEN
    RETURN FALSE;
  END IF;

  IF NOT public.is_centre_active(p_centre_id) THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.centre_memberships cm
    WHERE cm.centre_id = p_centre_id
      AND cm.user_id = auth.uid()
      AND cm.status = 'active'
      AND cm.role = ANY(p_roles)
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   STABLE
   SET search_path = public, auth;

-- 2e. Is current user an active teacher assigned to the given class (and optional batch)?
CREATE OR REPLACE FUNCTION public.is_teacher_assigned(
  p_centre_id UUID,
  p_class_id UUID,
  p_batch_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
BEGIN
  IF auth.uid() IS NULL OR p_centre_id IS NULL OR p_class_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF NOT public.has_centre_role(p_centre_id, ARRAY['teacher']) THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.teacher_assignments ta
    JOIN public.centre_memberships cm
      ON cm.id = ta.teacher_membership_id
     AND cm.centre_id = ta.centre_id
    WHERE ta.centre_id = p_centre_id
      AND ta.is_active = TRUE
      AND cm.user_id = auth.uid()
      AND cm.status = 'active'
      AND cm.role = 'teacher'
      AND ta.class_id = p_class_id
      AND (
        ta.batch_id IS NULL
        OR p_batch_id IS NULL
        OR ta.batch_id = p_batch_id
      )
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   STABLE
   SET search_path = public, auth;

-- 2f. Helper: is student enrolled in class/batch (or centre-wide when class_id IS NULL)
CREATE OR REPLACE FUNCTION public.is_student_enrolled(
  p_centre_id UUID,
  p_class_id UUID,
  p_batch_id UUID DEFAULT NULL
)
RETURNS BOOLEAN AS $$
BEGIN
  IF auth.uid() IS NULL OR p_centre_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF NOT public.has_centre_role(p_centre_id, ARRAY['student']) THEN
    RETURN FALSE;
  END IF;

  IF p_class_id IS NULL THEN
    RETURN TRUE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.student_enrollments se
    JOIN public.centre_memberships cm
      ON cm.id = se.student_membership_id
     AND cm.centre_id = se.centre_id
    WHERE se.centre_id = p_centre_id
      AND se.status = 'active'
      AND cm.user_id = auth.uid()
      AND se.class_id = p_class_id
      AND (
        p_batch_id IS NULL
        OR se.batch_id IS NULL
        OR se.batch_id = p_batch_id
      )
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   STABLE
   SET search_path = public, auth;

-- 2g. Helper: can a teacher view a specific student's membership/profile (enrolled in assigned class)?
CREATE OR REPLACE FUNCTION public.is_teacher_student_visible(
  p_centre_id UUID,
  p_student_membership_id UUID
)
RETURNS BOOLEAN AS $$
BEGIN
  IF auth.uid() IS NULL OR p_centre_id IS NULL OR p_student_membership_id IS NULL THEN
    RETURN FALSE;
  END IF;

  IF NOT public.has_centre_role(p_centre_id, ARRAY['teacher']) THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.student_enrollments se
    WHERE se.centre_id = p_centre_id
      AND se.student_membership_id = p_student_membership_id
      AND se.status = 'active'
      AND public.is_teacher_assigned(p_centre_id, se.class_id, se.batch_id)
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   STABLE
   SET search_path = public, auth;

-- Minimal execution grants on security helpers
REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_centre_active(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_centre_member(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.has_centre_role(UUID, TEXT[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_teacher_assigned(UUID, UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_student_enrolled(UUID, UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_teacher_student_visible(UUID, UUID) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_centre_active(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_centre_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_centre_role(UUID, TEXT[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_teacher_assigned(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_student_enrolled(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_teacher_student_visible(UUID, UUID) TO authenticated;

-- ============================================================================
-- 3. AUTH USER PROFILE CREATION TRIGGER (NO IMPLICIT STUDENT/ADMIN ROLE)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_email     TEXT;
  v_full_name TEXT;
  v_avatar    TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
    RETURN NEW;
  END IF;

  v_email     := COALESCE(NEW.email, NEW.raw_user_meta_data->>'email', '');
  v_full_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    NULLIF(split_part(v_email, '@', 1), '')
  );
  v_avatar    := COALESCE(
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'picture'
  );

  INSERT INTO public.profiles (id, email, full_name, avatar_url, platform_role)
  VALUES (NEW.id, v_email, v_full_name, v_avatar, 'user')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user failed for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 4. PROTECTION TRIGGERS (Anti-Privilege Escalation & Column Tamper Guards)
-- ============================================================================

-- 4a. Protect profiles.platform_role and email from client tampering
CREATE OR REPLACE FUNCTION public.protect_profile_security()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.platform_role IS DISTINCT FROM 'user' THEN
        RAISE EXCEPTION 'Permission denied: cannot assign platform_role' USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.platform_role IS DISTINCT FROM OLD.platform_role THEN
        RAISE EXCEPTION 'Permission denied: cannot modify platform_role' USING ERRCODE = '42501';
      END IF;
      IF NEW.email IS DISTINCT FROM OLD.email THEN
        RAISE EXCEPTION 'Permission denied: cannot modify email directly' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

DROP TRIGGER IF EXISTS trg_protect_profile_security ON public.profiles;
CREATE TRIGGER trg_protect_profile_security
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_security();

-- 4b. Protect centre_memberships from self-role changes or cross-centre tampering
CREATE OR REPLACE FUNCTION public.protect_membership_security()
RETURNS TRIGGER AS $$
DECLARE
  v_trusted_rpc BOOLEAN := COALESCE(current_setting('shikkhangon.trusted_rpc', true), '') = 'true';
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() AND NOT v_trusted_rpc THEN
    IF TG_OP = 'INSERT' THEN
      -- Only active centre admins of the target centre may insert memberships directly
      IF NOT public.has_centre_role(NEW.centre_id, ARRAY['centre_admin']) THEN
        RAISE EXCEPTION 'Permission denied: unauthorized membership creation' USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.centre_id IS DISTINCT FROM OLD.centre_id OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
        RAISE EXCEPTION 'Permission denied: cannot reassign membership centre or user' USING ERRCODE = '42501';
      END IF;
      -- Never allow any user to modify their own role or status directly
      IF NEW.user_id = auth.uid() AND (
        NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status
      ) THEN
        RAISE EXCEPTION 'Permission denied: cannot modify own role or membership status' USING ERRCODE = '42501';
      END IF;
      IF NOT public.has_centre_role(OLD.centre_id, ARRAY['centre_admin']) THEN
        RAISE EXCEPTION 'Permission denied: only centre admins can modify memberships' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

DROP TRIGGER IF EXISTS trg_protect_membership_security ON public.centre_memberships;
CREATE TRIGGER trg_protect_membership_security
  BEFORE INSERT OR UPDATE ON public.centre_memberships
  FOR EACH ROW EXECUTE FUNCTION public.protect_membership_security();

-- 4c. Protect coaching_centres status/approval fields from non-super-admins
CREATE OR REPLACE FUNCTION public.protect_centre_security()
RETURNS TRIGGER AS $$
DECLARE
  v_trusted_rpc BOOLEAN := COALESCE(current_setting('shikkhangon.trusted_rpc', true), '') = 'true';
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() AND NOT v_trusted_rpc THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'Permission denied: use register_coaching_centre() to register a centre' USING ERRCODE = '42501';
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.status IS DISTINCT FROM OLD.status
         OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
         OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
         OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason THEN
        RAISE EXCEPTION 'Permission denied: only Super Admin can change centre approval or status' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

DROP TRIGGER IF EXISTS trg_protect_centre_security ON public.coaching_centres;
CREATE TRIGGER trg_protect_centre_security
  BEFORE INSERT OR UPDATE ON public.coaching_centres
  FOR EACH ROW EXECUTE FUNCTION public.protect_centre_security();

-- 4d. Protect assignment_submissions review/grading columns from student tampering
CREATE OR REPLACE FUNCTION public.protect_submission_review_fields()
RETURNS TRIGGER AS $$
DECLARE
  v_is_grader BOOLEAN;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
    v_is_grader := public.has_centre_role(OLD.centre_id, ARRAY['centre_admin'])
      OR EXISTS (
        SELECT 1
        FROM public.assignments a
        WHERE a.id = OLD.assignment_id
          AND a.centre_id = OLD.centre_id
          AND public.is_teacher_assigned(a.centre_id, a.class_id, a.batch_id)
      );

    IF NOT v_is_grader THEN
      IF NEW.centre_id IS DISTINCT FROM OLD.centre_id
         OR NEW.assignment_id IS DISTINCT FROM OLD.assignment_id
         OR NEW.student_id IS DISTINCT FROM OLD.student_id
         OR NEW.student_membership_id IS DISTINCT FROM OLD.student_membership_id THEN
        RAISE EXCEPTION 'Permission denied: cannot modify submission ownership' USING ERRCODE = '42501';
      END IF;
      IF NEW.is_reviewed IS DISTINCT FROM OLD.is_reviewed
         OR NEW.marks IS DISTINCT FROM OLD.marks
         OR NEW.max_marks IS DISTINCT FROM OLD.max_marks
         OR NEW.feedback_released IS DISTINCT FROM OLD.feedback_released
         OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
         OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
         OR NEW.admin_remarks IS DISTINCT FROM OLD.admin_remarks THEN
        RAISE EXCEPTION 'Permission denied: only teachers or centre admins can grade submissions' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

DROP TRIGGER IF EXISTS trg_protect_submission_review_fields ON public.assignment_submissions;
CREATE TRIGGER trg_protect_submission_review_fields
  BEFORE UPDATE ON public.assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.protect_submission_review_fields();

-- ============================================================================
-- 5. ATOMIC PER-CENTRE STUDENT CODE GENERATOR
-- ============================================================================
CREATE OR REPLACE FUNCTION public.generate_centre_student_code(p_centre_id UUID)
RETURNS TEXT AS $$
DECLARE
  v_prefix TEXT;
  v_seq    BIGINT;
  v_year   TEXT;
BEGIN
  SELECT COALESCE(student_id_prefix, 'STU')
  INTO v_prefix
  FROM public.coaching_centres
  WHERE id = p_centre_id;

  INSERT INTO public.centre_student_counters (centre_id, last_seq)
  VALUES (p_centre_id, 1)
  ON CONFLICT (centre_id) DO UPDATE
    SET last_seq = public.centre_student_counters.last_seq + 1
  RETURNING last_seq INTO v_seq;

  v_year := EXTRACT(YEAR FROM NOW())::TEXT;
  RETURN v_prefix || '-' || v_year || '-' || LPAD(v_seq::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public;

REVOKE ALL ON FUNCTION public.generate_centre_student_code(UUID) FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 6. TRUSTED RPCs: CENTRE REGISTRATION, APPROVAL & INVITATION ACCEPTANCE
-- ============================================================================

-- 6a. register_coaching_centre()
CREATE OR REPLACE FUNCTION public.register_coaching_centre(
  p_name        TEXT,
  p_slug        TEXT,
  p_name_bn     TEXT DEFAULT NULL,
  p_phone       TEXT DEFAULT NULL,
  p_email       TEXT DEFAULT NULL,
  p_district    TEXT DEFAULT NULL,
  p_address_bn  TEXT DEFAULT NULL,
  p_centre_type TEXT DEFAULT 'academic',
  p_plan_code   TEXT DEFAULT 'starter'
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
    'admin', 'super-admin', 'login', 'register', 'onboarding',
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

  -- Prevent duplicate pending centre spam by the same user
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
    centre_type, status, onboarding_completed, created_by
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
    'pending_approval',
    FALSE,
    v_user_id
  )
  RETURNING id INTO v_centre_id;

  -- Create initial Centre Admin membership (centre remains pending_approval until Super Admin approves)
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
    jsonb_build_object('slug', v_clean_slug, 'plan_code', p_plan_code, 'status', 'pending_approval')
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

REVOKE ALL ON FUNCTION public.register_coaching_centre(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_coaching_centre(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- 6b. Super Admin approval / suspension helper
CREATE OR REPLACE FUNCTION public.set_coaching_centre_status(
  p_centre_id UUID,
  p_status    TEXT,
  p_reason    TEXT DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Permission denied: Super Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('pending_approval', 'active', 'suspended', 'deactivated') THEN
    RAISE EXCEPTION 'Invalid centre status: %', p_status USING ERRCODE = '22023';
  END IF;

  UPDATE public.coaching_centres
  SET status = p_status,
      suspended_reason = CASE WHEN p_status IN ('suspended', 'deactivated') THEN p_reason ELSE NULL END,
      approved_by = CASE WHEN p_status = 'active' THEN auth.uid() ELSE approved_by END,
      approved_at = CASE WHEN p_status = 'active' THEN COALESCE(approved_at, NOW()) ELSE approved_at END,
      updated_at = NOW()
  WHERE id = p_centre_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Coaching centre not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.audit_logs (centre_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    p_centre_id,
    auth.uid(),
    'centre.status_changed',
    'coaching_centres',
    p_centre_id,
    jsonb_build_object('status', p_status, 'reason', p_reason)
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

REVOKE ALL ON FUNCTION public.set_coaching_centre_status(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_coaching_centre_status(UUID, TEXT, TEXT) TO authenticated;

-- 6c. Accept invitation token securely
CREATE OR REPLACE FUNCTION public.accept_centre_invitation(p_token TEXT)
RETURNS JSONB AS $$
DECLARE
  v_user_id       UUID := auth.uid();
  v_user_email    TEXT;
  v_token_hash    TEXT;
  v_inv           RECORD;
  v_membership_id UUID;
  v_student_code  TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT email INTO v_user_email FROM public.profiles WHERE id = v_user_id;
  v_token_hash := encode(digest(btrim(COALESCE(p_token, '')), 'sha256'), 'hex');

  SELECT * INTO v_inv
  FROM public.centre_invitations
  WHERE token_hash = v_token_hash
    AND accepted_at IS NULL
    AND expires_at > NOW()
  LIMIT 1;

  IF v_inv IS NULL THEN
    RAISE EXCEPTION 'Invitation is invalid or expired' USING ERRCODE = 'P0001';
  END IF;

  IF lower(v_inv.email) <> lower(COALESCE(v_user_email, '')) THEN
    RAISE EXCEPTION 'Invitation email does not match signed-in account' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);

  INSERT INTO public.centre_memberships (centre_id, user_id, role, status, approved_by, approved_at)
  VALUES (v_inv.centre_id, v_user_id, v_inv.role, 'active', v_inv.invited_by, NOW())
  ON CONFLICT (centre_id, user_id) DO UPDATE
    SET role = EXCLUDED.role,
        status = 'active',
        updated_at = NOW()
  RETURNING id INTO v_membership_id;

  IF v_inv.role = 'student' THEN
    v_student_code := public.generate_centre_student_code(v_inv.centre_id);
    INSERT INTO public.student_profiles (centre_id, membership_id, user_id, student_code)
    VALUES (v_inv.centre_id, v_membership_id, v_user_id, v_student_code)
    ON CONFLICT (centre_id, user_id) DO NOTHING;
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
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

REVOKE ALL ON FUNCTION public.accept_centre_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_centre_invitation(TEXT) TO authenticated;

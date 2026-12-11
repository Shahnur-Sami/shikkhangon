-- ============================================================================
-- Migration 0010: Pre-Deployment Security & Compatibility Hardening
-- Shikkhangon (শিক্ষাঙ্গন) Multi-Tenant SaaS Platform
-- ============================================================================
-- Additive fixes for migrations 0001-0009 (which are already applied and
-- must remain untouched).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Remove ambiguous 9-argument overload of register_coaching_centre (0004)
--    Migration 0007 added the 12-argument signature with trailing defaults.
--    Keeping both causes PostgreSQL SQLSTATE 42725 when called with defaults.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.register_coaching_centre(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT
);

-- ----------------------------------------------------------------------------
-- 2. Include Supabase `extensions` schema in pgcrypto-using RPCs
--    Migration 0009 defines create_centre_invitation with 4 arguments:
--    (UUID, TEXT, TEXT, TEXT).
-- ----------------------------------------------------------------------------
ALTER FUNCTION public.create_centre_invitation(UUID, TEXT, TEXT, TEXT)
  SET search_path = public, auth, extensions;

-- ----------------------------------------------------------------------------
-- 3. Harden accept_centre_invitation() (0004):
--    - Include `extensions` schema in search_path for digest()
--    - Require target centre status IN ('pending_approval', 'active')
--    - Prevent overwriting an existing staff role (centre_admin/teacher)
--    - Only allocate student_code if student_profiles does not yet exist
--    - Reset transaction-local shikkhangon.trusted_rpc flag afterward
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
  v_token_hash             TEXT;
  v_inv                    RECORD;
  v_centre_status          TEXT;
  v_existing_membership_id UUID;
  v_existing_role          TEXT;
  v_membership_id          UUID;
  v_student_code           TEXT;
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

  IF lower(v_inv.email) <> lower(COALESCE(v_user_email, '')) THEN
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

  PERFORM set_config('shikkhangon.trusted_rpc', 'false', true);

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
END;
$$;

REVOKE ALL ON FUNCTION public.accept_centre_invitation(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_centre_invitation(TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Protect sensitive student_profiles columns on direct student self-updates
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_student_profile_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.role() = 'service_role' OR public.is_super_admin() THEN
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF public.has_centre_role(OLD.centre_id, ARRAY['centre_admin']) THEN
    NEW.id := OLD.id;
    NEW.centre_id := OLD.centre_id;
    NEW.membership_id := OLD.membership_id;
    NEW.user_id := OLD.user_id;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.centre_id IS DISTINCT FROM OLD.centre_id
    OR NEW.membership_id IS DISTINCT FROM OLD.membership_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.student_code IS DISTINCT FROM OLD.student_code
    OR NEW.admission_date IS DISTINCT FROM OLD.admission_date
    OR NEW.notes IS DISTINCT FROM OLD.notes
  THEN
    RAISE EXCEPTION 'Students cannot modify protected enrollment or administrative fields'
      USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_student_profile_security() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_student_profile_security ON public.student_profiles;
CREATE TRIGGER trg_protect_student_profile_security
  BEFORE UPDATE ON public.student_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_student_profile_security();

-- ----------------------------------------------------------------------------
-- 5. Fix protect_centre_security() (0004):
--    Preserve INSERT + shikkhangon.trusted_rpc checks for register_coaching_centre()
--    and validate exact 0001 coaching_centres columns plus immutable id/created_by.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_centre_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_trusted_rpc BOOLEAN := COALESCE(current_setting('shikkhangon.trusted_rpc', true), '') = 'true';
BEGIN
  IF auth.uid() IS NOT NULL AND auth.role() IS DISTINCT FROM 'service_role'
     AND NOT public.is_super_admin() AND NOT v_trusted_rpc THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'Permission denied: use register_coaching_centre() to register a centre'
        USING ERRCODE = '42501';
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.id IS DISTINCT FROM OLD.id
         OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
        RAISE EXCEPTION 'Permission denied: cannot modify immutable centre ownership fields'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.status IS DISTINCT FROM OLD.status
         OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
         OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
         OR NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason THEN
        RAISE EXCEPTION 'Permission denied: only Super Admin can change centre approval or status'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_centre_security() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. Protect assignment ownership & split assignments management policies (0005)
--    Teachers can view assigned class assignments, create/update/delete ONLY
--    their own assignments; Centre Admins manage all centre assignments.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_assignment_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND auth.role() IS DISTINCT FROM 'service_role'
     AND NOT public.is_super_admin() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.centre_id IS DISTINCT FROM OLD.centre_id
       OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION 'Permission denied: cannot reassign centre_id or created_by on assignment'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_assignment_security() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_assignment_security ON public.assignments;
CREATE TRIGGER trg_protect_assignment_security
  BEFORE UPDATE ON public.assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_assignment_security();

DROP POLICY IF EXISTS "Centre admins and assigned teachers manage assignments" ON public.assignments;
DROP POLICY IF EXISTS "Centre admins and assigned teachers insert assignments" ON public.assignments;
DROP POLICY IF EXISTS "Centre admins or owner teacher update assignments" ON public.assignments;
DROP POLICY IF EXISTS "Centre admins or owner teacher delete assignments" ON public.assignments;

CREATE POLICY "Centre admins and assigned teachers insert assignments"
  ON public.assignments
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      created_by = auth.uid()
      AND class_id IS NOT NULL
      AND public.is_teacher_assigned(centre_id, class_id, batch_id)
    )
  );

CREATE POLICY "Centre admins or owner teacher update assignments"
  ON public.assignments
  FOR UPDATE TO authenticated
  USING (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      created_by = auth.uid()
      AND class_id IS NOT NULL
      AND public.is_teacher_assigned(centre_id, class_id, batch_id)
    )
  )
  WITH CHECK (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      created_by = auth.uid()
      AND class_id IS NOT NULL
      AND public.is_teacher_assigned(centre_id, class_id, batch_id)
    )
  );

CREATE POLICY "Centre admins or owner teacher delete assignments"
  ON public.assignments
  FOR DELETE TO authenticated
  USING (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      created_by = auth.uid()
      AND class_id IS NOT NULL
      AND public.is_teacher_assigned(centre_id, class_id, batch_id)
    )
  );

-- ----------------------------------------------------------------------------
-- 7. Harden student assignment_submissions INSERT & review-field trigger (0004/0005)
--    0003 defines feedback_released NOT NULL DEFAULT TRUE; set DEFAULT FALSE so
--    student inserts omitting feedback_released satisfy the FALSE guard cleanly.
-- ----------------------------------------------------------------------------
ALTER TABLE public.assignment_submissions
  ALTER COLUMN feedback_released SET DEFAULT FALSE;

CREATE OR REPLACE FUNCTION public.protect_submission_review_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_centre_id     UUID := CASE WHEN TG_OP = 'INSERT' THEN NEW.centre_id ELSE OLD.centre_id END;
  v_assignment_id UUID := CASE WHEN TG_OP = 'INSERT' THEN NEW.assignment_id ELSE OLD.assignment_id END;
  v_is_grader     BOOLEAN;
BEGIN
  IF auth.uid() IS NOT NULL AND auth.role() IS DISTINCT FROM 'service_role'
     AND NOT public.is_super_admin() THEN
    v_is_grader := public.has_centre_role(v_centre_id, ARRAY['centre_admin'])
      OR EXISTS (
        SELECT 1
        FROM public.assignments a
        WHERE a.id = v_assignment_id
          AND a.centre_id = v_centre_id
          AND public.is_teacher_assigned(a.centre_id, a.class_id, a.batch_id)
      );

    IF NOT v_is_grader THEN
      IF TG_OP = 'INSERT' THEN
        IF NEW.is_reviewed IS DISTINCT FROM FALSE
           OR NEW.feedback_released IS DISTINCT FROM FALSE
           OR NEW.marks IS NOT NULL
           OR NEW.max_marks IS NOT NULL
           OR NEW.reviewed_by IS NOT NULL
           OR NEW.reviewed_at IS NOT NULL
           OR NEW.admin_remarks IS NOT NULL THEN
          RAISE EXCEPTION 'Permission denied: students cannot submit reviewed or graded fields'
            USING ERRCODE = '42501';
        END IF;
      ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.is_reviewed IS TRUE THEN
          RAISE EXCEPTION 'Permission denied: reviewed submissions cannot be modified'
            USING ERRCODE = '42501';
        END IF;
        IF NEW.centre_id IS DISTINCT FROM OLD.centre_id
           OR NEW.assignment_id IS DISTINCT FROM OLD.assignment_id
           OR NEW.student_id IS DISTINCT FROM OLD.student_id
           OR NEW.student_membership_id IS DISTINCT FROM OLD.student_membership_id THEN
          RAISE EXCEPTION 'Permission denied: cannot modify submission ownership'
            USING ERRCODE = '42501';
        END IF;
        IF NEW.is_reviewed IS DISTINCT FROM OLD.is_reviewed
           OR NEW.marks IS DISTINCT FROM OLD.marks
           OR NEW.max_marks IS DISTINCT FROM OLD.max_marks
           OR NEW.feedback_released IS DISTINCT FROM OLD.feedback_released
           OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
           OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
           OR NEW.admin_remarks IS DISTINCT FROM OLD.admin_remarks THEN
          RAISE EXCEPTION 'Permission denied: only teachers or centre admins can grade submissions'
            USING ERRCODE = '42501';
        END IF;
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_submission_review_fields() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_protect_submission_review_fields ON public.assignment_submissions;
CREATE TRIGGER trg_protect_submission_review_fields
  BEFORE INSERT OR UPDATE ON public.assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION public.protect_submission_review_fields();

DROP POLICY IF EXISTS "Students insert own submissions" ON public.assignment_submissions;
CREATE POLICY "Students insert own submissions"
  ON public.assignment_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND is_reviewed = FALSE
    AND feedback_released = FALSE
    AND marks IS NULL
    AND max_marks IS NULL
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND admin_remarks IS NULL
    AND public.has_centre_role(centre_id, ARRAY['student'])
    AND EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.id = assignment_submissions.student_membership_id
        AND cm.centre_id = assignment_submissions.centre_id
        AND cm.user_id = auth.uid()
        AND cm.role = 'student'
        AND cm.status = 'active'
    )
    AND EXISTS (
      SELECT 1 FROM public.assignments a
      WHERE a.id = assignment_submissions.assignment_id
        AND a.centre_id = assignment_submissions.centre_id
        AND a.is_published = TRUE
        AND public.is_student_enrolled(a.centre_id, a.class_id, a.batch_id)
    )
  );

-- ----------------------------------------------------------------------------
-- 8. Attach missing set_updated_at() triggers across remaining mutable tables
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_subscription_plans_updated_at ON public.subscription_plans;
CREATE TRIGGER trg_subscription_plans_updated_at
  BEFORE UPDATE ON public.subscription_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_centre_subscriptions_updated_at ON public.centre_subscriptions;
CREATE TRIGGER trg_centre_subscriptions_updated_at
  BEFORE UPDATE ON public.centre_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_subscription_payments_updated_at ON public.subscription_payments;
CREATE TRIGGER trg_subscription_payments_updated_at
  BEFORE UPDATE ON public.subscription_payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_platform_settings_updated_at ON public.platform_settings;
CREATE TRIGGER trg_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_classes_updated_at ON public.classes;
CREATE TRIGGER trg_classes_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_batches_updated_at ON public.batches;
CREATE TRIGGER trg_batches_updated_at
  BEFORE UPDATE ON public.batches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_subjects_updated_at ON public.subjects;
CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_student_enrollments_updated_at ON public.student_enrollments;
CREATE TRIGGER trg_student_enrollments_updated_at
  BEFORE UPDATE ON public.student_enrollments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_teacher_assignments_updated_at ON public.teacher_assignments;
CREATE TRIGGER trg_teacher_assignments_updated_at
  BEFORE UPDATE ON public.teacher_assignments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_teacher_profiles_updated_at ON public.teacher_profiles;
CREATE TRIGGER trg_teacher_profiles_updated_at
  BEFORE UPDATE ON public.teacher_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_study_materials_updated_at ON public.study_materials;
CREATE TRIGGER trg_study_materials_updated_at
  BEFORE UPDATE ON public.study_materials
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_notices_updated_at ON public.notices;
CREATE TRIGGER trg_notices_updated_at
  BEFORE UPDATE ON public.notices
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_sessions_updated_at ON public.attendance_sessions;
CREATE TRIGGER trg_attendance_sessions_updated_at
  BEFORE UPDATE ON public.attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_attendance_records_updated_at ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_updated_at
  BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_admission_inquiries_updated_at ON public.admission_inquiries;
CREATE TRIGGER trg_admission_inquiries_updated_at
  BEFORE UPDATE ON public.admission_inquiries
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. Fix coaching_centres SELECT & UPDATE RLS (0005 exact policy names)
--    (a) Allow pending members to read linked coaching_centres in AuthContext
--    (b) Replace "Centre admins can update own centre details" cleanly so
--        Super Admin + active/pending_approval admins can edit, while suspended
--        or deactivated centres are blocked.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Super admins and centre members can view centres" ON public.coaching_centres;
CREATE POLICY "Super admins and centre members can view centres"
  ON public.coaching_centres
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.centre_memberships cm
      WHERE cm.centre_id = coaching_centres.id
        AND cm.user_id = auth.uid()
        AND cm.status IN ('pending', 'active')
    )
  );

DROP POLICY IF EXISTS "Centre admins can update own centre details" ON public.coaching_centres;
DROP POLICY IF EXISTS "Centre admins can update own active centre" ON public.coaching_centres;
DROP POLICY IF EXISTS "Centre admins can update own active or onboarding centre" ON public.coaching_centres;
CREATE POLICY "Centre admins can update own active or onboarding centre"
  ON public.coaching_centres
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR (
      coaching_centres.status IN ('pending_approval', 'active')
      AND EXISTS (
        SELECT 1
        FROM public.centre_memberships cm
        WHERE cm.centre_id = coaching_centres.id
          AND cm.user_id = auth.uid()
          AND cm.role = 'centre_admin'
          AND cm.status = 'active'
      )
    )
  )
  WITH CHECK (
    public.is_super_admin()
    OR (
      coaching_centres.status IN ('pending_approval', 'active')
      AND EXISTS (
        SELECT 1
        FROM public.centre_memberships cm
        WHERE cm.centre_id = coaching_centres.id
          AND cm.user_id = auth.uid()
          AND cm.role = 'centre_admin'
          AND cm.status = 'active'
      )
    )
  );

-- ----------------------------------------------------------------------------
-- 10. Harden admin_add_centre_student() (0009):
--     - Reject existing staff roles (centre_admin / teacher)
--     - Call 4-arg create_centre_invitation with p_guardian_phone
--     - Preserve 'email' in 'invited' JSON return and COALESCE updates on conflict
-- ----------------------------------------------------------------------------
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

  PERFORM set_config('shikkhangon.trusted_rpc', 'false', true);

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
END;
$$;

REVOKE ALL ON FUNCTION public.admin_add_centre_student(UUID, TEXT, TEXT, TEXT, TEXT, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_add_centre_student(UUID, TEXT, TEXT, TEXT, TEXT, UUID, UUID) TO authenticated;

-- ----------------------------------------------------------------------------
-- 11. Remove SVG (stored-XSS risk) from public centre-assets bucket (0006)
-- ----------------------------------------------------------------------------
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'centre-assets';

-- ----------------------------------------------------------------------------
-- 12. Harden Storage RLS Policies using EXACT 0006 policy names
-- ----------------------------------------------------------------------------

-- 12a. assignments SELECT:
--      - Super Admin & Centre Admin: all assignment files in centre
--      - Teachers: assignment files belonging to assigned classes/batches
--      - Students: published assignment files for enrolled classes/batches
DROP POLICY IF EXISTS "Tenant members read assignment files" ON storage.objects;
DROP POLICY IF EXISTS "Centre members read assignments files" ON storage.objects;
CREATE POLICY "Tenant members read assignment files"
  ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'assignments'
    AND (storage.foldername(name))[2] = 'assignments'
    AND (
      public.is_super_admin()
      OR public.has_centre_role(
        public.try_parse_uuid((storage.foldername(name))[1]),
        ARRAY['centre_admin']
      )
      OR (
        public.has_centre_role(
          public.try_parse_uuid((storage.foldername(name))[1]),
          ARRAY['teacher']
        )
        AND EXISTS (
          SELECT 1
          FROM public.assignments a
          WHERE a.file_path = name
            AND a.centre_id = public.try_parse_uuid((storage.foldername(name))[1])
            AND a.class_id IS NOT NULL
            AND public.is_teacher_assigned(a.centre_id, a.class_id, a.batch_id)
        )
      )
      OR (
        public.has_centre_role(
          public.try_parse_uuid((storage.foldername(name))[1]),
          ARRAY['student']
        )
        AND EXISTS (
          SELECT 1
          FROM public.assignments a
          WHERE a.file_path = name
            AND a.centre_id = public.try_parse_uuid((storage.foldername(name))[1])
            AND a.is_published = TRUE
            AND public.is_student_enrolled(a.centre_id, a.class_id, a.batch_id)
        )
      )
    )
  );

-- 12b. assignments DELETE: teachers cannot delete files attached to another
--      teacher's assignments row; Centre Admins can delete any in their centre.
DROP POLICY IF EXISTS "Centre admins and teachers delete assignment files" ON storage.objects;
CREATE POLICY "Centre admins and teachers delete assignment files"
  ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'assignments'
    AND (storage.foldername(name))[2] = 'assignments'
    AND (
      public.has_centre_role(
        public.try_parse_uuid((storage.foldername(name))[1]),
        ARRAY['centre_admin']
      )
      OR (
        public.has_centre_role(
          public.try_parse_uuid((storage.foldername(name))[1]),
          ARRAY['teacher']
        )
        AND NOT EXISTS (
          SELECT 1
          FROM public.assignments a
          WHERE a.file_path = name
            AND a.centre_id = public.try_parse_uuid((storage.foldername(name))[1])
            AND a.created_by IS DISTINCT FROM auth.uid()
        )
      )
    )
  );

-- 12c. assignment-submissions INSERT: verify assignment_id [4] is published
--      and student is enrolled.
DROP POLICY IF EXISTS "Students upload own submission files" ON storage.objects;
DROP POLICY IF EXISTS "Students upload own assignment submissions" ON storage.objects;
CREATE POLICY "Students upload own submission files"
  ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'assignment-submissions'
    AND (storage.foldername(name))[2] = 'submissions'
    AND public.try_parse_uuid((storage.foldername(name))[3]) = auth.uid()
    AND public.has_centre_role(
      public.try_parse_uuid((storage.foldername(name))[1]),
      ARRAY['student']
    )
    AND EXISTS (
      SELECT 1
      FROM public.assignments a
      WHERE a.id = public.try_parse_uuid((storage.foldername(name))[4])
        AND a.centre_id = public.try_parse_uuid((storage.foldername(name))[1])
        AND a.is_published = TRUE
        AND public.is_student_enrolled(a.centre_id, a.class_id, a.batch_id)
    )
  );

-- 12d. assignment-submissions DELETE: students cannot delete files belonging to
--      an already reviewed submission (is_reviewed = TRUE).
DROP POLICY IF EXISTS "Students delete own submission files or centre admins delete" ON storage.objects;
CREATE POLICY "Students delete own submission files or centre admins delete"
  ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'assignment-submissions'
    AND (storage.foldername(name))[2] = 'submissions'
    AND (
      public.has_centre_role(
        public.try_parse_uuid((storage.foldername(name))[1]),
        ARRAY['centre_admin']
      )
      OR (
        public.try_parse_uuid((storage.foldername(name))[3]) = auth.uid()
        AND public.has_centre_role(
          public.try_parse_uuid((storage.foldername(name))[1]),
          ARRAY['student']
        )
        AND NOT EXISTS (
          SELECT 1
          FROM public.assignment_submissions s
          WHERE s.file_path = name
            AND s.centre_id = public.try_parse_uuid((storage.foldername(name))[1])
            AND s.student_id = auth.uid()
            AND s.is_reviewed = TRUE
        )
      )
    )
  );

-- 12e. centre-assets INSERT/UPDATE/DELETE: allow pending_approval onboarding
--      Centre Admins alongside active Centre Admins.
DROP POLICY IF EXISTS "Centre admins upload own centre assets" ON storage.objects;
DROP POLICY IF EXISTS "Centre admins upload centre assets" ON storage.objects;
CREATE POLICY "Centre admins upload own centre assets"
  ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'centre-assets'
    AND (storage.foldername(name))[2] = 'assets'
    AND EXISTS (
      SELECT 1
      FROM public.coaching_centres c
      JOIN public.centre_memberships cm ON cm.centre_id = c.id
      WHERE c.id = public.try_parse_uuid((storage.foldername(name))[1])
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
    AND (storage.foldername(name))[2] = 'assets'
    AND EXISTS (
      SELECT 1
      FROM public.coaching_centres c
      JOIN public.centre_memberships cm ON cm.centre_id = c.id
      WHERE c.id = public.try_parse_uuid((storage.foldername(name))[1])
        AND c.status IN ('pending_approval', 'active')
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  )
  WITH CHECK (
    bucket_id = 'centre-assets'
    AND (storage.foldername(name))[2] = 'assets'
    AND EXISTS (
      SELECT 1
      FROM public.coaching_centres c
      JOIN public.centre_memberships cm ON cm.centre_id = c.id
      WHERE c.id = public.try_parse_uuid((storage.foldername(name))[1])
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
    AND (storage.foldername(name))[2] = 'assets'
    AND EXISTS (
      SELECT 1
      FROM public.coaching_centres c
      JOIN public.centre_memberships cm ON cm.centre_id = c.id
      WHERE c.id = public.try_parse_uuid((storage.foldername(name))[1])
        AND c.status IN ('pending_approval', 'active')
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  );

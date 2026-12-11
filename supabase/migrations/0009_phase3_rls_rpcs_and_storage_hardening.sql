-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 3 Additive Migration 0009
-- RLS Policies for Phase 3 Tables, Secure Admin RPCs & Storage Hardening
-- ============================================================================

-- 1. Grants & RLS on new tables
REVOKE ALL ON public.attendance_sessions FROM anon;
REVOKE ALL ON public.attendance_records FROM anon;
REVOKE ALL ON public.admission_inquiries FROM anon;

GRANT INSERT ON public.admission_inquiries TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.attendance_records TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admission_inquiries TO authenticated;

ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admission_inquiries ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 2. ATTENDANCE RLS POLICIES
-- ============================================================================

-- ATTENDANCE SESSIONS
CREATE POLICY "Attendance sessions visibility" ON public.attendance_sessions
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR public.is_teacher_assigned(centre_id, class_id, batch_id)
    OR public.is_student_enrolled(centre_id, class_id, batch_id)
  );

CREATE POLICY "Centre admins and assigned teachers manage attendance sessions" ON public.attendance_sessions
  FOR ALL TO authenticated
  USING (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR public.is_teacher_assigned(centre_id, class_id, batch_id)
  )
  WITH CHECK (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      taken_by = auth.uid()
      AND public.is_teacher_assigned(centre_id, class_id, batch_id)
    )
  );

-- ATTENDANCE RECORDS
CREATE POLICY "Attendance records visibility" ON public.attendance_records
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR EXISTS (
      SELECT 1 FROM public.attendance_sessions s
      WHERE s.id = attendance_records.session_id
        AND s.centre_id = attendance_records.centre_id
        AND public.is_teacher_assigned(s.centre_id, s.class_id, s.batch_id)
    )
    OR EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.id = attendance_records.student_membership_id
        AND cm.centre_id = attendance_records.centre_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
        AND public.is_centre_active(attendance_records.centre_id)
    )
  );

CREATE POLICY "Centre admins and assigned teachers manage attendance records" ON public.attendance_records
  FOR ALL TO authenticated
  USING (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR EXISTS (
      SELECT 1 FROM public.attendance_sessions s
      WHERE s.id = attendance_records.session_id
        AND s.centre_id = attendance_records.centre_id
        AND public.is_teacher_assigned(s.centre_id, s.class_id, s.batch_id)
    )
  )
  WITH CHECK (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR EXISTS (
      SELECT 1 FROM public.attendance_sessions s
      WHERE s.id = attendance_records.session_id
        AND s.centre_id = attendance_records.centre_id
        AND public.is_teacher_assigned(s.centre_id, s.class_id, s.batch_id)
    )
  );

-- ============================================================================
-- 3. ADMISSION INQUIRIES RLS POLICIES
-- ============================================================================
CREATE POLICY "Public can submit admission inquiry to active centre" ON public.admission_inquiries
  FOR INSERT
  WITH CHECK (
    status = 'new'
    AND EXISTS (
      SELECT 1 FROM public.coaching_centres c
      WHERE c.id = admission_inquiries.centre_id
        AND c.status = 'active'
    )
  );

CREATE POLICY "Centre admins manage own centre admission inquiries" ON public.admission_inquiries
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  );

CREATE POLICY "Centre admins update own centre admission inquiries" ON public.admission_inquiries
  FOR UPDATE TO authenticated
  USING (public.has_centre_role(centre_id, ARRAY['centre_admin']))
  WITH CHECK (public.has_centre_role(centre_id, ARRAY['centre_admin']));

CREATE POLICY "Centre admins delete own centre admission inquiries" ON public.admission_inquiries
  FOR DELETE TO authenticated
  USING (public.has_centre_role(centre_id, ARRAY['centre_admin']));

-- ============================================================================
-- 4. TEACHER ROSTER VISIBILITY FOR ASSIGNED STUDENTS
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'centre_memberships' AND policyname = 'Teachers view assigned student memberships'
  ) THEN
    CREATE POLICY "Teachers view assigned student memberships" ON public.centre_memberships
      FOR SELECT TO authenticated
      USING (
        public.is_teacher_student_visible(centre_id, id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Teachers view assigned student profiles'
  ) THEN
    CREATE POLICY "Teachers view assigned student profiles" ON public.profiles
      FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM public.centre_memberships cm
          WHERE cm.user_id = profiles.id
            AND public.is_teacher_student_visible(cm.centre_id, cm.id)
        )
      );
  END IF;
END $$;

-- ============================================================================
-- 5. STORAGE HARDENING: ENROLLMENT-SCOPED MATERIAL DOWNLOADS FOR STUDENTS
-- ============================================================================
DROP POLICY IF EXISTS "Tenant members read study materials" ON storage.objects;
CREATE POLICY "Tenant members read study materials" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[2] = 'materials'
    AND (
      public.is_super_admin()
      OR public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin', 'teacher'])
      OR (
        public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['student'])
        AND EXISTS (
          SELECT 1
          FROM public.study_materials sm
          WHERE sm.file_path = name
            AND sm.centre_id = public.try_parse_uuid((storage.foldername(name))[1])
            AND sm.is_active = TRUE
            AND public.is_student_enrolled(sm.centre_id, sm.class_id, sm.batch_id)
        )
      )
    )
  );

-- ============================================================================
-- 6. CENTRE ADMIN RPCs: INVITATION CREATION & STUDENT ENROLLMENT BY EMAIL
-- ============================================================================

-- 6a. Create secure centre invitation (stores sha256 token hash; returns raw token once)
CREATE OR REPLACE FUNCTION public.create_centre_invitation(
  p_centre_id UUID,
  p_email     TEXT,
  p_role      TEXT,
  p_phone     TEXT DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_clean_email TEXT;
  v_raw_token   TEXT;
  v_token_hash  TEXT;
  v_inv_id      UUID;
  v_expires_at  TIMESTAMPTZ := NOW() + INTERVAL '7 days';
BEGIN
  IF NOT public.has_centre_role(p_centre_id, ARRAY['centre_admin']) THEN
    RAISE EXCEPTION 'Permission denied: Centre Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF p_role NOT IN ('centre_admin', 'teacher', 'student') THEN
    RAISE EXCEPTION 'Invalid invitation role' USING ERRCODE = '22023';
  END IF;

  v_clean_email := lower(btrim(COALESCE(p_email, '')));
  IF v_clean_email = '' OR position('@' IN v_clean_email) = 0 THEN
    RAISE EXCEPTION 'Valid email address is required' USING ERRCODE = '22023';
  END IF;

  v_raw_token := encode(gen_random_bytes(24), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  INSERT INTO public.centre_invitations (
    centre_id, email, phone, role, token_hash, expires_at, invited_by
  )
  VALUES (
    p_centre_id,
    v_clean_email,
    NULLIF(btrim(COALESCE(p_phone, '')), ''),
    p_role,
    v_token_hash,
    v_expires_at,
    auth.uid()
  )
  RETURNING id INTO v_inv_id;

  INSERT INTO public.audit_logs (centre_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    p_centre_id,
    auth.uid(),
    'centre.invitation_created',
    'centre_invitations',
    v_inv_id,
    jsonb_build_object('email', v_clean_email, 'role', p_role)
  );

  RETURN jsonb_build_object(
    'invitation_id', v_inv_id,
    'token', v_raw_token,
    'expires_at', v_expires_at
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

REVOKE ALL ON FUNCTION public.create_centre_invitation(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_centre_invitation(UUID, TEXT, TEXT, TEXT) TO authenticated;

-- 6b. Add student by email (attaches existing Shikkhangon user or issues student invite token)
CREATE OR REPLACE FUNCTION public.admin_add_centre_student(
  p_centre_id        UUID,
  p_email            TEXT,
  p_guardian_name    TEXT DEFAULT NULL,
  p_guardian_phone   TEXT DEFAULT NULL,
  p_school           TEXT DEFAULT NULL,
  p_class_id         UUID DEFAULT NULL,
  p_batch_id         UUID DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_clean_email   TEXT;
  v_target_user   UUID;
  v_membership_id UUID;
  v_student_code  TEXT;
  v_invite_res    JSONB;
BEGIN
  IF NOT public.has_centre_role(p_centre_id, ARRAY['centre_admin']) THEN
    RAISE EXCEPTION 'Permission denied: Centre Admin privileges required' USING ERRCODE = '42501';
  END IF;

  v_clean_email := lower(btrim(COALESCE(p_email, '')));
  IF v_clean_email = '' OR position('@' IN v_clean_email) = 0 THEN
    RAISE EXCEPTION 'Valid student email is required' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_target_user
  FROM public.profiles
  WHERE lower(email) = v_clean_email
  LIMIT 1;

  IF v_target_user IS NULL THEN
    v_invite_res := public.create_centre_invitation(p_centre_id, v_clean_email, 'student', p_guardian_phone);
    RETURN jsonb_build_object(
      'mode', 'invited',
      'email', v_clean_email,
      'invitation', v_invite_res
    );
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);

  INSERT INTO public.centre_memberships (centre_id, user_id, role, status, approved_by, approved_at)
  VALUES (p_centre_id, v_target_user, 'student', 'active', auth.uid(), NOW())
  ON CONFLICT (centre_id, user_id) DO UPDATE
    SET status = 'active',
        updated_at = NOW()
  RETURNING id INTO v_membership_id;

  v_student_code := public.generate_centre_student_code(p_centre_id);

  INSERT INTO public.student_profiles (
    centre_id, membership_id, user_id, student_code,
    guardian_name, guardian_phone, school_or_college
  )
  VALUES (
    p_centre_id,
    v_membership_id,
    v_target_user,
    v_student_code,
    NULLIF(btrim(COALESCE(p_guardian_name, '')), ''),
    NULLIF(btrim(COALESCE(p_guardian_phone, '')), ''),
    NULLIF(btrim(COALESCE(p_school, '')), '')
  )
  ON CONFLICT (centre_id, user_id) DO UPDATE
    SET guardian_name = COALESCE(EXCLUDED.guardian_name, public.student_profiles.guardian_name),
        guardian_phone = COALESCE(EXCLUDED.guardian_phone, public.student_profiles.guardian_phone),
        school_or_college = COALESCE(EXCLUDED.school_or_college, public.student_profiles.school_or_college),
        updated_at = NOW();

  IF p_class_id IS NOT NULL THEN
    INSERT INTO public.student_enrollments (centre_id, student_membership_id, class_id, batch_id, status)
    VALUES (p_centre_id, v_membership_id, p_class_id, p_batch_id, 'active')
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'mode', 'enrolled',
    'membership_id', v_membership_id,
    'student_code', v_student_code
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

REVOKE ALL ON FUNCTION public.admin_add_centre_student(UUID, TEXT, TEXT, TEXT, TEXT, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_add_centre_student(UUID, TEXT, TEXT, TEXT, TEXT, UUID, UUID) TO authenticated;

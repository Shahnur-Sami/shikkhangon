-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 3 Automated PostgreSQL RLS Security Tests
-- ============================================================================
-- Verifies attendance isolation, public microsite views, admission_inquiries
-- isolation, teacher roster isolation, and study-materials storage policies.
-- Run after applying migrations 0001..0010. Rolled back via ROLLBACK.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_admin_a         UUID := '11111111-1111-1111-1111-111111111101';
  v_teacher_a1      UUID := '11111111-1111-1111-1111-111111111102';
  v_student_a1      UUID := '11111111-1111-1111-1111-111111111104';
  v_student_a2      UUID := '11111111-1111-1111-1111-111111111105';
  v_admin_b         UUID := '22222222-2222-2222-2222-222222222201';
  v_plan_id         UUID;

  v_centre_a        UUID := 'aaaa0000-0000-0000-0000-000000000001';
  v_centre_b        UUID := 'bbbb0000-0000-0000-0000-000000000002';
  v_centre_pend     UUID := 'cccc0000-0000-0000-0000-000000000003';

  v_m_admin_a       UUID := 'aaaa1111-0000-0000-0000-000000000001';
  v_m_t_a1          UUID := 'aaaa1111-0000-0000-0000-000000000002';
  v_m_s_a1          UUID := 'aaaa1111-0000-0000-0000-000000000004';
  v_m_s_a2          UUID := 'aaaa1111-0000-0000-0000-000000000005';
  v_m_admin_b       UUID := 'bbbb1111-0000-0000-0000-000000000001';

  v_class_a1        UUID := 'aaaa2222-0000-0000-0000-000000000001';
  v_class_a2        UUID := 'aaaa2222-0000-0000-0000-000000000002';
  v_class_a_inact   UUID := 'aaaa2222-0000-0000-0000-000000000003';
  v_class_pend      UUID := 'cccc2222-0000-0000-0000-000000000001';

  v_sub_a1          UUID := 'aaaa3333-0000-0000-0000-000000000001';
  v_sub_a_inact     UUID := 'aaaa3333-0000-0000-0000-000000000002';
  v_sub_pend        UUID := 'cccc3333-0000-0000-0000-000000000001';

  v_tp_a1           UUID := 'aaaa4444-0000-0000-0000-000000000001';
  v_tp_a_hidden     UUID := 'aaaa4444-0000-0000-0000-000000000002';
  v_tp_pend         UUID := 'cccc4444-0000-0000-0000-000000000001';

  v_sess_a1         UUID := 'aaaa6666-0000-0000-0000-000000000001';
  v_rec_a1          UUID := 'aaaa7777-0000-0000-0000-000000000001';
  v_mat_a1          UUID := 'aaaa8888-0000-0000-0000-000000000001';
  v_mat_a2          UUID := 'aaaa8888-0000-0000-0000-000000000002';
  v_inq_a1          UUID := 'aaaa9999-0000-0000-0000-000000000001';

  v_mat_path_a1     TEXT := 'aaaa0000-0000-0000-0000-000000000001/materials/11111111-1111-1111-1111-111111111101/c9.pdf';
  v_mat_path_a2     TEXT := 'aaaa0000-0000-0000-0000-000000000001/materials/11111111-1111-1111-1111-111111111101/c10.pdf';

  v_count           INTEGER;
  v_failed          BOOLEAN;
BEGIN
  SELECT id INTO v_plan_id FROM public.subscription_plans WHERE code = 'starter' LIMIT 1;

  INSERT INTO auth.users (id, email, email_confirmed_at, created_at, updated_at, aud, role)
  VALUES
    (v_admin_a,    'p3_admin@test.local',   NOW(), NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_a1, 'p3_teacher@test.local', NOW(), NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_student_a1, 'p3_st1@test.local',     NOW(), NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_student_a2, 'p3_st2@test.local',     NOW(), NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_b,    'p3_admin_b@test.local', NOW(), NOW(), NOW(), 'authenticated', 'authenticated');

  INSERT INTO public.coaching_centres (id, name, slug, status, created_by)
  VALUES
    (v_centre_a,    'Alpha Coaching',  'p3-alpha',   'active',           v_admin_a),
    (v_centre_b,    'Beta Coaching',   'p3-beta',    'active',           v_admin_b),
    (v_centre_pend, 'Pending Academy', 'p3-pending', 'pending_approval', v_admin_a);

  INSERT INTO public.centre_subscriptions (centre_id, plan_id, status, current_period_end)
  VALUES
    (v_centre_a, v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_b, v_plan_id, 'active', NOW() + INTERVAL '30 days');

  INSERT INTO public.centre_memberships (id, centre_id, user_id, role, status)
  VALUES
    (v_m_admin_a, v_centre_a, v_admin_a,    'centre_admin', 'active'),
    (v_m_t_a1,    v_centre_a, v_teacher_a1, 'teacher',      'active'),
    (v_m_s_a1,    v_centre_a, v_student_a1, 'student',      'active'),
    (v_m_s_a2,    v_centre_a, v_student_a2, 'student',      'active'),
    (v_m_admin_b, v_centre_b, v_admin_b,    'centre_admin', 'active');

  INSERT INTO public.student_profiles (centre_id, membership_id, user_id, student_code)
  VALUES
    (v_centre_a, v_m_s_a1, v_student_a1, 'P3-2026-0001'),
    (v_centre_a, v_m_s_a2, v_student_a2, 'P3-2026-0002');

  INSERT INTO public.classes (id, centre_id, name, is_active)
  VALUES
    (v_class_a1,      v_centre_a,    'Class 9',        TRUE),
    (v_class_a2,      v_centre_a,    'Class 10',       TRUE),
    (v_class_a_inact, v_centre_a,    'Archived Batch', FALSE),
    (v_class_pend,    v_centre_pend, 'Pending Class',  TRUE);

  INSERT INTO public.subjects (id, centre_id, class_id, name_bn, name_en, is_active)
  VALUES
    (v_sub_a1,      v_centre_a,    v_class_a1,   'পদার্থবিজ্ঞান', 'Physics',          TRUE),
    (v_sub_a_inact, v_centre_a,    v_class_a1,   'পুরাতন বিষয়',  'Archived Subject', FALSE),
    (v_sub_pend,    v_centre_pend, v_class_pend, 'রসায়ন',       'Pending Chem',     TRUE);

  INSERT INTO public.teacher_profiles (id, centre_id, membership_id, user_id, display_name, is_public, is_active)
  VALUES
    (v_tp_a1,       v_centre_a,    v_m_t_a1, v_teacher_a1, 'Visible Teacher', TRUE,  TRUE),
    (v_tp_a_hidden, v_centre_a,    NULL,     NULL,         'Hidden Teacher',  FALSE, TRUE),
    (v_tp_pend,     v_centre_pend, NULL,     NULL,         'Pending Teacher', TRUE,  TRUE);

  INSERT INTO public.student_enrollments (centre_id, student_membership_id, class_id)
  VALUES
    (v_centre_a, v_m_s_a1, v_class_a1),
    (v_centre_a, v_m_s_a2, v_class_a2);

  INSERT INTO public.teacher_assignments (centre_id, teacher_membership_id, class_id)
  VALUES
    (v_centre_a, v_m_t_a1, v_class_a1);

  INSERT INTO public.study_materials (id, centre_id, class_id, title, file_path, file_name, uploaded_by)
  VALUES
    (v_mat_a1, v_centre_a, v_class_a1, 'Class 9 Material',  v_mat_path_a1, 'c9.pdf',  v_admin_a),
    (v_mat_a2, v_centre_a, v_class_a2, 'Class 10 Material', v_mat_path_a2, 'c10.pdf', v_admin_a);

  INSERT INTO storage.objects (id, bucket_id, name, owner)
  VALUES
    (gen_random_uuid(), 'study-materials', v_mat_path_a1, v_admin_a),
    (gen_random_uuid(), 'study-materials', v_mat_path_a2, v_admin_a);

  INSERT INTO public.attendance_sessions (id, centre_id, class_id, taken_by)
  VALUES
    (v_sess_a1, v_centre_a, v_class_a1, v_teacher_a1);

  INSERT INTO public.attendance_records (id, centre_id, session_id, student_membership_id, status)
  VALUES
    (v_rec_a1, v_centre_a, v_sess_a1, v_m_s_a1, 'present');

  INSERT INTO public.admission_inquiries (id, centre_id, student_name, phone)
  VALUES
    (v_inq_a1, v_centre_a, 'Prospective Student', '01711111111');

  -- --------------------------------------------------------------------------
  -- 1. Teacher attendance restriction & roster isolation
  -- --------------------------------------------------------------------------
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a1::text, 'role', 'authenticated')::text, true);

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.attendance_sessions (centre_id, class_id, taken_by)
    VALUES (v_centre_a, v_class_a2, v_teacher_a1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Teacher recorded attendance for unassigned class';
  END IF;

  -- Teacher A1 sees assigned Student A1 in roster tables, NOT unassigned Student A2
  SELECT count(*) INTO v_count
  FROM public.student_profiles
  WHERE centre_id = v_centre_a AND user_id = v_student_a1;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Teacher A1 could not see assigned Student A1 profile';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.student_profiles
  WHERE centre_id = v_centre_a AND user_id = v_student_a2;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Teacher A1 saw unassigned Student A2 profile';
  END IF;

  SELECT count(*) INTO v_count
  FROM public.centre_memberships
  WHERE centre_id = v_centre_a AND user_id = v_student_a2;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Teacher A1 saw unassigned Student A2 membership';
  END IF;

  -- Teacher A1 cannot read Centre A admission inquiries (Centre Admin only)
  SELECT count(*) INTO v_count
  FROM public.admission_inquiries
  WHERE id = v_inq_a1;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Teacher A1 read admission_inquiries';
  END IF;

  -- --------------------------------------------------------------------------
  -- 2. Student attendance isolation & inquiry isolation
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a2::text, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count FROM public.attendance_records WHERE id = v_rec_a1;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Student A2 saw Student A1 attendance record';
  END IF;

  -- --------------------------------------------------------------------------
  -- 3. Student study-material table & storage authorization + cross-tenant admin inquiry check
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a1::text, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count FROM public.study_materials WHERE id = v_mat_a2;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Student A1 accessed unenrolled Class 10 material row';
  END IF;

  SELECT count(*) INTO v_count FROM storage.objects WHERE bucket_id = 'study-materials' AND name = v_mat_path_a1;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Enrolled Student A1 blocked from Class 9 study-materials object';
  END IF;

  SELECT count(*) INTO v_count FROM storage.objects WHERE bucket_id = 'study-materials' AND name = v_mat_path_a2;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Student A1 accessed unenrolled Class 10 study-materials object';
  END IF;

  SELECT count(*) INTO v_count FROM public.admission_inquiries WHERE id = v_inq_a1;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Student A1 read admission_inquiries';
  END IF;

  -- Cross-tenant Admin B cannot read or update Centre A admission inquiries
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_b::text, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count FROM public.admission_inquiries WHERE id = v_inq_a1;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: Admin B read Centre A admission_inquiries';
  END IF;

  -- --------------------------------------------------------------------------
  -- 4. Anon microsite views & private table/inquiry isolation
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  EXECUTE 'SET LOCAL ROLE anon';

  SELECT count(*) INTO v_count
  FROM public.public_coaching_centres
  WHERE id IN (v_centre_a, v_centre_pend);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: public_coaching_centres count expected 1 active, got %', v_count;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.public_centre_classes
  WHERE centre_id IN (v_centre_a, v_centre_pend);
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: public_centre_classes expected 2 active Centre A classes, got %', v_count;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.public_centre_subjects
  WHERE centre_id IN (v_centre_a, v_centre_pend);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: public_centre_subjects expected 1 active Centre A subject, got %', v_count;
  END IF;

  SELECT count(*) INTO v_count
  FROM public.public_centre_teachers
  WHERE centre_id IN (v_centre_a, v_centre_pend);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: public_centre_teachers expected 1 public active teacher, got %', v_count;
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM count(*) FROM public.student_profiles;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: anon was able to select public.student_profiles';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM count(*) FROM public.admission_inquiries;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: anon was able to select public.admission_inquiries';
  END IF;

  -- Anon can submit an admission inquiry to an active centre, NOT to a pending centre
  INSERT INTO public.admission_inquiries (centre_id, student_name, phone)
  VALUES (v_centre_a, 'Anon Lead', '01722222222');

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.admission_inquiries (centre_id, student_name, phone)
    VALUES (v_centre_pend, 'Pending Lead', '01733333333');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'PHASE 3 TEST FAILED: anon submitted admission_inquiry to pending centre';
  END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL PHASE 3 SECURITY TESTS PASSED';
END $$;

ROLLBACK;

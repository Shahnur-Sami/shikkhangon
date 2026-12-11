-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 1 Automated PostgreSQL RLS Security Tests
-- ============================================================================
-- Covers TEST A through TEST H inside a single rolled-back transaction.
-- Run against a freshly migrated Supabase/PostgreSQL database using psql or
-- Supabase SQL Editor. No permanent rows are left behind (ROLLBACK at end).
-- ============================================================================

BEGIN;

DO $$
DECLARE
  -- Test Users
  v_super_admin  UUID := '11111111-1111-1111-1111-111111111100';
  v_admin_a      UUID := '11111111-1111-1111-1111-111111111101';
  v_teacher_a1   UUID := '11111111-1111-1111-1111-111111111102';
  v_teacher_a2   UUID := '11111111-1111-1111-1111-111111111103';
  v_student_a1   UUID := '11111111-1111-1111-1111-111111111104';
  v_student_a2   UUID := '11111111-1111-1111-1111-111111111105';
  v_admin_b      UUID := '22222222-2222-2222-2222-222222222201';
  v_student_b1   UUID := '22222222-2222-2222-2222-222222222202';

  -- Centres & Plans
  v_plan_id      UUID;
  v_centre_a     UUID := 'aaaa0000-0000-0000-0000-000000000001';
  v_centre_b     UUID := 'bbbb0000-0000-0000-0000-000000000002';

  -- Memberships
  v_m_admin_a    UUID := 'aaaa1111-0000-0000-0000-000000000001';
  v_m_t_a1       UUID := 'aaaa1111-0000-0000-0000-000000000002';
  v_m_t_a2       UUID := 'aaaa1111-0000-0000-0000-000000000003';
  v_m_s_a1       UUID := 'aaaa1111-0000-0000-0000-000000000004';
  v_m_s_a2       UUID := 'aaaa1111-0000-0000-0000-000000000005';
  v_m_admin_b    UUID := 'bbbb1111-0000-0000-0000-000000000001';
  v_m_s_b1       UUID := 'bbbb1111-0000-0000-0000-000000000002';

  -- Classes, Materials, Assignments, Submissions
  v_class_a1     UUID := 'aaaa2222-0000-0000-0000-000000000001'; -- assigned to teacher_a1
  v_class_a2     UUID := 'aaaa2222-0000-0000-0000-000000000002'; -- NOT assigned to teacher_a1
  v_class_b1     UUID := 'bbbb2222-0000-0000-0000-000000000001';
  v_mat_a1       UUID := 'aaaa3333-0000-0000-0000-000000000001';
  v_mat_b1       UUID := 'bbbb3333-0000-0000-0000-000000000001';
  v_asg_a1       UUID := 'aaaa4444-0000-0000-0000-000000000001';
  v_sub_a1       UUID := 'aaaa5555-0000-0000-0000-000000000001';

  v_count        INTEGER;
  v_failed       BOOLEAN;
BEGIN
  -- --------------------------------------------------------------------------
  -- FIXTURE SEEDING (as postgres / privileged role before switching to RLS)
  -- --------------------------------------------------------------------------
  SELECT id INTO v_plan_id FROM public.subscription_plans WHERE code = 'starter' LIMIT 1;

  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at, aud, role)
  VALUES
    (v_super_admin, 'super_admin@test.local', NOW(), '{"name":"Super Admin"}'::jsonb, NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_a,     'admin_a@test.local',     NOW(), '{"name":"Admin A"}'::jsonb,     NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_a1,  'teacher_a1@test.local',  NOW(), '{"name":"Teacher A1"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_a2,  'teacher_a2@test.local',  NOW(), '{"name":"Teacher A2"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_student_a1,  'student_a1@test.local',  NOW(), '{"name":"Student A1"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_student_a2,  'student_a2@test.local',  NOW(), '{"name":"Student A2"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_b,     'admin_b@test.local',     NOW(), '{"name":"Admin B"}'::jsonb,     NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_student_b1,  'student_b1@test.local',  NOW(), '{"name":"Student B1"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated');

  UPDATE public.profiles SET platform_role = 'super_admin' WHERE id = v_super_admin;

  INSERT INTO public.coaching_centres (id, name, slug, status, created_by)
  VALUES
    (v_centre_a, 'Alpha Coaching', 'alpha-coaching', 'active', v_admin_a),
    (v_centre_b, 'Beta Coaching',  'beta-coaching',  'active', v_admin_b);

  INSERT INTO public.centre_subscriptions (centre_id, plan_id, status, current_period_end)
  VALUES
    (v_centre_a, v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_b, v_plan_id, 'active', NOW() + INTERVAL '30 days');

  INSERT INTO public.centre_memberships (id, centre_id, user_id, role, status)
  VALUES
    (v_m_admin_a, v_centre_a, v_admin_a,    'centre_admin', 'active'),
    (v_m_t_a1,    v_centre_a, v_teacher_a1, 'teacher',      'active'),
    (v_m_t_a2,    v_centre_a, v_teacher_a2, 'teacher',      'active'),
    (v_m_s_a1,    v_centre_a, v_student_a1, 'student',      'active'),
    (v_m_s_a2,    v_centre_a, v_student_a2, 'student',      'active'),
    (v_m_admin_b, v_centre_b, v_admin_b,    'centre_admin', 'active'),
    (v_m_s_b1,    v_centre_b, v_student_b1, 'student',      'active');

  INSERT INTO public.student_profiles (centre_id, membership_id, user_id, student_code)
  VALUES
    (v_centre_a, v_m_s_a1, v_student_a1, 'ALPHA-2026-0001'),
    (v_centre_a, v_m_s_a2, v_student_a2, 'ALPHA-2026-0002'),
    (v_centre_b, v_m_s_b1, v_student_b1, 'BETA-2026-0001');

  INSERT INTO public.classes (id, centre_id, name)
  VALUES
    (v_class_a1, v_centre_a, 'Class 9 Science'),
    (v_class_a2, v_centre_a, 'Class 10 Science'),
    (v_class_b1, v_centre_b, 'HSC Physics');

  INSERT INTO public.student_enrollments (centre_id, student_membership_id, class_id)
  VALUES
    (v_centre_a, v_m_s_a1, v_class_a1),
    (v_centre_a, v_m_s_a2, v_class_a2),
    (v_centre_b, v_m_s_b1, v_class_b1);

  INSERT INTO public.teacher_assignments (centre_id, teacher_membership_id, class_id)
  VALUES
    (v_centre_a, v_m_t_a1, v_class_a1),
    (v_centre_a, v_m_t_a2, v_class_a2);

  INSERT INTO public.study_materials (id, centre_id, class_id, title, file_path, file_name, uploaded_by)
  VALUES
    (v_mat_a1, v_centre_a, v_class_a2, 'Teacher A2 Notes', v_centre_a || '/materials/' || v_teacher_a2 || '/a2.pdf', 'a2.pdf', v_teacher_a2),
    (v_mat_b1, v_centre_b, v_class_b1, 'Centre B Notes',   v_centre_b || '/materials/' || v_admin_b    || '/b1.pdf', 'b1.pdf', v_admin_b);

  INSERT INTO public.assignments (id, centre_id, class_id, title, created_by)
  VALUES
    (v_asg_a1, v_centre_a, v_class_a1, 'Physics HW 1', v_teacher_a1);

  INSERT INTO public.assignment_submissions (id, centre_id, assignment_id, student_id, student_membership_id, file_path, file_name)
  VALUES
    (v_sub_a1, v_centre_a, v_asg_a1, v_student_a1, v_m_s_a1, v_centre_a || '/submissions/' || v_student_a1 || '/' || v_asg_a1 || '/hw.pdf', 'hw.pdf');

  -- --------------------------------------------------------------------------
  -- TEST A: Centre A cannot read Centre B's student records
  -- --------------------------------------------------------------------------
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a::text, 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_count FROM public.student_profiles WHERE centre_id = v_centre_b;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST A FAILED: Admin A read % student_profiles from Centre B', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- TEST B: Centre A cannot modify Centre B's materials
  -- --------------------------------------------------------------------------
  UPDATE public.study_materials SET title = 'Hacked by A' WHERE id = v_mat_b1;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST B FAILED: Admin A updated Centre B material';
  END IF;

  -- --------------------------------------------------------------------------
  -- TEST C: A teacher cannot delete another teacher's materials
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a1::text, 'role', 'authenticated')::text, true);
  DELETE FROM public.study_materials WHERE id = v_mat_a1;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST C FAILED: Teacher A1 deleted Teacher A2 material';
  END IF;

  -- --------------------------------------------------------------------------
  -- TEST D: A student cannot access another student's submissions
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a2::text, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count FROM public.assignment_submissions WHERE id = v_sub_a1;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST D FAILED: Student A2 read Student A1 submission';
  END IF;

  -- --------------------------------------------------------------------------
  -- TEST E: A normal user cannot become a Super Admin
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a1::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    UPDATE public.profiles SET platform_role = 'super_admin' WHERE id = v_student_a1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'TEST E FAILED: Normal user escalated platform_role to super_admin';
  END IF;

  -- --------------------------------------------------------------------------
  -- TEST G: A teacher cannot access unassigned classes
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a1::text, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count FROM public.classes WHERE id = v_class_a2;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST G FAILED: Teacher A1 saw unassigned class A2';
  END IF;

  -- --------------------------------------------------------------------------
  -- TEST H: A user cannot change their centre membership role
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a1::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    UPDATE public.centre_memberships SET role = 'centre_admin' WHERE id = v_m_s_a1;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count = 0 THEN
      v_failed := TRUE; -- Blocked silently by RLS USING/WITH CHECK
    END IF;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE; -- Blocked explicitly by trigger
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'TEST H FAILED: Student A1 changed own membership role';
  END IF;

  -- Even a Centre Admin cannot alter their own role via UPDATE
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    UPDATE public.centre_memberships SET role = 'student' WHERE id = v_m_admin_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'TEST H FAILED: Admin A altered own membership role';
  END IF;

  -- --------------------------------------------------------------------------
  -- TEST F: A suspended centre cannot access protected resources
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_super_admin::text, 'role', 'authenticated')::text, true);
  UPDATE public.coaching_centres SET status = 'suspended' WHERE id = v_centre_a;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'TEST F FAILED: Super Admin could not suspend Centre A';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a1::text, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count FROM public.study_materials WHERE centre_id = v_centre_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST F FAILED: Student accessed study_materials of suspended centre';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a::text, 'role', 'authenticated')::text, true);
  SELECT count(*) INTO v_count FROM public.student_profiles WHERE centre_id = v_centre_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'TEST F FAILED: Admin accessed student_profiles of suspended centre';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'ALL PHASE 1 SECURITY TESTS (A-H) PASSED';
END $$;

ROLLBACK;

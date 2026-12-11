-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 4A Pre-Deployment Security & Storage Tests
-- ============================================================================
-- Comprehensive verification suite covering migrations 0001 through 0014:
--   1. Register overload cleanup, Super Admin separation, bucket MIME & ACLs
--   2. Cross-centre access denial & unauthorized Centre Admin mutations
--   3. Teacher material ownership & assigned-class assignment restrictions
--   4. Student enrollment, profile locks, submission forgery/edit/delete locks
--   5. Private & onboarding Storage bucket RLS & MIME configuration checks
--   6. Pending membership, onboarding, registration & invitation lifecycle
--   7. Migration 0014 remediation checks (SEC-001, 002, 004, 010, 011)
--   8. Anon public microsite isolation
--
-- Scope Limits (NOT COVERED by single-session rolled-back SQL):
--   - True concurrent two-session race tests (FOR UPDATE on accept_centre_invitation,
--     concurrent register_coaching_centre partial-unique-index races, and concurrent
--     same-centre assignments.file_path collision races).
--   - HTTP Storage API MIME rejection (content-type validation on assignments /
--     assignment-submissions / centre-assets is verified at bucket config here).
--   - Runtime Storage DELETE enforcement is NOT tested by direct SQL
--     (blocked by Supabase storage.protect_delete()); it requires separate
--     authenticated Storage API integration tests. Storage DELETE policies
--     are verified at the pg_policies catalog level in CHECK 1c below.
--
-- Runs in an isolated transaction and finishes with ROLLBACK so zero rows
-- persist in the database. Execute as postgres in Supabase SQL Editor or psql.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_plan_id         UUID;

  -- Users
  v_super_admin     UUID := '99990000-0000-0000-0000-000000000001';
  v_admin_a         UUID := '99990000-0000-0000-0000-000000000002';
  v_teacher_a1      UUID := '99990000-0000-0000-0000-000000000003';
  v_teacher_a2      UUID := '99990000-0000-0000-0000-000000000004';
  v_student_a1      UUID := '99990000-0000-0000-0000-000000000005';
  v_student_a2      UUID := '99990000-0000-0000-0000-000000000006';
  v_pending_user    UUID := '99990000-0000-0000-0000-000000000007';
  v_admin_b         UUID := '99990000-0000-0000-0000-000000000008';
  v_admin_pend      UUID := '99990000-0000-0000-0000-000000000009';
  v_admin_susp      UUID := '99990000-0000-0000-0000-000000000010';
  v_reg_user        UUID := '99990000-0000-0000-0000-000000000011';
  v_invitee_user    UUID := '99990000-0000-0000-0000-000000000012';
  v_unconf_user     UUID := '99990000-0000-0000-0000-000000000013';
  v_coadmin_a       UUID := '99990000-0000-0000-0000-000000000014';

  -- Centres
  v_centre_a        UUID := '9999aaaa-0000-0000-0000-000000000001';
  v_centre_b        UUID := '9999bbbb-0000-0000-0000-000000000002';
  v_centre_pend     UUID := '9999cccc-0000-0000-0000-000000000003';
  v_centre_susp     UUID := '9999dddd-0000-0000-0000-000000000004';

  -- Memberships
  v_m_admin_a       UUID := '9999aaaa-1111-0000-0000-000000000001';
  v_m_t_a1          UUID := '9999aaaa-1111-0000-0000-000000000002';
  v_m_t_a2          UUID := '9999aaaa-1111-0000-0000-000000000003';
  v_m_s_a1          UUID := '9999aaaa-1111-0000-0000-000000000004';
  v_m_s_a2          UUID := '9999aaaa-1111-0000-0000-000000000005';
  v_m_pend_a        UUID := '9999aaaa-1111-0000-0000-000000000006';
  v_m_admin_b       UUID := '9999bbbb-1111-0000-0000-000000000001';
  v_m_admin_p       UUID := '9999cccc-1111-0000-0000-000000000001';
  v_m_admin_s       UUID := '9999dddd-1111-0000-0000-000000000001';
  v_m_coadmin_a     UUID := '9999aaaa-1111-0000-0000-000000000007';

  -- Classes, Materials, Assignments, Submissions
  v_class_a1        UUID := '9999aaaa-2222-0000-0000-000000000001';
  v_class_a2        UUID := '9999aaaa-2222-0000-0000-000000000002';
  v_class_b1        UUID := '9999bbbb-2222-0000-0000-000000000001';

  v_mat_a1          UUID := '9999aaaa-3333-0000-0000-000000000001';
  v_mat_a2          UUID := '9999aaaa-3333-0000-0000-000000000002';
  v_asg_a1          UUID := '9999aaaa-4444-0000-0000-000000000001'; -- class a1, teacher_a1
  v_asg_a2          UUID := '9999aaaa-4444-0000-0000-000000000002'; -- class a2, teacher_a2 (unassigned to teacher_a1 / unenrolled for student_a1)
  v_asg_a1_t2       UUID := '9999aaaa-4444-0000-0000-000000000003'; -- class a1, created_by teacher_a2
  v_asg_a1_unpub    UUID := '9999aaaa-4444-0000-0000-000000000004'; -- class a1, unpublished
  v_sub_a1          UUID := '9999aaaa-5555-0000-0000-000000000001';

  -- Storage Paths
  v_mat_path_a1     TEXT := '9999aaaa-0000-0000-0000-000000000001/materials/99990000-0000-0000-0000-000000000003/file1.pdf';
  v_mat_path_a2     TEXT := '9999aaaa-0000-0000-0000-000000000001/materials/99990000-0000-0000-0000-000000000004/file2.pdf';
  v_asg_path_a1     TEXT := '9999aaaa-0000-0000-0000-000000000001/assignments/asg1.pdf';
  v_asg_path_a2     TEXT := '9999aaaa-0000-0000-0000-000000000001/assignments/asg2.pdf';
  v_asg_path_a1_t2  TEXT := '9999aaaa-0000-0000-0000-000000000001/assignments/asg1_t2.pdf';
  v_sub_path_a1     TEXT := '9999aaaa-0000-0000-0000-000000000001/submissions/99990000-0000-0000-0000-000000000005/9999aaaa-4444-0000-0000-000000000001/sub1.pdf';
  v_sub_path_valid  TEXT := '9999aaaa-0000-0000-0000-000000000001/submissions/99990000-0000-0000-0000-000000000005/9999aaaa-4444-0000-0000-000000000001/valid_tmp.pdf';
  v_pay_path_b      TEXT := '9999bbbb-0000-0000-0000-000000000002/payment-proofs/receipt.png';
  v_pend_asset      TEXT := '9999cccc-0000-0000-0000-000000000003/assets/logo.png';
  v_susp_token      TEXT := 'p4a-susp-centre-invite-token-001';

  v_count           INTEGER;
  v_failed          BOOLEAN;
  v_bool            BOOLEAN;
  v_mimes           TEXT[];
  v_policy_cmd      TEXT;
  v_policy_perm     TEXT;
  v_policy_roles    NAME[];
  v_policy_qual     TEXT;
  v_rpc_res         JSONB;
  v_invite_token    TEXT;
  v_staff_inv_tok   TEXT;
  v_unconf_tok      TEXT;
  v_rpc_setting     TEXT;
  v_txt             TEXT;
BEGIN
  SELECT id INTO v_plan_id FROM public.subscription_plans WHERE code = 'starter' LIMIT 1;
  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'Starter subscription plan missing (migration 0001 must be applied)';
  END IF;

  -- Seed auth users (auto-creates profiles via handle_new_user trigger)
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at, aud, role)
  VALUES
    (v_super_admin,  'p4a_sa@test.local',      NOW(), '{"name":"Super Admin"}'::jsonb,   NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_a,      'p4a_adma@test.local',    NOW(), '{"name":"Admin A"}'::jsonb,       NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_a1,   'p4a_t1@test.local',      NOW(), '{"name":"Teacher A1"}'::jsonb,    NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_a2,   'p4a_t2@test.local',      NOW(), '{"name":"Teacher A2"}'::jsonb,    NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_student_a1,   'p4a_s1@test.local',      NOW(), '{"name":"Student A1"}'::jsonb,    NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_student_a2,   'p4a_s2@test.local',      NOW(), '{"name":"Student A2"}'::jsonb,    NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_pending_user, 'p4a_pend@test.local',    NOW(), '{"name":"Pending User"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_b,      'p4a_admb@test.local',    NOW(), '{"name":"Admin B"}'::jsonb,       NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_pend,   'p4a_admp@test.local',    NOW(), '{"name":"Pending Admin"}'::jsonb, NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_susp,   'p4a_adms@test.local',    NOW(), '{"name":"Susp Admin"}'::jsonb,    NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_reg_user,     'p4a_reg@test.local',     NOW(), '{"name":"Reg User"}'::jsonb,      NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_invitee_user, 'invitee_p4a@test.local', NOW(), '{"name":"Invitee"}'::jsonb,       NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_unconf_user,  'unconf_p4a@test.local',  NULL,  '{"name":"Unconfirmed"}'::jsonb,   NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_coadmin_a,    'coadmin_a@test.local',   NOW(), '{"name":"Co-Admin A"}'::jsonb,    NOW(), NOW(), 'authenticated', 'authenticated');

  UPDATE public.profiles SET platform_role = 'super_admin' WHERE id = v_super_admin;

  INSERT INTO public.coaching_centres (id, name, slug, status, created_by)
  VALUES
    (v_centre_a,    'Phase4A Alpha Centre',   'p4a-alpha-centre',   'active',           v_admin_a),
    (v_centre_b,    'Phase4A Beta Centre',    'p4a-beta-centre',    'active',           v_admin_b),
    (v_centre_pend, 'Phase4A Pending Centre', 'p4a-pending-centre', 'pending_approval', v_admin_pend),
    (v_centre_susp, 'Phase4A Susp Centre',    'p4a-susp-centre',    'suspended',        v_admin_susp);

  -- Active centres require valid centre_subscriptions for is_centre_active() to return TRUE
  INSERT INTO public.centre_subscriptions (centre_id, plan_id, status, current_period_end)
  VALUES
    (v_centre_a,    v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_b,    v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_susp, v_plan_id, 'active', NOW() + INTERVAL '30 days');

  INSERT INTO public.centre_memberships (id, centre_id, user_id, role, status)
  VALUES
    (v_m_admin_a, v_centre_a,    v_admin_a,      'centre_admin', 'active'),
    (v_m_t_a1,    v_centre_a,    v_teacher_a1,   'teacher',      'active'),
    (v_m_t_a2,    v_centre_a,    v_teacher_a2,   'teacher',      'active'),
    (v_m_s_a1,    v_centre_a,    v_student_a1,   'student',      'active'),
    (v_m_s_a2,    v_centre_a,    v_student_a2,   'student',      'active'),
    (v_m_pend_a,  v_centre_a,    v_pending_user, 'student',      'pending'),
    (v_m_admin_b,   v_centre_b,    v_admin_b,      'centre_admin', 'active'),
    (v_m_admin_p,   v_centre_pend, v_admin_pend,   'centre_admin', 'active'),
    (v_m_admin_s,   v_centre_susp, v_admin_susp,   'centre_admin', 'active'),
    (v_m_coadmin_a, v_centre_a,    v_coadmin_a,    'centre_admin', 'active');

  INSERT INTO public.student_profiles (centre_id, membership_id, user_id, student_code)
  VALUES
    (v_centre_a, v_m_s_a1, v_student_a1, 'P4A-0001'),
    (v_centre_a, v_m_s_a2, v_student_a2, 'P4A-0002');

  INSERT INTO public.teacher_profiles (centre_id, membership_id, user_id, display_name, is_public, is_active)
  VALUES
    (v_centre_a,    v_m_t_a1, v_teacher_a1, 'Dr. Alpha One',  TRUE, TRUE),
    (v_centre_pend, NULL,     NULL,         'Hidden Pending', TRUE, TRUE);

  INSERT INTO public.classes (id, centre_id, name, is_active)
  VALUES
    (v_class_a1, v_centre_a, 'HSC Physics',    TRUE),
    (v_class_a2, v_centre_a, 'HSC Chemistry',  TRUE),
    (v_class_b1, v_centre_b, 'Beta SSC Batch', TRUE);

  -- Teacher A1 assigned only to Class A1; Teacher A2 assigned to Class A1 and Class A2
  INSERT INTO public.teacher_assignments (centre_id, teacher_membership_id, class_id, is_active)
  VALUES
    (v_centre_a, v_m_t_a1, v_class_a1, TRUE),
    (v_centre_a, v_m_t_a2, v_class_a1, TRUE),
    (v_centre_a, v_m_t_a2, v_class_a2, TRUE);

  -- Student A1 enrolled only in Class A1
  INSERT INTO public.student_enrollments (centre_id, student_membership_id, class_id, status)
  VALUES (v_centre_a, v_m_s_a1, v_class_a1, 'active');

  INSERT INTO public.study_materials (id, centre_id, class_id, title, material_type, file_path, file_name, uploaded_by)
  VALUES
    (v_mat_a1, v_centre_a, v_class_a1, 'Alpha Physics Note',   'pdf_notes', v_mat_path_a1, 'file1.pdf', v_teacher_a1),
    (v_mat_a2, v_centre_a, v_class_a2, 'Alpha Chemistry Note', 'pdf_notes', v_mat_path_a2, 'file2.pdf', v_teacher_a2);

  INSERT INTO public.assignments (id, centre_id, class_id, title, file_path, file_name, is_published, created_by)
  VALUES
    (v_asg_a1,       v_centre_a, v_class_a1, 'Physics HW 1',       v_asg_path_a1,    'asg1.pdf',    TRUE,  v_teacher_a1),
    (v_asg_a2,       v_centre_a, v_class_a2, 'Chemistry HW 2',     v_asg_path_a2,    'asg2.pdf',    TRUE,  v_teacher_a2),
    (v_asg_a1_t2,    v_centre_a, v_class_a1, 'Physics HW 2 (T2)',  v_asg_path_a1_t2, 'asg1_t2.pdf', TRUE,  v_teacher_a2),
    (v_asg_a1_unpub, v_centre_a, v_class_a1, 'Draft Physics HW',   NULL,             NULL,          FALSE, v_teacher_a1);

  INSERT INTO public.assignment_submissions (
    id, centre_id, assignment_id, student_id, student_membership_id,
    file_path, file_name, is_reviewed, feedback_released
  )
  VALUES (
    v_sub_a1, v_centre_a, v_asg_a1, v_student_a1, v_m_s_a1,
    v_sub_path_a1, 'sub1.pdf', FALSE, FALSE
  );

  -- Pre-seed an invitation belonging to a suspended centre to verify accept_centre_invitation rejection
  INSERT INTO public.centre_invitations (centre_id, email, role, token_hash, invited_by)
  VALUES (
    v_centre_susp,
    'invitee_p4a@test.local',
    'student',
    encode(sha256(convert_to(v_susp_token, 'UTF8')), 'hex'),
    v_admin_susp
  );

  INSERT INTO storage.objects (id, bucket_id, name, owner)
  VALUES
    (gen_random_uuid(), 'study-materials',        v_mat_path_a1,    v_teacher_a1),
    (gen_random_uuid(), 'study-materials',        v_mat_path_a2,    v_teacher_a2),
    (gen_random_uuid(), 'assignments',            v_asg_path_a1,    v_teacher_a1),
    (gen_random_uuid(), 'assignments',            v_asg_path_a2,    v_teacher_a2),
    (gen_random_uuid(), 'assignments',            v_asg_path_a1_t2, v_teacher_a2),
    (gen_random_uuid(), 'assignment-submissions', v_sub_path_a1,    v_student_a1),
    (gen_random_uuid(), 'payment-proofs',         v_pay_path_b,     v_admin_b);

  -- --------------------------------------------------------------------------
  -- 1. CHECK single 12-arg register_coaching_centre() signature exists (0010)
  -- --------------------------------------------------------------------------
  SELECT COUNT(*) INTO v_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'register_coaching_centre';
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 1 FAILED: Expected exactly 1 register_coaching_centre overload, got %', v_count;
  END IF;

  -- Verify centre-assets bucket MIME configuration excludes SVG (0010 Sec 11)
  -- (HTTP upload MIME enforcement is NOT COVERED by direct SQL storage.objects tests)
  SELECT allowed_mime_types INTO v_mimes FROM storage.buckets WHERE id = 'centre-assets';
  IF v_mimes IS NULL OR ('image/svg+xml' = ANY(v_mimes)) OR NOT ('image/png' = ANY(v_mimes)) THEN
    RAISE EXCEPTION 'CHECK 1b FAILED: centre-assets allowed_mime_types unexpected: %', v_mimes;
  END IF;

  -- Verify assignments & assignment-submissions MIME allowlists (0014 SEC-003)
  SELECT allowed_mime_types INTO v_mimes FROM storage.buckets WHERE id = 'assignments';
  IF v_mimes IS NULL OR ('text/html' = ANY(v_mimes)) OR ('image/svg+xml' = ANY(v_mimes))
     OR NOT ('application/pdf' = ANY(v_mimes)) THEN
    RAISE EXCEPTION 'CHECK 1b2 FAILED: assignments allowed_mime_types unexpected: %', v_mimes;
  END IF;

  SELECT allowed_mime_types INTO v_mimes FROM storage.buckets WHERE id = 'assignment-submissions';
  IF v_mimes IS NULL OR ('text/html' = ANY(v_mimes)) OR ('image/svg+xml' = ANY(v_mimes))
     OR NOT ('application/pdf' = ANY(v_mimes)) THEN
    RAISE EXCEPTION 'CHECK 1b3 FAILED: assignment-submissions allowed_mime_types unexpected: %', v_mimes;
  END IF;

  -- --------------------------------------------------------------------------
  -- 1c. CHECK storage.objects DELETE policies in pg_policies (0010 Sec 12)
  --     Runtime DELETE on storage.objects is blocked in SQL by storage.protect_delete()
  --     and must be tested via authenticated Storage HTTP API integration tests.
  -- --------------------------------------------------------------------------
  -- 1c-i: assignments DELETE policy (replaces CHECK 3l)
  SELECT cmd, permissive, roles, qual
  INTO v_policy_cmd, v_policy_perm, v_policy_roles, v_policy_qual
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND policyname = 'Centre admins and teachers delete assignment files';
  IF NOT FOUND
     OR v_policy_cmd <> 'DELETE'
     OR v_policy_perm <> 'PERMISSIVE'
     OR v_policy_roles <> ARRAY['authenticated']::name[]
     OR v_policy_qual IS NULL
     OR v_policy_qual !~* '''assignments'''
     OR v_policy_qual NOT ILIKE '%foldername%'
     OR v_policy_qual NOT ILIKE '%has_centre_role%'
     OR v_policy_qual NOT ILIKE '%centre_admin%'
     OR v_policy_qual NOT ILIKE '%teacher%'
     OR v_policy_qual NOT ILIKE '%created_by%'
     OR v_policy_qual NOT ILIKE '%IS DISTINCT FROM%'
     OR v_policy_qual NOT ILIKE '%auth.uid()%' THEN
    RAISE EXCEPTION 'CHECK 1c-i FAILED: Missing or weakened assignments DELETE policy (cmd=%, roles=%, qual=%)',
      v_policy_cmd, v_policy_roles, v_policy_qual;
  END IF;

  -- 1c-ii: assignment-submissions DELETE policy (replaces CHECK 4e & CHECK 4u)
  SELECT cmd, permissive, roles, qual
  INTO v_policy_cmd, v_policy_perm, v_policy_roles, v_policy_qual
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND policyname = 'Students delete own submission files or centre admins delete';
  IF NOT FOUND
     OR v_policy_cmd <> 'DELETE'
     OR v_policy_perm <> 'PERMISSIVE'
     OR v_policy_roles <> ARRAY['authenticated']::name[]
     OR v_policy_qual IS NULL
     OR v_policy_qual !~* '''assignment-submissions'''
     OR v_policy_qual !~* '''submissions'''
     OR v_policy_qual NOT ILIKE '%centre_admin%'
     OR v_policy_qual NOT ILIKE '%student%'
     OR v_policy_qual NOT ILIKE '%assignment_submissions%'
     OR v_policy_qual NOT ILIKE '%is_reviewed%'
     OR v_policy_qual NOT ILIKE '%auth.uid()%' THEN
    RAISE EXCEPTION 'CHECK 1c-ii FAILED: Missing or weakened assignment-submissions DELETE policy (cmd=%, roles=%, qual=%)',
      v_policy_cmd, v_policy_roles, v_policy_qual;
  END IF;

  -- 1c-iii: centre-assets DELETE policy (replaces CHECK 5b3)
  SELECT cmd, permissive, roles, qual
  INTO v_policy_cmd, v_policy_perm, v_policy_roles, v_policy_qual
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND policyname = 'Centre admins delete own centre assets';
  IF NOT FOUND
     OR v_policy_cmd <> 'DELETE'
     OR v_policy_perm <> 'PERMISSIVE'
     OR v_policy_roles <> ARRAY['authenticated']::name[]
     OR v_policy_qual IS NULL
     OR v_policy_qual !~* '''centre-assets'''
     OR v_policy_qual !~* '''assets'''
     OR v_policy_qual NOT ILIKE '%coaching_centres%'
     OR v_policy_qual NOT ILIKE '%pending_approval%'
     OR v_policy_qual NOT ILIKE '%active%'
     OR v_policy_qual NOT ILIKE '%centre_admin%'
     OR v_policy_qual NOT ILIKE '%auth.uid()%'
     OR v_policy_qual ILIKE '%suspended%' THEN
    RAISE EXCEPTION 'CHECK 1c-iii FAILED: Missing or weakened centre-assets DELETE policy (cmd=%, roles=%, qual=%)',
      v_policy_cmd, v_policy_roles, v_policy_qual;
  END IF;

  -- 1c-iv: Verify no obsolete, duplicate, or unscoped DELETE/ALL policies remain for these buckets
  SELECT COUNT(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND cmd IN ('DELETE', 'ALL')
    AND (
      policyname IN (
        'Centre admins delete centre assets',
        'Centre admins delete own assignment files',
        'Students delete own assignment submissions'
      )
      OR (
        policyname NOT IN (
          'Centre admins and teachers delete assignment files',
          'Students delete own submission files or centre admins delete',
          'Centre admins delete own centre assets'
        )
        AND (
          qual IS NULL
          OR qual !~* 'bucket_id'
          OR qual ~* '''assignments'''
          OR qual ~* '''assignment-submissions'''
          OR qual ~* '''centre-assets'''
        )
      )
    );
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 1c-iv FAILED: Found % unexpected/obsolete DELETE or ALL policies on storage.objects', v_count;
  END IF;

  -- Switch to authenticated role for RLS tests
  SET LOCAL ROLE authenticated;

  -- --------------------------------------------------------------------------
  -- 2. CHECK Centre Admin boundaries, RPC guards & assignment management
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.classes (centre_id, name) VALUES (v_centre_b, 'Injected Class');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 2a FAILED: Admin A inserted class into Centre B';
  END IF;

  -- Admin A cannot self-activate or change status of own centre directly
  v_failed := FALSE;
  BEGIN
    UPDATE public.coaching_centres SET status = 'suspended' WHERE id = v_centre_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 2b FAILED: Admin A changed coaching_centres status directly';
  END IF;

  -- Admin A cannot convert an existing teacher to student via admin_add_centre_student (0010 Sec 10)
  v_failed := FALSE;
  BEGIN
    PERFORM public.admin_add_centre_student(v_centre_a, 'p4a_t1@test.local');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 2c FAILED: admin_add_centre_student allowed converting active teacher role';
  END IF;

  -- Admin A can create invitations via 4-arg RPC (verifies extensions search_path)
  SELECT public.create_centre_invitation(v_centre_a, 'invitee_p4a@test.local', 'student', NULL)
  INTO v_rpc_res;
  v_invite_token := v_rpc_res->>'token';
  IF COALESCE(LENGTH(v_invite_token), 0) < 16 THEN
    RAISE EXCEPTION 'CHECK 2d FAILED: create_centre_invitation failed to return token';
  END IF;

  SELECT public.create_centre_invitation(v_centre_a, 'p4a_t1@test.local', 'student', NULL)
  INTO v_rpc_res;
  v_staff_inv_tok := v_rpc_res->>'token';

  SELECT public.create_centre_invitation(v_centre_a, 'unconf_p4a@test.local', 'student', NULL)
  INTO v_rpc_res;
  v_unconf_tok := v_rpc_res->>'token';

  -- Admin A retains authorized management of all assignments inside Centre A
  UPDATE public.assignments SET title = 'Physics HW 2 (Admin Updated)' WHERE id = v_asg_a1_t2;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 2e FAILED: Admin A blocked from updating Centre A assignment';
  END IF;

  -- --------------------------------------------------------------------------
  -- 3. CHECK teacher material ownership & assignment scope/ownership (0010 Sec 6, 12a, 12b)
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a1, 'role', 'authenticated')::text, true);

  SELECT COUNT(*) INTO v_count
  FROM public.study_materials
  WHERE centre_id = v_centre_a;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'CHECK 3a FAILED: Teacher A1 should view all 2 Centre A materials, got %', v_count;
  END IF;

  UPDATE public.study_materials SET title = 'Modified by Owner' WHERE id = v_mat_a1;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 3b FAILED: Teacher A1 could not update own material';
  END IF;

  UPDATE public.study_materials SET title = 'Hijacked' WHERE id = v_mat_a2;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3c FAILED: Teacher A1 updated Teacher A2 material';
  END IF;

  DELETE FROM public.study_materials WHERE id = v_mat_a2;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3d FAILED: Teacher A1 deleted Teacher A2 material';
  END IF;

  -- Teacher A1 cannot read Centre B private payment proofs
  SELECT COUNT(*) INTO v_count
  FROM storage.objects
  WHERE bucket_id = 'payment-proofs' AND name = v_pay_path_b;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3e FAILED: Teacher A1 read Centre B payment-proofs object';
  END IF;

  -- Teacher A1 cannot read unassigned Class A2 assignment row or its storage file
  SELECT COUNT(*) INTO v_count FROM public.assignments WHERE id = v_asg_a2;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3f FAILED: Teacher A1 saw unassigned Class A2 assignment row';
  END IF;

  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'assignments' AND name = v_asg_path_a2;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3g FAILED: Teacher A1 read unassigned Class A2 assignment storage file';
  END IF;

  -- Teacher A1 CAN read Class A1 assignment created by Teacher A2 & its storage file,
  -- but CANNOT update/delete that assignment or delete its storage object (0 rows under USING)
  SELECT COUNT(*) INTO v_count FROM public.assignments WHERE id = v_asg_a1_t2;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 3h FAILED: Teacher A1 should see Class A1 assignment created by Teacher A2';
  END IF;

  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'assignments' AND name = v_asg_path_a1_t2;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 3i FAILED: Assigned Teacher A1 blocked from Class A1 assignment storage file';
  END IF;

  UPDATE public.assignments SET title = 'Teacher A1 Hijack' WHERE id = v_asg_a1_t2;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3j FAILED: Teacher A1 updated Teacher A2 assignment';
  END IF;

  DELETE FROM public.assignments WHERE id = v_asg_a1_t2;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3k FAILED: Teacher A1 deleted Teacher A2 assignment';
  END IF;

  -- CHECK 3l (Storage DELETE on 'assignments' blocked in SQL by storage.protect_delete()):
  -- Policy expression ('Centre admins and teachers delete assignment files') verified in CHECK 1c-i;
  -- runtime DELETE must be verified via authenticated Storage HTTP API integration test.

  -- --------------------------------------------------------------------------
  -- 4. CHECK student storage paths, profile locks, submission forge/edit/delete
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a1, 'role', 'authenticated')::text, true);

  -- Study-materials & assignments storage scope
  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'study-materials' AND name = v_mat_path_a1;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4a FAILED: Enrolled Student A1 blocked from Class A1 study material file';
  END IF;

  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'study-materials' AND name = v_mat_path_a2;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 4b FAILED: Student A1 accessed unenrolled Class A2 study material file';
  END IF;

  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'assignments' AND name = v_asg_path_a1;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4c FAILED: Enrolled Student A1 blocked from Class A1 assignment file';
  END IF;

  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'assignments' AND name = v_asg_path_a2;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 4d FAILED: Student A1 accessed unenrolled Class A2 assignment file';
  END IF;

  -- Assignment-submissions storage path checks (valid upload + 4 rejections;
  -- CHECK 4e unreviewed DELETE is blocked in SQL by storage.protect_delete(),
  -- verified in pg_policies at CHECK 1c-ii & tested via Storage HTTP API)
  INSERT INTO storage.objects (id, bucket_id, name, owner)
  VALUES (gen_random_uuid(), 'assignment-submissions', v_sub_path_valid, v_student_a1);

  -- Reject unenrolled assignment upload
  v_failed := FALSE;
  BEGIN
    INSERT INTO storage.objects (id, bucket_id, name, owner)
    VALUES (gen_random_uuid(), 'assignment-submissions', v_centre_a || '/submissions/' || v_student_a1 || '/' || v_asg_a2 || '/x.pdf', v_student_a1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4f FAILED: Student A1 uploaded submission to unenrolled assignment';
  END IF;

  -- Reject unpublished assignment upload
  v_failed := FALSE;
  BEGIN
    INSERT INTO storage.objects (id, bucket_id, name, owner)
    VALUES (gen_random_uuid(), 'assignment-submissions', v_centre_a || '/submissions/' || v_student_a1 || '/' || v_asg_a1_unpub || '/x.pdf', v_student_a1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4g FAILED: Student A1 uploaded submission to unpublished assignment';
  END IF;

  -- Reject spoofed student UID in segment [3]
  v_failed := FALSE;
  BEGIN
    INSERT INTO storage.objects (id, bucket_id, name, owner)
    VALUES (gen_random_uuid(), 'assignment-submissions', v_centre_a || '/submissions/' || v_student_a2 || '/' || v_asg_a1 || '/x.pdf', v_student_a1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4h FAILED: Student A1 uploaded submission under another student UID';
  END IF;

  -- Reject wrong prefix in segment [2]
  v_failed := FALSE;
  BEGIN
    INSERT INTO storage.objects (id, bucket_id, name, owner)
    VALUES (gen_random_uuid(), 'assignment-submissions', v_centre_a || '/wrongprefix/' || v_student_a1 || '/' || v_asg_a1 || '/x.pdf', v_student_a1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4i FAILED: Student A1 uploaded submission with wrong path prefix';
  END IF;

  -- Student profile edit & protected student_code lock (0010 Sec 4)
  UPDATE public.student_profiles
  SET guardian_name = 'Updated Guardian'
  WHERE centre_id = v_centre_a AND user_id = v_student_a1;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4j FAILED: Student A1 could not update own guardian_name';
  END IF;

  v_failed := FALSE;
  BEGIN
    UPDATE public.student_profiles
    SET student_code = 'HACKED-9999'
    WHERE centre_id = v_centre_a AND user_id = v_student_a1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4k FAILED: Student A1 modified protected student_code';
  END IF;

  -- Student submission INSERT forging checks (is_reviewed, feedback_released, marks, reviewed_by, reviewed_at, admin_remarks)
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.assignment_submissions (centre_id, assignment_id, student_id, student_membership_id, file_path, file_name, is_reviewed)
    VALUES (v_centre_a, v_asg_a1_t2, v_student_a1, v_m_s_a1, v_sub_path_valid, 'f1.pdf', TRUE);
  EXCEPTION WHEN insufficient_privilege THEN v_failed := TRUE; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'CHECK 4l FAILED: Student forged is_reviewed=TRUE on INSERT'; END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.assignment_submissions (centre_id, assignment_id, student_id, student_membership_id, file_path, file_name, feedback_released)
    VALUES (v_centre_a, v_asg_a1_t2, v_student_a1, v_m_s_a1, v_sub_path_valid, 'f2.pdf', TRUE);
  EXCEPTION WHEN insufficient_privilege THEN v_failed := TRUE; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'CHECK 4m FAILED: Student forged feedback_released=TRUE on INSERT'; END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.assignment_submissions (centre_id, assignment_id, student_id, student_membership_id, file_path, file_name, marks)
    VALUES (v_centre_a, v_asg_a1_t2, v_student_a1, v_m_s_a1, v_sub_path_valid, 'f3.pdf', 100);
  EXCEPTION WHEN insufficient_privilege THEN v_failed := TRUE; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'CHECK 4n FAILED: Student forged marks on INSERT'; END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.assignment_submissions (centre_id, assignment_id, student_id, student_membership_id, file_path, file_name, reviewed_by, reviewed_at, admin_remarks)
    VALUES (v_centre_a, v_asg_a1_t2, v_student_a1, v_m_s_a1, v_sub_path_valid, 'f4.pdf', v_teacher_a1, NOW(), 'Fake A+');
  EXCEPTION WHEN insufficient_privilege THEN v_failed := TRUE; END;
  IF NOT v_failed THEN RAISE EXCEPTION 'CHECK 4o FAILED: Student forged reviewer/remarks on INSERT'; END IF;

  -- Valid submission INSERT omitting feedback_released succeeds with DEFAULT FALSE
  INSERT INTO public.assignment_submissions (centre_id, assignment_id, student_id, student_membership_id, file_path, file_name)
  VALUES (v_centre_a, v_asg_a1_t2, v_student_a1, v_m_s_a1, v_sub_path_valid, 'valid.pdf');

  SELECT feedback_released INTO v_bool
  FROM public.assignment_submissions
  WHERE assignment_id = v_asg_a1_t2 AND student_id = v_student_a1;
  IF v_bool IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'CHECK 4p FAILED: Omitting feedback_released did not default to FALSE';
  END IF;

  -- Pre-review student UPDATE of file_name allowed; grading-field UPDATE rejected
  UPDATE public.assignment_submissions
  SET file_name = 'sub1_updated.pdf'
  WHERE id = v_sub_a1;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4q FAILED: Student A1 blocked from updating own unreviewed submission';
  END IF;

  v_failed := FALSE;
  BEGIN
    UPDATE public.assignment_submissions SET marks = 99 WHERE id = v_sub_a1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4r FAILED: Student A1 updated marks on unreviewed submission';
  END IF;

  -- Assigned Teacher A1 grades v_sub_a1
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a1, 'role', 'authenticated')::text, true);
  UPDATE public.assignment_submissions
  SET is_reviewed = TRUE, marks = 88, max_marks = 100, feedback_released = TRUE,
      reviewed_by = v_teacher_a1, reviewed_at = NOW(), admin_remarks = 'Well done'
  WHERE id = v_sub_a1;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4s FAILED: Assigned Teacher A1 could not grade submission';
  END IF;

  -- Once reviewed, Student A1 cannot edit submission (0 rows via USING is_reviewed=FALSE).
  -- CHECK 4u (reviewed submission storage DELETE) is blocked in SQL by storage.protect_delete();
  -- policy is_reviewed lock is verified in CHECK 1c-ii & requires Storage HTTP API testing.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a1, 'role', 'authenticated')::text, true);
  UPDATE public.assignment_submissions
  SET file_name = 'tamper_after_grade.pdf'
  WHERE id = v_sub_a1;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 4t FAILED: Student A1 modified reviewed submission';
  END IF;

  -- Student A2 cannot view Student A1 submission or file
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a2, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.assignment_submissions WHERE id = v_sub_a1;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 4v FAILED: Student A2 viewed Student A1 submission row';
  END IF;

  SELECT COUNT(*) INTO v_count FROM storage.objects WHERE bucket_id = 'assignment-submissions' AND name = v_sub_path_a1;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 4w FAILED: Student A2 read Student A1 storage object';
  END IF;

  -- --------------------------------------------------------------------------
  -- 5. CHECK pending membership, onboarding, registration & invitations (0010)
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_pending_user, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count
  FROM public.centre_memberships cm
  JOIN public.coaching_centres c ON c.id = cm.centre_id
  WHERE cm.user_id = v_pending_user AND cm.centre_id = v_centre_a;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 5a FAILED: Pending member cannot see linked coaching_centres row';
  END IF;

  -- Pending-approval centre admin updates onboarding metadata & manages centre-assets
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_pend, 'role', 'authenticated')::text, true);
  UPDATE public.coaching_centres
  SET tagline = 'Onboarding Ready', onboarding_completed = TRUE
  WHERE id = v_centre_pend;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 5b1 FAILED: Pending_approval centre admin blocked from onboarding update';
  END IF;

  INSERT INTO storage.objects (id, bucket_id, name, owner)
  VALUES (gen_random_uuid(), 'centre-assets', v_pend_asset, v_admin_pend);

  UPDATE storage.objects SET metadata = '{"cacheControl":"3600"}'::jsonb
  WHERE bucket_id = 'centre-assets' AND name = v_pend_asset;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 5b2 FAILED: Onboarding admin blocked from updating centre-assets';
  END IF;

  -- CHECK 5b3 (onboarding centre-assets DELETE) blocked in SQL by storage.protect_delete();
  -- verified in pg_policies at CHECK 1c-iii & requires Storage HTTP API integration testing.

  -- Suspended centre admin cannot upload centre-assets
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_susp, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    INSERT INTO storage.objects (id, bucket_id, name, owner)
    VALUES (gen_random_uuid(), 'centre-assets', v_centre_susp || '/assets/logo.png', v_admin_susp);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5b4 FAILED: Suspended centre admin uploaded centre-assets';
  END IF;

  -- Duplicate pending registration blocked for v_admin_pend; succeeds for v_reg_user
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_pend, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.register_coaching_centre(
      'Duplicate Centre', 'dup-centre-p4a', NULL, '01711111111',
      'dup@test.local', 'Dhaka', 'Mirpur', 'academic', 'starter', 'Owner', NULL, 100
    );
  EXCEPTION WHEN raise_exception THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5c1 FAILED: Existing pending owner registered duplicate pending centre';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_reg_user, 'role', 'authenticated')::text, true);
  SELECT public.register_coaching_centre(
    'New Registered Academy', 'new-reg-academy', NULL, '01711111111',
    'owner@newreg.local', 'Dhaka', 'Mirpur 10', 'academic', 'starter', 'Owner Name', NULL, 150
  ) INTO v_rpc_res;
  IF v_rpc_res->>'status' <> 'pending_approval' THEN
    RAISE EXCEPTION 'CHECK 5c2 FAILED: register_coaching_centre did not create pending_approval';
  END IF;

  v_rpc_setting := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  IF v_rpc_setting <> 'false' THEN
    RAISE EXCEPTION 'CHECK 5c3 FAILED: register_coaching_centre leaked shikkhangon.trusted_rpc (got %)', v_rpc_setting;
  END IF;

  -- Invitation acceptance: valid, sequential replay blocked, suspended centre blocked,
  -- and existing staff role overwrite blocked
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_invitee_user, 'role', 'authenticated')::text, true);
  SELECT public.accept_centre_invitation(v_invite_token) INTO v_rpc_res;
  IF v_rpc_res->>'role' <> 'student' THEN
    RAISE EXCEPTION 'CHECK 5d1 FAILED: accept_centre_invitation returned unexpected role %', v_rpc_res->>'role';
  END IF;

  v_rpc_setting := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  IF v_rpc_setting <> 'false' THEN
    RAISE EXCEPTION 'CHECK 5d1b FAILED: accept_centre_invitation leaked shikkhangon.trusted_rpc (got %)', v_rpc_setting;
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM public.accept_centre_invitation(v_invite_token);
  EXCEPTION WHEN raise_exception THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5d2 FAILED: Invitation token replay succeeded';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM public.accept_centre_invitation(v_susp_token);
  EXCEPTION WHEN raise_exception THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5d3 FAILED: Suspended centre invitation acceptance succeeded';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a1, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.accept_centre_invitation(v_staff_inv_tok);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5d4 FAILED: Student invitation overwrote existing active teacher role';
  END IF;

  -- --------------------------------------------------------------------------
  -- 7. CHECK Migration 0014 Security Remediation (SEC-001, 002, 004, 010, 011)
  -- --------------------------------------------------------------------------

  -- CHECK 7a (SEC-001): Unconfirmed auth user rejected; verified mismatch rejected
  -- (Verified match acceptance already verified in CHECK 5d1 via v_invitee_user)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_unconf_user, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.accept_centre_invitation(v_unconf_tok);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7a1 FAILED: Unconfirmed email user accepted invitation';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a2, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.accept_centre_invitation(v_unconf_tok);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7a2 FAILED: Mismatched verified email accepted invitation';
  END IF;

  -- CHECK 7b (SEC-002): study_materials & assignments file_path and ownership guards
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a1, 'role', 'authenticated')::text, true);

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.study_materials (centre_id, class_id, title, material_type, file_path, file_name, uploaded_by)
    VALUES (v_centre_a, v_class_a1, 'Cross Prefix', 'pdf_notes', v_centre_b || '/materials/' || v_teacher_a1 || '/x.pdf', 'x.pdf', v_teacher_a1);
  EXCEPTION WHEN invalid_parameter_value THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7b1 FAILED: Accepted cross-centre study_materials file_path prefix';
  END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.study_materials (centre_id, class_id, title, material_type, file_path, file_name, uploaded_by)
    VALUES (v_centre_a, v_class_a1, 'Dot Traversal', 'pdf_notes', v_centre_a || '/materials/' || v_teacher_a1 || '/../evil.pdf', 'evil.pdf', v_teacher_a1);
  EXCEPTION WHEN invalid_parameter_value THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7b2 FAILED: Accepted dot traversal in study_materials.file_path';
  END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.study_materials (centre_id, class_id, title, material_type, file_path, file_name, uploaded_by)
    VALUES (v_centre_a, v_class_a1, 'Extra Segment', 'pdf_notes', v_centre_a || '/materials/' || v_teacher_a1 || '/sub/extra.pdf', 'extra.pdf', v_teacher_a1);
  EXCEPTION WHEN invalid_parameter_value THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7b3 FAILED: Accepted extra segment in study_materials.file_path';
  END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.study_materials (centre_id, class_id, title, material_type, file_path, file_name, uploaded_by)
    VALUES (v_centre_a, v_class_a1, 'Spoof Uploader Path', 'pdf_notes', v_centre_a || '/materials/' || v_teacher_a2 || '/spoof.pdf', 'spoof.pdf', v_teacher_a1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7b4 FAILED: Accepted mismatched uploader UUID in study_materials.file_path';
  END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.assignments (centre_id, class_id, title, file_path, file_name, is_published, created_by)
    VALUES (v_centre_a, v_class_a1, 'Cross Asg Path', v_centre_b || '/assignments/x.pdf', 'x.pdf', TRUE, v_teacher_a1);
  EXCEPTION WHEN invalid_parameter_value THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7b5 FAILED: Accepted cross-centre assignments.file_path prefix';
  END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.assignments (centre_id, class_id, title, file_path, file_name, is_published, created_by)
    VALUES (v_centre_a, v_class_a1, 'Extra Asg Seg', v_centre_a || '/assignments/sub/x.pdf', 'x.pdf', TRUE, v_teacher_a1);
  EXCEPTION WHEN invalid_parameter_value THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7b6 FAILED: Accepted extra segment in assignments.file_path';
  END IF;

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.assignments (centre_id, class_id, title, file_path, file_name, is_published, created_by)
    VALUES (v_centre_a, v_class_a1, 'Reused Asg Path', v_asg_path_a1_t2, 'asg1_t2.pdf', TRUE, v_teacher_a1);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7b7 FAILED: Teacher A1 reused Teacher A2 assignment file_path';
  END IF;

  -- Permitted: NULL file_path with omitted created_by auto-defaults created_by = auth.uid()
  INSERT INTO public.assignments (centre_id, class_id, title, file_path, is_published)
  VALUES (v_centre_a, v_class_a1, 'Null Path Default Creator', NULL, TRUE)
  RETURNING created_by::TEXT INTO v_txt;
  IF v_txt IS DISTINCT FROM v_teacher_a1::TEXT THEN
    RAISE EXCEPTION 'CHECK 7b8 FAILED: Expected defaulted created_by=%, got %', v_teacher_a1, v_txt;
  END IF;

  -- Admin A replacing Teacher A2's material file syncs uploaded_by to Admin A
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  UPDATE public.study_materials
  SET file_path = v_centre_a || '/materials/' || v_admin_a || '/admin_replaced.pdf',
      file_name = 'admin_replaced.pdf'
  WHERE id = v_mat_a2
  RETURNING uploaded_by::TEXT INTO v_txt;
  IF v_txt IS DISTINCT FROM v_admin_a::TEXT THEN
    RAISE EXCEPTION 'CHECK 7b9 FAILED: Admin material replacement did not sync uploaded_by (got %)', v_txt;
  END IF;

  -- CHECK 7c (SEC-004): trusted_rpc restored & partial unique index blocks duplicates
  v_rpc_setting := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  IF v_rpc_setting <> 'false' THEN
    RAISE EXCEPTION 'CHECK 7c1 FAILED: shikkhangon.trusted_rpc leaked after RPCs (got %)', v_rpc_setting;
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_reg_user, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.register_coaching_centre(
      'Second Pending Centre', 'second-pend-p4a', NULL, '01711111111',
      'dup2@test.local', 'Dhaka', 'Banani', 'academic', 'starter', 'Owner', NULL, 80
    );
  EXCEPTION WHEN raise_exception THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7c2 FAILED: register_coaching_centre allowed duplicate pending_approval centre';
  END IF;

  v_rpc_setting := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  IF v_rpc_setting <> 'false' THEN
    RAISE EXCEPTION 'CHECK 7c3 FAILED: shikkhangon.trusted_rpc leaked after failed register_coaching_centre (got %)', v_rpc_setting;
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.coaching_centres (name, slug, status, created_by)
    VALUES ('Direct Dup Pending', 'direct-dup-pend-p4a', 'pending_approval', v_reg_user);
  EXCEPTION WHEN unique_violation THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7c4 FAILED: uq_coaching_centres_one_pending_per_owner did not block duplicate pending row';
  END IF;
  SET LOCAL ROLE authenticated;

  -- Nested save/restore test: verify trusted RPCs preserve an outer 'true' setting
  -- rather than clobbering it to 'false', then restore safely to 'false'
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a, 'role', 'authenticated')::text, true);
  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);
  PERFORM public.admin_add_centre_student(v_centre_a, 'p4a_s2@test.local');
  v_rpc_setting := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  IF v_rpc_setting <> 'true' THEN
    RAISE EXCEPTION 'CHECK 7c5 FAILED: admin_add_centre_student clobbered outer shikkhangon.trusted_rpc (got %)', v_rpc_setting;
  END IF;

  SELECT public.create_centre_invitation(v_centre_a, 'p4a_s2@test.local', 'student', NULL)
  INTO v_rpc_res;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a2, 'role', 'authenticated')::text, true);
  PERFORM public.accept_centre_invitation(v_rpc_res->>'token');
  v_rpc_setting := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  IF v_rpc_setting <> 'true' THEN
    RAISE EXCEPTION 'CHECK 7c6 FAILED: accept_centre_invitation clobbered outer shikkhangon.trusted_rpc (got %)', v_rpc_setting;
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', 'false', true);
  v_rpc_setting := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  IF v_rpc_setting <> 'false' THEN
    RAISE EXCEPTION 'CHECK 7c7 FAILED: could not restore shikkhangon.trusted_rpc to false (got %)', v_rpc_setting;
  END IF;

  -- CHECK 7d (SEC-010): Founder membership protection against co-admin UPDATE & DELETE
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_coadmin_a, 'role', 'authenticated')::text, true);

  v_failed := FALSE;
  BEGIN
    UPDATE public.centre_memberships SET role = 'teacher' WHERE id = v_m_admin_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7d1 FAILED: Co-admin demoted centre founder role';
  END IF;

  v_failed := FALSE;
  BEGIN
    UPDATE public.centre_memberships SET status = 'suspended' WHERE id = v_m_admin_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7d2 FAILED: Co-admin suspended centre founder membership';
  END IF;

  v_failed := FALSE;
  BEGIN
    DELETE FROM public.centre_memberships WHERE id = v_m_admin_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7d3 FAILED: Co-admin deleted centre founder membership';
  END IF;

  v_failed := FALSE;
  BEGIN
    DELETE FROM public.centre_memberships WHERE id = v_m_coadmin_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7d4 FAILED: Co-admin deleted own membership directly';
  END IF;

  -- Co-admin retains management of non-founder memberships
  UPDATE public.centre_memberships SET status = 'active' WHERE id = v_m_pend_a;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 7d5 FAILED: Co-admin could not activate non-founder membership';
  END IF;

  DELETE FROM public.centre_memberships WHERE id = v_m_pend_a;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 7d6 FAILED: Co-admin could not delete non-founder membership';
  END IF;

  -- Super Admin retains full override on founder membership
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_super_admin, 'role', 'authenticated')::text, true);
  UPDATE public.centre_memberships SET status = 'suspended' WHERE id = v_m_admin_a;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 7d7 FAILED: Super Admin could not update founder membership';
  END IF;
  UPDATE public.centre_memberships SET status = 'active' WHERE id = v_m_admin_a;

  -- CHECK 7e (SEC-011): Trigger functions revoke PUBLIC, anon, and authenticated EXECUTE
  SELECT COUNT(*) INTO v_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN (
      'populate_material_uploader_name',
      'ensure_student_profile_code',
      'protect_membership_security',
      'protect_study_material_security',
      'protect_assignment_security'
    )
    AND (
      p.proacl IS NULL
      OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.grantee = 0)
      OR has_function_privilege('anon', p.oid, 'EXECUTE')
      OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
    );
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 7e FAILED: % trigger function(s) still grant EXECUTE to PUBLIC/anon/authenticated', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- 8. CHECK anon public microsite isolation
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  SET LOCAL ROLE anon;

  SELECT COUNT(*) INTO v_count
  FROM public.public_coaching_centres WHERE slug IN ('p4a-alpha-centre', 'p4a-pending-centre', 'p4a-susp-centre');
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 6a FAILED: Anon public_coaching_centres expected 1 active, got %', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.public_centre_teachers WHERE centre_id IN (v_centre_a, v_centre_pend, v_centre_susp);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 6b FAILED: Anon public_centre_teachers leaked non-active centre teacher (%)', v_count;
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM COUNT(*) FROM public.student_profiles;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 6c FAILED: Anon role could query public.student_profiles';
  END IF;

  RESET ROLE;
  RAISE NOTICE 'ALL PHASE 4A SECURITY, STORAGE, AND COMPATIBILITY CHECKS PASSED';
END $$;

ROLLBACK;

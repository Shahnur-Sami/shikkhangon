-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Migration 0016 Teacher Profile Privacy Tests
-- ============================================================================
-- Regression suite verifying HIGH-01 remediation on public.teacher_profiles
-- and public.public_centre_teachers:
--   1.  Prerequisite catalog checks (old broad policy removed; least-privilege
--       policies in place; anon has no direct privileges; safe view columns).
--   2.  Centre Admin can read authorized teacher profiles (including hidden &
--       private PII) in own centre, and cannot read another centre's profiles.
--   3.  Teacher A1 can read own teacher profile (including own PII).
--   4.  Teacher A1 cannot read Teacher A2's private or public teacher_profiles
--       row, nor unlinked profiles in the same centre.
--   5.  Suspended/non-teacher membership blocks direct self-read on teacher_profiles.
--   6.  Teacher A1 cannot read another centre's teacher profiles.
--   7.  Student cannot directly read any teacher_profiles rows (public or hidden).
--   8.  Anonymous user cannot directly read teacher_profiles (42501).
--   9.  public.public_centre_teachers remains readable by anon & student with
--       only active/public cards in active centres, excluding sensitive columns
--       (email, phone, user_id, membership_id).
--   10. Unauthorized INSERT, UPDATE, and DELETE attempts by Student, Teacher,
--       cross-centre Admin, and anon do not mutate or delete teacher profiles.
--   11. Authorized Centre Admin management (INSERT/UPDATE/DELETE) remains intact.
--   12. Platform Super Admin access remains intact across centres.
--
-- Runs in an isolated transaction and rolls back unconditionally via ROLLBACK.
-- Execute in Supabase SQL Editor or psql as postgres after Migration 0016.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_plan_id           UUID;

  -- Users
  v_super_admin       UUID := '99160000-0000-0000-0000-000000000001';
  v_admin_a           UUID := '99160000-0000-0000-0000-000000000002';
  v_teacher_a1        UUID := '99160000-0000-0000-0000-000000000003';
  v_teacher_a2        UUID := '99160000-0000-0000-0000-000000000004';
  v_teacher_susp      UUID := '99160000-0000-0000-0000-000000000005';
  v_student_a1        UUID := '99160000-0000-0000-0000-000000000006';
  v_admin_b           UUID := '99160000-0000-0000-0000-000000000007';
  v_teacher_b1        UUID := '99160000-0000-0000-0000-000000000008';
  v_admin_pend        UUID := '99160000-0000-0000-0000-000000000009';

  -- Centres
  v_centre_a          UUID := '9916aaaa-0000-0000-0000-000000000001';
  v_centre_b          UUID := '9916bbbb-0000-0000-0000-000000000002';
  v_centre_pend       UUID := '9916cccc-0000-0000-0000-000000000003';

  -- Memberships
  v_m_admin_a         UUID := '9916aaaa-1111-0000-0000-000000000001';
  v_m_t_a1            UUID := '9916aaaa-1111-0000-0000-000000000002';
  v_m_t_a2            UUID := '9916aaaa-1111-0000-0000-000000000003';
  v_m_t_susp          UUID := '9916aaaa-1111-0000-0000-000000000004';
  v_m_s_a1            UUID := '9916aaaa-1111-0000-0000-000000000005';
  v_m_admin_b         UUID := '9916bbbb-1111-0000-0000-000000000001';
  v_m_t_b1            UUID := '9916bbbb-1111-0000-0000-000000000002';
  v_m_admin_pend      UUID := '9916cccc-1111-0000-0000-000000000001';

  -- Teacher Profiles
  v_tp_a1_pub         UUID := '9916aaaa-2222-0000-0000-000000000001'; -- Teacher A1, public & active
  v_tp_a2_priv        UUID := '9916aaaa-2222-0000-0000-000000000002'; -- Teacher A2, private (is_public=FALSE), active
  v_tp_a_unlinked     UUID := '9916aaaa-2222-0000-0000-000000000003'; -- Unlinked card, public & active
  v_tp_a_inactive     UUID := '9916aaaa-2222-0000-0000-000000000004'; -- Inactive card, public=TRUE, is_active=FALSE
  v_tp_a_susp         UUID := '9916aaaa-2222-0000-0000-000000000005'; -- Suspended teacher membership, private
  v_tp_b1_pub         UUID := '9916bbbb-2222-0000-0000-000000000001'; -- Centre B teacher, public & active
  v_tp_pend_pub       UUID := '9916cccc-2222-0000-0000-000000000001'; -- Pending centre teacher, public & active
  v_tp_a_wrong_role   UUID := '9916aaaa-2222-0000-0000-000000000006'; -- Edge: user_id=student_a1 with student membership
  v_tp_admin_created  UUID;

  v_count             INTEGER;
  v_rows              INTEGER;
  v_failed            BOOLEAN;
  v_email             TEXT;
  v_phone             TEXT;
  v_display_name      TEXT;
  v_cols              TEXT[];
BEGIN
  -- --------------------------------------------------------------------------
  -- 0. Catalog & Privilege Prerequisites (Migrations 0005, 0008, 0016)
  -- --------------------------------------------------------------------------
  SELECT COUNT(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'teacher_profiles'
    AND policyname = 'Centre members view active teacher profiles';
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 0a FAILED: Broad policy "Centre members view active teacher profiles" still exists';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'teacher_profiles'
    AND policyname = 'Teachers view own teacher profile'
    AND cmd = 'SELECT'
    AND permissive = 'PERMISSIVE'
    AND 'authenticated'::name = ANY(roles);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 0b FAILED: Policy "Teachers view own teacher profile" missing or misconfigured';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'teacher_profiles'
    AND policyname = 'Centre admins manage teacher profiles'
    AND cmd = 'ALL'
    AND permissive = 'PERMISSIVE'
    AND 'authenticated'::name = ANY(roles);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 0c FAILED: Policy "Centre admins manage teacher profiles" missing or modified';
  END IF;

  -- Confirm no unexpected SELECT/ALL policies exist on teacher_profiles
  SELECT COUNT(*) INTO v_count
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'teacher_profiles'
    AND cmd IN ('SELECT', 'ALL');
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'CHECK 0d FAILED: Expected exactly 2 SELECT/ALL policies on teacher_profiles, got %', v_count;
  END IF;

  IF has_table_privilege('anon', 'public.teacher_profiles', 'SELECT')
     OR has_table_privilege('anon', 'public.teacher_profiles', 'INSERT')
     OR has_table_privilege('anon', 'public.teacher_profiles', 'UPDATE')
     OR has_table_privilege('anon', 'public.teacher_profiles', 'DELETE') THEN
    RAISE EXCEPTION 'CHECK 0e FAILED: anon must have zero direct privileges on public.teacher_profiles';
  END IF;

  IF NOT has_table_privilege('anon', 'public.public_centre_teachers', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.public_centre_teachers', 'SELECT') THEN
    RAISE EXCEPTION 'CHECK 0f FAILED: public.public_centre_teachers must allow SELECT for anon and authenticated';
  END IF;

  -- Verify public_centre_teachers excludes private PII and internal linking columns
  SELECT ARRAY_AGG(a.attname::text ORDER BY a.attnum)
  INTO v_cols
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'public_centre_teachers'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  IF v_cols && ARRAY['email', 'phone', 'user_id', 'membership_id', 'is_public', 'is_active'] THEN
    RAISE EXCEPTION 'CHECK 0g FAILED: public_centre_teachers exposes sensitive/internal columns: %', v_cols;
  END IF;

  IF v_cols IS DISTINCT FROM ARRAY[
    'id', 'centre_id', 'display_name', 'display_name_bn',
    'university', 'department', 'designation', 'qualification',
    'experience', 'bio', 'photo_path', 'display_order'
  ] THEN
    RAISE EXCEPTION 'CHECK 0h FAILED: Unexpected column list in public_centre_teachers: %', v_cols;
  END IF;

  -- --------------------------------------------------------------------------
  -- 1. Seed Isolated Temporary Fixtures (Postgres Role, Cleared JWT)
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);

  SELECT id INTO v_plan_id FROM public.subscription_plans WHERE code = 'starter' LIMIT 1;
  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'CHECK 1a FAILED: Starter subscription plan missing';
  END IF;

  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at, aud, role)
  VALUES
    (v_super_admin,  'm16_sa@test.local',    NOW(), '{"name":"M16 Super Admin"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_a,      'm16_adma@test.local',  NOW(), '{"name":"M16 Admin A"}'::jsonb,      NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_a1,   'm16_ta1@test.local',   NOW(), '{"name":"M16 Teacher A1"}'::jsonb,   NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_a2,   'm16_ta2@test.local',   NOW(), '{"name":"M16 Teacher A2"}'::jsonb,   NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_susp, 'm16_tsusp@test.local', NOW(), '{"name":"M16 Susp Teacher"}'::jsonb, NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_student_a1,   'm16_sa1@test.local',   NOW(), '{"name":"M16 Student A1"}'::jsonb,   NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_b,      'm16_admb@test.local',  NOW(), '{"name":"M16 Admin B"}'::jsonb,      NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_b1,   'm16_tb1@test.local',   NOW(), '{"name":"M16 Teacher B1"}'::jsonb,   NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_pend,   'm16_admp@test.local',  NOW(), '{"name":"M16 Pending Admin"}'::jsonb,NOW(), NOW(), 'authenticated', 'authenticated');

  UPDATE public.profiles SET platform_role = 'super_admin' WHERE id = v_super_admin;

  INSERT INTO public.coaching_centres (id, name, slug, status, created_by)
  VALUES
    (v_centre_a,    'M16 Alpha Centre',   'm16-alpha-centre',   'active',           v_admin_a),
    (v_centre_b,    'M16 Beta Centre',    'm16-beta-centre',    'active',           v_admin_b),
    (v_centre_pend, 'M16 Pending Centre', 'm16-pending-centre', 'pending_approval', v_admin_pend);

  INSERT INTO public.centre_subscriptions (centre_id, plan_id, status, current_period_end)
  VALUES
    (v_centre_a, v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_b, v_plan_id, 'active', NOW() + INTERVAL '30 days');

  INSERT INTO public.centre_memberships (id, centre_id, user_id, role, status)
  VALUES
    (v_m_admin_a,    v_centre_a,    v_admin_a,      'centre_admin', 'active'),
    (v_m_t_a1,       v_centre_a,    v_teacher_a1,   'teacher',      'active'),
    (v_m_t_a2,       v_centre_a,    v_teacher_a2,   'teacher',      'active'),
    (v_m_t_susp,     v_centre_a,    v_teacher_susp, 'teacher',      'suspended'),
    (v_m_s_a1,       v_centre_a,    v_student_a1,   'student',      'active'),
    (v_m_admin_b,    v_centre_b,    v_admin_b,      'centre_admin', 'active'),
    (v_m_t_b1,       v_centre_b,    v_teacher_b1,   'teacher',      'active'),
    (v_m_admin_pend, v_centre_pend, v_admin_pend,   'centre_admin', 'active');

  INSERT INTO public.teacher_profiles (
    id, centre_id, membership_id, user_id, display_name,
    phone, email, is_public, is_active
  )
  VALUES
    (v_tp_a1_pub,     v_centre_a,    v_m_t_a1,   v_teacher_a1,   'Alpha Public Teacher',   '01711000001', 'ta1-private@test.local',   TRUE,  TRUE),
    (v_tp_a2_priv,    v_centre_a,    v_m_t_a2,   v_teacher_a2,   'Alpha Private Teacher',  '01711000002', 'ta2-private@test.local',   FALSE, TRUE),
    (v_tp_a_unlinked, v_centre_a,    NULL,       NULL,           'Alpha Unlinked Card',    '01711000003', 'unlinked@test.local',      TRUE,  TRUE),
    (v_tp_a_inactive, v_centre_a,    NULL,       NULL,           'Alpha Inactive Card',    '01711000004', 'inactive@test.local',      TRUE,  FALSE),
    (v_tp_a_susp,     v_centre_a,    v_m_t_susp, v_teacher_susp, 'Alpha Suspended Teacher','01711000005', 'tsusp-private@test.local', FALSE, TRUE),
    (v_tp_a_wrong_role,v_centre_a,   v_m_s_a1,   v_student_a1,   'Wrong Role Card',        '01711000006', 'wrongrole@test.local',     FALSE, TRUE),
    (v_tp_b1_pub,     v_centre_b,    v_m_t_b1,   v_teacher_b1,   'Beta Public Teacher',    '01712000001', 'tb1-private@test.local',   TRUE,  TRUE),
    (v_tp_pend_pub,   v_centre_pend, NULL,       NULL,           'Pending Centre Teacher', '01713000001', 'tpend-private@test.local', TRUE,  TRUE);

  -- --------------------------------------------------------------------------
  -- 2. Centre Admin A Read & Cross-Centre Isolation
  -- --------------------------------------------------------------------------
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a::text, 'role', 'authenticated')::text, true);

  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE centre_id = v_centre_a;
  IF v_count <> 6 THEN
    RAISE EXCEPTION 'CHECK 2a FAILED: Admin A expected 6 Centre A teacher_profiles, got %', v_count;
  END IF;

  SELECT email, phone INTO v_email, v_phone
  FROM public.teacher_profiles
  WHERE id = v_tp_a2_priv;
  IF v_email IS DISTINCT FROM 'ta2-private@test.local' OR v_phone IS DISTINCT FROM '01711000002' THEN
    RAISE EXCEPTION 'CHECK 2b FAILED: Admin A could not read authorized Centre A teacher PII';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE centre_id IN (v_centre_b, v_centre_pend);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 2c FAILED: Admin A read cross-centre teacher_profiles (%)', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- 3. Teacher A1: Own Profile Allowed; Peer, Unlinked & Cross-Centre Denied
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a1::text, 'role', 'authenticated')::text, true);

  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE centre_id = v_centre_a;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 3a FAILED: Teacher A1 expected exactly 1 own row in Centre A, got %', v_count;
  END IF;

  SELECT email, phone INTO v_email, v_phone
  FROM public.teacher_profiles
  WHERE id = v_tp_a1_pub;
  IF v_email IS DISTINCT FROM 'ta1-private@test.local' OR v_phone IS DISTINCT FROM '01711000001' THEN
    RAISE EXCEPTION 'CHECK 3b FAILED: Teacher A1 could not read own teacher_profiles record';
  END IF;

  -- Cannot read Teacher A2 (is_public = FALSE), unlinked, inactive, or suspended peers
  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE id IN (v_tp_a2_priv, v_tp_a_unlinked, v_tp_a_inactive, v_tp_a_susp);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3c FAILED: Teacher A1 read peer/unlinked teacher_profiles rows (%)', v_count;
  END IF;

  -- Even if another teacher row is public, direct teacher_profiles access must stay self-only
  -- (verified again using Teacher A2 against Teacher A1 public row & Centre B)
  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE centre_id IN (v_centre_b, v_centre_pend);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3d FAILED: Teacher A1 read cross-centre teacher_profiles (%)', v_count;
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a2::text, 'role', 'authenticated')::text, true);

  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE id = v_tp_a1_pub;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3e FAILED: Teacher A2 read Teacher A1 public teacher_profiles row directly';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE id = v_tp_a2_priv;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 3f FAILED: Teacher A2 could not read own private teacher_profiles row';
  END IF;

  -- Suspended teacher membership cannot read even their own teacher_profiles row
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_susp::text, 'role', 'authenticated')::text, true);

  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE id = v_tp_a_susp;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3g FAILED: Suspended teacher membership read own teacher_profiles row';
  END IF;

  -- --------------------------------------------------------------------------
  -- 4. Student: Zero Direct Access to teacher_profiles; Safe Public View Allowed
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_a1::text, 'role', 'authenticated')::text, true);

  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE centre_id IN (v_centre_a, v_centre_b, v_centre_pend);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 4a FAILED: Student A1 directly read % teacher_profiles rows', v_count;
  END IF;

  -- Student can still read safe public faculty cards for active Centre A (excluding private/inactive/pending)
  SELECT COUNT(*) INTO v_count
  FROM public.public_centre_teachers
  WHERE centre_id = v_centre_a;
  IF v_count <> 2 THEN
    RAISE EXCEPTION 'CHECK 4b FAILED: Student public_centre_teachers for Centre A expected 2 (a1_pub + unlinked), got %', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.public_centre_teachers
  WHERE id IN (v_tp_a2_priv, v_tp_a_inactive, v_tp_a_susp, v_tp_a_wrong_role, v_tp_pend_pub);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 4c FAILED: public_centre_teachers exposed hidden, inactive, or pending teacher rows (%)', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- 5. Unauthorized Writes (Student, Teacher, Cross-Centre Admin)
  -- --------------------------------------------------------------------------
  -- 5a. Student INSERT / UPDATE / DELETE
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.teacher_profiles (centre_id, user_id, display_name, is_public, is_active)
    VALUES (v_centre_a, v_student_a1, 'Forged Student Card', TRUE, TRUE);
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5a FAILED: Student inserted into public.teacher_profiles';
  END IF;

  v_failed := FALSE;
  v_rows := -1;
  BEGIN
    UPDATE public.teacher_profiles
    SET email = 'hacked-by-student@test.local', display_name = 'Hacked'
    WHERE id = v_tp_a1_pub;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
    v_rows := 0;
  END;
  IF NOT v_failed AND v_rows <> 0 THEN
    RAISE EXCEPTION 'CHECK 5b FAILED: Student updated % teacher_profiles rows', v_rows;
  END IF;

  v_failed := FALSE;
  v_rows := -1;
  BEGIN
    DELETE FROM public.teacher_profiles WHERE id = v_tp_a1_pub;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
    v_rows := 0;
  END;
  IF NOT v_failed AND v_rows <> 0 THEN
    RAISE EXCEPTION 'CHECK 5c FAILED: Student deleted % teacher_profiles rows', v_rows;
  END IF;

  -- 5b. Teacher A1 INSERT / UPDATE (own and peer) / DELETE (own and peer)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_a1::text, 'role', 'authenticated')::text, true);

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.teacher_profiles (centre_id, membership_id, user_id, display_name)
    VALUES (v_centre_a, v_m_t_a1, v_teacher_a1, 'Self Inserted Card');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5d FAILED: Teacher inserted into public.teacher_profiles';
  END IF;

  v_failed := FALSE;
  v_rows := -1;
  BEGIN
    UPDATE public.teacher_profiles
    SET phone = '01999999999', is_public = FALSE
    WHERE id IN (v_tp_a1_pub, v_tp_a2_priv);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
    v_rows := 0;
  END;
  IF NOT v_failed AND v_rows <> 0 THEN
    RAISE EXCEPTION 'CHECK 5e FAILED: Teacher updated % teacher_profiles rows', v_rows;
  END IF;

  v_failed := FALSE;
  v_rows := -1;
  BEGIN
    DELETE FROM public.teacher_profiles WHERE id IN (v_tp_a1_pub, v_tp_a2_priv);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
    v_rows := 0;
  END;
  IF NOT v_failed AND v_rows <> 0 THEN
    RAISE EXCEPTION 'CHECK 5f FAILED: Teacher deleted % teacher_profiles rows', v_rows;
  END IF;

  -- 5c. Cross-centre Admin B INSERT / UPDATE / DELETE on Centre A
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_b::text, 'role', 'authenticated')::text, true);

  v_failed := FALSE;
  BEGIN
    INSERT INTO public.teacher_profiles (centre_id, display_name)
    VALUES (v_centre_a, 'Cross-Tenant Admin Card');
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5g FAILED: Admin B inserted teacher_profiles row into Centre A';
  END IF;

  v_failed := FALSE;
  v_rows := -1;
  BEGIN
    UPDATE public.teacher_profiles
    SET email = 'cross-tenant@test.local'
    WHERE id IN (v_tp_a1_pub, v_tp_a2_priv);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
    v_rows := 0;
  END;
  IF NOT v_failed AND v_rows <> 0 THEN
    RAISE EXCEPTION 'CHECK 5h FAILED: Admin B updated % Centre A teacher_profiles rows', v_rows;
  END IF;

  v_failed := FALSE;
  v_rows := -1;
  BEGIN
    DELETE FROM public.teacher_profiles WHERE id IN (v_tp_a1_pub, v_tp_a2_priv);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
    v_rows := 0;
  END;
  IF NOT v_failed AND v_rows <> 0 THEN
    RAISE EXCEPTION 'CHECK 5i FAILED: Admin B deleted % Centre A teacher_profiles rows', v_rows;
  END IF;

  -- --------------------------------------------------------------------------
  -- 6. Anonymous Role: Direct Table Access Blocked; Public View Works Safely
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  SET LOCAL ROLE anon;

  v_failed := FALSE;
  BEGIN
    PERFORM COUNT(*) FROM public.teacher_profiles;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 6a FAILED: anon could SELECT public.teacher_profiles';
  END IF;

  v_failed := FALSE;
  BEGIN
    UPDATE public.teacher_profiles SET email = 'anon@test.local' WHERE id = v_tp_a1_pub;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 6b FAILED: anon could UPDATE public.teacher_profiles';
  END IF;

  v_failed := FALSE;
  BEGIN
    DELETE FROM public.teacher_profiles WHERE id = v_tp_a1_pub;
  EXCEPTION WHEN insufficient_privilege THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 6c FAILED: anon could DELETE public.teacher_profiles';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.public_centre_teachers
  WHERE centre_id IN (v_centre_a, v_centre_b, v_centre_pend);
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'CHECK 6d FAILED: anon public_centre_teachers expected 3 public active rows across Centres A+B, got %', v_count;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.public_centre_teachers
  WHERE id IN (v_tp_a2_priv, v_tp_a_inactive, v_tp_a_susp, v_tp_a_wrong_role, v_tp_pend_pub);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 6e FAILED: anon public_centre_teachers leaked hidden, inactive, or pending teacher (%)', v_count;
  END IF;

  -- --------------------------------------------------------------------------
  -- 7. Authorized Centre Admin Management & Super Admin Access Preserved
  -- --------------------------------------------------------------------------
  RESET ROLE;
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a::text, 'role', 'authenticated')::text, true);

  INSERT INTO public.teacher_profiles (centre_id, display_name, email, phone, is_public, is_active)
  VALUES (v_centre_a, 'Admin Created Card', 'admin-card@test.local', '01711000099', FALSE, TRUE)
  RETURNING id INTO v_tp_admin_created;

  UPDATE public.teacher_profiles
  SET display_name = 'Admin Updated Card'
  WHERE id = v_tp_admin_created;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'CHECK 7a FAILED: Authorized Admin A could not update own centre teacher card';
  END IF;

  DELETE FROM public.teacher_profiles WHERE id = v_tp_admin_created;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'CHECK 7b FAILED: Authorized Admin A could not delete own centre teacher card';
  END IF;

  -- Super Admin retains full cross-centre read & update access
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_super_admin::text, 'role', 'authenticated')::text, true);

  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE centre_id IN (v_centre_a, v_centre_b, v_centre_pend);
  IF v_count <> 8 THEN
    RAISE EXCEPTION 'CHECK 7c FAILED: Super Admin expected all 8 fixture teacher_profiles across centres, got %', v_count;
  END IF;

  SELECT email INTO v_email FROM public.teacher_profiles WHERE id = v_tp_pend_pub;
  IF v_email IS DISTINCT FROM 'tpend-private@test.local' THEN
    RAISE EXCEPTION 'CHECK 7d FAILED: Super Admin could not read pending centre teacher PII';
  END IF;

  UPDATE public.teacher_profiles
  SET display_name = 'Super Admin Verified Update'
  WHERE id = v_tp_pend_pub;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RAISE EXCEPTION 'CHECK 7e FAILED: Super Admin could not update teacher_profiles across centres';
  END IF;

  -- --------------------------------------------------------------------------
  -- 8. Verify All Fixture Rows Remained Intact After Unauthorized Write Tests
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);

  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE id IN (
    v_tp_a1_pub, v_tp_a2_priv, v_tp_a_unlinked,
    v_tp_a_inactive, v_tp_a_susp, v_tp_a_wrong_role, v_tp_b1_pub, v_tp_pend_pub
  );
  IF v_count <> 8 THEN
    RAISE EXCEPTION 'CHECK 8a FAILED: One or more fixture teacher_profiles rows were unexpectedly deleted (remaining=%)', v_count;
  END IF;

  SELECT display_name, email, phone INTO v_display_name, v_email, v_phone
  FROM public.teacher_profiles
  WHERE id = v_tp_a1_pub;
  IF v_display_name <> 'Alpha Public Teacher'
     OR v_email <> 'ta1-private@test.local'
     OR v_phone <> '01711000001' THEN
    RAISE EXCEPTION 'CHECK 8b FAILED: v_tp_a1_pub was unexpectedly modified';
  END IF;

  SELECT email, phone INTO v_email, v_phone
  FROM public.teacher_profiles
  WHERE id = v_tp_a2_priv;
  IF v_email <> 'ta2-private@test.local' OR v_phone <> '01711000002' THEN
    RAISE EXCEPTION 'CHECK 8c FAILED: v_tp_a2_priv was unexpectedly modified';
  END IF;

  RAISE NOTICE 'ALL TEACHER PROFILE PRIVACY TESTS (0016) PASSED';
END $$;

ROLLBACK;

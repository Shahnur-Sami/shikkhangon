-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Migration 0017 Security & RLS Test Suite
-- ============================================================================
-- Verifies Phase 1 database foundation for self-service Student/Teacher joining:
--   0. Catalog, view-exposure, grant, and privilege checks (joining_code format,
--      excluded from public_coaching_centres, trigger/helper EXECUTE revoked,
--      direct writes revoked on centre_join_requests & rate-limit table).
--   1. Anonymous access denials (lookup, submit, cancel, review, table reads).
--   2. Unverified account rejection on submit_centre_join_request().
--   3. Discovery security: active vs disabled vs pending_approval centres, code
--      normalization, invalid codes, and rate-limit enforcement (attempt 21).
--   4. Invalid role rejection ('centre_admin' blocked) and direct mutation blocks
--      on centre_join_requests & coaching_centres.joining_code / joining_enabled.
--   5. Student & Teacher self-service submit, duplicate pending prevention,
--      per-user pending cap (5), and trusted_rpc preservation/restoration.
--   6. Cross-centre isolation: pending/rejected users cannot read centre data;
--      Centre B Admin cannot view/review/rotate Centre A requests or codes.
--   7. Approval & Rejection behavior:
--      - Student approval -> active membership + student_profiles + student_code.
--      - Teacher approval -> active membership + teacher_profiles (is_public=FALSE).
--      - Rejection -> zero membership rows + 24h cooldown enforced.
--      - Locked processed request cannot be re-approved or overwritten.
--   8. Suspended membership bypass protection & founder/admin downgrade block.
--   9. Code rotation invalidates old code & enables new code; cancel flow works.
--
-- Runs in an isolated transaction and rolls back unconditionally via ROLLBACK.
-- Execute against an isolated test database AFTER Migration 0017.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_plan_id           UUID;

  -- Users
  v_super_admin       UUID := '99170000-0000-0000-0000-000000000001';
  v_admin_a           UUID := '99170000-0000-0000-0000-000000000002';
  v_admin_b           UUID := '99170000-0000-0000-0000-000000000003';
  v_admin_pend        UUID := '99170000-0000-0000-0000-000000000004';
  v_unverified_user   UUID := '99170000-0000-0000-0000-000000000005';
  v_student_user      UUID := '99170000-0000-0000-0000-000000000006';
  v_teacher_user      UUID := '99170000-0000-0000-0000-000000000007';
  v_susp_user         UUID := '99170000-0000-0000-0000-000000000008';
  v_reject_user       UUID := '99170000-0000-0000-0000-000000000009';
  v_spam_user         UUID := '99170000-0000-0000-0000-000000000010';
  v_rate_user         UUID := '99170000-0000-0000-0000-000000000011';
  v_race_susp_user    UUID := '99170000-0000-0000-0000-000000000012';
  v_race_admin_user   UUID := '99170000-0000-0000-0000-000000000013';

  -- Centres
  v_centre_a          UUID := '9917aaaa-0000-0000-0000-000000000001';
  v_centre_b          UUID := '9917bbbb-0000-0000-0000-000000000002';
  v_centre_pend       UUID := '9917cccc-0000-0000-0000-000000000003';
  v_centre_c1         UUID := '9917dddd-0000-0000-0000-000000000004';
  v_centre_c2         UUID := '9917dddd-0000-0000-0000-000000000005';
  v_centre_c3         UUID := '9917dddd-0000-0000-0000-000000000006';
  v_centre_c4         UUID := '9917dddd-0000-0000-0000-000000000007';
  v_centre_c5         UUID := '9917dddd-0000-0000-0000-000000000008';

  v_code_a            TEXT;
  v_code_b            TEXT;
  v_code_pend         TEXT;
  v_code_a_new        TEXT;
  v_code_c1           TEXT;
  v_code_c2           TEXT;
  v_code_c3           TEXT;
  v_code_c4           TEXT;
  v_code_c5           TEXT;

  v_req_student_id    UUID;
  v_req_teacher_id    UUID;
  v_req_reject_id     UUID;
  v_req_cancel_id     UUID;
  v_req_c1_id         UUID;
  v_req_race_susp_id  UUID;
  v_req_race_admin_id UUID;
  v_res               JSONB;
  v_count             INTEGER;
  v_failed            BOOLEAN;
  v_sqlstate          TEXT;
  v_cols              TEXT[];
  v_trusted_val       TEXT;
  v_is_public         BOOLEAN;
  v_student_code      TEXT;
  v_role_check        TEXT;
  v_status_check      TEXT;
  v_fn_def            TEXT;
  v_i                 INTEGER;
BEGIN
  -- --------------------------------------------------------------------------
  -- 0. Catalog, View-Exposure & Function-Grant Prerequisites
  -- --------------------------------------------------------------------------
  IF to_regclass('public.public_coaching_centres') IS NULL THEN
    RAISE EXCEPTION 'CHECK 0a FAILED: public.public_coaching_centres view is missing';
  END IF;

  SELECT ARRAY_AGG(a.attname::text ORDER BY a.attnum)
  INTO v_cols
  FROM pg_attribute a
  JOIN pg_class c ON c.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relname = 'public_coaching_centres'
    AND a.attnum > 0
    AND NOT a.attisdropped;

  IF v_cols IS NULL OR (v_cols && ARRAY['joining_code', 'joining_enabled']) THEN
    RAISE EXCEPTION 'CHECK 0a FAILED: public_coaching_centres missing columns or exposes joining_code/joining_enabled: %', v_cols;
  END IF;

  IF has_table_privilege('anon', 'public.centre_join_requests', 'SELECT')
     OR has_table_privilege('anon', 'public.centre_join_requests', 'INSERT')
     OR has_table_privilege('anon', 'public.centre_join_requests', 'UPDATE')
     OR has_table_privilege('anon', 'public.centre_join_requests', 'DELETE') THEN
    RAISE EXCEPTION 'CHECK 0b FAILED: anon must have zero privileges on public.centre_join_requests';
  END IF;

  IF has_table_privilege('authenticated', 'public.centre_join_requests', 'INSERT')
     OR has_table_privilege('authenticated', 'public.centre_join_requests', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.centre_join_requests', 'DELETE') THEN
    RAISE EXCEPTION 'CHECK 0c FAILED: authenticated must not have direct INSERT/UPDATE/DELETE on centre_join_requests';
  END IF;

  IF has_table_privilege('anon', 'public.centre_lookup_rate_limits', 'SELECT')
     OR has_table_privilege('authenticated', 'public.centre_lookup_rate_limits', 'SELECT')
     OR has_table_privilege('authenticated', 'public.centre_lookup_rate_limits', 'INSERT') THEN
    RAISE EXCEPTION 'CHECK 0d FAILED: centre_lookup_rate_limits must grant zero privileges to anon/authenticated';
  END IF;

  -- Trigger & internal helpers must NOT be executable by PUBLIC, anon, or authenticated
  SELECT COUNT(*) INTO v_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN (
      'generate_unique_centre_joining_code',
      'ensure_centre_joining_code',
      'protect_centre_security'
    )
    AND (
      p.proacl IS NULL
      OR EXISTS (
        SELECT 1
        FROM aclexplode(p.proacl) a
        WHERE a.grantee = 0
           OR a.grantee = to_regrole('anon')::oid
           OR a.grantee = to_regrole('authenticated')::oid
      )
    );
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 0e FAILED: Internal trigger/generator functions have overly broad EXECUTE grants';
  END IF;

  -- Public joining RPCs must NOT be executable by anon or PUBLIC
  SELECT COUNT(*) INTO v_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN (
      'lookup_centre_by_joining_code',
      'submit_centre_join_request',
      'cancel_centre_join_request',
      'get_my_join_requests',
      'get_centre_join_requests',
      'review_centre_join_request',
      'rotate_centre_joining_code',
      'set_centre_joining_enabled'
    )
    AND (
      p.proacl IS NULL
      OR EXISTS (
        SELECT 1
        FROM aclexplode(p.proacl) a
        WHERE a.grantee = 0
           OR a.grantee = to_regrole('anon')::oid
      )
    );
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 0f FAILED: Joining RPCs must NOT be executable by PUBLIC or anon';
  END IF;

  -- Explicit existence & signature verification for all 8 RPCs, 3 helper/trigger functions & 3 triggers
  IF to_regprocedure('public.lookup_centre_by_joining_code(text)') IS NULL
     OR to_regprocedure('public.submit_centre_join_request(text,text,text)') IS NULL
     OR to_regprocedure('public.cancel_centre_join_request(uuid)') IS NULL
     OR to_regprocedure('public.get_my_join_requests()') IS NULL
     OR to_regprocedure('public.get_centre_join_requests(uuid,text)') IS NULL
     OR to_regprocedure('public.review_centre_join_request(uuid,text,text)') IS NULL
     OR to_regprocedure('public.rotate_centre_joining_code(uuid)') IS NULL
     OR to_regprocedure('public.set_centre_joining_enabled(uuid,boolean)') IS NULL THEN
    RAISE EXCEPTION 'CHECK 0g FAILED: One or more of the 8 Migration 0017 joining RPC signatures are missing';
  END IF;

  IF to_regprocedure('public.generate_unique_centre_joining_code()') IS NULL
     OR to_regprocedure('public.ensure_centre_joining_code()') IS NULL
     OR to_regprocedure('public.protect_centre_security()') IS NULL THEN
    RAISE EXCEPTION 'CHECK 0h FAILED: Required Migration 0017 helper/trigger functions are missing';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND NOT t.tgisinternal
    AND (
      (c.relname = 'coaching_centres' AND t.tgname IN ('trg_ensure_centre_joining_code', 'trg_protect_centre_security'))
      OR (c.relname = 'centre_join_requests' AND t.tgname = 'trg_centre_join_requests_updated_at')
    );
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'CHECK 0i FAILED: Expected 3 triggers for Migration 0017, found %', v_count;
  END IF;

  -- Verify concurrency serialization primitives are compiled into submit & review RPCs
  SELECT pg_get_functiondef(to_regprocedure('public.submit_centre_join_request(text,text,text)')) INTO v_fn_def;
  IF v_fn_def NOT LIKE '%pg_advisory_xact_lock%' THEN
    RAISE EXCEPTION 'CHECK 0j FAILED: submit_centre_join_request() lacks per-user pg_advisory_xact_lock serialization';
  END IF;

  SELECT pg_get_functiondef(to_regprocedure('public.review_centre_join_request(uuid,text,text)')) INTO v_fn_def;
  IF v_fn_def NOT LIKE '%pg_advisory_xact_lock%' OR v_fn_def NOT LIKE '%DO UPDATE%' THEN
    RAISE EXCEPTION 'CHECK 0k FAILED: review_centre_join_request() lacks advisory lock or guarded DO UPDATE';
  END IF;

  -- --------------------------------------------------------------------------
  -- 1. Seed Isolated Temporary Fixtures (Postgres Role, Cleared JWT)
  -- --------------------------------------------------------------------------
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('shikkhangon.trusted_rpc', 'false', true);

  SELECT id INTO v_plan_id FROM public.subscription_plans WHERE code = 'starter' LIMIT 1;
  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'CHECK 1a FAILED: Starter subscription plan missing';
  END IF;

  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at, aud, role)
  VALUES
    (v_super_admin,     'm17_sa@test.local',     NOW(), '{"name":"M17 Super Admin"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_a,         'm17_adma@test.local',   NOW(), '{"name":"M17 Admin A"}'::jsonb,      NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_b,         'm17_admb@test.local',   NOW(), '{"name":"M17 Admin B"}'::jsonb,      NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_admin_pend,      'm17_admp@test.local',   NOW(), '{"name":"M17 Pending Admin"}'::jsonb,NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_unverified_user, 'm17_unv@test.local',    NULL,  '{"name":"M17 Unverified"}'::jsonb,   NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_student_user,    'm17_stu@test.local',    NOW(), '{"name":"M17 Student Req"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_teacher_user,    'm17_tch@test.local',    NOW(), '{"name":"M17 Teacher Req"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_susp_user,       'm17_susp@test.local',   NOW(), '{"name":"M17 Suspended"}'::jsonb,    NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_reject_user,     'm17_rej@test.local',    NOW(), '{"name":"M17 Rejected"}'::jsonb,     NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_spam_user,       'm17_spam@test.local',   NOW(), '{"name":"M17 Limit Tester"}'::jsonb, NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_rate_user,       'm17_rate@test.local',   NOW(), '{"name":"M17 Rate Tester"}'::jsonb,  NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_race_susp_user,  'm17_races@test.local',  NOW(), '{"name":"M17 Race Susp"}'::jsonb,    NOW(), NOW(), 'authenticated', 'authenticated'),
    (v_race_admin_user, 'm17_racea@test.local',  NOW(), '{"name":"M17 Race Admin"}'::jsonb,   NOW(), NOW(), 'authenticated', 'authenticated');

  UPDATE public.profiles SET platform_role = 'super_admin' WHERE id = v_super_admin;

  INSERT INTO public.coaching_centres (id, name, slug, status, created_by)
  VALUES
    (v_centre_a,    'M17 Alpha Centre',   'm17-alpha-centre',   'active',           v_admin_a),
    (v_centre_b,    'M17 Beta Centre',    'm17-beta-centre',    'active',           v_admin_b),
    (v_centre_pend, 'M17 Pending Centre', 'm17-pending-centre', 'pending_approval', v_admin_pend),
    (v_centre_c1,   'M17 Extra 1',        'm17-extra-1',        'active',           v_admin_a),
    (v_centre_c2,   'M17 Extra 2',        'm17-extra-2',        'active',           v_admin_a),
    (v_centre_c3,   'M17 Extra 3',        'm17-extra-3',        'active',           v_admin_a),
    (v_centre_c4,   'M17 Extra 4',        'm17-extra-4',        'active',           v_admin_a),
    (v_centre_c5,   'M17 Extra 5',        'm17-extra-5',        'active',           v_admin_a);

  SELECT joining_code INTO v_code_a    FROM public.coaching_centres WHERE id = v_centre_a;
  SELECT joining_code INTO v_code_b    FROM public.coaching_centres WHERE id = v_centre_b;
  SELECT joining_code INTO v_code_pend FROM public.coaching_centres WHERE id = v_centre_pend;
  SELECT joining_code INTO v_code_c1   FROM public.coaching_centres WHERE id = v_centre_c1;
  SELECT joining_code INTO v_code_c2   FROM public.coaching_centres WHERE id = v_centre_c2;
  SELECT joining_code INTO v_code_c3   FROM public.coaching_centres WHERE id = v_centre_c3;
  SELECT joining_code INTO v_code_c4   FROM public.coaching_centres WHERE id = v_centre_c4;
  SELECT joining_code INTO v_code_c5   FROM public.coaching_centres WHERE id = v_centre_c5;

  IF v_code_a !~ '^[A-HJ-NP-Z2-9]{8}$'
     OR v_code_b !~ '^[A-HJ-NP-Z2-9]{8}$'
     OR v_code_a = v_code_b THEN
    RAISE EXCEPTION 'CHECK 1b FAILED: Joining codes invalid or colliding (% / %)', v_code_a, v_code_b;
  END IF;

  INSERT INTO public.centre_subscriptions (centre_id, plan_id, status, current_period_end)
  VALUES
    (v_centre_a,  v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_b,  v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_c1, v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_c2, v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_c3, v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_c4, v_plan_id, 'active', NOW() + INTERVAL '30 days'),
    (v_centre_c5, v_plan_id, 'active', NOW() + INTERVAL '30 days');

  INSERT INTO public.centre_memberships (centre_id, user_id, role, status)
  VALUES
    (v_centre_a,    v_admin_a,    'centre_admin', 'active'),
    (v_centre_b,    v_admin_b,    'centre_admin', 'active'),
    (v_centre_pend, v_admin_pend, 'centre_admin', 'active'),
    (v_centre_a,    v_susp_user,  'student',      'suspended'),
    (v_centre_c1,   v_admin_a,    'centre_admin', 'active'),
    (v_centre_c2,   v_admin_a,    'centre_admin', 'active'),
    (v_centre_c3,   v_admin_a,    'centre_admin', 'active'),
    (v_centre_c4,   v_admin_a,    'centre_admin', 'active'),
    (v_centre_c5,   v_admin_a,    'centre_admin', 'active');

  -- --------------------------------------------------------------------------
  -- 2. Anonymous Access Restrictions
  -- --------------------------------------------------------------------------
  EXECUTE 'SET LOCAL ROLE anon';
  PERFORM set_config('request.jwt.claims', '', true);

  v_failed := FALSE;
  BEGIN
    PERFORM * FROM public.lookup_centre_by_joining_code(v_code_a);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 2a FAILED: anon was able to call lookup_centre_by_joining_code()';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a, 'student', NULL);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 2b FAILED: anon was able to call submit_centre_join_request()';
  END IF;

  v_failed := FALSE;
  BEGIN
    SELECT COUNT(*) INTO v_count FROM public.centre_join_requests;
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 2c FAILED: anon was able to SELECT public.centre_join_requests';
  END IF;

  -- --------------------------------------------------------------------------
  -- 3. Unverified User & Invalid Role / Pending-Centre Discovery Checks
  -- --------------------------------------------------------------------------
  EXECUTE 'SET LOCAL ROLE authenticated';
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_unverified_user::text, 'role', 'authenticated')::text, true);

  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a, 'student', 'Please admit me');
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 3a FAILED: Unverified user was allowed to submit join request';
  END IF;

  -- Verified student checks lookup normalization + pending/invalid codes + rate limiting
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_user::text, 'role', 'authenticated')::text, true);

  SELECT COUNT(*) INTO v_count
  FROM public.lookup_centre_by_joining_code('  ' || lower(v_code_a) || ' ');
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 3b FAILED: Valid active centre lookup failed for lowercase/padded code';
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.lookup_centre_by_joining_code(v_code_pend);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 3c FAILED: pending_approval centre must not be discoverable via joining code';
  END IF;

  -- Invalid role ('centre_admin') rejected with 42501
  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a, 'centre_admin', NULL);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 3d FAILED: Self-request for centre_admin role was not rejected';
  END IF;

  -- Super Admin cannot request membership in a centre
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_super_admin::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a, 'teacher', NULL);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 3e FAILED: Super Admin was allowed to submit tenant join request';
  END IF;

  -- Rate limit test (20 lookups allowed, 21st rejected)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_rate_user::text, 'role', 'authenticated')::text, true);
  FOR v_i IN 1..20 LOOP
    PERFORM * FROM public.lookup_centre_by_joining_code('ZZZZZZZZ');
  END LOOP;
  v_failed := FALSE;
  BEGIN
    PERFORM * FROM public.lookup_centre_by_joining_code(v_code_a);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 3f FAILED: Joining code lookup rate limit did not block attempt 21';
  END IF;

  -- --------------------------------------------------------------------------
  -- 4. Valid Student & Teacher Submissions + Duplicate / Cap / Direct-Write Blocks
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_user::text, 'role', 'authenticated')::text, true);

  v_res := public.submit_centre_join_request(v_code_a, 'student', 'Class 10 HSC batch');
  v_req_student_id := (v_res->>'request_id')::UUID;
  IF v_req_student_id IS NULL OR v_res->>'status' <> 'pending' THEN
    RAISE EXCEPTION 'CHECK 4a FAILED: Student join request failed (%)', v_res;
  END IF;

  -- Duplicate pending request prevented
  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a, 'teacher', 'Second request');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4b FAILED: Duplicate pending request to same centre was allowed';
  END IF;

  -- Direct INSERT / UPDATE on centre_join_requests blocked
  v_failed := FALSE;
  BEGIN
    INSERT INTO public.centre_join_requests (centre_id, user_id, requested_role, status)
    VALUES (v_centre_b, v_student_user, 'teacher', 'approved');
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4c FAILED: Direct client INSERT on centre_join_requests succeeded';
  END IF;

  -- Pending requester sees own request via get_my_join_requests, NOT centre private data
  SELECT COUNT(*) INTO v_count FROM public.get_my_join_requests() WHERE id = v_req_student_id;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 4d FAILED: Requester cannot read own pending join request';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.coaching_centres WHERE id = v_centre_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 4e FAILED: Pending requester gained SELECT on private coaching_centres row';
  END IF;

  -- Teacher request + cancel test + rejection test
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_user::text, 'role', 'authenticated')::text, true);
  v_res := public.submit_centre_join_request(v_code_a, 'teacher', 'Physics instructor');
  v_req_teacher_id := (v_res->>'request_id')::UUID;

  v_res := public.submit_centre_join_request(v_code_b, 'teacher', 'Will cancel');
  v_req_cancel_id := (v_res->>'request_id')::UUID;
  v_res := public.cancel_centre_join_request(v_req_cancel_id);
  IF v_res->>'status' <> 'cancelled' THEN
    RAISE EXCEPTION 'CHECK 4f FAILED: User could not cancel own pending join request';
  END IF;

  -- Cannot cancel someone else's pending request
  v_failed := FALSE;
  BEGIN
    PERFORM public.cancel_centre_join_request(v_req_student_id);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4g FAILED: User cancelled another user''s join request';
  END IF;

  -- Pending limit (max 5 open pending requests per user)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_spam_user::text, 'role', 'authenticated')::text, true);
  v_res := public.submit_centre_join_request(v_code_c1, 'student', NULL);
  v_req_c1_id := (v_res->>'request_id')::UUID;
  PERFORM public.submit_centre_join_request(v_code_c2, 'student', NULL);
  PERFORM public.submit_centre_join_request(v_code_c3, 'student', NULL);
  PERFORM public.submit_centre_join_request(v_code_c4, 'student', NULL);
  PERFORM public.submit_centre_join_request(v_code_c5, 'student', NULL);
  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a, 'student', NULL);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4h FAILED: Per-user max 5 pending requests limit was exceeded';
  END IF;

  -- Cancelling 1 pending request frees a slot cleanly
  PERFORM public.cancel_centre_join_request(v_req_c1_id);
  v_res := public.submit_centre_join_request(v_code_c1, 'student', NULL);
  IF v_res->>'status' <> 'pending' THEN
    RAISE EXCEPTION 'CHECK 4h2 FAILED: Re-submitting after cancellation did not succeed cleanly';
  END IF;

  -- Suspended user cannot re-apply to bypass suspension
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_susp_user::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a, 'teacher', 'Bypass attempt');
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 4i FAILED: Suspended member was allowed to submit join request';
  END IF;

  -- --------------------------------------------------------------------------
  -- 5. Cross-Centre Isolation & Direct Tamper Protections
  -- --------------------------------------------------------------------------
  -- Prepare rejection-test request against Centre A
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_reject_user::text, 'role', 'authenticated')::text, true);
  v_res := public.submit_centre_join_request(v_code_a, 'student', NULL);
  v_req_reject_id := (v_res->>'request_id')::UUID;

  -- Centre B Admin cannot read, approve, reject, rotate, or toggle Centre A
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_b::text, 'role', 'authenticated')::text, true);

  v_failed := FALSE;
  BEGIN
    PERFORM * FROM public.get_centre_join_requests(v_centre_a, 'pending');
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5a FAILED: Centre B Admin accessed Centre A join request queue';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM public.review_centre_join_request(v_req_student_id, 'approved', NULL);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5b FAILED: Centre B Admin approved Centre A join request';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM public.rotate_centre_joining_code(v_centre_a);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5c FAILED: Centre B Admin rotated Centre A joining code';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM public.set_centre_joining_enabled(v_centre_a, FALSE);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5d FAILED: Centre B Admin toggled Centre A joining_enabled';
  END IF;

  -- Non-admin requester cannot approve their own request
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_user::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.review_centre_join_request(v_req_student_id, 'approved', NULL);
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5e FAILED: Requester self-approved own join request';
  END IF;

  -- Centre A Admin cannot directly UPDATE joining_code or joining_enabled bypassing RPCs
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    UPDATE public.coaching_centres SET joining_code = 'AAAAAAAA' WHERE id = v_centre_a;
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5f FAILED: Direct UPDATE on coaching_centres.joining_code bypassed protect_centre_security()';
  END IF;

  v_failed := FALSE;
  BEGIN
    UPDATE public.coaching_centres SET joining_enabled = FALSE WHERE id = v_centre_a;
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 5g FAILED: Direct UPDATE on coaching_centres.joining_enabled bypassed protect_centre_security()';
  END IF;

  -- --------------------------------------------------------------------------
  -- 6. Centre A Admin Queue, Approval, Rejection, Profiles & trusted_rpc Restore
  -- --------------------------------------------------------------------------
  SELECT COUNT(*) INTO v_count
  FROM public.get_centre_join_requests(v_centre_a, 'pending');
  IF v_count <> 3 THEN
    RAISE EXCEPTION 'CHECK 6a FAILED: Centre A expected 3 pending join requests, got %', v_count;
  END IF;

  -- Approve Student -> active membership + student_profiles + student_code; trusted_rpc stays false
  v_res := public.review_centre_join_request(v_req_student_id, 'approved', NULL);
  v_student_code := v_res->>'student_code';
  IF v_res->>'status' <> 'approved' OR v_res->>'role' <> 'student' OR COALESCE(v_student_code, '') = '' THEN
    RAISE EXCEPTION 'CHECK 6b FAILED: Student approval response incomplete (%)', v_res;
  END IF;

  v_trusted_val := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  IF v_trusted_val <> 'false' THEN
    RAISE EXCEPTION 'CHECK 6c FAILED: shikkhangon.trusted_rpc leaked (%) after student approval', v_trusted_val;
  END IF;

  -- Approve Teacher -> active membership + private teacher_profiles (is_public = FALSE)
  v_res := public.review_centre_join_request(v_req_teacher_id, 'approved', NULL);
  IF v_res->>'status' <> 'approved' OR v_res->>'role' <> 'teacher' THEN
    RAISE EXCEPTION 'CHECK 6d FAILED: Teacher approval response invalid (%)', v_res;
  END IF;

  SELECT tp.is_public INTO v_is_public
  FROM public.teacher_profiles tp
  WHERE tp.centre_id = v_centre_a
    AND tp.user_id = v_teacher_user;
  IF v_is_public IS DISTINCT FROM FALSE THEN
    RAISE EXCEPTION 'CHECK 6e FAILED: Newly approved teacher profile must start with is_public = FALSE (got %)', v_is_public;
  END IF;

  -- Reject request -> zero membership rows + 24h cooldown blocks immediate resubmit
  v_res := public.review_centre_join_request(v_req_reject_id, 'rejected', 'Not a current batch student');
  IF v_res->>'status' <> 'rejected' THEN
    RAISE EXCEPTION 'CHECK 6f FAILED: Rejection response invalid (%)', v_res;
  END IF;

  SELECT COUNT(*) INTO v_count
  FROM public.centre_memberships
  WHERE centre_id = v_centre_a AND user_id = v_reject_user;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 6g FAILED: Rejected join request created a centre_memberships row';
  END IF;

  -- Re-reviewing already-processed request fails
  v_failed := FALSE;
  BEGIN
    PERFORM public.review_centre_join_request(v_req_reject_id, 'approved', NULL);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 6h FAILED: Already-rejected request was re-approved';
  END IF;

  -- Nested trusted_rpc='true' preservation across review + exception path
  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);
  BEGIN
    PERFORM public.review_centre_join_request(v_req_student_id, 'approved', NULL);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  v_trusted_val := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
  IF v_trusted_val <> 'true' THEN
    RAISE EXCEPTION 'CHECK 6i FAILED: Nested shikkhangon.trusted_rpc was clobbered on exception (%)', v_trusted_val;
  END IF;
  PERFORM set_config('shikkhangon.trusted_rpc', 'false', true);

  -- Rejected user cooldown verified
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_reject_user::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a, 'student', 'Retry immediately');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 6j FAILED: Rejected user bypassed 24h cooldown';
  END IF;

  -- Approved Student & Teacher can now read Centre A private record via active membership
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_student_user::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.coaching_centres WHERE id = v_centre_a;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 6k FAILED: Approved student cannot read authorized Centre A';
  END IF;

  -- Approved student cannot read teacher's private profile (is_public = FALSE + HIGH-01) or admin queue
  SELECT COUNT(*) INTO v_count FROM public.public_centre_teachers WHERE centre_id = v_centre_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 6l FAILED: Private teacher profile (is_public = FALSE) leaked into public_centre_teachers';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.teacher_profiles WHERE centre_id = v_centre_a;
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 6l2 FAILED: Approved student directly read private public.teacher_profiles rows (HIGH-01 regression)';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM * FROM public.get_centre_join_requests(v_centre_a, 'pending');
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 6m FAILED: Approved student accessed Centre A join request queue';
  END IF;

  -- Approved active member cannot re-submit a join request to same centre
  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a, 'teacher', 'Role escalation check');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 6n FAILED: Already active student was able to submit duplicate join request';
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_user::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count
  FROM public.teacher_profiles
  WHERE centre_id = v_centre_a AND user_id = v_teacher_user;
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 6o FAILED: Approved teacher cannot read own newly created teacher_profiles row';
  END IF;

  -- Verify audit_logs recorded join request, approval, cancellation, and rejection events
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  SELECT COUNT(*) INTO v_count
  FROM public.audit_logs
  WHERE centre_id IN (v_centre_a, v_centre_b)
    AND action IN ('membership.join_requested', 'membership.join_approved', 'membership.join_rejected', 'membership.join_cancelled');
  IF v_count < 6 THEN
    RAISE EXCEPTION 'CHECK 6p FAILED: Expected >= 6 join audit_logs rows, got %', v_count;
  END IF;
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- --------------------------------------------------------------------------
  -- 7. Code Rotation & Toggle Off / On Behaviour
  -- --------------------------------------------------------------------------
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a::text, 'role', 'authenticated')::text, true);
  v_res := public.rotate_centre_joining_code(v_centre_a);
  v_code_a_new := v_res->>'joining_code';
  IF v_code_a_new !~ '^[A-HJ-NP-Z2-9]{8}$' OR v_code_a_new = v_code_a THEN
    RAISE EXCEPTION 'CHECK 7a FAILED: Joining code did not rotate cleanly (% -> %)', v_code_a, v_code_a_new;
  END IF;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_teacher_user::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.lookup_centre_by_joining_code(v_code_a);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 7b FAILED: Old joining code remained active after rotation';
  END IF;
  SELECT COUNT(*) INTO v_count FROM public.lookup_centre_by_joining_code(v_code_a_new);
  IF v_count <> 1 THEN
    RAISE EXCEPTION 'CHECK 7c FAILED: Rotated joining code did not resolve to Centre A';
  END IF;

  -- Disable joining -> lookup returns 0 and submission fails
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a::text, 'role', 'authenticated')::text, true);
  PERFORM public.set_centre_joining_enabled(v_centre_a, FALSE);

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_spam_user::text, 'role', 'authenticated')::text, true);
  SELECT COUNT(*) INTO v_count FROM public.lookup_centre_by_joining_code(v_code_a_new);
  IF v_count <> 0 THEN
    RAISE EXCEPTION 'CHECK 7d FAILED: Disabled joining centre remained discoverable';
  END IF;

  v_failed := FALSE;
  BEGIN
    PERFORM public.submit_centre_join_request(v_code_a_new, 'student', NULL);
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 7e FAILED: Join request succeeded when joining_enabled = FALSE';
  END IF;

  -- --------------------------------------------------------------------------
  -- 8. Concurrency & Race-Guard Verification (Read Committed Protection)
  -- --------------------------------------------------------------------------
  -- 8a. Pending request approval must NEVER overwrite a concurrently inserted suspended membership
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_race_susp_user::text, 'role', 'authenticated')::text, true);
  v_res := public.submit_centre_join_request(v_code_b, 'teacher', 'Race test suspended');
  v_req_race_susp_id := (v_res->>'request_id')::UUID;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  INSERT INTO public.centre_memberships (centre_id, user_id, role, status, joined_at)
  VALUES (v_centre_b, v_race_susp_user, 'student', 'suspended', NOW());
  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_b::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.review_centre_join_request(v_req_race_susp_id, 'approved', 'Race overwrite attempt');
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 8a FAILED: Approving join request overwrote concurrently inserted suspended membership';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  SELECT status, role INTO v_status_check, v_role_check
  FROM public.centre_memberships
  WHERE centre_id = v_centre_b AND user_id = v_race_susp_user;
  IF v_status_check IS DISTINCT FROM 'suspended' THEN
    RAISE EXCEPTION 'CHECK 8a2 FAILED: Suspended membership status changed after rejected race approval (% / %)', v_status_check, v_role_check;
  END IF;
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- 8b. Pending student request approval must NEVER downgrade a concurrently inserted centre_admin role
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_race_admin_user::text, 'role', 'authenticated')::text, true);
  v_res := public.submit_centre_join_request(v_code_b, 'student', 'Race test admin');
  v_req_race_admin_id := (v_res->>'request_id')::UUID;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  INSERT INTO public.centre_memberships (centre_id, user_id, role, status, joined_at)
  VALUES (v_centre_b, v_race_admin_user, 'centre_admin', 'active', NOW());
  EXECUTE 'SET LOCAL ROLE authenticated';

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_b::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.review_centre_join_request(v_req_race_admin_id, 'approved', 'Race downgrade attempt');
  EXCEPTION WHEN SQLSTATE '42501' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 8b FAILED: Approving student join request overwrote existing centre_admin role';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', true);
  SELECT status, role INTO v_status_check, v_role_check
  FROM public.centre_memberships
  WHERE centre_id = v_centre_b AND user_id = v_race_admin_user;
  IF v_role_check IS DISTINCT FROM 'centre_admin' OR v_status_check IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'CHECK 8b2 FAILED: centre_admin membership altered after rejected race approval (% / %)', v_status_check, v_role_check;
  END IF;
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- 8c. Already-reviewed request cannot be reviewed a second time
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin_a::text, 'role', 'authenticated')::text, true);
  v_failed := FALSE;
  BEGIN
    PERFORM public.review_centre_join_request(v_req_student_id, 'rejected', 'Double review attempt');
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    v_failed := TRUE;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'CHECK 8c FAILED: Already-approved join request was reviewed a second time';
  END IF;

  RAISE NOTICE 'ALL MIGRATION 0017 CENTRE JOINING SECURITY CHECKS PASSED.';
END $$;

ROLLBACK;

-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 5 / Self-Service Discovery & Joining
-- Migration 0017: Centre Joining Codes, Join Requests & Secure RPCs
-- ============================================================================
-- Preserves Migrations 0001–0016 without modifying any prior migration file.
-- Additive database foundation for Student & Teacher self-service joining:
--   1. Unique, non-ambiguous 8-character joining_code & joining_enabled flag
--      on public.coaching_centres (excluded from public_coaching_centres).
--   2. public.centre_join_requests table with strict role/status constraints,
--      duplicate pending prevention, and read-only client RLS.
--   3. Rate-limited discovery + full SECURITY DEFINER RPC workflow:
--      - lookup_centre_by_joining_code(TEXT)
--      - submit_centre_join_request(TEXT, TEXT, TEXT)
--      - cancel_centre_join_request(UUID)
--      - get_my_join_requests()
--      - get_centre_join_requests(UUID, TEXT)
--      - review_centre_join_request(UUID, TEXT, TEXT)
--      - rotate_centre_joining_code(UUID)
--      - set_centre_joining_enabled(UUID, BOOLEAN)
--
-- APPLICATION & ROLLOUT INSTRUCTIONS (TRANSACTION-SAFE):
--   1. Do NOT assume Vercel Preview uses a separate Supabase database (Preview
--      and Production may share the same Supabase project).
--   2. Back up / snapshot the target database before applying.
--   3. Verify Migrations 0001–0016 are already applied cleanly.
--   4. Apply this file inside a single atomic transaction:
--        psql:       psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f 0017_centre_joining_codes_and_requests.sql
--        SQL Editor: Wrap the full script in BEGIN; ... COMMIT;
--   5. Because this migration is additive (nullable -> backfilled -> NOT NULL
--      joining_code, new tables/RPCs, and backwards-compatible trigger updates),
--      existing 0001–0016 workflows continue operating safely before Phase 2 UI
--      deployment.
--   6. Execute supabase/tests/centre_joining_tests.sql inside its isolated
--      BEGIN; ... ROLLBACK; block (preferring a separate test database).
-- ============================================================================

-- ============================================================================
-- 1. CENTRE JOINING CODES ON public.coaching_centres
-- ============================================================================
ALTER TABLE public.coaching_centres
  ADD COLUMN IF NOT EXISTS joining_code TEXT,
  ADD COLUMN IF NOT EXISTS joining_enabled BOOLEAN NOT NULL DEFAULT TRUE;

-- Internal generator using 32 unambiguous uppercase characters (no 0/O or 1/I)
-- so mask `& 31` has zero modulo bias across 256 byte values.
CREATE OR REPLACE FUNCTION public.generate_unique_centre_joining_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_alphabet CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes    BYTEA;
  v_code     TEXT;
  v_attempt  INTEGER := 0;
  v_i        INTEGER;
  v_idx      INTEGER;
BEGIN
  LOOP
    v_attempt := v_attempt + 1;
    IF v_attempt > 64 THEN
      RAISE EXCEPTION 'Unable to allocate unique centre joining code' USING ERRCODE = 'P0001';
    END IF;

    v_bytes := extensions.gen_random_bytes(8);
    v_code := '';
    FOR v_i IN 0..7 LOOP
      v_idx := (get_byte(v_bytes, v_i) & 31) + 1;
      v_code := v_code || substr(v_alphabet, v_idx, 1);
    END LOOP;

    IF NOT EXISTS (
      SELECT 1 FROM public.coaching_centres c WHERE c.joining_code = v_code
    ) THEN
      RETURN v_code;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_unique_centre_joining_code() FROM PUBLIC, anon, authenticated;

-- Safely backfill any existing centres lacking a valid 8-character code
DO $$
DECLARE
  v_row RECORD;
BEGIN
  FOR v_row IN
    SELECT c.id
    FROM public.coaching_centres c
    WHERE c.joining_code IS NULL
       OR c.joining_code !~ '^[A-HJ-NP-Z2-9]{8}$'
    FOR UPDATE
  LOOP
    UPDATE public.coaching_centres
    SET joining_code = public.generate_unique_centre_joining_code()
    WHERE id = v_row.id;
  END LOOP;
END $$;

ALTER TABLE public.coaching_centres
  ALTER COLUMN joining_code SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.coaching_centres'::regclass
      AND conname = 'chk_coaching_centres_joining_code_format'
  ) THEN
    ALTER TABLE public.coaching_centres
      ADD CONSTRAINT chk_coaching_centres_joining_code_format
      CHECK (joining_code ~ '^[A-HJ-NP-Z2-9]{8}$');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_coaching_centres_joining_code
  ON public.coaching_centres (joining_code);

-- Auto-generate joining_code on INSERT (compatible with register_coaching_centre
-- and test fixtures); alphabetical name ensures execution before trg_protect_centre_security.
CREATE OR REPLACE FUNCTION public.ensure_centre_joining_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF NEW.joining_code IS NULL OR btrim(NEW.joining_code) = '' THEN
    NEW.joining_code := public.generate_unique_centre_joining_code();
  ELSE
    NEW.joining_code := upper(btrim(NEW.joining_code));
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.ensure_centre_joining_code() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_ensure_centre_joining_code ON public.coaching_centres;
CREATE TRIGGER trg_ensure_centre_joining_code
  BEFORE INSERT ON public.coaching_centres
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_centre_joining_code();

-- Extend protect_centre_security() (0010) to also protect joining_code and
-- joining_enabled from direct client tampering outside trusted RPCs / Super Admin.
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

      IF NEW.joining_code IS DISTINCT FROM OLD.joining_code
         OR NEW.joining_enabled IS DISTINCT FROM OLD.joining_enabled THEN
        RAISE EXCEPTION 'Permission denied: use joining code RPCs to manage centre joining settings'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_centre_security() FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 2. JOIN REQUESTS TABLE & RATE-LIMIT STATE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.centre_join_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_role TEXT NOT NULL CHECK (requested_role IN ('student', 'teacher')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  request_note TEXT CHECK (request_note IS NULL OR char_length(btrim(request_note)) <= 500),
  rejection_reason TEXT CHECK (rejection_reason IS NULL OR char_length(btrim(rejection_reason)) <= 500),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_centre_join_requests_one_pending
  ON public.centre_join_requests (centre_id, user_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_centre_join_requests_centre_status
  ON public.centre_join_requests (centre_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_centre_join_requests_user_status
  ON public.centre_join_requests (user_id, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_centre_join_requests_updated_at ON public.centre_join_requests;
CREATE TRIGGER trg_centre_join_requests_updated_at
  BEFORE UPDATE ON public.centre_join_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Least-privilege table grants: all writes must go through SECURITY DEFINER RPCs
REVOKE ALL ON public.centre_join_requests FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE ON public.centre_join_requests FROM authenticated;
GRANT SELECT ON public.centre_join_requests TO authenticated;

ALTER TABLE public.centre_join_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view own join requests" ON public.centre_join_requests;
CREATE POLICY "Users view own join requests"
  ON public.centre_join_requests
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Centre admins view own centre join requests" ON public.centre_join_requests;
CREATE POLICY "Centre admins view own centre join requests"
  ON public.centre_join_requests
  FOR SELECT TO authenticated
  USING (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
  );

-- Internal per-user lookup rate-limit state (no client grants or policies)
CREATE TABLE IF NOT EXISTS public.centre_lookup_rate_limits (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

REVOKE ALL ON public.centre_lookup_rate_limits FROM PUBLIC, anon, authenticated;
ALTER TABLE public.centre_lookup_rate_limits ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. SECURE DISCOVERY & SELF-SERVICE JOINING RPCs
-- ============================================================================

-- 3a. Lookup active centre by exact joining code (authenticated + rate-limited)
CREATE OR REPLACE FUNCTION public.lookup_centre_by_joining_code(p_code TEXT)
RETURNS TABLE (
  centre_id   UUID,
  name        TEXT,
  name_bn     TEXT,
  slug        TEXT,
  district    TEXT,
  centre_type TEXT,
  logo_path   TEXT,
  brand_color TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id          UUID := auth.uid();
  v_clean_code       TEXT;
  v_rate_row         RECORD;
  v_window_seconds   CONSTANT INTEGER := 900; -- 15 minutes
  v_max_attempts     CONSTANT INTEGER := 20;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to look up a coaching centre' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.centre_lookup_rate_limits (user_id, window_started_at, attempt_count, last_attempt_at)
  VALUES (v_user_id, NOW(), 0, NOW())
  ON CONFLICT (user_id) DO NOTHING;

  SELECT rl.window_started_at, rl.attempt_count
  INTO v_rate_row
  FROM public.centre_lookup_rate_limits rl
  WHERE rl.user_id = v_user_id
  FOR UPDATE;

  IF v_rate_row.window_started_at <= NOW() - make_interval(secs => v_window_seconds) THEN
    UPDATE public.centre_lookup_rate_limits
    SET window_started_at = NOW(),
        attempt_count = 1,
        last_attempt_at = NOW()
    WHERE user_id = v_user_id;
  ELSIF v_rate_row.attempt_count >= v_max_attempts THEN
    RAISE EXCEPTION 'Too many joining code lookup attempts. Please wait a few minutes and try again.'
      USING ERRCODE = 'P0001';
  ELSE
    UPDATE public.centre_lookup_rate_limits
    SET attempt_count = v_rate_row.attempt_count + 1,
        last_attempt_at = NOW()
    WHERE user_id = v_user_id;
  END IF;

  v_clean_code := upper(regexp_replace(btrim(COALESCE(p_code, '')), '[^A-Za-z0-9]', '', 'g'));
  IF v_clean_code !~ '^[A-HJ-NP-Z2-9]{8}$' THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.id AS centre_id,
    c.name,
    c.name_bn,
    c.slug,
    c.district,
    c.centre_type,
    c.logo_path,
    c.brand_color
  FROM public.coaching_centres c
  WHERE c.joining_code = v_clean_code
    AND c.status = 'active'
    AND c.joining_enabled = TRUE
    AND public.is_centre_active(c.id)
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.lookup_centre_by_joining_code(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lookup_centre_by_joining_code(TEXT) TO authenticated;

-- 3b. Submit a join request (verified email required, student/teacher only)
CREATE OR REPLACE FUNCTION public.submit_centre_join_request(
  p_joining_code   TEXT,
  p_requested_role TEXT,
  p_request_note   TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id            UUID := auth.uid();
  v_email_confirmed_at TIMESTAMPTZ;
  v_platform_role      TEXT;
  v_clean_code         TEXT;
  v_clean_role         TEXT;
  v_clean_note         TEXT;
  v_centre             RECORD;
  v_existing_status    TEXT;
  v_pending_total      INTEGER;
  v_request_id         UUID;
  v_constraint         TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required to submit a join request' USING ERRCODE = '42501';
  END IF;

  SELECT u.email_confirmed_at
  INTO v_email_confirmed_at
  FROM auth.users u
  WHERE u.id = v_user_id;

  IF v_email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Verified email address required to submit a join request' USING ERRCODE = '42501';
  END IF;

  SELECT p.platform_role
  INTO v_platform_role
  FROM public.profiles p
  WHERE p.id = v_user_id;

  IF v_platform_role = 'super_admin' THEN
    RAISE EXCEPTION 'Platform Super Admins cannot request membership in individual coaching centres'
      USING ERRCODE = '42501';
  END IF;

  v_clean_role := lower(btrim(COALESCE(p_requested_role, '')));
  IF v_clean_role = 'centre_admin' THEN
    RAISE EXCEPTION 'Permission denied: only student or teacher roles can be requested'
      USING ERRCODE = '42501';
  END IF;
  IF v_clean_role NOT IN ('student', 'teacher') THEN
    RAISE EXCEPTION 'Invalid requested role: must be student or teacher' USING ERRCODE = '22023';
  END IF;

  v_clean_note := NULLIF(btrim(COALESCE(p_request_note, '')), '');
  IF v_clean_note IS NOT NULL AND char_length(v_clean_note) > 500 THEN
    RAISE EXCEPTION 'Request note cannot exceed 500 characters' USING ERRCODE = '22023';
  END IF;

  v_clean_code := upper(regexp_replace(btrim(COALESCE(p_joining_code, '')), '[^A-Za-z0-9]', '', 'g'));
  IF v_clean_code !~ '^[A-HJ-NP-Z2-9]{8}$' THEN
    RAISE EXCEPTION 'Invalid joining code format' USING ERRCODE = '22023';
  END IF;

  -- Serialize concurrent join-request submissions per user so the 5-pending
  -- limit, duplicate guard, and 24-hour rejection cooldown cannot race under
  -- READ COMMITTED isolation.
  PERFORM pg_advisory_xact_lock(
    hashtext('centre_join_request_user'),
    hashtext(v_user_id::TEXT)
  );

  SELECT c.id, c.name, c.slug, c.status, c.joining_enabled
  INTO v_centre
  FROM public.coaching_centres c
  WHERE c.joining_code = v_clean_code
  LIMIT 1
  FOR SHARE;

  IF v_centre.id IS NULL
     OR v_centre.status IS DISTINCT FROM 'active'
     OR v_centre.joining_enabled IS DISTINCT FROM TRUE
     OR NOT public.is_centre_active(v_centre.id) THEN
    RAISE EXCEPTION 'Invalid joining code or coaching centre is not currently accepting join requests'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT cm.status
  INTO v_existing_status
  FROM public.centre_memberships cm
  WHERE cm.centre_id = v_centre.id
    AND cm.user_id = v_user_id;

  IF v_existing_status = 'suspended' THEN
    RAISE EXCEPTION 'Permission denied: your membership in this coaching centre is suspended'
      USING ERRCODE = '42501';
  ELSIF v_existing_status IN ('active', 'pending') THEN
    RAISE EXCEPTION 'You are already associated with this coaching centre' USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.centre_join_requests r
    WHERE r.centre_id = v_centre.id
      AND r.user_id = v_user_id
      AND r.status = 'pending'
  ) THEN
    RAISE EXCEPTION 'You already have a pending join request for this coaching centre' USING ERRCODE = 'P0001';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.centre_join_requests r
    WHERE r.centre_id = v_centre.id
      AND r.user_id = v_user_id
      AND r.status = 'rejected'
      AND r.reviewed_at > NOW() - INTERVAL '24 hours'
  ) THEN
    RAISE EXCEPTION 'Please wait 24 hours before submitting another join request to this centre'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT COUNT(*)
  INTO v_pending_total
  FROM public.centre_join_requests r
  WHERE r.user_id = v_user_id
    AND r.status = 'pending';

  IF v_pending_total >= 5 THEN
    RAISE EXCEPTION 'You have reached the maximum of 5 pending join requests' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.centre_join_requests (
    centre_id, user_id, requested_role, status, request_note
  )
  VALUES (
    v_centre.id, v_user_id, v_clean_role, 'pending', v_clean_note
  )
  RETURNING id INTO v_request_id;

  INSERT INTO public.audit_logs (centre_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    v_centre.id,
    v_user_id,
    'membership.join_requested',
    'centre_join_requests',
    v_request_id,
    jsonb_build_object('requested_role', v_clean_role)
  );

  RETURN jsonb_build_object(
    'request_id', v_request_id,
    'centre_id', v_centre.id,
    'centre_name', v_centre.name,
    'centre_slug', v_centre.slug,
    'requested_role', v_clean_role,
    'status', 'pending'
  );
EXCEPTION WHEN unique_violation THEN
  GET STACKED DIAGNOSTICS v_constraint = CONSTRAINT_NAME;
  IF v_constraint = 'uq_centre_join_requests_one_pending' THEN
    RAISE EXCEPTION 'You already have a pending join request for this coaching centre' USING ERRCODE = 'P0001';
  END IF;
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_centre_join_request(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_centre_join_request(TEXT, TEXT, TEXT) TO authenticated;

-- 3c. Cancel own pending join request
CREATE OR REPLACE FUNCTION public.cancel_centre_join_request(p_request_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_req     RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT *
  INTO v_req
  FROM public.centre_join_requests r
  WHERE r.id = p_request_id
  FOR UPDATE;

  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Join request not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_req.user_id IS DISTINCT FROM v_user_id THEN
    RAISE EXCEPTION 'Permission denied: cannot cancel another user''s join request' USING ERRCODE = '42501';
  END IF;

  IF v_req.status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Only pending join requests can be cancelled' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.centre_join_requests
  SET status = 'cancelled',
      updated_at = NOW()
  WHERE id = v_req.id;

  INSERT INTO public.audit_logs (centre_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    v_req.centre_id,
    v_user_id,
    'membership.join_cancelled',
    'centre_join_requests',
    v_req.id,
    jsonb_build_object('requested_role', v_req.requested_role)
  );

  RETURN jsonb_build_object(
    'request_id', v_req.id,
    'centre_id', v_req.centre_id,
    'status', 'cancelled'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_centre_join_request(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_centre_join_request(UUID) TO authenticated;

-- 3d. List current user's own join requests (includes safe centre display fields)
CREATE OR REPLACE FUNCTION public.get_my_join_requests()
RETURNS TABLE (
  id               UUID,
  centre_id        UUID,
  centre_name      TEXT,
  centre_name_bn   TEXT,
  centre_slug      TEXT,
  requested_role   TEXT,
  status           TEXT,
  request_note     TEXT,
  rejection_reason TEXT,
  created_at       TIMESTAMPTZ,
  reviewed_at      TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.centre_id,
    c.name AS centre_name,
    c.name_bn AS centre_name_bn,
    c.slug AS centre_slug,
    r.requested_role,
    r.status,
    r.request_note,
    r.rejection_reason,
    r.created_at,
    r.reviewed_at
  FROM public.centre_join_requests r
  JOIN public.coaching_centres c ON c.id = r.centre_id
  WHERE r.user_id = v_user_id
  ORDER BY r.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_join_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_join_requests() TO authenticated;

-- 3e. Centre Admin queue listing (scoped strictly to own centre)
CREATE OR REPLACE FUNCTION public.get_centre_join_requests(
  p_centre_id UUID,
  p_status    TEXT DEFAULT 'pending'
)
RETURNS TABLE (
  id               UUID,
  centre_id        UUID,
  user_id          UUID,
  requester_name   TEXT,
  requester_email  TEXT,
  requested_role   TEXT,
  status           TEXT,
  request_note     TEXT,
  rejection_reason TEXT,
  reviewed_by      UUID,
  reviewed_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_clean_status TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_centre_id IS NULL THEN
    RAISE EXCEPTION 'Centre ID is required' USING ERRCODE = '22023';
  END IF;

  IF NOT (public.is_super_admin() OR public.has_centre_role(p_centre_id, ARRAY['centre_admin'])) THEN
    RAISE EXCEPTION 'Permission denied: only Centre Admins can view centre join requests' USING ERRCODE = '42501';
  END IF;

  v_clean_status := NULLIF(lower(btrim(COALESCE(p_status, ''))), '');
  IF v_clean_status IS NOT NULL AND v_clean_status NOT IN ('pending', 'approved', 'rejected', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid join request status filter' USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.centre_id,
    r.user_id,
    p.full_name AS requester_name,
    p.email AS requester_email,
    r.requested_role,
    r.status,
    r.request_note,
    r.rejection_reason,
    r.reviewed_by,
    r.reviewed_at,
    r.created_at
  FROM public.centre_join_requests r
  JOIN public.profiles p ON p.id = r.user_id
  WHERE r.centre_id = p_centre_id
    AND (v_clean_status IS NULL OR r.status = v_clean_status)
  ORDER BY r.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_centre_join_requests(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_centre_join_requests(UUID, TEXT) TO authenticated;

-- 3f. Centre Admin approves or rejects a pending join request atomically
CREATE OR REPLACE FUNCTION public.review_centre_join_request(
  p_request_id       UUID,
  p_decision         TEXT,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_reviewer_id      UUID := auth.uid();
  v_decision         TEXT := lower(btrim(COALESCE(p_decision, '')));
  v_clean_reason     TEXT := NULLIF(btrim(COALESCE(p_rejection_reason, '')), '');
  v_req              RECORD;
  v_existing_mem     RECORD;
  v_req_platform     TEXT;
  v_membership_id    UUID;
  v_student_code     TEXT;
  v_teacher_name     TEXT;
  v_teacher_email    TEXT;
  v_prev_trusted_rpc TEXT := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
BEGIN
  IF v_reviewer_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF v_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision: must be approved or rejected' USING ERRCODE = '22023';
  END IF;

  IF v_clean_reason IS NOT NULL AND char_length(v_clean_reason) > 500 THEN
    RAISE EXCEPTION 'Rejection reason cannot exceed 500 characters' USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_req
  FROM public.centre_join_requests r
  WHERE r.id = p_request_id
  FOR UPDATE;

  IF v_req.id IS NULL THEN
    RAISE EXCEPTION 'Join request not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (public.is_super_admin() OR public.has_centre_role(v_req.centre_id, ARRAY['centre_admin'])) THEN
    RAISE EXCEPTION 'Permission denied: only Centre Admins can review join requests for this centre'
      USING ERRCODE = '42501';
  END IF;

  IF v_req.status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Join request has already been processed (current status: %)', v_req.status
      USING ERRCODE = 'P0001';
  END IF;

  IF v_req.requested_role NOT IN ('student', 'teacher') THEN
    RAISE EXCEPTION 'Permission denied: invalid requested role on join request'
      USING ERRCODE = '42501';
  END IF;

  IF v_req.user_id = v_reviewer_id THEN
    RAISE EXCEPTION 'Permission denied: cannot review your own join request'
      USING ERRCODE = '42501';
  END IF;

  IF v_decision = 'rejected' THEN
    UPDATE public.centre_join_requests
    SET status = 'rejected',
        rejection_reason = v_clean_reason,
        reviewed_by = v_reviewer_id,
        reviewed_at = NOW(),
        updated_at = NOW()
    WHERE id = v_req.id;

    INSERT INTO public.audit_logs (centre_id, actor_id, action, target_table, target_id, metadata)
    VALUES (
      v_req.centre_id,
      v_reviewer_id,
      'membership.join_rejected',
      'centre_join_requests',
      v_req.id,
      jsonb_build_object(
        'user_id', v_req.user_id,
        'requested_role', v_req.requested_role,
        'reason', v_clean_reason
      )
    );

    RETURN jsonb_build_object(
      'request_id', v_req.id,
      'centre_id', v_req.centre_id,
      'status', 'rejected'
    );
  END IF;

  -- Approval path: validate target centre & requester invariants
  IF NOT public.is_centre_active(v_req.centre_id) THEN
    RAISE EXCEPTION 'Target coaching centre is not active' USING ERRCODE = 'P0001';
  END IF;

  SELECT p.platform_role
  INTO v_req_platform
  FROM public.profiles p
  WHERE p.id = v_req.user_id;

  IF v_req_platform = 'super_admin' THEN
    RAISE EXCEPTION 'Platform Super Admins cannot hold tenant memberships' USING ERRCODE = '42501';
  END IF;

  -- Serialize concurrent membership mutations for the same (centre_id, user_id)
  -- so an approval cannot race with a newly inserted suspended or centre_admin row.
  PERFORM pg_advisory_xact_lock(
    hashtext('centre_membership_lock'),
    hashtext(v_req.centre_id::TEXT || ':' || v_req.user_id::TEXT)
  );

  SELECT cm.id, cm.role, cm.status
  INTO v_existing_mem
  FROM public.centre_memberships cm
  WHERE cm.centre_id = v_req.centre_id
    AND cm.user_id = v_req.user_id
  FOR UPDATE;

  IF v_existing_mem.id IS NOT NULL THEN
    IF v_existing_mem.status = 'suspended' THEN
      RAISE EXCEPTION 'Permission denied: cannot approve join request for a suspended member'
        USING ERRCODE = '42501';
    END IF;
    IF v_existing_mem.role = 'centre_admin' AND v_req.requested_role IS DISTINCT FROM 'centre_admin' THEN
      RAISE EXCEPTION 'Permission denied: cannot overwrite an existing centre_admin role'
        USING ERRCODE = '42501';
    END IF;
    IF v_existing_mem.role = 'teacher' AND v_req.requested_role = 'student' THEN
      RAISE EXCEPTION 'Permission denied: cannot downgrade an existing teacher membership to student'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);

  INSERT INTO public.centre_memberships (centre_id, user_id, role, status, approved_by, approved_at)
  VALUES (v_req.centre_id, v_req.user_id, v_req.requested_role, 'active', v_reviewer_id, NOW())
  ON CONFLICT (centre_id, user_id) DO UPDATE
    SET role = EXCLUDED.role,
        status = 'active',
        approved_by = COALESCE(public.centre_memberships.approved_by, EXCLUDED.approved_by),
        approved_at = COALESCE(public.centre_memberships.approved_at, NOW()),
        updated_at = NOW()
    WHERE public.centre_memberships.status IS DISTINCT FROM 'suspended'
      AND public.centre_memberships.role IS DISTINCT FROM 'centre_admin'
      AND NOT (public.centre_memberships.role = 'teacher' AND EXCLUDED.role = 'student')
  RETURNING id INTO v_membership_id;

  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);

  IF v_membership_id IS NULL THEN
    RAISE EXCEPTION 'Permission denied: concurrent membership protection prevented overwriting suspended or privileged role'
      USING ERRCODE = '42501';
  END IF;

  IF v_req.requested_role = 'student' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.student_profiles sp
      WHERE sp.centre_id = v_req.centre_id
        AND sp.user_id = v_req.user_id
    ) THEN
      v_student_code := public.generate_centre_student_code(v_req.centre_id);
      INSERT INTO public.student_profiles (centre_id, membership_id, user_id, student_code)
      VALUES (v_req.centre_id, v_membership_id, v_req.user_id, v_student_code)
      ON CONFLICT (centre_id, user_id) DO NOTHING;
    ELSE
      SELECT sp.student_code INTO v_student_code
      FROM public.student_profiles sp
      WHERE sp.centre_id = v_req.centre_id
        AND sp.user_id = v_req.user_id
      LIMIT 1;
    END IF;
  ELSIF v_req.requested_role = 'teacher' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.teacher_profiles tp
      WHERE tp.centre_id = v_req.centre_id
        AND (tp.membership_id = v_membership_id OR tp.user_id = v_req.user_id)
    ) THEN
      SELECT
        COALESCE(NULLIF(btrim(p.full_name), ''), NULLIF(btrim(split_part(p.email, '@', 1)), ''), 'Teacher'),
        NULLIF(btrim(COALESCE(p.email, '')), '')
      INTO v_teacher_name, v_teacher_email
      FROM public.profiles p
      WHERE p.id = v_req.user_id;

      INSERT INTO public.teacher_profiles (
        centre_id, membership_id, user_id, display_name, email, is_public, is_active
      )
      VALUES (
        v_req.centre_id, v_membership_id, v_req.user_id, v_teacher_name, v_teacher_email, FALSE, TRUE
      );
    END IF;
  END IF;

  UPDATE public.centre_join_requests
  SET status = 'approved',
      rejection_reason = NULL,
      reviewed_by = v_reviewer_id,
      reviewed_at = NOW(),
      updated_at = NOW()
  WHERE id = v_req.id;

  UPDATE public.profiles
  SET last_centre_id = COALESCE(last_centre_id, v_req.centre_id)
  WHERE id = v_req.user_id;

  INSERT INTO public.audit_logs (centre_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    v_req.centre_id,
    v_reviewer_id,
    'membership.join_approved',
    'centre_join_requests',
    v_req.id,
    jsonb_build_object(
      'user_id', v_req.user_id,
      'membership_id', v_membership_id,
      'role', v_req.requested_role
    )
  );

  RETURN jsonb_build_object(
    'request_id', v_req.id,
    'centre_id', v_req.centre_id,
    'membership_id', v_membership_id,
    'role', v_req.requested_role,
    'status', 'approved',
    'student_code', v_student_code
  );
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.review_centre_join_request(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_centre_join_request(UUID, TEXT, TEXT) TO authenticated;

-- 3g. Rotate centre joining code (Centre Admin of own active centre or Super Admin)
CREATE OR REPLACE FUNCTION public.rotate_centre_joining_code(p_centre_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_actor_id         UUID := auth.uid();
  v_new_code         TEXT;
  v_prev_trusted_rpc TEXT := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_centre_id IS NULL THEN
    RAISE EXCEPTION 'Centre ID is required' USING ERRCODE = '22023';
  END IF;

  IF NOT (public.is_super_admin() OR public.has_centre_role(p_centre_id, ARRAY['centre_admin'])) THEN
    RAISE EXCEPTION 'Permission denied: only Centre Admins can rotate this centre''s joining code'
      USING ERRCODE = '42501';
  END IF;

  v_new_code := public.generate_unique_centre_joining_code();

  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);

  UPDATE public.coaching_centres
  SET joining_code = v_new_code,
      updated_at = NOW()
  WHERE id = p_centre_id;

  IF NOT FOUND THEN
    PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);
    RAISE EXCEPTION 'Coaching centre not found' USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);

  INSERT INTO public.audit_logs (centre_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    p_centre_id,
    v_actor_id,
    'centre.joining_code_rotated',
    'coaching_centres',
    p_centre_id,
    jsonb_build_object('rotated', true)
  );

  RETURN jsonb_build_object(
    'centre_id', p_centre_id,
    'joining_code', v_new_code
  );
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.rotate_centre_joining_code(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_centre_joining_code(UUID) TO authenticated;

-- 3h. Enable or disable self-service joining for a centre
CREATE OR REPLACE FUNCTION public.set_centre_joining_enabled(
  p_centre_id UUID,
  p_enabled   BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_actor_id         UUID := auth.uid();
  v_prev_trusted_rpc TEXT := COALESCE(NULLIF(current_setting('shikkhangon.trusted_rpc', true), ''), 'false');
BEGIN
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_centre_id IS NULL OR p_enabled IS NULL THEN
    RAISE EXCEPTION 'p_centre_id and p_enabled must not be null' USING ERRCODE = '22023';
  END IF;

  IF NOT (public.is_super_admin() OR public.has_centre_role(p_centre_id, ARRAY['centre_admin'])) THEN
    RAISE EXCEPTION 'Permission denied: only Centre Admins can change joining settings'
      USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', 'true', true);

  UPDATE public.coaching_centres
  SET joining_enabled = p_enabled,
      updated_at = NOW()
  WHERE id = p_centre_id;

  IF NOT FOUND THEN
    PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);
    RAISE EXCEPTION 'Coaching centre not found' USING ERRCODE = 'P0002';
  END IF;

  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);

  INSERT INTO public.audit_logs (centre_id, actor_id, action, target_table, target_id, metadata)
  VALUES (
    p_centre_id,
    v_actor_id,
    'centre.joining_toggled',
    'coaching_centres',
    p_centre_id,
    jsonb_build_object('joining_enabled', p_enabled)
  );

  RETURN jsonb_build_object(
    'centre_id', p_centre_id,
    'joining_enabled', p_enabled
  );
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('shikkhangon.trusted_rpc', v_prev_trusted_rpc, true);
  RAISE;
END;
$$;

REVOKE ALL ON FUNCTION public.set_centre_joining_enabled(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_centre_joining_enabled(UUID, BOOLEAN) TO authenticated;

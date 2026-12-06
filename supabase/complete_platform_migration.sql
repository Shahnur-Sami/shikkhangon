-- ============================================================
-- Vector Academy - Complete Platform Migration (Ordered & Idempotent)
-- Safe to run on an existing database with live users/profiles/policies.
-- Preserves existing accounts, profiles, auth triggers, and RLS.
-- ============================================================

-- 1. Ensure UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- 2. STUDENT ID SEQUENCE, ATOMIC GENERATOR & BACKFILL
-- ============================================================
CREATE SEQUENCE IF NOT EXISTS public.student_id_seq START WITH 1;

CREATE OR REPLACE FUNCTION public.generate_student_id()
RETURNS TEXT AS $$
DECLARE
  new_id    TEXT;
  year_part TEXT;
BEGIN
  year_part := EXTRACT(YEAR FROM NOW())::TEXT;
  new_id := 'VA-' || year_part || '-' || LPAD(nextval('public.student_id_seq')::TEXT, 4, '0');
  RETURN new_id;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

GRANT USAGE, SELECT ON SEQUENCE public.student_id_seq TO postgres, service_role, authenticated, anon;

-- Sync student_id_seq above any existing VA-YYYY-NNNN values so simultaneous
-- registrations can never collide with existing student IDs.
DO $$
DECLARE
  max_seq BIGINT;
BEGIN
  SELECT COALESCE(
    MAX((regexp_match(student_id, '^VA-\d{4}-(\d+)$'))[1]::BIGINT),
    0
  )
  INTO max_seq
  FROM public.profiles
  WHERE student_id ~ '^VA-\d{4}-\d+$';

  IF max_seq > 0 THEN
    PERFORM setval('public.student_id_seq', max_seq, true);
  END IF;
END $$;

-- Ensure any inserted profile without a student_id receives one server-side
CREATE OR REPLACE FUNCTION public.ensure_profile_student_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.student_id IS NULL OR btrim(NEW.student_id) = '' THEN
    NEW.student_id := public.generate_student_id();
  END IF;
  IF NEW.admission_date IS NULL THEN
    NEW.admission_date := CURRENT_DATE;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

DROP TRIGGER IF EXISTS trg_ensure_profile_student_id ON public.profiles;
CREATE TRIGGER trg_ensure_profile_student_id
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_profile_student_id();

-- Safely backfill any existing users/profiles that lack a student_id
UPDATE public.profiles
SET student_id = public.generate_student_id(),
    updated_at = NOW()
WHERE student_id IS NULL OR btrim(student_id) = '';

-- Backfill admission_date for existing student profiles if NULL
UPDATE public.profiles
SET admission_date = COALESCE(created_at::DATE, CURRENT_DATE)
WHERE admission_date IS NULL;

-- Improve handle_new_user() without breaking existing auth flow:
-- checks for existing profile first so repeated logins never waste sequence numbers.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_student_id TEXT;
  v_email      TEXT;
  v_full_name  TEXT;
  v_avatar     TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id) THEN
    RETURN NEW;
  END IF;

  v_email     := COALESCE(NEW.email, NEW.raw_user_meta_data->>'email', '');
  v_full_name := COALESCE(
                   NEW.raw_user_meta_data->>'full_name',
                   NEW.raw_user_meta_data->>'name',
                   split_part(v_email, '@', 1)
                 );
  v_avatar    := COALESCE(
                   NEW.raw_user_meta_data->>'avatar_url',
                   NEW.raw_user_meta_data->>'picture'
                 );
  v_student_id := public.generate_student_id();

  INSERT INTO public.profiles (
    id, email, full_name, avatar_url, student_id, role, account_status, admission_date
  )
  VALUES (
    NEW.id, v_email, v_full_name, v_avatar, v_student_id, 'student', 'pending', CURRENT_DATE
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user: failed for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created'
  ) THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
  END IF;
END $$;

-- ============================================================
-- 3. HELPER SECURITY FUNCTIONS (with explicit search_path)
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   STABLE
   SET search_path = public, auth;

CREATE OR REPLACE FUNCTION public.is_active_student()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'student' AND account_status = 'active'
  );
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   STABLE
   SET search_path = public, auth;

-- ============================================================
-- 4. PROTECT RESTRICTED PROFILE FIELDS AT DATABASE LEVEL
-- Prevents students from escalating role, changing student_id,
-- self-activating account_status, or modifying email/admission_date.
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_profile_restricted_fields()
RETURNS TRIGGER AS $$
BEGIN
  -- Service role / postgres SQL Editor / migrations (auth.uid() IS NULL) and admins can update any field
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Permission denied: cannot modify role' USING ERRCODE = '42501';
    END IF;
    IF NEW.student_id IS DISTINCT FROM OLD.student_id THEN
      RAISE EXCEPTION 'Permission denied: cannot modify student_id' USING ERRCODE = '42501';
    END IF;
    IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Permission denied: cannot modify account_status' USING ERRCODE = '42501';
    END IF;
    IF NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Permission denied: cannot modify email' USING ERRCODE = '42501';
    END IF;
    IF NEW.admission_date IS DISTINCT FROM OLD.admission_date THEN
      RAISE EXCEPTION 'Permission denied: cannot modify admission_date' USING ERRCODE = '42501';
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

DROP TRIGGER IF EXISTS trg_protect_profile_restricted_fields ON public.profiles;
CREATE TRIGGER trg_protect_profile_restricted_fields
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_profile_restricted_fields();

-- ============================================================
-- 5. ADDITIVE SCHEMA ENHANCEMENTS (Preserving existing data)
-- ============================================================

-- 5a. Teachers: add designation, qualification, experience
ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS designation TEXT,
  ADD COLUMN IF NOT EXISTS qualification TEXT,
  ADD COLUMN IF NOT EXISTS experience TEXT;

-- 5b. Study Materials: add editable upload_date and composite index
ALTER TABLE public.study_materials
  ADD COLUMN IF NOT EXISTS upload_date DATE DEFAULT CURRENT_DATE;

UPDATE public.study_materials
SET upload_date = COALESCE((created_at AT TIME ZONE 'UTC')::DATE, CURRENT_DATE)
WHERE upload_date IS NULL;

CREATE INDEX IF NOT EXISTS idx_study_materials_class_subject
  ON public.study_materials(class_name, subject_id, is_active);

-- 5c. Notices: add editable notice_date
ALTER TABLE public.notices
  ADD COLUMN IF NOT EXISTS notice_date DATE DEFAULT CURRENT_DATE;

UPDATE public.notices
SET notice_date = COALESCE((created_at AT TIME ZONE 'UTC')::DATE, CURRENT_DATE)
WHERE notice_date IS NULL;

-- 5d. Assignments & Submissions: add marks, max_marks, feedback_released, reviewed_at
ALTER TABLE public.assignments
  ADD COLUMN IF NOT EXISTS max_marks NUMERIC(6,2) DEFAULT 100;

ALTER TABLE public.assignment_submissions
  ADD COLUMN IF NOT EXISTS marks NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS max_marks NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS feedback_released BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'assignment_submissions_marks_nonnegative'
  ) THEN
    ALTER TABLE public.assignment_submissions
      ADD CONSTRAINT assignment_submissions_marks_nonnegative
      CHECK (marks IS NULL OR marks >= 0);
  END IF;
END $$;

-- ============================================================
-- 6. ROW LEVEL SECURITY POLICIES (Additive / Hardening only)
-- Does not drop working profile SELECT policies or weaken RLS.
-- ============================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admission_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_settings ENABLE ROW LEVEL SECURITY;

-- Always replace "Users can update own limited fields" to eliminate self-referencing RLS recursion.
-- Restricted fields (role, student_id, account_status, email, admission_date) are enforced by trg_protect_profile_restricted_fields.
DROP POLICY IF EXISTS "Users can update own limited fields" ON public.profiles;
CREATE POLICY "Users can update own limited fields"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DO $$
BEGIN
  -- Ensure authenticated users can read own profile (without replacing if already present)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Users can view own profile'
  ) THEN
    CREATE POLICY "Users can view own profile"
      ON public.profiles FOR SELECT USING (auth.uid() = id);
  END IF;

  -- Ensure admins can view & update all profiles
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Admins can view all profiles'
  ) THEN
    CREATE POLICY "Admins can view all profiles"
      ON public.profiles FOR SELECT USING (public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Admins can update all profiles'
  ) THEN
    CREATE POLICY "Admins can update all profiles"
      ON public.profiles FOR UPDATE USING (public.is_admin());
  END IF;

  -- Admins can delete submissions if needed
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'assignment_submissions' AND policyname = 'Admins can delete submissions'
  ) THEN
    CREATE POLICY "Admins can delete submissions"
      ON public.assignment_submissions FOR DELETE USING (public.is_admin());
  END IF;
END $$;

-- ============================================================
-- 7. STORAGE BUCKETS & STRICT STORAGE RLS POLICIES
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'study-materials', 'study-materials', false, 52428800,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/jpeg',
    'image/png'
  ]
)
ON CONFLICT (id) DO UPDATE SET public = false;

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('assignment-submissions', 'assignment-submissions', false, 52428800)
ON CONFLICT (id) DO UPDATE SET public = false;

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('assignments', 'assignments', false, 52428800)
ON CONFLICT (id) DO UPDATE SET public = false;

INSERT INTO storage.buckets (id, name, public)
VALUES ('teachers', 'teachers', true)
ON CONFLICT (id) DO NOTHING;

-- Tighten assignments bucket SELECT so only active students or admins can download
DROP POLICY IF EXISTS "Students can download assignments" ON storage.objects;
CREATE POLICY "Students can download assignments" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'assignments' AND (public.is_active_student() OR public.is_admin())
  );

-- Allow admins full management on study-materials, assignments, teachers
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can update study materials'
  ) THEN
    CREATE POLICY "Admins can update study materials" ON storage.objects
      FOR UPDATE USING (bucket_id = 'study-materials' AND public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can update assignments'
  ) THEN
    CREATE POLICY "Admins can update assignments" ON storage.objects
      FOR UPDATE USING (bucket_id = 'assignments' AND public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can delete assignments'
  ) THEN
    CREATE POLICY "Admins can delete assignments" ON storage.objects
      FOR DELETE USING (bucket_id = 'assignments' AND public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can update teacher photos'
  ) THEN
    CREATE POLICY "Admins can update teacher photos" ON storage.objects
      FOR UPDATE USING (bucket_id = 'teachers' AND public.is_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can delete teacher photos'
  ) THEN
    CREATE POLICY "Admins can delete teacher photos" ON storage.objects
      FOR DELETE USING (bucket_id = 'teachers' AND public.is_admin());
  END IF;

  -- CRITICAL PRIVACY: Students can ONLY read/update/delete THEIR OWN submissions folder
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Students can view own submissions'
  ) THEN
    CREATE POLICY "Students can view own submissions" ON storage.objects
      FOR SELECT USING (
        bucket_id = 'assignment-submissions' AND
        auth.uid() IS NOT NULL AND
        (storage.foldername(name))[1] = 'submissions' AND
        (storage.foldername(name))[2] = auth.uid()::TEXT
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Students can update own submissions'
  ) THEN
    CREATE POLICY "Students can update own submissions" ON storage.objects
      FOR UPDATE USING (
        bucket_id = 'assignment-submissions' AND
        auth.uid() IS NOT NULL AND
        (storage.foldername(name))[1] = 'submissions' AND
        (storage.foldername(name))[2] = auth.uid()::TEXT
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Students can delete own submissions'
  ) THEN
    CREATE POLICY "Students can delete own submissions" ON storage.objects
      FOR DELETE USING (
        bucket_id = 'assignment-submissions' AND
        auth.uid() IS NOT NULL AND
        (storage.foldername(name))[1] = 'submissions' AND
        (storage.foldername(name))[2] = auth.uid()::TEXT
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Admins can delete any submission'
  ) THEN
    CREATE POLICY "Admins can delete any submission" ON storage.objects
      FOR DELETE USING (bucket_id = 'assignment-submissions' AND public.is_admin());
  END IF;
END $$;

-- ============================================================
-- 8. SAFE ADMIN BOOTSTRAP HELPER (DB/SQL-ONLY, NEVER PUBLIC)
-- Revoke execute from anon and authenticated so frontend users
-- can NEVER invoke it. Run manually in Supabase SQL Editor:
--   SELECT public.promote_user_to_admin('your-admin@gmail.com');
-- ============================================================
CREATE OR REPLACE FUNCTION public.promote_user_to_admin(target_email TEXT)
RETURNS VOID AS $$
BEGIN
  UPDATE public.profiles
  SET role = 'admin',
      account_status = 'active',
      updated_at = NOW()
  WHERE lower(email) = lower(target_email);

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No user profile found for email: %', target_email;
  END IF;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

REVOKE ALL ON FUNCTION public.promote_user_to_admin(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.promote_user_to_admin(TEXT) TO postgres, service_role;

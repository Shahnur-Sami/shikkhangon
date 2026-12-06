-- ============================================================
-- Vector Academy - Complete Admin & RLS Permissions Fix Migration
-- Safe, ordered, and idempotent.
-- Preserves all user accounts, profiles, Google OAuth, and RLS privacy.
-- Run this ENTIRE file in Supabase SQL Editor.
-- ============================================================

-- 1. Ensure schema usage & table-level SQL grants
-- Root cause: tables in public schema lacked explicit GRANT privileges for
-- the authenticated (and required public anon) roles, causing 403 / 42501
-- "permission denied for table ..." even for valid admins and RLS policies.
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- 1a. Strict least-privilege for anonymous visitors (public pages only)
REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.study_materials FROM anon;
REVOKE ALL ON public.notices FROM anon;
REVOKE ALL ON public.notice_reads FROM anon;
REVOKE ALL ON public.assignments FROM anon;
REVOKE ALL ON public.assignment_submissions FROM anon;
REVOKE ALL ON public.student_feedback FROM anon;

GRANT SELECT ON public.teachers TO anon;
GRANT SELECT ON public.subjects TO anon;
GRANT SELECT ON public.website_settings TO anon;
GRANT INSERT ON public.admission_inquiries TO anon;

-- 1b. Table privileges for authenticated users (row access remains strictly gated by RLS)
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teachers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subjects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_materials TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notices TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notice_reads TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_submissions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_feedback TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admission_inquiries TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.website_settings TO authenticated;

-- Sequence usage
GRANT USAGE, SELECT ON SEQUENCE public.student_id_seq TO postgres, service_role, authenticated;

-- ============================================================
-- 2. Harden is_admin() and is_active_student() (No RLS Recursion)
-- SECURITY DEFINER with explicit search_path = public, auth ensures
-- querying public.profiles inside RLS policies does not recurse.
-- ============================================================
ALTER TABLE public.profiles NO FORCE ROW LEVEL SECURITY;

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

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_active_student() TO authenticated, anon;

-- ============================================================
-- 3. Protect Assignment Submission Review Fields From Student Tampering
-- Students can re-upload their own file, but NEVER modify marks/reviews.
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_submission_review_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.student_id IS DISTINCT FROM OLD.student_id THEN
      RAISE EXCEPTION 'Permission denied: cannot modify student_id' USING ERRCODE = '42501';
    END IF;
    IF NEW.assignment_id IS DISTINCT FROM OLD.assignment_id THEN
      RAISE EXCEPTION 'Permission denied: cannot modify assignment_id' USING ERRCODE = '42501';
    END IF;
    IF NEW.is_reviewed IS DISTINCT FROM OLD.is_reviewed
       OR NEW.marks IS DISTINCT FROM OLD.marks
       OR NEW.max_marks IS DISTINCT FROM OLD.max_marks
       OR NEW.admin_remarks IS DISTINCT FROM OLD.admin_remarks
       OR NEW.feedback_released IS DISTINCT FROM OLD.feedback_released
       OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at THEN
      RAISE EXCEPTION 'Permission denied: only admins can review or grade submissions' USING ERRCODE = '42501';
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
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_submission_review_fields();

-- ============================================================
-- 3b. Protect Restricted Profile Fields (No RLS Self-Reference)
-- Keeps trg_protect_profile_restricted_fields active so replacing the
-- recursive UPDATE policy with a simple auth.uid() = id check stays secure.
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_profile_restricted_fields()
RETURNS TRIGGER AS $$
BEGIN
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
-- 4. Ensure RLS Is Enabled & All Admin + Student Policies Exist
-- Replaces the self-referencing "Users can update own limited fields"
-- policy to eliminate infinite recursion while preserving security.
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

-- Always replace the UPDATE policy on profiles to prevent self-referencing recursion
DROP POLICY IF EXISTS "Users can update own limited fields" ON public.profiles;
CREATE POLICY "Users can update own limited fields"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DO $$
BEGIN
  -- PROFILES (remaining policies - no self-referencing queries)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Users can view own profile') THEN
    CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Admins can view all profiles') THEN
    CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT USING (public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Admins can update all profiles') THEN
    CREATE POLICY "Admins can update all profiles" ON public.profiles FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Admins can insert profiles') THEN
    CREATE POLICY "Admins can insert profiles" ON public.profiles FOR INSERT WITH CHECK (public.is_admin());
  END IF;

  -- TEACHERS
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='teachers' AND policyname='Anyone can view active teachers') THEN
    CREATE POLICY "Anyone can view active teachers" ON public.teachers FOR SELECT USING (is_active = TRUE);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='teachers' AND policyname='Admins can manage teachers') THEN
    CREATE POLICY "Admins can manage teachers" ON public.teachers FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- SUBJECTS
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='subjects' AND policyname='Anyone can view active subjects') THEN
    CREATE POLICY "Anyone can view active subjects" ON public.subjects FOR SELECT USING (is_active = TRUE);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='subjects' AND policyname='Admins can manage subjects') THEN
    CREATE POLICY "Admins can manage subjects" ON public.subjects FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- STUDY MATERIALS
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='study_materials' AND policyname='Active students can view materials') THEN
    CREATE POLICY "Active students can view materials" ON public.study_materials FOR SELECT USING (is_active = TRUE AND (public.is_active_student() OR public.is_admin()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='study_materials' AND policyname='Admins can manage materials') THEN
    CREATE POLICY "Admins can manage materials" ON public.study_materials FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- NOTICES
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='notices' AND policyname='Active students can view published notices') THEN
    CREATE POLICY "Active students can view published notices" ON public.notices FOR SELECT USING (is_published = TRUE AND (public.is_active_student() OR public.is_admin()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='notices' AND policyname='Admins can manage notices') THEN
    CREATE POLICY "Admins can manage notices" ON public.notices FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- NOTICE READS
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='notice_reads' AND policyname='Students can manage own notice reads') THEN
    CREATE POLICY "Students can manage own notice reads" ON public.notice_reads FOR ALL USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='notice_reads' AND policyname='Admins can view notice reads') THEN
    CREATE POLICY "Admins can view notice reads" ON public.notice_reads FOR SELECT USING (public.is_admin());
  END IF;

  -- ASSIGNMENTS
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assignments' AND policyname='Active students can view published assignments') THEN
    CREATE POLICY "Active students can view published assignments" ON public.assignments FOR SELECT USING (is_published = TRUE AND (public.is_active_student() OR public.is_admin()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assignments' AND policyname='Admins can manage assignments') THEN
    CREATE POLICY "Admins can manage assignments" ON public.assignments FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- ASSIGNMENT SUBMISSIONS (Strict student-own + admin-all privacy)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assignment_submissions' AND policyname='Students can view own submissions') THEN
    CREATE POLICY "Students can view own submissions" ON public.assignment_submissions FOR SELECT USING (auth.uid() = student_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assignment_submissions' AND policyname='Students can insert own submissions') THEN
    CREATE POLICY "Students can insert own submissions" ON public.assignment_submissions FOR INSERT WITH CHECK (auth.uid() = student_id AND (public.is_active_student() OR public.is_admin()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assignment_submissions' AND policyname='Students can update own submissions') THEN
    CREATE POLICY "Students can update own submissions" ON public.assignment_submissions FOR UPDATE USING (auth.uid() = student_id) WITH CHECK (auth.uid() = student_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assignment_submissions' AND policyname='Admins can view all submissions') THEN
    CREATE POLICY "Admins can view all submissions" ON public.assignment_submissions FOR SELECT USING (public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assignment_submissions' AND policyname='Admins can update submission reviews') THEN
    CREATE POLICY "Admins can update submission reviews" ON public.assignment_submissions FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='assignment_submissions' AND policyname='Admins can delete submissions') THEN
    CREATE POLICY "Admins can delete submissions" ON public.assignment_submissions FOR DELETE USING (public.is_admin());
  END IF;

  -- STUDENT FEEDBACK (Students own-only; Admin manage all)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='student_feedback' AND policyname='Students can view own feedback') THEN
    CREATE POLICY "Students can view own feedback" ON public.student_feedback FOR SELECT USING (auth.uid() = student_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='student_feedback' AND policyname='Students can insert own feedback') THEN
    CREATE POLICY "Students can insert own feedback" ON public.student_feedback FOR INSERT WITH CHECK (auth.uid() = student_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='student_feedback' AND policyname='Admins can manage all feedback') THEN
    CREATE POLICY "Admins can manage all feedback" ON public.student_feedback FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;

  -- ADMISSION INQUIRIES (Public insert; Admin view/update/delete)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='admission_inquiries' AND policyname='Anyone can submit admission inquiry') THEN
    CREATE POLICY "Anyone can submit admission inquiry" ON public.admission_inquiries FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='admission_inquiries' AND policyname='Admins can view all inquiries') THEN
    CREATE POLICY "Admins can view all inquiries" ON public.admission_inquiries FOR SELECT USING (public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='admission_inquiries' AND policyname='Admins can update inquiries') THEN
    CREATE POLICY "Admins can update inquiries" ON public.admission_inquiries FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='admission_inquiries' AND policyname='Admins can delete inquiries') THEN
    CREATE POLICY "Admins can delete inquiries" ON public.admission_inquiries FOR DELETE USING (public.is_admin());
  END IF;

  -- WEBSITE SETTINGS
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='website_settings' AND policyname='Anyone can read settings') THEN
    CREATE POLICY "Anyone can read settings" ON public.website_settings FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='website_settings' AND policyname='Admins can manage settings') THEN
    CREATE POLICY "Admins can manage settings" ON public.website_settings FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
  END IF;
END $$;

-- ============================================================
-- 5. Ensure ALL Storage Policies Exist Using public.is_admin()
-- ============================================================
DO $$
BEGIN
  -- study-materials
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Students can download study materials') THEN
    CREATE POLICY "Students can download study materials" ON storage.objects FOR SELECT USING (bucket_id = 'study-materials' AND (public.is_active_student() OR public.is_admin()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can upload study materials') THEN
    CREATE POLICY "Admins can upload study materials" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'study-materials' AND public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can update study materials') THEN
    CREATE POLICY "Admins can update study materials" ON storage.objects FOR UPDATE USING (bucket_id = 'study-materials' AND public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can delete study materials') THEN
    CREATE POLICY "Admins can delete study materials" ON storage.objects FOR DELETE USING (bucket_id = 'study-materials' AND public.is_admin());
  END IF;

  -- assignments
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Students can download assignments') THEN
    CREATE POLICY "Students can download assignments" ON storage.objects FOR SELECT USING (bucket_id = 'assignments' AND (public.is_active_student() OR public.is_admin()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can upload assignments') THEN
    CREATE POLICY "Admins can upload assignments" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'assignments' AND public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can update assignments') THEN
    CREATE POLICY "Admins can update assignments" ON storage.objects FOR UPDATE USING (bucket_id = 'assignments' AND public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can delete assignments') THEN
    CREATE POLICY "Admins can delete assignments" ON storage.objects FOR DELETE USING (bucket_id = 'assignments' AND public.is_admin());
  END IF;

  -- assignment-submissions (private)
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Students can upload own submissions') THEN
    CREATE POLICY "Students can upload own submissions" ON storage.objects FOR INSERT WITH CHECK (
      bucket_id = 'assignment-submissions' AND auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = 'submissions' AND (storage.foldername(name))[2] = auth.uid()::TEXT
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Students can view own submissions') THEN
    CREATE POLICY "Students can view own submissions" ON storage.objects FOR SELECT USING (
      bucket_id = 'assignment-submissions' AND auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = 'submissions' AND (storage.foldername(name))[2] = auth.uid()::TEXT
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Students can update own submissions') THEN
    CREATE POLICY "Students can update own submissions" ON storage.objects FOR UPDATE USING (
      bucket_id = 'assignment-submissions' AND auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = 'submissions' AND (storage.foldername(name))[2] = auth.uid()::TEXT
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Students can delete own submissions') THEN
    CREATE POLICY "Students can delete own submissions" ON storage.objects FOR DELETE USING (
      bucket_id = 'assignment-submissions' AND auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = 'submissions' AND (storage.foldername(name))[2] = auth.uid()::TEXT
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='ADMIN ONLY can download submissions') THEN
    CREATE POLICY "ADMIN ONLY can download submissions" ON storage.objects FOR SELECT USING (bucket_id = 'assignment-submissions' AND public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can delete any submission') THEN
    CREATE POLICY "Admins can delete any submission" ON storage.objects FOR DELETE USING (bucket_id = 'assignment-submissions' AND public.is_admin());
  END IF;

  -- teachers
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Public can view teacher photos') THEN
    CREATE POLICY "Public can view teacher photos" ON storage.objects FOR SELECT USING (bucket_id = 'teachers');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can upload teacher photos') THEN
    CREATE POLICY "Admins can upload teacher photos" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'teachers' AND public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can update teacher photos') THEN
    CREATE POLICY "Admins can update teacher photos" ON storage.objects FOR UPDATE USING (bucket_id = 'teachers' AND public.is_admin());
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='storage' AND tablename='objects' AND policyname='Admins can delete teacher photos') THEN
    CREATE POLICY "Admins can delete teacher photos" ON storage.objects FOR DELETE USING (bucket_id = 'teachers' AND public.is_admin());
  END IF;
END $$;

-- ============================================================
-- 6. Verification Query (prints table permissions & RLS state)
-- ============================================================
SELECT
  t.tablename,
  t.rowsecurity AS rls_enabled,
  has_table_privilege('authenticated', 'public.' || t.tablename, 'SELECT') AS auth_select,
  has_table_privilege('authenticated', 'public.' || t.tablename, 'INSERT') AS auth_insert,
  has_table_privilege('authenticated', 'public.' || t.tablename, 'UPDATE') AS auth_update,
  has_table_privilege('authenticated', 'public.' || t.tablename, 'DELETE') AS auth_delete,
  (SELECT count(*) FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = t.tablename) AS policy_count
FROM pg_tables t
WHERE t.schemaname = 'public'
ORDER BY t.tablename;

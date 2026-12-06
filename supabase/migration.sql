-- ============================================================
-- Vector Academy - Supabase Database Migration
-- Run this in your Supabase SQL Editor
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- PROFILES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin', 'teacher')),
  student_id TEXT UNIQUE,
  class_name TEXT,
  batch TEXT,
  school TEXT,
  admission_date DATE,
  account_status TEXT NOT NULL DEFAULT 'pending' CHECK (account_status IN ('pending', 'active', 'suspended')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- STUDENT ID SEQUENCE & FUNCTION
-- ============================================================
CREATE SEQUENCE IF NOT EXISTS student_id_seq START WITH 1;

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

-- ============================================================
-- AUTO-CREATE PROFILE TRIGGER
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_student_id TEXT;
  v_email      TEXT;
  v_full_name  TEXT;
  v_avatar     TEXT;
BEGIN
  v_email     := COALESCE(NEW.email, NEW.raw_user_meta_data->>'email', '');
  v_full_name := COALESCE(
                   NEW.raw_user_meta_data->>'full_name',
                   NEW.raw_user_meta_data->>'name',
                   split_part(v_email, '@', 1)
                 );
  v_avatar    := NEW.raw_user_meta_data->>'avatar_url';
  v_student_id := public.generate_student_id();

  INSERT INTO public.profiles (id, email, full_name, avatar_url, student_id, role, account_status)
  VALUES (NEW.id, v_email, v_full_name, v_avatar, v_student_id, 'student', 'pending')
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'handle_new_user: failed for user %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public, auth;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- TEACHERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.teachers (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name TEXT NOT NULL,
  name_bn TEXT,
  university TEXT NOT NULL,
  department TEXT NOT NULL,
  short_code TEXT,
  is_ex_bgcian BOOLEAN DEFAULT TRUE,
  bio TEXT,
  photo_url TEXT,
  phone TEXT,
  email TEXT,
  subjects TEXT[] DEFAULT '{}',
  is_active BOOLEAN DEFAULT TRUE,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default teachers
INSERT INTO public.teachers (name, name_bn, university, department, short_code, is_ex_bgcian, subjects, display_order)
VALUES
  ('Mohammad Fahad', 'মোহাম্মদ ফাহাদ', 'CUET', 'CSE', 'CSE', true, ARRAY['পদার্থবিজ্ঞান', 'উচ্চতর গণিত'], 1),
  ('Shahnur Alam', 'শাহনুর আলম', 'CUET', 'ETE', 'ETE', true, ARRAY['পদার্থবিজ্ঞান', 'সাধারণ গণিত'], 2),
  ('Wasif Rohan', 'ওয়াসিফ রোহান', 'CUET', 'CIVIL', 'CIVIL', true, ARRAY['উচ্চতর গণিত', 'সাধারণ গণিত'], 3),
  ('Bijoy Das', 'বিজয় দাশ', 'USTC', 'EEE', 'EEE', true, ARRAY['রসায়ন', 'পদার্থবিজ্ঞান'], 4)
ON CONFLICT DO NOTHING;

-- ============================================================
-- SUBJECTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  name_bn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  color TEXT,
  display_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default subjects
INSERT INTO public.subjects (name_bn, name_en, display_order)
VALUES
  ('পদার্থবিজ্ঞান', 'Physics', 1),
  ('রসায়ন', 'Chemistry', 2),
  ('উচ্চতর গণিত', 'Higher Mathematics', 3),
  ('সাধারণ গণিত', 'General Mathematics', 4)
ON CONFLICT DO NOTHING;

-- ============================================================
-- STUDY MATERIALS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.study_materials (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  chapter TEXT,
  class_name TEXT,
  material_type TEXT NOT NULL DEFAULT 'other' CHECK (material_type IN ('class_notes', 'pdf_notes', 'lecture_slides', 'question_paper', 'model_test', 'question_bank', 'other')),
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size BIGINT,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_study_materials_subject ON public.study_materials(subject_id);
CREATE INDEX IF NOT EXISTS idx_study_materials_active ON public.study_materials(is_active);

-- ============================================================
-- NOTICES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.notices (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'examination', 'class_schedule', 'holiday', 'admission', 'results', 'important')),
  is_pinned BOOLEAN DEFAULT FALSE,
  is_published BOOLEAN DEFAULT TRUE,
  attachment_path TEXT,
  attachment_name TEXT,
  published_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notices_published ON public.notices(is_published);
CREATE INDEX IF NOT EXISTS idx_notices_pinned ON public.notices(is_pinned);

-- ============================================================
-- NOTICE READS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.notice_reads (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  notice_id UUID NOT NULL REFERENCES public.notices(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(notice_id, student_id)
);

-- ============================================================
-- ASSIGNMENTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  instructions TEXT,
  subject_id UUID REFERENCES public.subjects(id) ON DELETE SET NULL,
  class_name TEXT,
  batch TEXT,
  deadline TIMESTAMPTZ,
  file_path TEXT,
  file_name TEXT,
  is_published BOOLEAN DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assignments_published ON public.assignments(is_published);

-- ============================================================
-- ASSIGNMENT SUBMISSIONS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size BIGINT,
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  is_late BOOLEAN DEFAULT FALSE,
  is_reviewed BOOLEAN DEFAULT FALSE,
  admin_remarks TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(assignment_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_submissions_student ON public.assignment_submissions(student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_assignment ON public.assignment_submissions(assignment_id);

-- ============================================================
-- STUDENT FEEDBACK TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.student_feedback (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('teaching_quality', 'study_materials', 'class_environment', 'subject_difficulty', 'suggestions', 'general')),
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  message TEXT NOT NULL,
  is_anonymous BOOLEAN DEFAULT FALSE,
  is_reviewed BOOLEAN DEFAULT FALSE,
  admin_response TEXT,
  is_approved_public BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_student ON public.student_feedback(student_id);

-- ============================================================
-- ADMISSION INQUIRIES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.admission_inquiries (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  student_name TEXT NOT NULL,
  guardian_name TEXT,
  phone TEXT NOT NULL,
  school TEXT,
  class_name TEXT,
  subjects TEXT[] DEFAULT '{}',
  message TEXT,
  is_reviewed BOOLEAN DEFAULT FALSE,
  admin_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- WEBSITE SETTINGS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.website_settings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT,
  description TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert default settings
INSERT INTO public.website_settings (key, value, description) VALUES
  ('phone_1', '01979-615751', 'প্রথম ফোন নম্বর'),
  ('phone_2', '01894-344685', 'দ্বিতীয় ফোন নম্বর'),
  ('location_bn', 'বিজিসির দক্ষিণ গেইটের বিপরীত পাশে', 'অবস্থান (বাংলা)'),
  ('location_en', 'Opposite the South Gate of BGC', 'Location (English)'),
  ('google_maps_url', 'https://maps.google.com/?q=BGC+South+Gate+Chittagong', 'Google Maps লিঙ্ক'),
  ('admission_status', 'open', 'ভর্তির অবস্থা'),
  ('monthly_fee', '১২০০', 'মাসিক বেতন'),
  ('previous_fee', '১৫০০', 'পূর্ববর্তী বেতন'),
  ('batch_start_month', 'জানুয়ারি', 'ব্যাচ শুরুর মাস'),
  ('lectures_per_month', '২৪', 'মাসে লেকচার'),
  ('admission_offer', 'ভর্তি হলে অধ্যায়ভিত্তিক প্রশ্নব্যাংক ফ্রি!', 'বিশেষ অফার')
ON CONFLICT (key) DO NOTHING;

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

-- Enable RLS on all tables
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

-- Helper function to check admin role (uses database, not frontend)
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

-- Protect restricted profile columns without a self-referencing RLS policy
CREATE OR REPLACE FUNCTION public.protect_profile_restricted_fields()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.student_id IS DISTINCT FROM OLD.student_id
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.email IS DISTINCT FROM OLD.email
       OR NEW.admission_date IS DISTINCT FROM OLD.admission_date THEN
      RAISE EXCEPTION 'Permission denied: cannot modify restricted profile fields' USING ERRCODE = '42501';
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

-- PROFILES policies (no self-referencing queries)
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
DROP POLICY IF EXISTS "Users can update own limited fields" ON public.profiles;
CREATE POLICY "Users can update own limited fields"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT USING (public.is_admin());
CREATE POLICY "Admins can update all profiles" ON public.profiles FOR UPDATE USING (public.is_admin()) WITH CHECK (public.is_admin());
-- Allow trigger (auth.uid() IS NULL in trigger context) and self-insert
CREATE POLICY "Allow profile creation by trigger and self" ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id OR auth.uid() IS NULL);
CREATE POLICY "Admins can insert profiles" ON public.profiles FOR INSERT
  WITH CHECK (public.is_admin());

-- TEACHERS policies
CREATE POLICY "Anyone can view active teachers" ON public.teachers FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Admins can manage teachers" ON public.teachers FOR ALL USING (is_admin());

-- SUBJECTS policies
CREATE POLICY "Anyone can view active subjects" ON public.subjects FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Admins can manage subjects" ON public.subjects FOR ALL USING (is_admin());

-- STUDY MATERIALS policies
CREATE POLICY "Active students can view materials" ON public.study_materials FOR SELECT USING (is_active = TRUE AND (is_active_student() OR is_admin()));
CREATE POLICY "Admins can manage materials" ON public.study_materials FOR ALL USING (is_admin());

-- NOTICES policies
CREATE POLICY "Active students can view published notices" ON public.notices FOR SELECT USING (is_published = TRUE AND (is_active_student() OR is_admin()));
CREATE POLICY "Admins can manage notices" ON public.notices FOR ALL USING (is_admin());

-- NOTICE READS policies
CREATE POLICY "Students can manage own notice reads" ON public.notice_reads FOR ALL USING (auth.uid() = student_id);
CREATE POLICY "Admins can view notice reads" ON public.notice_reads FOR SELECT USING (is_admin());

-- ASSIGNMENTS policies
CREATE POLICY "Active students can view published assignments" ON public.assignments FOR SELECT USING (is_published = TRUE AND (is_active_student() OR is_admin()));
CREATE POLICY "Admins can manage assignments" ON public.assignments FOR ALL USING (is_admin());

-- ASSIGNMENT SUBMISSIONS policies (CRITICAL PRIVACY)
-- Students can only view/manage THEIR OWN submissions
CREATE POLICY "Students can view own submissions" ON public.assignment_submissions FOR SELECT USING (auth.uid() = student_id);
CREATE POLICY "Students can insert own submissions" ON public.assignment_submissions FOR INSERT WITH CHECK (auth.uid() = student_id);
CREATE POLICY "Students can update own submissions" ON public.assignment_submissions FOR UPDATE USING (auth.uid() = student_id);
-- ADMINS ONLY can view ALL submissions
CREATE POLICY "Admins can view all submissions" ON public.assignment_submissions FOR SELECT USING (is_admin());
CREATE POLICY "Admins can update submission reviews" ON public.assignment_submissions FOR UPDATE USING (is_admin());

-- STUDENT FEEDBACK policies
CREATE POLICY "Students can view own feedback" ON public.student_feedback FOR SELECT USING (auth.uid() = student_id);
CREATE POLICY "Students can insert own feedback" ON public.student_feedback FOR INSERT WITH CHECK (auth.uid() = student_id);
CREATE POLICY "Admins can manage all feedback" ON public.student_feedback FOR ALL USING (is_admin());

-- ADMISSION INQUIRIES policies (public insert, admin-only view)
CREATE POLICY "Anyone can submit admission inquiry" ON public.admission_inquiries FOR INSERT WITH CHECK (true);
CREATE POLICY "Admins can view all inquiries" ON public.admission_inquiries FOR SELECT USING (is_admin());
CREATE POLICY "Admins can update inquiries" ON public.admission_inquiries FOR UPDATE USING (is_admin());

-- WEBSITE SETTINGS policies
CREATE POLICY "Anyone can read settings" ON public.website_settings FOR SELECT USING (true);
CREATE POLICY "Admins can manage settings" ON public.website_settings FOR ALL USING (is_admin());

-- ============================================================
-- STORAGE BUCKETS (Run these or create in Supabase dashboard)
-- ============================================================

-- Study materials bucket (private)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('study-materials', 'study-materials', false, 52428800, ARRAY['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO NOTHING;

-- Assignment submissions bucket (private - most restricted)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('assignment-submissions', 'assignment-submissions', false, 52428800)
ON CONFLICT (id) DO NOTHING;

-- Assignments bucket (private)
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('assignments', 'assignments', false, 52428800)
ON CONFLICT (id) DO NOTHING;

-- Teachers bucket (public)
INSERT INTO storage.buckets (id, name, public)
VALUES ('teachers', 'teachers', true)
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- STORAGE POLICIES
-- ============================================================

-- Study materials: active students and admins can read; only admins upload
CREATE POLICY "Students can download study materials" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'study-materials' AND (public.is_active_student() OR public.is_admin())
  );

CREATE POLICY "Admins can upload study materials" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'study-materials' AND public.is_admin()
  );

CREATE POLICY "Admins can delete study materials" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'study-materials' AND public.is_admin()
  );

-- Assignment submissions: students upload to their own path; ONLY ADMINS download
CREATE POLICY "Students can upload own submissions" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'assignment-submissions' AND
    auth.uid() IS NOT NULL AND
    (storage.foldername(name))[2] = auth.uid()::TEXT
  );

CREATE POLICY "ADMIN ONLY can download submissions" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'assignment-submissions' AND public.is_admin()
  );

-- Assignments: active users can download; admins upload
CREATE POLICY "Students can download assignments" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'assignments' AND (public.is_active_student() OR public.is_admin())
  );

CREATE POLICY "Admins can upload assignments" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'assignments' AND public.is_admin()
  );

-- Teachers: public read; admin upload
CREATE POLICY "Public can view teacher photos" ON storage.objects
  FOR SELECT USING (bucket_id = 'teachers');

CREATE POLICY "Admins can upload teacher photos" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'teachers' AND public.is_admin()
  );

-- ============================================================
-- MAKE YOURSELF ADMIN
-- After signing in with your Google account, run this query
-- replacing 'your-email@gmail.com' with your actual email:
-- ============================================================
-- UPDATE public.profiles
-- SET role = 'admin', account_status = 'active'
-- WHERE email = 'your-email@gmail.com';
-- ============================================================

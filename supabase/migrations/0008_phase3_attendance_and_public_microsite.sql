-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 3 Additive Migration 0008
-- Attendance Tables, Tenant Admission Inquiries & Public Microsite Views
-- ============================================================================
-- Preserves all Phase 1 & Phase 2 migrations (0001..0007) without modification.
-- ============================================================================

-- 1. Optional public microsite fields on coaching_centres
ALTER TABLE public.coaching_centres
  ADD COLUMN IF NOT EXISTS about_text TEXT,
  ADD COLUMN IF NOT EXISTS admission_open BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS admission_note TEXT;

-- 2. Safe uploader_name on study_materials (avoids exposing profiles table to students)
ALTER TABLE public.study_materials
  ADD COLUMN IF NOT EXISTS uploader_name TEXT;

CREATE OR REPLACE FUNCTION public.populate_material_uploader_name()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.uploaded_by IS NOT NULL AND (NEW.uploader_name IS NULL OR btrim(NEW.uploader_name) = '') THEN
    SELECT COALESCE(full_name, email)
    INTO NEW.uploader_name
    FROM public.profiles
    WHERE id = NEW.uploaded_by;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public;

DROP TRIGGER IF EXISTS trg_populate_material_uploader_name ON public.study_materials;
CREATE TRIGGER trg_populate_material_uploader_name
  BEFORE INSERT ON public.study_materials
  FOR EACH ROW EXECUTE FUNCTION public.populate_material_uploader_name();

-- 3. Auto-generate student_code on student_profiles INSERT when omitted
CREATE OR REPLACE FUNCTION public.ensure_student_profile_code()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.student_code IS NULL OR btrim(NEW.student_code) = '' THEN
    NEW.student_code := public.generate_centre_student_code(NEW.centre_id);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public;

DROP TRIGGER IF EXISTS trg_ensure_student_profile_code ON public.student_profiles;
CREATE TRIGGER trg_ensure_student_profile_code
  BEFORE INSERT ON public.student_profiles
  FOR EACH ROW EXECUTE FUNCTION public.ensure_student_profile_code();

-- ============================================================================
-- 4. ATTENDANCE SESSIONS & RECORDS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.attendance_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  class_id UUID NOT NULL,
  batch_id UUID,
  subject_id UUID,
  session_date DATE NOT NULL DEFAULT CURRENT_DATE,
  topic TEXT,
  taken_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (centre_id, id),
  CONSTRAINT fk_att_sessions_class_same_centre
    FOREIGN KEY (centre_id, class_id)
    REFERENCES public.classes(centre_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_att_sessions_batch_same_centre
    FOREIGN KEY (centre_id, batch_id)
    REFERENCES public.batches(centre_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_att_sessions_subject_same_centre
    FOREIGN KEY (centre_id, subject_id)
    REFERENCES public.subjects(centre_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_lookup
  ON public.attendance_sessions (centre_id, class_id, batch_id, session_date DESC);

CREATE TABLE IF NOT EXISTS public.attendance_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  student_membership_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'present' CHECK (status IN ('present', 'absent', 'late', 'excused')),
  remarks TEXT,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, student_membership_id),
  CONSTRAINT fk_att_records_session_same_centre
    FOREIGN KEY (centre_id, session_id)
    REFERENCES public.attendance_sessions(centre_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_att_records_membership_same_centre
    FOREIGN KEY (centre_id, student_membership_id)
    REFERENCES public.centre_memberships(centre_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_attendance_records_student
  ON public.attendance_records (centre_id, student_membership_id);

-- ============================================================================
-- 5. TENANT-SCOPED ADMISSION INQUIRIES (Public Centre Microsite Form)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.admission_inquiries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL CHECK (char_length(btrim(student_name)) >= 2),
  guardian_name TEXT,
  phone TEXT NOT NULL CHECK (char_length(btrim(phone)) >= 6),
  email TEXT,
  school_or_college TEXT,
  class_interest TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'enrolled', 'archived')),
  admin_notes TEXT,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admission_inquiries_centre
  ON public.admission_inquiries (centre_id, status, created_at DESC);

-- ============================================================================
-- 6. SAFE PUBLIC MICROSITE VIEWS (Zero Private Student / Account Exposure)
-- ============================================================================
DROP VIEW IF EXISTS public.public_coaching_centres;
CREATE VIEW public.public_coaching_centres AS
SELECT
  id,
  name,
  name_bn,
  slug,
  tagline,
  about_text,
  logo_path,
  brand_color,
  phone_1,
  phone_2,
  address_bn,
  address_en,
  district,
  website_url,
  centre_type,
  admission_open,
  admission_note
FROM public.coaching_centres
WHERE status = 'active';

CREATE OR REPLACE VIEW public.public_centre_classes AS
SELECT
  cl.id,
  cl.centre_id,
  cl.name,
  cl.name_bn,
  cl.level,
  cl.display_order
FROM public.classes cl
JOIN public.coaching_centres c ON c.id = cl.centre_id
WHERE c.status = 'active'
  AND cl.is_active = TRUE;

CREATE OR REPLACE VIEW public.public_centre_subjects AS
SELECT
  s.id,
  s.centre_id,
  s.class_id,
  s.name_bn,
  s.name_en,
  s.description,
  s.icon,
  s.color,
  s.display_order
FROM public.subjects s
JOIN public.coaching_centres c ON c.id = s.centre_id
WHERE c.status = 'active'
  AND s.is_active = TRUE;

-- Exposes ONLY intentionally public teacher card fields (never email, phone, user_id, or membership_id)
CREATE OR REPLACE VIEW public.public_centre_teachers AS
SELECT
  tp.id,
  tp.centre_id,
  tp.display_name,
  tp.display_name_bn,
  tp.university,
  tp.department,
  tp.designation,
  tp.qualification,
  tp.experience,
  tp.bio,
  tp.photo_path,
  tp.display_order
FROM public.teacher_profiles tp
JOIN public.coaching_centres c ON c.id = tp.centre_id
WHERE c.status = 'active'
  AND tp.is_active = TRUE
  AND tp.is_public = TRUE;

GRANT SELECT ON public.public_coaching_centres TO anon, authenticated;
GRANT SELECT ON public.public_centre_classes TO anon, authenticated;
GRANT SELECT ON public.public_centre_subjects TO anon, authenticated;
GRANT SELECT ON public.public_centre_teachers TO anon, authenticated;

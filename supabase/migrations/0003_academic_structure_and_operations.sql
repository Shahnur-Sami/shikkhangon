-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 1 Migration 0003
-- Academic Structure & Academic Operations Tables
-- ============================================================================
-- Academic Structure:
--   12. classes
--   13. batches
--   14. subjects
--   15. student_enrollments
--   16. teacher_assignments
-- Academic Operations:
--   17. study_materials
--   18. notices
--   19. notice_reads
--   20. assignments
--   21. assignment_submissions
-- ============================================================================

-- ============================================================================
-- 12. CLASSES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.classes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) >= 1),
  name_bn TEXT,
  level TEXT NOT NULL DEFAULT 'Academic' CHECK (
    level IN ('Academic', 'SSC', 'HSC', 'Admission', 'Skill', 'Other')
  ),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (centre_id, name),
  UNIQUE (centre_id, id)
);

CREATE INDEX IF NOT EXISTS idx_classes_centre ON public.classes (centre_id, is_active);

-- ============================================================================
-- 13. BATCHES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.batches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  class_id UUID NOT NULL,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) >= 1),
  schedule_summary TEXT,
  room_or_link TEXT,
  monthly_fee_bdt NUMERIC(10, 2) CHECK (monthly_fee_bdt IS NULL OR monthly_fee_bdt >= 0),
  capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (centre_id, class_id, name),
  UNIQUE (centre_id, id),
  CONSTRAINT fk_batches_class_same_centre
    FOREIGN KEY (centre_id, class_id)
    REFERENCES public.classes(centre_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_batches_centre_class ON public.batches (centre_id, class_id, is_active);

-- ============================================================================
-- 14. SUBJECTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subjects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  class_id UUID,
  name_bn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  code TEXT,
  description TEXT,
  icon TEXT,
  color TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (centre_id, id),
  CONSTRAINT fk_subjects_class_same_centre
    FOREIGN KEY (centre_id, class_id)
    REFERENCES public.classes(centre_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_subjects_centre ON public.subjects (centre_id, is_active);

-- ============================================================================
-- 15. STUDENT ENROLLMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.student_enrollments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  student_membership_id UUID NOT NULL,
  class_id UUID NOT NULL,
  batch_id UUID,
  enrolled_at DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'dropped')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_enrollments_membership_same_centre
    FOREIGN KEY (centre_id, student_membership_id)
    REFERENCES public.centre_memberships(centre_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_class_same_centre
    FOREIGN KEY (centre_id, class_id)
    REFERENCES public.classes(centre_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_batch_same_centre
    FOREIGN KEY (centre_id, batch_id)
    REFERENCES public.batches(centre_id, id)
    ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_enrollments_unique_with_batch
  ON public.student_enrollments (student_membership_id, class_id, batch_id)
  WHERE batch_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_enrollments_unique_without_batch
  ON public.student_enrollments (student_membership_id, class_id)
  WHERE batch_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_enrollments_centre_class ON public.student_enrollments (centre_id, class_id, batch_id);

-- ============================================================================
-- 16. TEACHER ASSIGNMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.teacher_assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  teacher_membership_id UUID NOT NULL,
  class_id UUID NOT NULL,
  batch_id UUID,
  subject_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_teacher_assign_membership_same_centre
    FOREIGN KEY (centre_id, teacher_membership_id)
    REFERENCES public.centre_memberships(centre_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_teacher_assign_class_same_centre
    FOREIGN KEY (centre_id, class_id)
    REFERENCES public.classes(centre_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_teacher_assign_batch_same_centre
    FOREIGN KEY (centre_id, batch_id)
    REFERENCES public.batches(centre_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_teacher_assign_subject_same_centre
    FOREIGN KEY (centre_id, subject_id)
    REFERENCES public.subjects(centre_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_teacher_assignments_lookup
  ON public.teacher_assignments (centre_id, teacher_membership_id, class_id, batch_id)
  WHERE is_active = TRUE;

-- ============================================================================
-- 17. STUDY MATERIALS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.study_materials (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  subject_id UUID,
  class_id UUID,
  batch_id UUID,
  title TEXT NOT NULL,
  description TEXT,
  chapter TEXT,
  material_type TEXT NOT NULL DEFAULT 'other' CHECK (
    material_type IN (
      'class_notes', 'pdf_notes', 'lecture_slides',
      'question_paper', 'model_test', 'question_bank', 'other'
    )
  ),
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size BIGINT,
  upload_date DATE NOT NULL DEFAULT CURRENT_DATE,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_materials_subject_same_centre
    FOREIGN KEY (centre_id, subject_id)
    REFERENCES public.subjects(centre_id, id)
    ON DELETE SET NULL,
  CONSTRAINT fk_materials_class_same_centre
    FOREIGN KEY (centre_id, class_id)
    REFERENCES public.classes(centre_id, id)
    ON DELETE SET NULL,
  CONSTRAINT fk_materials_batch_same_centre
    FOREIGN KEY (centre_id, batch_id)
    REFERENCES public.batches(centre_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_study_materials_centre_scope
  ON public.study_materials (centre_id, class_id, subject_id, is_active);
CREATE INDEX IF NOT EXISTS idx_study_materials_uploader
  ON public.study_materials (centre_id, uploaded_by);

-- ============================================================================
-- 18. NOTICES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notices (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  target_role TEXT NOT NULL DEFAULT 'all' CHECK (target_role IN ('all', 'student', 'teacher')),
  class_id UUID,
  batch_id UUID,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general' CHECK (
    category IN ('general', 'examination', 'class_schedule', 'holiday', 'admission', 'results', 'important')
  ),
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  notice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  attachment_path TEXT,
  attachment_name TEXT,
  published_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (centre_id, id),
  CONSTRAINT fk_notices_class_same_centre
    FOREIGN KEY (centre_id, class_id)
    REFERENCES public.classes(centre_id, id)
    ON DELETE SET NULL,
  CONSTRAINT fk_notices_batch_same_centre
    FOREIGN KEY (centre_id, batch_id)
    REFERENCES public.batches(centre_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_notices_centre_published
  ON public.notices (centre_id, is_published, is_pinned, created_at DESC);

-- ============================================================================
-- 19. NOTICE READS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notice_reads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  notice_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (notice_id, user_id),
  CONSTRAINT fk_notice_reads_notice_same_centre
    FOREIGN KEY (centre_id, notice_id)
    REFERENCES public.notices(centre_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_notice_reads_user ON public.notice_reads (centre_id, user_id);

-- ============================================================================
-- 20. ASSIGNMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  subject_id UUID,
  class_id UUID,
  batch_id UUID,
  title TEXT NOT NULL,
  instructions TEXT,
  deadline TIMESTAMPTZ,
  max_marks NUMERIC(6, 2) NOT NULL DEFAULT 100 CHECK (max_marks > 0),
  file_path TEXT,
  file_name TEXT,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (centre_id, id),
  CONSTRAINT fk_assignments_subject_same_centre
    FOREIGN KEY (centre_id, subject_id)
    REFERENCES public.subjects(centre_id, id)
    ON DELETE SET NULL,
  CONSTRAINT fk_assignments_class_same_centre
    FOREIGN KEY (centre_id, class_id)
    REFERENCES public.classes(centre_id, id)
    ON DELETE SET NULL,
  CONSTRAINT fk_assignments_batch_same_centre
    FOREIGN KEY (centre_id, batch_id)
    REFERENCES public.batches(centre_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_assignments_centre_published
  ON public.assignments (centre_id, class_id, is_published);

-- ============================================================================
-- 21. ASSIGNMENT SUBMISSIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  assignment_id UUID NOT NULL,
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_membership_id UUID NOT NULL,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size BIGINT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_late BOOLEAN NOT NULL DEFAULT FALSE,
  is_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
  marks NUMERIC(6, 2) CHECK (marks IS NULL OR marks >= 0),
  max_marks NUMERIC(6, 2),
  feedback_released BOOLEAN NOT NULL DEFAULT TRUE,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  admin_remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (assignment_id, student_id),
  CONSTRAINT fk_submissions_assignment_same_centre
    FOREIGN KEY (centre_id, assignment_id)
    REFERENCES public.assignments(centre_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_submissions_membership_same_centre
    FOREIGN KEY (centre_id, student_membership_id)
    REFERENCES public.centre_memberships(centre_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_submissions_centre_student
  ON public.assignment_submissions (centre_id, student_id);
CREATE INDEX IF NOT EXISTS idx_submissions_centre_assignment
  ON public.assignment_submissions (centre_id, assignment_id);

-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 1 Migration 0002
-- Membership & Centre-Scoped Identity Tables
-- ============================================================================
-- Tables:
--   8.  centre_memberships
--   9.  centre_invitations
--   10. student_profiles (+ centre_student_counters)
--   11. teacher_profiles
-- ============================================================================

-- ============================================================================
-- 8. CENTRE MEMBERSHIPS (Per-Centre RBAC Pivot)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.centre_memberships (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('centre_admin', 'teacher', 'student')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (centre_id, user_id),
  UNIQUE (centre_id, id)
);

CREATE INDEX IF NOT EXISTS idx_centre_memberships_user ON public.centre_memberships (user_id, status);
CREATE INDEX IF NOT EXISTS idx_centre_memberships_centre_role ON public.centre_memberships (centre_id, role, status);

-- ============================================================================
-- 9. CENTRE INVITATIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.centre_invitations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('centre_admin', 'teacher', 'student')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  accepted_at TIMESTAMPTZ,
  accepted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  invited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_centre_invitations_centre ON public.centre_invitations (centre_id);
CREATE INDEX IF NOT EXISTS idx_centre_invitations_email ON public.centre_invitations (lower(email));

-- ============================================================================
-- 10. STUDENT PROFILES & PER-CENTRE STUDENT CODE SEQUENCE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.centre_student_counters (
  centre_id UUID PRIMARY KEY REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  last_seq BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.student_profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  membership_id UUID NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_code TEXT NOT NULL,
  guardian_name TEXT,
  guardian_phone TEXT,
  school_or_college TEXT,
  admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (centre_id, student_code),
  UNIQUE (centre_id, user_id),
  CONSTRAINT fk_student_profiles_membership_same_centre
    FOREIGN KEY (centre_id, membership_id)
    REFERENCES public.centre_memberships(centre_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_student_profiles_centre ON public.student_profiles (centre_id);
CREATE INDEX IF NOT EXISTS idx_student_profiles_user ON public.student_profiles (user_id);

-- ============================================================================
-- 11. TEACHER PROFILES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.teacher_profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  membership_id UUID UNIQUE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  display_name TEXT NOT NULL CHECK (char_length(btrim(display_name)) >= 1),
  display_name_bn TEXT,
  university TEXT,
  department TEXT,
  designation TEXT,
  qualification TEXT,
  experience TEXT,
  bio TEXT,
  photo_path TEXT,
  phone TEXT,
  email TEXT,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_teacher_profiles_membership_same_centre
    FOREIGN KEY (centre_id, membership_id)
    REFERENCES public.centre_memberships(centre_id, id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_teacher_profiles_centre ON public.teacher_profiles (centre_id, is_active);
CREATE INDEX IF NOT EXISTS idx_teacher_profiles_user ON public.teacher_profiles (user_id);

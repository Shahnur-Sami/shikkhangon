-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 1 Migration 0005
-- Comprehensive Row Level Security (RLS) Policies & Grants
-- ============================================================================

-- ============================================================================
-- 1. SCHEMA & LEAST-PRIVILEGE TABLE GRANTS
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Revoke all from anon on private tables, grant only safe public reads
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON public.subscription_plans TO anon;
GRANT SELECT ON public.platform_settings TO anon;

-- Authenticated role gets table privileges; row access strictly gated by RLS
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, UPDATE ON public.coaching_centres TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscription_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.centre_subscriptions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.subscription_payments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_settings TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.centre_memberships TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.centre_invitations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.classes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.batches TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subjects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_enrollments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_assignments TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_materials TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notices TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notice_reads TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.assignment_submissions TO authenticated;

-- Safe public microsite view (excludes private institutional fields)
CREATE OR REPLACE VIEW public.public_coaching_centres AS
SELECT
  id,
  name,
  name_bn,
  slug,
  tagline,
  logo_path,
  brand_color,
  phone_1,
  phone_2,
  address_bn,
  address_en,
  district,
  centre_type
FROM public.coaching_centres
WHERE status = 'active';

GRANT SELECT ON public.public_coaching_centres TO anon, authenticated;

-- ============================================================================
-- 2. ENABLE RLS ON ALL TABLES (NO FORCE on lookup tables to avoid recursion)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.coaching_centres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.centre_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.centre_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.centre_memberships NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public.centre_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_profiles ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_assignments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.study_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notice_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.centre_student_counters ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 3. GLOBAL TABLES POLICIES
-- ============================================================================

-- PROFILES
CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_super_admin());

CREATE POLICY "Centre admins can view member profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.centre_memberships target_cm
      WHERE target_cm.user_id = profiles.id
        AND public.has_centre_role(target_cm.centre_id, ARRAY['centre_admin'])
    )
  );

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_super_admin())
  WITH CHECK (auth.uid() = id OR public.is_super_admin());

-- COACHING CENTRES (Private institutional record; public reads go through public_coaching_centres view)
CREATE POLICY "Super admins and centre members can view centres" ON public.coaching_centres
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.centre_id = coaching_centres.id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
    )
  );

CREATE POLICY "Centre admins can update own centre details" ON public.coaching_centres
  FOR UPDATE TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.centre_id = coaching_centres.id
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  )
  WITH CHECK (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.centre_id = coaching_centres.id
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  );

-- SUBSCRIPTION PLANS
CREATE POLICY "Anyone can view active plans" ON public.subscription_plans
  FOR SELECT
  USING (is_active = TRUE OR public.is_super_admin());

CREATE POLICY "Super admins manage plans" ON public.subscription_plans
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- CENTRE SUBSCRIPTIONS
CREATE POLICY "Super admins and centre admins view subscriptions" ON public.centre_subscriptions
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.centre_id = centre_subscriptions.centre_id
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  );

CREATE POLICY "Super admins manage subscriptions" ON public.centre_subscriptions
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- SUBSCRIPTION PAYMENTS
CREATE POLICY "Super admins and centre admins view payments" ON public.subscription_payments
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.centre_id = subscription_payments.centre_id
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  );

CREATE POLICY "Centre admins can submit payment proofs" ON public.subscription_payments
  FOR INSERT TO authenticated
  WITH CHECK (
    submitted_by = auth.uid()
    AND status = 'pending_verification'
    AND EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.centre_id = subscription_payments.centre_id
        AND cm.user_id = auth.uid()
        AND cm.role = 'centre_admin'
        AND cm.status = 'active'
    )
  );

CREATE POLICY "Super admins manage subscription payments" ON public.subscription_payments
  FOR UPDATE TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- PLATFORM SETTINGS
CREATE POLICY "Anyone can read public platform settings" ON public.platform_settings
  FOR SELECT
  USING (is_public = TRUE OR public.is_super_admin());

CREATE POLICY "Super admins manage platform settings" ON public.platform_settings
  FOR ALL TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- AUDIT LOGS
CREATE POLICY "Super admins and centre admins view audit logs" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (centre_id IS NOT NULL AND public.has_centre_role(centre_id, ARRAY['centre_admin']))
  );

-- ============================================================================
-- 4. MEMBERSHIP & IDENTITY POLICIES
-- ============================================================================

-- CENTRE MEMBERSHIPS
CREATE POLICY "Users view own memberships" ON public.centre_memberships
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  );

CREATE POLICY "Centre admins manage memberships in own centre" ON public.centre_memberships
  FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  );

-- CENTRE INVITATIONS
CREATE POLICY "Centre admins manage invitations" ON public.centre_invitations
  FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  );

-- STUDENT PROFILES
CREATE POLICY "Student profiles strict visibility" ON public.student_profiles
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (user_id = auth.uid() AND public.is_centre_active(centre_id))
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR public.is_teacher_student_visible(centre_id, membership_id)
  );

CREATE POLICY "Centre admins manage student profiles" ON public.student_profiles
  FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  );

CREATE POLICY "Students update own limited student profile" ON public.student_profiles
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND public.is_centre_member(centre_id))
  WITH CHECK (user_id = auth.uid() AND public.is_centre_member(centre_id));

-- TEACHER PROFILES
CREATE POLICY "Centre members view active teacher profiles" ON public.teacher_profiles
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR (is_active = TRUE AND public.is_centre_member(centre_id))
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  );

CREATE POLICY "Centre admins manage teacher profiles" ON public.teacher_profiles
  FOR ALL TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
  );

-- ============================================================================
-- 5. ACADEMIC STRUCTURE POLICIES
-- ============================================================================

-- CLASSES (Teachers only see assigned classes)
CREATE POLICY "Classes visibility" ON public.classes
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR public.is_teacher_assigned(centre_id, id, NULL)
    OR public.is_student_enrolled(centre_id, id, NULL)
  );

CREATE POLICY "Centre admins manage classes" ON public.classes
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']))
  WITH CHECK (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']));

-- BATCHES (Teachers only see assigned batches)
CREATE POLICY "Batches visibility" ON public.batches
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR public.is_teacher_assigned(centre_id, class_id, id)
    OR public.is_student_enrolled(centre_id, class_id, id)
  );

CREATE POLICY "Centre admins manage batches" ON public.batches
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']))
  WITH CHECK (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']));

-- SUBJECTS
CREATE POLICY "Centre members view subjects" ON public.subjects
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_centre_member(centre_id)
  );

CREATE POLICY "Centre admins manage subjects" ON public.subjects
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']))
  WITH CHECK (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']));

-- STUDENT ENROLLMENTS
CREATE POLICY "Enrollments strict visibility" ON public.student_enrollments
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR public.is_teacher_assigned(centre_id, class_id, batch_id)
    OR EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.id = student_enrollments.student_membership_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
        AND public.is_centre_active(student_enrollments.centre_id)
    )
  );

CREATE POLICY "Centre admins manage enrollments" ON public.student_enrollments
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']))
  WITH CHECK (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']));

-- TEACHER ASSIGNMENTS
CREATE POLICY "Teacher assignments visibility" ON public.teacher_assignments
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.id = teacher_assignments.teacher_membership_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'active'
        AND public.is_centre_active(teacher_assignments.centre_id)
    )
  );

CREATE POLICY "Centre admins manage teacher assignments" ON public.teacher_assignments
  FOR ALL TO authenticated
  USING (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']))
  WITH CHECK (public.is_super_admin() OR public.has_centre_role(centre_id, ARRAY['centre_admin']));

-- ============================================================================
-- 6. ACADEMIC OPERATIONS POLICIES
-- ============================================================================

-- STUDY MATERIALS
-- Teachers: view all materials in their centre, upload to assigned classes,
-- edit/delete ONLY their own uploads. Centre Admins: manage all in centre.
CREATE POLICY "Study materials visibility" ON public.study_materials
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin', 'teacher'])
    OR (
      is_active = TRUE
      AND public.is_student_enrolled(centre_id, class_id, batch_id)
    )
  );

CREATE POLICY "Centre admins and teachers insert materials" ON public.study_materials
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      uploaded_by = auth.uid()
      AND public.has_centre_role(centre_id, ARRAY['teacher'])
      AND (class_id IS NULL OR public.is_teacher_assigned(centre_id, class_id, batch_id))
    )
  );

CREATE POLICY "Centre admins or material owner teacher update materials" ON public.study_materials
  FOR UPDATE TO authenticated
  USING (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      uploaded_by = auth.uid()
      AND public.has_centre_role(centre_id, ARRAY['teacher'])
      AND (class_id IS NULL OR public.is_teacher_assigned(centre_id, class_id, batch_id))
    )
  )
  WITH CHECK (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      uploaded_by = auth.uid()
      AND public.has_centre_role(centre_id, ARRAY['teacher'])
      AND (class_id IS NULL OR public.is_teacher_assigned(centre_id, class_id, batch_id))
    )
  );

CREATE POLICY "Centre admins or material owner teacher delete materials" ON public.study_materials
  FOR DELETE TO authenticated
  USING (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      uploaded_by = auth.uid()
      AND public.has_centre_role(centre_id, ARRAY['teacher'])
    )
  );

-- NOTICES
CREATE POLICY "Notices visibility" ON public.notices
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      is_published = TRUE
      AND public.is_centre_member(centre_id)
      AND (
        target_role = 'all'
        OR public.has_centre_role(centre_id, ARRAY[target_role])
      )
    )
  );

CREATE POLICY "Centre admins manage notices" ON public.notices
  FOR ALL TO authenticated
  USING (public.has_centre_role(centre_id, ARRAY['centre_admin']))
  WITH CHECK (public.has_centre_role(centre_id, ARRAY['centre_admin']));

-- NOTICE READS
CREATE POLICY "Users manage own notice reads in active centre" ON public.notice_reads
  FOR ALL TO authenticated
  USING (user_id = auth.uid() AND public.is_centre_member(centre_id))
  WITH CHECK (user_id = auth.uid() AND public.is_centre_member(centre_id));

CREATE POLICY "Centre admins view notice reads" ON public.notice_reads
  FOR SELECT TO authenticated
  USING (public.has_centre_role(centre_id, ARRAY['centre_admin']));

-- ASSIGNMENTS
CREATE POLICY "Assignments visibility" ON public.assignments
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (class_id IS NOT NULL AND public.is_teacher_assigned(centre_id, class_id, batch_id))
    OR (is_published = TRUE AND public.is_student_enrolled(centre_id, class_id, batch_id))
  );

CREATE POLICY "Centre admins and assigned teachers manage assignments" ON public.assignments
  FOR ALL TO authenticated
  USING (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      class_id IS NOT NULL
      AND public.is_teacher_assigned(centre_id, class_id, batch_id)
    )
  )
  WITH CHECK (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR (
      created_by = auth.uid()
      AND class_id IS NOT NULL
      AND public.is_teacher_assigned(centre_id, class_id, batch_id)
    )
  );

-- ASSIGNMENT SUBMISSIONS (Strict student privacy + assigned teacher/admin grading)
CREATE POLICY "Students view own submissions" ON public.assignment_submissions
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    AND public.has_centre_role(centre_id, ARRAY['student'])
  );

CREATE POLICY "Students insert own submissions" ON public.assignment_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND public.has_centre_role(centre_id, ARRAY['student'])
    AND EXISTS (
      SELECT 1 FROM public.centre_memberships cm
      WHERE cm.id = assignment_submissions.student_membership_id
        AND cm.centre_id = assignment_submissions.centre_id
        AND cm.user_id = auth.uid()
        AND cm.role = 'student'
        AND cm.status = 'active'
    )
  );

CREATE POLICY "Students update own unreviewed submissions" ON public.assignment_submissions
  FOR UPDATE TO authenticated
  USING (
    student_id = auth.uid()
    AND is_reviewed = FALSE
    AND public.has_centre_role(centre_id, ARRAY['student'])
  )
  WITH CHECK (
    student_id = auth.uid()
    AND is_reviewed = FALSE
    AND public.has_centre_role(centre_id, ARRAY['student'])
  );

CREATE POLICY "Centre admins and assigned teachers view submissions" ON public.assignment_submissions
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR EXISTS (
      SELECT 1
      FROM public.assignments a
      WHERE a.id = assignment_submissions.assignment_id
        AND a.centre_id = assignment_submissions.centre_id
        AND a.class_id IS NOT NULL
        AND public.is_teacher_assigned(a.centre_id, a.class_id, a.batch_id)
    )
  );

CREATE POLICY "Centre admins and assigned teachers grade submissions" ON public.assignment_submissions
  FOR UPDATE TO authenticated
  USING (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR EXISTS (
      SELECT 1
      FROM public.assignments a
      WHERE a.id = assignment_submissions.assignment_id
        AND a.centre_id = assignment_submissions.centre_id
        AND a.class_id IS NOT NULL
        AND public.is_teacher_assigned(a.centre_id, a.class_id, a.batch_id)
    )
  )
  WITH CHECK (
    public.has_centre_role(centre_id, ARRAY['centre_admin'])
    OR EXISTS (
      SELECT 1
      FROM public.assignments a
      WHERE a.id = assignment_submissions.assignment_id
        AND a.centre_id = assignment_submissions.centre_id
        AND a.class_id IS NOT NULL
        AND public.is_teacher_assigned(a.centre_id, a.class_id, a.batch_id)
    )
  );

CREATE POLICY "Centre admins delete submissions" ON public.assignment_submissions
  FOR DELETE TO authenticated
  USING (public.has_centre_role(centre_id, ARRAY['centre_admin']));

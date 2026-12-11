-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 1 Migration 0006
-- Multi-Tenant Storage Buckets & Path-Isolated RLS Policies
-- ============================================================================
-- Required path conventions:
--   study-materials:         {centre_id}/materials/{uploader_id}/{timestamp}-{file}
--   assignments:             {centre_id}/assignments/{timestamp}-{file}
--   assignment-submissions:  {centre_id}/submissions/{student_user_id}/{assignment_id}/{timestamp}-{file}
--   payment-proofs:          {centre_id}/payment-proofs/{timestamp}-{file}
--   centre-assets:           {centre_id}/assets/{timestamp}-{file}
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'study-materials',
    'study-materials',
    false,
    52428800,
    ARRAY[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'image/jpeg',
      'image/png',
      'image/webp'
    ]
  ),
  ('assignments', 'assignments', false, 52428800, NULL),
  ('assignment-submissions', 'assignment-submissions', false, 52428800, NULL),
  (
    'payment-proofs',
    'payment-proofs',
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  ),
  (
    'centre-assets',
    'centre-assets',
    true,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']
  )
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit;

-- ============================================================================
-- STUDY MATERIALS STORAGE POLICIES
-- ============================================================================
CREATE POLICY "Tenant members read study materials" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[2] = 'materials'
    AND (
      public.is_super_admin()
      OR public.is_centre_member(public.try_parse_uuid((storage.foldername(name))[1]))
    )
  );

CREATE POLICY "Centre admins and teachers upload study materials" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[2] = 'materials'
    AND (
      public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin'])
      OR (
        public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['teacher'])
        AND (storage.foldername(name))[3] = auth.uid()::TEXT
      )
    )
  );

CREATE POLICY "Centre admins or uploader teacher delete study materials" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'study-materials'
    AND (storage.foldername(name))[2] = 'materials'
    AND (
      public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin'])
      OR (
        public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['teacher'])
        AND (storage.foldername(name))[3] = auth.uid()::TEXT
      )
    )
  );

-- ============================================================================
-- ASSIGNMENTS STORAGE POLICIES
-- ============================================================================
CREATE POLICY "Tenant members read assignment files" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'assignments'
    AND (storage.foldername(name))[2] = 'assignments'
    AND (
      public.is_super_admin()
      OR public.is_centre_member(public.try_parse_uuid((storage.foldername(name))[1]))
    )
  );

CREATE POLICY "Centre admins and teachers manage assignment files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'assignments'
    AND (storage.foldername(name))[2] = 'assignments'
    AND public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin', 'teacher'])
  );

CREATE POLICY "Centre admins and teachers delete assignment files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'assignments'
    AND (storage.foldername(name))[2] = 'assignments'
    AND public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin', 'teacher'])
  );

-- ============================================================================
-- ASSIGNMENT SUBMISSIONS STORAGE POLICIES (STRICT STUDENT PRIVACY)
-- ============================================================================
CREATE POLICY "Students upload own submission files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'assignment-submissions'
    AND (storage.foldername(name))[2] = 'submissions'
    AND (storage.foldername(name))[3] = auth.uid()::TEXT
    AND public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['student'])
  );

CREATE POLICY "Students and centre staff read authorized submissions" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'assignment-submissions'
    AND (storage.foldername(name))[2] = 'submissions'
    AND (
      public.is_super_admin()
      OR (
        (storage.foldername(name))[3] = auth.uid()::TEXT
        AND public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['student'])
      )
      OR public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin'])
      OR (
        public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['teacher'])
        AND EXISTS (
          SELECT 1
          FROM public.assignments a
          WHERE a.id = public.try_parse_uuid((storage.foldername(name))[4])
            AND a.centre_id = public.try_parse_uuid((storage.foldername(name))[1])
            AND a.class_id IS NOT NULL
            AND public.is_teacher_assigned(a.centre_id, a.class_id, a.batch_id)
        )
      )
    )
  );

CREATE POLICY "Students delete own submission files or centre admins delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'assignment-submissions'
    AND (storage.foldername(name))[2] = 'submissions'
    AND (
      (
        (storage.foldername(name))[3] = auth.uid()::TEXT
        AND public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['student'])
      )
      OR public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin'])
    )
  );

-- ============================================================================
-- PAYMENT PROOFS STORAGE POLICIES (FUTURE BILLING & SUBSCRIPTION RECEIPTS)
-- ============================================================================
CREATE POLICY "Centre admins and super admins read payment proofs" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND (storage.foldername(name))[2] = 'payment-proofs'
    AND (
      public.is_super_admin()
      OR public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin'])
    )
  );

CREATE POLICY "Centre admins upload payment proofs" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'payment-proofs'
    AND (storage.foldername(name))[2] = 'payment-proofs'
    AND public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin'])
  );

-- ============================================================================
-- CENTRE PUBLIC ASSETS (Logos & Teacher Photos)
-- ============================================================================
CREATE POLICY "Public can read centre assets" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'centre-assets');

CREATE POLICY "Centre admins upload own centre assets" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'centre-assets'
    AND (storage.foldername(name))[2] = 'assets'
    AND public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin'])
  );

CREATE POLICY "Centre admins delete own centre assets" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'centre-assets'
    AND (storage.foldername(name))[2] = 'assets'
    AND public.has_centre_role(public.try_parse_uuid((storage.foldername(name))[1]), ARRAY['centre_admin'])
  );

-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) - Multi-Tenant Coaching Centre SaaS Platform
-- Migration 0011: Fix Public Admission Inquiry RLS Policy
-- Description: Replaces the admission_inquiries INSERT policy so it checks
--   active centre membership via public.public_coaching_centres (which exposes
--   only active centres' public columns and grants SELECT to anon/authenticated)
--   instead of querying public.coaching_centres directly (to which anon has no
--   privileges). Also prevents callers from forging admin review fields on INSERT.
-- Dependencies: Requires Migrations 0001-0010.
-- ============================================================================

DROP POLICY IF EXISTS "Public can submit admission inquiry to active centre"
  ON public.admission_inquiries;

CREATE POLICY "Public can submit admission inquiry to active centre"
  ON public.admission_inquiries
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status = 'new'
    AND admin_notes IS NULL
    AND reviewed_by IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.public_coaching_centres pcc
      WHERE pcc.id = admission_inquiries.centre_id
    )
  );

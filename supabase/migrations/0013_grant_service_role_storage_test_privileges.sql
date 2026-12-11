-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) - Multi-Tenant Coaching Centre SaaS Platform
-- Migration 0013: Least-Privilege service_role Grants for Storage Integration Tests
-- Description: Grants the exact minimum public-schema table privileges needed
--   by tests/integration/storageHarness.ts to provision and tear down isolated
--   Storage integration test fixtures via the service_role setup client.
--   - Does NOT modify anon or authenticated privileges.
--   - Does NOT alter RLS policies, table ownership, functions, or sequences.
-- Dependencies: Requires Migrations 0001-0012.
-- ============================================================================

-- 1. Plan metadata lookup (reads starter plan ID before creating test centres)
GRANT SELECT ON public.subscription_plans TO service_role;

-- 2. Isolated test centre & subscription lifecycle (fixture setup + exact ID teardown)
GRANT SELECT, INSERT, DELETE ON public.coaching_centres TO service_role;
GRANT SELECT, INSERT, DELETE ON public.centre_subscriptions TO service_role;

-- 3. Test membership & academic structure setup/teardown (active/pending/suspended fixtures)
GRANT SELECT, INSERT, DELETE ON public.centre_memberships TO service_role;
GRANT SELECT, INSERT, DELETE ON public.classes TO service_role;
GRANT SELECT, INSERT, DELETE ON public.teacher_assignments TO service_role;
GRANT SELECT, INSERT, DELETE ON public.student_enrollments TO service_role;

-- 4. Exact-ID teardown of assignment and submission records created by authenticated test users
GRANT SELECT, DELETE ON public.assignments TO service_role;
GRANT SELECT, DELETE ON public.assignment_submissions TO service_role;

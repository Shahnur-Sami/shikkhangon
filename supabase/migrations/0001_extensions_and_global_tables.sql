-- ============================================================================
-- Shikkhangon (শিক্ষাঙ্গন) — Phase 1 Migration 0001
-- Extensions & Global Platform Tables
-- ============================================================================
-- Tables:
--   1. profiles
--   2. coaching_centres
--   3. subscription_plans
--   4. centre_subscriptions
--   5. subscription_payments
--   6. platform_settings
--   7. audit_logs
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. PROFILES (Global User Identity — no centre-specific role stored here)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  phone TEXT,
  platform_role TEXT NOT NULL DEFAULT 'user' CHECK (platform_role IN ('user', 'super_admin')),
  preferred_lang TEXT NOT NULL DEFAULT 'bn' CHECK (preferred_lang IN ('bn', 'en')),
  last_centre_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles (lower(email));
CREATE INDEX IF NOT EXISTS idx_profiles_platform_role ON public.profiles (platform_role);

-- ============================================================================
-- 2. COACHING CENTRES (Tenants)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.coaching_centres (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) >= 2),
  name_bn TEXT,
  slug TEXT NOT NULL UNIQUE CHECK (
    slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
    AND char_length(slug) BETWEEN 3 AND 64
  ),
  tagline TEXT,
  logo_path TEXT,
  brand_color TEXT NOT NULL DEFAULT '#C83B22',
  email TEXT,
  phone_1 TEXT,
  phone_2 TEXT,
  address_bn TEXT,
  address_en TEXT,
  district TEXT,
  centre_type TEXT NOT NULL DEFAULT 'academic' CHECK (
    centre_type IN ('academic', 'admission', 'online', 'general')
  ),
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (
    status IN ('pending_approval', 'active', 'suspended', 'deactivated')
  ),
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  student_id_prefix TEXT NOT NULL DEFAULT 'STU' CHECK (
    student_id_prefix ~ '^[A-Z0-9]{2,8}$'
  ),
  suspended_reason TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coaching_centres_status ON public.coaching_centres (status);
CREATE INDEX IF NOT EXISTS idx_coaching_centres_created_by ON public.coaching_centres (created_by);

-- Add deferred FK from profiles.last_centre_id -> coaching_centres(id)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_profiles_last_centre'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT fk_profiles_last_centre
      FOREIGN KEY (last_centre_id)
      REFERENCES public.coaching_centres(id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- ============================================================================
-- 3. SUBSCRIPTION PLANS (SaaS Pricing & Feature Limits)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT NOT NULL UNIQUE CHECK (code IN ('starter', 'professional', 'business')),
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  description_en TEXT,
  description_bn TEXT,
  monthly_price_bdt NUMERIC(10, 2) NOT NULL CHECK (monthly_price_bdt >= 0),
  yearly_price_bdt NUMERIC(10, 2) NOT NULL CHECK (yearly_price_bdt >= 0),
  trial_days INTEGER NOT NULL DEFAULT 14 CHECK (trial_days >= 0),
  max_students INTEGER NOT NULL CHECK (max_students > 0),
  max_teachers INTEGER NOT NULL CHECK (max_teachers > 0),
  max_storage_mb INTEGER NOT NULL CHECK (max_storage_mb > 0),
  features_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.subscription_plans (
  code, name_en, name_bn, description_en, description_bn,
  monthly_price_bdt, yearly_price_bdt, trial_days,
  max_students, max_teachers, max_storage_mb, features_json, display_order
)
VALUES
  (
    'starter',
    'Starter',
    'স্টার্টার',
    'Ideal for small & growing coaching centres.',
    'ছোট ও নতুন কোচিং সেন্টারের জন্য উপযুক্ত।',
    399.00, 3990.00, 14,
    100, 10, 1024,
    '{"attendance": true, "materials": true, "assignments": true, "notices": true, "custom_branding": false}'::jsonb,
    1
  ),
  (
    'professional',
    'Professional',
    'প্রফেশনাল',
    'Built for medium coaching centres with multiple batches.',
    'একাধিক ব্যাচসহ মাঝারি কোচিং সেন্টারের জন্য।',
    799.00, 7990.00, 14,
    500, 30, 5120,
    '{"attendance": true, "materials": true, "assignments": true, "notices": true, "fees": true, "exams": true, "custom_branding": true}'::jsonb,
    2
  ),
  (
    'business',
    'Business',
    'বিজনেস',
    'Full scale operations for large institutes & admission centres.',
    'বড় কোচিং ও ভর্তি কোচিং প্রতিষ্ঠানের জন্য পূর্ণাঙ্গ সমাধান।',
    1499.00, 14990.00, 14,
    2000, 100, 20480,
    '{"attendance": true, "materials": true, "assignments": true, "notices": true, "fees": true, "exams": true, "custom_branding": true, "priority_support": true}'::jsonb,
    3
  )
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- 4. CENTRE SUBSCRIPTIONS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.centre_subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  status TEXT NOT NULL DEFAULT 'trial' CHECK (
    status IN ('trial', 'active', 'past_due', 'expired', 'cancelled', 'grace_period')
  ),
  trial_ends_at TIMESTAMPTZ,
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL,
  grace_period_ends_at TIMESTAMPTZ,
  auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_centre_subscriptions_centre ON public.centre_subscriptions (centre_id);
CREATE INDEX IF NOT EXISTS idx_centre_subscriptions_status ON public.centre_subscriptions (status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_current_subscription_per_centre
  ON public.centre_subscriptions (centre_id)
  WHERE status IN ('trial', 'active', 'past_due', 'grace_period');

-- ============================================================================
-- 5. SUBSCRIPTION PAYMENTS (Prepared for bKash / Nagad / Manual Verification)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID NOT NULL REFERENCES public.coaching_centres(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES public.centre_subscriptions(id) ON DELETE SET NULL,
  plan_id UUID NOT NULL REFERENCES public.subscription_plans(id) ON DELETE RESTRICT,
  billing_cycle TEXT NOT NULL DEFAULT 'monthly' CHECK (billing_cycle IN ('monthly', 'yearly')),
  amount_bdt NUMERIC(10, 2) NOT NULL CHECK (amount_bdt >= 0),
  payment_method TEXT NOT NULL CHECK (
    payment_method IN ('bkash', 'nagad', 'bank_transfer', 'manual', 'gateway')
  ),
  transaction_id TEXT,
  sender_number TEXT,
  receipt_path TEXT,
  status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (
    status IN ('pending_verification', 'verified', 'rejected', 'refunded')
  ),
  paid_at TIMESTAMPTZ,
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_centre ON public.subscription_payments (centre_id);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_status ON public.subscription_payments (status);

-- ============================================================================
-- 6. PLATFORM SETTINGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.platform_settings (key, value_json, description, is_public)
VALUES
  ('default_trial_days', '14'::jsonb, 'Default free trial duration in days for new centres', true),
  ('grace_period_days', '7'::jsonb, 'Default grace period in days after subscription expiry', false),
  ('auto_approve_centres', 'false'::jsonb, 'Whether newly registered centres become active automatically', false),
  ('platform_brand', '{"name_en": "Shikkhangon", "name_bn": "শিক্ষাঙ্গন"}'::jsonb, 'Official platform branding metadata', true)
ON CONFLICT (key) DO NOTHING;

-- ============================================================================
-- 7. AUDIT LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  centre_id UUID REFERENCES public.coaching_centres(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_table TEXT,
  target_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_centre ON public.audit_logs (centre_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON public.audit_logs (actor_id, created_at DESC);

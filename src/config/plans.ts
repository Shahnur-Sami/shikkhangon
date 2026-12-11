import type { PlanCode, SubscriptionPlan } from '../types/database'
import { supabase } from '../lib/supabase'

export interface PlanDisplaySpec {
  code: PlanCode
  nameEn: string
  nameBn: string
  taglineEn: string
  taglineBn: string
  monthlyPriceBdt: number
  yearlyPriceBdt: number
  trialDays: number
  maxStudents: number
  maxTeachers: number
  maxStorageMb: number
  highlighted?: boolean
  featuresEn: string[]
  featuresBn: string[]
}

/**
 * Configurable baseline subscription plans matching Phase 1 subscription_plans seed.
 * Live values from Supabase `subscription_plans` override these defaults when connected.
 */
export const DEFAULT_SUBSCRIPTION_PLANS: PlanDisplaySpec[] = [
  {
    code: 'starter',
    nameEn: 'Starter',
    nameBn: 'স্টার্টার',
    taglineEn: 'For small & growing coaching centres',
    taglineBn: 'ছোট ও নতুন কোচিং সেন্টারের জন্য',
    monthlyPriceBdt: 399,
    yearlyPriceBdt: 3990,
    trialDays: 14,
    maxStudents: 100,
    maxTeachers: 10,
    maxStorageMb: 1024,
    featuresEn: [
      'Up to 100 active students',
      'Up to 10 teachers',
      '1 GB private document storage',
      'Classes, batches & notices',
      'Study materials & assignments',
      '14-day free trial',
    ],
    featuresBn: [
      'সর্বোচ্চ ১০০ জন সক্রিয় শিক্ষার্থী',
      'সর্বোচ্চ ১০ জন শিক্ষক',
      '১ জিবি সুরক্ষিত ফাইল স্টোরেজ',
      'শ্রেণী, ব্যাচ ও নোটিশ বোর্ড',
      'স্টাডি ম্যাটেরিয়াল ও অ্যাসাইনমেন্ট',
      '১৪ দিনের ফ্রি ট্রায়াল',
    ],
  },
  {
    code: 'professional',
    nameEn: 'Professional',
    nameBn: 'প্রফেশনাল',
    taglineEn: 'Built for multi-batch academic centres',
    taglineBn: 'একাধিক ব্যাচসহ মাঝারি সেন্টারের জন্য',
    monthlyPriceBdt: 799,
    yearlyPriceBdt: 7990,
    trialDays: 14,
    maxStudents: 500,
    maxTeachers: 30,
    maxStorageMb: 5120,
    highlighted: true,
    featuresEn: [
      'Up to 500 active students',
      'Up to 30 teachers',
      '5 GB private document storage',
      'Custom centre branding & microsite',
      'Attendance, fees & exams ready',
      '14-day free trial',
    ],
    featuresBn: [
      'সর্বোচ্চ ৫০০ জন সক্রিয় শিক্ষার্থী',
      'সর্বোচ্চ ৩০ জন শিক্ষক',
      '৫ জিবি সুরক্ষিত ফাইল স্টোরেজ',
      'নিজস্ব ব্র্যান্ডিং ও সেন্টার পেজ',
      'উপস্থিতি, বেতন ও পরীক্ষা ব্যবস্থাপনা',
      '১৪ দিনের ফ্রি ট্রায়াল',
    ],
  },
  {
    code: 'business',
    nameEn: 'Business',
    nameBn: 'বিজনেস',
    taglineEn: 'For large institutes & admission centres',
    taglineBn: 'বড় কোচিং ও ভর্তি কোচিং প্রতিষ্ঠানের জন্য',
    monthlyPriceBdt: 1499,
    yearlyPriceBdt: 14990,
    trialDays: 14,
    maxStudents: 2000,
    maxTeachers: 100,
    maxStorageMb: 20480,
    featuresEn: [
      'Up to 2,000 active students',
      'Up to 100 teachers',
      '20 GB private document storage',
      'Full custom branding & analytics',
      'Priority platform support',
      '14-day free trial',
    ],
    featuresBn: [
      'সর্বোচ্চ ২,০০০ জন সক্রিয় শিক্ষার্থী',
      'সর্বোচ্চ ১০০ জন শিক্ষক',
      '২০ জিবি সুরক্ষিত ফাইল স্টোরেজ',
      'পূর্ণাঙ্গ ব্র্যান্ডিং ও অ্যানালিটিক্স',
      'অগ্রাধিকারভিত্তিক প্ল্যাটফর্ম সাপোর্ট',
      '১৪ দিনের ফ্রি ট্রায়াল',
    ],
  },
]

export function mapDbPlanToDisplay(plan: SubscriptionPlan): PlanDisplaySpec {
  const fallback = DEFAULT_SUBSCRIPTION_PLANS.find((p) => p.code === plan.code)
  return {
    code: plan.code,
    nameEn: plan.name_en,
    nameBn: plan.name_bn,
    taglineEn: plan.description_en || fallback?.taglineEn || '',
    taglineBn: plan.description_bn || fallback?.taglineBn || '',
    monthlyPriceBdt: Number(plan.monthly_price_bdt),
    yearlyPriceBdt: Number(plan.yearly_price_bdt),
    trialDays: plan.trial_days,
    maxStudents: plan.max_students,
    maxTeachers: plan.max_teachers,
    maxStorageMb: plan.max_storage_mb,
    highlighted: plan.code === 'professional',
    featuresEn: fallback?.featuresEn || [],
    featuresBn: fallback?.featuresBn || [],
  }
}

export interface PlanLoadResult {
  plans: PlanDisplaySpec[]
  source: 'database' | 'fallback_config'
}

export async function loadConfigurablePlans(): Promise<PlanLoadResult> {
  try {
    const { data, error } = await supabase
      .from('subscription_plans')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true })

    if (error || !data || data.length === 0) {
      return { plans: DEFAULT_SUBSCRIPTION_PLANS, source: 'fallback_config' }
    }

    return {
      plans: (data as SubscriptionPlan[]).map(mapDbPlanToDisplay),
      source: 'database',
    }
  } catch {
    return { plans: DEFAULT_SUBSCRIPTION_PLANS, source: 'fallback_config' }
  }
}

export function formatBdt(amount: number): string {
  return `৳${amount.toLocaleString('en-US')}`
}

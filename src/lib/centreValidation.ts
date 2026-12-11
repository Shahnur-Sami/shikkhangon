import type { CentreStatus, CentreType, CoachingCentre, PlanCode } from '../types/database'

export const RESERVED_CENTRE_SLUGS = new Set([
  'admin',
  'super-admin',
  'login',
  'register',
  'register-centre',
  'onboarding',
  'select-centre',
  'pricing',
  'support',
  'api',
  'auth',
  'c',
  'shikkhangon',
])

export const BANGLADESH_DISTRICTS = [
  'Dhaka',
  'Chattogram',
  'Rajshahi',
  'Sylhet',
  'Khulna',
  'Barishal',
  'Rangpur',
  'Mymensingh',
  'Cumilla',
  'Gazipur',
  'Narayanganj',
  'Bogura',
  'Jashore',
  'Coxs Bazar',
  'Dinajpur',
  'Tangail',
  'Noakhali',
  'Feni',
  'Other',
] as const

export interface CentreRegistrationFormData {
  // Step 1: Institution Identity
  name: string
  name_bn: string
  slug: string
  centre_type: CentreType
  expected_student_count: string

  // Step 2: Owner & Contact
  owner_name: string
  email: string
  phone: string
  address: string
  district: string
  website: string

  // Step 3: Plan
  plan_code: PlanCode
  accepted_terms: boolean
}

export interface ValidationErrors {
  [field: string]: string
}

export function generateSlugFromName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}

export function validateSlug(slug: string): string | null {
  const clean = slug.trim().toLowerCase()
  if (clean.length < 3 || clean.length > 64) {
    return 'Slug must be between 3 and 64 characters.'
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clean)) {
    return 'Slug may only contain lowercase letters, numbers, and single hyphens.'
  }
  if (RESERVED_CENTRE_SLUGS.has(clean)) {
    return 'This slug is reserved by Shikkhangon. Please choose another.'
  }
  return null
}

export function validateBangladeshPhone(phone: string): string | null {
  const normalized = phone.replace(/[\s-]/g, '')
  if (!normalized) return 'Phone number is required.'
  if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(normalized)) {
    return 'Enter a valid Bangladesh mobile number (e.g. 017XXXXXXXX).'
  }
  return null
}

export function validateEmail(email: string): string | null {
  const trimmed = email.trim()
  if (!trimmed) return 'Email address is required.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return 'Enter a valid email address.'
  }
  return null
}

export function validateOptionalUrl(url: string): string | null {
  const trimmed = url.trim()
  if (!trimmed) return null
  try {
    const candidate = trimmed.includes('://') ? trimmed : `https://${trimmed}`
    const parsed = new URL(candidate)
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return 'Website must start with http:// or https://'
    }
    return null
  } catch {
    return 'Enter a valid website URL (e.g. https://example.com).'
  }
}

export function validateRegistrationStep1(data: CentreRegistrationFormData): ValidationErrors {
  const errors: ValidationErrors = {}
  if (data.name.trim().length < 2) {
    errors.name = 'Coaching centre name must be at least 2 characters.'
  }
  const slugErr = validateSlug(data.slug)
  if (slugErr) errors.slug = slugErr

  if (data.expected_student_count.trim()) {
    const count = Number(data.expected_student_count)
    if (!Number.isInteger(count) || count < 1 || count > 100000) {
      errors.expected_student_count = 'Expected student count must be a positive whole number.'
    }
  }
  return errors
}

export function validateRegistrationStep2(data: CentreRegistrationFormData): ValidationErrors {
  const errors: ValidationErrors = {}
  if (data.owner_name.trim().length < 2) {
    errors.owner_name = "Owner's full name is required."
  }
  const emailErr = validateEmail(data.email)
  if (emailErr) errors.email = emailErr

  const phoneErr = validateBangladeshPhone(data.phone)
  if (phoneErr) errors.phone = phoneErr

  if (data.address.trim().length < 4) {
    errors.address = 'Please provide the coaching centre address.'
  }
  if (!data.district.trim()) {
    errors.district = 'Please select a district.'
  }
  const urlErr = validateOptionalUrl(data.website)
  if (urlErr) errors.website = urlErr

  return errors
}

export function validateRegistrationStep3(data: CentreRegistrationFormData): ValidationErrors {
  const errors: ValidationErrors = {}
  if (!['starter', 'professional', 'business'].includes(data.plan_code)) {
    errors.plan_code = 'Select a valid subscription plan.'
  }
  if (!data.accepted_terms) {
    errors.accepted_terms = 'Please confirm that your coaching centre information is accurate.'
  }
  return errors
}

export interface OnboardingChecklistItem {
  id: string
  titleEn: string
  titleBn: string
  completed: boolean
}

export function computeCentreOnboardingChecklist(
  centre: Pick<
    CoachingCentre,
    | 'status'
    | 'name'
    | 'phone_1'
    | 'address_bn'
    | 'address_en'
    | 'district'
    | 'tagline'
    | 'brand_color'
    | 'student_id_prefix'
    | 'onboarding_completed'
  >
): { items: OnboardingChecklistItem[]; completedCount: number; percent: number } {
  const hasProfile = Boolean(
    centre.name &&
      centre.phone_1 &&
      (centre.address_bn || centre.address_en) &&
      centre.district
  )
  const hasBranding = Boolean(
    centre.brand_color &&
      centre.student_id_prefix &&
      (centre.tagline || centre.onboarding_completed)
  )
  const isApproved = centre.status === 'active'

  const items: OnboardingChecklistItem[] = [
    {
      id: 'registered',
      titleEn: 'Coaching centre registration submitted',
      titleBn: 'কোচিং সেন্টার নিবন্ধন সম্পন্ন',
      completed: true,
    },
    {
      id: 'profile',
      titleEn: 'Complete institution contact & address profile',
      titleBn: 'প্রতিষ্ঠানের যোগাযোগ ও ঠিকানা সম্পন্ন করুন',
      completed: hasProfile,
    },
    {
      id: 'branding',
      titleEn: 'Configure centre branding & student ID prefix',
      titleBn: 'সেন্টারের ব্র্যান্ডিং ও স্টুডেন্ট আইডি প্রিফিক্স সেট করুন',
      completed: hasBranding,
    },
    {
      id: 'approval',
      titleEn: 'Super Admin verification & activation',
      titleBn: 'সুপার অ্যাডমিন অনুমোদন ও সক্রিয়করণ',
      completed: isApproved,
    },
  ]

  const completedCount = items.filter((i) => i.completed).length
  const percent = Math.round((completedCount / items.length) * 100)
  return { items, completedCount, percent }
}

export function formatCentreStatusLabel(status: CentreStatus): {
  en: string
  bn: string
  tone: 'amber' | 'green' | 'red' | 'gray'
} {
  switch (status) {
    case 'pending_approval':
      return { en: 'Pending Approval', bn: 'অনুমোদনের অপেক্ষায়', tone: 'amber' }
    case 'active':
      return { en: 'Active', bn: 'সক্রিয়', tone: 'green' }
    case 'suspended':
      return { en: 'Suspended', bn: 'স্থগিত', tone: 'red' }
    case 'deactivated':
      return { en: 'Deactivated', bn: 'নিষ্ক্রিয়', tone: 'gray' }
  }
}

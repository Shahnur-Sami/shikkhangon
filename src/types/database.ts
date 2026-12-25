// ============================================================================
// Shikkhangon (শিক্ষাঙ্গন) — Phase 1 Multi-Tenant Database Types
// Matches supabase/migrations/0001..0006
// ============================================================================

export type PlatformRole = 'user' | 'super_admin'
export type CentreRole = 'centre_admin' | 'teacher' | 'student'
export type MembershipStatus = 'pending' | 'active' | 'suspended'
export type CentreStatus = 'pending_approval' | 'active' | 'suspended' | 'deactivated'
export type CentreType = 'academic' | 'admission' | 'online' | 'general'
export type PlanCode = 'starter' | 'professional' | 'business'
export type BillingCycle = 'monthly' | 'yearly'
export type SubscriptionStatus =
  | 'trial'
  | 'active'
  | 'past_due'
  | 'expired'
  | 'cancelled'
  | 'grace_period'
export type SubscriptionPaymentMethod = 'bkash' | 'nagad' | 'bank_transfer' | 'manual' | 'gateway'
export type SubscriptionPaymentStatus = 'pending_verification' | 'verified' | 'rejected' | 'refunded'

// ----------------------------------------------------------------------------
// 1. GLOBAL TABLES
// ----------------------------------------------------------------------------
export interface Profile {
  id: string
  email: string
  full_name: string | null
  avatar_url: string | null
  phone: string | null
  platform_role: PlatformRole
  preferred_lang: 'bn' | 'en'
  last_centre_id: string | null
  created_at: string
  updated_at: string

  // @deprecated Legacy Phase 0 single-tenant fields kept temporarily until Phase 3 page migration
  role?: 'student' | 'admin' | 'teacher'
  student_id?: string | null
  class_name?: string | null
  batch?: string | null
  school?: string | null
  admission_date?: string | null
  account_status?: 'pending' | 'active' | 'suspended'
}

export interface CoachingCentre {
  id: string
  name: string
  name_bn: string | null
  slug: string
  tagline: string | null
  logo_path: string | null
  brand_color: string
  email: string | null
  phone_1: string | null
  phone_2: string | null
  address_bn: string | null
  address_en: string | null
  district: string | null
  centre_type: CentreType
  owner_name?: string | null
  website_url?: string | null
  expected_student_count?: number | null
  about_text?: string | null
  admission_open?: boolean
  admission_note?: string | null
  status: CentreStatus
  onboarding_completed: boolean
  student_id_prefix: string
  joining_code?: string
  joining_enabled?: boolean
  suspended_reason: string | null
  created_by: string | null
  approved_by: string | null
  approved_at: string | null
  created_at: string
  updated_at: string
}

export interface PublicCoachingCentre {
  id: string
  name: string
  name_bn: string | null
  slug: string
  tagline: string | null
  about_text?: string | null
  logo_path: string | null
  brand_color: string
  phone_1: string | null
  phone_2: string | null
  address_bn: string | null
  address_en: string | null
  district: string | null
  website_url?: string | null
  centre_type: CentreType
  admission_open?: boolean
  admission_note?: string | null
}

export interface PublicCentreClass {
  id: string
  centre_id: string
  name: string
  name_bn: string | null
  level: string
  display_order: number
}

export interface PublicCentreSubject {
  id: string
  centre_id: string
  class_id: string | null
  name_bn: string
  name_en: string
  description: string | null
  icon: string | null
  color: string | null
  display_order: number
}

export interface PublicCentreTeacher {
  id: string
  centre_id: string
  display_name: string
  display_name_bn: string | null
  university: string | null
  department: string | null
  designation: string | null
  qualification: string | null
  experience: string | null
  bio: string | null
  photo_path: string | null
  display_order: number
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused'

export interface AttendanceSession {
  id: string
  centre_id: string
  class_id: string
  batch_id: string | null
  subject_id: string | null
  session_date: string
  topic: string | null
  taken_by: string | null
  created_at: string
  updated_at: string
}

export interface AttendanceRecord {
  id: string
  centre_id: string
  session_id: string
  student_membership_id: string
  status: AttendanceStatus
  remarks: string | null
  recorded_by: string | null
  created_at: string
  updated_at: string
}

export interface TenantAdmissionInquiry {
  id: string
  centre_id: string
  student_name: string
  guardian_name: string | null
  phone: string
  email: string | null
  school_or_college: string | null
  class_interest: string | null
  message: string | null
  status: 'new' | 'contacted' | 'enrolled' | 'archived'
  admin_notes: string | null
  reviewed_by: string | null
  created_at: string
  updated_at: string
}

export interface SubscriptionPlan {
  id: string
  code: PlanCode
  name_en: string
  name_bn: string
  description_en: string | null
  description_bn: string | null
  monthly_price_bdt: number
  yearly_price_bdt: number
  trial_days: number
  max_students: number
  max_teachers: number
  max_storage_mb: number
  features_json: Record<string, boolean>
  is_active: boolean
  display_order: number
  created_at: string
  updated_at: string
}

export interface CentreSubscription {
  id: string
  centre_id: string
  plan_id: string
  plan?: SubscriptionPlan
  billing_cycle: BillingCycle
  status: SubscriptionStatus
  trial_ends_at: string | null
  current_period_start: string
  current_period_end: string
  grace_period_ends_at: string | null
  auto_renew: boolean
  cancelled_at: string | null
  created_at: string
  updated_at: string
}

export interface SubscriptionPayment {
  id: string
  centre_id: string
  subscription_id: string | null
  plan_id: string
  billing_cycle: BillingCycle
  amount_bdt: number
  payment_method: SubscriptionPaymentMethod
  transaction_id: string | null
  sender_number: string | null
  receipt_path: string | null
  status: SubscriptionPaymentStatus
  paid_at: string | null
  submitted_by: string | null
  verified_by: string | null
  verified_at: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface PlatformSetting {
  key: string
  value_json: unknown
  description: string | null
  is_public: boolean
  updated_by: string | null
  updated_at: string
}

export interface AuditLog {
  id: string
  centre_id: string | null
  actor_id: string | null
  action: string
  target_table: string | null
  target_id: string | null
  metadata: Record<string, unknown>
  created_at: string
}

// ----------------------------------------------------------------------------
// 2. MEMBERSHIP & IDENTITY
// ----------------------------------------------------------------------------
export interface CentreMembership {
  id: string
  centre_id: string
  user_id: string
  role: CentreRole
  status: MembershipStatus
  joined_at: string
  approved_by: string | null
  approved_at: string | null
  created_at: string
  updated_at: string
}

export interface CentreMembershipWithCentre extends CentreMembership {
  centre: CoachingCentre
}

export interface CentreInvitation {
  id: string
  centre_id: string
  email: string
  phone: string | null
  role: CentreRole
  expires_at: string
  accepted_at: string | null
  accepted_by: string | null
  invited_by: string | null
  created_at: string
}

export interface StudentProfile {
  id: string
  centre_id: string
  membership_id: string
  user_id: string
  student_code: string
  guardian_name: string | null
  guardian_phone: string | null
  school_or_college: string | null
  admission_date: string
  notes: string | null
  created_at: string
  updated_at: string
  profile?: Profile
}

export interface TeacherProfile {
  id: string
  centre_id: string
  membership_id: string | null
  user_id: string | null
  display_name: string
  display_name_bn: string | null
  university: string | null
  department: string | null
  designation: string | null
  qualification: string | null
  experience: string | null
  bio: string | null
  photo_path: string | null
  phone: string | null
  email: string | null
  is_public: boolean
  is_active: boolean
  display_order: number
  created_at: string
  updated_at: string
}

// ----------------------------------------------------------------------------
// 3. ACADEMIC STRUCTURE
// ----------------------------------------------------------------------------
export interface CentreClass {
  id: string
  centre_id: string
  name: string
  name_bn: string | null
  level: 'Academic' | 'SSC' | 'HSC' | 'Admission' | 'Skill' | 'Other'
  display_order: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Batch {
  id: string
  centre_id: string
  class_id: string
  name: string
  schedule_summary: string | null
  room_or_link: string | null
  monthly_fee_bdt: number | null
  capacity: number | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Subject {
  id: string
  centre_id?: string
  class_id?: string | null
  name_bn: string
  name_en: string
  code?: string | null
  description: string | null
  icon: string | null
  color: string | null
  display_order: number
  is_active: boolean
  created_at: string
  updated_at?: string
}

export interface StudentEnrollment {
  id: string
  centre_id: string
  student_membership_id: string
  class_id: string
  batch_id: string | null
  enrolled_at: string
  status: 'active' | 'completed' | 'dropped'
  created_at: string
  updated_at: string
}

export interface TeacherAssignment {
  id: string
  centre_id: string
  teacher_membership_id: string
  class_id: string
  batch_id: string | null
  subject_id: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

// ----------------------------------------------------------------------------
// 4. ACADEMIC OPERATIONS
// ----------------------------------------------------------------------------
export interface StudyMaterial {
  id: string
  centre_id?: string
  title: string
  description: string | null
  subject_id: string | null
  class_id?: string | null
  batch_id?: string | null
  subject?: Subject
  chapter: string | null
  /** @deprecated Legacy string class label kept until Phase 3 migration */
  class_name?: string | null
  material_type:
    | 'class_notes'
    | 'pdf_notes'
    | 'lecture_slides'
    | 'question_paper'
    | 'model_test'
    | 'question_bank'
    | 'other'
  file_path: string
  file_name: string
  file_size: number | null
  upload_date?: string | null
  uploaded_by: string | null
  uploader_name?: string | null
  uploader?: Profile
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Notice {
  id: string
  centre_id?: string
  target_role?: 'all' | 'student' | 'teacher'
  class_id?: string | null
  batch_id?: string | null
  title: string
  content: string
  category:
    | 'general'
    | 'examination'
    | 'class_schedule'
    | 'holiday'
    | 'admission'
    | 'results'
    | 'important'
  is_pinned: boolean
  is_published: boolean
  notice_date?: string | null
  attachment_path: string | null
  attachment_name: string | null
  published_by: string | null
  created_at: string
  updated_at: string
}

export interface NoticeRead {
  id: string
  centre_id?: string
  notice_id: string
  user_id?: string
  /** @deprecated Legacy column alias kept for Phase 3 migration */
  student_id?: string
  read_at: string
}

export interface Assignment {
  id: string
  centre_id?: string
  title: string
  instructions: string | null
  subject_id: string | null
  class_id?: string | null
  batch_id?: string | null
  subject?: Subject
  /** @deprecated Legacy string fields kept until Phase 3 migration */
  class_name?: string | null
  batch?: string | null
  deadline: string | null
  max_marks?: number | null
  file_path: string | null
  file_name: string | null
  is_published: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface AssignmentSubmission {
  id: string
  centre_id?: string
  assignment_id: string
  assignment?: Assignment
  student_id: string
  student_membership_id?: string
  student?: Profile
  file_path: string
  file_name: string
  file_size: number | null
  submitted_at: string
  is_late: boolean
  is_reviewed: boolean
  marks?: number | null
  max_marks?: number | null
  feedback_released?: boolean
  reviewed_by?: string | null
  reviewed_at?: string | null
  admin_remarks: string | null
  created_at?: string
  updated_at: string
}

// ----------------------------------------------------------------------------
// 5. LEGACY TYPES (Preserved temporarily for un-migrated Phase 3 pages)
// ----------------------------------------------------------------------------
/** @deprecated Legacy single-tenant teacher model; replace with TeacherProfile in Phase 3 */
export interface Teacher {
  id: string
  name: string
  name_bn?: string | null
  university: string
  department: string
  short_code: string | null
  designation?: string | null
  qualification?: string | null
  experience?: string | null
  is_ex_bgcian: boolean
  bio: string | null
  photo_url: string | null
  phone: string | null
  email: string | null
  subjects: string[]
  is_active: boolean
  display_order: number
  created_at: string
  updated_at: string
}

/** @deprecated Legacy table type; to be tenant-scoped in Phase 3 */
export interface StudentFeedback {
  id: string
  student_id: string
  student?: Profile
  category:
    | 'teaching_quality'
    | 'study_materials'
    | 'class_environment'
    | 'subject_difficulty'
    | 'suggestions'
    | 'general'
  rating: number
  message: string
  is_anonymous: boolean
  is_reviewed: boolean
  admin_response: string | null
  is_approved_public: boolean
  created_at: string
  updated_at: string
}

/** @deprecated Legacy table type; to be tenant-scoped in Phase 3 */
export interface AdmissionInquiry {
  id: string
  student_name: string
  guardian_name: string | null
  phone: string
  school: string | null
  class_name: string | null
  subjects: string[]
  message: string | null
  is_reviewed: boolean
  admin_notes: string | null
  created_at: string
  updated_at: string
}

/** @deprecated Legacy table type; replaced by coaching_centres & centre_settings in Phase 3 */
export interface WebsiteSetting {
  id: string
  key: string
  value: string | null
  description: string | null
  updated_at: string
}

// ----------------------------------------------------------------------------
// 5. PHASE 5 SELF-SERVICE DISCOVERY & JOIN REQUEST TYPES (Migration 0017)
// ----------------------------------------------------------------------------
export type JoinRequestRole = 'student' | 'teacher'
export type JoinRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'

export interface CentreLookupPreview {
  centre_id: string
  name: string
  name_bn: string | null
  slug: string
  district: string | null
  centre_type: CentreType
  logo_path: string | null
  brand_color: string
}

export interface MyJoinRequest {
  id: string
  centre_id: string
  centre_name: string
  centre_name_bn: string | null
  centre_slug: string
  requested_role: JoinRequestRole
  status: JoinRequestStatus
  request_note: string | null
  rejection_reason: string | null
  created_at: string
  reviewed_at: string | null
}

export interface CentreJoinRequest {
  id: string
  centre_id: string
  user_id: string
  requester_name: string | null
  requester_email: string
  requested_role: JoinRequestRole
  status: JoinRequestStatus
  request_note: string | null
  rejection_reason: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export interface SubmitJoinRequestResult {
  request_id: string
  centre_id: string
  centre_name: string
  centre_slug: string
  requested_role: JoinRequestRole
  status: 'pending'
}

export interface CancelJoinRequestResult {
  request_id: string
  centre_id: string
  status: 'cancelled'
}

export interface ReviewJoinRequestResult {
  request_id: string
  centre_id: string
  membership_id?: string
  role?: JoinRequestRole
  status: 'approved' | 'rejected'
  student_code?: string | null
}

export interface RotateJoiningCodeResult {
  centre_id: string
  joining_code: string
}

export interface SetJoiningEnabledResult {
  centre_id: string
  joining_enabled: boolean
}

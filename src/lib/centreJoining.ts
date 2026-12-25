import type { AppLanguage } from '../contexts/LanguageContext'
import type { JoinRequestRole } from '../types/database'

/** 8-character unambiguous uppercase code alphabet (excludes 0/O and 1/I). */
export const JOINING_CODE_REGEX = /^[A-HJ-NP-Z2-9]{8}$/
export const MAX_JOIN_TEXT_LENGTH = 500

/**
 * Normalizes a centre joining code to match PostgreSQL Migration 0017 normalization:
 * trims whitespace, strips non-alphanumeric characters, and uppercases.
 */
export function normalizeJoiningCode(raw: string): string {
  return (raw || '').trim().replace(/[^A-Za-z0-9]/g, '').toUpperCase()
}

/** Checks whether a raw or normalized joining code matches the 8-char Migration 0017 format. */
export function isValidJoiningCodeFormat(raw: string): boolean {
  return JOINING_CODE_REGEX.test(normalizeJoiningCode(raw))
}

/** Ensures only student or teacher roles can be requested in self-service workflows. */
export function isAllowedJoinRole(role: string): role is JoinRequestRole {
  return role === 'student' || role === 'teacher'
}

/** Trims optional request notes or rejection reasons and validates the 500-char limit. */
export function normalizeJoinTextInput(raw: string): {
  value: string | null
  tooLong: boolean
  length: number
} {
  const trimmed = (raw || '').trim()
  if (!trimmed) {
    return { value: null, tooLong: false, length: 0 }
  }
  return {
    value: trimmed,
    tooLong: trimmed.length > MAX_JOIN_TEXT_LENGTH,
    length: trimmed.length,
  }
}

interface ErrorLike {
  code?: string
  message?: string
}

/** Maps Migration 0017 PostgreSQL RPC errors into safe localized EN/BN messages. */
export function mapCentreJoiningError(err: unknown, lang: AppLanguage): string {
  const pick = (en: string, bn: string) => (lang === 'bn' ? bn : en)
  const obj = (err && typeof err === 'object' ? err : {}) as ErrorLike
  const message = err instanceof Error ? err.message : obj.message || ''

  if (/too many joining code lookup attempts/i.test(message)) {
    return pick(
      'Too many joining code lookup attempts. Please wait a few minutes and try again.',
      'অনেকবার জয়েনিং কোড খোঁজা হয়েছে। কয়েক মিনিট পর আবার চেষ্টা করুন।'
    )
  }
  if (/verified email address required/i.test(message)) {
    return pick(
      'Please verify your email address before submitting a join request.',
      'জয়েন রিকোয়েস্ট পাঠাতে আগে আপনার ইমেইল যাচাই (Verify) করুন।'
    )
  }
  if (/platform super admins cannot/i.test(message)) {
    return pick(
      'Platform Super Admin accounts cannot join or hold memberships in individual centres.',
      'প্ল্যাটফর্ম সুপার অ্যাডমিন অ্যাকাউন্ট কোনো কোচিং সেন্টারে যোগ দিতে পারবে না।'
    )
  }
  if (/membership in this coaching centre is suspended/i.test(message)) {
    return pick(
      'Your membership in this coaching centre is suspended. Please contact the centre admin.',
      'এই কোচিং সেন্টারে আপনার সদস্যপদ স্থগিত (Suspended) রয়েছে। সেন্টার অ্যাডমিনের সাথে যোগাযোগ করুন।'
    )
  }
  if (/already associated with this coaching centre/i.test(message)) {
    return pick(
      'You are already a member of this coaching centre.',
      'আপনি ইতিমধ্যেই এই কোচিং সেন্টারের সদস্য।'
    )
  }
  if (/already have a pending join request/i.test(message)) {
    return pick(
      'You already have a pending join request for this coaching centre.',
      'এই কোচিং সেন্টারে আপনার একটি আবেদন ইতিমধ্যেই অপেক্ষমাণ রয়েছে।'
    )
  }
  if (/wait 24 hours/i.test(message)) {
    return pick(
      'Your previous request to this centre was recently rejected. Please wait 24 hours before reapplying.',
      'এই সেন্টারে আপনার পূর্বের আবেদন সম্প্রতি প্রত্যাখ্যান করা হয়েছে। পুনরায় আবেদন করতে ২৪ ঘণ্টা অপেক্ষা করুন।'
    )
  }
  if (/maximum of 5 pending join requests/i.test(message)) {
    return pick(
      'You have reached the maximum of 5 pending join requests. Cancel an existing pending request first.',
      'আপনি সর্বোচ্চ ৫টি অপেক্ষমাণ আবেদনের সীমায় পৌঁছে গেছেন। আগে একটি অপেক্ষমাণ আবেদন বাতিল করুন।'
    )
  }
  if (/not currently accepting join requests/i.test(message)) {
    return pick(
      'Invalid joining code or this coaching centre is not currently accepting self-service join requests.',
      'জয়েনিং কোডটি সঠিক নয় অথবা এই কোচিং সেন্টারটি বর্তমানে স্ব-সেবা আবেদন গ্রহণ করছে না।'
    )
  }
  if (/already been processed/i.test(message)) {
    return pick(
      'This join request has already been processed.',
      'এই জয়েন আবেদনটি ইতিমধ্যেই প্রক্রিয়াকরণ করা হয়েছে।'
    )
  }
  if (/cannot review your own join request/i.test(message)) {
    return pick(
      'You cannot approve or reject your own join request.',
      'আপনি নিজের জয়েন আবেদন অনুমোদন বা প্রত্যাখ্যান করতে পারবেন না।'
    )
  }
  if (/concurrent membership protection|cannot approve join request for a suspended member|cannot overwrite an existing centre_admin|cannot downgrade an existing teacher/i.test(message)) {
    return pick(
      'This user holds a protected or suspended membership that cannot be overwritten by a join request.',
      'এই ব্যবহারকারীর বর্তমান সদস্যপদ (স্থগিত বা উচ্চতর পদ) এই আবেদনের মাধ্যমে পরিবর্তন করা যাবে না।'
    )
  }
  if (/only student or teacher roles can be requested/i.test(message)) {
    return pick(
      'Only Student or Teacher roles can be requested.',
      'শুধুমাত্র শিক্ষার্থী বা শিক্ষক পদের জন্য আবেদন করা যাবে।'
    )
  }
  if (/cannot exceed 500 characters/i.test(message)) {
    return pick(
      'Notes and reasons cannot exceed 500 characters.',
      'নোট বা কারণ ৫০০ অক্ষরের বেশি হতে পারবে না।'
    )
  }
  if (/invalid joining code format/i.test(message)) {
    return pick(
      'Please enter a valid 8-character joining code (letters A-Z excluding O/I, digits 2-9).',
      'সঠিক ৮ অক্ষরের জয়েনিং কোড লিখুন (O, I, 0, 1 ছাড়া A-Z এবং 2-9)।'
    )
  }
  if (/only centre admins can/i.test(message) || obj.code === '42501') {
    return pick(
      'Permission denied. Make sure your account and coaching centre status are active.',
      'অনুমতি নেই। আপনার অ্যাকাউন্ট এবং কোচিং সেন্টার সক্রিয় আছে কিনা নিশ্চিত করুন।'
    )
  }

  return (
    message ||
    pick(
      'Something went wrong while processing the join request.',
      'জয়েন আবেদন প্রক্রিয়াকরণের সময় একটি ত্রুটি হয়েছে।'
    )
  )
}

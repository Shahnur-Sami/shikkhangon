import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  isAllowedJoinRole,
  isValidJoiningCodeFormat,
  MAX_JOIN_TEXT_LENGTH,
  mapCentreJoiningError,
  normalizeJoiningCode,
  normalizeJoinTextInput,
} from '../src/lib/centreJoining.ts'

const SRC_ROOT = path.resolve(process.cwd(), 'src')

function listSourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...listSourceFiles(full))
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      out.push(full)
    }
  }
  return out
}

test('normalizeJoiningCode and isValidJoiningCodeFormat handle valid and ambiguous codes', () => {
  assert.equal(normalizeJoiningCode('  ab34-cd56  '), 'AB34CD56')
  assert.equal(isValidJoiningCodeFormat('  shk7 m9p2 '), true)

  // Ambiguous characters 0, O, 1, I and invalid lengths must fail
  assert.equal(isValidJoiningCodeFormat('SHK0M9P2'), false)
  assert.equal(isValidJoiningCodeFormat('SHKOM9P2'), false)
  assert.equal(isValidJoiningCodeFormat('SHK1M9P2'), false)
  assert.equal(isValidJoiningCodeFormat('SHKIM9P2'), false)
  assert.equal(isValidJoiningCodeFormat('ABCDEFG'), false)
  assert.equal(isValidJoiningCodeFormat('ABCDEFGHJ'), false)
})

test('isAllowedJoinRole strictly permits only student and teacher', () => {
  assert.equal(isAllowedJoinRole('student'), true)
  assert.equal(isAllowedJoinRole('teacher'), true)
  assert.equal(isAllowedJoinRole('centre_admin'), false)
  assert.equal(isAllowedJoinRole('super_admin'), false)
  assert.equal(isAllowedJoinRole(''), false)
})

test('normalizeJoinTextInput enforces trimming and 500-character limit', () => {
  assert.deepEqual(normalizeJoinTextInput('   '), { value: null, tooLong: false, length: 0 })
  assert.deepEqual(normalizeJoinTextInput('  HSC Batch  '), {
    value: 'HSC Batch',
    tooLong: false,
    length: 9,
  })

  const exactMax = 'a'.repeat(MAX_JOIN_TEXT_LENGTH)
  assert.equal(normalizeJoinTextInput(exactMax).tooLong, false)

  const overMax = 'a'.repeat(MAX_JOIN_TEXT_LENGTH + 1)
  assert.equal(normalizeJoinTextInput(overMax).tooLong, true)
})

test('mapCentreJoiningError returns safe localized messages for all Migration 0017 errors', () => {
  const cases: Array<[string, RegExp, RegExp]> = [
    ['Too many joining code lookup attempts.', /wait a few minutes/i, /কয়েক মিনিট/],
    ['Verified email address required to submit a join request', /verify your email/i, /ইমেইল যাচাই/],
    ['Platform Super Admins cannot request membership', /Super Admin/i, /সুপার অ্যাডমিন/],
    ['Permission denied: your membership in this coaching centre is suspended', /suspended/i, /স্থগিত/],
    ['You already have a pending join request', /pending join request/i, /অপেক্ষমাণ/],
    ['Please wait 24 hours before submitting another join request', /24 hours/i, /২৪ ঘণ্টা/],
    ['You have reached the maximum of 5 pending join requests', /5 pending/i, /সর্বোচ্চ ৫টি/],
    ['Invalid joining code or coaching centre is not currently accepting join requests', /not currently accepting/i, /জয়েনিং কোডটি সঠিক নয়/],
    ['concurrent membership protection prevented overwriting', /protected or suspended/i, /সদস্যপদ/],
  ]

  for (const [msg, enRegex, bnRegex] of cases) {
    assert.match(mapCentreJoiningError(new Error(msg), 'en'), enRegex)
    assert.match(mapCentreJoiningError(new Error(msg), 'bn'), bnRegex)
  }

  assert.match(mapCentreJoiningError({ code: '42501', message: 'rls' }, 'en'), /Permission denied/i)
  assert.match(mapCentreJoiningError({ code: '42501', message: 'rls' }, 'bn'), /অনুমতি নেই/)
})

test('Security invariants: frontend uses Migration 0017 RPCs and never accesses internal tables directly', () => {
  const files = listSourceFiles(SRC_ROOT)
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8')
    assert.equal(
      content.includes('centre_lookup_rate_limits'),
      false,
      `${path.basename(file)} must never reference centre_lookup_rate_limits`
    )
    assert.equal(
      /\.from\(\s*['"]centre_join_requests['"]\s*\)/.test(content),
      false,
      `${path.basename(file)} must use Migration 0017 RPCs instead of direct centre_join_requests queries`
    )
  }

  const onboarding = fs.readFileSync(path.join(SRC_ROOT, 'pages/OnboardingPage.tsx'), 'utf8')
  for (const rpc of [
    'lookup_centre_by_joining_code',
    'submit_centre_join_request',
    'get_my_join_requests',
    'cancel_centre_join_request',
  ]) {
    assert.equal(onboarding.includes(rpc), true, `OnboardingPage must call ${rpc}`)
  }
  assert.equal(onboarding.includes('isEmailVerified'), true, 'OnboardingPage must check isEmailVerified')
  assert.equal(onboarding.includes('isSuperAdmin'), true, 'OnboardingPage must guard isSuperAdmin')
  assert.equal(onboarding.includes('centre_admin'), false, 'OnboardingPage must never allow requesting centre_admin')

  const joinQueue = fs.readFileSync(path.join(SRC_ROOT, 'pages/centre/admin/CentreAdminJoinRequests.tsx'), 'utf8')
  assert.equal(joinQueue.includes('get_centre_join_requests'), true)
  assert.equal(joinQueue.includes('review_centre_join_request'), true)
  assert.equal(joinQueue.includes('StaleRequestGuard'), true)
  assert.equal(joinQueue.includes("activeCentre?.status === 'active'"), true)

  const settings = fs.readFileSync(path.join(SRC_ROOT, 'pages/centre/admin/CentreAdminSettings.tsx'), 'utf8')
  assert.equal(settings.includes('rotate_centre_joining_code'), true)
  assert.equal(settings.includes('set_centre_joining_enabled'), true)
  const directUpdateMatch = settings.match(/\.from\('coaching_centres'\)\s*\.update\(\{[\s\S]*?\}\)/)
  assert.ok(directUpdateMatch, 'CentreAdminSettings direct profile update block should exist')
  assert.equal(directUpdateMatch[0].includes('joining_code'), false, 'Settings .update() must not mutate joining_code')
  assert.equal(directUpdateMatch[0].includes('joining_enabled'), false, 'Settings .update() must not mutate joining_enabled')

  const appSource = fs.readFileSync(path.join(SRC_ROOT, 'App.tsx'), 'utf8')
  assert.equal(appSource.includes('<Route path="join-requests" element={<CentreAdminJoinRequests />} />'), true)

  const navSource = fs.readFileSync(path.join(SRC_ROOT, 'components/auth/RoleBasedNavigation.tsx'), 'utf8')
  const matches = navSource.match(/\/admin\/join-requests/g) ?? []
  assert.equal(matches.length, 1, 'Only centre_admin navigation should link to join-requests')
})

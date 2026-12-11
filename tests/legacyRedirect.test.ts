import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  hasRequiredCentreRole,
  resolvePostLoginPath,
  ROUTES,
} from '../src/lib/authRouting.ts'
import type { CentreMembershipWithCentre, CoachingCentre } from '../src/types/database.ts'

function makeCentre(
  id: string,
  slug: string,
  status: CoachingCentre['status'] = 'active'
): CoachingCentre {
  return {
    id,
    name: slug,
    name_bn: null,
    slug,
    tagline: null,
    logo_path: null,
    brand_color: '#C83B22',
    email: null,
    phone_1: null,
    phone_2: null,
    address_bn: null,
    address_en: null,
    district: null,
    centre_type: 'academic',
    status,
    onboarding_completed: true,
    student_id_prefix: 'STU',
    suspended_reason: null,
    created_by: null,
    approved_by: null,
    approved_at: null,
    created_at: '',
    updated_at: '',
  }
}

function makeMembership(
  centreId: string,
  slug: string,
  role: 'centre_admin' | 'teacher' | 'student',
  status: 'active' | 'pending' | 'suspended' = 'active',
  centreStatus: CoachingCentre['status'] = 'active'
): CentreMembershipWithCentre {
  return {
    id: `m-${centreId}-${role}`,
    centre_id: centreId,
    user_id: 'u-1',
    role,
    status,
    joined_at: '',
    approved_by: null,
    approved_at: null,
    created_at: '',
    updated_at: '',
    centre: makeCentre(centreId, slug, centreStatus),
  }
}

test('Legacy bookmark redirect destination: Super Admin routes to /super-admin/dashboard', () => {
  const dest = resolvePostLoginPath(
    { platform_role: 'super_admin', last_centre_id: 'c1' },
    [makeMembership('c1', 'alpha', 'student', 'active')],
    { preferLastCentre: true }
  )
  assert.equal(dest, ROUTES.superAdminDashboard)
})

test('Legacy bookmark redirect destination: user with no centre membership routes to /onboarding', () => {
  const dest = resolvePostLoginPath(
    { platform_role: 'user', last_centre_id: null },
    [],
    { preferLastCentre: true }
  )
  assert.equal(dest, ROUTES.onboarding)
})

test('Legacy bookmark redirect destination: user with one active membership routes to role portal', () => {
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: null },
      [makeMembership('c1', 'alpha', 'centre_admin', 'active')],
      { preferLastCentre: true }
    ),
    '/c/alpha/admin'
  )
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: null },
      [makeMembership('c1', 'alpha', 'teacher', 'active')],
      { preferLastCentre: true }
    ),
    '/c/alpha/teacher'
  )
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: null },
      [makeMembership('c1', 'alpha', 'student', 'active')],
      { preferLastCentre: true }
    ),
    '/c/alpha/student'
  )
})

test('Legacy bookmark redirect destination: multiple active memberships respect preferLastCentre or /select-centre', () => {
  const memberships = [
    makeMembership('c1', 'alpha', 'centre_admin', 'active'),
    makeMembership('c2', 'beta', 'teacher', 'active'),
  ]

  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: null },
      memberships,
      { preferLastCentre: true }
    ),
    ROUTES.selectCentre
  )

  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: 'c2' },
      memberships,
      { preferLastCentre: true }
    ),
    '/c/beta/teacher'
  )
})

test('Legacy bookmark redirect destination: pending memberships cannot bypass CentreRoleRoute guards', () => {
  const pendingOnly = makeMembership('c1', 'alpha', 'centre_admin', 'pending')
  const singlePendingDest = resolvePostLoginPath(
    { platform_role: 'user', last_centre_id: 'c1' },
    [pendingOnly],
    { preferLastCentre: true }
  )
  assert.equal(singlePendingDest, '/c/alpha/admin')
  // Target route is wrapped by CentreRoleRoute, which blocks pending memberships via status check
  assert.equal(hasRequiredCentreRole(pendingOnly, ['centre_admin']), false)

  // Multiple memberships with preferLastCentre pointing at pending membership must not auto-enter
  const mixedDest = resolvePostLoginPath(
    { platform_role: 'user', last_centre_id: 'c1' },
    [pendingOnly, makeMembership('c2', 'beta', 'student', 'active')],
    { preferLastCentre: true }
  )
  assert.equal(mixedDest, ROUTES.selectCentre)
})

test('Legacy bookmark redirect destination: suspended memberships cannot access any centre portal', () => {
  const suspendedOnly = makeMembership('c1', 'alpha', 'student', 'suspended')
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: 'c1' },
      [suspendedOnly],
      { preferLastCentre: true }
    ),
    ROUTES.onboarding
  )
  assert.equal(hasRequiredCentreRole(suspendedOnly, ['student']), false)

  // With one suspended + one active, suspended preferred centre is ignored
  const activeBeta = makeMembership('c2', 'beta', 'teacher', 'active')
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: 'c1' },
      [suspendedOnly, activeBeta],
      { preferLastCentre: true }
    ),
    '/c/beta/teacher'
  )
})

test('App.tsx wraps legacy /admin and /student bookmark redirects in MultiTenantProtectedRoute and deletes legacy portals', () => {
  const root = process.cwd()
  const appSource = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8')
  const redirectSource = fs.readFileSync(
    path.join(root, 'src', 'components', 'auth', 'LegacyPortalRedirect.tsx'),
    'utf8'
  )

  assert.equal(appSource.includes('./pages/admin/'), false)
  assert.equal(appSource.includes('./pages/student/'), false)
  assert.equal(appSource.includes('./components/AdminRoute'), false)
  assert.equal(appSource.includes('./components/ProtectedRoute'), false)

  assert.match(
    appSource,
    /<Route element=\{<MultiTenantProtectedRoute \/>\}>\s*<Route path="\/student" element=\{<LegacyPortalRedirect \/>\} \/>\s*<Route path="\/student\/\*" element=\{<LegacyPortalRedirect \/>\} \/>\s*<Route path="\/admin" element=\{<LegacyPortalRedirect \/>\} \/>\s*<Route path="\/admin\/\*" element=\{<LegacyPortalRedirect \/>\} \/>\s*<\/Route>/
  )

  assert.equal(redirectSource.includes('if (loading || profileLoading) return <LoadingSpinner />'), true)
  assert.equal(redirectSource.includes('if (!user || !profile) return <Navigate to={ROUTES.login} replace />'), true)
  assert.equal(redirectSource.includes('resolvePostLoginPath(profile, memberships, {'), true)
  assert.equal(redirectSource.includes('preferLastCentre: true'), true)

  assert.equal(fs.existsSync(path.join(root, 'src', 'pages', 'admin')), false)
  assert.equal(fs.existsSync(path.join(root, 'src', 'pages', 'student')), false)
  assert.equal(fs.existsSync(path.join(root, 'src', 'components', 'AdminRoute.tsx')), false)
  assert.equal(fs.existsSync(path.join(root, 'src', 'components', 'ProtectedRoute.tsx')), false)

  assert.equal(fs.existsSync(path.join(root, 'src', 'components', 'SubmissionReviewModal.tsx')), true)
  assert.equal(fs.existsSync(path.join(root, 'src', 'components', 'ConfirmModal.tsx')), true)
  assert.equal(fs.existsSync(path.join(root, 'src', 'components', 'LoadingSpinner.tsx')), true)
})

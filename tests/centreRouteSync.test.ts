import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  evaluateCentreRouteAccess,
  resolvePostLoginPath,
  ROUTES,
} from '../src/lib/authRouting.ts'
import { StaleRequestGuard } from '../src/lib/requestGuard.ts'
import type {
  CentreMembershipWithCentre,
  CentreRole,
  CentreStatus,
  CoachingCentre,
  MembershipStatus,
} from '../src/types/database.ts'

function makeCentre(id: string, slug: string, status: CentreStatus = 'active'): CoachingCentre {
  return {
    id,
    name: `Centre ${slug}`,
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
    onboarding_completed: status === 'active',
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
  role: CentreRole,
  status: MembershipStatus = 'active',
  centreStatus: CentreStatus = 'active'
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

test('HIGH-02: switching from active Centre A to Centre B keeps Outlet unmounted until Centre B context syncs', () => {
  const mA = makeMembership('c-a', 'alpha', 'centre_admin')
  const mB = makeMembership('c-b', 'beta', 'teacher')
  const memberships = [mA, mB]

  // Step 1: URL is /c/beta/teacher while global context still holds Centre A
  const beforeSync = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'beta',
    memberships,
    activeCentre: mA.centre,
    activeMembership: mA,
    allowedRoles: ['teacher'],
  })

  assert.equal(beforeSync.status, 'syncing_context')
  assert.equal(beforeSync.membership.centre_id, 'c-b')

  // Step 2: Once selectCentreBySlug updates activeCentre & activeMembership to Beta, Outlet is authorized
  const afterSync = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'beta',
    memberships,
    activeCentre: mB.centre,
    activeMembership: mB,
    allowedRoles: ['teacher'],
  })

  assert.equal(afterSync.status, 'authorized')
  assert.equal(afterSync.membership.centre_id, 'c-b')
})

test('HIGH-02: intra-centre navigation remains authorized without triggering redundant context re-sync', () => {
  const mA = makeMembership('c-a', 'alpha', 'centre_admin')

  const result = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'alpha',
    memberships: [mA],
    activeCentre: mA.centre,
    activeMembership: mA,
    allowedRoles: ['centre_admin'],
  })

  assert.equal(result.status, 'authorized')
})

test('HIGH-02: unauthorized user visiting another centre URL cannot sync or update activeCentre', () => {
  const mA = makeMembership('c-a', 'alpha', 'centre_admin')

  // User has NO membership in Centre B -> redirected to /select-centre, never syncing_context
  const unjoined = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'beta',
    memberships: [mA],
    activeCentre: mA.centre,
    activeMembership: mA,
    allowedRoles: ['centre_admin'],
  })
  assert.equal(unjoined.status, 'redirect_select_centre')

  // User is only a student in Centre B -> visiting /c/beta/admin redirects to student portal, never syncing_context
  const mBStudent = makeMembership('c-b', 'beta', 'student')
  const wrongRole = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'beta',
    memberships: [mA, mBStudent],
    activeCentre: mA.centre,
    activeMembership: mA,
    allowedRoles: ['centre_admin'],
  })
  assert.equal(wrongRole.status, 'redirect_portal')
  if (wrongRole.status === 'redirect_portal') {
    assert.equal(wrongRole.destination, '/c/beta/student')
  }

  // Suspended centre -> blocked without updating activeCentre/last_centre_id
  const mSusp = makeMembership('c-s', 'suspended-c', 'student', 'active', 'suspended')
  const suspendedCentre = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'suspended-c',
    memberships: [mA, mSusp],
    activeCentre: mA.centre,
    activeMembership: mA,
    allowedRoles: ['student'],
  })
  assert.equal(suspendedCentre.status, 'blocked_centre_status')
})

test('HIGH-02: pending or suspended membership cannot access protected portal or overwrite activeCentre', () => {
  const mA = makeMembership('c-a', 'alpha', 'student')
  const mBPending = makeMembership('c-b', 'beta', 'teacher', 'pending')
  const mCSuspended = makeMembership('c-c', 'gamma', 'student', 'suspended')

  const pendingDecision = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'beta',
    memberships: [mA, mBPending],
    activeCentre: mA.centre,
    activeMembership: mA,
    allowedRoles: ['teacher'],
  })
  assert.equal(pendingDecision.status, 'blocked_pending_membership')

  const suspendedDecision = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'gamma',
    memberships: [mA, mCSuspended],
    activeCentre: mA.centre,
    activeMembership: mA,
    allowedRoles: ['student'],
  })
  assert.equal(suspendedDecision.status, 'blocked_suspended_membership')
})

test('HIGH-02: pending_approval centre allows Centre Admin onboarding sync while blocking non-admin portals', () => {
  const mPendAdmin = makeMembership('c-p', 'pending-inst', 'centre_admin', 'active', 'pending_approval')

  const adminBeforeSync = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'pending-inst',
    memberships: [mPendAdmin],
    activeCentre: null,
    activeMembership: null,
    allowedRoles: ['centre_admin'],
    allowPendingCentreForAdmin: true,
  })
  assert.equal(adminBeforeSync.status, 'syncing_context')

  const adminSynced = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'pending-inst',
    memberships: [mPendAdmin],
    activeCentre: mPendAdmin.centre,
    activeMembership: mPendAdmin,
    allowedRoles: ['centre_admin'],
    allowPendingCentreForAdmin: true,
  })
  assert.equal(adminSynced.status, 'authorized')

  const mPendTeacher = makeMembership('c-p', 'pending-inst', 'teacher', 'active', 'pending_approval')
  const teacherBlocked = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'pending-inst',
    memberships: [mPendTeacher],
    activeCentre: null,
    activeMembership: null,
    allowedRoles: ['teacher'],
    allowPendingCentreForAdmin: false,
  })
  assert.equal(teacherBlocked.status, 'blocked_centre_status')
})

test('HIGH-02: mismatched activeMembership or slug still blocks Outlet until fully synchronized', () => {
  const mA = makeMembership('c-a', 'alpha', 'centre_admin')
  const mB = makeMembership('c-b', 'beta', 'centre_admin')

  const partialMismatch = evaluateCentreRouteAccess({
    loading: false,
    profileLoading: false,
    hasUser: true,
    slug: 'beta',
    memberships: [mA, mB],
    activeCentre: mB.centre,
    activeMembership: mA, // Stale membership object from Centre A
    allowedRoles: ['centre_admin'],
  })

  assert.equal(partialMismatch.status, 'syncing_context')
})

test('HIGH-02: stale asynchronous request from Centre A cannot overwrite Centre B state', async () => {
  const guard = new StaleRequestGuard()
  let committedCentre = 'initial'
  let loading = true

  // Simulate Centre A starting a slow fetch
  const reqA = guard.begin()
  const slowFetchA = (async () => {
    await new Promise((resolve) => setTimeout(resolve, 25))
    if (!reqA.isCurrent()) return
    committedCentre = 'centre-a-stale-data'
    loading = false
  })()

  // Simulate cleanup when leaving Centre A, then Centre B fast fetch starts and resolves first
  guard.invalidate()
  const reqB = guard.begin()
  const fastFetchB = (async () => {
    await new Promise((resolve) => setTimeout(resolve, 5))
    if (!reqB.isCurrent()) return
    committedCentre = 'centre-b-fresh-data'
    loading = false
  })()

  await Promise.all([slowFetchA, fastFetchB])

  assert.equal(committedCentre, 'centre-b-fresh-data')
  assert.equal(loading, false)
})

test('HIGH-02: invalidated request on unmount cannot commit state', async () => {
  const guard = new StaleRequestGuard()
  let committed = false

  const req = guard.begin()
  guard.invalidate() // Effect cleanup / unmount before async resolution

  await new Promise((resolve) => setTimeout(resolve, 5))
  if (req.isCurrent()) {
    committed = true
  }

  assert.equal(committed, false)
})

test('HIGH-02: Super Admin routing and CentreRoleRoute synchronization invariants hold', () => {
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'super_admin', last_centre_id: 'c-a' },
      [makeMembership('c-a', 'alpha', 'centre_admin')],
      { preferLastCentre: true }
    ),
    ROUTES.superAdminDashboard
  )

  const guardSource = fs.readFileSync(
    path.join(process.cwd(), 'src', 'components', 'auth', 'CentreRoleRoute.tsx'),
    'utf8'
  )

  assert.match(guardSource, /evaluateCentreRouteAccess\s*\(/)
  assert.match(
    guardSource,
    /if\s*\(\s*routeState\.status\s*===\s*'syncing_context'\s*&&\s*slug\s*\)\s*\{\s*selectCentreBySlug\s*\(\s*slug\s*\)/
  )
  assert.match(
    guardSource,
    /if\s*\(\s*routeState\.status\s*===\s*'syncing_context'\s*\)\s*\{\s*return\s+<LoadingSpinner\s*\/>\s*\}/
  )
  assert.match(guardSource, /<Outlet\s+key=\{slug\}\s*\/>/)
})

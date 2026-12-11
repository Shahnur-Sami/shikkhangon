import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getCentrePortalPath,
  hasRequiredCentreRole,
  resolvePostLoginPath,
  ROUTES,
} from '../src/lib/authRouting.ts'
import type { CentreMembershipWithCentre, CoachingCentre } from '../src/types/database.ts'

function makeCentre(id: string, slug: string): CoachingCentre {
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
    status: 'active',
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
  status: 'active' | 'pending' | 'suspended' = 'active'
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
    centre: makeCentre(centreId, slug),
  }
}

test('Super Admin routes to /super-admin/dashboard regardless of memberships', () => {
  const path = resolvePostLoginPath(
    { platform_role: 'super_admin', last_centre_id: null },
    [makeMembership('c1', 'alpha', 'student')]
  )
  assert.equal(path, ROUTES.superAdminDashboard)
})

test('User with 0 memberships routes to /onboarding', () => {
  const path = resolvePostLoginPath({ platform_role: 'user', last_centre_id: null }, [])
  assert.equal(path, ROUTES.onboarding)
})

test('User with only suspended memberships routes to /onboarding', () => {
  const path = resolvePostLoginPath(
    { platform_role: 'user', last_centre_id: null },
    [makeMembership('c1', 'alpha', 'student', 'suspended')]
  )
  assert.equal(path, ROUTES.onboarding)
})

test('Single membership routes to exact role portal', () => {
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: null },
      [makeMembership('c1', 'alpha', 'centre_admin')]
    ),
    '/c/alpha/admin'
  )
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: null },
      [makeMembership('c1', 'alpha', 'teacher')]
    ),
    '/c/alpha/teacher'
  )
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: null },
      [makeMembership('c1', 'alpha', 'student')]
    ),
    '/c/alpha/student'
  )
})

test('Multiple memberships route to /select-centre unless preferLastCentre matches', () => {
  const memberships = [
    makeMembership('c1', 'alpha', 'teacher'),
    makeMembership('c2', 'beta', 'centre_admin'),
  ]
  assert.equal(
    resolvePostLoginPath({ platform_role: 'user', last_centre_id: 'c2' }, memberships),
    ROUTES.selectCentre
  )
  assert.equal(
    resolvePostLoginPath(
      { platform_role: 'user', last_centre_id: 'c2' },
      memberships,
      { preferLastCentre: true }
    ),
    '/c/beta/admin'
  )
})

test('hasRequiredCentreRole denies pending/suspended or wrong role', () => {
  assert.equal(hasRequiredCentreRole(makeMembership('c1', 'alpha', 'student', 'pending'), ['student']), false)
  assert.equal(hasRequiredCentreRole(makeMembership('c1', 'alpha', 'teacher', 'active'), ['centre_admin']), false)
  assert.equal(hasRequiredCentreRole(makeMembership('c1', 'alpha', 'teacher', 'active'), ['teacher']), true)
  assert.equal(getCentrePortalPath('alpha', 'teacher'), '/c/alpha/teacher')
})

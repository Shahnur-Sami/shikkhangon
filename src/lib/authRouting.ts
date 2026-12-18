import type {
  CentreMembershipWithCentre,
  CentreRole,
  CoachingCentre,
  Profile,
} from '../types/database'

export const ROUTES = {
  home: '/',
  login: '/login',
  authCallback: '/auth/callback',
  resetPassword: '/reset-password',
  onboarding: '/onboarding',
  selectCentre: '/select-centre',
  superAdminDashboard: '/super-admin/dashboard',
} as const

/**
 * Compute portal entry path for a user's membership inside a coaching centre.
 */
export function getCentrePortalPath(slug: string, role: CentreRole): string {
  switch (role) {
    case 'centre_admin':
      return `/c/${slug}/admin`
    case 'teacher':
      return `/c/${slug}/teacher`
    case 'student':
      return `/c/${slug}/student`
  }
}

/**
 * Determine post-login destination based on platform_role and centre memberships.
 *
 * Rules:
 * - Super Admin -> /super-admin/dashboard
 * - 0 memberships -> /onboarding
 * - 1 active/pending membership -> role portal (/c/:slug/admin | teacher | student)
 * - Multiple memberships -> /select-centre (or preferred active centre if explicitly valid)
 */
export function resolvePostLoginPath(
  profile: Pick<Profile, 'platform_role' | 'last_centre_id'> | null,
  memberships: CentreMembershipWithCentre[],
  options: { preferLastCentre?: boolean } = {}
): string {
  if (profile?.platform_role === 'super_admin') {
    return ROUTES.superAdminDashboard
  }

  const usableMemberships = memberships.filter((m) => m.status !== 'suspended' && m.centre)

  if (usableMemberships.length === 0) {
    return ROUTES.onboarding
  }

  if (usableMemberships.length === 1) {
    const single = usableMemberships[0]
    return getCentrePortalPath(single.centre.slug, single.role)
  }

  if (options.preferLastCentre && profile?.last_centre_id) {
    const preferred = usableMemberships.find(
      (m) => m.centre_id === profile.last_centre_id && m.status === 'active'
    )
    if (preferred) {
      return getCentrePortalPath(preferred.centre.slug, preferred.role)
    }
  }

  return ROUTES.selectCentre
}

/**
 * Check whether a membership grants at least one of the required roles.
 */
export function hasRequiredCentreRole(
  membership: CentreMembershipWithCentre | null | undefined,
  allowedRoles: CentreRole[]
): boolean {
  if (!membership) return false
  if (membership.status !== 'active') return false
  return allowedRoles.includes(membership.role)
}

export type CentreRouteDecision =
  | { status: 'loading' }
  | { status: 'redirect_login' }
  | { status: 'redirect_select_centre' }
  | { status: 'blocked_suspended_membership'; membership: CentreMembershipWithCentre }
  | { status: 'blocked_pending_membership'; membership: CentreMembershipWithCentre }
  | { status: 'redirect_portal'; destination: string; membership: CentreMembershipWithCentre }
  | { status: 'blocked_centre_status'; membership: CentreMembershipWithCentre }
  | { status: 'syncing_context'; membership: CentreMembershipWithCentre }
  | { status: 'authorized'; membership: CentreMembershipWithCentre }

export interface EvaluateCentreRouteParams {
  loading: boolean
  profileLoading: boolean
  hasUser: boolean
  slug: string | undefined
  memberships: CentreMembershipWithCentre[]
  activeCentre: Pick<CoachingCentre, 'id' | 'slug'> | null
  activeMembership: Pick<CentreMembershipWithCentre, 'id' | 'centre_id' | 'role' | 'status'> | null
  allowedRoles: CentreRole[]
  allowPendingCentreForAdmin?: boolean
}

/**
 * Pure authorization and context-synchronization state machine for /c/:slug/* routes.
 * Enforces membership, role, and centre status checks BEFORE requesting activeCentre sync
 * or allowing child routes (<Outlet />) to render.
 */
export function evaluateCentreRouteAccess(
  params: EvaluateCentreRouteParams
): CentreRouteDecision {
  const {
    loading,
    profileLoading,
    hasUser,
    slug,
    memberships,
    activeCentre,
    activeMembership,
    allowedRoles,
    allowPendingCentreForAdmin = false,
  } = params

  if (loading || profileLoading) {
    return { status: 'loading' }
  }

  if (!hasUser) {
    return { status: 'redirect_login' }
  }

  const membership = slug ? memberships.find((m) => m.centre?.slug === slug) ?? null : null
  if (!slug || !membership || !membership.centre) {
    return { status: 'redirect_select_centre' }
  }

  if (membership.status === 'suspended') {
    return { status: 'blocked_suspended_membership', membership }
  }

  if (membership.status === 'pending') {
    return { status: 'blocked_pending_membership', membership }
  }

  if (!hasRequiredCentreRole(membership, allowedRoles)) {
    return {
      status: 'redirect_portal',
      destination: getCentrePortalPath(membership.centre.slug, membership.role),
      membership,
    }
  }

  const centreStatus = membership.centre.status
  const canViewPending = allowPendingCentreForAdmin && centreStatus === 'pending_approval'
  if (centreStatus !== 'active' && !canViewPending) {
    return { status: 'blocked_centre_status', membership }
  }

  const isContextSynced = Boolean(
    activeCentre &&
      activeMembership &&
      activeCentre.id === membership.centre_id &&
      activeCentre.slug === slug &&
      activeMembership.id === membership.id &&
      activeMembership.centre_id === membership.centre_id &&
      activeMembership.role === membership.role &&
      activeMembership.status === 'active'
  )

  if (!isContextSynced) {
    return { status: 'syncing_context', membership }
  }

  return { status: 'authorized', membership }
}

import type { CentreMembershipWithCentre, CentreRole, Profile } from '../types/database'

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

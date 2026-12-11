import { Navigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { resolvePostLoginPath, ROUTES } from '../../lib/authRouting'
import LoadingSpinner from '../LoadingSpinner'

/**
 * Safely redirects bookmarked legacy /admin/* and /student/* URLs to the
 * authenticated user's multi-tenant destination after auth and profile/memberships load.
 * Downstream portal guards (SuperAdminRoute / CentreRoleRoute) enforce all role,
 * membership, and centre status checks.
 */
export default function LegacyPortalRedirect() {
  const { user, profile, memberships, loading, profileLoading } = useAuth()

  if (loading || profileLoading) return <LoadingSpinner />
  if (!user || !profile) return <Navigate to={ROUTES.login} replace />

  const destination = resolvePostLoginPath(profile, memberships, {
    preferLastCentre: true,
  })

  return <Navigate to={destination} replace />
}

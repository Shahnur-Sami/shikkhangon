import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { ROUTES, resolvePostLoginPath } from '../../lib/authRouting'
import LoadingSpinner from '../LoadingSpinner'

/**
 * Restricts access to Platform Super Admins (profiles.platform_role === 'super_admin').
 */
export default function SuperAdminRoute() {
  const { user, profile, memberships, loading, profileLoading, isSuperAdmin } = useAuth()

  if (loading || profileLoading) return <LoadingSpinner />
  if (!user) return <Navigate to={ROUTES.login} replace />

  if (!isSuperAdmin) {
    return <Navigate to={resolvePostLoginPath(profile, memberships)} replace />
  }

  return <Outlet />
}

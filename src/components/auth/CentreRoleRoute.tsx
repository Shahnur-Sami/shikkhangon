import { useEffect } from 'react'
import { Navigate, Outlet, useParams } from 'react-router-dom'
import { AlertTriangle, ShieldAlert } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { getCentrePortalPath, hasRequiredCentreRole, ROUTES } from '../../lib/authRouting'
import type { CentreRole } from '../../types/database'
import LoadingSpinner from '../LoadingSpinner'

interface CentreRoleRouteProps {
  allowedRoles: CentreRole[]
  allowPendingCentreForAdmin?: boolean
}

/**
 * Shared route guard for centre-scoped portals (/c/:slug/admin | teacher | student).
 * Validates centre membership, role authorization, and centre active status.
 */
export default function CentreRoleRoute({
  allowedRoles,
  allowPendingCentreForAdmin = false,
}: CentreRoleRouteProps) {
  const { slug } = useParams<{ slug: string }>()
  const { user, loading, profileLoading, memberships, selectCentreBySlug, signOut } = useAuth()

  const membership = slug ? memberships.find((m) => m.centre?.slug === slug) ?? null : null

  useEffect(() => {
    if (slug && membership) {
      selectCentreBySlug(slug)
    }
  }, [slug, membership, selectCentreBySlug])

  if (loading || profileLoading) return <LoadingSpinner />
  if (!user) return <Navigate to={ROUTES.login} replace />
  if (!slug || !membership) return <Navigate to={ROUTES.selectCentre} replace />

  if (membership.status === 'suspended') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100 px-4">
        <div className="card max-w-md w-full text-center p-8">
          <ShieldAlert size={40} className="text-brand-red mx-auto mb-3" />
          <h2 className="text-xl font-bold text-brand-dark mb-2">Membership Suspended</h2>
          <p className="text-sm text-brand-dark/70 mb-5">
            Your membership at <strong>{membership.centre.name}</strong> has been suspended. Please contact your centre administrator.
          </p>
          <button onClick={() => signOut()} className="btn-outline w-full justify-center text-sm">
            Sign Out
          </button>
        </div>
      </div>
    )
  }

  if (membership.status === 'pending') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100 px-4">
        <div className="card max-w-md w-full text-center p-8">
          <AlertTriangle size={40} className="text-amber-600 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-brand-dark mb-2">Membership Pending Approval</h2>
          <p className="text-sm text-brand-dark/70 mb-5">
            Your access request for <strong>{membership.centre.name}</strong> is awaiting approval from the centre administrator.
          </p>
          <button onClick={() => signOut()} className="btn-outline w-full justify-center text-sm">
            Sign Out
          </button>
        </div>
      </div>
    )
  }

  if (!hasRequiredCentreRole(membership, allowedRoles)) {
    return <Navigate to={getCentrePortalPath(membership.centre.slug, membership.role)} replace />
  }

  const centreStatus = membership.centre.status
  const canViewPending = allowPendingCentreForAdmin && centreStatus === 'pending_approval'
  if (centreStatus !== 'active' && !canViewPending) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100 px-4">
        <div className="card max-w-md w-full text-center p-8">
          <ShieldAlert size={40} className="text-brand-red mx-auto mb-3" />
          <h2 className="text-xl font-bold text-brand-dark mb-2">
            Centre {centreStatus === 'pending_approval' ? 'Pending Approval' : 'Unavailable'}
          </h2>
          <p className="text-sm text-brand-dark/70 mb-5">
            {centreStatus === 'pending_approval'
              ? `${membership.centre.name} is awaiting Shikkhangon Super Admin verification.`
              : `${membership.centre.name} is currently ${centreStatus}. Please contact Shikkhangon support.`}
          </p>
          <button onClick={() => signOut()} className="btn-outline w-full justify-center text-sm">
            Sign Out
          </button>
        </div>
      </div>
    )
  }

  return <Outlet />
}

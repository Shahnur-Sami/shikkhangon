import { useEffect } from 'react'
import { Navigate, Outlet, useParams } from 'react-router-dom'
import { AlertTriangle, ShieldAlert } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { evaluateCentreRouteAccess, ROUTES } from '../../lib/authRouting'
import type { CentreRole } from '../../types/database'
import LoadingSpinner from '../LoadingSpinner'

interface CentreRoleRouteProps {
  allowedRoles: CentreRole[]
  allowPendingCentreForAdmin?: boolean
}

/**
 * Shared route guard for centre-scoped portals (/c/:slug/admin | teacher | student).
 * Validates centre membership, role authorization, and centre active status BEFORE
 * synchronizing activeCentre, and keeps <Outlet /> unmounted until activeCentre and
 * activeMembership match the authorized :slug centre.
 */
export default function CentreRoleRoute({
  allowedRoles,
  allowPendingCentreForAdmin = false,
}: CentreRoleRouteProps) {
  const { slug } = useParams<{ slug: string }>()
  const {
    user,
    loading,
    profileLoading,
    memberships,
    activeCentre,
    activeMembership,
    selectCentreBySlug,
    signOut,
  } = useAuth()

  const routeState = evaluateCentreRouteAccess({
    loading,
    profileLoading,
    hasUser: Boolean(user),
    slug,
    memberships,
    activeCentre,
    activeMembership,
    allowedRoles,
    allowPendingCentreForAdmin,
  })

  useEffect(() => {
    if (routeState.status === 'syncing_context' && slug) {
      selectCentreBySlug(slug)
    }
  }, [routeState.status, slug, selectCentreBySlug])

  if (routeState.status === 'loading') return <LoadingSpinner />
  if (routeState.status === 'redirect_login') return <Navigate to={ROUTES.login} replace />
  if (routeState.status === 'redirect_select_centre') {
    return <Navigate to={ROUTES.selectCentre} replace />
  }

  if (routeState.status === 'blocked_suspended_membership') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100 px-4">
        <div className="card max-w-md w-full text-center p-8">
          <ShieldAlert size={40} className="text-brand-red mx-auto mb-3" />
          <h2 className="text-xl font-bold text-brand-dark mb-2">Membership Suspended</h2>
          <p className="text-sm text-brand-dark/70 mb-5">
            Your membership at <strong>{routeState.membership.centre.name}</strong> has been suspended. Please contact your centre administrator.
          </p>
          <button onClick={() => signOut()} className="btn-outline w-full justify-center text-sm">
            Sign Out
          </button>
        </div>
      </div>
    )
  }

  if (routeState.status === 'blocked_pending_membership') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100 px-4">
        <div className="card max-w-md w-full text-center p-8">
          <AlertTriangle size={40} className="text-amber-600 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-brand-dark mb-2">Membership Pending Approval</h2>
          <p className="text-sm text-brand-dark/70 mb-5">
            Your access request for <strong>{routeState.membership.centre.name}</strong> is awaiting approval from the centre administrator.
          </p>
          <button onClick={() => signOut()} className="btn-outline w-full justify-center text-sm">
            Sign Out
          </button>
        </div>
      </div>
    )
  }

  if (routeState.status === 'redirect_portal') {
    return <Navigate to={routeState.destination} replace />
  }

  if (routeState.status === 'blocked_centre_status') {
    const centreStatus = routeState.membership.centre.status
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100 px-4">
        <div className="card max-w-md w-full text-center p-8">
          <ShieldAlert size={40} className="text-brand-red mx-auto mb-3" />
          <h2 className="text-xl font-bold text-brand-dark mb-2">
            Centre {centreStatus === 'pending_approval' ? 'Pending Approval' : 'Unavailable'}
          </h2>
          <p className="text-sm text-brand-dark/70 mb-5">
            {centreStatus === 'pending_approval'
              ? `${routeState.membership.centre.name} is awaiting Shikkhangon Super Admin verification.`
              : `${routeState.membership.centre.name} is currently ${centreStatus}. Please contact Shikkhangon support.`}
          </p>
          <button onClick={() => signOut()} className="btn-outline w-full justify-center text-sm">
            Sign Out
          </button>
        </div>
      </div>
    )
  }

  if (routeState.status === 'syncing_context') {
    return <LoadingSpinner />
  }

  return <Outlet key={slug} />
}

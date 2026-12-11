import { Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Building2, LogOut, PlusCircle } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { BRAND } from '../config/brand'
import { getCentrePortalPath, ROUTES } from '../lib/authRouting'
import LoadingSpinner from '../components/LoadingSpinner'

export default function SelectCentrePage() {
  const { user, profile, memberships, loading, profileLoading, setActiveCentre, signOut } = useAuth()
  const navigate = useNavigate()

  if (loading || profileLoading) return <LoadingSpinner />
  if (!user) return <Navigate to={ROUTES.login} replace />
  if (profile?.platform_role === 'super_admin') {
    return <Navigate to={ROUTES.superAdminDashboard} replace />
  }
  if (memberships.length === 0) {
    return <Navigate to={ROUTES.onboarding} replace />
  }

  return (
    <div className="min-h-screen bg-cream-100 py-12 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-brand-dark">
              Select Coaching Centre · <span className="bengali">{BRAND.nameBn}</span>
            </h1>
            <p className="text-sm text-brand-dark/60 mt-1">
              Choose which coaching centre workspace you want to open.
            </p>
          </div>
          <button onClick={() => signOut()} className="btn-outline py-2 px-4 text-sm">
            <LogOut size={15} /> Sign Out
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          {memberships.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setActiveCentre(m.centre_id)
                navigate(getCentrePortalPath(m.centre.slug, m.role))
              }}
              className="card text-left hover:shadow-md hover:border-brand-red/40 transition-all flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-brand-red/10 text-brand-red flex items-center justify-center flex-shrink-0">
                  <Building2 size={20} />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-brand-dark truncate">{m.centre.name}</p>
                  <p className="text-xs text-brand-dark/60 mt-0.5">
                    Role: <span className="font-semibold">{m.role}</span> · Centre: {m.centre.status}
                  </p>
                </div>
              </div>
              <ArrowRight size={18} className="text-brand-red flex-shrink-0" />
            </button>
          ))}
        </div>

        <div className="mt-6">
          <button
            type="button"
            onClick={() => navigate(ROUTES.onboarding)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-brand-red hover:underline"
          >
            <PlusCircle size={16} /> Register or join another coaching centre
          </button>
        </div>
      </div>
    </div>
  )
}

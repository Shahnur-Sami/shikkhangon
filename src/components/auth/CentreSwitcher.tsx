import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, Check, ChevronDown, PlusCircle } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { getCentrePortalPath, ROUTES } from '../../lib/authRouting'
import type { CentreMembershipWithCentre } from '../../types/database'

const roleBadges: Record<string, string> = {
  centre_admin: 'Admin',
  teacher: 'Teacher',
  student: 'Student',
}

export default function CentreSwitcher() {
  const { memberships, activeMembership, setActiveCentre } = useAuth()
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()

  if (memberships.length === 0) return null

  const handleSelect = (membership: CentreMembershipWithCentre) => {
    setActiveCentre(membership.centre_id)
    setOpen(false)
    navigate(getCentrePortalPath(membership.centre.slug, membership.role))
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-cream-300 bg-white hover:bg-cream-50 text-sm font-medium text-brand-dark transition-colors"
      >
        <Building2 size={15} className="text-brand-red flex-shrink-0" />
        <span className="truncate max-w-[160px]">
          {activeMembership?.centre?.name || 'Select Centre'}
        </span>
        <ChevronDown size={14} className="text-brand-dark/50" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl border border-cream-200 shadow-xl z-40 py-1.5">
            <div className="px-3 py-1.5 text-xs font-semibold text-brand-dark/50 uppercase tracking-wider">
              Your Centres ({memberships.length})
            </div>
            <div className="max-h-64 overflow-y-auto">
              {memberships.map((m) => {
                const isSelected = m.centre_id === activeMembership?.centre_id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelect(m)}
                    className="w-full px-3 py-2 text-left hover:bg-cream-50 flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-brand-dark truncate">{m.centre.name}</p>
                      <p className="text-xs text-brand-dark/50">
                        {roleBadges[m.role] || m.role} · {m.centre.status}
                      </p>
                    </div>
                    {isSelected && <Check size={15} className="text-brand-red flex-shrink-0" />}
                  </button>
                )
              })}
            </div>
            <div className="border-t border-cream-200 mt-1 pt-1">
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  navigate(ROUTES.onboarding)
                }}
                className="w-full px-3 py-2 text-left text-xs font-semibold text-brand-red hover:bg-cream-50 flex items-center gap-2"
              >
                <PlusCircle size={14} />
                Register or Join Another Centre
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

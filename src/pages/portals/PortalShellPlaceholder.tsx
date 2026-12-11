import { LogOut } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { BRAND } from '../../config/brand'
import CentreSwitcher from '../../components/auth/CentreSwitcher'
import RoleBasedNavigation from '../../components/auth/RoleBasedNavigation'

interface PortalShellPlaceholderProps {
  scope: 'super_admin' | 'centre'
  title: string
}

/**
 * Phase 1 portal shell placeholder demonstrating role-based navigation,
 * tenant context switching, and Shikkhangon branding before Phase 2-4 UI pages.
 */
export default function PortalShellPlaceholder({ scope, title }: PortalShellPlaceholderProps) {
  const { profile, activeCentre, activeMembership, signOut } = useAuth()

  return (
    <div className="min-h-screen bg-cream-50 flex">
      <aside className="hidden md:flex flex-col w-64 bg-white border-r border-cream-200 p-4">
        <div className="pb-4 mb-4 border-b border-cream-200">
          <div className="font-bold text-brand-dark">
            {BRAND.nameEn} <span className="bengali text-brand-red">({BRAND.nameBn})</span>
          </div>
          <div className="text-xs text-brand-dark/60 mt-0.5">
            {scope === 'super_admin'
              ? BRAND.surfaces.superAdmin.labelEn
              : activeCentre?.name || 'Coaching Centre'}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          <RoleBasedNavigation
            scope={scope}
            platformRole={profile?.platform_role || 'user'}
            centreRole={activeMembership?.role}
            centreSlug={activeCentre?.slug}
            lang="en"
          />
        </div>

        <button
          onClick={() => signOut()}
          className="sidebar-link w-full text-red-600 hover:bg-red-50 mt-4"
        >
          <LogOut size={17} />
          <span>Sign Out</span>
        </button>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-cream-200 h-14 px-6 flex items-center justify-between">
          <h1 className="font-bold text-brand-dark">{title}</h1>
          <div className="flex items-center gap-3">
            {scope === 'centre' && <CentreSwitcher />}
            <span className="text-xs text-brand-dark/60 hidden sm:inline">
              {profile?.email}
            </span>
          </div>
        </header>

        <main className="p-6">
          <div className="card max-w-2xl">
            <h2 className="text-lg font-bold text-brand-dark mb-2">{title}</h2>
            <p className="text-sm text-brand-dark/70 mb-4">
              Phase 1 multi-tenant authentication, route guard, and role navigation foundation is active.
              Full portal modules will be implemented in Phases 2–5.
            </p>
            <div className="text-xs font-mono bg-cream-50 border border-cream-200 rounded-lg p-3 space-y-1">
              <div>Platform Role: {profile?.platform_role}</div>
              {activeCentre && <div>Active Centre: {activeCentre.name} ({activeCentre.slug})</div>}
              {activeMembership && (
                <div>
                  Membership Role: {activeMembership.role} ({activeMembership.status})
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

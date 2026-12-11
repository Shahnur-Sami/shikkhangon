import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ExternalLink, Globe, LogOut, Menu, Moon, Sun, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { BRAND } from '../../config/brand'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useLanguage } from '../../contexts/LanguageContext'
import CentreSwitcher from '../auth/CentreSwitcher'
import RoleBasedNavigation from '../auth/RoleBasedNavigation'

interface PortalShellProps {
  title: string
  subtitle?: string
  children: React.ReactNode
}

/**
 * Unified multi-tenant portal layout for Centre Admin, Teacher, and Student portals.
 * Applies centre branding accent color, EN/BN language switch, dark mode, and CentreSwitcher.
 */
export default function PortalShell({ title, subtitle, children }: PortalShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { profile, activeCentre, activeMembership, signOut } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { lang, toggleLang, t } = useLanguage()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    try {
      await signOut()
      toast.success(t('Signed out', 'সাইন আউট সফল'))
      navigate('/')
    } catch {
      toast.error('Unable to sign out')
    }
  }

  const brandColor = activeCentre?.brand_color || '#C83B22'
  const roleLabel =
    activeMembership?.role === 'centre_admin'
      ? t('Centre Admin', 'সেন্টার অ্যাডমিন')
      : activeMembership?.role === 'teacher'
      ? t('Teacher Portal', 'শিক্ষক পোর্টাল')
      : t('Student Portal', 'শিক্ষার্থী পোর্টাল')

  const SidebarBody = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-cream-200 dark:border-zinc-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-9 h-9 rounded-xl text-white flex items-center justify-center font-bold flex-shrink-0"
            style={{ backgroundColor: brandColor }}
          >
            {activeCentre?.name?.charAt(0).toUpperCase() || 'S'}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm truncate text-brand-dark dark:text-white">
              {activeCentre?.name || BRAND.nameEn}
            </div>
            <div className="text-[11px] text-brand-dark/55 dark:text-zinc-400 truncate">
              {roleLabel}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 rounded"
          aria-label="Close sidebar"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex-1 p-3 overflow-y-auto">
        <RoleBasedNavigation
          scope="centre"
          platformRole={profile?.platform_role || 'user'}
          centreRole={activeMembership?.role}
          centreSlug={activeCentre?.slug}
          lang={lang}
          onNavigate={() => setSidebarOpen(false)}
        />
      </div>

      <div className="p-3 border-t border-cream-200 dark:border-zinc-800 space-y-1">
        {activeCentre?.slug && (
          <Link
            to={`/c/${activeCentre.slug}`}
            className="sidebar-link text-xs"
          >
            <ExternalLink size={15} />
            <span>{t('Public Microsite', 'পাবলিক পেজ')}</span>
          </Link>
        )}
        <div className="px-3 py-1 text-[11px] text-brand-dark/45 dark:text-zinc-500 truncate">
          {BRAND.surfaces.centreAdmin.poweredByEn} ({BRAND.nameBn})
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="sidebar-link w-full text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <LogOut size={16} />
          <span>{t('Sign Out', 'সাইন আউট')}</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-cream-50 dark:bg-zinc-950 text-brand-dark dark:text-zinc-100 flex">
      <aside className="hidden lg:flex flex-col w-64 bg-white dark:bg-zinc-900 border-r border-cream-200 dark:border-zinc-800 fixed h-full z-20">
        <SidebarBody />
      </aside>

      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-64 bg-white dark:bg-zinc-900 z-50 shadow-xl">
            <SidebarBody />
          </div>
        </div>
      )}

      <div className="flex-1 lg:ml-64 flex flex-col min-w-0">
        <header className="bg-white dark:bg-zinc-900 border-b border-cream-200 dark:border-zinc-800 h-14 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-cream-100 dark:hover:bg-zinc-800"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <h1 className={`font-bold text-base truncate ${lang === 'bn' ? 'bengali' : ''}`}>{title}</h1>
              {subtitle && <p className="text-[11px] text-brand-dark/55 dark:text-zinc-400 truncate hidden sm:block">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <CentreSwitcher />
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-cream-300 dark:border-zinc-700 text-xs font-semibold"
              aria-label="Toggle language"
            >
              <Globe size={13} /> {lang === 'en' ? 'বাং' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 rounded-lg border border-cream-300 dark:border-zinc-700"
              aria-label="Toggle dark mode"
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}

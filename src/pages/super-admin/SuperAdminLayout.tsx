import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  Activity,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Globe,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Settings,
  Sun,
  X,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { BRAND } from '../../config/brand'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useLanguage } from '../../contexts/LanguageContext'

interface SuperAdminLayoutProps {
  title: string
  children: React.ReactNode
}

export default function SuperAdminLayout({ title, children }: SuperAdminLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { profile, signOut } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { lang, toggleLang, t } = useLanguage()
  const navigate = useNavigate()

  const navItems = [
    { to: '/super-admin/dashboard', icon: LayoutDashboard, label: t('Overview', 'ওভারভিউ') },
    { to: '/super-admin/centres', icon: Building2, label: t('All Centres', 'সকল সেন্টার') },
    { to: '/super-admin/approvals', icon: Clock, label: t('Pending Approvals', 'অনুমোদন অপেক্ষায়') },
    { to: '/super-admin/active-centres', icon: CheckCircle2, label: t('Active Centres', 'সক্রিয় সেন্টার') },
    { to: '/super-admin/suspended-centres', icon: Ban, label: t('Suspended Centres', 'স্থগিত সেন্টার') },
    { to: '/super-admin/plans', icon: Layers, label: t('Subscription Plans', 'সাবস্ক্রিপশন প্ল্যান') },
    { to: '/super-admin/subscriptions', icon: CreditCard, label: t('Subscriptions', 'সাবস্ক্রিপশন') },
    { to: '/super-admin/payments', icon: Receipt, label: t('Payments (Read-Only)', 'পেমেন্ট (রিড-অনলি)') },
    { to: '/super-admin/audit-logs', icon: Activity, label: t('Audit Logs', 'অডিট লগ') },
    { to: '/super-admin/settings', icon: Settings, label: t('Platform Settings', 'প্ল্যাটফর্ম সেটিংস') },
  ]

  const handleSignOut = async () => {
    try {
      await signOut()
      toast.success(t('Signed out', 'সাইন আউট সফল'))
      navigate('/')
    } catch {
      toast.error('Unable to sign out')
    }
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-5 border-b border-cream-200 dark:border-zinc-800 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-brand-red text-white flex items-center justify-center font-bold">
            S
          </div>
          <div>
            <div className="font-bold text-sm text-brand-dark dark:text-white">
              {BRAND.nameEn} <span className="bengali text-brand-red">{BRAND.nameBn}</span>
            </div>
            <div className="text-[11px] text-brand-dark/55 dark:text-zinc-400">
              {BRAND.surfaces.superAdmin.labelEn}
            </div>
          </div>
        </Link>
        <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1 rounded">
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `sidebar-link text-sm ${lang === 'bn' ? 'bengali' : ''} ${isActive ? 'active' : ''}`
            }
          >
            <item.icon size={17} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-3 border-t border-cream-200 dark:border-zinc-800 space-y-1">
        <div className="px-3 py-2 text-xs text-brand-dark/55 dark:text-zinc-400 truncate">
          {profile?.email}
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="sidebar-link w-full text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
        >
          <LogOut size={17} />
          <span>{t('Sign Out', 'সাইন আউট')}</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-cream-50 dark:bg-zinc-950 text-brand-dark dark:text-zinc-100 flex">
      <aside className="hidden lg:flex flex-col w-64 bg-white dark:bg-zinc-900 border-r border-cream-200 dark:border-zinc-800 fixed h-full z-20">
        <SidebarContent />
      </aside>

      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/50" onClick={() => setSidebarOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-64 bg-white dark:bg-zinc-900 z-50 shadow-xl">
            <SidebarContent />
          </div>
        </div>
      )}

      <div className="flex-1 lg:ml-64 flex flex-col min-w-0">
        <header className="bg-white dark:bg-zinc-900 border-b border-cream-200 dark:border-zinc-800 h-14 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-cream-100 dark:hover:bg-zinc-800"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <h1 className={`font-bold text-base ${lang === 'bn' ? 'bengali' : ''}`}>{title}</h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-cream-300 dark:border-zinc-700 text-xs font-semibold"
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

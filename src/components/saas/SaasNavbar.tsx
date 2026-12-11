import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Globe, Menu, Moon, Sun, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { BRAND } from '../../config/brand'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { resolvePostLoginPath } from '../../lib/authRouting'

export default function SaasNavbar() {
  const [open, setOpen] = useState(false)
  const { user, profile, memberships, signOut } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { lang, toggleLang, t } = useLanguage()
  const navigate = useNavigate()

  const dashboardPath = resolvePostLoginPath(profile, memberships, { preferLastCentre: true })

  const handleSignOut = async () => {
    try {
      await signOut()
      toast.success(t('Signed out', 'সাইন আউট সফল হয়েছে'))
      navigate('/')
    } catch {
      toast.error(t('Could not sign out', 'সাইন আউট করতে সমস্যা হয়েছে'))
    }
  }

  const navItems = [
    { to: '/#features', label: t('Features', 'বৈশিষ্ট্য'), isAnchor: true },
    { to: '/pricing', label: t('Pricing', 'প্যাকেজ ও মূল্য'), isAnchor: false },
    { to: '/#how-it-works', label: t('How It Works', 'যেভাবে কাজ করে'), isAnchor: true },
    { to: '/#faq', label: t('FAQ', 'প্রশ্নোত্তর'), isAnchor: true },
    { to: '/#support', label: t('Support', 'সহায়তা'), isAnchor: true },
  ]

  return (
    <header className="sticky top-0 z-50 bg-white/95 dark:bg-zinc-950/95 backdrop-blur border-b border-cream-200 dark:border-zinc-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-3 flex-shrink-0">
          <div className="w-9 h-9 rounded-xl bg-brand-dark dark:bg-brand-red flex items-center justify-center shadow-sm">
            <span className="text-white font-bold text-lg">S</span>
          </div>
          <div>
            <div className="font-bold text-brand-dark dark:text-white leading-tight flex items-center gap-1.5">
              <span>{BRAND.nameEn}</span>
              <span className="bengali text-brand-red text-sm font-semibold">{BRAND.nameBn}</span>
            </div>
            <div className="text-[11px] text-brand-dark/55 dark:text-zinc-400 hidden sm:block">
              {t('Coaching Management SaaS', 'কোচিং সেন্টার ম্যানেজমেন্ট প্ল্যাটফর্ম')}
            </div>
          </div>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden lg:flex items-center gap-1">
          {navItems.map((item) =>
            item.isAnchor ? (
              <a
                key={item.to}
                href={item.to}
                className={`px-3 py-2 rounded-lg text-sm font-medium text-brand-dark/80 dark:text-zinc-300 hover:text-brand-red hover:bg-cream-100 dark:hover:bg-zinc-900 transition-colors ${
                  lang === 'bn' ? 'bengali' : ''
                }`}
              >
                {item.label}
              </a>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    lang === 'bn' ? 'bengali' : ''
                  } ${
                    isActive
                      ? 'text-brand-red bg-cream-100 dark:bg-zinc-900'
                      : 'text-brand-dark/80 dark:text-zinc-300 hover:text-brand-red hover:bg-cream-100 dark:hover:bg-zinc-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            )
          )}
        </nav>

        {/* Controls & Auth */}
        <div className="hidden lg:flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-cream-300 dark:border-zinc-700 text-xs font-semibold text-brand-dark dark:text-zinc-200 hover:bg-cream-100 dark:hover:bg-zinc-900"
            aria-label="Toggle language"
          >
            <Globe size={14} />
            <span>{lang === 'en' ? 'বাংলা' : 'EN'}</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-cream-300 dark:border-zinc-700 text-brand-dark dark:text-zinc-200 hover:bg-cream-100 dark:hover:bg-zinc-900"
            aria-label="Toggle dark mode"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          {user ? (
            <>
              <Link to={dashboardPath} className="btn-outline py-2 px-4 text-sm">
                {t('Open Portal', 'পোর্টাল খুলুন')}
              </Link>
              <button type="button" onClick={handleSignOut} className="btn-primary py-2 px-4 text-sm">
                {t('Sign Out', 'সাইন আউট')}
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-outline py-2 px-4 text-sm">
                {t('Login', 'লগইন')}
              </Link>
              <Link to="/register-centre" className="btn-primary py-2 px-4 text-sm">
                {t('Register Centre', 'সেন্টার নিবন্ধন')}
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <div className="flex lg:hidden items-center gap-2">
          <button
            type="button"
            onClick={toggleLang}
            className="px-2 py-1.5 rounded-lg border border-cream-300 dark:border-zinc-700 text-xs font-semibold text-brand-dark dark:text-zinc-200"
          >
            {lang === 'en' ? 'বাং' : 'EN'}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-cream-300 dark:border-zinc-700 text-brand-dark dark:text-zinc-200"
            aria-label="Toggle dark mode"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="p-2 rounded-lg text-brand-dark dark:text-zinc-200 hover:bg-cream-100 dark:hover:bg-zinc-900"
            aria-label="Toggle menu"
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {open && (
        <div className="lg:hidden border-t border-cream-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-4 space-y-2">
          {navItems.map((item) =>
            item.isAnchor ? (
              <a
                key={item.to}
                href={item.to}
                onClick={() => setOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-brand-dark dark:text-zinc-200 hover:bg-cream-100 dark:hover:bg-zinc-900"
              >
                {item.label}
              </a>
            ) : (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className="block px-3 py-2 rounded-lg text-sm font-medium text-brand-dark dark:text-zinc-200 hover:bg-cream-100 dark:hover:bg-zinc-900"
              >
                {item.label}
              </Link>
            )
          )}
          <div className="pt-3 border-t border-cream-200 dark:border-zinc-800 grid grid-cols-2 gap-2">
            {user ? (
              <>
                <Link to={dashboardPath} onClick={() => setOpen(false)} className="btn-outline py-2 text-sm text-center">
                  {t('Portal', 'পোর্টাল')}
                </Link>
                <button onClick={() => { handleSignOut(); setOpen(false) }} className="btn-primary py-2 text-sm">
                  {t('Sign Out', 'সাইন আউট')}
                </button>
              </>
            ) : (
              <>
                <Link to="/login" onClick={() => setOpen(false)} className="btn-outline py-2 text-sm text-center">
                  {t('Login', 'লগইন')}
                </Link>
                <Link to="/register-centre" onClick={() => setOpen(false)} className="btn-primary py-2 text-sm text-center">
                  {t('Register', 'নিবন্ধন')}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

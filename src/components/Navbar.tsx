import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Menu, X, Phone } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { resolvePostLoginPath } from '../lib/authRouting'
import toast from 'react-hot-toast'

const navLinks = [
  { to: '/', label: 'হোম', labelEn: 'Home' },
  { to: '/about', label: 'আমাদের সম্পর্কে', labelEn: 'About' },
  { to: '/subjects', label: 'বিষয়সমূহ', labelEn: 'Subjects' },
  { to: '/teachers', label: 'শিক্ষকমণ্ডলী', labelEn: 'Teachers' },
  { to: '/admission', label: 'ভর্তি', labelEn: 'Admission' },
  { to: '/contact', label: 'যোগাযোগ', labelEn: 'Contact' },
]

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false)
  const { user, profile, memberships, signOut } = useAuth()
  const navigate = useNavigate()
  const dashboardPath = resolvePostLoginPath(profile, memberships, { preferLastCentre: true })

  const handleSignOut = async () => {
    try {
      await signOut()
      toast.success('সাইন আউট সফল হয়েছে')
      navigate('/')
    } catch {
      toast.error('সাইন আউট করতে সমস্যা হয়েছে')
    }
  }

  return (
    <nav className="bg-white border-b border-cream-200 sticky top-0 z-50 shadow-sm">
      {/* Top bar */}
      <div className="bg-brand-dark text-cream-100 py-1.5 px-4 text-xs flex justify-between items-center">
        <span className="bengali hidden sm:block">বিজিসির দক্ষিণ গেইটের বিপরীত পাশে</span>
        <div className="flex items-center gap-4 ml-auto">
          <a href="tel:01979615751" className="flex items-center gap-1 hover:text-brand-red transition-colors">
            <Phone size={11} />
            <span>01979-615751</span>
          </a>
          <a href="tel:01894344685" className="flex items-center gap-1 hover:text-brand-red transition-colors">
            <Phone size={11} />
            <span>01894-344685</span>
          </a>
        </div>
      </div>

      {/* Main navbar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-3">
            <div className="w-9 h-9 bg-brand-red rounded-lg flex items-center justify-center shadow-sm">
              <span className="text-white font-bold text-lg" style={{ fontFamily: 'serif' }}>V</span>
            </div>
            <div>
              <div className="text-brand-dark font-bold text-lg leading-tight tracking-tight">Vector Academy</div>
              <div className="text-brand-red text-xs font-medium italic">A Direction to Excellence</div>
            </div>
          </Link>

          {/* Desktop nav */}
          <div className="hidden lg:flex items-center gap-1">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-lg text-sm font-medium transition-all duration-200 bengali ${
                    isActive
                      ? 'text-brand-red bg-cream-100'
                      : 'text-brand-dark hover:text-brand-red hover:bg-cream-100'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>

          {/* Auth buttons */}
          <div className="hidden lg:flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-3">
                <Link
                  to={dashboardPath}
                  className="btn-outline text-sm py-2 px-4"
                >
                  {profile?.full_name?.split(' ')[0] || 'Dashboard'}
                </Link>
                <button onClick={handleSignOut} className="btn-primary text-sm py-2 px-4">
                  সাইন আউট
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Link to="/login" className="btn-outline text-sm py-2 px-4">
                  <span className="bengali">লগইন</span>
                </Link>
                <Link to="/admission" className="btn-primary text-sm py-2 px-4">
                  <span className="bengali">ভর্তি হোন</span>
                </Link>
              </div>
            )}
          </div>

          {/* Mobile menu button */}
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="lg:hidden p-2 rounded-lg text-brand-dark hover:bg-cream-100 transition-colors"
          >
            {isOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {isOpen && (
        <div className="lg:hidden border-t border-cream-200 bg-white">
          <div className="px-4 py-3 space-y-1">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === '/'}
                onClick={() => setIsOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 rounded-lg text-sm font-medium transition-all bengali ${
                    isActive
                      ? 'text-brand-red bg-cream-100'
                      : 'text-brand-dark hover:text-brand-red hover:bg-cream-100'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
            <div className="pt-2 border-t border-cream-200 space-y-2">
              {user ? (
                <>
                  <Link
                    to={dashboardPath}
                    onClick={() => setIsOpen(false)}
                    className="btn-outline w-full text-sm"
                  >
                    ড্যাশবোর্ড
                  </Link>
                  <button onClick={() => { handleSignOut(); setIsOpen(false) }} className="btn-primary w-full text-sm">
                    সাইন আউট
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={() => setIsOpen(false)} className="btn-outline w-full text-sm">
                    <span className="bengali">লগইন</span>
                  </Link>
                  <Link to="/admission" onClick={() => setIsOpen(false)} className="btn-primary w-full text-sm">
                    <span className="bengali">ভর্তি হোন</span>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  )
}

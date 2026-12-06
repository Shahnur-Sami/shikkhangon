import { useState } from 'react'
import { NavLink, Link, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, BookOpen, Bell, FileText, User, MessageSquare,
  Users, Menu, LogOut, ChevronRight
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import toast from 'react-hot-toast'

const navItems = [
  { to: '/student/dashboard', icon: LayoutDashboard, label: 'ড্যাশবোর্ড', labelEn: 'Dashboard' },
  { to: '/student/materials', icon: BookOpen, label: 'স্টাডি ম্যাটেরিয়াল', labelEn: 'Materials' },
  { to: '/student/notices', icon: Bell, label: 'নোটিশ বোর্ড', labelEn: 'Notices' },
  { to: '/student/assignments', icon: FileText, label: 'অ্যাসাইনমেন্ট', labelEn: 'Assignments' },
  { to: '/student/teachers', icon: Users, label: 'শিক্ষকমণ্ডলী', labelEn: 'Teachers' },
  { to: '/student/feedback', icon: MessageSquare, label: 'ফিডব্যাক', labelEn: 'Feedback' },
  { to: '/student/profile', icon: User, label: 'প্রোফাইল', labelEn: 'Profile' },
]

interface StudentLayoutProps {
  children: React.ReactNode
  title: string
  titleEn?: string
}

export default function StudentLayout({ children, title, titleEn }: StudentLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    try {
      await signOut()
      toast.success('সাইন আউট সফল')
      navigate('/')
    } catch {
      toast.error('সাইন আউট করতে সমস্যা হয়েছে')
    }
  }

  const Sidebar = () => (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="p-5 border-b border-cream-200">
        <Link to="/" className="flex items-center gap-3">
          <div className="w-9 h-9 bg-brand-red rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-lg" style={{ fontFamily: 'serif' }}>V</span>
          </div>
          <div>
            <div className="font-bold text-brand-dark text-sm">Vector Academy</div>
            <div className="text-brand-red text-xs italic">A Direction to Excellence</div>
          </div>
        </Link>
      </div>

      {/* Student info */}
      <div className="p-4 border-b border-cream-200">
        <div className="flex items-center gap-3">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={profile.full_name || 'Student'}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-cream-200 flex-shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-brand-red/10 flex items-center justify-center text-brand-red font-bold flex-shrink-0">
              {profile?.full_name?.charAt(0) || 'S'}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-brand-dark text-sm truncate">{profile?.full_name || 'Student'}</p>
            {profile?.student_id && (
              <p className="text-brand-red text-xs font-mono">{profile.student_id}</p>
            )}
            <span className={`text-xs ${
              profile?.account_status === 'active' ? 'text-green-600' :
              profile?.account_status === 'pending' ? 'text-amber-600' : 'text-red-600'
            }`}>
              ● {profile?.account_status === 'active' ? 'Active' : profile?.account_status === 'pending' ? 'Pending' : 'Suspended'}
            </span>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) =>
              `sidebar-link ${isActive ? 'active' : ''}`
            }
          >
            <item.icon size={18} />
            <span className="bengali">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      {/* Bottom */}
      <div className="p-3 border-t border-cream-200 space-y-1">
        <Link to="/" className="sidebar-link">
          <ChevronRight size={16} className="rotate-180" />
          <span className="bengali text-sm">পাবলিক সাইট</span>
        </Link>
        <button onClick={handleSignOut} className="sidebar-link w-full text-red-500 hover:bg-red-50 hover:text-red-600">
          <LogOut size={18} />
          <span className="bengali">সাইন আউট</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-cream-50 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col w-60 bg-white border-r border-cream-200 fixed h-full z-20">
        <Sidebar />
      </aside>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-brand-dark/50" onClick={() => setSidebarOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-64 bg-white z-50 shadow-xl">
            <Sidebar />
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 lg:ml-60 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="bg-white border-b border-cream-200 h-14 flex items-center justify-between px-4 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-cream-100 transition-colors"
              aria-label="Open menu"
            >
              <Menu size={20} className="text-brand-dark" />
            </button>
            <div>
              <h1 className="bengali font-bold text-brand-dark">{title}</h1>
              {titleEn && <p className="text-xs text-brand-dark/50">{titleEn}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-brand-dark/60 hidden sm:block font-mono">{profile?.student_id || ''}</span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  )
}

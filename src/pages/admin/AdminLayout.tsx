import { useState } from 'react'
import { NavLink, Link, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Users, BookOpen, Bell, FileText, User, MessageSquare,
  Settings, Menu, LogOut, ChevronRight, ClipboardList, CheckSquare
} from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import toast from 'react-hot-toast'

const navItems = [
  { to: '/admin/dashboard', icon: LayoutDashboard, label: 'ড্যাশবোর্ড' },
  { to: '/admin/students', icon: Users, label: 'শিক্ষার্থী ব্যবস্থাপনা' },
  { to: '/admin/teachers', icon: User, label: 'শিক্ষক ব্যবস্থাপনা' },
  { to: '/admin/notices', icon: Bell, label: 'নোটিশ ব্যবস্থাপনা' },
  { to: '/admin/materials', icon: BookOpen, label: 'স্টাডি ম্যাটেরিয়াল' },
  { to: '/admin/assignments', icon: FileText, label: 'অ্যাসাইনমেন্ট' },
  { to: '/admin/submissions', icon: CheckSquare, label: 'জমাকৃত অ্যাসাইনমেন্ট' },
  { to: '/admin/feedback', icon: MessageSquare, label: 'ফিডব্যাক' },
  { to: '/admin/inquiries', icon: ClipboardList, label: 'ভর্তি আবেদন' },
  { to: '/admin/settings', icon: Settings, label: 'সেটিংস' },
]

interface AdminLayoutProps {
  children: React.ReactNode
  title: string
}

export default function AdminLayout({ children, title }: AdminLayoutProps) {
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
      <div className="p-5 border-b border-cream-200">
        <Link to="/" className="flex items-center gap-3">
          <div className="w-9 h-9 bg-brand-red rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-lg" style={{ fontFamily: 'serif' }}>V</span>
          </div>
          <div>
            <div className="font-bold text-brand-dark text-sm">Vector Academy</div>
            <div className="text-brand-red text-xs">Admin Panel</div>
          </div>
        </Link>
      </div>

      <div className="p-4 border-b border-cream-200">
        <div className="flex items-center gap-3">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={profile.full_name || 'Admin'}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover flex-shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-brand-red text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
              {profile?.full_name?.charAt(0) || 'A'}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-semibold text-brand-dark text-sm truncate">{profile?.full_name || 'Admin'}</p>
            <p className="text-xs text-brand-red font-semibold">Administrator</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setSidebarOpen(false)}
            className={({ isActive }) => `sidebar-link bengali ${isActive ? 'active' : ''}`}
          >
            <item.icon size={18} />
            {item.label}
          </NavLink>
        ))}
      </nav>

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
      <aside className="hidden lg:flex flex-col w-64 bg-white border-r border-cream-200 fixed h-full z-20">
        <Sidebar />
      </aside>

      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-brand-dark/50" onClick={() => setSidebarOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-64 bg-white z-50 shadow-xl">
            <Sidebar />
          </div>
        </div>
      )}

      <div className="flex-1 lg:ml-64 flex flex-col min-w-0">
        <header className="bg-white border-b border-cream-200 h-14 flex items-center justify-between px-4 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-cream-100"
              aria-label="Open admin menu"
            >
              <Menu size={20} className="text-brand-dark" />
            </button>
            <h1 className="bengali font-bold text-brand-dark">{title}</h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-brand-red font-semibold hidden sm:block">Administrator</span>
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}

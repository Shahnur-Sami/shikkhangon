import { NavLink } from 'react-router-dom'
import {
  Bell,
  BookOpen,
  Building2,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Layers,
  LifeBuoy,
  Palette,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCircle,
  UserPlus,
  Users,
  Award,
  type LucideIcon,
} from 'lucide-react'
import type { CentreRole, PlatformRole } from '../../types/database'

export interface NavItem {
  to: string
  labelEn: string
  labelBn: string
  icon: LucideIcon
  end?: boolean
}

export function getNavigationItems(params: {
  platformRole: PlatformRole
  centreRole?: CentreRole
  centreSlug?: string
  scope: 'super_admin' | 'centre'
}): NavItem[] {
  if (params.scope === 'super_admin' && params.platformRole === 'super_admin') {
    return [
      { to: '/super-admin/dashboard', labelEn: 'Platform Overview', labelBn: 'প্ল্যাটফর্ম ওভারভিউ', icon: LayoutDashboard, end: true },
      { to: '/super-admin/centres', labelEn: 'Coaching Centres', labelBn: 'কোচিং সেন্টার', icon: Building2 },
      { to: '/super-admin/plans', labelEn: 'Subscription Plans', labelBn: 'সাবস্ক্রিপশন প্ল্যান', icon: CreditCard },
      { to: '/super-admin/payments', labelEn: 'Payment Verification', labelBn: 'পেমেন্ট যাচাই', icon: ShieldCheck },
      { to: '/super-admin/support', labelEn: 'Support Requests', labelBn: 'সাপোর্ট অনুরোধ', icon: LifeBuoy },
      { to: '/super-admin/settings', labelEn: 'Platform Settings', labelBn: 'প্ল্যাটফর্ম সেটিংস', icon: Settings },
    ]
  }

  const slug = params.centreSlug || ''
  if (!slug) return []

  if (params.centreRole === 'centre_admin') {
    return [
      { to: `/c/${slug}/admin`, labelEn: 'Dashboard', labelBn: 'ড্যাশবোর্ড', icon: LayoutDashboard, end: true },
      { to: `/c/${slug}/admin/students`, labelEn: 'Students', labelBn: 'শিক্ষার্থী', icon: Users },
      { to: `/c/${slug}/admin/teachers`, labelEn: 'Teachers & Assign', labelBn: 'শিক্ষক ও দায়িত্ব', icon: GraduationCap },
      { to: `/c/${slug}/admin/classes`, labelEn: 'Classes & Batches', labelBn: 'শ্রেণী ও ব্যাচ', icon: Layers },
      { to: `/c/${slug}/admin/subjects`, labelEn: 'Subjects', labelBn: 'বিষয়সমূহ', icon: BookOpen },
      { to: `/c/${slug}/admin/enrollments`, labelEn: 'Enrollments', labelBn: 'ভর্তি ও এনরোলমেন্ট', icon: UserCheck },
      { to: `/c/${slug}/admin/materials`, labelEn: 'Study Materials', labelBn: 'স্টাডি ম্যাটেরিয়াল', icon: BookOpen },
      { to: `/c/${slug}/admin/notices`, labelEn: 'Notices', labelBn: 'নোটিশ', icon: Bell },
      { to: `/c/${slug}/admin/assignments`, labelEn: 'Assignments', labelBn: 'অ্যাসাইনমেন্ট', icon: FileText },
      { to: `/c/${slug}/admin/attendance`, labelEn: 'Attendance', labelBn: 'উপস্থিতি', icon: CalendarCheck },
      { to: `/c/${slug}/admin/inquiries`, labelEn: 'Inquiries', labelBn: 'ভর্তি আবেদন', icon: ClipboardList },
      { to: `/c/${slug}/admin/join-requests`, labelEn: 'Join Requests', labelBn: 'জয়েন আবেদন', icon: UserPlus },
      { to: `/c/${slug}/admin/settings`, labelEn: 'Branding & Settings', labelBn: 'ব্র্যান্ডিং ও সেটিংস', icon: Palette },
    ]
  }

  if (params.centreRole === 'teacher') {
    return [
      { to: `/c/${slug}/teacher`, labelEn: 'Dashboard', labelBn: 'ড্যাশবোর্ড', icon: LayoutDashboard, end: true },
      { to: `/c/${slug}/teacher/classes`, labelEn: 'Assigned Classes', labelBn: 'নির্ধারিত ক্লাস', icon: Layers },
      { to: `/c/${slug}/teacher/materials`, labelEn: 'Study Materials', labelBn: 'স্টাডি ম্যাটেরিয়াল', icon: BookOpen },
      { to: `/c/${slug}/teacher/assignments`, labelEn: 'Assignments', labelBn: 'অ্যাসাইনমেন্ট', icon: FileText },
      { to: `/c/${slug}/teacher/attendance`, labelEn: 'Attendance', labelBn: 'উপস্থিতি', icon: CalendarCheck },
      { to: `/c/${slug}/teacher/notices`, labelEn: 'Notices', labelBn: 'নোটিশ', icon: Bell },
    ]
  }

  if (params.centreRole === 'student') {
    return [
      { to: `/c/${slug}/student`, labelEn: 'Dashboard', labelBn: 'ড্যাশবোর্ড', icon: LayoutDashboard, end: true },
      { to: `/c/${slug}/student/classes`, labelEn: 'Classes & Subjects', labelBn: 'ক্লাস ও বিষয়', icon: Layers },
      { to: `/c/${slug}/student/materials`, labelEn: 'Study Materials', labelBn: 'স্টাডি ম্যাটেরিয়াল', icon: BookOpen },
      { to: `/c/${slug}/student/assignments`, labelEn: 'Assignments', labelBn: 'অ্যাসাইনমেন্ট', icon: FileText },
      { to: `/c/${slug}/student/attendance`, labelEn: 'Attendance', labelBn: 'উপস্থিতি', icon: CalendarCheck },
      { to: `/c/${slug}/student/notices`, labelEn: 'Notices', labelBn: 'নোটিশ', icon: Bell },
      { to: `/c/${slug}/student/exams`, labelEn: 'Exams & Results', labelBn: 'পরীক্ষা ও ফলাফল', icon: Award },
      { to: `/c/${slug}/student/profile`, labelEn: 'My Profile', labelBn: 'প্রোফাইল', icon: UserCircle },
    ]
  }

  return []
}

interface RoleBasedNavigationProps {
  scope: 'super_admin' | 'centre'
  platformRole: PlatformRole
  centreRole?: CentreRole
  centreSlug?: string
  lang?: 'bn' | 'en'
  onNavigate?: () => void
}

export default function RoleBasedNavigation({
  scope,
  platformRole,
  centreRole,
  centreSlug,
  lang = 'en',
  onNavigate,
}: RoleBasedNavigationProps) {
  const items = getNavigationItems({ scope, platformRole, centreRole, centreSlug })

  return (
    <nav className="space-y-1">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) => `sidebar-link text-sm ${isActive ? 'active' : ''}`}
        >
          <item.icon size={17} />
          <span className={lang === 'bn' ? 'bengali' : ''}>
            {lang === 'bn' ? item.labelBn : item.labelEn}
          </span>
        </NavLink>
      ))}
    </nav>
  )
}

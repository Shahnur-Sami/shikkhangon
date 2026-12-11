import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { LanguageProvider } from './contexts/LanguageContext'

// Public SaaS & Auth pages
import HomePage from './pages/HomePage'
import PricingPage from './pages/PricingPage'
import RegisterCentrePage from './pages/RegisterCentrePage'
import AboutPage from './pages/AboutPage'
import SubjectsPage from './pages/SubjectsPage'
import TeachersPage from './pages/TeachersPage'
import AdmissionPage from './pages/AdmissionPage'
import ContactPage from './pages/ContactPage'
import LoginPage from './pages/LoginPage'
import AuthCallbackPage from './pages/AuthCallbackPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import OnboardingPage from './pages/OnboardingPage'
import SelectCentrePage from './pages/SelectCentrePage'
import CentreMicrositePage from './pages/public/CentreMicrositePage'

// Super Admin Console
import SuperAdminDashboard from './pages/super-admin/SuperAdminDashboard'
import SuperAdminCentres from './pages/super-admin/SuperAdminCentres'
import SuperAdminPlans from './pages/super-admin/SuperAdminPlans'
import SuperAdminSubscriptions from './pages/super-admin/SuperAdminSubscriptions'
import SuperAdminPayments from './pages/super-admin/SuperAdminPayments'
import SuperAdminAuditLogs from './pages/super-admin/SuperAdminAuditLogs'
import SuperAdminSettings from './pages/super-admin/SuperAdminSettings'

// Phase 3 Multi-Tenant Centre Portals
import CentreOnboardingView from './pages/centre/CentreOnboardingView'
import PortalWorkspacePage from './pages/centre/PortalWorkspacePage'
import CentreAdminDashboard from './pages/centre/admin/CentreAdminDashboard'
import CentreAdminStudents from './pages/centre/admin/CentreAdminStudents'
import CentreAdminTeachers from './pages/centre/admin/CentreAdminTeachers'
import CentreAdminClasses from './pages/centre/admin/CentreAdminClasses'
import CentreAdminSubjects from './pages/centre/admin/CentreAdminSubjects'
import CentreAdminEnrollments from './pages/centre/admin/CentreAdminEnrollments'
import CentreAdminInquiries from './pages/centre/admin/CentreAdminInquiries'
import CentreAdminSettings from './pages/centre/admin/CentreAdminSettings'
import TeacherDashboard from './pages/centre/teacher/TeacherDashboard'
import TeacherClassesAndStudents from './pages/centre/teacher/TeacherClassesAndStudents'
import StudentPortalDashboard from './pages/centre/student/StudentPortalDashboard'
import StudentClassesAndSubjects from './pages/centre/student/StudentClassesAndSubjects'
import StudentPortalProfile from './pages/centre/student/StudentPortalProfile'
import StudentExamsPlaceholder from './pages/centre/student/StudentExamsPlaceholder'

// Phase 1 Multi-Tenant Auth & Role Guards
import MultiTenantProtectedRoute from './components/auth/ProtectedRoute'
import LegacyPortalRedirect from './components/auth/LegacyPortalRedirect'
import SuperAdminRoute from './components/auth/SuperAdminRoute'
import CentreAdminRoute from './components/auth/CentreAdminRoute'
import TeacherRoute from './components/auth/TeacherRoute'
import StudentRoute from './components/auth/StudentRoute'

function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <BrowserRouter>
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 4000,
                style: {
                  background: '#151518',
                  color: '#F2EEE3',
                  borderRadius: '10px',
                  fontSize: '14px',
                },
                success: { iconTheme: { primary: '#22c55e', secondary: '#151518' } },
                error: { iconTheme: { primary: '#C83B22', secondary: '#F2EEE3' } },
              }}
            />
            <Routes>
              {/* Public SaaS & Auth Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/register-centre" element={<RegisterCentrePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/subjects" element={<SubjectsPage />} />
              <Route path="/teachers" element={<TeachersPage />} />
              <Route path="/admission" element={<AdmissionPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/auth/callback" element={<AuthCallbackPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Dynamic Public Centre Microsite */}
              <Route path="/c/:slug" element={<CentreMicrositePage />} />

              {/* Multi-Tenant Onboarding & Workspace Selection */}
              <Route element={<MultiTenantProtectedRoute />}>
                <Route path="/onboarding" element={<OnboardingPage />} />
                <Route path="/select-centre" element={<SelectCentrePage />} />
              </Route>

              {/* Platform Super Admin Console */}
              <Route path="/super-admin" element={<SuperAdminRoute />}>
                <Route index element={<Navigate to="/super-admin/dashboard" replace />} />
                <Route path="dashboard" element={<SuperAdminDashboard />} />
                <Route path="centres" element={<SuperAdminCentres title="All Coaching Centres" />} />
                <Route
                  path="approvals"
                  element={<SuperAdminCentres title="Pending Centre Approvals" fixedStatus="pending_approval" />}
                />
                <Route
                  path="active-centres"
                  element={<SuperAdminCentres title="Active Coaching Centres" fixedStatus="active" />}
                />
                <Route
                  path="suspended-centres"
                  element={<SuperAdminCentres title="Suspended Coaching Centres" fixedStatus="suspended" />}
                />
                <Route path="plans" element={<SuperAdminPlans />} />
                <Route path="subscriptions" element={<SuperAdminSubscriptions />} />
                <Route path="payments" element={<SuperAdminPayments />} />
                <Route path="audit-logs" element={<SuperAdminAuditLogs />} />
                <Route path="settings" element={<SuperAdminSettings />} />
              </Route>

              {/* Centre Admin Portal */}
              <Route path="/c/:slug/admin" element={<CentreAdminRoute />}>
                <Route index element={<CentreAdminDashboard />} />
                <Route path="onboarding" element={<CentreOnboardingView />} />
                <Route path="students" element={<CentreAdminStudents />} />
                <Route path="teachers" element={<CentreAdminTeachers />} />
                <Route path="classes" element={<CentreAdminClasses />} />
                <Route path="subjects" element={<CentreAdminSubjects />} />
                <Route path="enrollments" element={<CentreAdminEnrollments />} />
                <Route
                  path="materials"
                  element={<PortalWorkspacePage mode="admin" workspace="materials" titleEn="Study Materials" titleBn="স্টাডি ম্যাটেরিয়াল" />}
                />
                <Route
                  path="notices"
                  element={<PortalWorkspacePage mode="admin" workspace="notices" titleEn="Notices & Announcements" titleBn="নোটিশ ব্যবস্থাপনা" />}
                />
                <Route
                  path="assignments"
                  element={<PortalWorkspacePage mode="admin" workspace="assignments" titleEn="Assignments & Submissions" titleBn="অ্যাসাইনমেন্ট ও সাবমিশন" />}
                />
                <Route
                  path="attendance"
                  element={<PortalWorkspacePage mode="admin" workspace="attendance" titleEn="Attendance Management" titleBn="উপস্থিতি ব্যবস্থাপনা" />}
                />
                <Route path="inquiries" element={<CentreAdminInquiries />} />
                <Route path="settings" element={<CentreAdminSettings />} />
              </Route>

              {/* Teacher Portal */}
              <Route path="/c/:slug/teacher" element={<TeacherRoute />}>
                <Route index element={<TeacherDashboard />} />
                <Route path="classes" element={<TeacherClassesAndStudents />} />
                <Route
                  path="materials"
                  element={<PortalWorkspacePage mode="teacher" workspace="materials" titleEn="Study Materials" titleBn="স্টাডি ম্যাটেরিয়াল" />}
                />
                <Route
                  path="assignments"
                  element={<PortalWorkspacePage mode="teacher" workspace="assignments" titleEn="Assignments & Grading" titleBn="অ্যাসাইনমেন্ট ও মূল্যায়ন" />}
                />
                <Route
                  path="attendance"
                  element={<PortalWorkspacePage mode="teacher" workspace="attendance" titleEn="Class Attendance" titleBn="উপস্থিতি গ্রহণ" />}
                />
                <Route
                  path="notices"
                  element={<PortalWorkspacePage mode="teacher" workspace="notices" titleEn="Centre Notices" titleBn="নোটিশ বোর্ড" />}
                />
              </Route>

              {/* Student Portal */}
              <Route path="/c/:slug/student" element={<StudentRoute />}>
                <Route index element={<StudentPortalDashboard />} />
                <Route path="classes" element={<StudentClassesAndSubjects />} />
                <Route
                  path="materials"
                  element={<PortalWorkspacePage mode="student" workspace="materials" titleEn="Study Materials" titleBn="স্টাডি ম্যাটেরিয়াল" />}
                />
                <Route
                  path="assignments"
                  element={<PortalWorkspacePage mode="student" workspace="assignments" titleEn="My Assignments" titleBn="অ্যাসাইনমেন্ট" />}
                />
                <Route
                  path="attendance"
                  element={<PortalWorkspacePage mode="student" workspace="attendance" titleEn="My Attendance" titleBn="আমার উপস্থিতি" />}
                />
                <Route
                  path="notices"
                  element={<PortalWorkspacePage mode="student" workspace="notices" titleEn="Notice Board" titleBn="নোটিশ বোর্ড" />}
                />
                <Route path="exams" element={<StudentExamsPlaceholder />} />
                <Route path="profile" element={<StudentPortalProfile />} />
              </Route>

              {/* Legacy Admin & Student Bookmarks — Safe Authenticated Multi-Tenant Redirects */}
              <Route element={<MultiTenantProtectedRoute />}>
                <Route path="/student" element={<LegacyPortalRedirect />} />
                <Route path="/student/*" element={<LegacyPortalRedirect />} />
                <Route path="/admin" element={<LegacyPortalRedirect />} />
                <Route path="/admin/*" element={<LegacyPortalRedirect />} />
              </Route>

              {/* 404 */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  )
}

export default App

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider } from './contexts/AuthContext'

// Public pages
import HomePage from './pages/HomePage'
import AboutPage from './pages/AboutPage'
import SubjectsPage from './pages/SubjectsPage'
import TeachersPage from './pages/TeachersPage'
import AdmissionPage from './pages/AdmissionPage'
import ContactPage from './pages/ContactPage'
import LoginPage from './pages/LoginPage'
import AuthCallbackPage from './pages/AuthCallbackPage'

// Student pages
import StudentDashboard from './pages/student/Dashboard'
import StudentMaterials from './pages/student/Materials'
import StudentNotices from './pages/student/Notices'
import StudentAssignments from './pages/student/Assignments'
import StudentProfile from './pages/student/Profile'
import StudentFeedback from './pages/student/Feedback'
import StudentTeachers from './pages/student/Teachers'

// Admin pages
import AdminDashboard from './pages/admin/Dashboard'
import AdminStudents from './pages/admin/Students'
import AdminMaterials from './pages/admin/Materials'
import AdminNotices from './pages/admin/Notices'
import AdminAssignments from './pages/admin/Assignments'
import AdminSubmissions from './pages/admin/Submissions'
import AdminTeachers from './pages/admin/Teachers'
import AdminFeedback from './pages/admin/Feedback'
import AdminInquiries from './pages/admin/Inquiries'
import AdminSettings from './pages/admin/Settings'

// Guards
import ProtectedRoute from './components/ProtectedRoute'
import AdminRoute from './components/AdminRoute'

function App() {
  return (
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
          {/* Public Routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/subjects" element={<SubjectsPage />} />
          <Route path="/teachers" element={<TeachersPage />} />
          <Route path="/admission" element={<AdmissionPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />

          {/* Student Protected Routes */}
          <Route path="/student" element={<ProtectedRoute />}>
            <Route index element={<Navigate to="/student/dashboard" replace />} />
            <Route path="dashboard" element={<StudentDashboard />} />
            <Route path="materials" element={<StudentMaterials />} />
            <Route path="notices" element={<StudentNotices />} />
            <Route path="assignments" element={<StudentAssignments />} />
            <Route path="teachers" element={<StudentTeachers />} />
            <Route path="profile" element={<StudentProfile />} />
            <Route path="feedback" element={<StudentFeedback />} />
          </Route>

          {/* Admin Protected Routes */}
          <Route path="/admin" element={<AdminRoute />}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="students" element={<AdminStudents />} />
            <Route path="materials" element={<AdminMaterials />} />
            <Route path="notices" element={<AdminNotices />} />
            <Route path="assignments" element={<AdminAssignments />} />
            <Route path="submissions" element={<AdminSubmissions />} />
            <Route path="teachers" element={<AdminTeachers />} />
            <Route path="feedback" element={<AdminFeedback />} />
            <Route path="inquiries" element={<AdminInquiries />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>

          {/* 404 */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App

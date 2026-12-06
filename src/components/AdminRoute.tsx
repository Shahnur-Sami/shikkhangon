import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import LoadingSpinner from './LoadingSpinner'

export default function AdminRoute() {
  const { user, profile, loading, profileLoading } = useAuth()

  if (loading || profileLoading) return <LoadingSpinner />

  if (!user) return <Navigate to="/login" replace />

  if (!profile || profile.role !== 'admin') {
    return <Navigate to="/student/dashboard" replace />
  }

  return <Outlet />
}

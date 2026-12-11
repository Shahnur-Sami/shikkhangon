import CentreRoleRoute from './CentreRoleRoute'

/** Allows Centre Admins of the target :slug centre (including pending onboarding view). */
export default function CentreAdminRoute() {
  return <CentreRoleRoute allowedRoles={['centre_admin']} allowPendingCentreForAdmin />
}

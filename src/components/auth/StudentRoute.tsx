import CentreRoleRoute from './CentreRoleRoute'

/** Allows active Students of the target :slug centre. */
export default function StudentRoute() {
  return <CentreRoleRoute allowedRoles={['student']} />
}

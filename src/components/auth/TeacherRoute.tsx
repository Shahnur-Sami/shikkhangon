import CentreRoleRoute from './CentreRoleRoute'

/** Allows Teachers (strictly Teachers here; Centre Admins use /c/:slug/admin). */
export default function TeacherRoute() {
  return <CentreRoleRoute allowedRoles={['teacher']} />
}

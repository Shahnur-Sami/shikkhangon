import PortalShell from '../../components/portal/PortalShell'
import MaterialsWorkspace from '../../components/academics/MaterialsWorkspace'
import AssignmentsWorkspace from '../../components/academics/AssignmentsWorkspace'
import AttendanceWorkspace from '../../components/academics/AttendanceWorkspace'
import NoticesWorkspace from '../../components/academics/NoticesWorkspace'
import { useAuth } from '../../contexts/AuthContext'
import { useLanguage } from '../../contexts/LanguageContext'

interface PortalWorkspacePageProps {
  mode: 'admin' | 'teacher' | 'student'
  workspace: 'materials' | 'assignments' | 'attendance' | 'notices'
  titleEn: string
  titleBn: string
}

export default function PortalWorkspacePage({
  mode,
  workspace,
  titleEn,
  titleBn,
}: PortalWorkspacePageProps) {
  const { activeCentre } = useAuth()
  const { t } = useLanguage()

  return (
    <PortalShell title={t(titleEn, titleBn)} subtitle={activeCentre?.name}>
      {workspace === 'materials' && <MaterialsWorkspace mode={mode} />}
      {workspace === 'assignments' && <AssignmentsWorkspace mode={mode} />}
      {workspace === 'attendance' && <AttendanceWorkspace mode={mode} />}
      {workspace === 'notices' && <NoticesWorkspace mode={mode} />}
    </PortalShell>
  )
}

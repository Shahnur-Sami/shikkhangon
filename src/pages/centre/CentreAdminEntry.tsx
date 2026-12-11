import { useAuth } from '../../contexts/AuthContext'
import CentreOnboardingView from './CentreOnboardingView'
import PortalShellPlaceholder from '../portals/PortalShellPlaceholder'

export default function CentreAdminEntry() {
  const { activeCentre } = useAuth()

  if (
    activeCentre &&
    (activeCentre.status === 'pending_approval' || !activeCentre.onboarding_completed)
  ) {
    return <CentreOnboardingView />
  }

  return <PortalShellPlaceholder scope="centre" title="Centre Admin Portal" />
}

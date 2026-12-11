import { Award, Clock } from 'lucide-react'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'

/**
 * Future-ready Examinations & Results module placeholder.
 * Will connect to exams & exam_results tables in Phase 5.
 */
export default function StudentExamsPlaceholder() {
  const { activeCentre } = useAuth()

  return (
    <PortalShell title="Examinations & Results" subtitle={activeCentre?.name}>
      <div className="card max-w-2xl text-center py-14 space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-brand-red/10 text-brand-red flex items-center justify-center mx-auto">
          <Award size={28} />
        </div>
        <h2 className="text-xl font-bold">Examinations & Results (Coming in Phase 5)</h2>
        <p className="text-sm text-brand-dark/70 dark:text-zinc-400 max-w-md mx-auto">
          Your personal exam schedules, model test scores, and grade sheets for{' '}
          <strong>{activeCentre?.name}</strong> will appear here once the Examination & Result engine is activated in Phase 5.
        </p>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cream-100 dark:bg-zinc-800 text-xs font-semibold">
          <Clock size={13} className="text-brand-red" /> Future-Ready Module
        </div>
      </div>
    </PortalShell>
  )
}

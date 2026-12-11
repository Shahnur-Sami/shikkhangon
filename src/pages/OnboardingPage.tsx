import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Building2, KeyRound, LogOut } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../contexts/AuthContext'
import { BRAND } from '../config/brand'
import { supabase } from '../lib/supabase'

export default function OnboardingPage() {
  const { profile, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const [inviteToken, setInviteToken] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleAcceptInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteToken.trim()) return
    setSubmitting(true)
    try {
      const { error } = await supabase.rpc('accept_centre_invitation', {
        p_token: inviteToken.trim(),
      })
      if (error) throw error
      await refreshProfile()
      toast.success('Invitation accepted!')
      navigate('/auth/callback', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invalid or expired invitation token')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-cream-100 dark:bg-zinc-950 text-brand-dark dark:text-zinc-100 py-12 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold">
              {BRAND.nameEn} (<span className="bengali text-brand-red">{BRAND.nameBn}</span>) Onboarding
            </h1>
            <p className="text-sm text-brand-dark/60 dark:text-zinc-400">
              Signed in as {profile?.email}
            </p>
          </div>
          <button onClick={() => signOut()} className="btn-outline py-2 px-4 text-sm">
            <LogOut size={15} /> Sign Out
          </button>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="card flex flex-col justify-between">
            <div>
              <div className="w-11 h-11 rounded-xl bg-brand-red/10 text-brand-red flex items-center justify-center mb-4">
                <Building2 size={22} />
              </div>
              <h2 className="text-xl font-bold mb-2">Register Your Coaching Centre</h2>
              <p className="text-sm text-brand-dark/70 dark:text-zinc-400 mb-6">
                Launch an independent workspace for your coaching institute using our 3-step registration wizard.
              </p>
            </div>
            <Link to="/register-centre" className="btn-primary w-full justify-center">
              Start Registration <ArrowRight size={16} />
            </Link>
          </div>

          <div className="card">
            <div className="w-11 h-11 rounded-xl bg-brand-dark/10 dark:bg-zinc-800 text-brand-dark dark:text-white flex items-center justify-center mb-4">
              <KeyRound size={22} />
            </div>
            <h2 className="text-xl font-bold mb-2">Join via Invitation Token</h2>
            <p className="text-sm text-brand-dark/70 dark:text-zinc-400 mb-4">
              Received an invite as a teacher, student, or co-admin? Enter your invitation token below.
            </p>
            <form onSubmit={handleAcceptInvite} className="space-y-3">
              <input
                type="text"
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                className="input-field font-mono text-sm"
                placeholder="Paste invitation token"
                required
              />
              <button type="submit" disabled={submitting} className="btn-outline w-full justify-center">
                {submitting ? 'Verifying...' : 'Accept Invitation'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}

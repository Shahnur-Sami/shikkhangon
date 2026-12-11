import { useEffect, useState } from 'react'
import { CheckCircle2, Clock, Palette, Save, ShieldAlert } from 'lucide-react'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../lib/supabase'
import {
  BANGLADESH_DISTRICTS,
  computeCentreOnboardingChecklist,
  formatCentreStatusLabel,
} from '../../lib/centreValidation'
import CentreSwitcher from '../../components/auth/CentreSwitcher'
import { BRAND } from '../../config/brand'

/**
 * Centre Onboarding & Branding Configuration View for newly registered centres.
 * Renders inside /c/:slug/admin while centre is pending approval or completing setup.
 */
export default function CentreOnboardingView() {
  const { activeCentre, refreshProfile, signOut } = useAuth()
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name_bn: '',
    tagline: '',
    phone_1: '',
    phone_2: '',
    address_bn: '',
    address_en: '',
    district: 'Dhaka',
    website_url: '',
    brand_color: '#C83B22',
    student_id_prefix: 'STU',
  })

  useEffect(() => {
    if (activeCentre) {
      setForm({
        name_bn: activeCentre.name_bn || '',
        tagline: activeCentre.tagline || '',
        phone_1: activeCentre.phone_1 || '',
        phone_2: activeCentre.phone_2 || '',
        address_bn: activeCentre.address_bn || '',
        address_en: activeCentre.address_en || '',
        district: activeCentre.district || 'Dhaka',
        website_url: activeCentre.website_url || '',
        brand_color: activeCentre.brand_color || '#C83B22',
        student_id_prefix: activeCentre.student_id_prefix || 'STU',
      })
    }
  }, [activeCentre])

  if (!activeCentre) return null

  const statusMeta = formatCentreStatusLabel(activeCentre.status)
  const checklist = computeCentreOnboardingChecklist(activeCentre)

  const handleSaveProfileAndBranding = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const { error } = await supabase
        .from('coaching_centres')
        .update({
          name_bn: form.name_bn.trim() || null,
          tagline: form.tagline.trim() || null,
          phone_1: form.phone_1.trim() || null,
          phone_2: form.phone_2.trim() || null,
          address_bn: form.address_bn.trim() || null,
          address_en: form.address_en.trim() || null,
          district: form.district || null,
          website_url: form.website_url.trim() || null,
          brand_color: form.brand_color || '#C83B22',
          student_id_prefix: form.student_id_prefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'STU',
          onboarding_completed: true,
        })
        .eq('id', activeCentre.id)

      if (error) throw error
      await refreshProfile()
      toast.success('Centre profile & branding saved!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save centre settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-cream-50 dark:bg-zinc-950 text-brand-dark dark:text-zinc-100">
      <header className="bg-white dark:bg-zinc-900 border-b border-cream-200 dark:border-zinc-800 h-14 px-6 flex items-center justify-between">
        <div className="font-bold text-sm">
          {BRAND.nameEn} (<span className="bengali text-brand-red">{BRAND.nameBn}</span>) · Centre Onboarding
        </div>
        <div className="flex items-center gap-3">
          <CentreSwitcher />
          <button onClick={() => signOut()} className="text-xs text-red-600 font-semibold hover:underline">
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-6">
        {/* Pending Approval / Status Banner */}
        <div
          className={`card flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            activeCentre.status === 'pending_approval'
              ? 'border-amber-300 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-800'
              : activeCentre.status === 'suspended'
              ? 'border-red-300 bg-red-50/70 dark:bg-red-950/30 dark:border-red-800'
              : 'border-green-300 bg-green-50/70 dark:bg-green-950/30 dark:border-green-800'
          }`}
        >
          <div className="flex items-start gap-3">
            {activeCentre.status === 'pending_approval' ? (
              <Clock className="text-amber-600 flex-shrink-0 mt-0.5" size={22} />
            ) : activeCentre.status === 'suspended' ? (
              <ShieldAlert className="text-red-600 flex-shrink-0 mt-0.5" size={22} />
            ) : (
              <CheckCircle2 className="text-green-600 flex-shrink-0 mt-0.5" size={22} />
            )}
            <div>
              <h1 className="text-lg font-bold">
                {activeCentre.name} — {statusMeta.en}
              </h1>
              <p className="text-sm text-brand-dark/75 dark:text-zinc-300 mt-0.5">
                {activeCentre.status === 'pending_approval'
                  ? 'Your registration is under review by Shikkhangon Super Admin. Academic operations unlock automatically once approved.'
                  : activeCentre.status === 'suspended'
                  ? activeCentre.suspended_reason || 'This centre is currently suspended.'
                  : 'Your centre is active! Complete any remaining branding preferences below.'}
              </p>
            </div>
          </div>
          <span className="badge-cream text-xs font-mono flex-shrink-0">/{activeCentre.slug}</span>
        </div>

        {/* Setup Checklist */}
        <div className="card">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-base">Initial Setup Checklist</h2>
            <span className="font-mono text-sm font-bold text-brand-red">{checklist.percent}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-cream-200 dark:bg-zinc-800 mb-4 overflow-hidden">
            <div
              className="h-full bg-brand-red transition-all duration-300"
              style={{ width: `${checklist.percent}%` }}
            />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {checklist.items.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl border border-cream-200 dark:border-zinc-800 flex items-center gap-3 bg-cream-50/50 dark:bg-zinc-950"
              >
                <CheckCircle2
                  size={18}
                  className={item.completed ? 'text-green-600 flex-shrink-0' : 'text-gray-300 dark:text-zinc-600 flex-shrink-0'}
                />
                <div className="text-sm">
                  <div className="font-medium">{item.titleEn}</div>
                  <div className="bengali text-xs text-brand-dark/55 dark:text-zinc-400">{item.titleBn}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Profile & Branding Configuration */}
        <form onSubmit={handleSaveProfileAndBranding} className="card space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-cream-200 dark:border-zinc-800">
            <Palette size={18} className="text-brand-red" />
            <h2 className="font-bold text-base">Centre Profile & Branding Configuration</h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label bengali">বাংলা নাম (Bangla Name)</label>
              <input
                type="text"
                value={form.name_bn}
                onChange={(e) => setForm((f) => ({ ...f, name_bn: e.target.value }))}
                className="input-field bengali"
              />
            </div>
            <div>
              <label className="label">Centre Tagline</label>
              <input
                type="text"
                value={form.tagline}
                onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
                className="input-field"
                placeholder="e.g. Excellence in Science & Math"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="label">Primary Phone</label>
              <input
                type="tel"
                value={form.phone_1}
                onChange={(e) => setForm((f) => ({ ...f, phone_1: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label">District</label>
              <select
                value={form.district}
                onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
                className="input-field"
              >
                {BANGLADESH_DISTRICTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Website URL</label>
              <input
                type="url"
                value={form.website_url}
                onChange={(e) => setForm((f) => ({ ...f, website_url: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label bengali">ঠিকানা (বাংলা)</label>
              <input
                type="text"
                value={form.address_bn}
                onChange={(e) => setForm((f) => ({ ...f, address_bn: e.target.value }))}
                className="input-field bengali"
              />
            </div>
            <div>
              <label className="label">Address (English)</label>
              <input
                type="text"
                value={form.address_en}
                onChange={(e) => setForm((f) => ({ ...f, address_en: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Brand Accent Color</label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={form.brand_color}
                  onChange={(e) => setForm((f) => ({ ...f, brand_color: e.target.value }))}
                  className="h-11 w-14 rounded border border-cream-300 dark:border-zinc-700 cursor-pointer"
                />
                <input
                  type="text"
                  value={form.brand_color}
                  onChange={(e) => setForm((f) => ({ ...f, brand_color: e.target.value }))}
                  className="input-field font-mono text-sm"
                />
              </div>
            </div>
            <div>
              <label className="label">Student ID Prefix (2–8 uppercase chars)</label>
              <input
                type="text"
                maxLength={8}
                value={form.student_id_prefix}
                onChange={(e) => setForm((f) => ({ ...f, student_id_prefix: e.target.value.toUpperCase() }))}
                className="input-field font-mono"
                placeholder="STU"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save size={16} />
              <span>{saving ? 'Saving...' : 'Save Onboarding Setup'}</span>
            </button>
          </div>
        </form>
      </main>
    </div>
  )
}

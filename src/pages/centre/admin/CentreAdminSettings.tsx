import { useEffect, useRef, useState } from 'react'
import { Palette, Save, Upload } from 'lucide-react'
import toast from 'react-hot-toast'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { supabase } from '../../../lib/supabase'
import { BANGLADESH_DISTRICTS } from '../../../lib/centreValidation'
import { buildTenantStoragePath, STORAGE_BUCKETS } from '../../../lib/storage'
import { CENTRE_ASSET_ACCEPT, validateUploadFile, validateUploadFileContent } from '../../../lib/fileSecurity'

export default function CentreAdminSettings() {
  const { activeCentre, refreshProfile } = useAuth()
  const [saving, setSaving] = useState(false)
  const logoRef = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState({
    name: '',
    name_bn: '',
    tagline: '',
    about_text: '',
    phone_1: '',
    phone_2: '',
    address_bn: '',
    address_en: '',
    district: 'Dhaka',
    website_url: '',
    brand_color: '#C83B22',
    student_id_prefix: 'STU',
    admission_open: true,
    admission_note: '',
  })

  useEffect(() => {
    if (activeCentre) {
      setForm({
        name: activeCentre.name,
        name_bn: activeCentre.name_bn || '',
        tagline: activeCentre.tagline || '',
        about_text: activeCentre.about_text || '',
        phone_1: activeCentre.phone_1 || '',
        phone_2: activeCentre.phone_2 || '',
        address_bn: activeCentre.address_bn || '',
        address_en: activeCentre.address_en || '',
        district: activeCentre.district || 'Dhaka',
        website_url: activeCentre.website_url || '',
        brand_color: activeCentre.brand_color || '#C83B22',
        student_id_prefix: activeCentre.student_id_prefix || 'STU',
        admission_open: activeCentre.admission_open !== false,
        admission_note: activeCentre.admission_note || '',
      })
    }
  }, [activeCentre])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeCentre) return
    const logoFile = logoRef.current?.files?.[0]
    let canonicalLogoMime: string | undefined
    if (logoFile) {
      const logoCheck = validateUploadFile(logoFile, 'centreAssets', {
        allowEmptyMimeForContentCheck: true,
      })
      if (!logoCheck.valid) {
        toast.error(logoCheck.reason)
        return
      }
      const contentCheck = await validateUploadFileContent(logoFile, 'centreAssets')
      if (!contentCheck.valid) {
        toast.error(contentCheck.reason)
        return
      }
      canonicalLogoMime = contentCheck.canonicalMime
    }
    setSaving(true)
    try {
      let logoPathPatch: { logo_path?: string } = {}
      if (logoFile) {
        const path = buildTenantStoragePath({
          centreId: activeCentre.id,
          folder: 'assets',
          fileName: logoFile.name,
        })
        const { error: upErr } = await supabase.storage
          .from(STORAGE_BUCKETS.centreAssets)
          .upload(path, logoFile, { contentType: canonicalLogoMime })
        if (upErr) throw upErr
        logoPathPatch = { logo_path: path }
      }

      const { error } = await supabase
        .from('coaching_centres')
        .update({
          name: form.name.trim(),
          name_bn: form.name_bn.trim() || null,
          tagline: form.tagline.trim() || null,
          about_text: form.about_text.trim() || null,
          phone_1: form.phone_1.trim() || null,
          phone_2: form.phone_2.trim() || null,
          address_bn: form.address_bn.trim() || null,
          address_en: form.address_en.trim() || null,
          district: form.district || null,
          website_url: form.website_url.trim() || null,
          brand_color: form.brand_color || '#C83B22',
          student_id_prefix: form.student_id_prefix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'STU',
          admission_open: form.admission_open,
          admission_note: form.admission_note.trim() || null,
          onboarding_completed: true,
          ...logoPathPatch,
        })
        .eq('id', activeCentre.id)

      if (error) throw error
      await refreshProfile()
      toast.success('Centre settings & branding saved!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save centre settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <PortalShell title="Centre Profile & Branding Settings" subtitle={activeCentre?.name}>
      <form onSubmit={handleSave} className="card max-w-3xl space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-cream-200 dark:border-zinc-800">
          <Palette size={18} className="text-brand-red" />
          <h2 className="font-bold text-base">Identity, Public Microsite & Branding</h2>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label">Centre Name (English) *</label>
            <input type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="input-field" required />
          </div>
          <div>
            <label className="label bengali">কোচিং সেন্টারের নাম (বাংলা)</label>
            <input type="text" value={form.name_bn} onChange={(e) => setForm((f) => ({ ...f, name_bn: e.target.value }))} className="input-field bengali" />
          </div>
          <div>
            <label className="label">Tagline</label>
            <input type="text" value={form.tagline} onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))} className="input-field" />
          </div>
          <div>
            <label className="label">Centre Logo (PNG / JPEG / WebP)</label>
            <div className="flex items-center gap-2">
              <Upload size={15} className="text-brand-dark/50" />
              <input ref={logoRef} type="file" accept={CENTRE_ASSET_ACCEPT} className="input-field py-2 text-xs" />
            </div>
          </div>
        </div>

        <div>
          <label className="label">About / Microsite Description</label>
          <textarea rows={3} value={form.about_text} onChange={(e) => setForm((f) => ({ ...f, about_text: e.target.value }))} className="input-field resize-none" />
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="label">Phone 1</label>
            <input type="tel" value={form.phone_1} onChange={(e) => setForm((f) => ({ ...f, phone_1: e.target.value }))} className="input-field" />
          </div>
          <div>
            <label className="label">Phone 2</label>
            <input type="tel" value={form.phone_2} onChange={(e) => setForm((f) => ({ ...f, phone_2: e.target.value }))} className="input-field" />
          </div>
          <div>
            <label className="label">District</label>
            <select value={form.district} onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))} className="input-field">
              {BANGLADESH_DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="label bengali">ঠিকানা (বাংলা)</label>
            <input type="text" value={form.address_bn} onChange={(e) => setForm((f) => ({ ...f, address_bn: e.target.value }))} className="input-field bengali" />
          </div>
          <div>
            <label className="label">Address (English)</label>
            <input type="text" value={form.address_en} onChange={(e) => setForm((f) => ({ ...f, address_en: e.target.value }))} className="input-field" />
          </div>
          <div>
            <label className="label">Brand Accent Color</label>
            <div className="flex items-center gap-2">
              <input type="color" value={form.brand_color} onChange={(e) => setForm((f) => ({ ...f, brand_color: e.target.value }))} className="h-11 w-14 rounded border" />
              <input type="text" value={form.brand_color} onChange={(e) => setForm((f) => ({ ...f, brand_color: e.target.value }))} className="input-field font-mono text-sm" />
            </div>
          </div>
          <div>
            <label className="label">Student ID Prefix</label>
            <input type="text" maxLength={8} value={form.student_id_prefix} onChange={(e) => setForm((f) => ({ ...f, student_id_prefix: e.target.value.toUpperCase() }))} className="input-field font-mono" />
          </div>
        </div>

        <div className="p-4 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 space-y-3">
          <label className="inline-flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={form.admission_open} onChange={(e) => setForm((f) => ({ ...f, admission_open: e.target.checked }))} />
            <span>Admissions Open on Public Microsite (/c/{activeCentre?.slug})</span>
          </label>
          <input
            type="text"
            value={form.admission_note}
            onChange={(e) => setForm((f) => ({ ...f, admission_note: e.target.value }))}
            placeholder="Admission headline note (e.g. New HSC Science batch starting soon)"
            className="input-field"
          />
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-primary">
            <Save size={16} /> {saving ? 'Saving...' : 'Save Centre Settings'}
          </button>
        </div>
      </form>
    </PortalShell>
  )
}

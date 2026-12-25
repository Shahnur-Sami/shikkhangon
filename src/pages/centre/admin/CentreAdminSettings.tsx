import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Check, Copy, KeyRound, Palette, RefreshCw, Save, Upload, UserPlus } from 'lucide-react'
import toast from 'react-hot-toast'
import ConfirmModal from '../../../components/ConfirmModal'
import PortalShell from '../../../components/portal/PortalShell'
import { useAuth } from '../../../contexts/AuthContext'
import { useLanguage } from '../../../contexts/LanguageContext'
import { mapCentreJoiningError } from '../../../lib/centreJoining'
import { supabase } from '../../../lib/supabase'
import { BANGLADESH_DISTRICTS } from '../../../lib/centreValidation'
import { buildTenantStoragePath, STORAGE_BUCKETS } from '../../../lib/storage'
import { CENTRE_ASSET_ACCEPT, validateUploadFile, validateUploadFileContent } from '../../../lib/fileSecurity'

export default function CentreAdminSettings() {
  const { activeCentre, refreshProfile } = useAuth()
  const { lang, t } = useLanguage()
  const [saving, setSaving] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)
  const [togglingJoining, setTogglingJoining] = useState(false)
  const [confirmRotateOpen, setConfirmRotateOpen] = useState(false)
  const [rotatingCode, setRotatingCode] = useState(false)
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

  const isCentreActive = activeCentre?.status === 'active'
  const joiningEnabled = activeCentre?.joining_enabled !== false
  const joiningCode = activeCentre?.joining_code || ''

  const handleCopyJoiningCode = async () => {
    if (!joiningCode) return
    try {
      await navigator.clipboard.writeText(joiningCode)
      setCopiedCode(true)
      toast.success(t('Joining code copied!', 'জয়েনিং কোড কপি হয়েছে!'))
      setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      toast.error(t('Could not copy joining code', 'জয়েনিং কোড কপি করা যায়নি'))
    }
  }

  const handleToggleJoining = async () => {
    if (!activeCentre || !isCentreActive || togglingJoining) return
    setTogglingJoining(true)
    try {
      const nextEnabled = !joiningEnabled
      const { error } = await supabase.rpc('set_centre_joining_enabled', {
        p_centre_id: activeCentre.id,
        p_enabled: nextEnabled,
      })
      if (error) throw error
      await refreshProfile()
      toast.success(
        nextEnabled
          ? t('Self-service joining enabled!', 'স্ব-সেবা জয়েনিং চালু করা হয়েছে!')
          : t('Self-service joining disabled.', 'স্ব-সেবা জয়েনিং বন্ধ করা হয়েছে।')
      )
    } catch (err) {
      toast.error(mapCentreJoiningError(err, lang))
    } finally {
      setTogglingJoining(false)
    }
  }

  const handleConfirmRotateCode = async () => {
    if (!activeCentre || !isCentreActive || rotatingCode) return
    setRotatingCode(true)
    try {
      const { error } = await supabase.rpc('rotate_centre_joining_code', {
        p_centre_id: activeCentre.id,
      })
      if (error) throw error
      await refreshProfile()
      setConfirmRotateOpen(false)
      toast.success(
        t('Joining code rotated! Previous code is now inactive.', 'নতুন জয়েনিং কোড তৈরি হয়েছে! পুরোনো কোডটি বাতিল হয়েছে।')
      )
    } catch (err) {
      toast.error(mapCentreJoiningError(err, lang))
    } finally {
      setRotatingCode(false)
    }
  }

  return (
    <PortalShell title={t('Centre Profile & Branding Settings', 'সেন্টার প্রোফাইল ও ব্র্যান্ডিং সেটিংস')} subtitle={activeCentre?.name}>
      <div className="space-y-6 max-w-3xl">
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

      {/* Self-Service Joining Code & Toggle (RPC-only; strictly separate from direct centre update form) */}
      <div className="card space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-cream-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <KeyRound size={18} className="text-brand-red" />
            <h2 className={`font-bold text-base ${lang === 'bn' ? 'bengali' : ''}`}>
              {t('Self-Service Joining Code', 'স্ব-সেবা জয়েনিং কোড')}
            </h2>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
              joiningEnabled
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            {joiningEnabled ? t('Joining Enabled', 'জয়েনিং চালু') : t('Joining Disabled', 'জয়েনিং বন্ধ')}
          </span>
        </div>

        <p className={`text-xs sm:text-sm text-brand-dark/70 dark:text-zinc-400 ${lang === 'bn' ? 'bengali' : ''}`}>
          {t(
            'Share this 8-character code privately with students and teachers so they can submit a join request from their onboarding screen.',
            'শিক্ষার্থী ও শিক্ষকদের সাথে এই ৮ অক্ষরের কোডটি শেয়ার করুন যাতে তারা অনবোর্ডিং পেজ থেকে জয়েন আবেদন পাঠাতে পারেন।'
          )}
        </p>

        {!isCentreActive && (
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
            <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" />
            <span className={lang === 'bn' ? 'bengali' : ''}>
              {t(
                'Joining code rotation and toggle controls become available once your coaching centre status is active.',
                'আপনার কোচিং সেন্টার সক্রিয় হওয়ার পর জয়েনিং কোড পরিবর্তন ও চালু/বন্ধ করার সুবিধা সক্রিয় হবে।'
              )}
            </span>
          </div>
        )}

        <div className="p-4 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className={`text-[11px] uppercase tracking-wider text-brand-dark/55 dark:text-zinc-400 font-semibold ${lang === 'bn' ? 'bengali' : ''}`}>
              {t('Current Joining Code', 'বর্তমান জয়েনিং কোড')}
            </div>
            <div className="font-mono text-2xl font-bold tracking-[0.25em] mt-1 select-all">
              {joiningCode || '--------'}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyJoiningCode}
              disabled={!joiningCode}
              className="btn-outline py-2 px-3 text-xs"
            >
              {copiedCode ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              {copiedCode ? t('Copied', 'কপি হয়েছে') : t('Copy Code', 'কোড কপি করুন')}
            </button>

            <button
              type="button"
              onClick={() => setConfirmRotateOpen(true)}
              disabled={!isCentreActive || rotatingCode}
              className="btn-outline py-2 px-3 text-xs"
            >
              <RefreshCw size={14} className={rotatingCode ? 'animate-spin' : ''} />
              {t('Rotate Code', 'কোড পরিবর্তন করুন')}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleToggleJoining}
            disabled={!isCentreActive || togglingJoining}
            className="btn-outline py-2 px-3.5 text-xs"
          >
            {togglingJoining
              ? t('Updating...', 'আপডেট হচ্ছে...')
              : joiningEnabled
              ? t('Disable Self-Service Joining', 'স্ব-সেবা জয়েনিং বন্ধ করুন')
              : t('Enable Self-Service Joining', 'স্ব-সেবা জয়েনিং চালু করুন')}
          </button>

          {activeCentre?.slug && (
            <Link
              to={`/c/${activeCentre.slug}/admin/join-requests`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-red hover:underline"
            >
              <UserPlus size={14} />
              {t('Open Join Requests Queue', 'জয়েন আবেদন তালিকা দেখুন')}
            </Link>
          )}
        </div>
      </div>
      </div>

      <ConfirmModal
        open={confirmRotateOpen}
        title={t('Rotate Joining Code?', 'জয়েনিং কোড পরিবর্তন করবেন?')}
        description={t(
          'Generating a new joining code will immediately invalidate the current code. Already-submitted pending requests will remain intact.',
          'নতুন জয়েনিং কোড তৈরি করলে বর্তমান কোডটি সাথে সাথে বাতিল হয়ে যাবে। আগে পাঠানো অপেক্ষমাণ আবেদনগুলো বহাল থাকবে।'
        )}
        confirmLabel={t('Yes, Rotate Code', 'হ্যাঁ, পরিবর্তন করুন')}
        cancelLabel={t('Cancel', 'বাতিল')}
        loading={rotatingCode}
        onConfirm={handleConfirmRotateCode}
        onCancel={() => !rotatingCode && setConfirmRotateOpen(false)}
      />
    </PortalShell>
  )
}

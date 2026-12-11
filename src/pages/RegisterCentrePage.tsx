import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Lock,
} from 'lucide-react'
import toast from 'react-hot-toast'
import SaasNavbar from '../components/saas/SaasNavbar'
import SaasFooter from '../components/saas/SaasFooter'
import { useAuth } from '../contexts/AuthContext'
import { useLanguage } from '../contexts/LanguageContext'
import { supabase } from '../lib/supabase'
import {
  BANGLADESH_DISTRICTS,
  generateSlugFromName,
  validateRegistrationStep1,
  validateRegistrationStep2,
  validateRegistrationStep3,
  type CentreRegistrationFormData,
  type ValidationErrors,
} from '../lib/centreValidation'
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  formatBdt,
  loadConfigurablePlans,
  type PlanDisplaySpec,
} from '../config/plans'
import { getCentrePortalPath } from '../lib/authRouting'
import type { PlanCode } from '../types/database'

const INITIAL_FORM: CentreRegistrationFormData = {
  name: '',
  name_bn: '',
  slug: '',
  centre_type: 'academic',
  expected_student_count: '',
  owner_name: '',
  email: '',
  phone: '',
  address: '',
  district: 'Dhaka',
  website: '',
  plan_code: 'starter',
  accepted_terms: false,
}

export default function RegisterCentrePage() {
  const [searchParams] = useSearchParams()
  const { user, profile, refreshProfile } = useAuth()
  const { lang, t } = useLanguage()

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [slugTouched, setSlugTouched] = useState(false)
  const [plans, setPlans] = useState<PlanDisplaySpec[]>(DEFAULT_SUBSCRIPTION_PLANS)
  const [errors, setErrors] = useState<ValidationErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [confirmation, setConfirmation] = useState<{
    centreId: string
    slug: string
    status: string
  } | null>(null)

  const [form, setForm] = useState<CentreRegistrationFormData>(() => {
    const requestedPlan = searchParams.get('plan')
    const validPlan: PlanCode =
      requestedPlan === 'professional' || requestedPlan === 'business'
        ? requestedPlan
        : 'starter'
    return {
      ...INITIAL_FORM,
      plan_code: validPlan,
    }
  })

  useEffect(() => {
    loadConfigurablePlans().then((res) => setPlans(res.plans))
  }, [])

  useEffect(() => {
    if (profile) {
      setForm((prev) => ({
        ...prev,
        owner_name: prev.owner_name || profile.full_name || '',
        email: prev.email || profile.email || '',
        phone: prev.phone || profile.phone || '',
      }))
    }
  }, [profile])

  const updateField = <K extends keyof CentreRegistrationFormData>(
    key: K,
    value: CentreRegistrationFormData[K]
  ) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      if (key === 'name' && !slugTouched && typeof value === 'string') {
        next.slug = generateSlugFromName(value)
      }
      return next
    })
    setErrors((prev) => {
      if (!prev[key]) return prev
      const copy = { ...prev }
      delete copy[key]
      return copy
    })
  }

  const handleNext = () => {
    setSubmitError(null)
    const stepErrors =
      step === 1 ? validateRegistrationStep1(form) : validateRegistrationStep2(form)
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors)
      return
    }
    setErrors({})
    setStep(step === 1 ? 2 : 3)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitError(null)

    const allErrors = {
      ...validateRegistrationStep1(form),
      ...validateRegistrationStep2(form),
      ...validateRegistrationStep3(form),
    }
    if (Object.keys(allErrors).length > 0) {
      setErrors(allErrors)
      toast.error(t('Please fix validation errors.', 'অনুগ্রহ করে ফর্মের ভুলগুলো ঠিক করুন।'))
      return
    }

    if (!user) {
      setSubmitError(
        t(
          'Authentication required: please sign in to submit your coaching centre registration.',
          'নিবন্ধন জমা দিতে অনুগ্রহ করে প্রথমে Shikkhangon অ্যাকাউন্টে লগইন করুন।'
        )
      )
      return
    }

    setSubmitting(true)
    try {
      const expectedCount = form.expected_student_count.trim()
        ? Number(form.expected_student_count.trim())
        : null

      const { data, error } = await supabase.rpc('register_coaching_centre', {
        p_name: form.name.trim(),
        p_slug: form.slug.trim().toLowerCase(),
        p_name_bn: form.name_bn.trim() || null,
        p_phone: form.phone.trim(),
        p_email: form.email.trim(),
        p_district: form.district.trim(),
        p_address_bn: form.address.trim(),
        p_centre_type: form.centre_type,
        p_plan_code: form.plan_code,
        p_owner_name: form.owner_name.trim(),
        p_website_url: form.website.trim() || null,
        p_expected_student_count: expectedCount,
      })

      if (error) throw error

      const result = data as { centre_id: string; slug: string; status: string }
      await refreshProfile()
      setConfirmation({
        centreId: result.centre_id,
        slug: result.slug,
        status: result.status,
      })
      toast.success(t('Coaching centre registered!', 'কোচিং সেন্টার নিবন্ধন সফল হয়েছে!'))
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to submit registration. Ensure Supabase is configured.'
      setSubmitError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const bnClass = lang === 'bn' ? 'bengali' : ''
  const selectedPlan = plans.find((p) => p.code === form.plan_code) ?? plans[0]

  return (
    <div className="min-h-screen bg-cream-100 dark:bg-zinc-950 text-brand-dark dark:text-zinc-100 flex flex-col">
      <SaasNavbar />

      <main className="flex-1 py-12 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <span className="badge-red text-xs mb-2">
              {t('Centre Registration', 'কোচিং সেন্টার নিবন্ধন')}
            </span>
            <h1 className={`text-3xl font-extrabold ${bnClass}`}>
              {t('Register Your Coaching Centre on Shikkhangon', 'শিক্ষাঙ্গন-এ আপনার কোচিং সেন্টার নিবন্ধন করুন')}
            </h1>
            <p className={`text-sm text-brand-dark/65 dark:text-zinc-400 mt-1 ${bnClass}`}>
              {t(
                'All registrations are verified by Shikkhangon Super Admin before activation.',
                'নিরাপত্তার জন্য প্রতিটি নতুন সেন্টার সুপার অ্যাডমিন দ্বারা যাচাইয়ের পর সক্রিয় করা হয়।'
              )}
            </p>
          </div>

          {confirmation ? (
            <div className="card text-center py-10 space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-green-100 dark:bg-green-950/50 text-green-600 flex items-center justify-center mx-auto">
                <CheckCircle2 size={36} />
              </div>
              <div>
                <h2 className={`text-2xl font-bold ${bnClass}`}>
                  {t('Registration Submitted Successfully!', 'নিবন্ধন সফলভাবে জমা হয়েছে!')}
                </h2>
                <p className="text-sm text-brand-dark/70 dark:text-zinc-400 mt-2">
                  Centre Slug: <code className="font-mono text-brand-red font-semibold">{confirmation.slug}</code>
                </p>
              </div>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                <Clock size={14} />
                <span>Status: Pending Super Admin Approval ({confirmation.status})</span>
              </div>
              <p className={`text-sm text-brand-dark/70 dark:text-zinc-400 max-w-md mx-auto ${bnClass}`}>
                {t(
                  'You can now complete your centre profile, branding, and onboarding checklist while waiting for Super Admin verification.',
                  'অনুমোদনের অপেক্ষায় থাকা অবস্থায় আপনি আপনার সেন্টার প্রোফাইল ও ব্র্যান্ডিং সেটআপ সম্পন্ন করতে পারবেন।'
                )}
              </p>
              <div className="pt-2">
                <Link
                  to={getCentrePortalPath(confirmation.slug, 'centre_admin')}
                  className="btn-primary"
                >
                  {t('Continue to Centre Onboarding', 'সেন্টার অনবোর্ডিং শুরু করুন')}
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          ) : (
            <>
              {/* Stepper Header */}
              <div className="grid grid-cols-3 gap-3 mb-6">
                {[
                  { id: 1 as const, label: t('1. Institution Info', '১. প্রতিষ্ঠানের তথ্য') },
                  { id: 2 as const, label: t('2. Owner & Contact', '২. মালিক ও যোগাযোগ') },
                  { id: 3 as const, label: t('3. Plan & Confirm', '৩. প্ল্যান ও নিশ্চিতকরণ') },
                ].map((item) => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-xl border text-center text-xs sm:text-sm font-semibold transition-all ${bnClass} ${
                      step === item.id
                        ? 'bg-brand-dark text-white border-brand-dark dark:bg-brand-red dark:border-brand-red'
                        : step > item.id
                        ? 'bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-400 border-green-200 dark:border-green-900'
                        : 'bg-white dark:bg-zinc-900 text-brand-dark/50 dark:text-zinc-500 border-cream-200 dark:border-zinc-800'
                    }`}
                  >
                    {item.label}
                  </div>
                ))}
              </div>

              {!user && (
                <div className="mb-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                    <Lock size={16} className="flex-shrink-0 mt-0.5" />
                    <span className={bnClass}>
                      {t(
                        'Sign in with Google or Email before submitting step 3 so your centre is securely linked to your account.',
                        'চূড়ান্ত ধাপ জমা দেওয়ার আগে অনুগ্রহ করে লগইন করুন যাতে সেন্টারটি আপনার অ্যাকাউন্টের সাথে যুক্ত হয়।'
                      )}
                    </span>
                  </div>
                  <Link
                    to="/login"
                    className="btn-primary py-2 px-4 text-xs flex-shrink-0"
                  >
                    {t('Sign In / Create Account', 'লগইন করুন')}
                  </Link>
                </div>
              )}

              <form onSubmit={handleSubmit} className="card shadow-lg space-y-5">
                {step === 1 && (
                  <>
                    <div className="flex items-center gap-2 pb-3 border-b border-cream-200 dark:border-zinc-800">
                      <Building2 size={18} className="text-brand-red" />
                      <h2 className="font-bold text-lg">{t('Institution Details', 'প্রতিষ্ঠানের বিবরণ')}</h2>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="label">Coaching Centre Name (English) *</label>
                        <input
                          type="text"
                          value={form.name}
                          onChange={(e) => updateField('name', e.target.value)}
                          className="input-field"
                          placeholder="e.g. Future Science Academy"
                        />
                        {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
                      </div>
                      <div>
                        <label className="label bengali">কোচিং সেন্টারের নাম (বাংলা)</label>
                        <input
                          type="text"
                          value={form.name_bn}
                          onChange={(e) => updateField('name_bn', e.target.value)}
                          className="input-field bengali"
                          placeholder="যেমন: ফিউচার সায়েন্স একাডেমি"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="label">Unique Centre URL Slug *</label>
                      <div className="flex items-center rounded-lg border border-cream-300 dark:border-zinc-700 overflow-hidden bg-cream-50 dark:bg-zinc-950">
                        <span className="px-3 text-xs text-brand-dark/50 dark:text-zinc-400 font-mono">
                          shikkhangon.com/c/
                        </span>
                        <input
                          type="text"
                          value={form.slug}
                          onChange={(e) => {
                            setSlugTouched(true)
                            updateField('slug', e.target.value.toLowerCase())
                          }}
                          className="flex-1 px-3 py-3 bg-white dark:bg-zinc-900 font-mono text-sm focus:outline-none"
                          placeholder="future-science-academy"
                        />
                      </div>
                      {errors.slug && <p className="text-xs text-red-600 mt-1">{errors.slug}</p>}
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="label">Institution Type *</label>
                        <select
                          value={form.centre_type}
                          onChange={(e) =>
                            updateField('centre_type', e.target.value as CentreRegistrationFormData['centre_type'])
                          }
                          className="input-field"
                        >
                          <option value="academic">Academic Coaching (SSC / HSC)</option>
                          <option value="admission">Admission Coaching</option>
                          <option value="online">Online Coaching Academy</option>
                          <option value="general">General / Multi-Subject</option>
                        </select>
                      </div>
                      <div>
                        <label className="label">Expected Student Count</label>
                        <input
                          type="number"
                          min={1}
                          value={form.expected_student_count}
                          onChange={(e) => updateField('expected_student_count', e.target.value)}
                          className="input-field"
                          placeholder="e.g. 150"
                        />
                        {errors.expected_student_count && (
                          <p className="text-xs text-red-600 mt-1">{errors.expected_student_count}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button type="button" onClick={handleNext} className="btn-primary">
                        {t('Next: Owner & Contact', 'পরবর্তী ধাপ')} <ArrowRight size={16} />
                      </button>
                    </div>
                  </>
                )}

                {step === 2 && (
                  <>
                    <div className="pb-3 border-b border-cream-200 dark:border-zinc-800">
                      <h2 className="font-bold text-lg">{t('Owner & Contact Details', 'মালিক ও যোগাযোগের তথ্য')}</h2>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="label">Owner's Full Name *</label>
                        <input
                          type="text"
                          value={form.owner_name}
                          onChange={(e) => updateField('owner_name', e.target.value)}
                          className="input-field"
                          placeholder="Full name"
                        />
                        {errors.owner_name && <p className="text-xs text-red-600 mt-1">{errors.owner_name}</p>}
                      </div>
                      <div>
                        <label className="label">Official Email *</label>
                        <input
                          type="email"
                          value={form.email}
                          onChange={(e) => updateField('email', e.target.value)}
                          className="input-field"
                          placeholder="admin@yourcentre.com"
                        />
                        {errors.email && <p className="text-xs text-red-600 mt-1">{errors.email}</p>}
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="label">Phone Number (Bangladesh) *</label>
                        <input
                          type="tel"
                          value={form.phone}
                          onChange={(e) => updateField('phone', e.target.value)}
                          className="input-field"
                          placeholder="017XXXXXXXX"
                        />
                        {errors.phone && <p className="text-xs text-red-600 mt-1">{errors.phone}</p>}
                      </div>
                      <div>
                        <label className="label">District *</label>
                        <select
                          value={form.district}
                          onChange={(e) => updateField('district', e.target.value)}
                          className="input-field"
                        >
                          {BANGLADESH_DISTRICTS.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                        {errors.district && <p className="text-xs text-red-600 mt-1">{errors.district}</p>}
                      </div>
                    </div>

                    <div>
                      <label className="label">Campus / Centre Address *</label>
                      <input
                        type="text"
                        value={form.address}
                        onChange={(e) => updateField('address', e.target.value)}
                        className="input-field bengali"
                        placeholder="House, Road, Area / Thana"
                      />
                      {errors.address && <p className="text-xs text-red-600 mt-1">{errors.address}</p>}
                    </div>

                    <div>
                      <label className="label">Website (Optional)</label>
                      <input
                        type="url"
                        value={form.website}
                        onChange={(e) => updateField('website', e.target.value)}
                        className="input-field"
                        placeholder="https://yourcentre.com"
                      />
                      {errors.website && <p className="text-xs text-red-600 mt-1">{errors.website}</p>}
                    </div>

                    <div className="flex justify-between pt-2">
                      <button type="button" onClick={() => setStep(1)} className="btn-outline">
                        <ArrowLeft size={16} /> {t('Back', 'পিছনে')}
                      </button>
                      <button type="button" onClick={handleNext} className="btn-primary">
                        {t('Next: Choose Plan', 'পরবর্তী: প্ল্যান নির্বাচন')} <ArrowRight size={16} />
                      </button>
                    </div>
                  </>
                )}

                {step === 3 && (
                  <>
                    <div className="pb-3 border-b border-cream-200 dark:border-zinc-800">
                      <h2 className="font-bold text-lg">{t('Select Plan & Confirm Registration', 'প্ল্যান নির্বাচন ও নিশ্চিতকরণ')}</h2>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      {plans.map((p) => {
                        const active = form.plan_code === p.code
                        return (
                          <button
                            key={p.code}
                            type="button"
                            onClick={() => updateField('plan_code', p.code)}
                            className={`p-4 rounded-xl border text-left transition-all ${
                              active
                                ? 'border-2 border-brand-red bg-brand-red/5'
                                : 'border-cream-200 dark:border-zinc-800 hover:border-brand-red/40'
                            }`}
                          >
                            <div className="font-bold">{lang === 'bn' ? p.nameBn : p.nameEn}</div>
                            <div className="text-lg font-extrabold text-brand-red mt-1">
                              {formatBdt(p.monthlyPriceBdt)}<span className="text-xs font-normal">/mo</span>
                            </div>
                            <div className="text-xs text-brand-dark/60 dark:text-zinc-400 mt-1">
                              {p.maxStudents} students · {p.trialDays}d trial
                            </div>
                          </button>
                        )
                      })}
                    </div>

                    {/* Review Summary */}
                    <div className="p-4 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 text-xs space-y-1.5">
                      <div className="font-bold text-sm mb-2">Registration Summary</div>
                      <div><strong>Centre:</strong> {form.name} {form.name_bn ? `(${form.name_bn})` : ''}</div>
                      <div><strong>Slug:</strong> <span className="font-mono">{form.slug}</span></div>
                      <div><strong>Owner:</strong> {form.owner_name} · {form.phone} · {form.email}</div>
                      <div><strong>Location:</strong> {form.address}, {form.district}</div>
                      <div><strong>Selected Plan:</strong> {selectedPlan.nameEn} ({formatBdt(selectedPlan.monthlyPriceBdt)}/month, 14-day trial)</div>
                    </div>

                    <label className="flex items-start gap-2.5 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={form.accepted_terms}
                        onChange={(e) => updateField('accepted_terms', e.target.checked)}
                        className="mt-0.5 rounded"
                      />
                      <span className={bnClass}>
                        {t(
                          'I confirm this coaching centre information is accurate and understand activation requires Super Admin approval.',
                          'আমি নিশ্চিত করছি যে প্রদত্ত তথ্য সঠিক এবং সুপার অ্যাডমিনের অনুমোদনের পর সেন্টারটি সক্রিয় হবে।'
                        )}
                      </span>
                    </label>
                    {errors.accepted_terms && (
                      <p className="text-xs text-red-600">{errors.accepted_terms}</p>
                    )}

                    {submitError && (
                      <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                        <AlertCircle size={15} className="flex-shrink-0 mt-0.5" />
                        <span>{submitError}</span>
                      </div>
                    )}

                    <div className="flex justify-between pt-2">
                      <button type="button" onClick={() => setStep(2)} className="btn-outline">
                        <ArrowLeft size={16} /> {t('Back', 'পিছনে')}
                      </button>
                      <button
                        type="submit"
                        disabled={submitting || !user}
                        className="btn-primary"
                      >
                        {submitting
                          ? t('Submitting...', 'জমা হচ্ছে...')
                          : t('Submit Registration', 'নিবন্ধন জমা দিন')}
                      </button>
                    </div>
                  </>
                )}
              </form>
            </>
          )}
        </div>
      </main>

      <SaasFooter />
    </div>
  )
}

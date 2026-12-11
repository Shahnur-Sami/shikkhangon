import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  BookOpen,
  Building2,
  CheckCircle2,
  Globe,
  GraduationCap,
  Layers,
  MapPin,
  Moon,
  Phone,
  Send,
  Sun,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabase'
import { BRAND } from '../../config/brand'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useLanguage } from '../../contexts/LanguageContext'
import { getCentrePortalPath } from '../../lib/authRouting'
import { STORAGE_BUCKETS } from '../../lib/storage'
import type {
  PublicCentreClass,
  PublicCentreSubject,
  PublicCentreTeacher,
  PublicCoachingCentre,
} from '../../types/database'

export default function CentreMicrositePage() {
  const { slug } = useParams<{ slug: string }>()
  const { user, memberships } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { lang, toggleLang, t } = useLanguage()

  const [centre, setCentre] = useState<PublicCoachingCentre | null>(null)
  const [classes, setClasses] = useState<PublicCentreClass[]>([])
  const [subjects, setSubjects] = useState<PublicCentreSubject[]>([])
  const [teachers, setTeachers] = useState<PublicCentreTeacher[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [inquirySubmitted, setInquirySubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [inquiryForm, setInquiryForm] = useState({
    student_name: '',
    guardian_name: '',
    phone: '',
    email: '',
    school_or_college: '',
    class_interest: '',
    message: '',
  })

  useEffect(() => {
    if (!slug) return
    const loadMicrosite = async () => {
      setLoading(true)
      setLoadError(null)
      try {
        const { data: centreData, error: cErr } = await supabase
          .from('public_coaching_centres')
          .select('*')
          .eq('slug', slug)
          .maybeSingle()

        if (cErr) throw cErr
        if (!centreData) {
          setCentre(null)
          return
        }

        const c = centreData as PublicCoachingCentre
        setCentre(c)

        const [clsRes, subRes, tchRes] = await Promise.all([
          supabase
            .from('public_centre_classes')
            .select('*')
            .eq('centre_id', c.id)
            .order('display_order'),
          supabase
            .from('public_centre_subjects')
            .select('*')
            .eq('centre_id', c.id)
            .order('display_order'),
          supabase
            .from('public_centre_teachers')
            .select('*')
            .eq('centre_id', c.id)
            .order('display_order'),
        ])

        setClasses((clsRes.data as PublicCentreClass[]) || [])
        setSubjects((subRes.data as PublicCentreSubject[]) || [])
        setTeachers((tchRes.data as PublicCentreTeacher[]) || [])
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Unable to load coaching centre page')
      } finally {
        setLoading(false)
      }
    }
    loadMicrosite()
  }, [slug])

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!centre) return
    setSubmitting(true)
    try {
      const { error } = await supabase.from('admission_inquiries').insert([
        {
          centre_id: centre.id,
          student_name: inquiryForm.student_name.trim(),
          guardian_name: inquiryForm.guardian_name.trim() || null,
          phone: inquiryForm.phone.trim(),
          email: inquiryForm.email.trim() || null,
          school_or_college: inquiryForm.school_or_college.trim() || null,
          class_interest: inquiryForm.class_interest.trim() || null,
          message: inquiryForm.message.trim() || null,
          status: 'new',
        },
      ])
      if (error) throw error
      setInquirySubmitted(true)
      toast.success(t('Inquiry submitted!', 'ভর্তি আবেদন জমা হয়েছে!'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit inquiry')
    } finally {
      setSubmitting(false)
    }
  }

  const membershipForCentre = centre
    ? memberships.find((m) => m.centre_id === centre.id && m.status === 'active')
    : null

  const accent = centre?.brand_color || '#C83B22'
  const logoUrl = centre?.logo_path
    ? supabase.storage.from(STORAGE_BUCKETS.centreAssets).getPublicUrl(centre.logo_path).data.publicUrl
    : null

  return (
    <div className="min-h-screen bg-cream-100 dark:bg-zinc-950 text-brand-dark dark:text-zinc-100 flex flex-col">
      {/* Microsite Header */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-zinc-900/95 backdrop-blur border-b border-cream-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {logoUrl ? (
              <img src={logoUrl} alt={centre?.name} className="w-9 h-9 rounded-xl object-cover" />
            ) : (
              <div
                className="w-9 h-9 rounded-xl text-white flex items-center justify-center font-bold flex-shrink-0"
                style={{ backgroundColor: accent }}
              >
                {centre?.name?.charAt(0).toUpperCase() || 'C'}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold truncate">{centre?.name || `/${slug}`}</div>
              {centre?.tagline && (
                <div className="text-[11px] text-brand-dark/55 dark:text-zinc-400 truncate">
                  {centre.tagline}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLang}
              className="px-2.5 py-1.5 rounded-lg border border-cream-300 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Globe size={13} /> {lang === 'en' ? 'বাং' : 'EN'}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-cream-300 dark:border-zinc-700"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            {user && membershipForCentre ? (
              <Link
                to={getCentrePortalPath(centre!.slug, membershipForCentre.role)}
                className="btn-primary py-2 px-4 text-xs"
              >
                Open Portal
              </Link>
            ) : (
              <Link to="/login" className="btn-primary py-2 px-4 text-xs">
                {t('Portal Login', 'লগইন')}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {loading ? (
          <div className="max-w-4xl mx-auto py-24 text-center text-sm text-brand-dark/50">
            Loading coaching centre microsite...
          </div>
        ) : loadError || !centre ? (
          <div className="max-w-xl mx-auto py-20 px-4">
            <div className="card text-center py-12 space-y-4">
              <AlertCircle size={40} className="text-brand-red mx-auto" />
              <h1 className="text-2xl font-bold">Centre Not Available</h1>
              <p className="text-sm text-brand-dark/70 dark:text-zinc-400">
                {loadError ||
                  `No active public coaching centre was found at "/c/${slug}".`}
              </p>
              <div className="flex justify-center gap-3 pt-2">
                <Link to="/" className="btn-outline py-2 px-4 text-sm">Shikkhangon Home</Link>
                <Link to="/register-centre" className="btn-primary py-2 px-4 text-sm">Register a Centre</Link>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Hero Banner */}
            <section className="bg-brand-dark text-white py-16 px-4">
              <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-8">
                  <span
                    className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold text-white mb-4"
                    style={{ backgroundColor: accent }}
                  >
                    {centre.admission_open !== false
                      ? t('Admissions Open', 'ভর্তি চলছে')
                      : t('Academic Portal', 'একাডেমিক পোর্টাল')}
                  </span>
                  <h1 className="text-4xl sm:text-5xl font-extrabold mb-2">{centre.name}</h1>
                  {centre.name_bn && (
                    <p className="bengali text-2xl text-cream-200 mb-3">{centre.name_bn}</p>
                  )}
                  <p className="text-cream-300 max-w-2xl leading-relaxed">
                    {centre.about_text ||
                      centre.tagline ||
                      `${centre.name} — powered by ${BRAND.nameEn} (${BRAND.nameBn}).`}
                  </p>
                </div>

                <div className="lg:col-span-4 card bg-white/5 border-white/10 text-cream-100 space-y-3 text-sm">
                  <div className="font-bold text-white flex items-center gap-2">
                    <Building2 size={16} /> Contact Information
                  </div>
                  {centre.phone_1 && (
                    <div className="flex items-center gap-2">
                      <Phone size={14} className="text-brand-red" /> {centre.phone_1}
                    </div>
                  )}
                  {(centre.address_bn || centre.address_en || centre.district) && (
                    <div className="flex items-start gap-2">
                      <MapPin size={14} className="text-brand-red mt-0.5 flex-shrink-0" />
                      <span>
                        {[centre.address_bn || centre.address_en, centre.district]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Classes & Subjects */}
            <section className="py-12 px-4 max-w-7xl mx-auto grid lg:grid-cols-2 gap-8">
              <div className="card space-y-4">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Layers size={20} style={{ color: accent }} /> Available Classes & Courses
                </h2>
                {classes.length === 0 ? (
                  <p className="text-sm text-brand-dark/60 dark:text-zinc-400">Course catalog coming soon.</p>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-3">
                    {classes.map((c) => (
                      <div key={c.id} className="p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800">
                        <div className="font-bold text-sm">{c.name}</div>
                        <div className="text-xs text-brand-dark/55 dark:text-zinc-400">{c.level}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card space-y-4">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <BookOpen size={20} style={{ color: accent }} /> Subjects Taught
                </h2>
                {subjects.length === 0 ? (
                  <p className="text-sm text-brand-dark/60 dark:text-zinc-400">Subject details coming soon.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {subjects.map((s) => (
                      <span key={s.id} className="badge-cream text-xs">
                        {lang === 'bn' ? s.name_bn : s.name_en}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Public Teachers */}
            {teachers.length > 0 && (
              <section className="py-10 px-4 bg-white dark:bg-zinc-900 border-y border-cream-200 dark:border-zinc-800">
                <div className="max-w-7xl mx-auto">
                  <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
                    <GraduationCap size={22} style={{ color: accent }} /> Our Faculty
                  </h2>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {teachers.map((tp) => (
                      <div key={tp.id} className="card space-y-2">
                        <h3 className="font-bold text-base">{tp.display_name}</h3>
                        {tp.designation && (
                          <p className="text-xs font-semibold" style={{ color: accent }}>{tp.designation}</p>
                        )}
                        <p className="text-xs text-brand-dark/60 dark:text-zinc-400">
                          {[tp.university, tp.department].filter(Boolean).join(' · ')}
                        </p>
                        {tp.bio && <p className="text-xs text-brand-dark/75 dark:text-zinc-300">{tp.bio}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* Admission Inquiry Form */}
            <section className="py-14 px-4 max-w-3xl mx-auto">
              <div className="card shadow-lg">
                <h2 className="text-2xl font-bold mb-1">Admission & Contact Inquiry</h2>
                {centre.admission_note && (
                  <p className="text-sm text-brand-dark/70 dark:text-zinc-400 mb-5">{centre.admission_note}</p>
                )}

                {inquirySubmitted ? (
                  <div className="text-center py-8 space-y-3">
                    <CheckCircle2 size={42} className="text-green-600 mx-auto" />
                    <h3 className="font-bold text-lg">Inquiry Received!</h3>
                    <p className="text-sm text-brand-dark/70 dark:text-zinc-400">
                      {centre.name} will contact you shortly.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleInquirySubmit} className="space-y-4 mt-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="label">Student Name *</label>
                        <input type="text" value={inquiryForm.student_name} onChange={(e) => setInquiryForm((f) => ({ ...f, student_name: e.target.value }))} className="input-field" required />
                      </div>
                      <div>
                        <label className="label">Phone Number *</label>
                        <input type="tel" value={inquiryForm.phone} onChange={(e) => setInquiryForm((f) => ({ ...f, phone: e.target.value }))} className="input-field" required />
                      </div>
                      <div>
                        <label className="label">Guardian Name</label>
                        <input type="text" value={inquiryForm.guardian_name} onChange={(e) => setInquiryForm((f) => ({ ...f, guardian_name: e.target.value }))} className="input-field" />
                      </div>
                      <div>
                        <label className="label">Interested Class / Course</label>
                        <input type="text" value={inquiryForm.class_interest} onChange={(e) => setInquiryForm((f) => ({ ...f, class_interest: e.target.value }))} className="input-field" />
                      </div>
                    </div>
                    <div>
                      <label className="label">Message</label>
                      <textarea rows={3} value={inquiryForm.message} onChange={(e) => setInquiryForm((f) => ({ ...f, message: e.target.value }))} className="input-field resize-none" />
                    </div>
                    <button type="submit" disabled={submitting} className="btn-primary w-full justify-center">
                      <Send size={15} /> {submitting ? 'Submitting...' : 'Submit Admission Inquiry'}
                    </button>
                  </form>
                )}
              </div>
            </section>
          </>
        )}
      </main>

      <footer className="bg-brand-dark text-cream-300 py-6 px-4 text-xs text-center">
        Powered by <Link to="/" className="text-white font-semibold hover:underline">{BRAND.nameEn} ({BRAND.nameBn})</Link> ·{' '}
        <Link to="/login" className="hover:underline">Login</Link> ·{' '}
        <Link to="/register-centre" className="hover:underline">Register Your Centre</Link>
      </footer>
    </div>
  )
}

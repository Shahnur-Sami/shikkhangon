import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  FileText,
  GraduationCap,
  Layers,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import SaasNavbar from '../components/saas/SaasNavbar'
import SaasFooter from '../components/saas/SaasFooter'
import { BRAND } from '../config/brand'
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  formatBdt,
  loadConfigurablePlans,
  type PlanDisplaySpec,
} from '../config/plans'
import { useLanguage } from '../contexts/LanguageContext'

export default function HomePage() {
  const { lang, t } = useLanguage()
  const [plans, setPlans] = useState<PlanDisplaySpec[]>(DEFAULT_SUBSCRIPTION_PLANS)
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  useEffect(() => {
    loadConfigurablePlans().then((res) => setPlans(res.plans))
  }, [])

  const features = [
    {
      icon: ShieldCheck,
      title: t('Strict Multi-Tenant Isolation', 'শক্তিশালী মাল্টি-টেন্যান্ট নিরাপত্তা'),
      desc: t(
        'Every coaching centre runs in its own isolated PostgreSQL & storage workspace guarded by Row Level Security.',
        'প্রতিটি কোচিং সেন্টারের শিক্ষার্থী, শিক্ষক ও ফাইল Row Level Security দ্বারা সম্পূর্ণ আলাদা ও সুরক্ষিত থাকে।'
      ),
    },
    {
      icon: Layers,
      title: t('Classes, Batches & Subjects', 'শ্রেণী, ব্যাচ ও বিষয় ব্যবস্থাপনা'),
      desc: t(
        'Organize SSC, HSC, admission, or online cohorts into structured batches with teacher assignments.',
        'এসএসসি, এইচএসসি, ভর্তি বা অনলাইন কোচিংয়ের জন্য আলাদা ব্যাচ ও শিক্ষক নির্ধারণ করুন সহজেই।'
      ),
    },
    {
      icon: BookOpen,
      title: t('Private Study Material Vault', 'সুরক্ষিত স্টাডি ম্যাটেরিয়াল'),
      desc: t(
        'Share PDF notes, slides, and question banks via time-limited signed URLs restricted to enrolled students.',
        'শুধুমাত্র অনুমোদিত ও নির্দিষ্ট ব্যাচের শিক্ষার্থীদের জন্য পিডিএফ নোট, লেকচার স্লাইড ও প্রশ্নব্যাংক।'
      ),
    },
    {
      icon: FileText,
      title: t('Assignments & Grading', 'অ্যাসাইনমেন্ট ও মূল্যায়ন'),
      desc: t(
        'Publish homework with deadlines, collect student uploads privately, and release marks and remarks.',
        'ডেডলাইনসহ অ্যাসাইনমেন্ট দিন, শিক্ষার্থীদের ফাইল সংগ্রহ করুন এবং নম্বর ও মন্তব্য প্রকাশ করুন।'
      ),
    },
    {
      icon: Bell,
      title: t('Targeted Notice Board', 'নোটিশ ও ঘোষণা বোর্ড'),
      desc: t(
        'Pin urgent announcements for students or teachers and track read confirmation across batches.',
        'শিক্ষার্থী বা শিক্ষকদের জন্য জরুরি নোটিশ পিন করুন এবং কে পড়েছে তা পর্যবেক্ষণ করুন।'
      ),
    },
    {
      icon: CalendarCheck,
      title: t('Attendance, Fees & Exams Ready', 'উপস্থিতি, বেতন ও পরীক্ষা'),
      desc: t(
        'Built-in roadmap modules for daily attendance, monthly tuition tracking, bKash/Nagad readiness, and exam results.',
        'দৈনিক উপস্থিতি, মাসিক বেতন হিসাব, বিকাশ/নগদ প্রস্তুতি এবং পরীক্ষার ফলাফল প্রকাশের জন্য প্রস্তুত।'
      ),
    },
  ]

  const benefits = [
    {
      title: t('Zero Technical Complexity', 'প্রযুক্তিগত জটিলতা ছাড়াই ব্যবহারযোগ্য'),
      desc: t(
        'Designed for coaching directors, teachers, and students in Bangladesh — clean Bangla & English workflows.',
        'বাংলাদেশের কোচিং পরিচালক, শিক্ষক ও শিক্ষার্থীদের জন্য সহজ বাংলা ও ইংরেজি ইন্টারফেস।'
      ),
    },
    {
      title: t('Dedicated Centre Portals', 'প্রতিটি ভূমিকার জন্য আলাদা পোর্টাল'),
      desc: t(
        'Separate workspaces for Centre Admins, Teachers, and Students so everyone sees only what they should.',
        'সেন্টার অ্যাডমিন, শিক্ষক এবং শিক্ষার্থীর জন্য পৃথক ড্যাশবোর্ড ও অনুমোদন ব্যবস্থা।'
      ),
    },
    {
      title: t('Affordable BDT Pricing', 'সাশ্রয়ী মাসিক প্যাকেজ'),
      desc: t(
        'Start small at ৳399/month with a 14-day free trial and upgrade seamlessly as student enrollment grows.',
        'মাত্র ৳৩৯৯/মাস থেকে ১৪ দিনের ফ্রি ট্রায়ালে শুরু করুন এবং শিক্ষার্থী বাড়লে সহজেই আপগ্রেড করুন।'
      ),
    },
  ]

  const steps = [
    {
      num: '01',
      title: t('Register Your Centre', 'সেন্টার নিবন্ধন করুন'),
      desc: t(
        'Submit your coaching centre details, unique URL slug, and preferred plan in under 3 minutes.',
        'আপনার প্রতিষ্ঠানের নাম, ইউনিক স্লাগ ও প্যাকেজ নির্বাচন করে নিবন্ধন জমা দিন।'
      ),
    },
    {
      num: '02',
      title: t('Platform Verification', 'প্ল্যাটফর্ম যাচাইকরণ'),
      desc: t(
        'Shikkhangon Super Admin verifies your institution to prevent unauthorized or duplicate workspaces.',
        'শিক্ষাঙ্গন সুপার অ্যাডমিন যাচাই করে আপনার কোচিং সেন্টার সক্রিয় করবেন।'
      ),
    },
    {
      num: '03',
      title: t('Set Up Batches & Team', 'ব্যাচ ও শিক্ষক যুক্ত করুন'),
      desc: t(
        'Configure classes, batches, branding, and invite teachers and students securely.',
        'শ্রেণী, ব্যাচ ও ব্র্যান্ডিং সেটআপ করে শিক্ষক ও শিক্ষার্থীদের আমন্ত্রণ জানান।'
      ),
    },
    {
      num: '04',
      title: t('Run Operations Smoothly', 'পূর্ণাঙ্গ পরিচালনা শুরু করুন'),
      desc: t(
        'Upload materials, assign coursework, publish notices, and scale your coaching academy online.',
        'স্টাডি ম্যাটেরিয়াল, অ্যাসাইনমেন্ট ও নোটিশ বোর্ডের মাধ্যমে স্মার্টভাবে কোচিং পরিচালনা করুন।'
      ),
    },
  ]

  const faqs = [
    {
      q: t('Can another coaching centre see my students or study materials?', 'অন্য কোনো কোচিং সেন্টার কি আমার শিক্ষার্থী বা নোট দেখতে পারবে?'),
      a: t(
        'No. Shikkhangon isolates every record and private file by centre_id at the PostgreSQL Row Level Security (RLS) and Storage policy layer.',
        'না। শিক্ষাঙ্গন-এ প্রতিটি ডেটা ও ফাইল PostgreSQL Row Level Security (RLS) এবং স্টোরেজ পলিসির মাধ্যমে centre_id অনুযায়ী সম্পূর্ণ আলাদা থাকে।'
      ),
    },
    {
      q: t('How long does centre approval take after registration?', 'নিবন্ধনের পর সেন্টার অনুমোদন হতে কত সময় লাগে?'),
      a: t(
        'New centres enter Pending Approval immediately upon registration and are reviewed by a Shikkhangon Super Admin so only genuine coaching institutes go live.',
        'নিবন্ধনের সাথে সাথে সেন্টারটি Pending Approval অবস্থায় যায় এবং সুপার অ্যাডমিনের যাচাইয়ের পর সক্রিয় করা হয়।'
      ),
    },
    {
      q: t('Do teachers and students need separate apps?', 'শিক্ষক ও শিক্ষার্থীদের কি আলাদা অ্যাপ ব্যবহার করতে হবে?'),
      a: t(
        'No. Everyone signs in through Shikkhangon and is automatically routed to their Centre Admin, Teacher, or Student portal — with a Centre Switcher if a teacher works at multiple institutes.',
        'না। সবাই একই প্ল্যাটফর্মে লগইন করে নিজ নিজ ভূমিকা অনুযায়ী অ্যাডমিন, শিক্ষক বা শিক্ষার্থী পোর্টালে প্রবেশ করতে পারবেন।'
      ),
    },
    {
      q: t('Will bKash and Nagad payments be supported?', 'বিকাশ ও নগদ পেমেন্ট কি সমর্থিত হবে?'),
      a: t(
        'Yes. Subscription plans and payment records are already structured in BDT (৳) for bKash, Nagad, and manual verification; online checkout integration will be enabled in an upcoming phase.',
        'হ্যাঁ। আমাদের সাবস্ক্রিপশন ও পেমেন্ট আর্কিটেকচার বিকাশ, নগদ ও ম্যানুয়াল যাচাইয়ের জন্য প্রস্তুত; পরবর্তী ধাপে অনলাইন পেমেন্ট গেটওয়ে যুক্ত হবে।'
      ),
    },
  ]

  const bnClass = lang === 'bn' ? 'bengali' : ''

  return (
    <div className="min-h-screen bg-cream-100 dark:bg-zinc-950 text-brand-dark dark:text-zinc-100">
      <SaasNavbar />

      {/* HERO SECTION */}
      <section className="relative overflow-hidden border-b border-cream-200 dark:border-zinc-800">
        <div className="vector-bg absolute inset-0 pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 lg:py-24 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="min-w-0 lg:col-span-7">
              <div className="inline-flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-2xl sm:rounded-full bg-white dark:bg-zinc-900 border border-cream-300 dark:border-zinc-700 text-xs font-semibold mb-5 sm:mb-6 shadow-sm max-w-full min-w-0">
                <Sparkles size={14} className="text-brand-red flex-shrink-0" />
                <span className={`min-w-0 leading-snug break-words ${bnClass}`}>
                  {t(
                    'Built for Coaching Centres Across Bangladesh',
                    'বাংলাদেশের কোচিং সেন্টারগুলোর জন্য আধুনিক SaaS প্ল্যাটফর্ম'
                  )}
                </span>
              </div>

              {lang === 'bn' ? (
                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.2] sm:leading-[1.12] mb-5 break-words bengali">
                  আপনার পুরো কোচিং সেন্টার পরিচালনা করুন{' '}
                  <span className="text-brand-red">{BRAND.nameBn}</span>
                </h1>
              ) : (
                <h1 className="text-3xl sm:text-5xl lg:text-[2.75rem] xl:text-[3.25rem] font-extrabold tracking-tight leading-[1.18] sm:leading-[1.12] mb-5 break-words">
                  Run Your Entire Coaching
                  <br className="hidden lg:inline" />{' '}
                  Centre on <span className="text-brand-red">{BRAND.nameEn}</span>
                </h1>
              )}

              <p className={`text-base sm:text-lg text-brand-dark/75 dark:text-zinc-300 leading-relaxed max-w-2xl mb-7 sm:mb-8 break-words ${bnClass}`}>
                {t(
                  'A secure multi-tenant platform where small, medium, and large coaching institutes manage students, teachers, batches, study materials, assignments, notices, and growth from one clean dashboard.',
                  'ছোট, মাঝারি ও বড় কোচিং সেন্টারের শিক্ষার্থী, শিক্ষক, ব্যাচ, স্টাডি ম্যাটেরিয়াল, অ্যাসাইনমেন্ট ও নোটিশ পরিচালনা করুন একটি সুরক্ষিত ও সহজ প্ল্যাটফর্ম থেকে।'
                )}
              </p>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-3.5 mb-8">
                <Link to="/register-centre" className="btn-primary w-full sm:w-auto px-4 sm:px-6 text-sm sm:text-base text-center min-w-0">
                  <Building2 size={18} className="flex-shrink-0" />
                  <span className={`break-words ${bnClass}`}>{t('Register Your Coaching Centre', 'কোচিং সেন্টার নিবন্ধন করুন')}</span>
                  <ArrowRight size={17} className="flex-shrink-0" />
                </Link>
                <Link to="/pricing" className="btn-outline w-full sm:w-auto px-4 sm:px-6 text-sm sm:text-base text-center min-w-0">
                  <CreditCard size={18} className="flex-shrink-0" />
                  <span className={`break-words ${bnClass}`}>{t('View Plans (From ৳399/mo)', 'প্যাকেজ দেখুন (৳৩৯৯ থেকে)')}</span>
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center sm:justify-start px-3 sm:px-4 py-2.5 sm:py-3 text-sm font-semibold text-brand-dark/80 dark:text-zinc-300 hover:text-brand-red text-center"
                >
                  {t('Already registered? Login →', 'অ্যাকাউন্ট আছে? লগইন →')}
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 sm:gap-x-6 gap-y-2.5 text-[13px] font-medium text-brand-dark/75 dark:text-zinc-300">
                <span className="inline-flex items-center gap-2 min-w-0 max-w-full py-0.5 leading-normal">
                  <CheckCircle2 size={15} className="text-green-600 flex-shrink-0" />
                  <span
                    className={`min-w-0 leading-normal break-words ${
                      lang === 'bn' ? "font-['Noto_Sans_Bengali','Nirmala_UI',system-ui,sans-serif]" : ''
                    }`}
                  >
                    {t('14-Day Free Trial', '১৪ দিনের ফ্রি ট্রায়াল')}
                  </span>
                </span>
                <span className="inline-flex items-center gap-2 min-w-0 max-w-full py-0.5 leading-normal">
                  <Lock size={15} className="text-brand-red flex-shrink-0" />
                  <span
                    className={`min-w-0 leading-normal break-words ${
                      lang === 'bn' ? "font-['Noto_Sans_Bengali','Nirmala_UI',system-ui,sans-serif]" : ''
                    }`}
                  >
                    {t('Database-Enforced Tenant Isolation', 'সুরক্ষিত ডেটাবেজ আইসোলেশন')}
                  </span>
                </span>
                <span className="inline-flex items-center gap-2 min-w-0 max-w-full py-0.5 leading-normal">
                  <Users size={15} className="text-blue-600 flex-shrink-0" />
                  <span
                    className={`min-w-0 leading-normal break-words ${
                      lang === 'bn' ? "font-['Noto_Sans_Bengali','Nirmala_UI',system-ui,sans-serif]" : ''
                    }`}
                  >
                    {t('Admin, Teacher & Student Portals', 'অ্যাডমিন, শিক্ষক ও শিক্ষার্থী পোর্টাল')}
                  </span>
                </span>
              </div>
            </div>

            {/* SaaS Architecture Preview Panel */}
            <div className="min-w-0 lg:col-span-5">
              <div className="card p-4 sm:p-6 shadow-xl border-cream-300 dark:border-zinc-800 space-y-4 min-w-0">
                <div className="flex flex-wrap items-start sm:items-center justify-between gap-2.5 border-b border-cream-200 dark:border-zinc-800 pb-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand-red break-words">
                      {BRAND.nameEn} · <span className="bengali">{BRAND.nameBn}</span>
                    </p>
                    <h2 className={`font-bold text-base break-words ${bnClass}`}>
                      {t('Multi-Tenant Workspace Architecture', 'মাল্টি-টেন্যান্ট ওয়ার্কস্পেস')}
                    </h2>
                  </div>
                  <span className="badge-cream text-xs flex-shrink-0 whitespace-nowrap">BDT (৳)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                  {[
                    {
                      icon: Building2,
                      title: t('Independent Centre Environments', 'স্বতন্ত্র সেন্টার এনভায়রনমেন্ট'),
                      sub: t(
                        'Dedicated centre workspace · Admin, Teacher & Student portals',
                        'স্বতন্ত্র সেন্টার ওয়ার্কস্পেস · অ্যাডমিন, শিক্ষক ও শিক্ষার্থী পোর্টাল'
                      ),
                    },
                    {
                      icon: GraduationCap,
                      title: t('Role-Based Access Control', 'ভূমিকাভিত্তিক অ্যাক্সেস কন্ট্রোল'),
                      sub: t(
                        'Super Admin, Centre Admin, Teacher & Student roles',
                        'সুপার অ্যাডমিন, সেন্টার অ্যাডমিন, শিক্ষক ও শিক্ষার্থী ভূমিকা'
                      ),
                    },
                    {
                      icon: Lock,
                      title: t('Private Document & Submission Storage', 'প্রাইভেট ফাইল ও সাবমিশন স্টোরেজ'),
                      sub: t(
                        'Private study materials and student submissions, isolated per centre',
                        'প্রতিটি সেন্টারের জন্য আলাদা ও সুরক্ষিত স্টাডি ম্যাটেরিয়াল ও সাবমিশন ফাইল'
                      ),
                    },
                    {
                      icon: Award,
                      title: t('Transparent Subscription Tiers', 'সাশ্রয়ী সাবস্ক্রিপশন প্ল্যান'),
                      sub: t(
                        'Starter ৳399 · Professional ৳799 · Business ৳1,499',
                        'স্টার্টার ৳৩৯৯ · প্রফেশনাল ৳৭৯৯ · বিজনেস ৳১,৪৯৯'
                      ),
                    },
                  ].map((row) => (
                    <div
                      key={row.title}
                      className="flex items-start gap-3 p-3 rounded-xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800 min-w-0"
                    >
                      <div className="w-9 h-9 rounded-lg bg-brand-red/10 text-brand-red flex items-center justify-center flex-shrink-0">
                        <row.icon size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className={`text-sm font-semibold break-words ${bnClass}`}>{row.title}</p>
                        <p className={`text-xs text-brand-dark/65 dark:text-zinc-400 leading-relaxed break-words [overflow-wrap:anywhere] ${bnClass}`}>
                          {row.sub}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TARGET INSTITUTIONS BAR */}
      <section className="bg-brand-dark text-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className={`text-xs uppercase tracking-wider text-cream-300 font-semibold ${bnClass}`}>
              {t('Designed For Every Coaching Model:', 'সব ধরনের কোচিং প্রতিষ্ঠানের জন্য:')}
            </span>
            <div className="flex flex-wrap gap-2">
              {[
                t('Small Coaching Centres', 'ছোট কোচিং'),
                t('Academic (Class 6–12)', 'একাডেমিক (৬ষ্ঠ–১২শ)'),
                t('University & Medical Admission', 'বিশ্ববিদ্যালয় ও মেডিকেল ভর্তি'),
                t('Large Institutes', 'বড় প্রতিষ্ঠান'),
                t('Online Academies', 'অনলাইন কোচিং'),
              ].map((tag) => (
                <span
                  key={tag}
                  className={`px-3 py-1 rounded-full bg-white/10 text-xs font-medium text-cream-100 ${bnClass}`}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FEATURES */}
      <section id="features" className="py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="badge-red text-xs mb-3">{t('Core Capabilities', 'মূল সুবিধাসমূহ')}</span>
            <h2 className={`section-title ${bnClass}`}>
              {t('Everything a Coaching Centre Needs in One Place', 'একটি কোচিং সেন্টারের প্রয়োজনীয় সবকিছু এক জায়গায়')}
            </h2>
            <p className={`section-subtitle text-base ${bnClass}`}>
              {t(
                'Purpose-built modules that replace scattered Facebook groups, spreadsheets, and manual registers.',
                'ফেসবুক গ্রুপ, স্প্রেডশিট ও কাগজের খাতার ঝামেলা বাদ দিয়ে আধুনিক ডিজিটাল ব্যবস্থাপনা।'
              )}
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => (
              <div key={f.title} className="card hover:shadow-md transition-shadow">
                <div className="w-11 h-11 rounded-xl bg-brand-red/10 text-brand-red flex items-center justify-center mb-4">
                  <f.icon size={22} />
                </div>
                <h3 className={`text-lg font-bold mb-2 ${bnClass}`}>{f.title}</h3>
                <p className={`text-sm text-brand-dark/70 dark:text-zinc-400 leading-relaxed ${bnClass}`}>
                  {f.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* BENEFITS */}
      <section className="py-16 bg-white dark:bg-zinc-900 border-y border-cream-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-3 gap-8">
            {benefits.map((b) => (
              <div key={b.title} className="p-6 rounded-2xl bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800">
                <CheckCircle2 size={24} className="text-brand-red mb-3" />
                <h3 className={`text-lg font-bold mb-2 ${bnClass}`}>{b.title}</h3>
                <p className={`text-sm text-brand-dark/70 dark:text-zinc-400 leading-relaxed ${bnClass}`}>{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how-it-works" className="py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className={`section-title ${bnClass}`}>{t('How Shikkhangon Works', 'শিক্ষাঙ্গন যেভাবে কাজ করে')}</h2>
            <p className={`section-subtitle text-base ${bnClass}`}>
              {t('Launch your coaching portal in four structured steps.', 'চারটি সহজ ধাপে আপনার কোচিং সেন্টার অনলাইনে আনুন।')}
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((s) => (
              <div key={s.num} className="card relative">
                <span className="text-3xl font-black text-brand-red/25 font-mono">{s.num}</span>
                <h3 className={`font-bold text-base mt-2 mb-2 ${bnClass}`}>{s.title}</h3>
                <p className={`text-sm text-brand-dark/70 dark:text-zinc-400 leading-relaxed ${bnClass}`}>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SUBSCRIPTION PLANS PREVIEW */}
      <section className="py-16 bg-white dark:bg-zinc-900 border-y border-cream-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className={`section-title ${bnClass}`}>
              {t('Simple Monthly Pricing in BDT (৳)', 'সহজ মাসিক সাবস্ক্রিপশন প্ল্যান (৳)')}
            </h2>
            <p className={`section-subtitle text-base ${bnClass}`}>
              {t('Start with a 14-day free trial. No hidden setup fee.', '১৪ দিনের ফ্রি ট্রায়ালসহ শুরু করুন। কোনো গোপন চার্জ নেই।')}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <div
                key={plan.code}
                className={`card flex flex-col justify-between ${
                  plan.highlighted
                    ? 'border-2 border-brand-red shadow-lg relative'
                    : ''
                }`}
              >
                <div>
                  {plan.highlighted && (
                    <span className="badge-red text-xs mb-3">{t('Most Popular', 'সবচেয়ে জনপ্রিয়')}</span>
                  )}
                  <h3 className="text-xl font-bold">
                    {lang === 'bn' ? plan.nameBn : plan.nameEn}
                  </h3>
                  <p className={`text-xs text-brand-dark/60 dark:text-zinc-400 mt-1 ${bnClass}`}>
                    {lang === 'bn' ? plan.taglineBn : plan.taglineEn}
                  </p>
                  <div className="my-5">
                    <span className="text-4xl font-extrabold text-brand-dark dark:text-white">
                      {formatBdt(plan.monthlyPriceBdt)}
                    </span>
                    <span className="text-sm text-brand-dark/60 dark:text-zinc-400">
                      /{t('month', 'মাস')}
                    </span>
                  </div>
                  <ul className="space-y-2.5 mb-6">
                    {(lang === 'bn' ? plan.featuresBn : plan.featuresEn).map((feat) => (
                      <li key={feat} className={`flex items-start gap-2 text-sm ${bnClass}`}>
                        <CheckCircle2 size={16} className="text-green-600 flex-shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to={`/register-centre?plan=${plan.code}`}
                  className={plan.highlighted ? 'btn-primary w-full justify-center' : 'btn-outline w-full justify-center'}
                >
                  {t('Start Free Trial', 'ফ্রি ট্রায়াল শুরু করুন')}
                </Link>
              </div>
            ))}
          </div>

          <div className="text-center mt-8">
            <Link to="/pricing" className="text-sm font-semibold text-brand-red hover:underline">
              {t('Compare full plan limits & yearly pricing →', 'বিস্তারিত প্ল্যান তুলনা ও বাৎসরিক মূল্য দেখুন →')}
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16 lg:py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className={`section-title text-center mb-10 ${bnClass}`}>
            {t('Frequently Asked Questions', 'সাধারণ জিজ্ঞাসা')}
          </h2>
          <div className="space-y-3">
            {faqs.map((item, idx) => {
              const isOpen = openFaq === idx
              return (
                <div key={item.q} className="card p-0 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 font-semibold"
                  >
                    <span className={bnClass}>{item.q}</span>
                    <ChevronDown
                      size={18}
                      className={`flex-shrink-0 transition-transform ${isOpen ? 'rotate-180 text-brand-red' : ''}`}
                    />
                  </button>
                  {isOpen && (
                    <div className={`px-6 pb-5 text-sm text-brand-dark/75 dark:text-zinc-300 leading-relaxed ${bnClass}`}>
                      {item.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* SUPPORT / CONTACT */}
      <section id="support" className="py-14 bg-brand-dark text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <Mail size={32} className="text-brand-red mx-auto mb-3" />
          <h2 className={`text-3xl font-bold mb-3 ${bnClass}`}>
            {t('Need Help Onboarding Your Coaching Centre?', 'আপনার কোচিং সেন্টার যুক্ত করতে সহায়তা প্রয়োজন?')}
          </h2>
          <p className={`text-cream-300 max-w-xl mx-auto mb-6 text-sm leading-relaxed ${bnClass}`}>
            {t(
              'Reach our onboarding team at support@shikkhangon.com or submit your coaching centre registration online.',
              'আমাদের সাপোর্ট টিমে ইমেইল করুন support@shikkhangon.com অথবা সরাসরি অনলাইনে সেন্টার নিবন্ধন করুন।'
            )}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/register-centre" className="btn-primary">
              {t('Register Coaching Centre', 'সেন্টার নিবন্ধন করুন')}
            </Link>
            <a href="mailto:support@shikkhangon.com" className="btn-outline border-white text-white hover:bg-white hover:text-brand-dark">
              support@shikkhangon.com
            </a>
          </div>
        </div>
      </section>

      <SaasFooter />
    </div>
  )
}

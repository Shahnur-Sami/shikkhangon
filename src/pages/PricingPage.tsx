import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Info, ShieldCheck } from 'lucide-react'
import SaasNavbar from '../components/saas/SaasNavbar'
import SaasFooter from '../components/saas/SaasFooter'
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  formatBdt,
  loadConfigurablePlans,
  type PlanDisplaySpec,
} from '../config/plans'
import { useLanguage } from '../contexts/LanguageContext'

export default function PricingPage() {
  const { lang, t } = useLanguage()
  const [plans, setPlans] = useState<PlanDisplaySpec[]>(DEFAULT_SUBSCRIPTION_PLANS)
  const [source, setSource] = useState<'database' | 'fallback_config'>('fallback_config')
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly')

  useEffect(() => {
    loadConfigurablePlans().then((res) => {
      setPlans(res.plans)
      setSource(res.source)
    })
  }, [])

  const bnClass = lang === 'bn' ? 'bengali' : ''

  return (
    <div className="min-h-screen bg-cream-100 dark:bg-zinc-950 text-brand-dark dark:text-zinc-100 flex flex-col">
      <SaasNavbar />

      <main className="flex-1 py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <span className="badge-red text-xs mb-3">{t('Shikkhangon SaaS Plans', 'শিক্ষাঙ্গন সাবস্ক্রিপশন প্ল্যান')}</span>
            <h1 className={`text-4xl font-extrabold mb-3 ${bnClass}`}>
              {t('Transparent Pricing Built for Bangladesh', 'বাংলাদেশের কোচিং সেন্টারের জন্য স্বচ্ছ মূল্য')}
            </h1>
            <p className={`text-brand-dark/70 dark:text-zinc-400 ${bnClass}`}>
              {t(
                'Every coaching centre starts with a 14-day free trial. Plan pricing and limits are centrally configurable.',
                'প্রতিটি নতুন সেন্টার ১৪ দিনের ফ্রি ট্রায়ালে শুরু করতে পারবে।'
              )}
            </p>

            {/* Billing Cycle Switch */}
            <div className="mt-6 inline-flex items-center p-1 rounded-xl bg-white dark:bg-zinc-900 border border-cream-200 dark:border-zinc-800 shadow-sm">
              <button
                type="button"
                onClick={() => setCycle('monthly')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  cycle === 'monthly'
                    ? 'bg-brand-dark text-white dark:bg-brand-red'
                    : 'text-brand-dark/70 dark:text-zinc-400'
                }`}
              >
                {t('Monthly', 'মাসিক')}
              </button>
              <button
                type="button"
                onClick={() => setCycle('yearly')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  cycle === 'yearly'
                    ? 'bg-brand-dark text-white dark:bg-brand-red'
                    : 'text-brand-dark/70 dark:text-zinc-400'
                }`}
              >
                {t('Yearly (2 Months Free)', 'বাৎসরিক (২ মাস ফ্রি)')}
              </button>
            </div>
          </div>

          {source === 'fallback_config' && (
            <div className="max-w-3xl mx-auto mb-8 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-300">
              <Info size={16} className="flex-shrink-0" />
              <span>
                Displaying configured baseline plans (`src/config/plans.ts`). Live database pricing loads automatically once Supabase is connected.
              </span>
            </div>
          )}

          {/* Plan Cards */}
          <div className="grid md:grid-cols-3 gap-6 mb-14">
            {plans.map((plan) => {
              const price = cycle === 'monthly' ? plan.monthlyPriceBdt : plan.yearlyPriceBdt
              return (
                <div
                  key={plan.code}
                  className={`card flex flex-col justify-between ${
                    plan.highlighted ? 'border-2 border-brand-red shadow-xl' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h2 className="text-2xl font-bold">{lang === 'bn' ? plan.nameBn : plan.nameEn}</h2>
                      {plan.highlighted && <span className="badge-red text-xs">{t('Recommended', 'প্রস্তাবিত')}</span>}
                    </div>
                    <p className={`text-sm text-brand-dark/65 dark:text-zinc-400 mb-5 ${bnClass}`}>
                      {lang === 'bn' ? plan.taglineBn : plan.taglineEn}
                    </p>

                    <div className="pb-5 mb-5 border-b border-cream-200 dark:border-zinc-800">
                      <span className="text-4xl font-extrabold">{formatBdt(price)}</span>
                      <span className="text-sm text-brand-dark/60 dark:text-zinc-400">
                        /{cycle === 'monthly' ? t('month', 'মাস') : t('year', 'বছর')}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 mb-5 text-center">
                      <div className="p-2 rounded-lg bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800">
                        <div className="font-bold text-sm">{plan.maxStudents}</div>
                        <div className="text-[11px] text-brand-dark/60 dark:text-zinc-400">{t('Students', 'শিক্ষার্থী')}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800">
                        <div className="font-bold text-sm">{plan.maxTeachers}</div>
                        <div className="text-[11px] text-brand-dark/60 dark:text-zinc-400">{t('Teachers', 'শিক্ষক')}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-cream-50 dark:bg-zinc-950 border border-cream-200 dark:border-zinc-800">
                        <div className="font-bold text-sm">{Math.round(plan.maxStorageMb / 1024)} GB</div>
                        <div className="text-[11px] text-brand-dark/60 dark:text-zinc-400">{t('Storage', 'স্টোরেজ')}</div>
                      </div>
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
                    {t(`Choose ${plan.nameEn}`, `${plan.nameBn} বেছে নিন`)}
                  </Link>
                </div>
              )
            })}
          </div>

          {/* Comparison Table & Payment Note */}
          <div className="card overflow-hidden p-0 mb-8">
            <div className="p-5 border-b border-cream-200 dark:border-zinc-800">
              <h3 className="font-bold text-lg">{t('Plan Limits Comparison', 'প্ল্যান সীমা তুলনা')}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-cream-200 dark:border-zinc-800">
                    <th className="table-header">{t('Limit / Feature', 'সীমা / সুবিধা')}</th>
                    {plans.map((p) => (
                      <th key={p.code} className="table-header">{lang === 'bn' ? p.nameBn : p.nameEn}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-cream-100 dark:border-zinc-800">
                    <td className="table-cell font-medium">{t('Monthly Price', 'মাসিক মূল্য')}</td>
                    {plans.map((p) => <td key={p.code} className="table-cell font-bold">{formatBdt(p.monthlyPriceBdt)}</td>)}
                  </tr>
                  <tr className="border-b border-cream-100 dark:border-zinc-800">
                    <td className="table-cell font-medium">{t('Max Active Students', 'সর্বোচ্চ শিক্ষার্থী')}</td>
                    {plans.map((p) => <td key={p.code} className="table-cell">{p.maxStudents}</td>)}
                  </tr>
                  <tr className="border-b border-cream-100 dark:border-zinc-800">
                    <td className="table-cell font-medium">{t('Max Teachers', 'সর্বোচ্চ শিক্ষক')}</td>
                    {plans.map((p) => <td key={p.code} className="table-cell">{p.maxTeachers}</td>)}
                  </tr>
                  <tr>
                    <td className="table-cell font-medium">{t('Private File Storage', 'প্রাইভেট ফাইল স্টোরেজ')}</td>
                    {plans.map((p) => <td key={p.code} className="table-cell">{Math.round(p.maxStorageMb / 1024)} GB</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="card flex items-start gap-3 bg-white dark:bg-zinc-900">
            <ShieldCheck size={22} className="text-brand-red flex-shrink-0 mt-0.5" />
            <div className="text-sm text-brand-dark/75 dark:text-zinc-300">
              <p className="font-semibold text-brand-dark dark:text-white mb-1">
                {t('bKash, Nagad & Payment Gateway Readiness', 'বিকাশ, নগদ ও পেমেন্ট গেটওয়ে প্রস্তুতি')}
              </p>
              <p className={bnClass}>
                {t(
                  'Online payment processing is intentionally not active in Phase 2. Registering a centre starts a free 14-day trial pending Super Admin verification.',
                  'এই ধাপে অনলাইন পেমেন্ট প্রসেসিং চালু নেই। সেন্টার নিবন্ধনের মাধ্যমে আপনি ১৪ দিনের ফ্রি ট্রায়াল শুরু করতে পারবেন।'
                )}
              </p>
            </div>
          </div>
        </div>
      </main>

      <SaasFooter />
    </div>
  )
}

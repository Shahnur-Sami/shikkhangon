import { Link } from 'react-router-dom'
import { Mail, MapPin, ShieldCheck } from 'lucide-react'
import { BRAND } from '../../config/brand'
import { useLanguage } from '../../contexts/LanguageContext'

export default function SaasFooter() {
  const { lang, t } = useLanguage()

  return (
    <footer className="bg-brand-dark text-cream-100 border-t border-zinc-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-brand-red flex items-center justify-center font-bold text-white text-lg">
                S
              </div>
              <div>
                <div className="font-bold text-lg text-white">
                  {BRAND.nameEn} <span className="bengali text-brand-red text-base">({BRAND.nameBn})</span>
                </div>
                <div className="text-xs text-cream-300">{BRAND.taglineEn}</div>
              </div>
            </div>
            <p className={`text-sm text-cream-300 leading-relaxed ${lang === 'bn' ? 'bengali' : ''}`}>
              {t(
                'A secure multi-tenant SaaS platform built for coaching centres across Bangladesh — manage students, teachers, batches, materials, exams, and fees in one workspace.',
                'বাংলাদেশের কোচিং সেন্টারগুলোর জন্য নির্মিত একটি সুরক্ষিত মাল্টি-টেন্যান্ট প্ল্যাটফর্ম — শিক্ষার্থী, শিক্ষক, ব্যাচ, স্টাডি ম্যাটেরিয়াল ও সব কার্যক্রম এক জায়গায়।'
              )}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              {t('Platform', 'প্ল্যাটফর্ম')}
            </h3>
            <ul className="space-y-2.5 text-sm text-cream-300">
              <li><a href="/#features" className="hover:text-brand-red transition-colors">{t('Features', 'বৈশিষ্ট্যসমূহ')}</a></li>
              <li><Link to="/pricing" className="hover:text-brand-red transition-colors">{t('Pricing (BDT)', 'প্যাকেজ ও মূল্য')}</Link></li>
              <li><Link to="/register-centre" className="hover:text-brand-red transition-colors">{t('Register Coaching Centre', 'সেন্টার নিবন্ধন')}</Link></li>
              <li><Link to="/login" className="hover:text-brand-red transition-colors">{t('Portal Login', 'পোর্টাল লগইন')}</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              {t('Built For', 'যাদের জন্য')}
            </h3>
            <ul className="space-y-2.5 text-sm text-cream-300">
              <li>{t('Academic Coaching Centres', 'একাডেমিক কোচিং সেন্টার')}</li>
              <li>{t('Admission & BCS Institutes', 'ভর্তি ও অ্যাডমিশন কোচিং')}</li>
              <li>{t('Online Tutoring Academies', 'অনলাইন কোচিং প্রতিষ্ঠান')}</li>
              <li>{t('Multi-Batch Science & HSC Centres', 'একাধিক ব্যাচভিত্তিক প্রতিষ্ঠান')}</li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              {t('Contact & Security', 'যোগাযোগ ও নিরাপত্তা')}
            </h3>
            <ul className="space-y-3 text-sm text-cream-300">
              <li className="flex items-center gap-2.5">
                <Mail size={15} className="text-brand-red flex-shrink-0" />
                <span>support@shikkhangon.com</span>
              </li>
              <li className="flex items-center gap-2.5">
                <MapPin size={15} className="text-brand-red flex-shrink-0" />
                <span>{t('Dhaka, Bangladesh', 'ঢাকা, বাংলাদেশ')}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <ShieldCheck size={15} className="text-green-400 flex-shrink-0" />
                <span>{t('PostgreSQL RLS Tenant Isolation', 'PostgreSQL RLS টেন্যান্ট সুরক্ষা')}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-cream-300">
          <p>
            © {new Date().getFullYear()} {BRAND.nameEn} (<span className="bengali">{BRAND.nameBn}</span>). All rights reserved.
          </p>
          <div className="flex items-center gap-4">
            <Link to="/pricing" className="hover:text-white">Pricing</Link>
            <Link to="/register-centre" className="hover:text-white">Register Centre</Link>
            <Link to="/login" className="hover:text-white">Sign In</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}

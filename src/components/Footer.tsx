import { Link } from 'react-router-dom'
import { Phone, MapPin, Mail, ExternalLink } from 'lucide-react'

export default function Footer() {
  return (
    <footer className="bg-brand-dark text-cream-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand */}
          <div className="lg:col-span-1">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-brand-red rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-xl" style={{ fontFamily: 'serif' }}>V</span>
              </div>
              <div>
                <div className="text-white font-bold text-lg">Vector Academy</div>
                <div className="text-brand-red text-xs italic">A Direction to Excellence</div>
              </div>
            </div>
            <p className="text-cream-300 text-sm leading-relaxed bengali">
              চুয়েটের শিক্ষার্থী দ্বারা পরিচালিত নবম শ্রেণীর বিজ্ঞান বিভাগের কোচিং সেন্টার।
              শীর্ষস্থানীয় কলেজে ভর্তি যুদ্ধে এগিয়ে যান অভিজ্ঞদের সাথে।
            </p>
          </div>

          {/* Quick links */}
          <div>
            <h3 className="text-white font-semibold text-sm uppercase tracking-wider mb-4">Quick Links</h3>
            <ul className="space-y-2.5">
              {[
                { to: '/about', label: 'আমাদের সম্পর্কে' },
                { to: '/subjects', label: 'বিষয়সমূহ' },
                { to: '/teachers', label: 'শিক্ষকমণ্ডলী' },
                { to: '/admission', label: 'ভর্তি তথ্য' },
                { to: '/contact', label: 'যোগাযোগ' },
              ].map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="text-cream-300 hover:text-brand-red transition-colors text-sm bengali flex items-center gap-1.5"
                  >
                    <span className="text-brand-red">›</span>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Subjects */}
          <div>
            <h3 className="text-white font-semibold text-sm uppercase tracking-wider mb-4">বিষয়সমূহ</h3>
            <ul className="space-y-2.5">
              {[
                '১. পদার্থবিজ্ঞান',
                '২. রসায়ন',
                '৩. উচ্চতর গণিত',
                '৪. সাধারণ গণিত',
              ].map((s) => (
                <li key={s} className="text-cream-300 text-sm bengali flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-brand-red inline-block" />
                  {s}
                </li>
              ))}
            </ul>
            <div className="mt-4 p-3 bg-white/5 rounded-lg border border-white/10">
              <p className="text-xs text-cream-300 bengali">
                📚 ভর্তি হলে অধ্যায়ভিত্তিক প্রশ্নব্যাংক ফ্রি!
              </p>
            </div>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-white font-semibold text-sm uppercase tracking-wider mb-4">যোগাযোগ</h3>
            <ul className="space-y-3">
              <li>
                <a href="tel:01979615751" className="flex items-center gap-3 text-cream-300 hover:text-brand-red transition-colors group">
                  <div className="w-8 h-8 rounded-lg bg-brand-red/20 flex items-center justify-center group-hover:bg-brand-red/30 transition-colors">
                    <Phone size={14} className="text-brand-red" />
                  </div>
                  <span className="text-sm font-medium">01979-615751</span>
                </a>
              </li>
              <li>
                <a href="tel:01894344685" className="flex items-center gap-3 text-cream-300 hover:text-brand-red transition-colors group">
                  <div className="w-8 h-8 rounded-lg bg-brand-red/20 flex items-center justify-center group-hover:bg-brand-red/30 transition-colors">
                    <Phone size={14} className="text-brand-red" />
                  </div>
                  <span className="text-sm font-medium">01894-344685</span>
                </a>
              </li>
              <li className="flex items-start gap-3 text-cream-300">
                <div className="w-8 h-8 rounded-lg bg-brand-red/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <MapPin size={14} className="text-brand-red" />
                </div>
                <div>
                  <p className="text-sm font-medium bengali">বিজিসির দক্ষিণ গেইটের বিপরীত পাশে</p>
                  <p className="text-xs text-cream-300 mt-0.5">Opposite the South Gate of BGC</p>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row justify-between items-center gap-4">
          <p className="text-cream-300 text-sm">
            &copy; {new Date().getFullYear()} Vector Academy. All rights reserved.
          </p>
          <div className="flex items-center gap-6">
            <Link to="/login" className="text-cream-300 hover:text-brand-red text-sm transition-colors">
              Student Login
            </Link>
            <a href="/admin/dashboard" className="text-cream-300 hover:text-brand-red text-sm transition-colors">
              Admin
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}

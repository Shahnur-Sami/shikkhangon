import { Link } from 'react-router-dom'
import { Phone, MapPin, ArrowRight, BookOpen, Users, Award, Star, CheckCircle } from 'lucide-react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'

const subjects = [
  { number: '১', name: 'পদার্থবিজ্ঞান', en: 'Physics', icon: '⚛️' },
  { number: '২', name: 'রসায়ন', en: 'Chemistry', icon: '🧪' },
  { number: '৩', name: 'উচ্চতর গণিত', en: 'Higher Math', icon: '📐' },
  { number: '৪', name: 'সাধারণ গণিত', en: 'General Math', icon: '➕' },
]

const teachers = [
  { name: 'মোহাম্মদ ফাহাদ', nameEn: 'Mohammad Fahad', uni: 'CUET', dept: 'CSE', color: '#C83B22' },
  { name: 'শাহনুর আলম', nameEn: 'Shahnur Alam', uni: 'CUET', dept: 'ETE', color: '#C83B22' },
  { name: 'ওয়াসিফ রোহান', nameEn: 'Wasif Rohan', uni: 'CUET', dept: 'CIVIL', color: '#C83B22' },
  { name: 'বিজয় দাশ', nameEn: 'Bijoy Das', uni: 'USTC', dept: 'EEE', color: '#151518' },
]

const features = [
  { icon: BookOpen, title: '২৪টি লেকচার', subtitle: 'প্রতি মাসে', en: '24 lectures per month' },
  { icon: Users, title: 'সীমিত আসন', subtitle: 'ছোট ব্যাচ', en: 'Limited seats' },
  { icon: Award, title: 'প্রশ্নব্যাংক ফ্রি', subtitle: 'ভর্তির সাথে', en: 'Free question bank' },
  { icon: Star, title: 'চুয়েটের শিক্ষার্থী', subtitle: 'অভিজ্ঞ শিক্ষক', en: 'CUET students' },
]

export default function HomePage() {
  return (
    <div className="min-h-screen bg-cream-100">
      <Navbar />

      {/* Hero Section */}
      <section className="relative compass-bg overflow-hidden">
        <div className="vector-bg absolute inset-0 pointer-events-none" />
        
        {/* Decorative circles like the banner */}
        <div className="absolute top-1/2 right-0 -translate-y-1/2 w-[500px] h-[500px] rounded-full border border-brand-dark/5 pointer-events-none translate-x-1/4" />
        <div className="absolute top-1/2 right-0 -translate-y-1/2 w-[380px] h-[380px] rounded-full border border-brand-dark/5 pointer-events-none translate-x-1/4" />
        <div className="absolute top-1/2 right-0 -translate-y-1/2 w-[260px] h-[260px] rounded-full border border-brand-dark/5 pointer-events-none translate-x-1/4" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24 relative z-10">
          <div className="max-w-4xl">
            {/* Badge */}
            <div className="flex items-center gap-3 mb-6 flex-wrap">
              <span className="badge-dark bengali text-xs">নবম শ্রেণী · বিজ্ঞান বিভাগ</span>
              <span className="badge-red bengali text-xs animate-pulse-soft">৩০০ ছাড়ে ভর্তি চলছে</span>
            </div>

            {/* Main heading - inspired by poster */}
            <h1 className="mb-4">
              <span className="bengali font-bold leading-tight block" style={{ fontSize: 'clamp(3rem, 8vw, 6rem)', color: '#C83B22', lineHeight: 1.1 }}>
                চুয়েট
              </span>
              <span className="bengali font-bold leading-tight text-brand-dark block" style={{ fontSize: 'clamp(1.8rem, 4vw, 3rem)', lineHeight: 1.2 }}>
                এর শিক্ষার্থী দ্বারা পরিচালিত
              </span>
            </h1>

            <p className="bengali text-brand-dark/70 text-lg mb-8 max-w-xl leading-relaxed">
              শীর্ষস্থানীয় কলেজে ভর্তি যুদ্ধে এগিয়ে যান অভিজ্ঞদের সাথে।
              পদার্থবিজ্ঞান, রসায়ন ও গণিতে দক্ষতা অর্জন করুন।
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-wrap gap-3 mb-10">
              <Link to="/admission" className="btn-primary text-base">
                <span className="bengali">ভর্তি হোন</span>
                <ArrowRight size={18} />
              </Link>
              <Link to="/contact" className="btn-outline text-base">
                <Phone size={18} />
                <span className="bengali">যোগাযোগ করুন</span>
              </Link>
            </div>

            {/* Subject pills */}
            <div className="flex flex-wrap gap-2">
              {subjects.map((s) => (
                <div
                  key={s.number}
                  className="flex items-center gap-2 px-4 py-2 bg-white rounded-lg border border-cream-200 shadow-sm hover:border-brand-red/30 transition-colors cursor-default"
                >
                  <span className="text-brand-red text-xs font-bold">{s.number}</span>
                  <span className="text-brand-dark text-sm font-semibold bengali">{s.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Features Bar */}
      <section className="bg-brand-dark py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f) => (
              <div key={f.title} className="flex items-center gap-3">
                <div className="w-10 h-10 bg-brand-red/20 rounded-lg flex items-center justify-center flex-shrink-0">
                  <f.icon size={20} className="text-brand-red" />
                </div>
                <div>
                  <div className="text-white font-bold text-sm bengali">{f.title}</div>
                  <div className="text-cream-300 text-xs bengali">{f.subtitle}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Admission Notice */}
      <section className="py-14 bg-cream-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-2xl shadow-sm border border-cream-200 p-8 lg:p-10 relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1 h-full bg-brand-red rounded-l-2xl" />
            <div className="pl-4">
              <div className="flex items-start justify-between flex-wrap gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="badge-red bengali animate-pulse-soft">ভর্তি চলছে</span>
                    <span className="badge-cream bengali">আসন সংখ্যা সীমিত</span>
                  </div>
                  <h2 className="bengali text-3xl font-bold text-brand-dark mb-2">ব্যাচ শুরু জানুয়ারি</h2>
                  <p className="bengali text-brand-dark/70 leading-relaxed">
                    প্রথম সপ্তাহ থেকে ক্লাস শুরু। প্রতি মাসে ২৪টি লেকচার।<br />
                    <strong className="text-brand-red">বিশেষ অফার:</strong> ভর্তি হলে অধ্যায়ভিত্তিক প্রশ্নব্যাংক সম্পূর্ণ ফ্রি!
                  </p>
                </div>
                <div className="text-center">
                  <div className="text-brand-dark/40 line-through text-lg bengali">১৫০০৳</div>
                  <div className="bengali font-bold text-4xl text-brand-red">১২০০৳</div>
                  <div className="text-xs text-brand-dark/60 bengali">মাসিক বেতন</div>
                  <p className="text-xs text-brand-dark/50 mt-1 bengali">(মূল্য পরিবর্তনযোগ্য)</p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/admission" className="btn-primary">
                  <span className="bengali">এখনই ভর্তি হোন</span>
                  <ArrowRight size={16} />
                </Link>
                <a href="tel:01979615751" className="btn-outline">
                  <Phone size={16} />
                  <span>01979-615751</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Teachers Section */}
      <section className="py-14 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="section-title bengali">শিক্ষক পরিচিতি</h2>
            <p className="section-subtitle bengali">চুয়েট ও ইউএসটিসির মেধাবী শিক্ষার্থীদের তত্ত্বাবধানে পড়াশোনা করুন</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {teachers.map((t) => (
              <div
                key={t.nameEn}
                className="card hover:shadow-md transition-all duration-300 hover:-translate-y-1 relative overflow-hidden group"
              >
                {/* Top accent */}
                <div className="absolute top-0 left-0 right-0 h-1 bg-brand-red" />

                {/* Avatar */}
                <div className="w-16 h-16 rounded-full bg-cream-100 border-2 border-cream-200 flex items-center justify-center mb-4 mx-auto">
                  <span className="text-2xl font-bold text-brand-dark">
                    {t.nameEn.charAt(0)}
                  </span>
                </div>

                <div className="text-center">
                  <h3 className="font-bold text-brand-dark bengali text-lg">{t.name}</h3>
                  <p className="text-gray-500 text-sm mt-0.5">{t.nameEn}</p>

                  <div className="mt-3 flex items-center justify-center gap-2">
                    <span className="text-brand-red font-bold text-sm">{t.uni}</span>
                    <span className="text-brand-dark/30">·</span>
                    <span className="text-brand-red font-bold text-sm">{t.dept}</span>
                  </div>

                  <div className="mt-3">
                    <span className="badge-cream text-xs">Ex-BGCian</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="text-center mt-8">
            <Link to="/teachers" className="btn-outline">
              <span className="bengali">সকল শিক্ষক দেখুন</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* Subjects Section */}
      <section className="py-14 bg-cream-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="section-title bengali">বিষয়সমূহ</h2>
            <p className="section-subtitle bengali">নবম শ্রেণীর বিজ্ঞান বিভাগের সকল বিষয়ে পারদর্শী হোন</p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
            {subjects.map((s) => (
              <div key={s.number} className="card text-center hover:shadow-md transition-all duration-300 hover:-translate-y-1">
                <div className="text-4xl mb-3">{s.icon}</div>
                <div className="text-brand-red font-bold text-sm mb-1">{s.number}</div>
                <h3 className="bengali font-bold text-brand-dark text-lg">{s.name}</h3>
                <p className="text-gray-500 text-xs mt-1">{s.en}</p>
              </div>
            ))}
          </div>

          {/* Offer box */}
          <div className="mt-8 bg-brand-red/5 border border-brand-red/20 rounded-xl p-6 flex items-start gap-4">
            <div className="text-3xl">📚</div>
            <div>
              <h4 className="font-bold text-brand-dark bengali text-lg">বিশেষ অফার!</h4>
              <p className="bengali text-brand-dark/70 mt-1">
                ভর্তি হলে সকল বিষয়ের অধ্যায়ভিত্তিক প্রশ্নব্যাংক সম্পূর্ণ বিনামূল্যে পাবেন।
                এই সুযোগ সীমিত সময়ের জন্য।
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Location & Contact */}
      <section className="py-14 bg-brand-dark text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="text-3xl font-bold mb-6">আমাদের খুঁজে পান</h2>
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 bg-brand-red rounded-lg flex items-center justify-center flex-shrink-0">
                    <MapPin size={20} />
                  </div>
                  <div>
                    <p className="bengali font-bold text-xl">বিজিসির দক্ষিণ গেইটের বিপরীত পাশে</p>
                    <p className="text-cream-300 text-sm mt-1">Opposite the South Gate of BGC, Chittagong</p>
                  </div>
                </div>

                <div className="flex items-center gap-4">
                  <a href="tel:01979615751" className="flex items-center gap-3 bg-white/10 hover:bg-brand-red/20 transition-colors rounded-xl px-5 py-3 group">
                    <Phone size={18} className="text-brand-red" />
                    <div>
                      <div className="text-xs text-cream-300">সরাসরি কল করুন</div>
                      <div className="font-bold">01979-615751</div>
                    </div>
                  </a>
                  <a href="tel:01894344685" className="flex items-center gap-3 bg-white/10 hover:bg-brand-red/20 transition-colors rounded-xl px-5 py-3 group">
                    <Phone size={18} className="text-brand-red" />
                    <div>
                      <div className="text-xs text-cream-300">সরাসরি কল করুন</div>
                      <div className="font-bold">01894-344685</div>
                    </div>
                  </a>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/admission" className="btn-primary">
                  <span className="bengali">ভর্তি হোন</span>
                  <ArrowRight size={16} />
                </Link>
                <Link to="/contact" className="btn-outline border-white text-white hover:bg-white hover:text-brand-dark">
                  <span className="bengali">যোগাযোগ</span>
                </Link>
              </div>
            </div>

            {/* Location Card */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6 min-h-[16rem] flex items-center justify-center">
              <div className="text-center space-y-3">
                <div className="w-14 h-14 bg-brand-red/20 rounded-full flex items-center justify-center mx-auto">
                  <MapPin size={28} className="text-brand-red" />
                </div>
                <p className="bengali font-bold text-white text-lg">বিজিসির দক্ষিণ গেইটের বিপরীত পাশে</p>
                <p className="text-cream-300 text-xs">Opposite the South Gate of BGC</p>
                <a
                  href="https://maps.google.com/?q=BGC+South+Gate+Chittagong"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-brand-red text-white rounded-lg text-sm font-semibold hover:bg-brand-red/90 transition-colors bengali"
                >
                  Google Maps এ অবস্থান দেখুন
                  <ArrowRight size={14} />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-14 bg-cream-100">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-brand-red/10 rounded-full mb-4">
            <span className="w-2 h-2 rounded-full bg-brand-red animate-pulse" />
            <span className="bengali text-brand-red font-semibold text-sm">ভর্তি চলছে</span>
          </div>
          <h2 className="bengali text-4xl font-bold text-brand-dark mb-4">
            আজই যোগ দিন Vector Academy-তে
          </h2>
          <p className="bengali text-brand-dark/70 text-lg mb-8 leading-relaxed">
            সীমিত আসন। দেরি না করে এখনই ভর্তির জন্য যোগাযোগ করুন।
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <Link to="/admission" className="btn-primary text-lg px-8 py-4">
              <span className="bengali">ভর্তির আবেদন করুন</span>
              <ArrowRight size={20} />
            </Link>
            <Link to="/login" className="btn-outline text-lg px-8 py-4">
              <span className="bengali">শিক্ষার্থী লগইন</span>
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}

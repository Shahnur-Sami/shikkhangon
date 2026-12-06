import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'

const subjects = [
  {
    number: '১',
    name: 'পদার্থবিজ্ঞান',
    en: 'Physics',
    icon: '⚛️',
    topics: ['গতি ও বল', 'শক্তি ও ক্ষমতা', 'তরঙ্গ ও শব্দ', 'আলো ও দৃষ্টি', 'তড়িৎ ও চুম্বক'],
    desc: 'পদার্থবিজ্ঞানের মৌলিক ধারণা থেকে শুরু করে জটিল সমস্যা সমাধান পর্যন্ত বিস্তারিতভাবে শেখানো হয়।',
  },
  {
    number: '২',
    name: 'রসায়ন',
    en: 'Chemistry',
    icon: '🧪',
    topics: ['পরমাণু গঠন', 'রাসায়নিক বন্ধন', 'জৈব রসায়ন', 'অম্ল ক্ষার', 'রেডক্স বিক্রিয়া'],
    desc: 'রসায়নের তাত্ত্বিক ও ব্যবহারিক দিক উভয়ই সমানভাবে গুরুত্ব দিয়ে পড়ানো হয়।',
  },
  {
    number: '৩',
    name: 'উচ্চতর গণিত',
    en: 'Higher Mathematics',
    icon: '📐',
    topics: ['বীজগণিত', 'ত্রিকোণমিতি', 'ক্যালকুলাস', 'ভেক্টর', 'জটিল সংখ্যা'],
    desc: 'উচ্চতর গণিতের সকল অধ্যায় ধাপে ধাপে এবং সহজবোধ্যভাবে শেখানো হয়।',
  },
  {
    number: '৪',
    name: 'সাধারণ গণিত',
    en: 'General Mathematics',
    icon: '➕',
    topics: ['পাটিগণিত', 'জ্যামিতি', 'পরিসংখ্যান', 'সেট ও ফাংশন', 'সম্ভাবনা'],
    desc: 'সাধারণ গণিতের সকল মৌলিক ধারণা এবং সমস্যা সমাধান পদ্ধতি শেখানো হয়।',
  },
]

export default function SubjectsPage() {
  return (
    <div className="min-h-screen bg-cream-100">
      <Navbar />

      <section className="bg-brand-dark text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="badge-red bengali mb-4 inline-block">নবম শ্রেণী · বিজ্ঞান বিভাগ</span>
          <h1 className="bengali text-4xl font-bold mb-4">বিষয়সমূহ</h1>
          <p className="bengali text-cream-300 text-lg max-w-xl leading-relaxed">
            Vector Academy-তে নবম শ্রেণীর বিজ্ঞান বিভাগের ৪টি মূল বিষয় পড়ানো হয়।
          </p>
        </div>
      </section>

      <section className="py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-6">
            {subjects.map((s) => (
              <div key={s.number} className="card hover:shadow-md transition-all duration-300">
                <div className="flex items-start gap-4">
                  <div className="text-5xl">{s.icon}</div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-brand-red font-bold text-xs">{s.number}</span>
                      <h3 className="bengali text-xl font-bold text-brand-dark">{s.name}</h3>
                      <span className="text-gray-400 text-sm">({s.en})</span>
                    </div>
                    <p className="bengali text-brand-dark/60 text-sm leading-relaxed mb-4">{s.desc}</p>
                    <div className="flex flex-wrap gap-2">
                      {s.topics.map((t) => (
                        <span key={t} className="badge-cream bengali text-xs">{t}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Offer */}
          <div className="mt-10 bg-brand-dark text-white rounded-2xl p-8 text-center">
            <div className="text-4xl mb-4">📚</div>
            <h3 className="bengali text-2xl font-bold mb-3">বিশেষ অফার</h3>
            <p className="bengali text-cream-300 max-w-xl mx-auto leading-relaxed mb-6">
              ভর্তি হলে সকল বিষয়ের অধ্যায়ভিত্তিক প্রশ্নব্যাংক সম্পূর্ণ বিনামূল্যে পাবেন।
              এই সুযোগ সীমিত সময়ের জন্য।
            </p>
            <Link to="/admission" className="btn-primary">
              <span className="bengali">এখনই ভর্তি হোন</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}

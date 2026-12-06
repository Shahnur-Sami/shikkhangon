import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { Target, BookOpen, Users, Star, CheckCircle } from 'lucide-react'

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-cream-100">
      <Navbar />

      {/* Hero */}
      <section className="bg-brand-dark text-white py-16 relative overflow-hidden">
        <div className="absolute inset-0 opacity-5" style={{ backgroundImage: 'radial-gradient(circle at 70% 50%, #C83B22 0%, transparent 60%)' }} />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="max-w-2xl">
            <span className="badge-red bengali mb-4 inline-block">আমাদের সম্পর্কে</span>
            <h1 className="bengali text-4xl font-bold mb-4">Vector Academy</h1>
            <p className="text-cream-300 bengali text-lg leading-relaxed">
              A Direction to Excellence — শীর্ষস্থানীয় শিক্ষার্থীদের হাতে নবম শ্রেণীর বিজ্ঞান বিভাগের সেরা কোচিং।
            </p>
          </div>
        </div>
      </section>

      {/* Mission */}
      <section className="py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <h2 className="bengali text-3xl font-bold text-brand-dark mb-6">আমাদের লক্ষ্য</h2>
              <div className="space-y-4">
                {[
                  'নবম শ্রেণীর শিক্ষার্থীদের বিজ্ঞান বিষয়ে দৃঢ় ভিত্তি তৈরি করা।',
                  'শীর্ষস্থানীয় কলেজে ভর্তির জন্য প্রস্তুত করা।',
                  'পরীক্ষার ভয় দূর করে আত্মবিশ্বাসী করে তোলা।',
                  'প্রতিটি অধ্যায়ের গভীর বোঝাপড়া নিশ্চিত করা।',
                ].map((item, i) => (
                  <div key={i} className="flex items-start gap-3">
                    <CheckCircle size={20} className="text-brand-red flex-shrink-0 mt-0.5" />
                    <p className="bengali text-brand-dark/80 leading-relaxed">{item}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {[
                { icon: Target, title: 'লক্ষ্যভিত্তিক', desc: 'ভর্তি পরীক্ষার লক্ষ্যে পরিকল্পিত পাঠ্যক্রম' },
                { icon: BookOpen, title: 'গভীর পাঠ', desc: 'প্রতিটি অধ্যায় সম্পূর্ণভাবে শেখানো হয়' },
                { icon: Users, title: 'ছোট ব্যাচ', desc: 'ব্যক্তিগত মনোযোগ নিশ্চিত করা হয়' },
                { icon: Star, title: 'মানসম্পন্ন', desc: 'চুয়েটের মেধাবী শিক্ষার্থীদের দ্বারা পরিচালিত' },
              ].map((item) => (
                <div key={item.title} className="card">
                  <div className="w-10 h-10 bg-brand-red/10 rounded-lg flex items-center justify-center mb-3">
                    <item.icon size={20} className="text-brand-red" />
                  </div>
                  <h4 className="bengali font-bold text-brand-dark mb-1">{item.title}</h4>
                  <p className="bengali text-brand-dark/60 text-sm">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Why choose us */}
      <section className="py-14 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="bengali text-3xl font-bold text-brand-dark text-center mb-10">কেন Vector Academy বেছে নেবেন?</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              { title: 'চুয়েটের শিক্ষার্থী দ্বারা পরিচালিত', desc: 'বাংলাদেশের শীর্ষস্থানীয় প্রকৌশল বিশ্ববিদ্যালয় থেকে পড়া মেধাবী শিক্ষার্থীরা পড়াচ্ছেন। তারা নিজেরাই ভর্তি যুদ্ধ জয় করেছেন।', emoji: '🎓' },
              { title: 'অধ্যায়ভিত্তিক প্রশ্নব্যাংক', desc: 'ভর্তির সাথে সম্পূর্ণ বিনামূল্যে পাবেন অধ্যায়ভিত্তিক প্রশ্নব্যাংক। পরীক্ষার প্রস্তুতি আরও কার্যকর হবে।', emoji: '📚' },
              { title: 'বিজিসির কাছে সুবিধাজনক অবস্থান', desc: 'বিজিসির দক্ষিণ গেইটের বিপরীত পাশে সহজে পৌঁছানো যায় এমন স্থানে অবস্থিত।', emoji: '📍' },
              { title: 'পরিকল্পিত পাঠ্যক্রম', desc: 'নবম শ্রেণীর সম্পূর্ণ পাঠ্যক্রম অনুসরণ করে পরিকল্পিতভাবে পড়ানো হয়। প্রতি মাসে ২৪টি লেকচার।', emoji: '📋' },
              { title: 'নিয়মিত মডেল টেস্ট', desc: 'নিয়মিত মডেল টেস্ট এবং মূল্যায়নের মাধ্যমে শিক্ষার্থীদের অগ্রগতি পর্যবেক্ষণ করা হয়।', emoji: '✍️' },
              { title: 'অনলাইন স্টাডি ম্যাটেরিয়াল', desc: 'ডিজিটাল স্টাডি ম্যাটেরিয়াল, পিডিএফ নোট এবং অ্যাসাইনমেন্ট অনলাইনে পাওয়া যাবে।', emoji: '💻' },
            ].map((item) => (
              <div key={item.title} className="card hover:shadow-md transition-shadow">
                <div className="text-3xl mb-3">{item.emoji}</div>
                <h4 className="bengali font-bold text-brand-dark mb-2 text-lg">{item.title}</h4>
                <p className="bengali text-brand-dark/60 text-sm leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}

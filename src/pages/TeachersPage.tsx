import { useEffect, useState } from 'react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { Link } from 'react-router-dom'
import { ArrowRight, Award, Briefcase, GraduationCap, Mail, Phone, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Teacher } from '../types/database'

const fallbackTeachers: Teacher[] = [
  {
    id: 'fallback-1',
    name: 'Mohammad Fahad',
    name_bn: 'মোহাম্মদ ফাহাদ',
    university: 'CUET',
    department: 'CSE',
    short_code: 'CSE',
    designation: null,
    qualification: null,
    experience: null,
    is_ex_bgcian: true,
    bio: null,
    photo_url: null,
    phone: null,
    email: null,
    subjects: ['পদার্থবিজ্ঞান', 'উচ্চতর গণিত'],
    is_active: true,
    display_order: 1,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fallback-2',
    name: 'Shahnur Alam',
    name_bn: 'শাহনুর আলম',
    university: 'CUET',
    department: 'ETE',
    short_code: 'ETE',
    designation: null,
    qualification: null,
    experience: null,
    is_ex_bgcian: true,
    bio: null,
    photo_url: null,
    phone: null,
    email: null,
    subjects: ['পদার্থবিজ্ঞান', 'সাধারণ গণিত'],
    is_active: true,
    display_order: 2,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fallback-3',
    name: 'Wasif Rohan',
    name_bn: 'ওয়াসিফ রোহান',
    university: 'CUET',
    department: 'CIVIL',
    short_code: 'CIVIL',
    designation: null,
    qualification: null,
    experience: null,
    is_ex_bgcian: true,
    bio: null,
    photo_url: null,
    phone: null,
    email: null,
    subjects: ['উচ্চতর গণিত', 'সাধারণ গণিত'],
    is_active: true,
    display_order: 3,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fallback-4',
    name: 'Bijoy Das',
    name_bn: 'বিজয় দাশ',
    university: 'USTC',
    department: 'EEE',
    short_code: 'EEE',
    designation: null,
    qualification: null,
    experience: null,
    is_ex_bgcian: true,
    bio: null,
    photo_url: null,
    phone: null,
    email: null,
    subjects: ['রসায়ন', 'পদার্থবিজ্ঞান'],
    is_active: true,
    display_order: 4,
    created_at: '',
    updated_at: '',
  },
]

export default function TeachersPage() {
  const [teachers, setTeachers] = useState<Teacher[]>(fallbackTeachers)
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Teacher | null>(null)

  useEffect(() => {
    supabase
      .from('teachers')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .then(({ data }) => {
        if (data && data.length > 0) {
          setTeachers(data as Teacher[])
        }
        setLoading(false)
      })
  }, [])

  return (
    <div className="min-h-screen bg-cream-100">
      <Navbar />

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-cream-200 flex items-center justify-between">
              <h3 className="bengali font-bold text-brand-dark text-lg">শিক্ষকের পরিচিতি</h3>
              <button
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg hover:bg-cream-100"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-start gap-4">
                {selected.photo_url ? (
                  <img
                    src={selected.photo_url}
                    alt={selected.name}
                    className="w-24 h-24 rounded-2xl object-cover border-2 border-cream-200 flex-shrink-0"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-2xl bg-cream-100 border-2 border-cream-200 flex items-center justify-center text-3xl font-bold text-brand-dark flex-shrink-0">
                    {selected.name?.charAt(0)}
                  </div>
                )}
                <div>
                  <h4 className="bengali text-xl font-bold text-brand-dark">{selected.name_bn || selected.name}</h4>
                  {selected.name_bn && <p className="text-sm text-brand-dark/60">{selected.name}</p>}
                  {selected.designation && (
                    <p className="bengali text-sm text-brand-red font-semibold mt-0.5">{selected.designation}</p>
                  )}
                  <div className="flex items-center gap-2 flex-wrap mt-2">
                    <span className="badge-dark text-xs">
                      {selected.university} · {selected.department}
                    </span>
                    {selected.is_ex_bgcian && <span className="badge-cream text-xs">Ex-BGCian</span>}
                  </div>
                </div>
              </div>

              {(selected.qualification || selected.experience) && (
                <div className="grid sm:grid-cols-2 gap-3">
                  {selected.qualification && (
                    <div className="p-3 bg-cream-50 rounded-xl">
                      <p className="text-xs text-brand-dark/50 font-semibold flex items-center gap-1 bengali">
                        <GraduationCap size={13} /> যোগ্যতা
                      </p>
                      <p className="bengali text-sm font-semibold text-brand-dark mt-1">{selected.qualification}</p>
                    </div>
                  )}
                  {selected.experience && (
                    <div className="p-3 bg-cream-50 rounded-xl">
                      <p className="text-xs text-brand-dark/50 font-semibold flex items-center gap-1 bengali">
                        <Briefcase size={13} /> অভিজ্ঞতা
                      </p>
                      <p className="bengali text-sm font-semibold text-brand-dark mt-1">{selected.experience}</p>
                    </div>
                  )}
                </div>
              )}

              {selected.subjects && selected.subjects.length > 0 && (
                <div>
                  <p className="text-xs text-brand-dark/50 font-semibold mb-1.5 bengali">পাঠদানের বিষয়</p>
                  <div className="flex flex-wrap gap-1.5">
                    {selected.subjects.map((s) => (
                      <span key={s} className="badge-cream bengali text-xs">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selected.bio && (
                <p className="bengali text-sm text-brand-dark/75 leading-relaxed whitespace-pre-wrap">
                  {selected.bio}
                </p>
              )}

              {(selected.phone || selected.email) && (
                <div className="pt-3 border-t border-cream-200 flex flex-wrap gap-4 text-sm">
                  {selected.phone && (
                    <a href={`tel:${selected.phone}`} className="inline-flex items-center gap-1.5 text-brand-red font-semibold">
                      <Phone size={14} /> {selected.phone}
                    </a>
                  )}
                  {selected.email && (
                    <a href={`mailto:${selected.email}`} className="inline-flex items-center gap-1.5 text-brand-dark/75">
                      <Mail size={14} /> {selected.email}
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <section className="bg-brand-dark text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="badge-red bengali mb-4 inline-block">শিক্ষকমণ্ডলী</span>
          <h1 className="bengali text-4xl font-bold mb-4">আমাদের শিক্ষকরা</h1>
          <p className="bengali text-cream-300 text-lg max-w-xl leading-relaxed">
            চুয়েট ও ইউএসটিসির মেধাবী শিক্ষার্থীরা, যারা নিজেরাই ভর্তি যুদ্ধ জয় করেছেন।
          </p>
        </div>
      </section>

      <section className="py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {loading ? (
            <div className="text-center py-12 bengali text-brand-dark/40">লোড হচ্ছে...</div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6">
              {teachers.map((t) => (
                <div
                  key={t.id}
                  onClick={() => setSelected(t)}
                  className="card cursor-pointer hover:shadow-md hover:border-brand-red/30 transition-all duration-300"
                >
                  <div className="flex items-start gap-5">
                    {t.photo_url ? (
                      <img
                        src={t.photo_url}
                        alt={t.name}
                        className="w-20 h-20 rounded-xl object-cover border-2 border-cream-200 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-20 h-20 rounded-xl bg-cream-100 border-2 border-cream-200 flex items-center justify-center flex-shrink-0 text-3xl font-bold text-brand-dark">
                        {t.name.charAt(0)}
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between flex-wrap gap-2">
                        <div>
                          <h3 className="bengali text-xl font-bold text-brand-dark">{t.name_bn || t.name}</h3>
                          <p className="text-gray-500 text-sm">{t.name}</p>
                        </div>
                        {t.is_ex_bgcian && <span className="badge-cream text-xs">Ex-BGCian</span>}
                      </div>

                      {t.designation && (
                        <p className="bengali text-xs font-semibold text-brand-red mt-1">{t.designation}</p>
                      )}

                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        <span className="text-brand-red font-bold text-sm">{t.university}</span>
                        <span className="text-brand-dark/30">·</span>
                        <span className="text-brand-red font-bold text-sm">{t.department}</span>
                      </div>

                      {(t.qualification || t.experience) && (
                        <div className="mt-2 flex flex-wrap gap-3 text-xs text-brand-dark/65 bengali">
                          {t.qualification && (
                            <span className="inline-flex items-center gap-1">
                              <Award size={12} className="text-brand-red" /> {t.qualification}
                            </span>
                          )}
                          {t.experience && (
                            <span className="inline-flex items-center gap-1">
                              <Briefcase size={12} className="text-brand-red" /> {t.experience}
                            </span>
                          )}
                        </div>
                      )}

                      {t.subjects && t.subjects.length > 0 && (
                        <div className="mt-3">
                          <p className="text-xs text-brand-dark/50 mb-1.5 font-semibold uppercase tracking-wider">বিষয়</p>
                          <div className="flex flex-wrap gap-1.5">
                            {t.subjects.map((s) => (
                              <span key={s} className="badge-cream bengali text-xs">
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {t.bio ? (
                        <p className="mt-3 bengali text-brand-dark/70 text-xs line-clamp-2">{t.bio}</p>
                      ) : (
                        <div className="mt-3 p-2.5 bg-cream-100 rounded-lg">
                          <p className="bengali text-brand-dark/60 text-xs italic">বিস্তারিত দেখতে ক্লিক করুন।</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-10 text-center">
            <Link to="/admission" className="btn-primary">
              <span className="bengali">এই শিক্ষকদের কাছে ভর্তি হোন</span>
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}

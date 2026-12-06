import { useEffect, useState, useMemo } from 'react'
import { Users, Search, Award, Briefcase, Phone, Mail, X, GraduationCap } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import StudentLayout from './StudentLayout'
import type { Teacher } from '../../types/database'
import toast from 'react-hot-toast'

export default function StudentTeachers() {
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null)

  useEffect(() => {
    const fetchTeachers = async () => {
      try {
        const { data, error } = await supabase
          .from('teachers')
          .select('*')
          .eq('is_active', true)
          .order('display_order', { ascending: true })
        if (error) throw error
        setTeachers((data as Teacher[]) || [])
      } catch (err) {
        console.error('Error fetching teachers:', err)
        toast.error('শিক্ষকদের তথ্য লোড করতে সমস্যা হয়েছে।')
      } finally {
        setLoading(false)
      }
    }
    fetchTeachers()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return teachers
    return teachers.filter(
      (t) =>
        t.name?.toLowerCase().includes(q) ||
        t.name_bn?.toLowerCase().includes(q) ||
        t.university?.toLowerCase().includes(q) ||
        t.department?.toLowerCase().includes(q) ||
        (t.subjects || []).some((s) => s.toLowerCase().includes(q))
    )
  }, [teachers, search])

  return (
    <StudentLayout title="শিক্ষকমণ্ডলী" titleEn="Teachers">
      {/* Detail Modal */}
      {selectedTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-cream-200 flex items-center justify-between">
              <h3 className="bengali font-bold text-brand-dark text-lg">শিক্ষকের বিস্তারিত তথ্য</h3>
              <button
                onClick={() => setSelectedTeacher(null)}
                className="p-1.5 rounded-lg hover:bg-cream-100 text-brand-dark"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <div className="flex items-start gap-4">
                {selectedTeacher.photo_url ? (
                  <img
                    src={selectedTeacher.photo_url}
                    alt={selectedTeacher.name}
                    className="w-24 h-24 rounded-2xl object-cover border-2 border-cream-200 flex-shrink-0"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-2xl bg-brand-red/10 flex items-center justify-center text-3xl font-bold text-brand-red flex-shrink-0">
                    {selectedTeacher.name?.charAt(0)}
                  </div>
                )}
                <div>
                  <h4 className="bengali text-xl font-bold text-brand-dark">
                    {selectedTeacher.name_bn || selectedTeacher.name}
                  </h4>
                  {selectedTeacher.name_bn && (
                    <p className="text-sm text-brand-dark/60">{selectedTeacher.name}</p>
                  )}
                  {selectedTeacher.designation && (
                    <p className="bengali text-sm font-semibold text-brand-red mt-1">
                      {selectedTeacher.designation}
                    </p>
                  )}
                  <div className="flex items-center gap-2 flex-wrap mt-2">
                    <span className="badge-dark text-xs">
                      {selectedTeacher.university} · {selectedTeacher.department}
                    </span>
                    {selectedTeacher.is_ex_bgcian && (
                      <span className="badge-cream text-xs">Ex-BGCian</span>
                    )}
                  </div>
                </div>
              </div>

              {(selectedTeacher.qualification || selectedTeacher.experience) && (
                <div className="grid sm:grid-cols-2 gap-3">
                  {selectedTeacher.qualification && (
                    <div className="p-3 bg-cream-50 rounded-xl border border-cream-100">
                      <p className="text-xs text-brand-dark/50 font-semibold flex items-center gap-1 bengali">
                        <GraduationCap size={13} /> শিক্ষাগত যোগ্যতা
                      </p>
                      <p className="bengali text-sm font-semibold text-brand-dark mt-1">
                        {selectedTeacher.qualification}
                      </p>
                    </div>
                  )}
                  {selectedTeacher.experience && (
                    <div className="p-3 bg-cream-50 rounded-xl border border-cream-100">
                      <p className="text-xs text-brand-dark/50 font-semibold flex items-center gap-1 bengali">
                        <Briefcase size={13} /> অভিজ্ঞতা
                      </p>
                      <p className="bengali text-sm font-semibold text-brand-dark mt-1">
                        {selectedTeacher.experience}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {selectedTeacher.subjects && selectedTeacher.subjects.length > 0 && (
                <div>
                  <p className="text-xs text-brand-dark/50 font-semibold mb-2 bengali">পাঠদানের বিষয়</p>
                  <div className="flex flex-wrap gap-2">
                    {selectedTeacher.subjects.map((sub) => (
                      <span key={sub} className="badge-cream bengali text-xs">
                        {sub}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {selectedTeacher.bio && (
                <div>
                  <p className="text-xs text-brand-dark/50 font-semibold mb-1 bengali">সংক্ষিপ্ত পরিচিতি</p>
                  <p className="bengali text-sm text-brand-dark/75 leading-relaxed whitespace-pre-wrap">
                    {selectedTeacher.bio}
                  </p>
                </div>
              )}

              {(selectedTeacher.phone || selectedTeacher.email) && (
                <div className="pt-3 border-t border-cream-200 flex flex-wrap gap-4 text-sm">
                  {selectedTeacher.phone && (
                    <a
                      href={`tel:${selectedTeacher.phone}`}
                      className="inline-flex items-center gap-1.5 text-brand-red font-semibold hover:underline"
                    >
                      <Phone size={14} /> {selectedTeacher.phone}
                    </a>
                  )}
                  {selectedTeacher.email && (
                    <a
                      href={`mailto:${selectedTeacher.email}`}
                      className="inline-flex items-center gap-1.5 text-brand-dark/75 hover:text-brand-red"
                    >
                      <Mail size={14} /> {selectedTeacher.email}
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-md mb-6">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="শিক্ষকের নাম, বিষয় বা বিশ্ববিদ্যালয় দিয়ে খুঁজুন..."
          className="input-field pl-9 bengali"
        />
      </div>

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 card">
          <Users size={40} className="mx-auto text-brand-dark/20 mb-3" />
          <p className="bengali text-brand-dark/50">কোনো শিক্ষক পাওয়া যায়নি</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {filtered.map((t) => (
            <div
              key={t.id}
              onClick={() => setSelectedTeacher(t)}
              className="card cursor-pointer hover:shadow-md hover:border-brand-red/30 transition-all duration-200"
            >
              <div className="flex items-start gap-4">
                {t.photo_url ? (
                  <img
                    src={t.photo_url}
                    alt={t.name}
                    className="w-20 h-20 rounded-xl object-cover border-2 border-cream-200 flex-shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-cream-100 border-2 border-cream-200 flex items-center justify-center text-2xl font-bold text-brand-dark flex-shrink-0">
                    {t.name?.charAt(0)}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div>
                      <h3 className="bengali font-bold text-brand-dark text-lg">
                        {t.name_bn || t.name}
                      </h3>
                      {t.name_bn && <p className="text-xs text-brand-dark/50">{t.name}</p>}
                    </div>
                    {t.is_ex_bgcian && <span className="badge-cream text-xs">Ex-BGCian</span>}
                  </div>

                  {t.designation && (
                    <p className="bengali text-xs font-semibold text-brand-red mt-1">{t.designation}</p>
                  )}

                  <div className="flex items-center gap-1.5 mt-1.5 text-xs font-bold text-brand-dark/80">
                    <span className="text-brand-red">{t.university}</span>
                    <span>·</span>
                    <span>{t.department}</span>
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
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {t.subjects.map((s) => (
                        <span key={s} className="badge-cream bengali text-xs">
                          {s}
                        </span>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-brand-red font-semibold mt-3 bengali">বিস্তারিত দেখুন →</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </StudentLayout>
  )
}

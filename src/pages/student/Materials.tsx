import { useEffect, useMemo, useState } from 'react'
import { Search, Download, BookOpen, Eye, X, AlertCircle, Sparkles } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import StudentLayout from './StudentLayout'
import type { StudyMaterial, Subject } from '../../types/database'
import { downloadPrivateFile, formatBytes, getPreviewKind, getSignedViewUrl } from '../../lib/storage'
import toast from 'react-hot-toast'

const materialTypeLabels: Record<string, string> = {
  class_notes: 'ক্লাস নোট',
  pdf_notes: 'পিডিএফ নোট',
  lecture_slides: 'লেকচার স্লাইড',
  question_paper: 'প্রশ্নপত্র',
  model_test: 'মডেল টেস্ট',
  question_bank: 'প্রশ্নব্যাংক',
  other: 'অন্যান্য',
}

export default function StudentMaterials() {
  const { profile } = useAuth()
  const [materials, setMaterials] = useState<StudyMaterial[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterSubject, setFilterSubject] = useState('')
  const [filterClass, setFilterClass] = useState('')
  const [filterChapter, setFilterChapter] = useState('')
  const [filterType, setFilterType] = useState('')
  const [classInitDone, setClassInitDone] = useState(false)

  const [previewItem, setPreviewItem] = useState<{
    material: StudyMaterial
    url: string
    kind: 'pdf' | 'image'
  } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    if (!classInitDone && profile) {
      if (profile.class_name) {
        setFilterClass(profile.class_name)
      }
      setClassInitDone(true)
    }
  }, [profile, classInitDone])

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [m, s] = await Promise.all([
          supabase
            .from('study_materials')
            .select('*, subject:subjects(id, name_bn, name_en)')
            .eq('is_active', true)
            .order('created_at', { ascending: false }),
          supabase.from('subjects').select('*').eq('is_active', true).order('display_order'),
        ])
        setMaterials((m.data as StudyMaterial[]) || [])
        setSubjects((s.data as Subject[]) || [])
      } catch (err) {
        console.error('Error loading materials:', err)
        toast.error('ম্যাটেরিয়াল লোড করতে সমস্যা হয়েছে।')
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  const chapters = useMemo(() => {
    const set = new Set<string>()
    materials.forEach((m) => {
      if (m.chapter && (!filterSubject || m.subject_id === filterSubject)) {
        set.add(m.chapter)
      }
    })
    return Array.from(set).sort()
  }, [materials, filterSubject])

  const recentMaterials = useMemo(() => materials.slice(0, 3), [materials])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return materials.filter((m) => {
      const matchSearch =
        !q ||
        m.title?.toLowerCase().includes(q) ||
        m.description?.toLowerCase().includes(q) ||
        m.chapter?.toLowerCase().includes(q)
      const matchSubject = !filterSubject || m.subject_id === filterSubject
      const matchClass = !filterClass || !m.class_name || m.class_name === filterClass
      const matchChapter = !filterChapter || m.chapter === filterChapter
      const matchType = !filterType || m.material_type === filterType
      return matchSearch && matchSubject && matchClass && matchChapter && matchType
    })
  }, [materials, search, filterSubject, filterClass, filterChapter, filterType])

  const handleDownload = async (m: StudyMaterial) => {
    setBusyId(m.id)
    try {
      await downloadPrivateFile('study-materials', m.file_path, m.file_name)
    } catch (err) {
      console.error('Download error:', err)
      toast.error('ফাইল ডাউনলোড করতে সমস্যা হয়েছে।')
    } finally {
      setBusyId(null)
    }
  }

  const handlePreview = async (m: StudyMaterial) => {
    const kind = getPreviewKind(m.file_name)
    if (!kind) {
      toast('এই ফাইলটি সরাসরি প্রিভিউ করা যায় না, ডাউনলোড করুন।')
      await handleDownload(m)
      return
    }
    setBusyId(m.id)
    try {
      const url = await getSignedViewUrl('study-materials', m.file_path, 300)
      setPreviewItem({ material: m, url, kind })
    } catch (err) {
      console.error('Preview error:', err)
      toast.error('প্রিভিউ লোড করতে সমস্যা হয়েছে।')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <StudentLayout title="স্টাডি ম্যাটেরিয়াল" titleEn="Study Materials">
      {previewItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/75 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-cream-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="bengali font-bold text-brand-dark truncate">{previewItem.material.title}</h3>
                <p className="text-xs text-brand-dark/50 truncate">{previewItem.material.file_name}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={() => handleDownload(previewItem.material)}
                  className="px-3 py-1.5 bg-brand-red text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-brand-red/90 bengali"
                >
                  <Download size={14} /> ডাউনলোড
                </button>
                <button
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-lg hover:bg-cream-100 text-brand-dark"
                  aria-label="Close preview"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-cream-50 overflow-auto flex items-center justify-center p-2">
              {previewItem.kind === 'pdf' ? (
                <iframe
                  src={previewItem.url}
                  title={previewItem.material.title}
                  className="w-full h-full rounded-lg border border-cream-200 bg-white"
                />
              ) : (
                <img
                  src={previewItem.url}
                  alt={previewItem.material.title}
                  className="max-w-full max-h-full object-contain rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {profile?.account_status === 'pending' && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3">
          <AlertCircle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
          <p className="bengali text-sm text-amber-800">
            আপনার অ্যাকাউন্ট অনুমোদনের অপেক্ষায় আছে। অনুমোদনের পর আপনার শ্রেণীর সকল স্টাডি ম্যাটেরিয়াল দেখতে ও ডাউনলোড করতে পারবেন।
          </p>
        </div>
      )}

      {!loading && recentMaterials.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Sparkles size={16} className="text-brand-red" />
            <h2 className="bengali font-bold text-brand-dark text-sm">সাম্প্রতিক আপলোড</h2>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            {recentMaterials.map((m) => (
              <div key={m.id} className="p-4 bg-white rounded-xl border border-cream-200 shadow-sm flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
                    {m.subject?.name_bn && <span className="badge-dark text-[11px] px-2 py-0.5 bengali">{m.subject.name_bn}</span>}
                    {m.class_name && <span className="badge-cream text-[11px] px-2 py-0.5 bengali">শ্রেণী {m.class_name}</span>}
                  </div>
                  <p className="bengali font-bold text-brand-dark text-sm line-clamp-1">{m.title}</p>
                  <p className="text-xs text-brand-dark/50 mt-0.5 bengali">
                    {m.chapter || materialTypeLabels[m.material_type] || m.material_type}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {getPreviewKind(m.file_name) && (
                    <button
                      onClick={() => handlePreview(m)}
                      disabled={busyId === m.id}
                      className="flex-1 py-1.5 px-2.5 border border-cream-300 rounded-lg text-xs font-semibold text-brand-dark hover:bg-cream-50 inline-flex items-center justify-center gap-1 bengali"
                    >
                      <Eye size={13} /> প্রিভিউ
                    </button>
                  )}
                  <button
                    onClick={() => handleDownload(m)}
                    disabled={busyId === m.id}
                    className="flex-1 py-1.5 px-2.5 bg-brand-red text-white rounded-lg text-xs font-semibold hover:bg-brand-red/90 inline-flex items-center justify-center gap-1 bengali"
                  >
                    <Download size={13} /> ডাউনলোড
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            placeholder="ম্যাটেরিয়াল বা অধ্যায় খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9 bengali"
          />
        </div>
        <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)} className="input-field bengali">
          <option value="">সকল শ্রেণী</option>
          <option value="9">নবম শ্রেণী (9)</option>
          <option value="10">দশম শ্রেণী (10)</option>
          <option value="11">একাদশ শ্রেণী (11)</option>
          <option value="12">দ্বাদশ শ্রেণী (12)</option>
        </select>
        <select
          value={filterSubject}
          onChange={(e) => {
            setFilterSubject(e.target.value)
            setFilterChapter('')
          }}
          className="input-field bengali"
        >
          <option value="">সকল বিষয়</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name_bn}
            </option>
          ))}
        </select>
        <select value={filterChapter} onChange={(e) => setFilterChapter(e.target.value)} className="input-field bengali">
          <option value="">সকল অধ্যায়</option>
          {chapters.map((ch) => (
            <option key={ch} value={ch}>
              {ch}
            </option>
          ))}
        </select>
        <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="input-field bengali">
          <option value="">সকল ধরন</option>
          {Object.entries(materialTypeLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 card">
          <BookOpen size={40} className="mx-auto text-brand-dark/20 mb-3" />
          <p className="bengali text-brand-dark/60 font-medium">কোনো ম্যাটেরিয়াল পাওয়া যায়নি</p>
          {filterClass && (
            <button
              onClick={() => setFilterClass('')}
              className="mt-3 text-xs text-brand-red font-semibold hover:underline bengali"
            >
              সকল শ্রেণীর ম্যাটেরিয়াল দেখুন
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((m) => {
            const canPreview = Boolean(getPreviewKind(m.file_name))
            const dateStr = m.upload_date || m.created_at
            return (
              <div key={m.id} className="card hover:shadow-md transition-all duration-200 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="w-12 h-12 bg-brand-red/10 rounded-xl flex items-center justify-center flex-shrink-0">
                  <BookOpen size={22} className="text-brand-red" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div>
                      <h3 className="bengali font-bold text-brand-dark">{m.title}</h3>
                      {m.description && (
                        <p className="bengali text-brand-dark/65 text-sm mt-0.5">{m.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                      <span className="badge-cream bengali text-xs">
                        {materialTypeLabels[m.material_type] || m.material_type}
                      </span>
                      {m.subject?.name_bn && (
                        <span className="badge-dark bengali text-xs">{m.subject.name_bn}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 mt-2 text-xs text-brand-dark/50 flex-wrap">
                    {m.chapter && <span className="bengali">অধ্যায়: {m.chapter}</span>}
                    {m.class_name && <span className="bengali">শ্রেণী: {m.class_name}</span>}
                    <span>{m.file_name}</span>
                    {m.file_size && <span>{formatBytes(m.file_size)}</span>}
                    <span>{new Date(dateStr).toLocaleDateString('bn-BD')}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {canPreview && (
                    <button
                      onClick={() => handlePreview(m)}
                      disabled={busyId === m.id}
                      className="flex items-center gap-1.5 px-3.5 py-2 border border-cream-300 bg-white text-brand-dark rounded-lg text-sm font-semibold hover:bg-cream-50 transition-colors bengali"
                    >
                      <Eye size={15} />
                      <span>প্রিভিউ</span>
                    </button>
                  )}
                  <button
                    onClick={() => handleDownload(m)}
                    disabled={busyId === m.id}
                    className="flex items-center gap-1.5 px-4 py-2 bg-brand-red text-white rounded-lg text-sm font-semibold hover:bg-brand-red/90 transition-colors bengali"
                  >
                    <Download size={15} />
                    <span>{busyId === m.id ? 'অপেক্ষা...' : 'ডাউনলোড'}</span>
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </StudentLayout>
  )
}

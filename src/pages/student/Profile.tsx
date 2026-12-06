import { useState, useEffect, useMemo } from 'react'
import { Save, AlertCircle, CheckCircle2, Lock } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { supabase } from '../../lib/supabase'
import StudentLayout from './StudentLayout'
import toast from 'react-hot-toast'

const classOptions = [
  { value: '9', label: 'নবম শ্রেণী (Class 9)' },
  { value: '10', label: 'দশম শ্রেণী (Class 10)' },
  { value: '11', label: 'একাদশ শ্রেণী (Class 11)' },
  { value: '12', label: 'দ্বাদশ শ্রেণী (Class 12)' },
]

export default function StudentProfile() {
  const { profile, refreshProfile } = useAuth()
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    school: '',
    class_name: '',
    batch: '',
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name || '',
        phone: profile.phone || '',
        school: profile.school || '',
        class_name: profile.class_name || '',
        batch: profile.batch || '',
      })
    }
  }, [profile])

  const completion = useMemo(() => {
    const checks = [
      { label: 'পূর্ণ নাম', filled: Boolean(profile?.full_name?.trim()) },
      { label: 'ফোন নম্বর', filled: Boolean(profile?.phone?.trim()) },
      { label: 'স্কুলের নাম', filled: Boolean(profile?.school?.trim()) },
      { label: 'শ্রেণী', filled: Boolean(profile?.class_name?.trim()) },
      { label: 'ব্যাচ', filled: Boolean(profile?.batch?.trim()) },
      { label: 'প্রোফাইল ছবি', filled: Boolean(profile?.avatar_url?.trim()) },
    ]
    const done = checks.filter((c) => c.filled).length
    const percent = Math.round((done / checks.length) * 100)
    const missing = checks.filter((c) => !c.filled).map((c) => c.label)
    return { percent, done, total: checks.length, missing }
  }, [profile])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return
    if (!form.full_name.trim()) {
      toast.error('পূর্ণ নাম আবশ্যক')
      return
    }
    setSaving(true)
    try {
      // Only update student-editable personal fields.
      // student_id, role, account_status, email, and admission_date are protected
      // both here and at the database trigger level.
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          school: form.school.trim() || null,
          class_name: form.class_name.trim() || null,
          batch: form.batch.trim() || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', profile.id)

      if (error) throw error
      await refreshProfile()
      toast.success('প্রোফাইল সফলভাবে আপডেট হয়েছে!')
    } catch (err) {
      console.error('Profile update failed:', err)
      toast.error('প্রোফাইল আপডেট করতে সমস্যা হয়েছে।')
    } finally {
      setSaving(false)
    }
  }

  const statusText =
    profile?.account_status === 'active'
      ? 'সক্রিয় (Active)'
      : profile?.account_status === 'pending'
      ? 'অনুমোদনের অপেক্ষায় (Pending)'
      : 'স্থগিত (Suspended)'

  return (
    <StudentLayout title="প্রোফাইল" titleEn="My Profile">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Student ID Card */}
        <div className="bg-brand-dark text-white rounded-2xl p-6 relative overflow-hidden">
          <div
            className="absolute inset-0 opacity-10"
            style={{ backgroundImage: 'radial-gradient(circle at 90% 50%, #C83B22 0%, transparent 60%)' }}
          />
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-5">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name || 'Student'}
                referrerPolicy="no-referrer"
                className="w-20 h-20 rounded-2xl object-cover border-2 border-white/20 flex-shrink-0"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-brand-red flex items-center justify-center text-white font-bold text-3xl flex-shrink-0">
                {profile?.full_name?.charAt(0) || 'S'}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="bengali text-2xl font-bold truncate">{profile?.full_name || '—'}</h2>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                    profile?.account_status === 'active'
                      ? 'bg-green-500/20 text-green-300'
                      : profile?.account_status === 'pending'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-red-500/20 text-red-300'
                  }`}
                >
                  {statusText}
                </span>
              </div>
              <p className="text-cream-300 text-sm truncate mt-0.5">{profile?.email}</p>
              {profile?.student_id && (
                <p className="font-mono text-brand-red font-bold mt-2 text-lg tracking-wide">
                  ID: {profile.student_id}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Profile Completion Indicator */}
        <div className="card">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="flex items-center gap-2">
              {completion.percent === 100 ? (
                <CheckCircle2 size={18} className="text-green-600" />
              ) : (
                <AlertCircle size={18} className="text-brand-red" />
              )}
              <h3 className="bengali font-bold text-brand-dark">প্রোফাইল সম্পূর্ণতা</h3>
            </div>
            <span className="font-mono font-bold text-sm text-brand-red">{completion.percent}%</span>
          </div>
          <div className="w-full h-2.5 bg-cream-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                completion.percent === 100 ? 'bg-green-500' : 'bg-brand-red'
              }`}
              style={{ width: `${completion.percent}%` }}
            />
          </div>
          {completion.missing.length > 0 ? (
            <p className="bengali text-xs text-brand-dark/60 mt-2">
              বাকি তথ্য: {completion.missing.join(' · ')}
            </p>
          ) : (
            <p className="bengali text-xs text-green-700 mt-2">আপনার প্রোফাইলের সকল তথ্য সম্পূর্ণ রয়েছে।</p>
          )}
        </div>

        {/* Read-only Academic & System Information */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="bengali font-bold text-brand-dark text-lg">অ্যাকাডেমিক ও অ্যাকাউন্ট তথ্য</h3>
            <span className="inline-flex items-center gap-1 text-xs text-brand-dark/50 bengali">
              <Lock size={12} /> অপরিবর্তনীয় তথ্য চিহ্নিত
            </span>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { label: 'ছাত্র আইডি (Student ID)', value: profile?.student_id || '—', mono: true, locked: true },
              { label: 'ইমেইল', value: profile?.email || '—', locked: true },
              { label: 'অ্যাকাউন্ট স্ট্যাটাস', value: statusText, bengali: true, locked: true },
              {
                label: 'ভর্তির তারিখ',
                value: profile?.admission_date
                  ? new Date(profile.admission_date).toLocaleDateString('bn-BD')
                  : profile?.created_at
                  ? new Date(profile.created_at).toLocaleDateString('bn-BD')
                  : '—',
                locked: true,
              },
              { label: 'শ্রেণী', value: profile?.class_name ? `শ্রেণী ${profile.class_name}` : '—', bengali: true },
              { label: 'ব্যাচ', value: profile?.batch || '—', bengali: true },
              { label: 'ফোন নম্বর', value: profile?.phone || '—' },
              { label: 'স্কুল', value: profile?.school || '—', bengali: true },
              { label: 'ভূমিকা (Role)', value: profile?.role || 'student', locked: true },
            ].map((item) => (
              <div key={item.label} className="p-3 bg-cream-50 rounded-lg border border-cream-100">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs text-brand-dark/50 font-semibold">{item.label}</p>
                  {item.locked && <Lock size={11} className="text-brand-dark/30 flex-shrink-0" />}
                </div>
                <p
                  className={`font-semibold text-brand-dark mt-1 text-sm break-all ${
                    item.mono ? 'font-mono text-brand-red' : ''
                  } ${item.bengali ? 'bengali' : ''}`}
                >
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          {profile?.account_status !== 'active' && (
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-2">
              <AlertCircle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="bengali text-amber-700 text-sm">
                আপনার অ্যাকাউন্ট এখনো অনুমোদিত হয়নি। পূর্ণ সুবিধার জন্য শিক্ষকের সাথে যোগাযোগ করুন (01979-615751)।
              </p>
            </div>
          )}
        </div>

        {/* Editable Personal Fields */}
        <div className="card">
          <h3 className="bengali font-bold text-brand-dark text-lg mb-4">ব্যক্তিগত তথ্য সম্পাদনা</h3>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="label bengali">পূর্ণ নাম *</label>
                <input
                  type="text"
                  value={form.full_name}
                  onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  className="input-field bengali"
                  placeholder="আপনার পূর্ণ নাম"
                  required
                />
              </div>
              <div>
                <label className="label bengali">ফোন নম্বর</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  className="input-field"
                  placeholder="01XXXXXXXXX"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label bengali">স্কুল / প্রতিষ্ঠানের নাম</label>
                <input
                  type="text"
                  value={form.school}
                  onChange={(e) => setForm((f) => ({ ...f, school: e.target.value }))}
                  className="input-field bengali"
                  placeholder="বর্তমান স্কুলের নাম"
                />
              </div>
              <div>
                <label className="label bengali">শ্রেণী</label>
                <select
                  value={form.class_name}
                  onChange={(e) => setForm((f) => ({ ...f, class_name: e.target.value }))}
                  className="input-field bengali"
                >
                  <option value="">শ্রেণী নির্বাচন করুন</option>
                  {classOptions.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label bengali">ব্যাচ</label>
                <input
                  type="text"
                  value={form.batch}
                  onChange={(e) => setForm((f) => ({ ...f, batch: e.target.value }))}
                  className="input-field bengali"
                  placeholder="যেমন: Morning / January-2026"
                />
              </div>
            </div>

            <div className="text-xs text-brand-dark/60 bengali p-3 bg-cream-50 rounded-lg border border-cream-200 flex items-center gap-2">
              <Lock size={14} className="text-brand-dark/40 flex-shrink-0" />
              <span>
                নিরাপত্তার জন্য ছাত্র আইডি, ইমেইল, ভর্তির তারিখ, ভূমিকা এবং অ্যাকাউন্ট স্ট্যাটাস শুধুমাত্র অ্যাডমিন পরিবর্তন করতে পারবেন।
              </span>
            </div>

            <button type="submit" disabled={saving} className="btn-primary w-full justify-center">
              <Save size={16} />
              <span className="bengali">{saving ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সংরক্ষণ করুন'}</span>
            </button>
          </form>
        </div>
      </div>
    </StudentLayout>
  )
}

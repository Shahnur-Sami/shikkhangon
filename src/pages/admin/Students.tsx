import { useEffect, useState, useMemo } from 'react'
import { Search, CheckCircle, XCircle, UserCheck, Download, Eye, X, Save } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import ConfirmModal from '../../components/ConfirmModal'
import toast from 'react-hot-toast'
import type { Profile } from '../../types/database'

export default function AdminStudents() {
  const [students, setStudents] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [filterClass, setFilterClass] = useState('')

  const [selectedStudent, setSelectedStudent] = useState<Profile | null>(null)
  const [editForm, setEditForm] = useState({
    full_name: '',
    phone: '',
    school: '',
    class_name: '',
    batch: '',
    admission_date: '',
    account_status: 'pending' as Profile['account_status'],
  })
  const [savingDetail, setSavingDetail] = useState(false)

  const [confirmSuspend, setConfirmSuspend] = useState<Profile | null>(null)

  const fetchStudents = async () => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'student')
        .order('created_at', { ascending: false })
      if (error) throw error
      setStudents((data as Profile[]) || [])
    } catch (err) {
      toast.error(logSupabaseError('AdminStudents.fetchStudents', err, 'শিক্ষার্থীদের তালিকা লোড করতে সমস্যা হয়েছে'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchStudents()
  }, [])

  const openProfile = (student: Profile) => {
    setSelectedStudent(student)
    setEditForm({
      full_name: student.full_name || '',
      phone: student.phone || '',
      school: student.school || '',
      class_name: student.class_name || '',
      batch: student.batch || '',
      admission_date: student.admission_date || '',
      account_status: student.account_status,
    })
  }

  const saveStudentProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedStudent) return
    setSavingDetail(true)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: editForm.full_name.trim() || null,
          phone: editForm.phone.trim() || null,
          school: editForm.school.trim() || null,
          class_name: editForm.class_name || null,
          batch: editForm.batch.trim() || null,
          admission_date: editForm.admission_date || null,
          account_status: editForm.account_status,
          updated_at: new Date().toISOString(),
        })
        .eq('id', selectedStudent.id)
      if (error) throw error
      toast.success('শিক্ষার্থীর তথ্য সংরক্ষণ হয়েছে')
      setSelectedStudent(null)
      await fetchStudents()
    } catch (err) {
      toast.error(logSupabaseError('AdminStudents.saveStudentProfile', err, 'তথ্য আপডেট করতে সমস্যা হয়েছে'))
    } finally {
      setSavingDetail(false)
    }
  }

  const updateStatus = async (id: string, status: Profile['account_status']) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ account_status: status, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
      toast.success(`স্ট্যাটাস আপডেট হয়েছে: ${status}`)
      await fetchStudents()
    } catch (err) {
      toast.error(logSupabaseError('AdminStudents.updateStatus', err, 'স্ট্যাটাস আপডেট করতে সমস্যা হয়েছে'))
    }
  }

  const updateClass = async (id: string, class_name: string) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ class_name: class_name || null, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
      toast.success('শ্রেণী আপডেট হয়েছে')
      await fetchStudents()
    } catch (err) {
      toast.error(logSupabaseError('AdminStudents.updateClass', err, 'শ্রেণী আপডেট করতে সমস্যা হয়েছে'))
    }
  }

  const updateBatch = async (id: string, batch: string) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ batch: batch.trim() || null, updated_at: new Date().toISOString() })
        .eq('id', id)
      if (error) throw error
      toast.success('ব্যাচ আপডেট হয়েছে')
      await fetchStudents()
    } catch (err) {
      toast.error(logSupabaseError('AdminStudents.updateBatch', err, 'ব্যাচ আপডেট করতে সমস্যা হয়েছে'))
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students.filter((s) => {
      const matchSearch =
        !q ||
        s.full_name?.toLowerCase().includes(q) ||
        s.student_id?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        s.phone?.toLowerCase().includes(q) ||
        s.school?.toLowerCase().includes(q)
      const matchStatus = !filterStatus || s.account_status === filterStatus
      const matchClass = !filterClass || s.class_name === filterClass
      return matchSearch && matchStatus && matchClass
    })
  }, [students, search, filterStatus, filterClass])

  const exportCSV = () => {
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`
    const rows = [['Student ID', 'Name', 'Email', 'Phone', 'School', 'Class', 'Batch', 'Status', 'Admission Date']]
    filtered.forEach((s) => {
      rows.push([
        s.student_id || '',
        s.full_name || '',
        s.email || '',
        s.phone || '',
        s.school || '',
        s.class_name || '',
        s.batch || '',
        s.account_status || '',
        s.admission_date || '',
      ])
    })
    const csv = rows.map((r) => r.map(escapeCsv).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'vector-academy-students.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const statusConfig: Record<string, { label: string; color: string }> = {
    active: { label: 'সক্রিয়', color: 'text-green-700 bg-green-50' },
    pending: { label: 'পেন্ডিং', color: 'text-amber-700 bg-amber-50' },
    suspended: { label: 'স্থগিত', color: 'text-red-700 bg-red-50' },
  }

  return (
    <AdminLayout title="শিক্ষার্থী ব্যবস্থাপনা">
      {/* Suspend Confirmation Modal */}
      <ConfirmModal
        open={Boolean(confirmSuspend)}
        title="অ্যাকাউন্ট স্থগিত করুন"
        description={`${confirmSuspend?.full_name || confirmSuspend?.email || 'এই শিক্ষার্থীর'} অ্যাকাউন্ট স্থগিত (Suspended) করতে চান?`}
        confirmLabel="স্থগিত করুন"
        onCancel={() => setConfirmSuspend(null)}
        onConfirm={async () => {
          if (confirmSuspend) {
            await updateStatus(confirmSuspend.id, 'suspended')
            setConfirmSuspend(null)
          }
        }}
      />

      {/* Student Detail / Edit Modal */}
      {selectedStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-cream-200 flex items-center justify-between">
              <div>
                <h3 className="bengali font-bold text-brand-dark text-lg">শিক্ষার্থীর প্রোফাইল</h3>
                <p className="font-mono text-xs text-brand-red font-semibold">{selectedStudent.student_id || 'No ID'}</p>
              </div>
              <button
                onClick={() => setSelectedStudent(null)}
                className="p-1.5 rounded-lg hover:bg-cream-100"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={saveStudentProfile} className="p-6 space-y-4">
              <div className="flex items-center gap-4 pb-4 border-b border-cream-100">
                {selectedStudent.avatar_url ? (
                  <img
                    src={selectedStudent.avatar_url}
                    alt={selectedStudent.full_name || 'Student'}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover border border-cream-200"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-brand-red/10 text-brand-red font-bold text-2xl flex items-center justify-center">
                    {selectedStudent.full_name?.charAt(0) || 'S'}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-brand-dark truncate">{selectedStudent.email}</p>
                  <p className="text-xs text-brand-dark/50">
                    নিবন্ধন: {new Date(selectedStudent.created_at).toLocaleDateString('bn-BD')}
                  </p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="label bengali">পূর্ণ নাম</label>
                  <input
                    type="text"
                    value={editForm.full_name}
                    onChange={(e) => setEditForm((f) => ({ ...f, full_name: e.target.value }))}
                    className="input-field bengali"
                  />
                </div>
                <div>
                  <label className="label bengali">ফোন নম্বর</label>
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="label bengali">স্কুল</label>
                  <input
                    type="text"
                    value={editForm.school}
                    onChange={(e) => setEditForm((f) => ({ ...f, school: e.target.value }))}
                    className="input-field bengali"
                  />
                </div>
                <div>
                  <label className="label bengali">শ্রেণী</label>
                  <select
                    value={editForm.class_name}
                    onChange={(e) => setEditForm((f) => ({ ...f, class_name: e.target.value }))}
                    className="input-field bengali"
                  >
                    <option value="">—</option>
                    <option value="9">৯ (Class 9)</option>
                    <option value="10">১০ (Class 10)</option>
                    <option value="11">১১ (Class 11)</option>
                    <option value="12">১২ (Class 12)</option>
                  </select>
                </div>
                <div>
                  <label className="label bengali">ব্যাচ</label>
                  <input
                    type="text"
                    value={editForm.batch}
                    onChange={(e) => setEditForm((f) => ({ ...f, batch: e.target.value }))}
                    className="input-field bengali"
                  />
                </div>
                <div>
                  <label className="label bengali">ভর্তির তারিখ</label>
                  <input
                    type="date"
                    value={editForm.admission_date}
                    onChange={(e) => setEditForm((f) => ({ ...f, admission_date: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label bengali">অ্যাকাউন্ট স্ট্যাটাস</label>
                  <select
                    value={editForm.account_status}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, account_status: e.target.value as Profile['account_status'] }))
                    }
                    className="input-field bengali"
                  >
                    <option value="pending">পেন্ডিং (Pending)</option>
                    <option value="active">সক্রিয় (Active)</option>
                    <option value="suspended">স্থগিত (Suspended)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="btn-outline py-2 px-4 text-sm bengali"
                >
                  বাতিল
                </button>
                <button type="submit" disabled={savingDetail} className="btn-primary py-2 px-5 text-sm">
                  <Save size={15} />
                  <span className="bengali">{savingDetail ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-dark/40" />
          <input
            type="text"
            placeholder="নাম, ID, ফোন, স্কুল বা ইমেইল দিয়ে খুঁজুন..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input-field pl-9 bengali"
          />
        </div>
        <select value={filterClass} onChange={(e) => setFilterClass(e.target.value)} className="input-field sm:w-36 bengali">
          <option value="">সকল শ্রেণী</option>
          <option value="9">শ্রেণী ৯</option>
          <option value="10">শ্রেণী ১০</option>
          <option value="11">শ্রেণী ১১</option>
          <option value="12">শ্রেণী ১২</option>
        </select>
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="input-field sm:w-40 bengali">
          <option value="">সকল স্ট্যাটাস</option>
          <option value="pending">পেন্ডিং</option>
          <option value="active">সক্রিয়</option>
          <option value="suspended">স্থগিত</option>
        </select>
        <button onClick={exportCSV} className="btn-outline flex items-center gap-2 text-sm py-2.5 px-4">
          <Download size={16} /> CSV
        </button>
      </div>

      {/* Stats row */}
      <div className="flex gap-3 mb-5 flex-wrap">
        {[
          { label: 'মোট', count: students.length, color: 'bg-brand-dark' },
          { label: 'পেন্ডিং', count: students.filter((s) => s.account_status === 'pending').length, color: 'bg-amber-500' },
          { label: 'সক্রিয়', count: students.filter((s) => s.account_status === 'active').length, color: 'bg-green-600' },
          { label: 'স্থগিত', count: students.filter((s) => s.account_status === 'suspended').length, color: 'bg-red-600' },
        ].map((item) => (
          <div key={item.label} className={`${item.color} text-white px-4 py-1.5 rounded-full text-sm font-semibold bengali`}>
            {item.label}: {item.count}
          </div>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : (
        <div className="bg-white rounded-xl border border-cream-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-cream-200">
                  <th className="table-header bengali">শিক্ষার্থী</th>
                  <th className="table-header">Student ID</th>
                  <th className="table-header bengali">ফোন</th>
                  <th className="table-header bengali">শ্রেণী</th>
                  <th className="table-header bengali">ব্যাচ</th>
                  <th className="table-header bengali">স্ট্যাটাস</th>
                  <th className="table-header bengali">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((student, i) => {
                  const st = statusConfig[student.account_status] || {
                    label: student.account_status,
                    color: 'text-gray-600 bg-gray-50',
                  }
                  return (
                    <tr
                      key={student.id}
                      className={`border-b border-cream-100 hover:bg-cream-50 transition-colors ${
                        i % 2 === 0 ? '' : 'bg-cream-50/40'
                      }`}
                    >
                      <td className="table-cell">
                        <div className="flex items-center gap-3">
                          {student.avatar_url ? (
                            <img
                              src={student.avatar_url}
                              alt={student.full_name || 'Student'}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover flex-shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-brand-red/10 flex items-center justify-center text-brand-red font-bold text-sm flex-shrink-0">
                              {student.full_name?.charAt(0) || 'S'}
                            </div>
                          )}
                          <div>
                            <p className="bengali font-semibold text-brand-dark text-sm">{student.full_name || '—'}</p>
                            <p className="text-xs text-brand-dark/50">{student.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="table-cell font-mono text-brand-red text-sm">{student.student_id || '—'}</td>
                      <td className="table-cell text-sm text-brand-dark/70">{student.phone || '—'}</td>
                      <td className="table-cell">
                        <select
                          value={student.class_name || ''}
                          onChange={(e) => updateClass(student.id, e.target.value)}
                          className="text-sm border border-cream-200 rounded-lg px-2 py-1 bg-white bengali"
                        >
                          <option value="">—</option>
                          <option value="9">৯</option>
                          <option value="10">১০</option>
                          <option value="11">১১</option>
                          <option value="12">১২</option>
                        </select>
                      </td>
                      <td className="table-cell">
                        <input
                          type="text"
                          defaultValue={student.batch || ''}
                          onBlur={(e) => {
                            if ((e.target.value || '') !== (student.batch || '')) {
                              updateBatch(student.id, e.target.value)
                            }
                          }}
                          className="text-sm border border-cream-200 rounded-lg px-2 py-1 bg-white w-28"
                          placeholder="ব্যাচ"
                        />
                      </td>
                      <td className="table-cell">
                        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full bengali ${st.color}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openProfile(student)}
                            className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors"
                            title="প্রোফাইল দেখুন ও সম্পাদনা করুন"
                          >
                            <Eye size={16} />
                          </button>
                          {student.account_status !== 'active' && (
                            <button
                              onClick={() => updateStatus(student.id, 'active')}
                              className="p-1.5 rounded-lg bg-green-50 text-green-600 hover:bg-green-100 transition-colors"
                              title="অনুমোদন করুন (Approve)"
                            >
                              <CheckCircle size={16} />
                            </button>
                          )}
                          {student.account_status !== 'suspended' && (
                            <button
                              onClick={() => setConfirmSuspend(student)}
                              className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                              title="স্থগিত করুন (Suspend)"
                            >
                              <XCircle size={16} />
                            </button>
                          )}
                          {student.account_status === 'suspended' && (
                            <button
                              onClick={() => updateStatus(student.id, 'pending')}
                              className="p-1.5 rounded-lg bg-amber-50 text-amber-600 hover:bg-amber-100 transition-colors"
                              title="পেন্ডিং করুন"
                            >
                              <UserCheck size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {filtered.length === 0 && (
              <div className="text-center py-12 bengali text-brand-dark/40">কোনো শিক্ষার্থী পাওয়া যায়নি</div>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  )
}

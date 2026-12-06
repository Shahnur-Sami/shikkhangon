import React, { useState } from 'react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { supabase } from '../lib/supabase'
import { CheckCircle, AlertCircle } from 'lucide-react'

const subjectOptions = ['পদার্থবিজ্ঞান', 'রসায়ন', 'উচ্চতর গণিত', 'সাধারণ গণিত']

export default function AdmissionPage() {
  const [form, setForm] = useState({
    student_name: '',
    guardian_name: '',
    phone: '',
    school: '',
    class_name: '',
    subjects: [] as string[],
    message: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const toggleSubject = (s: string) => {
    setForm(f => ({
      ...f,
      subjects: f.subjects.includes(s)
        ? f.subjects.filter(x => x !== s)
        : [...f.subjects, s],
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!form.student_name || !form.phone) {
      setError('নাম এবং ফোন নম্বর আবশ্যক।')
      return
    }
    setSubmitting(true)
    try {
      const { error: err } = await supabase.from('admission_inquiries').insert([{
        student_name: form.student_name,
        guardian_name: form.guardian_name || null,
        phone: form.phone,
        school: form.school || null,
        class_name: form.class_name || null,
        subjects: form.subjects,
        message: form.message || null,
      }])
      if (err) throw err
      setSubmitted(true)
    } catch (err: any) {
      setError('ফর্ম জমা দিতে সমস্যা হয়েছে। পরে আবার চেষ্টা করুন।')
      console.error(err)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-cream-100">
      <Navbar />

      <section className="bg-brand-dark text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="badge-red bengali mb-4 inline-block">ভর্তি চলছে</span>
          <h1 className="bengali text-4xl font-bold mb-4">ভর্তির আবেদন</h1>
          <p className="bengali text-cream-300 text-lg max-w-xl leading-relaxed">
            নবম শ্রেণীর বিজ্ঞান বিভাগে ভর্তির জন্য নিচের ফর্মটি পূরণ করুন।
            আমরা শীঘ্রই যোগাযোগ করব।
          </p>
        </div>
      </section>

      <section className="py-14">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Info boxes */}
          <div className="grid sm:grid-cols-3 gap-4 mb-8">
            {[
              { emoji: '📅', title: 'ব্যাচ শুরু', desc: 'জানুয়ারি, প্রথম সপ্তাহ' },
              { emoji: '🪑', title: 'আসন সংখ্যা', desc: 'সীমিত আসন' },
              { emoji: '📚', title: 'বিশেষ অফার', desc: 'প্রশ্নব্যাংক ফ্রি' },
            ].map((item) => (
              <div key={item.title} className="card text-center">
                <div className="text-2xl mb-2">{item.emoji}</div>
                <div className="bengali font-bold text-brand-dark">{item.title}</div>
                <div className="bengali text-brand-dark/60 text-sm mt-0.5">{item.desc}</div>
              </div>
            ))}
          </div>

          {submitted ? (
            <div className="card text-center py-12">
              <CheckCircle size={56} className="text-green-500 mx-auto mb-4" />
              <h2 className="bengali text-2xl font-bold text-brand-dark mb-3">আবেদন সফল হয়েছে!</h2>
              <p className="bengali text-brand-dark/70 max-w-md mx-auto">
                আপনার ভর্তির আবেদন সফলভাবে গ্রহণ করা হয়েছে।
                আমরা শীঘ্রই আপনার সাথে যোগাযোগ করব।
              </p>
              <div className="mt-6">
                <a href="tel:01979615751" className="btn-primary">
                  এখনই কল করুন: 01979-615751
                </a>
              </div>
            </div>
          ) : (
            <div className="card">
              <h2 className="bengali text-2xl font-bold text-brand-dark mb-6">ভর্তির ফর্ম</h2>

              {error && (
                <div className="mb-5 flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm bengali">
                  <AlertCircle size={18} className="flex-shrink-0" />
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid sm:grid-cols-2 gap-5">
                  <div>
                    <label className="label bengali">শিক্ষার্থীর নাম *</label>
                    <input
                      type="text"
                      name="student_name"
                      value={form.student_name}
                      onChange={handleChange}
                      className="input-field bengali"
                      placeholder="পূর্ণ নাম লিখুন"
                      required
                    />
                  </div>
                  <div>
                    <label className="label bengali">অভিভাবকের নাম</label>
                    <input
                      type="text"
                      name="guardian_name"
                      value={form.guardian_name}
                      onChange={handleChange}
                      className="input-field bengali"
                      placeholder="অভিভাবকের নাম"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-5">
                  <div>
                    <label className="label">ফোন নম্বর *</label>
                    <input
                      type="tel"
                      name="phone"
                      value={form.phone}
                      onChange={handleChange}
                      className="input-field"
                      placeholder="01XXXXXXXXX"
                      required
                    />
                  </div>
                  <div>
                    <label className="label bengali">বর্তমান স্কুল</label>
                    <input
                      type="text"
                      name="school"
                      value={form.school}
                      onChange={handleChange}
                      className="input-field bengali"
                      placeholder="স্কুলের নাম"
                    />
                  </div>
                </div>

                <div>
                  <label className="label bengali">শ্রেণী</label>
                  <select name="class_name" value={form.class_name} onChange={handleChange} className="input-field bengali">
                    <option value="">বেছে নিন</option>
                    <option value="9">নবম শ্রেণী</option>
                    <option value="10">দশম শ্রেণী</option>
                  </select>
                </div>

                <div>
                  <label className="label bengali">পছন্দের বিষয়সমূহ</label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {subjectOptions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleSubject(s)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium bengali transition-all ${
                          form.subjects.includes(s)
                            ? 'bg-brand-red text-white shadow-sm'
                            : 'bg-cream-100 text-brand-dark border border-cream-300 hover:border-brand-red/40'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="label bengali">বার্তা (ঐচ্ছিক)</label>
                  <textarea
                    name="message"
                    value={form.message}
                    onChange={handleChange}
                    rows={4}
                    className="input-field bengali resize-none"
                    placeholder="কোনো বিশেষ প্রশ্ন বা তথ্য থাকলে লিখুন..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full text-base justify-center disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <span className="bengali">জমা দেওয়া হচ্ছে...</span>
                  ) : (
                    <span className="bengali">ভর্তির আবেদন করুন</span>
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      </section>

      <Footer />
    </div>
  )
}

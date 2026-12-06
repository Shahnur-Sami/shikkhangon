import React from 'react'
import Navbar from '../components/Navbar'
import Footer from '../components/Footer'
import { Phone, MapPin, ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { CheckCircle } from 'lucide-react'

export default function ContactPage() {
  const [form, setForm] = useState({ name: '', phone: '', message: '' })
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await supabase.from('admission_inquiries').insert([{
        student_name: form.name,
        phone: form.phone,
        message: form.message,
        subjects: [],
      }])
      setSubmitted(true)
    } catch (err) {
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
          <span className="badge-red bengali mb-4 inline-block">যোগাযোগ</span>
          <h1 className="bengali text-4xl font-bold mb-4">আমাদের সাথে যোগাযোগ করুন</h1>
          <p className="bengali text-cream-300 text-lg">
            সরাসরি চলে আসুন অথবা কল করুন।
          </p>
        </div>
      </section>

      <section className="py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-10">
            {/* Contact info */}
            <div className="space-y-6">
              <div className="card">
                <h3 className="bengali text-xl font-bold text-brand-dark mb-5">যোগাযোগের তথ্য</h3>
                <div className="space-y-5">
                  <a href="tel:01979615751" className="flex items-center gap-4 group">
                    <div className="w-12 h-12 bg-brand-red/10 rounded-xl flex items-center justify-center group-hover:bg-brand-red/20 transition-colors">
                      <Phone size={22} className="text-brand-red" />
                    </div>
                    <div>
                      <p className="text-xs text-brand-dark/50 font-semibold uppercase tracking-wider">ফোন</p>
                      <p className="font-bold text-brand-dark text-lg group-hover:text-brand-red transition-colors">01979-615751</p>
                    </div>
                  </a>
                  <a href="tel:01894344685" className="flex items-center gap-4 group">
                    <div className="w-12 h-12 bg-brand-red/10 rounded-xl flex items-center justify-center group-hover:bg-brand-red/20 transition-colors">
                      <Phone size={22} className="text-brand-red" />
                    </div>
                    <div>
                      <p className="text-xs text-brand-dark/50 font-semibold uppercase tracking-wider">ফোন</p>
                      <p className="font-bold text-brand-dark text-lg group-hover:text-brand-red transition-colors">01894-344685</p>
                    </div>
                  </a>
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 bg-brand-red/10 rounded-xl flex items-center justify-center flex-shrink-0">
                      <MapPin size={22} className="text-brand-red" />
                    </div>
                    <div>
                      <p className="text-xs text-brand-dark/50 font-semibold uppercase tracking-wider mb-1">অবস্থান</p>
                      <p className="bengali font-bold text-brand-dark text-lg leading-tight">বিজিসির দক্ষিণ গেইটের বিপরীত পাশে</p>
                      <p className="text-brand-dark/60 text-sm mt-1">Opposite the South Gate of BGC, Chittagong</p>
                      <a
                        href="https://maps.google.com/?q=BGC+South+Gate+Chittagong"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 text-brand-red text-sm hover:underline"
                      >
                        <ExternalLink size={14} />
                        Google Maps এ দেখুন
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick call buttons */}
              <div className="grid grid-cols-2 gap-3">
                <a href="tel:01979615751" className="btn-primary text-sm justify-center">
                  <Phone size={16} />
                  01979-615751
                </a>
                <a href="tel:01894344685" className="btn-secondary text-sm justify-center">
                  <Phone size={16} />
                  01894-344685
                </a>
              </div>

              {/* Map placeholder */}
              <div className="bg-brand-dark/5 border border-cream-300 rounded-xl p-4 h-48 flex items-center justify-center">
                <div className="text-center">
                  <MapPin size={32} className="text-brand-red mx-auto mb-2" />
                  <p className="bengali text-brand-dark/60 text-sm">ম্যাপ লোড করছে...</p>
                  <a
                    href="https://maps.google.com/?q=BGC+South+Gate+Chittagong"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-brand-red text-sm hover:underline"
                  >
                    <ExternalLink size={12} />
                    Google Maps
                  </a>
                </div>
              </div>
            </div>

            {/* Contact form */}
            <div className="card">
              {submitted ? (
                <div className="text-center py-10">
                  <CheckCircle size={48} className="text-green-500 mx-auto mb-4" />
                  <h3 className="bengali text-xl font-bold text-brand-dark mb-2">বার্তা পাঠানো হয়েছে!</h3>
                  <p className="bengali text-brand-dark/60">আমরা শীঘ্রই আপনার সাথে যোগাযোগ করব।</p>
                </div>
              ) : (
                <>
                  <h3 className="bengali text-xl font-bold text-brand-dark mb-5">বার্তা পাঠান</h3>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <label className="label bengali">আপনার নাম</label>
                      <input
                        type="text"
                        value={form.name}
                        onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                        className="input-field bengali"
                        placeholder="নাম লিখুন"
                        required
                      />
                    </div>
                    <div>
                      <label className="label">ফোন নম্বর</label>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                        className="input-field"
                        placeholder="01XXXXXXXXX"
                        required
                      />
                    </div>
                    <div>
                      <label className="label bengali">বার্তা</label>
                      <textarea
                        value={form.message}
                        onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                        rows={5}
                        className="input-field bengali resize-none"
                        placeholder="আপনার বার্তা লিখুন..."
                        required
                      />
                    </div>
                    <button type="submit" disabled={submitting} className="btn-primary w-full justify-center">
                      <span className="bengali">{submitting ? 'পাঠানো হচ্ছে...' : 'বার্তা পাঠান'}</span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Save, Settings } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { logSupabaseError } from '../../lib/supabaseError'
import AdminLayout from './AdminLayout'
import toast from 'react-hot-toast'

const defaultSettings = [
  { key: 'phone_1', value: '01979-615751', description: 'প্রথম ফোন নম্বর' },
  { key: 'phone_2', value: '01894-344685', description: 'দ্বিতীয় ফোন নম্বর' },
  { key: 'location_bn', value: 'বিজিসির দক্ষিণ গেইটের বিপরীত পাশে', description: 'অবস্থান (বাংলা)' },
  { key: 'location_en', value: 'Opposite the South Gate of BGC', description: 'Location (English)' },
  { key: 'google_maps_url', value: 'https://maps.google.com/?q=BGC+South+Gate+Chittagong', description: 'Google Maps লিঙ্ক' },
  { key: 'admission_status', value: 'open', description: 'ভর্তির অবস্থা (open/closed)' },
  { key: 'monthly_fee', value: '১২০০', description: 'মাসিক বেতন (বাংলা সংখ্যায়)' },
  { key: 'previous_fee', value: '১৫০০', description: 'পূর্ববর্তী বেতন (crossed out)' },
  { key: 'batch_start_month', value: 'জানুয়ারি', description: 'ব্যাচ শুরুর মাস' },
  { key: 'lectures_per_month', value: '২৪', description: 'মাসে লেকচার সংখ্যা' },
  { key: 'homepage_announcement', value: '', description: 'হোমপেজ বিজ্ঞপ্তি (ঐচ্ছিক)' },
  { key: 'admission_offer', value: 'ভর্তি হলে অধ্যায়ভিত্তিক প্রশ্নব্যাংক ফ্রি!', description: 'ভর্তির বিশেষ অফার' },
]

export default function AdminSettings() {
  const [settings, setSettings] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    supabase.from('website_settings').select('*').then(({ data, error }) => {
      if (error) {
        toast.error(logSupabaseError('AdminSettings.fetchSettings', error, 'সেটিংস লোড করতে সমস্যা হয়েছে'))
      }
      const map: Record<string, string> = {}
      ;(data || []).forEach((s: any) => { map[s.key] = s.value || '' })
      
      // Merge with defaults for any missing keys
      defaultSettings.forEach(d => {
        if (!(d.key in map)) map[d.key] = d.value
      })
      setSettings(map)
      setInitialized((data || []).length > 0)
      setLoading(false)
    })
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      const rows = Object.entries(settings).map(([key, value]) => ({
        key,
        value,
        description: defaultSettings.find(d => d.key === key)?.description || null,
        updated_at: new Date().toISOString(),
      }))

      const { error } = await supabase.from('website_settings').upsert(rows, { onConflict: 'key' })
      if (error) throw error
      toast.success('সেটিংস সংরক্ষিত হয়েছে!')
      setInitialized(true)
    } catch (err) {
      toast.error(logSupabaseError('AdminSettings.handleSave', err, 'সেটিংস সংরক্ষণ করতে সমস্যা হয়েছে'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminLayout title="ওয়েবসাইট সেটিংস">
      {!initialized && (
        <div className="mb-5 p-4 bg-amber-50 border border-amber-200 rounded-xl bengali text-amber-700 text-sm">
          ⚠️ সেটিংস এখনো ডেটাবেজে সংরক্ষিত হয়নি। নিচের তথ্য পূরণ করে সংরক্ষণ করুন।
        </div>
      )}

      {loading ? (
        <div className="text-center py-16 bengali text-brand-dark/40">লোড হচ্ছে...</div>
      ) : (
        <div className="max-w-2xl">
          <div className="card mb-5">
            <h3 className="bengali font-bold text-brand-dark text-lg mb-5 flex items-center gap-2">
              <Settings size={18} className="text-brand-red" />
              সাধারণ সেটিংস
            </h3>
            <div className="space-y-5">
              {defaultSettings.map((setting) => (
                <div key={setting.key}>
                  <label className="label bengali">{setting.description}</label>
                  <input
                    type="text"
                    value={settings[setting.key] || ''}
                    onChange={e => setSettings(s => ({ ...s, [setting.key]: e.target.value }))}
                    className="input-field bengali"
                    placeholder={setting.description}
                  />
                  <p className="text-xs text-brand-dark/40 mt-1 font-mono">key: {setting.key}</p>
                </div>
              ))}
            </div>
          </div>

          <button onClick={handleSave} disabled={saving} className="btn-primary w-full justify-center text-base">
            <Save size={18} />
            <span className="bengali">{saving ? 'সংরক্ষণ হচ্ছে...' : 'সেটিংস সংরক্ষণ করুন'}</span>
          </button>
        </div>
      )}
    </AdminLayout>
  )
}

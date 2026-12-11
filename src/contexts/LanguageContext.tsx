import React, { createContext, useContext, useEffect, useState } from 'react'

export type AppLanguage = 'en' | 'bn'

const LANG_STORAGE_KEY = 'shikkhangon_lang'

interface LanguageContextType {
  lang: AppLanguage
  setLang: (lang: AppLanguage) => void
  toggleLang: () => void
  t: (en: string, bn: string) => string
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined)

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY)
      if (saved === 'en' || saved === 'bn') return saved
    } catch {
      // Ignore storage errors
    }
    return 'en'
  })

  useEffect(() => {
    document.documentElement.lang = lang
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang)
    } catch {
      // Ignore storage errors
    }
  }, [lang])

  const setLang = (next: AppLanguage) => setLangState(next)
  const toggleLang = () => setLangState((prev) => (prev === 'en' ? 'bn' : 'en'))
  const t = (en: string, bn: string) => (lang === 'bn' ? bn : en)

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider')
  return ctx
}

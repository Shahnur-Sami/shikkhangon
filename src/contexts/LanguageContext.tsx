import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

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

  const setLang = useCallback((next: AppLanguage) => setLangState(next), [])
  const toggleLang = useCallback(() => setLangState((prev) => (prev === 'en' ? 'bn' : 'en')), [])
  const t = useCallback((en: string, bn: string) => (lang === 'bn' ? bn : en), [lang])
  const value = useMemo(() => ({ lang, setLang, toggleLang, t }), [lang, setLang, toggleLang, t])

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider')
  return ctx
}

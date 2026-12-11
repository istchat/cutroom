import { create } from 'zustand'
import { en, type StringKey } from './en'
import { ar } from './ar'

export type Lang = 'en' | 'ar'
const DICTS = { en, ar }
const STORAGE_KEY = 'cutroom.lang'

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'ar' || saved === 'en') return saved
    return navigator.language?.toLowerCase().startsWith('ar') ? 'ar' : 'en'
  } catch {
    return 'en'
  }
}

interface LangState {
  lang: Lang
  setLang: (l: Lang) => void
  toggle: () => void
}

export const useLang = create<LangState>((set, get) => ({
  lang: initialLang(),
  setLang: (lang) => {
    try {
      localStorage.setItem(STORAGE_KEY, lang)
    } catch {
      /* storage can be blocked; the session still switches */
    }
    set({ lang })
  },
  toggle: () => get().setLang(get().lang === 'en' ? 'ar' : 'en'),
}))

export function isRTL(lang: Lang): boolean {
  return lang === 'ar'
}

export function format(key: StringKey, vars?: Record<string, string | number>, lang: Lang = useLang.getState().lang): string {
  let out: string = DICTS[lang][key] ?? en[key] ?? key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v))
  }
  return out
}

/** Hook form: re-renders the component when the language changes. */
export function useT() {
  const lang = useLang((s) => s.lang)
  return (key: StringKey, vars?: Record<string, string | number>) => format(key, vars, lang)
}

export function useDir(): 'rtl' | 'ltr' {
  return isRTL(useLang((s) => s.lang)) ? 'rtl' : 'ltr'
}

export type { StringKey }

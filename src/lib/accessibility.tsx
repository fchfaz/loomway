import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export interface AccessibilityPrefs {
  fontSize: 'normal' | 'large'
  dyslexiaFriendly: boolean
  highContrast: boolean
}

const PREFS_KEY = 'loomway-a11y'
const DEFAULT_PREFS: AccessibilityPrefs = {
  fontSize: 'normal',
  dyslexiaFriendly: false,
  highContrast: false,
}

function readPrefs(): AccessibilityPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (!raw) return DEFAULT_PREFS
    const parsed = JSON.parse(raw) as Partial<AccessibilityPrefs>
    return {
      fontSize: parsed.fontSize === 'large' ? 'large' : 'normal',
      dyslexiaFriendly: Boolean(parsed.dyslexiaFriendly),
      highContrast: Boolean(parsed.highContrast),
    }
  } catch {
    return DEFAULT_PREFS
  }
}

interface A11yValue {
  prefs: AccessibilityPrefs
  setPrefs: (patch: Partial<AccessibilityPrefs>) => void
  contentClassName: string
}

const A11yContext = createContext<A11yValue>({
  prefs: DEFAULT_PREFS,
  setPrefs: () => {},
  contentClassName: '',
})

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const [prefs, setState] = useState<AccessibilityPrefs>(readPrefs)

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
    } catch {
      // ignore storage errors
    }
    const root = document.documentElement
    root.classList.toggle('a11y-large', prefs.fontSize === 'large')
    root.classList.toggle('a11y-dyslexia', prefs.dyslexiaFriendly)
    root.classList.toggle('a11y-contrast', prefs.highContrast)
  }, [prefs])

  const setPrefs = (patch: Partial<AccessibilityPrefs>) => {
    setState((prev) => ({ ...prev, ...patch }))
  }

  const contentClassName = [
    prefs.fontSize === 'large' ? 'text-lg leading-relaxed' : '',
    prefs.dyslexiaFriendly ? 'tracking-wide leading-loose' : '',
    prefs.highContrast ? 'contrast-125' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <A11yContext.Provider value={{ prefs, setPrefs, contentClassName }}>
      {children}
    </A11yContext.Provider>
  )
}

export const useAccessibility = () => useContext(A11yContext)

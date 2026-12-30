import type { Lang } from '../../lib/i18n'

/** Detect appropriate BCP-47 speech language tag for a prompt string. */
export function detectSpeechLang(text: string, fallback: Lang = 'id'): string {
  // Hiragana, Katakana, or common CJK kanji range
  if (/[\u3040-\u30ff\u4e00-\u9faf]/.test(text)) return 'ja-JP'
  return fallback === 'en' ? 'en-US' : 'id-ID'
}

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

export function stopSpeaking(): void {
  try {
    if (isTtsSupported()) window.speechSynthesis.cancel()
  } catch {
    // ignore speech errors
  }
}

export function speakText(text: string, fallbackLang: Lang = 'id', onEnd?: () => void): boolean {
  if (!isTtsSupported() || !text.trim()) return false
  try {
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text.trim())
    utter.lang = detectSpeechLang(text, fallbackLang)
    utter.rate = 0.96
    if (onEnd) {
      utter.onend = onEnd
      utter.onerror = onEnd
    }
    window.speechSynthesis.speak(utter)
    return true
  } catch {
    return false
  }
}

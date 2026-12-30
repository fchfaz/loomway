import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isTtsSupported, speakText, stopSpeaking } from '../features/live/tts'
import { useI18n } from '../lib/i18n'

export function ReadAloudButton({
  text,
  className = '',
  compact = false,
}: {
  text: string
  className?: string
  compact?: boolean
}) {
  const { lang, t } = useI18n()
  const [speaking, setSpeaking] = useState(false)

  useEffect(() => () => stopSpeaking(), [text])

  if (!isTtsSupported() || !text.trim()) return null

  const toggle = () => {
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    const ok = speakText(text, lang, () => setSpeaking(false))
    setSpeaking(ok)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={speaking ? t('a11y.stopRead') : t('a11y.readAloud')}
      title={speaking ? t('a11y.stopRead') : t('a11y.readAloud')}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${
        speaking ? 'border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300' : ''
      } ${className}`}
    >
      {speaking ? <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />}
      {!compact && <span>{speaking ? t('a11y.stopRead') : t('a11y.readAloud')}</span>}
    </button>
  )
}

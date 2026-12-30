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
      className={`tactile-btn inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl border border-[#C9DBD7] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-500/50 hover:bg-teal-50/60 dark:border-[#2C4B51] dark:bg-[#122225] dark:text-slate-200 dark:hover:border-teal-400/50 dark:hover:bg-[#183034] ${
        speaking ? 'border-teal-500 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200' : ''
      } ${className}`}
    >
      {speaking ? <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />}
      {!compact && <span>{speaking ? t('a11y.stopRead') : t('a11y.readAloud')}</span>}
    </button>
  )
}

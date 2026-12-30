import { Check, Copy } from 'lucide-react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { Button } from '../../components/ui'
import { useI18n } from '../../lib/i18n'

export function QrJoinCard({ pin }: { pin: string }) {
  const { t } = useI18n()
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const joinUrl = `${window.location.origin}/join?pin=${encodeURIComponent(pin)}`

  useEffect(() => {
    let active = true
    void QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 1,
      width: 204,
      color: { dark: '#0F2A2E', light: '#FFFFFF' },
    }).then((markup) => {
      if (active) setSvgMarkup(markup)
    })
    return () => {
      active = false
    }
  }, [joinUrl])

  async function copy() {
    try {
      await navigator.clipboard.writeText(joinUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // clipboard unavailable in restricted iframe
    }
  }

  return (
    <div className="loomway-surface animate-card-pop flex flex-col items-center gap-5 rounded-2xl border p-6 text-center sm:flex-row sm:text-left">
      <div className="flex h-48 w-48 shrink-0 items-center justify-center rounded-2xl border border-[#C9DBD7] bg-white p-2.5 shadow-sm">
        {svgMarkup ? (
          <img
            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`}
            alt={`QR ${joinUrl}`}
            className="h-full w-full"
          />
        ) : (
          <span className="text-xs font-semibold text-slate-400">QR</span>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2.5">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {t('host.scanPrompt')}{' '}
          <strong className="break-all font-bold text-slate-900 dark:text-slate-100">{window.location.host}/join</strong>{' '}
          {t('host.joinUrlHint')}
        </p>
        <p className="font-mono text-4xl font-bold tracking-[0.18em] text-teal-700 tabular-nums dark:text-teal-300 sm:text-5xl">
          {pin}
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1 sm:justify-start">
          <Button variant="outline" onClick={() => void copy()}>
            {copied ? <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-4 w-4" />}
            {copied ? t('nav.copied') : t('nav.copyLink')}
          </Button>
        </div>
      </div>
    </div>
  )
}

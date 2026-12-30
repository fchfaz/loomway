import { AlertTriangle, Clock } from 'lucide-react'

export function TimerBar({
  remainingMs,
  totalMs,
  label,
  hurryText,
}: {
  remainingMs: number | null
  totalMs: number
  label?: string
  hurryText?: string
}) {
  const safeRemaining = Math.max(0, remainingMs ?? 0)
  const seconds = Math.ceil(safeRemaining / 1000)
  const ratio = totalMs > 0 ? Math.min(1, Math.max(0, safeRemaining / totalMs)) : 0
  const urgent = remainingMs !== null && safeRemaining <= 5000 && safeRemaining > 0
  const warning = remainingMs !== null && safeRemaining <= 10000 && safeRemaining > 5000

  const barColor = urgent
    ? 'bg-rose-600 dark:bg-rose-500'
    : warning
      ? 'bg-amber-500 dark:bg-amber-400'
      : 'bg-teal-600 dark:bg-teal-400'

  const numColor = urgent
    ? 'text-rose-700 dark:text-rose-400 animate-urgent-pop'
    : warning
      ? 'text-amber-700 dark:text-amber-300'
      : 'text-teal-800 dark:text-teal-300'

  return (
    <div className="space-y-2.5" aria-live="polite">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Clock
            className={`h-5 w-5 ${urgent ? 'text-rose-600 dark:text-rose-400' : warning ? 'text-amber-600 dark:text-amber-400' : 'text-teal-600 dark:text-teal-400'}`}
            aria-hidden="true"
          />
          <span className={`inline-block font-mono text-4xl font-bold tabular-nums leading-none ${numColor}`}>
            {label ?? seconds}
          </span>
          {urgent && hurryText && (
            <span className="animate-bounce-in inline-flex items-center gap-1 text-xs font-bold text-rose-700 dark:text-rose-400">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {hurryText}
            </span>
          )}
        </div>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-[#DCEAE6] dark:bg-[#193035]">
        <div
          className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-linear ${barColor}`}
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
    </div>
  )
}

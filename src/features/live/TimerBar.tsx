import { AlertTriangle } from 'lucide-react'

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
    ? 'bg-rose-600'
    : warning
      ? 'bg-amber-500'
      : 'bg-indigo-600'

  return (
    <div className="space-y-2" aria-live="polite">
      <div className="flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <span
            className={`font-mono text-4xl font-semibold tabular-nums leading-none ${
              urgent ? 'text-rose-700' : 'text-slate-900'
            }`}
          >
            {label ?? seconds}
          </span>
          {urgent && hurryText && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {hurryText}
            </span>
          )}
        </div>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-linear ${barColor}`}
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
    </div>
  )
}

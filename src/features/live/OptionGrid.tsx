import { Check } from 'lucide-react'

const tilePalette = [
  { bg: 'bg-[#D6284F] hover:bg-[#C01E42]', glyph: '▲', label: 'A' },
  { bg: 'bg-[#0277BD] hover:bg-[#0164A0]', glyph: '◆', label: 'B' },
  { bg: 'bg-[#D97706] hover:bg-[#B45309]', glyph: '●', label: 'C' },
  { bg: 'bg-[#0F766E] hover:bg-[#0D625B]', glyph: '■', label: 'D' },
  { bg: 'bg-[#6D28D9] hover:bg-[#5B21B6]', glyph: '★', label: 'E' },
  { bg: 'bg-[#BE185D] hover:bg-[#9D174D]', glyph: '✚', label: 'F' },
]

export function OptionGrid({
  options,
  onPick,
  disabled,
  selected,
  selectedIds,
  correct,
  correctIds,
  counts,
  multiSelect = false,
  eliminatedIds,
}: {
  options: { id: string; text: string }[]
  onPick?: (id: string) => void
  disabled?: boolean
  selected?: string | null
  selectedIds?: string[]
  correct?: string | null
  correctIds?: string[]
  counts?: Record<string, number>
  multiSelect?: boolean
  eliminatedIds?: ReadonlySet<string>
}) {
  const totalVotes = counts
    ? options.reduce((sum, o) => sum + (counts[o.id] ?? 0), 0)
    : 0
  const hasReveal = Boolean(correct) || Boolean(correctIds && correctIds.length > 0)
  const correctSet = new Set(correctIds ?? (correct ? [correct] : []))
  const selectedSet = new Set(selectedIds ?? (selected ? [selected] : []))

  return (
    <div className="grid gap-3.5 sm:grid-cols-2">
      {options.map((o, i) => {
        const style = tilePalette[i % tilePalette.length]
        const isSelected = selectedSet.has(o.id)
        const isCorrect = correctSet.has(o.id)
        const isDimmed = hasReveal && !isCorrect
        const isEliminated = Boolean(eliminatedIds?.has(o.id))
        const count = counts ? (counts[o.id] ?? 0) : null
        const pct = count !== null && totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0
        const interactive = Boolean(onPick) && !disabled && !isEliminated

        return (
          <button
            key={o.id}
            type="button"
            disabled={disabled || !onPick || isEliminated}
            onClick={() => onPick?.(o.id)}
            style={{ animationDelay: `${i * 55}ms` }}
            className={`animate-card-pop tactile-tile relative min-h-[78px] overflow-hidden rounded-2xl p-4 text-left text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white sm:min-h-[88px] sm:p-5 ${
              style.bg
            } ${interactive ? 'tactile-tile-interactive cursor-pointer' : 'cursor-default'} ${
              isSelected ? 'ring-4 ring-slate-900/90 ring-offset-2 ring-offset-[#F3F7F6] dark:ring-white dark:ring-offset-[#0B1618]' : ''
            } ${isCorrect ? 'ring-4 ring-emerald-300' : ''} ${
              isEliminated ? 'scale-[0.97] opacity-30 grayscale' : isDimmed ? 'opacity-40 saturate-50' : 'opacity-100'
            }`}
          >
            {count !== null && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 origin-left bg-black/22 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ transform: `scaleX(${totalVotes > 0 ? count / totalVotes : 0})` }}
              />
            )}
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  aria-hidden="true"
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/22 text-base font-bold shadow-xs ${
                    isCorrect ? 'animate-bounce-in bg-white text-emerald-700' : ''
                  }`}
                >
                  {isCorrect ? (
                    <Check className="h-5 w-5" strokeWidth={3} />
                  ) : multiSelect && isSelected ? (
                    <Check className="h-5 w-5" strokeWidth={3} />
                  ) : (
                    style.glyph
                  )}
                </span>
                <span className={`min-w-0 text-base font-bold leading-snug break-words sm:text-lg ${isEliminated ? 'line-through' : ''}`}>{o.text}</span>
              </div>
              {count !== null && (
                <span className="shrink-0 font-mono text-sm font-bold tabular-nums">
                  {count} ({pct}%)
                </span>
              )}
            </div>
          </button>
        )
      })}
    </div>
  )
}

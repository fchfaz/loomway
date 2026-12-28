import { Check } from 'lucide-react'

const tilePalette = [
  { bg: 'bg-[#C81E45] hover:bg-[#AF193B]', glyph: '▲', label: 'A' },
  { bg: 'bg-[#0369A1] hover:bg-[#075985]', glyph: '◆', label: 'B' },
  { bg: 'bg-[#B45309] hover:bg-[#92400E]', glyph: '●', label: 'C' },
  { bg: 'bg-[#047857] hover:bg-[#065F46]', glyph: '■', label: 'D' },
]

export function OptionGrid({
  options,
  onPick,
  disabled,
  selected,
  correct,
  counts,
}: {
  options: { id: string; text: string }[]
  onPick?: (id: string) => void
  disabled?: boolean
  selected?: string | null
  correct?: string | null
  counts?: Record<string, number>
}) {
  const totalVotes = counts
    ? options.reduce((sum, o) => sum + (counts[o.id] ?? 0), 0)
    : 0

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map((o, i) => {
        const style = tilePalette[i % tilePalette.length]
        const isSelected = selected === o.id
        const isCorrect = correct === o.id
        const isDimmed = Boolean(correct && correct !== o.id)
        const count = counts ? (counts[o.id] ?? 0) : null
        const pct = count !== null && totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0
        const interactive = Boolean(onPick) && !disabled

        return (
          <button
            key={o.id}
            type="button"
            disabled={disabled || !onPick}
            onClick={() => onPick?.(o.id)}
            className={`relative min-h-[72px] overflow-hidden rounded-xl p-4 text-left text-white transition duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-white ${
              style.bg
            } ${interactive ? 'cursor-pointer active:scale-[0.985]' : 'cursor-default'} ${
              isSelected ? 'ring-4 ring-slate-900/90 dark:ring-white' : ''
            } ${isDimmed ? 'opacity-45' : 'opacity-100'}`}
          >
            {count !== null && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 origin-left bg-black/20 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ transform: `scaleX(${totalVotes > 0 ? count / totalVotes : 0})` }}
              />
            )}
            <div className="relative z-10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/20 text-sm font-bold"
                >
                  {isCorrect ? <Check className="h-5 w-5" strokeWidth={2.5} /> : style.glyph}
                </span>
                <span className="text-base font-semibold leading-snug sm:text-lg">{o.text}</span>
              </div>
              {count !== null && (
                <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">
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

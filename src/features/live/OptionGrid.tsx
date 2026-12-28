const colors = ['bg-rose-600', 'bg-sky-600', 'bg-amber-600', 'bg-emerald-600']

export function OptionGrid({ options, onPick, disabled, selected, correct, counts }: {
  options: { id: string; text: string }[]
  onPick?: (id: string) => void
  disabled?: boolean
  selected?: string | null
  correct?: string | null
  counts?: Record<string, number>
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map((o, i) => (
        <button key={o.id} type="button" disabled={disabled || !onPick} onClick={() => onPick?.(o.id)}
          className={`rounded-xl p-4 text-left text-lg font-medium text-white ${colors[i]}
            ${selected === o.id ? 'ring-4 ring-slate-900' : ''} ${correct && correct !== o.id ? 'opacity-40' : ''}`}>
          {correct === o.id && '✓ '}{o.text}
          {counts && <span className="float-right tabular-nums">{counts[o.id] ?? 0}</span>}
        </button>
      ))}
    </div>
  )
}

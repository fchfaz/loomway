import { Flame } from 'lucide-react'
import { Card } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import type { Standing } from '../../lib/types'

export function Leaderboard({ rows }: { rows: Standing[] }) {
  const { t } = useI18n()
  return (
    <Card className="space-y-3">
      <h2 className="text-base font-semibold text-slate-900">{t('board.title')}</h2>
      <ol className="divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.nickname} className="flex items-center justify-between gap-4 py-2.5 text-sm">
            <span className="flex min-w-0 items-center gap-3">
              <span className="w-6 shrink-0 font-mono text-xs font-semibold text-slate-500 tabular-nums">
                {r.rank}.
              </span>
              <span className="truncate font-medium text-slate-900">{r.nickname}</span>
              {r.streak !== undefined && r.streak >= 2 && (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-700 tabular-nums">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('streak.badge', { n: r.streak })}
                </span>
              )}
            </span>
            <span className="shrink-0 font-mono font-semibold text-indigo-700 tabular-nums">
              {r.score}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

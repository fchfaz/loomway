import { Card } from '../../components/ui'
import type { Standing } from '../../lib/types'

export function Leaderboard({ rows }: { rows: Standing[] }) {
  return (
    <Card>
      <h2 className="mb-2 font-semibold">Peringkat teratas</h2>
      <ol className="space-y-1">
        {rows.map((r) => (
          <li key={r.nickname} className="flex justify-between tabular-nums">
            <span>{r.rank}. {r.nickname}</span><span>{r.score}</span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

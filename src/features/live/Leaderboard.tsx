import { Flame, Users } from 'lucide-react'
import { Card } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import type { Standing, TeamStanding } from '../../lib/types'
import { getAvatar } from './avatars'
import { formatTeamName, TEAM_META } from './teams'

export function Leaderboard({ rows }: { rows: Standing[] }) {
  const { lang, t } = useI18n()
  return (
    <Card className="space-y-3">
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t('board.title')}</h2>
      <ol className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((r) => {
          const teamMeta = r.team ? TEAM_META[r.team] : null
          const avatar = getAvatar(r.avatar)
          return (
            <li key={r.nickname} className="flex items-center justify-between gap-4 py-2.5 text-sm">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="w-6 shrink-0 font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                  {r.rank}.
                </span>
                {avatar && (
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${avatar.bg}`}
                  >
                    {avatar.emoji}
                  </span>
                )}
                <span className="truncate font-medium text-slate-900 dark:text-slate-100">{r.nickname}</span>
                {teamMeta && r.team && (
                  <span className={`shrink-0 text-xs font-medium ${teamMeta.colorClass}`}>
                    {teamMeta.shape} {formatTeamName(r.team, lang)}
                  </span>
                )}
                {r.streak !== undefined && r.streak >= 2 && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('streak.badge', { n: r.streak })}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-mono font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">
                {r.score}
              </span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

export function TeamLeaderboard({ rows }: { rows: TeamStanding[] }) {
  const { lang, t } = useI18n()
  if (rows.length === 0) return null
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t('board.teamsTitle')}</h2>
      </div>
      <ol className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((team) => {
          const meta = TEAM_META[team.team]
          return (
            <li key={team.team} className="flex items-center justify-between gap-4 py-2.5 text-sm">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="w-6 shrink-0 font-mono text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                  {team.rank}.
                </span>
                <span className={`truncate font-semibold ${meta?.colorClass ?? 'text-slate-900 dark:text-slate-100'}`}>
                  {meta?.shape ? `${meta.shape} ` : ''}
                  {formatTeamName(team.team, lang)}
                </span>
                <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                  {t('board.teamMembers', { n: team.members })}
                </span>
              </span>
              <span className="shrink-0 font-mono font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">
                {t('board.teamAvg', { n: team.score })}
              </span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

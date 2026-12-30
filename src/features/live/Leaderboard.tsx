import { Flame, Trophy, Users } from 'lucide-react'
import { Card } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import type { Standing, TeamStanding } from '../../lib/types'
import { getAvatar } from './avatars'
import { formatTeamName, TEAM_META } from './teams'

const rankAccent = (rank: number) => {
  if (rank === 1) return 'text-amber-600 dark:text-amber-400 font-bold'
  if (rank === 2) return 'text-slate-600 dark:text-slate-300 font-bold'
  if (rank === 3) return 'text-orange-700 dark:text-orange-400 font-bold'
  return 'text-slate-500 dark:text-slate-400 font-semibold'
}

export function Leaderboard({ rows }: { rows: Standing[] }) {
  const { lang, t } = useI18n()
  return (
    <Card className="animate-card-pop space-y-3">
      <div className="flex items-center gap-2">
        <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{t('board.title')}</h2>
      </div>
      <ol className="divide-y divide-[#E4EEEB] dark:divide-[#20393E]">
        {rows.map((r, idx) => {
          const teamMeta = r.team ? TEAM_META[r.team] : null
          const avatar = getAvatar(r.avatar)
          return (
            <li
              key={r.nickname}
              style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
              className="animate-fade-in-up flex items-center justify-between gap-4 rounded-xl px-2 py-2.5 text-sm transition hover:bg-teal-50/50 dark:hover:bg-[#172C30]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className={`w-7 shrink-0 font-mono text-xs tabular-nums ${rankAccent(r.rank)}`}>
                  {r.rank}.
                </span>
                {avatar && (
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm shadow-xs ${avatar.bg}`}
                  >
                    {avatar.emoji}
                  </span>
                )}
                <span className="truncate font-semibold text-slate-900 dark:text-slate-100">{r.nickname}</span>
                {teamMeta && r.team && (
                  <span className={`shrink-0 text-xs font-semibold ${teamMeta.colorClass}`}>
                    {teamMeta.shape} {formatTeamName(r.team, lang)}
                  </span>
                )}
                {r.streak !== undefined && r.streak >= 2 && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-amber-700 tabular-nums dark:text-amber-400">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('streak.badge', { n: r.streak })}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-mono font-bold text-teal-700 tabular-nums dark:text-teal-300">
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
    <Card className="animate-card-pop space-y-3">
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-teal-700 dark:text-teal-300" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{t('board.teamsTitle')}</h2>
      </div>
      <ol className="divide-y divide-[#E4EEEB] dark:divide-[#20393E]">
        {rows.map((team, idx) => {
          const meta = TEAM_META[team.team]
          return (
            <li
              key={team.team}
              style={{ animationDelay: `${idx * 45}ms` }}
              className="animate-fade-in-up flex items-center justify-between gap-4 rounded-xl px-2 py-2.5 text-sm transition hover:bg-teal-50/50 dark:hover:bg-[#172C30]"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className={`w-7 shrink-0 font-mono text-xs tabular-nums ${rankAccent(team.rank)}`}>
                  {team.rank}.
                </span>
                <span className={`truncate font-bold ${meta?.colorClass ?? 'text-slate-900 dark:text-slate-100'}`}>
                  {meta?.shape ? `${meta.shape} ` : ''}
                  {formatTeamName(team.team, lang)}
                </span>
                <span className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {t('board.teamMembers', { n: team.members })}
                </span>
              </span>
              <span className="shrink-0 font-mono font-bold text-teal-700 tabular-nums dark:text-teal-300">
                {t('board.teamAvg', { n: team.score })}
              </span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

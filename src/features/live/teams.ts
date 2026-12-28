import type { Lang } from '../../lib/i18n'
import type { TeamStanding } from '../../lib/types'

export const TEAM_KEYS = ['team-1', 'team-2', 'team-3', 'team-4'] as const
export type TeamKey = (typeof TEAM_KEYS)[number]

export interface TeamMeta {
  id: string
  en: string
  shape: string
  dot: string
  colorClass: string
}

export const TEAM_META: Record<string, TeamMeta> = {
  'team-1': { id: 'Skuad Merah', en: 'Red Squad', shape: '▲', dot: 'bg-rose-600', colorClass: 'text-rose-700 dark:text-rose-400' },
  'team-2': { id: 'Skuad Biru', en: 'Blue Squad', shape: '◆', dot: 'bg-sky-600', colorClass: 'text-sky-700 dark:text-sky-400' },
  'team-3': { id: 'Skuad Kuning', en: 'Gold Squad', shape: '●', dot: 'bg-amber-600', colorClass: 'text-amber-700 dark:text-amber-400' },
  'team-4': { id: 'Skuad Hijau', en: 'Green Squad', shape: '■', dot: 'bg-emerald-600', colorClass: 'text-emerald-700 dark:text-emerald-400' },
}

export function formatTeamName(team: string | null | undefined, lang: Lang): string {
  if (!team) return ''
  const meta = TEAM_META[team]
  if (!meta) return team
  return meta[lang]
}

export function pickBalancedTeam(existingTeams: ReadonlyArray<string | null | undefined>, teamCount: number): TeamKey {
  const count = Math.min(4, Math.max(2, teamCount))
  const keys = TEAM_KEYS.slice(0, count)
  const tally = new Map<TeamKey, number>(keys.map((k) => [k, 0]))
  for (const t of existingTeams) {
    if (t && tally.has(t as TeamKey)) {
      tally.set(t as TeamKey, (tally.get(t as TeamKey) ?? 0) + 1)
    }
  }
  let chosen = keys[0]
  let min = tally.get(chosen) ?? 0
  for (const k of keys.slice(1)) {
    const val = tally.get(k) ?? 0
    if (val < min) {
      min = val
      chosen = k
    }
  }
  return chosen
}

export function computeTeamLeaderboard(
  rows: ReadonlyArray<{ team?: string | null; score: number }>,
): TeamStanding[] {
  const groups = new Map<string, { total: number; members: number }>()
  for (const r of rows) {
    if (!r.team) continue
    const prev = groups.get(r.team) ?? { total: 0, members: 0 }
    groups.set(r.team, { total: prev.total + r.score, members: prev.members + 1 })
  }
  const sorted = Array.from(groups.entries())
    .map(([team, g]) => ({
      team,
      total_score: g.total,
      members: g.members,
      score: g.members > 0 ? Math.round(g.total / g.members) : 0,
    }))
    .sort((a, b) => b.score - a.score || b.total_score - a.total_score)

  let rank = 1
  return sorted.map((item, idx) => {
    if (idx > 0 && item.score !== sorted[idx - 1].score) {
      rank = idx + 1
    }
    return { ...item, rank }
  })
}

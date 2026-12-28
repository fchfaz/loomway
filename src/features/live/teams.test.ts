import { describe, expect, it } from 'vitest'
import { computeTeamLeaderboard, formatTeamName, pickBalancedTeam } from './teams'

describe('teams helpers', () => {
  it('balances players evenly across the configured squad count', () => {
    expect(pickBalancedTeam([], 2)).toBe('team-1')
    expect(pickBalancedTeam(['team-1'], 2)).toBe('team-2')
    expect(pickBalancedTeam(['team-1', 'team-2'], 3)).toBe('team-3')
    expect(pickBalancedTeam(['team-1', 'team-2', 'team-3', 'team-1'], 3)).toBe('team-2')
    expect(pickBalancedTeam([null, undefined, 'team-1'], 2)).toBe('team-2')
  })

  it('ranks squads by average score per member', () => {
    const standings = computeTeamLeaderboard([
      { score: 1000, team: 'team-1' },
      { score: 500, team: 'team-1' },
      { score: 900, team: 'team-2' },
    ])
    expect(standings).toHaveLength(2)
    expect(standings[0]).toMatchObject({ team: 'team-2', members: 1, total_score: 900, score: 900, rank: 1 })
    expect(standings[1]).toMatchObject({ team: 'team-1', members: 2, total_score: 1500, score: 750, rank: 2 })
  })

  it('assigns tied ranks when average scores match', () => {
    const standings = computeTeamLeaderboard([
      { score: 800, team: 'team-1' },
      { score: 800, team: 'team-2' },
      { score: 400, team: 'team-3' },
    ])
    expect(standings.map((s) => s.rank)).toEqual([1, 1, 3])
  })

  it('formats squad names in Indonesian and English', () => {
    expect(formatTeamName('team-1', 'id')).toBe('Skuad Merah')
    expect(formatTeamName('team-1', 'en')).toBe('Red Squad')
    expect(formatTeamName('unknown', 'en')).toBe('unknown')
    expect(formatTeamName(null, 'id')).toBe('')
  })
})

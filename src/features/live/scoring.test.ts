import { describe, expect, it } from 'vitest'
import { calcSpeedScore, computeCurrentStreak, shuffleArray, streakBonus } from './scoring'

describe('live scoring & shuffle helpers', () => {
  it('calculates streak bonus starting at 2 consecutive correct answers and caps at 500', () => {
    expect(streakBonus(0)).toBe(0)
    expect(streakBonus(1)).toBe(0)
    expect(streakBonus(2)).toBe(100)
    expect(streakBonus(3)).toBe(200)
    expect(streakBonus(6)).toBe(500)
    expect(streakBonus(10)).toBe(500)
  })

  it('computes trailing correct streak accurately', () => {
    expect(computeCurrentStreak([true, true, false, true, true, true])).toBe(3)
    expect(computeCurrentStreak([true, true, null])).toBe(0)
    expect(computeCurrentStreak([])).toBe(0)
  })

  it('shuffles without mutating or losing elements', () => {
    const input = [1, 2, 3, 4, 5]
    const output = shuffleArray(input)
    expect(output).toHaveLength(input.length)
    expect([...output].sort()).toEqual(input)
    expect(input).toEqual([1, 2, 3, 4, 5])
  })

  it('matches Postgres speed score curve', () => {
    expect(calcSpeedScore(1000, 0, 20)).toBe(1000)
    expect(calcSpeedScore(1000, 20000, 20)).toBe(500)
    expect(calcSpeedScore(1000, 10000, 20)).toBe(750)
  })
})

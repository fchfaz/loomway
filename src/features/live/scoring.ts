/** Calculate streak bonus points starting from the 2nd consecutive correct answer (+100 per step, max +500). */
export function streakBonus(streak: number): number {
  if (streak < 2) return 0
  return Math.min(500, (streak - 1) * 100)
}

/** Fisher-Yates shuffle returning a new array without mutating input. */
export function shuffleArray<T>(items: readonly T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Compute consecutive correct streak ending at the latest answered closed question. */
export function computeCurrentStreak(orderedResults: ReadonlyArray<boolean | null>): number {
  let streak = 0
  for (let i = orderedResults.length - 1; i >= 0; i--) {
    if (orderedResults[i] === true) streak += 1
    else break
  }
  return streak
}

/** Compute base speed score matching PostgreSQL calc_score(). */
export function calcSpeedScore(points: number, elapsedMs: number, limitS: number): number {
  const clamped = Math.min(Math.max(elapsedMs, 0), limitS * 1000)
  return Math.round(points * (1 - (0.5 * clamped) / (limitS * 1000)))
}

import { describe, expect, it } from 'vitest'
import { remainingMs } from './time'

describe('remainingMs', () => {
  const now = '2026-12-28T00:00:00.000Z'
  const target = '2026-12-28T00:00:10.000Z'
  it('mengurangi waktu yang lewat sejak snapshot diterima', () => expect(remainingMs(target, now, 1000, 4000)).toBe(7000))
  it('tidak pernah negatif', () => expect(remainingMs(target, now, 0, 60000)).toBe(0))
})

import { describe, expect, it } from 'vitest'
import { buildCsv } from './csv'

describe('buildCsv', () => {
  it('adds UTF-8 BOM and escapes commas, quotes, and newlines', () => {
    const out = buildCsv(['Rank', 'Name'], [[1, 'Budi, "Ace"'], [2, 'Sari\nN5']])
    expect(out.startsWith('\uFEFF')).toBe(true)
    expect(out).toContain('1,"Budi, ""Ace"""')
    expect(out).toContain('2,"Sari\nN5"')
  })
})

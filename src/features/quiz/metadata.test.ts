import { describe, expect, it } from 'vitest'
import { formatQuizDescription, parseQuizMeta } from './metadata'

describe('quiz metadata tags', () => {
  it('formats and parses level and category tags cleanly', () => {
    const encoded = formatQuizDescription('Latihan partikel', 'N5', 'Tata Bahasa')
    expect(encoded).toBe('[N5] [Tata Bahasa] Latihan partikel')
    expect(parseQuizMeta('Kuis', encoded)).toEqual({
      level: 'N5',
      category: 'Tata Bahasa',
      cleanDescription: 'Latihan partikel',
    })
  })

  it('infers tags for general study quizzes without explicit prefixes', () => {
    expect(parseQuizMeta('Aljabar Dasar', 'Persamaan linear')).toEqual({
      level: 'Dasar',
      category: 'Matematika',
      cleanDescription: 'Persamaan linear',
    })
    expect(parseQuizMeta('JLPT N3 Kosakata', null)).toEqual({
      level: 'N3',
      category: 'Kosakata',
      cleanDescription: '',
    })
  })

  it('replaces previous tags without duplicating them', () => {
    const updated = formatQuizDescription('[N5] [Kosakata] Latihan harian', 'N4', 'Kanji')
    expect(updated).toBe('[N4] [Kanji] Latihan harian')
  })

  it('preserves unrelated user bracket prefixes', () => {
    const parsed = parseQuizMeta('Ujian', '[Kelas A] Soal mingguan')
    expect(parsed.cleanDescription).toBe('[Kelas A] Soal mingguan')
    expect(parsed.level).toBeNull()
  })
})

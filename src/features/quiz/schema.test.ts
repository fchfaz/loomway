import { describe, expect, it } from 'vitest'
import { questionSchema } from './schema'

const base = {
  type: 'multiple_choice', prompt: 'x', time_limit_s: 20, points: 1000,
  options: [{ text: 'a', is_correct: true }, { text: 'b', is_correct: false }],
}

describe('questionSchema', () => {
  it('menerima soal yang valid', () => expect(questionSchema.safeParse(base).success).toBe(true))
  it('menolak dua jawaban benar', () =>
    expect(questionSchema.safeParse({ ...base, options: base.options.map((o) => ({ ...o, is_correct: true })) }).success).toBe(false))
  it('menolak Benar/Salah dengan 3 opsi', () =>
    expect(questionSchema.safeParse({ ...base, type: 'true_false', options: [...base.options, { text: 'c', is_correct: false }] }).success).toBe(false))
})

import { expect, it } from 'vitest'
import { accuracy } from './stats'

it('menghitung akurasi', () => {
  expect(accuracy(1, 3)).toBe(33)
  expect(accuracy(0, 0)).toBe(0)
})

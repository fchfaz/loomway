import { describe, expect, it } from 'vitest'
import { BULK_EXAMPLE_EN, BULK_EXAMPLE_ID, parseBulkQuestions } from './bulkParser'

describe('parseBulkQuestions', () => {
  it('parses the Indonesian and English examples into valid drafts', () => {
    const idItems = parseBulkQuestions(BULK_EXAMPLE_ID)
    expect(idItems).toHaveLength(3)
    expect(idItems.every((i) => i.draft !== null)).toBe(true)
    expect(idItems[1].draft?.type).toBe('true_false')

    const enItems = parseBulkQuestions(BULK_EXAMPLE_EN)
    expect(enItems).toHaveLength(3)
    expect(enItems.every((i) => i.draft !== null)).toBe(true)
    expect(enItems[1].draft?.type).toBe('true_false')
  })

  it('flags blocks missing a marked correct answer', () => {
    const items = parseBulkQuestions('Test?\nA\nB')
    expect(items).toHaveLength(1)
    expect(items[0].draft).toBeNull()
    expect(items[0].error).not.toBeNull()
  })

  it('parses multiple pipe-separated one-line questions', () => {
    const items = parseBulkQuestions('Q1? | *A | B\nQ2? | C | *D')
    expect(items).toHaveLength(2)
    expect(items[0].draft?.options[0].is_correct).toBe(true)
    expect(items[1].draft?.options[1].is_correct).toBe(true)
  })
})

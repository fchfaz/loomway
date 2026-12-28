import { describe, expect, it } from 'vitest'
import { CATEGORY_TAGS, LEVEL_TAGS } from './metadata'
import { questionSchema } from './schema'
import { QUIZ_TEMPLATES } from './templates'

describe('QUIZ_TEMPLATES', () => {
  it('contains unique multi-subject templates with valid levels, categories, and questions', () => {
    const ids = new Set(QUIZ_TEMPLATES.map((t) => t.id))
    expect(ids.size).toBe(QUIZ_TEMPLATES.length)
    expect(QUIZ_TEMPLATES.length).toBeGreaterThanOrEqual(10)

    for (const template of QUIZ_TEMPLATES) {
      expect(LEVEL_TAGS).toContain(template.level)
      expect(CATEGORY_TAGS).toContain(template.category)
      expect(template.title.trim().length).toBeGreaterThan(0)
      expect(template.questions.length).toBeGreaterThan(0)
      for (const question of template.questions) {
        const result = questionSchema.safeParse(question)
        expect(result.success, `${template.id}: ${question.prompt}`).toBe(true)
      }
    }
  })
})

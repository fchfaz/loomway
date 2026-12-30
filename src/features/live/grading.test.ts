import { describe, expect, it } from 'vitest'
import {
  gradeFillBlank,
  gradeMultiSelect,
  isGradedType,
  isSafeImageUrl,
  parseAcceptedAnswers,
} from './grading'
import { detectSpeechLang } from './tts'

describe('grading helpers', () => {
  it('classifies graded vs ungraded question types', () => {
    expect(isGradedType('multiple_choice')).toBe(true)
    expect(isGradedType('multi_select')).toBe(true)
    expect(isGradedType('true_false')).toBe(true)
    expect(isGradedType('fill_blank')).toBe(true)
    expect(isGradedType('poll')).toBe(false)
    expect(isGradedType('open_ended')).toBe(false)
    expect(isGradedType('slide')).toBe(false)
  })

  it('parses and grades fill-in-the-blank answers case-insensitively', () => {
    const accepted = parseAcceptedAnswers('air | Mizu | water | Air')
    expect(accepted).toEqual(['air', 'Mizu', 'water'])
    expect(gradeFillBlank('  AIR  ', accepted)).toBe(true)
    expect(gradeFillBlank('mizu', accepted)).toBe(true)
    expect(gradeFillBlank('api', accepted)).toBe(false)
    expect(gradeFillBlank('', accepted)).toBe(false)
  })

  it('grades multi-select with exact set equality', () => {
    expect(gradeMultiSelect(['a', 'b'], ['b', 'a'])).toBe(true)
    expect(gradeMultiSelect(['a'], ['a', 'b'])).toBe(false)
    expect(gradeMultiSelect(['a', 'b', 'c'], ['a', 'b'])).toBe(false)
    expect(gradeMultiSelect([], ['a'])).toBe(false)
  })

  it('allows only http/https image URLs', () => {
    expect(isSafeImageUrl('https://example.com/a.png')).toBe(true)
    expect(isSafeImageUrl('http://example.com/a.png')).toBe(true)
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeImageUrl('data:text/html,hi')).toBe(false)
    expect(isSafeImageUrl('')).toBe(false)
  })

  it('detects Japanese speech language automatically', () => {
    expect(detectSpeechLang('「水」の意味は何ですか', 'en')).toBe('ja-JP')
    expect(detectSpeechLang('What is water?', 'en')).toBe('en-US')
    expect(detectSpeechLang('Apa arti air?', 'id')).toBe('id-ID')
  })
})

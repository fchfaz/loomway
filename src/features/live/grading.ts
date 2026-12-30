import type { QuestionType } from '../../lib/types'

/** Returns true for question types that contribute to score/accuracy. */
export function isGradedType(type: QuestionType): boolean {
  return (
    type === 'multiple_choice' ||
    type === 'multi_select' ||
    type === 'true_false' ||
    type === 'fill_blank'
  )
}

/** Returns true for types that use option tiles. */
export function hasOptionsType(type: QuestionType): boolean {
  return (
    type === 'multiple_choice' ||
    type === 'multi_select' ||
    type === 'true_false' ||
    type === 'poll'
  )
}

/** Returns true for types that accept typed text responses. */
export function isTextResponseType(type: QuestionType): boolean {
  return type === 'fill_blank' || type === 'open_ended'
}

/** Split pipe- or newline-delimited accepted answers for fill-in-the-blank. */
export function parseAcceptedAnswers(raw: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(/[|\r\n]+/)) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const key = normalizeAnswerText(trimmed)
    if (!seen.has(key)) {
      seen.add(key)
      out.push(trimmed)
    }
  }
  return out
}

/** Normalize user or reference text for forgiving fill-in-the-blank matching. */
export function normalizeAnswerText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
}

/** Check if a typed answer matches any accepted answer (case-insensitive, trimmed). */
export function gradeFillBlank(
  userText: string,
  acceptedAnswers: ReadonlyArray<string> | null | undefined,
): boolean {
  if (!acceptedAnswers || acceptedAnswers.length === 0) return false
  const normalized = normalizeAnswerText(userText)
  if (!normalized) return false
  return acceptedAnswers.some((ans) => normalizeAnswerText(ans) === normalized)
}

/** Check if selected option IDs exactly match the set of correct option IDs. */
export function gradeMultiSelect(
  selectedIds: ReadonlyArray<string>,
  correctIds: ReadonlyArray<string>,
): boolean {
  if (correctIds.length === 0) return false
  const selected = new Set(selectedIds)
  const expected = new Set(correctIds)
  if (selected.size !== expected.size) return false
  for (const id of expected) {
    if (!selected.has(id)) return false
  }
  return true
}

/** Validate safe image URLs (http/https or data:image). */
export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return false
  const trimmed = url.trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

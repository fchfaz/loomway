import { questionSchema, type QuestionDraft } from './schema'

export interface ParsedBulkItem {
  index: number
  draft: QuestionDraft | null
  promptPreview: string
  error: string | null
}

function stripOptionPrefix(raw: string): { text: string; isCorrect: boolean } {
  let s = raw.trim()
  let isCorrect = false
  if (s.startsWith('*')) {
    isCorrect = true
    s = s.slice(1).trim()
  }
  s = s.replace(/^(?:[A-Da-d][.)]\s+|\d+[.)]\s+)/, '').trim()
  if (!isCorrect && s.startsWith('*')) {
    isCorrect = true
    s = s.slice(1).trim()
  }
  return { text: s, isCorrect }
}

function parseSingleBlock(rawBlock: string, index: number): ParsedBulkItem {
  const lines = rawBlock
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (lines.length === 0) {
    return { index, draft: null, promptPreview: '', error: 'Blok kosong.' }
  }

  let prompt = ''
  let optionTokens: string[] = []

  if (lines.length === 1 && lines[0].includes('|')) {
    const parts = lines[0].split('|').map((p) => p.trim()).filter(Boolean)
    prompt = parts[0] ?? ''
    optionTokens = parts.slice(1)
  } else {
    prompt = lines[0].replace(/^\d+[.)]\s+/, '').trim()
    optionTokens = lines.slice(1)
  }

  const options = optionTokens.map((tok) => {
    const parsed = stripOptionPrefix(tok)
    return { text: parsed.text, is_correct: parsed.isCorrect }
  })

  const isTrueFalse =
    options.length === 2 &&
    options.every((o) => /^(benar|salah|true|false)$/i.test(o.text))
  const correctCount = options.filter((o) => o.is_correct).length
  const isMultiSelect = !isTrueFalse && correctCount > 1

  const candidate = {
    type: isTrueFalse
      ? ('true_false' as const)
      : isMultiSelect
        ? ('multi_select' as const)
        : ('multiple_choice' as const),
    prompt,
    time_limit_s: 20,
    points: 1000,
    options,
  }

  const parsed = questionSchema.safeParse(candidate)
  if (!parsed.success) {
    return {
      index,
      draft: null,
      promptPreview: prompt || lines[0],
      error: parsed.error.issues[0]?.message ?? 'Format tidak valid.',
    }
  }

  return {
    index,
    draft: parsed.data,
    promptPreview: parsed.data.prompt,
    error: null,
  }
}

export function parseBulkQuestions(input: string): ParsedBulkItem[] {
  const normalized = input.trim()
  if (!normalized) return []

  const rawBlocks = normalized.split(/\r?\n\s*\r?\n+/)
  const expanded: string[] = []
  for (const block of rawBlocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    if (lines.length > 1 && lines.every((l) => l.includes('|'))) {
      expanded.push(...lines)
    } else if (lines.length > 0) {
      expanded.push(block)
    }
  }

  return expanded.map((block, idx) => parseSingleBlock(block, idx + 1))
}

export const BULK_EXAMPLE_ID = `Apa arti dari 「水」(みず)?
* Air
Api
Angin
Tanah

「電車」(でんしゃ) artinya kereta api.
* Benar
Salah

Berapa nilai x dari 2x + 6 = 14? | 3 | *4 | 5 | 8`

export const BULK_EXAMPLE_EN = `What is the meaning of 「水」(みず)?
* Water
Fire
Wind
Earth

「電車」(でんしゃ) means train.
* True
False

What is x in 2x + 6 = 14? | 3 | *4 | 5 | 8`

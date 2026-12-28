export const LEVEL_TAGS = ['N5', 'N4', 'N3', 'Dasar', 'Menengah', 'Lanjutan'] as const
export type LevelTag = (typeof LEVEL_TAGS)[number]

export const CATEGORY_TAGS = [
  'Tata Bahasa',
  'Kosakata',
  'Kanji',
  'Matematika',
  'Sains',
  'Sejarah',
  'Geografi',
  'Pemrograman',
  'Umum',
] as const
export type CategoryTag = (typeof CATEGORY_TAGS)[number]

export interface QuizMeta {
  level: LevelTag | null
  category: CategoryTag | null
  cleanDescription: string
}

const LEVEL_SET = new Set<string>(LEVEL_TAGS)
const CATEGORY_SET = new Set<string>(CATEGORY_TAGS)

export const LEVEL_BADGE_STYLES: Record<LevelTag, string> = {
  N5: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  N4: 'border-sky-200 bg-sky-50 text-sky-700',
  N3: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  Dasar: 'border-teal-200 bg-teal-50 text-teal-700',
  Menengah: 'border-amber-200 bg-amber-50 text-amber-800',
  Lanjutan: 'border-violet-200 bg-violet-50 text-violet-700',
}

export const formatLevelLabel = (level: LevelTag): string =>
  level === 'N5' || level === 'N4' || level === 'N3' ? `JLPT ${level}` : level

const LEADING_TAG_RE = /^\[([^\]]+)\]\s*/

function stripKnownTags(raw: string): {
  level: LevelTag | null
  category: CategoryTag | null
  rest: string
} {
  let rest = raw.trimStart()
  let level: LevelTag | null = null
  let category: CategoryTag | null = null

  while (true) {
    const match = rest.match(LEADING_TAG_RE)
    if (!match) break
    const token = match[1].trim()
    const jlptNormalized = token.replace(/^JLPT\s+/i, '')
    if (!level && LEVEL_SET.has(jlptNormalized)) {
      level = jlptNormalized as LevelTag
      rest = rest.slice(match[0].length)
      continue
    }
    if (!category && CATEGORY_SET.has(token)) {
      category = token as CategoryTag
      rest = rest.slice(match[0].length)
      continue
    }
    break
  }

  return { level, category, rest: rest.trim() }
}

function inferLevel(text: string): LevelTag | null {
  if (/\bN5\b/i.test(text)) return 'N5'
  if (/\bN4\b/i.test(text)) return 'N4'
  if (/\bN3\b/i.test(text)) return 'N3'
  if (/\bdasar\b|\bpemula\b|\bbeginner\b/i.test(text)) return 'Dasar'
  if (/\bmenengah\b|\bintermediate\b/i.test(text)) return 'Menengah'
  if (/\blanjutan\b|\badvanced\b/i.test(text)) return 'Lanjutan'
  return null
}

function inferCategory(text: string): CategoryTag | null {
  if (/tata bahasa|grammar|partikel/i.test(text)) return 'Tata Bahasa'
  if (/kosakata|vocab|vocabulary/i.test(text)) return 'Kosakata'
  if (/\bkanji\b/i.test(text)) return 'Kanji'
  if (/matematika|aljabar|geometri|kalkulus|statistika/i.test(text)) return 'Matematika'
  if (/sains|fisika|biologi|kimia|ipa\b/i.test(text)) return 'Sains'
  if (/sejarah|history/i.test(text)) return 'Sejarah'
  if (/geografi|geography/i.test(text)) return 'Geografi'
  if (/pemrograman|javascript|typescript|python|algoritma|coding|koding/i.test(text)) return 'Pemrograman'
  return null
}

export function parseQuizMeta(title: string, description: string | null): QuizMeta {
  const { level: explicitLevel, category: explicitCategory, rest } = stripKnownTags(description ?? '')
  const haystack = `${title} ${rest}`
  return {
    level: explicitLevel ?? inferLevel(haystack),
    category: explicitCategory ?? inferCategory(haystack),
    cleanDescription: rest,
  }
}

export function formatQuizDescription(
  description: string | null,
  level: LevelTag | null,
  category: CategoryTag | null,
): string | null {
  const { rest } = stripKnownTags(description ?? '')
  const parts: string[] = []
  if (level) parts.push(`[${level}]`)
  if (category) parts.push(`[${category}]`)
  if (rest) parts.push(rest)
  return parts.length > 0 ? parts.join(' ') : null
}

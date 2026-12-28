import { z } from 'zod'
import { teacherClient as db } from '../../lib/supabase'
import { formatQuizDescription, parseQuizMeta, CATEGORY_TAGS, LEVEL_TAGS, type CategoryTag, type LevelTag } from './metadata'
import { getQuiz } from './queries'
import { questionSchema } from './schema'

const quizExportSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().max(1000).nullable().optional(),
  level: z.enum(LEVEL_TAGS).nullable().optional(),
  category: z.enum(CATEGORY_TAGS).nullable().optional(),
  questions: z.array(questionSchema).min(1),
})

export type QuizExportPayload = z.infer<typeof quizExportSchema>

export function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'quiz'
}

export async function exportQuizAsJson(quizId: string): Promise<void> {
  const { quiz, questions } = await getQuiz(quizId)
  const meta = parseQuizMeta(quiz.title, quiz.description)
  const payload: QuizExportPayload = {
    title: quiz.title,
    description: meta.cleanDescription || null,
    level: meta.level,
    category: meta.category,
    questions: questions.map((q) => ({
      type: q.type,
      prompt: q.prompt,
      time_limit_s: q.time_limit_s,
      points: q.points,
      options: q.answer_options.map(({ text, is_correct }) => ({ text, is_correct })),
    })),
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${sanitizeFilename(quiz.title)}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export async function importQuizFromJson(rawText: string): Promise<{ id: string; title: string }> {
  const json = JSON.parse(rawText) as unknown
  const parsed = quizExportSchema.safeParse(json)
  if (!parsed.success) {
    throw new Error('invalid_json_quiz')
  }
  const data = parsed.data
  const description = formatQuizDescription(
    data.description ?? null,
    (data.level as LevelTag | null) ?? null,
    (data.category as CategoryTag | null) ?? null,
  )

  const { data: created, error: createError } = await db
    .from('quizzes')
    .insert({ title: data.title, description })
    .select('id')
    .single()
  if (createError || !created) throw createError ?? new Error('invalid_json_quiz')

  const quizId = created.id as string
  try {
    for (const q of data.questions) {
      const { error } = await db.rpc('save_question', {
        p_quiz_id: quizId,
        p_question_id: null,
        p_type: q.type,
        p_prompt: q.prompt,
        p_time_limit_s: q.time_limit_s,
        p_points: q.points,
        p_options: q.options,
      })
      if (error) throw error
    }
  } catch (err) {
    await db.from('quizzes').delete().eq('id', quizId)
    throw err
  }
  return { id: quizId, title: data.title }
}

export async function duplicateQuiz(quizId: string, copySuffix: string): Promise<string> {
  const { quiz, questions } = await getQuiz(quizId)
  const suffix = ` ${copySuffix}`
  const baseTitle = quiz.title.slice(0, Math.max(1, 120 - suffix.length))
  const nextTitle = `${baseTitle}${suffix}`

  const { data: created, error: createError } = await db
    .from('quizzes')
    .insert({ title: nextTitle, description: quiz.description })
    .select('id')
    .single()
  if (createError || !created) throw createError ?? new Error('not_allowed')

  const newId = created.id as string
  try {
    for (const q of questions) {
      const { error } = await db.rpc('save_question', {
        p_quiz_id: newId,
        p_question_id: null,
        p_type: q.type,
        p_prompt: q.prompt,
        p_time_limit_s: q.time_limit_s,
        p_points: q.points,
        p_options: q.answer_options.map(({ text, is_correct }) => ({ text, is_correct })),
      })
      if (error) throw error
    }
  } catch (err) {
    await db.from('quizzes').delete().eq('id', newId)
    throw err
  }
  return newId
}

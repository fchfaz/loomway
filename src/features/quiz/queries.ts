import { isLocalMode, teacherClient as db } from '../../lib/supabase'
import type { Question, Quiz, SessionMode } from '../../lib/types'

export interface CreateSessionOptions {
  shuffleQuestions?: boolean
  shuffleOptions?: boolean
  mode?: SessionMode
  teamMode?: boolean
  teamCount?: number
  instantTransition?: boolean
}

export async function getQuiz(id: string): Promise<{ quiz: Quiz; questions: Question[] }> {
  const [quiz, questions] = await Promise.all([
    db.from('quizzes').select('id,title,description,updated_at').eq('id', id).single(),
    db.from('questions').select('id,type,prompt,position,time_limit_s,points,answer_options(id,text,position,is_correct)')
      .eq('quiz_id', id).order('position'),
  ])
  if (quiz.error) throw quiz.error
  if (questions.error) throw questions.error
  const sorted = (questions.data as Question[]).map((q) => ({
    ...q, answer_options: [...q.answer_options].sort((a, b) => a.position - b.position),
  }))
  return { quiz: quiz.data as Quiz, questions: sorted }
}

export async function createSession(quizId: string, options?: CreateSessionOptions): Promise<string> {
  const args = isLocalMode
    ? {
        p_quiz_id: quizId,
        p_shuffle_questions: Boolean(options?.shuffleQuestions),
        p_shuffle_options: Boolean(options?.shuffleOptions),
        p_mode: options?.mode ?? 'live',
        p_team_mode: Boolean(options?.teamMode),
        p_team_count: options?.teamCount ?? 2,
        p_instant_transition: options?.instantTransition !== false,
      }
    : { p_quiz_id: quizId }
  const { data, error } = await db.rpc('create_session', args)
  if (error) throw error
  return data as string
}

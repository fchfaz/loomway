import { teacherClient as db } from '../../lib/supabase'
import type { Question, Quiz, SessionMode } from '../../lib/types'
import type { QuestionDraft } from './schema'

export interface CreateSessionOptions {
  shuffleQuestions?: boolean
  shuffleOptions?: boolean
  mode?: SessionMode
  teamMode?: boolean
  teamCount?: number
  instantTransition?: boolean
  showLeaderboard?: boolean
  allowPowerups?: boolean
  deadlineAt?: string | null
}

export async function getQuiz(id: string): Promise<{ quiz: Quiz; questions: Question[] }> {
  const [quiz, questions] = await Promise.all([
    db.from('quizzes').select('id,title,description,updated_at').eq('id', id).single(),
    db
      .from('questions')
      .select('id,type,prompt,position,time_limit_s,points,explanation,image_url,accepted_answers,answer_options(id,text,position,is_correct)')
      .eq('quiz_id', id)
      .order('position'),
  ])
  if (quiz.error) throw quiz.error
  if (questions.error) throw questions.error
  const sorted = (questions.data as Question[]).map((q) => ({
    ...q,
    answer_options: [...(q.answer_options ?? [])].sort((a, b) => a.position - b.position),
  }))
  return { quiz: quiz.data as Quiz, questions: sorted }
}

export async function saveQuestionRpc(
  quizId: string,
  questionId: string | null,
  draft: QuestionDraft,
): Promise<string> {
  const { data, error } = await db.rpc('save_question', {
    p_quiz_id: quizId,
    p_question_id: questionId,
    p_type: draft.type,
    p_prompt: draft.prompt,
    p_time_limit_s: draft.time_limit_s,
    p_points: draft.points,
    p_options: draft.options,
    p_explanation: draft.explanation?.trim() || null,
    p_image_url: draft.image_url?.trim() || null,
    p_accepted_answers: draft.type === 'fill_blank' ? (draft.accepted_answers ?? []) : null,
  })
  if (error) throw error
  return data as string
}

export async function createSession(quizId: string, options?: CreateSessionOptions): Promise<string> {
  const { data, error } = await db.rpc('create_session', {
    p_quiz_id: quizId,
    p_shuffle_questions: Boolean(options?.shuffleQuestions),
    p_shuffle_options: Boolean(options?.shuffleOptions),
    p_mode: options?.mode ?? 'live',
    p_team_mode: Boolean(options?.teamMode),
    p_team_count: options?.teamCount ?? 2,
    p_instant_transition: options?.instantTransition !== false,
    p_show_leaderboard: options?.showLeaderboard !== false,
    p_allow_powerups: options?.allowPowerups !== false,
    p_deadline_at: options?.deadlineAt || null,
  })
  if (error) throw error
  return data as string
}

import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { gradeFillBlank, gradeMultiSelect, isGradedType } from '../features/live/grading'
import { calcSpeedScore, computeCurrentStreak, shuffleArray, streakBonus } from '../features/live/scoring'
import { computeTeamLeaderboard, pickBalancedTeam } from '../features/live/teams'
import type { QuestionType, SelfReviewItem, SessionMode, Status } from './types'

const DB_KEY = 'loomway_local_db_v1'
const BC_NAME = 'loomway-realtime'

interface LocalUser {
  id: string
  email: string | null
  passwordHash: string | null
  display_name: string
  is_anonymous: boolean
  created_at: string
}

interface QuizRow {
  id: string
  owner_id: string
  title: string
  description: string | null
  created_at: string
  updated_at: string
}

interface QuestionRow {
  id: string
  quiz_id: string
  type: QuestionType
  prompt: string
  position: number
  time_limit_s: number
  points: number
  explanation?: string | null
  image_url?: string | null
  accepted_answers?: string[] | null
}

interface OptionRow {
  id: string
  question_id: string
  text: string
  position: number
  is_correct: boolean
}

interface GameSessionRow {
  id: string
  host_id: string
  quiz_id: string | null
  quiz_title: string
  pin: string
  status: Status
  current_position: number
  opens_at: string | null
  closes_at: string | null
  state_version: number
  is_locked: boolean
  created_at: string
  finished_at: string | null
  mode?: SessionMode
  team_mode?: boolean
  team_count?: number
  instant_transition?: boolean
  show_leaderboard?: boolean
  allow_powerups?: boolean
  deadline_at?: string | null
}

interface SessionQuestionRow {
  id: string
  session_id: string
  position: number
  prompt: string
  type: QuestionType
  options: { id: string; text: string }[]
  correct_option_id: string | null
  correct_option_ids?: string[]
  time_limit_s: number
  points: number
  opened_at: string | null
  explanation?: string | null
  image_url?: string | null
  accepted_answers?: string[] | null
}

interface ParticipantRow {
  id: string
  session_id: string
  user_id: string | null
  nickname: string
  joined_at: string
  removed_at: string | null
  team?: string | null
  avatar?: string | null
  used_5050?: boolean
}

interface AnswerRow {
  id: string
  session_question_id: string
  participant_id: string
  option_id: string | null
  option_ids?: string[] | null
  text_answer?: string | null
  is_correct: boolean
  response_ms: number
  score: number
  answered_at: string
  manually_graded?: boolean
}

interface SessionResultRow {
  session_id: string
  participant_id: string
  score: number
  rank: number
  correct_count: number
  incorrect_count: number
  unanswered_count: number
}

interface LocalDb {
  users: LocalUser[]
  quizzes: QuizRow[]
  questions: QuestionRow[]
  answer_options: OptionRow[]
  game_sessions: GameSessionRow[]
  session_questions: SessionQuestionRow[]
  participants: ParticipantRow[]
  answers: AnswerRow[]
  session_results: SessionResultRow[]
}

const emptyDb = (): LocalDb => ({
  users: [],
  quizzes: [],
  questions: [],
  answer_options: [],
  game_sessions: [],
  session_questions: [],
  participants: [],
  answers: [],
  session_results: [],
})

const memoryStore = new Map<string, string>()
const storageGet = (key: string): string | null => {
  try { return window.localStorage.getItem(key) } catch { return memoryStore.get(key) ?? null }
}
const storageSet = (key: string, value: string): void => {
  try { window.localStorage.setItem(key, value) } catch { memoryStore.set(key, value) }
}
const storageRemove = (key: string): void => {
  try { window.localStorage.removeItem(key) } catch { memoryStore.delete(key) }
}

const loadDb = (): LocalDb => {
  const raw = storageGet(DB_KEY)
  if (!raw) return emptyDb()
  try { return { ...emptyDb(), ...JSON.parse(raw) } } catch { return emptyDb() }
}
const saveDb = (db: LocalDb): void => {
  storageSet(DB_KEY, JSON.stringify(db))
}

const uuid = () => crypto.randomUUID()
const nowIso = () => new Date().toISOString()

async function hashPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${salt}:${hex}`
}

async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false
  const [salt] = stored.split(':')
  if (!salt) return false
  return (await hashPassword(password, salt)) === stored
}

type BroadcastMessage = { event: string; payload?: unknown }
type BroadcastHandler = (msg: BroadcastMessage) => void
const topicHandlers = new Map<string, Set<BroadcastHandler>>()
let bc: BroadcastChannel | null = null

function getBc(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null
  if (!bc) {
    bc = new BroadcastChannel(BC_NAME)
    bc.onmessage = (event) => {
      const topic = event.data?.topic
      const evt = typeof event.data?.event === 'string' ? event.data.event : 'changed'
      const payload = event.data?.payload
      if (typeof topic === 'string') {
        topicHandlers.get(topic)?.forEach((fn) => fn({ event: evt, payload }))
      }
    }
  }
  return bc
}

function broadcastTopic(topic: string, event: string, payload?: unknown): void {
  topicHandlers.get(topic)?.forEach((fn) => fn({ event, payload }))
  getBc()?.postMessage({ topic, event, payload })
}

function notifySession(sessionId: string, hostOnly = false): void {
  const topic = `session:${sessionId}${hostOnly ? ':host' : ''}`
  broadcastTopic(topic, 'changed')
}

function makeSession(user: LocalUser): Session {
  const nowSec = Math.floor(Date.now() / 1000)
  return {
    access_token: `local-token-${user.id}`,
    refresh_token: `local-refresh-${user.id}`,
    expires_in: 86400 * 30,
    expires_at: nowSec + 86400 * 30,
    token_type: 'bearer',
    user: {
      id: user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: user.email ?? undefined,
      is_anonymous: user.is_anonymous,
      app_metadata: {},
      user_metadata: { display_name: user.display_name },
      created_at: user.created_at,
    },
  } as Session
}

function isSelfMode(mode: SessionMode | undefined): boolean {
  return mode === 'self_paced' || mode === 'test'
}

function standings(db: LocalDb, sessionId: string) {
  const s = db.game_sessions.find((g) => g.id === sessionId)
  if (!s) return []
  const selfPaced = isSelfMode(s.mode)
  const closedQuestions = db.session_questions
    .filter(
      (q) =>
        q.session_id === sessionId &&
        q.opened_at !== null &&
        (selfPaced || !(s.status === 'question' && q.position === s.current_position)),
    )
    .sort((a, b) => a.position - b.position)
  const closedIds = new Set(closedQuestions.map((q) => q.id))
  const gradedQuestions = closedQuestions.filter(
    (q) =>
      isGradedType(q.type) ||
      (q.type === 'open_ended' && db.answers.some((a) => a.session_question_id === q.id && a.manually_graded)),
  )
  const gradedIds = new Set(gradedQuestions.map((q) => q.id))

  const totals = db.participants
    .filter((p) => p.session_id === sessionId && p.removed_at === null)
    .map((p) => {
      const relevant = db.answers.filter((a) => a.participant_id === p.id && closedIds.has(a.session_question_id))
      const gradedAnswers = relevant.filter((a) => gradedIds.has(a.session_question_id))
      const orderedResults = selfPaced
        ? gradedAnswers.sort((a, b) => a.answered_at.localeCompare(b.answered_at)).map((a) => a.is_correct)
        : gradedQuestions.map((q) => {
            const ans = gradedAnswers.find((a) => a.session_question_id === q.id)
            return ans ? ans.is_correct : null
          })
      const streak = s.mode === 'test' ? 0 : computeCurrentStreak(orderedResults)
      const score = relevant.reduce((sum, a) => sum + a.score, 0)
      const correctMs = gradedAnswers.filter((a) => a.is_correct).reduce((sum, a) => sum + a.response_ms, 0)
      const correct_count = gradedAnswers.filter((a) => a.is_correct).length
      const incorrect_count = gradedAnswers.filter((a) => !a.is_correct).length
      const unanswered_count = Math.max(0, gradedQuestions.length - gradedAnswers.length)
      return {
        participant_id: p.id,
        nickname: p.nickname,
        team: p.team ?? null,
        avatar: p.avatar ?? null,
        score,
        correct_ms: correctMs,
        correct_count,
        incorrect_count,
        unanswered_count,
        streak,
      }
    })
    .sort((a, b) => b.score - a.score || a.correct_ms - b.correct_ms)

  let rank = 1
  return totals.map((row, idx) => {
    if (idx > 0 && (row.score !== totals[idx - 1].score || row.correct_ms !== totals[idx - 1].correct_ms)) {
      rank = idx + 1
    }
    return {
      participant_id: row.participant_id,
      nickname: row.nickname,
      team: row.team,
      avatar: row.avatar,
      score: row.score,
      rank,
      correct_count: row.correct_count,
      incorrect_count: row.incorrect_count,
      unanswered_count: row.unanswered_count,
      streak: row.streak,
    }
  })
}

function recomputeSessionResults(db: LocalDb, sessionId: string): void {
  db.session_results = db.session_results.filter((r) => r.session_id !== sessionId)
  for (const row of standings(db, sessionId)) {
    db.session_results.push({
      session_id: sessionId,
      participant_id: row.participant_id,
      score: row.score,
      rank: row.rank,
      correct_count: row.correct_count,
      incorrect_count: row.incorrect_count,
      unanswered_count: row.unanswered_count,
    })
  }
}

function finishSession(db: LocalDb, sessionId: string): void {
  const s = db.game_sessions.find((g) => g.id === sessionId)
  if (!s || s.status === 'finished') return
  const nowMs = Date.now()
  for (const q of db.session_questions) {
    if (q.session_id === sessionId && q.opened_at && Date.parse(q.opened_at) > nowMs) {
      q.opened_at = null
    }
  }
  s.status = 'finished'
  s.finished_at = new Date(nowMs).toISOString()
  s.state_version += 1
  recomputeSessionResults(db, sessionId)
}

function openQuestion(db: LocalDb, sessionId: string, position: number): void {
  const s = db.game_sessions.find((g) => g.id === sessionId)
  const q = db.session_questions.find((item) => item.session_id === sessionId && item.position === position)
  if (!s || !q) return
  const openMs = s.instant_transition === false ? Date.now() + 3000 : Date.now()
  q.opened_at = new Date(openMs).toISOString()
  s.status = 'question'
  s.current_position = position
  s.opens_at = q.opened_at
  s.closes_at = q.type === 'slide' ? null : new Date(openMs + q.time_limit_s * 1000).toISOString()
  s.state_version += 1
}

function buildReview(
  sessionQuestions: SessionQuestionRow[],
  myAnswers: AnswerRow[],
  selfDone: boolean,
): SelfReviewItem[] {
  return sessionQuestions
    .filter((sq) => sq.type !== 'slide' && (selfDone || sq.opened_at !== null))
    .map((sq) => {
      const ans = myAnswers.find((a) => a.session_question_id === sq.id)
      const correctIds = sq.correct_option_ids ?? (sq.correct_option_id ? [sq.correct_option_id] : [])
      let userAnswer: string | null = null
      let correctAnswer: string | null = null

      if (sq.type === 'fill_blank' || sq.type === 'open_ended') {
        userAnswer = ans?.text_answer ?? null
        correctAnswer = sq.type === 'fill_blank' ? (sq.accepted_answers ?? []).join(' / ') : null
      } else if (sq.type === 'multi_select') {
        const picked = new Set(ans?.option_ids ?? [])
        userAnswer = sq.options.filter((o) => picked.has(o.id)).map((o) => o.text).join(', ') || null
        const cset = new Set(correctIds)
        correctAnswer = sq.options.filter((o) => cset.has(o.id)).map((o) => o.text).join(', ') || null
      } else {
        userAnswer = ans?.option_id ? sq.options.find((o) => o.id === ans.option_id)?.text ?? null : null
        correctAnswer = sq.type !== 'poll' && sq.correct_option_id
          ? sq.options.find((o) => o.id === sq.correct_option_id)?.text ?? null
          : null
      }

      return {
        position: sq.position,
        prompt: sq.prompt,
        type: sq.type,
        explanation: sq.explanation ?? null,
        image_url: sq.image_url ?? null,
        is_correct: Boolean(ans?.is_correct),
        score: ans?.score ?? 0,
        user_answer: userAnswer,
        correct_answer: correctAnswer,
      }
    })
}

type DbError = { message: string; status?: number }
type QueryResult = { data: unknown; error: DbError | null }

class LocalQueryBuilder implements PromiseLike<QueryResult> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private payload: Record<string, unknown> | null = null
  private filters: Array<(row: Record<string, unknown>) => boolean> = []
  private orderBy: { col: string; ascending: boolean } | null = null
  private maxRows: number | null = null
  private wantSingle = false

  constructor(private table: string, private getCurrentUser: () => LocalUser | null) {}

  select(_cols?: string) { return this }
  insert(values: Record<string, unknown>) { this.op = 'insert'; this.payload = values; return this }
  update(values: Record<string, unknown>) { this.op = 'update'; this.payload = values; return this }
  delete() { this.op = 'delete'; return this }
  eq(col: string, value: unknown) { this.filters.push((row) => row[col] === value); return this }
  not(col: string, operator: string, value: unknown) {
    if (operator === 'is' && value === null) {
      this.filters.push((row) => row[col] !== null && row[col] !== undefined)
    }
    return this
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, ascending: opts?.ascending !== false }
    return this
  }
  limit(n: number) { this.maxRows = n; return this }
  single() { this.wantSingle = true; return this }

  private execute(): QueryResult {
    const user = this.getCurrentUser()
    const isTeacher = Boolean(user && !user.is_anonymous)
    if (!isTeacher || !user) return { data: null, error: { message: 'not_allowed' } }

    const db = loadDb()
    const matches = (row: object) => this.filters.every((fn) => fn(row as Record<string, unknown>))

    if (this.table === 'quizzes') {
      if (this.op === 'insert') {
        const title = String(this.payload?.title ?? '').trim()
        if (!title || title.length > 120) return { data: null, error: { message: 'invalid_title' } }
        const now = nowIso()
        const row: QuizRow = {
          id: uuid(),
          owner_id: user.id,
          title,
          description: (this.payload?.description as string | null) ?? null,
          created_at: now,
          updated_at: now,
        }
        db.quizzes.push(row)
        saveDb(db)
        return { data: this.wantSingle ? row : [row], error: null }
      }
      if (this.op === 'update') {
        const updated: QuizRow[] = []
        for (const q of db.quizzes) {
          if (q.owner_id === user.id && matches(q)) {
            if (typeof this.payload?.title === 'string') q.title = this.payload.title.trim()
            if ('description' in (this.payload ?? {})) {
              q.description = (this.payload?.description as string | null) ?? null
            }
            q.updated_at = nowIso()
            updated.push(q)
          }
        }
        saveDb(db)
        return { data: this.wantSingle ? (updated[0] ?? null) : updated, error: null }
      }
      if (this.op === 'delete') {
        const removedIds = new Set(db.quizzes.filter((q) => q.owner_id === user.id && matches(q)).map((q) => q.id))
        db.quizzes = db.quizzes.filter((q) => !removedIds.has(q.id))
        const removedQuestionIds = new Set(db.questions.filter((q) => removedIds.has(q.quiz_id)).map((q) => q.id))
        db.questions = db.questions.filter((q) => !removedIds.has(q.quiz_id))
        db.answer_options = db.answer_options.filter((o) => !removedQuestionIds.has(o.question_id))
        for (const s of db.game_sessions) {
          if (s.quiz_id && removedIds.has(s.quiz_id)) s.quiz_id = null
        }
        saveDb(db)
        return { data: null, error: null }
      }
      return this.wrap(this.sortAndLimit(db.quizzes.filter((q) => q.owner_id === user.id && matches(q))))
    }

    if (this.table === 'questions') {
      const ownQuizIds = new Set(db.quizzes.filter((q) => q.owner_id === user.id).map((q) => q.id))
      if (this.op === 'delete') {
        const removedIds = new Set(db.questions.filter((q) => ownQuizIds.has(q.quiz_id) && matches(q)).map((q) => q.id))
        db.questions = db.questions.filter((q) => !removedIds.has(q.id))
        db.answer_options = db.answer_options.filter((o) => !removedIds.has(o.question_id))
        saveDb(db)
        return { data: null, error: null }
      }
      const rows = db.questions
        .filter((q) => ownQuizIds.has(q.quiz_id) && matches(q))
        .map((q) => ({
          ...q,
          answer_options: db.answer_options.filter((o) => o.question_id === q.id).sort((a, b) => a.position - b.position),
        }))
      return this.wrap(this.sortAndLimit(rows))
    }

    if (this.table === 'game_sessions') {
      return this.wrap(this.sortAndLimit(db.game_sessions.filter((s) => s.host_id === user.id && matches(s))))
    }

    if (this.table === 'session_results') {
      const ownSessionIds = new Set(db.game_sessions.filter((s) => s.host_id === user.id).map((s) => s.id))
      const rows = db.session_results
        .filter((r) => ownSessionIds.has(r.session_id) && matches(r))
        .map((r) => {
          const p = db.participants.find((item) => item.id === r.participant_id)
          return {
            ...r,
            participants: { nickname: p?.nickname ?? '-', team: p?.team ?? null, avatar: p?.avatar ?? null },
          }
        })
      return this.wrap(this.sortAndLimit(rows))
    }

    if (this.table === 'session_questions') {
      const ownSessionIds = new Set(db.game_sessions.filter((s) => s.host_id === user.id).map((s) => s.id))
      const rows = db.session_questions
        .filter((q) => ownSessionIds.has(q.session_id) && matches(q))
        .map((q) => ({
          id: q.id,
          position: q.position,
          type: q.type,
          prompt: q.prompt,
          points: q.points,
          options: q.options,
          correct_option_id: q.correct_option_id,
          correct_option_ids: q.correct_option_ids ?? (q.correct_option_id ? [q.correct_option_id] : []),
          accepted_answers: q.accepted_answers ?? null,
          explanation: q.explanation ?? null,
          answers: db.answers
            .filter((a) => a.session_question_id === q.id)
            .map((a) => {
              const p = db.participants.find((item) => item.id === a.participant_id)
              return {
                participant_id: a.participant_id,
                option_id: a.option_id,
                option_ids: a.option_ids ?? null,
                text_answer: a.text_answer ?? null,
                is_correct: a.is_correct,
                response_ms: a.response_ms,
                score: a.score,
                manually_graded: Boolean(a.manually_graded),
                participants: { removed_at: p?.removed_at ?? null },
              }
            }),
        }))
      return this.wrap(this.sortAndLimit(rows))
    }

    return { data: null, error: { message: 'not_allowed' } }
  }

  private sortAndLimit<T extends object>(rows: T[]): T[] {
    let out = [...rows]
    if (this.orderBy) {
      const { col, ascending } = this.orderBy
      out.sort((a, b) => {
        const av = (a as Record<string, unknown>)[col]
        const bv = (b as Record<string, unknown>)[col]
        if (typeof av === 'number' && typeof bv === 'number') return ascending ? av - bv : bv - av
        const cmp = String(av ?? '').localeCompare(String(bv ?? ''))
        return ascending ? cmp : -cmp
      })
    }
    if (this.maxRows !== null) out = out.slice(0, this.maxRows)
    return out
  }

  private wrap<T>(rows: T[]): QueryResult {
    if (this.wantSingle) {
      if (!rows[0]) return { data: null, error: { message: 'not_allowed' } }
      return { data: rows[0], error: null }
    }
    return { data: rows, error: null }
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected)
  }
}

export function createLocalSupabaseClient(storageKey: string): SupabaseClient {
  const listeners = new Set<(event: string, session: Session | null) => void>()

  const getCurrentUser = (): LocalUser | null => {
    const userId = storageGet(storageKey)
    if (!userId) return null
    return loadDb().users.find((u) => u.id === userId) ?? null
  }
  const getCurrentSession = (): Session | null => {
    const user = getCurrentUser()
    return user ? makeSession(user) : null
  }
  const emitAuth = (event: string, session: Session | null) => {
    listeners.forEach((cb) => cb(event, session))
  }

  const rpc = async (fn: string, args: Record<string, unknown> = {}): Promise<QueryResult> => {
    const user = getCurrentUser()
    const isTeacher = Boolean(user && !user.is_anonymous)
    const db = loadDb()
    const fail = (message: string): QueryResult => ({ data: null, error: { message } })

    if (fn === 'save_question') {
      if (!isTeacher || !user) return fail('not_allowed')
      const quizId = String(args.p_quiz_id ?? '')
      const questionId = args.p_question_id ? String(args.p_question_id) : null
      const type = String(args.p_type ?? '') as QuestionType
      const prompt = String(args.p_prompt ?? '').trim()
      const timeLimitS = Number(args.p_time_limit_s)
      const points = Number(args.p_points)
      const options = args.p_options
      const explanation = typeof args.p_explanation === 'string' && args.p_explanation.trim() ? args.p_explanation.trim() : null
      const imageUrl = typeof args.p_image_url === 'string' && args.p_image_url.trim() ? args.p_image_url.trim() : null
      const rawAccepted = Array.isArray(args.p_accepted_answers)
        ? args.p_accepted_answers.map((v) => String(v).trim()).filter(Boolean)
        : null

      const quiz = db.quizzes.find((q) => q.id === quizId && q.owner_id === user.id)
      if (!quiz) return fail('not_allowed')
      if (!['multiple_choice', 'multi_select', 'true_false', 'fill_blank', 'poll', 'open_ended', 'slide'].includes(type)) {
        return fail('invalid_options')
      }
      if (imageUrl && !/^https?:\/\//i.test(imageUrl)) return fail('invalid_options')
      if (!Array.isArray(options)) return fail('invalid_options')
      const correctCount = options.filter((o) => Boolean((o as { is_correct?: boolean }).is_correct)).length

      if (type === 'multiple_choice' && (options.length < 2 || options.length > 6 || correctCount !== 1)) return fail('invalid_options')
      if (type === 'true_false' && (options.length !== 2 || correctCount !== 1)) return fail('invalid_options')
      if (type === 'multi_select' && (options.length < 2 || options.length > 6 || correctCount < 1)) return fail('invalid_options')
      if (type === 'poll' && (options.length < 2 || options.length > 6)) return fail('invalid_options')
      if (type === 'fill_blank' && (!rawAccepted || rawAccepted.length < 1)) return fail('invalid_options')

      let targetId = questionId
      if (!targetId) {
        targetId = uuid()
        const maxPos = db.questions.filter((q) => q.quiz_id === quizId).reduce((m, q) => Math.max(m, q.position), 0)
        db.questions.push({
          id: targetId,
          quiz_id: quizId,
          type,
          prompt,
          position: maxPos + 1,
          time_limit_s: timeLimitS,
          points,
          explanation,
          image_url: imageUrl,
          accepted_answers: type === 'fill_blank' ? rawAccepted : null,
        })
      } else {
        const existing = db.questions.find((q) => q.id === targetId && q.quiz_id === quizId)
        if (!existing) return fail('not_allowed')
        existing.type = type
        existing.prompt = prompt
        existing.time_limit_s = timeLimitS
        existing.points = points
        existing.explanation = explanation
        existing.image_url = imageUrl
        existing.accepted_answers = type === 'fill_blank' ? rawAccepted : null
        db.answer_options = db.answer_options.filter((o) => o.question_id !== targetId)
      }

      if (['multiple_choice', 'multi_select', 'true_false', 'poll'].includes(type)) {
        options.forEach((opt, idx) => {
          const o = opt as { text?: string; is_correct?: boolean }
          db.answer_options.push({
            id: uuid(),
            question_id: targetId!,
            text: String(o.text ?? '').trim(),
            position: idx + 1,
            is_correct: type === 'poll' ? false : Boolean(o.is_correct),
          })
        })
      }
      quiz.updated_at = nowIso()
      saveDb(db)
      return { data: targetId, error: null }
    }

    if (fn === 'reorder_questions') {
      if (!isTeacher || !user) return fail('not_allowed')
      const quizId = String(args.p_quiz_id ?? '')
      const ids = Array.isArray(args.p_ids) ? args.p_ids.map(String) : []
      const quiz = db.quizzes.find((q) => q.id === quizId && q.owner_id === user.id)
      if (!quiz) return fail('not_allowed')
      const quizQuestions = db.questions.filter((q) => q.quiz_id === quizId)
      const idSet = new Set(ids)
      if (ids.length !== quizQuestions.length || idSet.size !== quizQuestions.length) return fail('invalid_order')
      for (const q of quizQuestions) {
        const idx = ids.indexOf(q.id)
        if (idx === -1) return fail('invalid_order')
        q.position = idx + 1
      }
      saveDb(db)
      return { data: null, error: null }
    }

    if (fn === 'create_session') {
      if (!isTeacher || !user) return fail('not_allowed')
      const quizId = String(args.p_quiz_id ?? '')
      const quiz = db.quizzes.find((q) => q.id === quizId && q.owner_id === user.id)
      if (!quiz) return fail('not_allowed')

      const cutoff = Date.now() - 12 * 60 * 60 * 1000
      for (const s of db.game_sessions) {
        if (s.host_id === user.id && s.status !== 'finished' && Date.parse(s.created_at) < cutoff) {
          finishSession(db, s.id)
        }
      }
      if (db.game_sessions.some((s) => s.host_id === user.id && s.status !== 'finished')) {
        saveDb(db)
        return fail('active_session')
      }

      const qs = db.questions.filter((q) => q.quiz_id === quizId).sort((a, b) => a.position - b.position)
      if (qs.length === 0) return fail('invalid_quiz')
      for (const q of qs) {
        const opts = db.answer_options.filter((o) => o.question_id === q.id)
        const correctCount = opts.filter((o) => o.is_correct).length
        if (q.type === 'multiple_choice' && (opts.length < 2 || opts.length > 6 || correctCount !== 1)) return fail('invalid_quiz')
        if (q.type === 'true_false' && (opts.length !== 2 || correctCount !== 1)) return fail('invalid_quiz')
        if (q.type === 'multi_select' && (opts.length < 2 || opts.length > 6 || correctCount < 1)) return fail('invalid_quiz')
        if (q.type === 'poll' && (opts.length < 2 || opts.length > 6)) return fail('invalid_quiz')
        if (q.type === 'fill_blank' && (!q.accepted_answers || q.accepted_answers.length < 1)) return fail('invalid_quiz')
      }

      const activePins = new Set(db.game_sessions.filter((s) => s.status !== 'finished').map((s) => s.pin))
      let pin = ''
      for (let i = 0; i < 10; i++) {
        const candidate = String(Math.floor(Math.random() * 1000000)).padStart(6, '0')
        if (!activePins.has(candidate)) { pin = candidate; break }
      }
      if (!pin) return fail('pin_unavailable')

      const sessionId = uuid()
      const mode: SessionMode = args.p_mode === 'self_paced' ? 'self_paced' : args.p_mode === 'test' ? 'test' : 'live'
      const teamMode = Boolean(args.p_team_mode)
      const teamCount = Math.min(4, Math.max(2, Number(args.p_team_count) || 2))
      const instantTransition = args.p_instant_transition === undefined ? true : Boolean(args.p_instant_transition)
      const showLeaderboard = mode === 'test' ? false : args.p_show_leaderboard === undefined ? true : Boolean(args.p_show_leaderboard)
      const allowPowerups = mode === 'test' ? false : args.p_allow_powerups === undefined ? true : Boolean(args.p_allow_powerups)
      const deadlineAt = typeof args.p_deadline_at === 'string' && args.p_deadline_at ? args.p_deadline_at : null

      db.game_sessions.push({
        id: sessionId,
        host_id: user.id,
        quiz_id: quiz.id,
        quiz_title: quiz.title,
        pin,
        status: 'waiting',
        current_position: 0,
        opens_at: null,
        closes_at: null,
        state_version: 0,
        is_locked: false,
        created_at: nowIso(),
        finished_at: null,
        mode,
        team_mode: teamMode,
        team_count: teamCount,
        instant_transition: instantTransition,
        show_leaderboard: showLeaderboard,
        allow_powerups: allowPowerups,
        deadline_at: deadlineAt,
      })

      const shuffleQuestions = Boolean(args.p_shuffle_questions)
      const shuffleOptions = Boolean(args.p_shuffle_options)
      const finalQuestions = shuffleQuestions ? shuffleArray(qs) : qs

      finalQuestions.forEach((q, idx) => {
        const hasOpts = ['multiple_choice', 'multi_select', 'true_false', 'poll'].includes(q.type)
        const rawOpts = hasOpts
          ? db.answer_options.filter((o) => o.question_id === q.id).sort((a, b) => a.position - b.position)
          : []
        const correctOpts = rawOpts.filter((o) => o.is_correct)
        const finalOpts = shuffleOptions && q.type !== 'true_false' ? shuffleArray(rawOpts) : rawOpts
        db.session_questions.push({
          id: uuid(),
          session_id: sessionId,
          position: idx + 1,
          prompt: q.prompt,
          type: q.type,
          options: finalOpts.map((o) => ({ id: o.id, text: o.text })),
          correct_option_id: correctOpts[0]?.id ?? null,
          correct_option_ids: correctOpts.map((o) => o.id),
          time_limit_s: q.time_limit_s,
          points: q.points,
          opened_at: null,
          explanation: q.explanation ?? null,
          image_url: q.image_url ?? null,
          accepted_answers: q.accepted_answers ?? null,
        })
      })
      saveDb(db)
      return { data: sessionId, error: null }
    }

    if (fn === 'join_session') {
      if (!user) return fail('not_allowed')
      const pin = String(args.p_pin ?? '')
      const nickname = String(args.p_nickname ?? '').trim()
      const avatar = typeof args.p_avatar === 'string' && args.p_avatar.trim() ? args.p_avatar.trim() : null
      const s = db.game_sessions.find((g) => g.pin === pin && g.status !== 'finished')
      if (!s) return fail('pin_not_found')
      if (s.host_id === user.id) return fail('not_allowed')
      if (s.deadline_at && Date.now() > Date.parse(s.deadline_at)) return fail('closed')

      const existing = db.participants.find((p) => p.session_id === s.id && p.user_id === user.id)
      if (existing) {
        if (existing.removed_at !== null) return fail('removed')
        return { data: s.id, error: null }
      }
      if (s.is_locked) return fail('locked')
      if (nickname.length < 2 || nickname.length > 20) return fail('invalid_nickname')

      const active = db.participants.filter((p) => p.session_id === s.id && p.removed_at === null)
      if (active.length >= 100) return fail('session_full')
      if (active.some((p) => p.nickname.toLowerCase() === nickname.toLowerCase())) return fail('nickname_taken')

      const team = s.team_mode ? pickBalancedTeam(active.map((p) => p.team), s.team_count ?? 2) : null
      db.participants.push({
        id: uuid(),
        session_id: s.id,
        user_id: user.id,
        nickname,
        joined_at: nowIso(),
        removed_at: null,
        team,
        avatar,
      })
      saveDb(db)
      notifySession(s.id, true)
      return { data: s.id, error: null }
    }

    if (fn === 'get_session_state') {
      if (!user) return fail('removed')
      const sessionId = String(args.p_session_id ?? '')
      const s = db.game_sessions.find((g) => g.id === sessionId)
      if (!s) return fail('not_allowed')

      const isHost = isTeacher && s.host_id === user.id
      const participant = isHost
        ? null
        : db.participants.find((p) => p.session_id === sessionId && p.user_id === user.id && p.removed_at === null)
      if (!isHost && !participant) return fail('removed')

      const nowMs = Date.now()
      const mode: SessionMode = s.mode ?? 'live'
      const selfPaced = isSelfMode(mode)
      const showLeaderboard = s.show_leaderboard !== false
      const sessionQuestions = db.session_questions.filter((q) => q.session_id === sessionId).sort((a, b) => a.position - b.position)
      const total = sessionQuestions.length
      const currentQ = sessionQuestions.find((q) => q.position === s.current_position)

      const out: Record<string, unknown> = {
        server_now: new Date(nowMs).toISOString(),
        title: s.quiz_title,
        pin: s.pin,
        status: s.status,
        position: s.current_position,
        total,
        opens_at: s.opens_at,
        closes_at: s.closes_at,
        version: s.state_version,
        locked: s.is_locked,
        mode,
        team_mode: Boolean(s.team_mode),
        show_leaderboard: showLeaderboard,
        allow_powerups: s.allow_powerups !== false,
        deadline_at: s.deadline_at ?? null,
      }

      if (
        !selfPaced &&
        currentQ &&
        (s.status === 'reveal' || (s.status === 'question' && s.opens_at && nowMs >= Date.parse(s.opens_at)))
      ) {
        out.question = {
          id: currentQ.id,
          prompt: currentQ.prompt,
          type: currentQ.type,
          options: currentQ.options,
          points: currentQ.points,
          image_url: currentQ.image_url ?? null,
          explanation: s.status === 'reveal' || currentQ.type === 'slide' ? (currentQ.explanation ?? null) : null,
          accepted_answers: s.status === 'reveal' ? (currentQ.accepted_answers ?? null) : null,
          correct_option_id: s.status === 'reveal' ? currentQ.correct_option_id : null,
          correct_option_ids: s.status === 'reveal' ? (currentQ.correct_option_ids ?? []) : null,
        }
      }

      const activeParticipants = db.participants
        .filter((p) => p.session_id === sessionId && p.removed_at === null)
        .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
      const activeIds = new Set(activeParticipants.map((p) => p.id))
      const sessionQIds = new Set(sessionQuestions.map((q) => q.id))

      const allStandings =
        s.status === 'reveal' || s.status === 'finished' || (selfPaced && s.status === 'question')
          ? standings(db, sessionId)
          : null

      let selfPacedDone = false

      if (isHost) {
        out.participants = activeParticipants.map((p) => {
          const answeredTotal = db.answers.filter((a) => a.participant_id === p.id && sessionQIds.has(a.session_question_id)).length
          return {
            id: p.id,
            nickname: p.nickname,
            team: p.team ?? null,
            avatar: p.avatar ?? null,
            answered_total: answeredTotal,
            total_questions: total,
            finished: total > 0 && answeredTotal >= total,
          }
        })
        out.answered_count = selfPaced
          ? activeParticipants.filter((p) => {
              const cnt = db.answers.filter((a) => a.participant_id === p.id && sessionQIds.has(a.session_question_id)).length
              return total > 0 && cnt >= total
            }).length
          : currentQ
            ? db.answers.filter((a) => a.session_question_id === currentQ.id && activeIds.has(a.participant_id)).length
            : 0
        if (s.status === 'reveal' && currentQ) {
          const dist: Record<string, number> = {}
          for (const a of db.answers) {
            if (a.session_question_id !== currentQ.id || !activeIds.has(a.participant_id)) continue
            const ids = a.option_ids ?? (a.option_id ? [a.option_id] : [])
            for (const optId of ids) {
              dist[optId] = (dist[optId] ?? 0) + 1
            }
          }
          out.distribution = dist
          if (currentQ.type === 'fill_blank' || currentQ.type === 'open_ended') {
            out.text_responses = db.answers
              .filter((a) => a.session_question_id === currentQ.id && activeIds.has(a.participant_id) && a.text_answer)
              .sort((a, b) => a.answered_at.localeCompare(b.answered_at))
              .map((a) => {
                const p = activeParticipants.find((item) => item.id === a.participant_id)
                return { nickname: p?.nickname ?? '-', text: a.text_answer ?? '', is_correct: a.is_correct }
              })
          }
        }
      } else if (participant) {
        const myAnswers = db.answers.filter((a) => a.participant_id === participant.id && sessionQIds.has(a.session_question_id))
        const answeredQIds = new Set(myAnswers.map((a) => a.session_question_id))
        const me: Record<string, unknown> = {
          nickname: participant.nickname,
          team: participant.team ?? null,
          avatar: participant.avatar ?? null,
          answered_total: myAnswers.length,
          self_paced_done: false,
          used_5050: Boolean(participant.used_5050),
          answer_option_id: null,
          answer_option_ids: null,
          text_answer: null,
          is_correct: null,
          gained: null,
        }

        if (selfPaced && s.status === 'question') {
          const nextQ = sessionQuestions.find((q) => !answeredQIds.has(q.id))
          if (nextQ) {
            out.position = nextQ.position
            out.question = {
              id: nextQ.id,
              prompt: nextQ.prompt,
              type: nextQ.type,
              options: nextQ.options,
              points: nextQ.points,
              image_url: nextQ.image_url ?? null,
              explanation: nextQ.type === 'slide' ? (nextQ.explanation ?? null) : null,
              correct_option_id: null,
              correct_option_ids: null,
            }
          } else {
            selfPacedDone = true
            me.self_paced_done = true
            const mine = allStandings?.find((r) => r.participant_id === participant.id)
            if (mine) {
              me.score = mine.score
              me.rank = mine.rank
              me.correct_count = mine.correct_count
              me.streak = mine.streak
            }
          }
        } else {
          const answer = currentQ ? myAnswers.find((a) => a.session_question_id === currentQ.id) : undefined
          me.answer_option_id = answer?.option_id ?? null
          me.answer_option_ids = answer?.option_ids ?? null
          me.text_answer = answer?.text_answer ?? null
          me.is_correct = s.status === 'reveal' ? Boolean(answer?.is_correct) : null
          me.gained = s.status === 'reveal' ? (answer?.score ?? 0) : null
          if (s.status === 'reveal' || s.status === 'finished') {
            const mine = allStandings?.find((r) => r.participant_id === participant.id)
            if (mine) {
              me.score = mine.score
              me.rank = mine.rank
              me.correct_count = mine.correct_count
              me.streak = mine.streak
              if (s.status === 'reveal' && answer?.is_correct && mode !== 'test') {
                me.streak_bonus = streakBonus(mine.streak)
              }
            }
          }
        }

        if (selfPacedDone || s.status === 'finished') {
          me.review = buildReview(sessionQuestions, myAnswers, selfPacedDone)
        }
        out.me = me
      }

      if (
        allStandings &&
        (s.status === 'reveal' || s.status === 'finished' || (selfPaced && (isHost || selfPacedDone))) &&
        (isHost || showLeaderboard || s.status === 'finished')
      ) {
        out.leaderboard = allStandings
          .sort((a, b) => a.rank - b.rank || a.nickname.localeCompare(b.nickname))
          .slice(0, selfPaced && isHost ? 10 : 5)
          .map(({ nickname, score, rank, streak, team, avatar }) => ({ nickname, score, rank, streak, team, avatar }))
        if (s.team_mode) out.team_leaderboard = computeTeamLeaderboard(allStandings)
      }

      return { data: out, error: null }
    }

    if (fn === 'submit_answer') {
      if (!user) return fail('removed')
      const questionId = String(args.p_session_question_id ?? '')
      const optionId = args.p_option_id ? String(args.p_option_id) : null
      const optionIds = Array.isArray(args.p_option_ids) ? Array.from(new Set(args.p_option_ids.map(String))) : null
      const textAnswer = typeof args.p_text_answer === 'string' && args.p_text_answer.trim() ? args.p_text_answer.trim() : null
      const usedDouble = Boolean(args.p_used_double)

      const q = db.session_questions.find((item) => item.id === questionId)
      if (!q) return fail('not_allowed')
      const s = db.game_sessions.find((g) => g.id === q.session_id)
      if (!s) return fail('not_allowed')
      const p = db.participants.find((item) => item.session_id === q.session_id && item.user_id === user.id && item.removed_at === null)
      if (!p) return fail('removed')
      if (db.answers.some((a) => a.session_question_id === q.id && a.participant_id === p.id)) {
        return { data: 'already', error: null }
      }

      const nowMs = Date.now()
      const selfPaced = isSelfMode(s.mode)
      if (selfPaced) {
        if (s.status !== 'question') return fail('closed')
        if (s.deadline_at && nowMs > Date.parse(s.deadline_at)) return fail('closed')
      } else if (
        s.status !== 'question' ||
        s.current_position !== q.position ||
        !s.opens_at ||
        nowMs < Date.parse(s.opens_at) ||
        (s.closes_at && nowMs > Date.parse(s.closes_at) + 1000)
      ) {
        return fail('closed')
      }

      let isCorrect = false
      let storedOptId: string | null = optionId
      let storedOptIds: string[] | null = null
      let storedText: string | null = textAnswer

      if (q.type === 'multiple_choice' || q.type === 'true_false' || q.type === 'poll') {
        if (!optionId || !q.options.some((o) => o.id === optionId)) return fail('invalid_option')
        storedOptIds = [optionId]
        isCorrect = q.type !== 'poll' && optionId === q.correct_option_id
      } else if (q.type === 'multi_select') {
        if (!optionIds || optionIds.length === 0) return fail('invalid_option')
        if (optionIds.some((id) => !q.options.some((o) => o.id === id))) return fail('invalid_option')
        storedOptId = null
        storedOptIds = optionIds
        const expected = q.correct_option_ids ?? (q.correct_option_id ? [q.correct_option_id] : [])
        isCorrect = gradeMultiSelect(optionIds, expected)
      } else if (q.type === 'fill_blank') {
        if (!textAnswer) return fail('invalid_option')
        storedOptId = null
        isCorrect = gradeFillBlank(textAnswer, q.accepted_answers)
      } else if (q.type === 'open_ended') {
        if (!textAnswer) return fail('invalid_option')
        storedOptId = null
        isCorrect = false
      } else if (q.type === 'slide') {
        storedOptId = null
        storedText = 'read'
        isCorrect = false
      }

      const baseOpenMs = Date.parse((selfPaced ? q.opened_at : s.opens_at) ?? new Date(nowMs).toISOString())
      const elapsedMs = Math.min(Math.max(0, Math.floor(nowMs - baseOpenMs)), q.time_limit_s * 1000)
      let score = 0

      if (isCorrect && isGradedType(q.type)) {
        const priorResults = s.mode === 'test'
          ? []
          : selfPaced
            ? db.answers
                .filter((a) => {
                  const sq = db.session_questions.find((item) => item.id === a.session_question_id)
                  return a.participant_id === p.id && sq && sq.session_id === s.id && isGradedType(sq.type)
                })
                .sort((a, b) => a.answered_at.localeCompare(b.answered_at))
                .map((a) => a.is_correct)
            : db.session_questions
                .filter((item) => item.session_id === s.id && item.opened_at !== null && isGradedType(item.type) && item.position < q.position)
                .sort((a, b) => a.position - b.position)
                .map((item) => {
                  const ans = db.answers.find((a) => a.session_question_id === item.id && a.participant_id === p.id)
                  return ans ? ans.is_correct : null
                })
        const nextStreak = s.mode === 'test' ? 0 : computeCurrentStreak([...priorResults, true])
        const mult = usedDouble && s.allow_powerups !== false && s.mode !== 'test' ? 2 : 1
        score = calcSpeedScore(q.points, elapsedMs, q.time_limit_s) * mult + (s.mode === 'test' ? 0 : streakBonus(nextStreak))
      }

      db.answers.push({
        id: uuid(),
        session_question_id: q.id,
        participant_id: p.id,
        option_id: storedOptId,
        option_ids: storedOptIds,
        text_answer: storedText,
        is_correct: isCorrect,
        response_ms: elapsedMs,
        score,
        answered_at: new Date(nowMs).toISOString(),
      })
      saveDb(db)
      notifySession(s.id, true)
      return { data: 'accepted', error: null }
    }

    if (fn === 'advance_session') {
      if (!isTeacher || !user) return fail('not_allowed')
      const sessionId = String(args.p_session_id ?? '')
      const expectedVersion = Number(args.p_expected_version)
      const action = String(args.p_action ?? '')
      const s = db.game_sessions.find((g) => g.id === sessionId && g.host_id === user.id)
      if (!s) return fail('not_allowed')
      if (s.state_version !== expectedVersion) return fail('stale_state')

      if (action === 'start' && s.status === 'waiting') {
        if (!db.participants.some((p) => p.session_id === sessionId && p.removed_at === null)) return fail('no_participants')
        if (isSelfMode(s.mode)) {
          const now = nowIso()
          for (const q of db.session_questions) {
            if (q.session_id === sessionId) q.opened_at = now
          }
          s.status = 'question'
          s.current_position = 1
          s.opens_at = now
          s.closes_at = s.deadline_at ?? null
          s.state_version += 1
        } else {
          openQuestion(db, sessionId, 1)
        }
      } else if (action === 'close' && s.status === 'question') {
        s.status = 'reveal'
        s.state_version += 1
      } else if (action === 'next' && s.status === 'reveal') {
        const hasNext = db.session_questions.some((q) => q.session_id === sessionId && q.position === s.current_position + 1)
        if (hasNext) openQuestion(db, sessionId, s.current_position + 1)
        else finishSession(db, sessionId)
      } else if (action === 'finish' && s.status !== 'finished') {
        finishSession(db, sessionId)
      } else {
        return fail('invalid_action')
      }
      saveDb(db)
      notifySession(sessionId, false)
      return { data: null, error: null }
    }

    if (fn === 'remove_participant') {
      if (!isTeacher || !user) return fail('not_allowed')
      const participantId = String(args.p_participant_id ?? '')
      const p = db.participants.find((item) => item.id === participantId && item.removed_at === null)
      if (!p) return fail('not_allowed')
      const s = db.game_sessions.find((g) => g.id === p.session_id && g.host_id === user.id && g.status !== 'finished')
      if (!s) return fail('not_allowed')
      p.removed_at = nowIso()
      saveDb(db)
      notifySession(s.id, false)
      return { data: null, error: null }
    }

    if (fn === 'set_lock') {
      if (!isTeacher || !user) return fail('not_allowed')
      const sessionId = String(args.p_session_id ?? '')
      const locked = Boolean(args.p_locked)
      const s = db.game_sessions.find((g) => g.id === sessionId && g.host_id === user.id && g.status !== 'finished')
      if (!s) return fail('not_allowed')
      s.is_locked = locked
      saveDb(db)
      notifySession(sessionId, true)
      return { data: null, error: null }
    }

    if (fn === 'use_powerup_5050') {
      if (!user) return fail('removed')
      const questionId = String(args.p_session_question_id ?? '')
      const q = db.session_questions.find((item) => item.id === questionId)
      if (!q) return fail('not_allowed')
      const s = db.game_sessions.find((g) => g.id === q.session_id)
      if (!s) return fail('not_allowed')
      if (s.allow_powerups === false || s.mode === 'test') return fail('not_allowed')
      const p = db.participants.find((item) => item.session_id === s.id && item.user_id === user.id && item.removed_at === null)
      if (!p) return fail('removed')
      if (p.used_5050) return fail('powerup_used')
      const selfPaced = isSelfMode(s.mode)
      if (s.status !== 'question' || (!selfPaced && s.current_position !== q.position)) return fail('closed')
      if (q.type !== 'multiple_choice' || q.options.length < 4 || !q.correct_option_id) return fail('invalid_options')

      const wrongIds = q.options.filter((o) => o.id !== q.correct_option_id).map((o) => o.id)
      const toHide = shuffleArray(wrongIds).slice(0, 2)
      p.used_5050 = true
      saveDb(db)
      return { data: toHide, error: null }
    }

    if (fn === 'grade_open_ended') {
      if (!isTeacher || !user) return fail('not_allowed')
      const questionId = String(args.p_session_question_id ?? '')
      const participantId = String(args.p_participant_id ?? '')
      const isCorrect = Boolean(args.p_is_correct)
      const q = db.session_questions.find((item) => item.id === questionId && item.type === 'open_ended')
      if (!q) return fail('not_allowed')
      const s = db.game_sessions.find((g) => g.id === q.session_id && g.host_id === user.id)
      if (!s) return fail('not_allowed')
      const ans = db.answers.find((a) => a.session_question_id === q.id && a.participant_id === participantId)
      if (!ans) return fail('not_allowed')

      ans.is_correct = isCorrect
      ans.score = isCorrect ? Math.max(0, q.points) : 0
      ans.manually_graded = true
      if (s.status === 'finished') {
        recomputeSessionResults(db, s.id)
      }
      saveDb(db)
      notifySession(s.id, false)
      return { data: { is_correct: ans.is_correct, score: ans.score }, error: null }
    }

    return fail('not_allowed')
  }

  const channelEntries = new Map<object, { topic: string; handler: BroadcastHandler }[]>()

  const client = {
    auth: {
      onAuthStateChange(cb: (event: string, session: Session | null) => void) {
        listeners.add(cb)
        window.setTimeout(() => cb('INITIAL_SESSION', getCurrentSession()), 0)
        return { data: { subscription: { unsubscribe: () => { listeners.delete(cb) } } } }
      },
      async getSession() { return { data: { session: getCurrentSession() }, error: null } },
      async getUser() {
        const session = getCurrentSession()
        if (!session) return { data: { user: null }, error: { message: 'not_authenticated', status: 401 } }
        return { data: { user: session.user }, error: null }
      },
      async signUp({ email, password, options }: { email: string; password: string; options?: { data?: { display_name?: string } } }) {
        const db = loadDb()
        const normalized = email.trim().toLowerCase()
        if (db.users.some((u) => !u.is_anonymous && u.email === normalized)) {
          return { data: { user: null, session: null }, error: { message: 'Email ini sudah terdaftar.' } }
        }
        const salt = uuid()
        const user: LocalUser = {
          id: uuid(),
          email: normalized,
          passwordHash: await hashPassword(password, salt),
          display_name: options?.data?.display_name?.trim() || normalized.split('@')[0] || 'Pengajar',
          is_anonymous: false,
          created_at: nowIso(),
        }
        db.users.push(user)
        saveDb(db)
        storageSet(storageKey, user.id)
        const session = makeSession(user)
        emitAuth('SIGNED_IN', session)
        return { data: { user: session.user, session }, error: null }
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const db = loadDb()
        const normalized = email.trim().toLowerCase()
        const user = db.users.find((u) => !u.is_anonymous && u.email === normalized)
        if (!user || !(await verifyPassword(password, user.passwordHash))) {
          return { data: { user: null, session: null }, error: { message: 'Email atau kata sandi salah.' } }
        }
        storageSet(storageKey, user.id)
        const session = makeSession(user)
        emitAuth('SIGNED_IN', session)
        return { data: { user: session.user, session }, error: null }
      },
      async signInWithOAuth() {
        return {
          data: { provider: 'google', url: null },
          error: { message: 'Login Google memerlukan konfigurasi Supabase. Gunakan email & kata sandi di mode lokal.' },
        }
      },
      async signInAnonymously() {
        const db = loadDb()
        const user: LocalUser = {
          id: uuid(),
          email: null,
          passwordHash: null,
          display_name: 'Peserta',
          is_anonymous: true,
          created_at: nowIso(),
        }
        db.users.push(user)
        saveDb(db)
        storageSet(storageKey, user.id)
        const session = makeSession(user)
        emitAuth('SIGNED_IN', session)
        return { data: { user: session.user, session }, error: null }
      },
      async signOut() {
        storageRemove(storageKey)
        emitAuth('SIGNED_OUT', null)
        return { error: null }
      },
    },
    from(table: string) { return new LocalQueryBuilder(table, getCurrentUser) },
    rpc,
    realtime: { async setAuth() { return null } },
    channel(topic: string) {
      getBc()
      const entries: { topic: string; handler: BroadcastHandler }[] = []
      const ch = {
        on(_type: string, filter: { event?: string }, cb: (msg: BroadcastMessage) => void) {
          const handler: BroadcastHandler = (msg) => {
            if (!filter?.event || filter.event === msg.event) cb(msg)
          }
          let set = topicHandlers.get(topic)
          if (!set) { set = new Set(); topicHandlers.set(topic, set) }
          set.add(handler)
          entries.push({ topic, handler })
          return ch
        },
        async send(args: { type: string; event: string; payload?: unknown }) {
          broadcastTopic(topic, args.event, args.payload)
          return 'ok'
        },
        subscribe(statusCb?: (status: string) => void) {
          window.setTimeout(() => statusCb?.('SUBSCRIBED'), 0)
          return ch
        },
      }
      channelEntries.set(ch, entries)
      return ch
    },
    async removeChannel(ch: object) {
      const entries = channelEntries.get(ch)
      if (!entries) return 'ok'
      for (const { topic, handler } of entries) topicHandlers.get(topic)?.delete(handler)
      channelEntries.delete(ch)
      return 'ok'
    },
  }

  return client as unknown as SupabaseClient
}

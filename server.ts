import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import express, { type NextFunction, type Request, type Response } from 'express'
import { gradeFillBlank, gradeMultiSelect, isGradedType } from './src/features/live/grading.ts'
import { calcSpeedScore, computeCurrentStreak, shuffleArray, streakBonus } from './src/features/live/scoring.ts'
import { computeTeamLeaderboard, pickBalancedTeam } from './src/features/live/teams.ts'
import type { QuestionType, SelfReviewItem, SessionMode, Status } from './src/lib/types.ts'

interface ServerUser {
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

interface ServerDb {
  users: ServerUser[]
  sessions: Record<string, string>
  quizzes: QuizRow[]
  questions: QuestionRow[]
  answer_options: OptionRow[]
  game_sessions: GameSessionRow[]
  session_questions: SessionQuestionRow[]
  participants: ParticipantRow[]
  answers: AnswerRow[]
  session_results: SessionResultRow[]
}

const emptyDb = (): ServerDb => ({
  users: [],
  sessions: {},
  quizzes: [],
  questions: [],
  answer_options: [],
  game_sessions: [],
  session_questions: [],
  participants: [],
  answers: [],
  session_results: [],
})

const DATA_DIR = path.resolve(process.cwd(), '.loomway-data')
const DB_FILE = path.resolve(DATA_DIR, 'db.json')
if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid database path configuration.')
}

function loadDbFromDisk(): ServerDb {
  try {
    if (!fs.existsSync(DB_FILE)) return emptyDb()
    const raw = fs.readFileSync(DB_FILE, 'utf8')
    const parsed = JSON.parse(raw) as Partial<ServerDb>
    return { ...emptyDb(), ...parsed, sessions: parsed.sessions ?? {} }
  } catch {
    return emptyDb()
  }
}

const db: ServerDb = loadDbFromDisk()

let persistTimer: NodeJS.Timeout | null = null
function writeDbNow(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`
  fs.writeFileSync(tmpFile, JSON.stringify(db), 'utf8')
  fs.renameSync(tmpFile, DB_FILE)
}

function saveDb(immediate = false): void {
  if (immediate) {
    if (persistTimer) {
      clearTimeout(persistTimer)
      persistTimer = null
    }
    try {
      writeDbNow()
    } catch {
      // Keep running in memory if disk write hits a transient error.
    }
    return
  }
  if (persistTimer) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    try {
      writeDbNow()
    } catch {
      // Keep running in memory if disk write hits a transient error.
    }
  }, 40)
}

function flushDbOnExit(): void {
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  try {
    writeDbNow()
  } catch {
    // ignore shutdown write errors
  }
}
process.on('SIGINT', () => { flushDbOnExit(); process.exit(0) })
process.on('SIGTERM', () => { flushDbOnExit(); process.exit(0) })

const uuid = () => crypto.randomUUID()
const nowIso = () => new Date().toISOString()

function hashPassword(password: string, salt?: string): string {
  const realSalt = salt ?? crypto.randomBytes(16).toString('hex')
  const derived = crypto.scryptSync(password, realSalt, 64).toString('hex')
  return `scrypt:${realSalt}:${derived}`
}

function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false
  const parts = stored.split(':')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const [, salt, hex] = parts
  const expected = Buffer.from(hex, 'hex')
  const actual = crypto.scryptSync(password, salt, expected.length)
  if (expected.length !== actual.length) return false
  return crypto.timingSafeEqual(expected, actual)
}

function createAuthSession(user: ServerUser) {
  const token = crypto.randomBytes(32).toString('base64url')
  db.sessions[token] = user.id
  saveDb(true)
  const nowSec = Math.floor(Date.now() / 1000)
  return {
    access_token: token,
    refresh_token: token,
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
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) return null
  const token = header.slice(7).trim()
  return token || null
}

function getAuthenticatedUser(req: Request): ServerUser | null {
  const token = extractBearer(req)
  if (!token) return null
  const userId = db.sessions[token]
  if (!userId) return null
  return db.users.find((u) => u.id === userId) ?? null
}

// --- Real-time SSE hub (room/topic based, authenticated per topic) ---
interface SseSubscriber {
  res: Response
  topics: Set<string>
}
const subscribers = new Set<SseSubscriber>()

function canSubscribeToTopic(user: ServerUser, topic: string): boolean {
  const match = /^session:([^:]+)(:host)?$/.exec(topic)
  if (!match) return false
  const [, sessionId, hostSuffix] = match
  const s = db.game_sessions.find((g) => g.id === sessionId)
  if (!s) return false
  const isHost = !user.is_anonymous && s.host_id === user.id
  if (isHost) return true
  if (hostSuffix) return false
  return db.participants.some((p) => p.session_id === sessionId && p.user_id === user.id && p.removed_at === null)
}

function broadcastTopic(topic: string, event: string, payload?: unknown): void {
  const frame = `data: ${JSON.stringify({ topic, event, payload })}\n\n`
  for (const sub of subscribers) {
    if (!sub.topics.has(topic)) continue
    try {
      sub.res.write(frame)
    } catch {
      subscribers.delete(sub)
    }
  }
}

function notifySession(sessionId: string, hostOnly = false): void {
  broadcastTopic(`session:${sessionId}${hostOnly ? ':host' : ''}`, 'changed')
}

// Keep SSE proxies alive
const heartbeat = setInterval(() => {
  for (const sub of subscribers) {
    try {
      sub.res.write(': ping\n\n')
    } catch {
      subscribers.delete(sub)
    }
  }
}, 20_000)
heartbeat.unref?.()

// --- Shared quiz/game domain helpers ---
function isSelfMode(mode: SessionMode | undefined): boolean {
  return mode === 'self_paced' || mode === 'test'
}

function standings(sessionId: string) {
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

function recomputeSessionResults(sessionId: string): void {
  db.session_results = db.session_results.filter((r) => r.session_id !== sessionId)
  for (const row of standings(sessionId)) {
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

function finishSession(sessionId: string): void {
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
  recomputeSessionResults(sessionId)
}

function openQuestion(sessionId: string, position: number): void {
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

const VALID_TYPES = new Set<string>([
  'multiple_choice',
  'multi_select',
  'true_false',
  'fill_blank',
  'poll',
  'open_ended',
  'slide',
])
const ALLOWED_EMOJIS = new Set(['👍', '🔥', '😮', '🎉'])

function normalizePin(raw: unknown): string {
  return String(raw ?? '').replace(/\D/g, '')
}

// --- Express App ---
const app = express()
app.disable('x-powered-by')
app.set('trust proxy', true)
app.use(express.json({ limit: '1mb' }))

// Auth routes
app.post('/api/local/auth/signup', (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  const password = String(req.body?.password ?? '')
  const displayName = String(req.body?.display_name ?? '').trim().slice(0, 60)
  if (!email || !email.includes('@') || email.length > 254) {
    res.status(400).json({ data: { user: null, session: null }, error: { message: 'Email tidak valid.' } })
    return
  }
  if (password.length < 8 || password.length > 200) {
    res.status(400).json({ data: { user: null, session: null }, error: { message: 'Kata sandi minimal 8 karakter.' } })
    return
  }
  if (db.users.some((u) => !u.is_anonymous && u.email === email)) {
    res.status(409).json({ data: { user: null, session: null }, error: { message: 'Email ini sudah terdaftar.' } })
    return
  }
  const user: ServerUser = {
    id: uuid(),
    email,
    passwordHash: hashPassword(password),
    display_name: displayName || email.split('@')[0] || 'Pengajar',
    is_anonymous: false,
    created_at: nowIso(),
  }
  db.users.push(user)
  const session = createAuthSession(user)
  saveDb()
  res.json({ data: { user: session.user, session }, error: null })
})

app.post('/api/local/auth/signin', (req: Request, res: Response) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase()
  const password = String(req.body?.password ?? '')
  const user = db.users.find((u) => !u.is_anonymous && u.email === email)
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ data: { user: null, session: null }, error: { message: 'Email atau kata sandi salah.' } })
    return
  }
  const session = createAuthSession(user)
  res.json({ data: { user: session.user, session }, error: null })
})

app.post('/api/local/auth/anonymous', (_req: Request, res: Response) => {
  const user: ServerUser = {
    id: uuid(),
    email: null,
    passwordHash: null,
    display_name: 'Peserta',
    is_anonymous: true,
    created_at: nowIso(),
  }
  db.users.push(user)
  const session = createAuthSession(user)
  saveDb()
  res.json({ data: { user: session.user, session }, error: null })
})

app.get('/api/local/auth/user', (req: Request, res: Response) => {
  const user = getAuthenticatedUser(req)
  if (!user) {
    res.status(401).json({ data: { user: null }, error: { message: 'not_authenticated', status: 401 } })
    return
  }
  res.json({
    data: {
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
    },
    error: null,
  })
})

app.post('/api/local/auth/signout', (req: Request, res: Response) => {
  const token = extractBearer(req)
  if (token && db.sessions[token]) {
    delete db.sessions[token]
    saveDb()
  }
  res.json({ error: null })
})

// Query endpoint (teacher-scoped table CRUD)
interface QueryFilter {
  op: 'eq' | 'not_null'
  col: string
  value?: unknown
}
const ALLOWED_FILTER_COLS = new Set(['id', 'quiz_id', 'session_id', 'owner_id', 'host_id', 'opened_at', 'status'])

function sortAndLimit<T extends object>(
  rows: T[],
  orderBy: { col?: string; ascending?: boolean } | null | undefined,
  maxRows: number | null | undefined,
): T[] {
  let out = [...rows]
  if (orderBy?.col && typeof orderBy.col === 'string') {
    const col = orderBy.col
    const ascending = orderBy.ascending !== false
    out.sort((a, b) => {
      const av = (a as Record<string, unknown>)[col]
      const bv = (b as Record<string, unknown>)[col]
      if (typeof av === 'number' && typeof bv === 'number') return ascending ? av - bv : bv - av
      const cmp = String(av ?? '').localeCompare(String(bv ?? ''))
      return ascending ? cmp : -cmp
    })
  }
  if (typeof maxRows === 'number' && Number.isFinite(maxRows) && maxRows >= 0) {
    out = out.slice(0, Math.min(200, Math.floor(maxRows)))
  }
  return out
}

app.post('/api/local/query', (req: Request, res: Response) => {
  const user = getAuthenticatedUser(req)
  if (!user || user.is_anonymous) {
    res.json({ data: null, error: { message: 'not_allowed' } })
    return
  }

  const table = String(req.body?.table ?? '')
  const op = String(req.body?.op ?? 'select')
  const payload = (req.body?.payload && typeof req.body.payload === 'object') ? req.body.payload as Record<string, unknown> : null
  const rawFilters = Array.isArray(req.body?.filters) ? (req.body.filters as QueryFilter[]) : []
  const orderBy = req.body?.orderBy as { col?: string; ascending?: boolean } | null | undefined
  const maxRows = req.body?.maxRows as number | null | undefined
  const wantSingle = Boolean(req.body?.wantSingle)

  const matches = (row: object) =>
    rawFilters.every((f) => {
      if (!f || !ALLOWED_FILTER_COLS.has(f.col)) return false
      const val = (row as Record<string, unknown>)[f.col]
      if (f.op === 'not_null') return val !== null && val !== undefined
      return val === f.value
    })

  const wrap = <T,>(rows: T[]) => {
    if (wantSingle) {
      if (!rows[0]) return { data: null, error: { message: 'not_allowed' } }
      return { data: rows[0], error: null }
    }
    return { data: rows, error: null }
  }

  if (table === 'quizzes') {
    if (op === 'insert') {
      const title = String(payload?.title ?? '').trim()
      if (!title || title.length > 120) {
        res.json({ data: null, error: { message: 'invalid_title' } })
        return
      }
      const now = nowIso()
      const row: QuizRow = {
        id: uuid(),
        owner_id: user.id,
        title,
        description: typeof payload?.description === 'string' ? payload.description : null,
        created_at: now,
        updated_at: now,
      }
      db.quizzes.push(row)
      saveDb()
      res.json({ data: wantSingle ? row : [row], error: null })
      return
    }
    if (op === 'update') {
      const updated: QuizRow[] = []
      for (const q of db.quizzes) {
        if (q.owner_id === user.id && matches(q)) {
          if (typeof payload?.title === 'string') {
            const nextTitle = payload.title.trim()
            if (nextTitle && nextTitle.length <= 120) q.title = nextTitle
          }
          if (payload && 'description' in payload) {
            q.description = typeof payload.description === 'string' ? payload.description : null
          }
          q.updated_at = nowIso()
          updated.push(q)
        }
      }
      saveDb()
      res.json({ data: wantSingle ? (updated[0] ?? null) : updated, error: null })
      return
    }
    if (op === 'delete') {
      const removedIds = new Set(db.quizzes.filter((q) => q.owner_id === user.id && matches(q)).map((q) => q.id))
      db.quizzes = db.quizzes.filter((q) => !removedIds.has(q.id))
      const removedQIds = new Set(db.questions.filter((q) => removedIds.has(q.quiz_id)).map((q) => q.id))
      db.questions = db.questions.filter((q) => !removedIds.has(q.quiz_id))
      db.answer_options = db.answer_options.filter((o) => !removedQIds.has(o.question_id))
      for (const s of db.game_sessions) {
        if (s.quiz_id && removedIds.has(s.quiz_id)) s.quiz_id = null
      }
      saveDb()
      res.json({ data: null, error: null })
      return
    }
    res.json(wrap(sortAndLimit(db.quizzes.filter((q) => q.owner_id === user.id && matches(q)), orderBy, maxRows)))
    return
  }

  if (table === 'questions') {
    const ownQuizIds = new Set(db.quizzes.filter((q) => q.owner_id === user.id).map((q) => q.id))
    if (op === 'delete') {
      const removedIds = new Set(db.questions.filter((q) => ownQuizIds.has(q.quiz_id) && matches(q)).map((q) => q.id))
      db.questions = db.questions.filter((q) => !removedIds.has(q.id))
      db.answer_options = db.answer_options.filter((o) => !removedIds.has(o.question_id))
      saveDb()
      res.json({ data: null, error: null })
      return
    }
    const rows = db.questions
      .filter((q) => ownQuizIds.has(q.quiz_id) && matches(q))
      .map((q) => ({
        ...q,
        answer_options: db.answer_options.filter((o) => o.question_id === q.id).sort((a, b) => a.position - b.position),
      }))
    res.json(wrap(sortAndLimit(rows, orderBy, maxRows)))
    return
  }

  if (table === 'game_sessions') {
    res.json(wrap(sortAndLimit(db.game_sessions.filter((s) => s.host_id === user.id && matches(s)), orderBy, maxRows)))
    return
  }

  if (table === 'session_results') {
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
    res.json(wrap(sortAndLimit(rows, orderBy, maxRows)))
    return
  }

  if (table === 'session_questions') {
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
    res.json(wrap(sortAndLimit(rows, orderBy, maxRows)))
    return
  }

  res.json({ data: null, error: { message: 'not_allowed' } })
})

// RPC endpoint
app.post('/api/local/rpc', (req: Request, res: Response) => {
  const user = getAuthenticatedUser(req)
  const isTeacher = Boolean(user && !user.is_anonymous)
  const fn = String(req.body?.fn ?? '')
  const args = (req.body?.args && typeof req.body.args === 'object') ? req.body.args as Record<string, unknown> : {}
  const fail = (message: string) => res.json({ data: null, error: { message } })

  if (fn === 'save_question') {
    if (!isTeacher || !user) return void fail('not_allowed')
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
    if (!quiz) return void fail('not_allowed')
    if (!VALID_TYPES.has(type)) return void fail('invalid_options')
    if (!prompt || !Number.isFinite(timeLimitS) || !Number.isFinite(points)) return void fail('invalid_options')
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) return void fail('invalid_options')
    if (!Array.isArray(options)) return void fail('invalid_options')
    const correctCount = options.filter((o) => Boolean((o as { is_correct?: boolean }).is_correct)).length

    if (type === 'multiple_choice' && (options.length < 2 || options.length > 6 || correctCount !== 1)) return void fail('invalid_options')
    if (type === 'true_false' && (options.length !== 2 || correctCount !== 1)) return void fail('invalid_options')
    if (type === 'multi_select' && (options.length < 2 || options.length > 6 || correctCount < 1)) return void fail('invalid_options')
    if (type === 'poll' && (options.length < 2 || options.length > 6)) return void fail('invalid_options')
    if (type === 'fill_blank' && (!rawAccepted || rawAccepted.length < 1)) return void fail('invalid_options')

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
      if (!existing) return void fail('not_allowed')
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
    saveDb()
    res.json({ data: targetId, error: null })
    return
  }

  if (fn === 'reorder_questions') {
    if (!isTeacher || !user) return void fail('not_allowed')
    const quizId = String(args.p_quiz_id ?? '')
    const ids = Array.isArray(args.p_ids) ? args.p_ids.map(String) : []
    const quiz = db.quizzes.find((q) => q.id === quizId && q.owner_id === user.id)
    if (!quiz) return void fail('not_allowed')
    const quizQuestions = db.questions.filter((q) => q.quiz_id === quizId)
    const idSet = new Set(ids)
    if (ids.length !== quizQuestions.length || idSet.size !== quizQuestions.length) return void fail('invalid_order')
    for (const q of quizQuestions) {
      const idx = ids.indexOf(q.id)
      if (idx === -1) return void fail('invalid_order')
      q.position = idx + 1
    }
    saveDb()
    res.json({ data: null, error: null })
    return
  }

  if (fn === 'create_session') {
    if (!isTeacher || !user) return void fail('not_allowed')
    const quizId = String(args.p_quiz_id ?? '')
    const quiz = db.quizzes.find((q) => q.id === quizId && q.owner_id === user.id)
    if (!quiz) return void fail('not_allowed')

    const cutoff = Date.now() - 12 * 60 * 60 * 1000
    for (const s of db.game_sessions) {
      if (s.host_id === user.id && s.status !== 'finished' && Date.parse(s.created_at) < cutoff) {
        finishSession(s.id)
      }
    }
    if (db.game_sessions.some((s) => s.host_id === user.id && s.status !== 'finished')) {
      saveDb()
      return void fail('active_session')
    }

    const qs = db.questions.filter((q) => q.quiz_id === quizId).sort((a, b) => a.position - b.position)
    if (qs.length === 0) return void fail('invalid_quiz')
    for (const q of qs) {
      const opts = db.answer_options.filter((o) => o.question_id === q.id)
      const correctCount = opts.filter((o) => o.is_correct).length
      if (q.type === 'multiple_choice' && (opts.length < 2 || opts.length > 6 || correctCount !== 1)) return void fail('invalid_quiz')
      if (q.type === 'true_false' && (opts.length !== 2 || correctCount !== 1)) return void fail('invalid_quiz')
      if (q.type === 'multi_select' && (opts.length < 2 || opts.length > 6 || correctCount < 1)) return void fail('invalid_quiz')
      if (q.type === 'poll' && (opts.length < 2 || opts.length > 6)) return void fail('invalid_quiz')
      if (q.type === 'fill_blank' && (!q.accepted_answers || q.accepted_answers.length < 1)) return void fail('invalid_quiz')
    }

    const activePins = new Set(db.game_sessions.filter((s) => s.status !== 'finished').map((s) => s.pin))
    let pin = ''
    for (let i = 0; i < 20; i++) {
      const candidate = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0')
      if (!activePins.has(candidate)) { pin = candidate; break }
    }
    if (!pin) return void fail('pin_unavailable')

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
    saveDb()
    res.json({ data: sessionId, error: null })
    return
  }

  if (fn === 'join_session') {
    if (!user) return void fail('not_allowed')
    const pin = normalizePin(args.p_pin)
    const nickname = String(args.p_nickname ?? '').trim()
    const avatar = typeof args.p_avatar === 'string' && args.p_avatar.trim() ? args.p_avatar.trim().slice(0, 32) : null
    const s = db.game_sessions.find((g) => g.pin === pin && g.status !== 'finished')
    if (!s) return void fail('pin_not_found')
    if (s.host_id === user.id) return void fail('not_allowed')
    if (s.deadline_at && Date.now() > Date.parse(s.deadline_at)) return void fail('closed')

    const existing = db.participants.find((p) => p.session_id === s.id && p.user_id === user.id)
    if (existing) {
      if (existing.removed_at !== null) return void fail('removed')
      res.json({ data: s.id, error: null })
      return
    }
    if (s.is_locked) return void fail('locked')
    if (nickname.length < 2 || nickname.length > 20) return void fail('invalid_nickname')

    const active = db.participants.filter((p) => p.session_id === s.id && p.removed_at === null)
    if (active.length >= 100) return void fail('session_full')
    if (active.some((p) => p.nickname.toLowerCase() === nickname.toLowerCase())) return void fail('nickname_taken')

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
    saveDb()
    notifySession(s.id, true)
    res.json({ data: s.id, error: null })
    return
  }

  if (fn === 'get_session_state') {
    if (!user) return void fail('removed')
    const sessionId = String(args.p_session_id ?? '')
    const s = db.game_sessions.find((g) => g.id === sessionId)
    if (!s) return void fail('not_allowed')

    const isHost = isTeacher && s.host_id === user.id
    const participant = isHost
      ? null
      : db.participants.find((p) => p.session_id === sessionId && p.user_id === user.id && p.removed_at === null)
    if (!isHost && !participant) return void fail('removed')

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
        ? standings(sessionId)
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

    res.json({ data: out, error: null })
    return
  }

  if (fn === 'submit_answer') {
    if (!user) return void fail('removed')
    const questionId = String(args.p_session_question_id ?? '')
    const optionId = args.p_option_id ? String(args.p_option_id) : null
    const optionIds = Array.isArray(args.p_option_ids) ? Array.from(new Set(args.p_option_ids.map(String))) : null
    const textAnswer = typeof args.p_text_answer === 'string' && args.p_text_answer.trim() ? args.p_text_answer.trim().slice(0, 2000) : null
    const usedDouble = Boolean(args.p_used_double)

    const q = db.session_questions.find((item) => item.id === questionId)
    if (!q) return void fail('not_allowed')
    const s = db.game_sessions.find((g) => g.id === q.session_id)
    if (!s) return void fail('not_allowed')
    const p = db.participants.find((item) => item.session_id === q.session_id && item.user_id === user.id && item.removed_at === null)
    if (!p) return void fail('removed')
    if (db.answers.some((a) => a.session_question_id === q.id && a.participant_id === p.id)) {
      res.json({ data: 'already', error: null })
      return
    }

    const nowMs = Date.now()
    const selfPaced = isSelfMode(s.mode)
    if (selfPaced) {
      if (s.status !== 'question') return void fail('closed')
      if (s.deadline_at && nowMs > Date.parse(s.deadline_at)) return void fail('closed')
    } else if (
      s.status !== 'question' ||
      s.current_position !== q.position ||
      !s.opens_at ||
      nowMs < Date.parse(s.opens_at) ||
      (s.closes_at && nowMs > Date.parse(s.closes_at) + 1000)
    ) {
      return void fail('closed')
    }

    let isCorrect = false
    let storedOptId: string | null = optionId
    let storedOptIds: string[] | null = null
    let storedText: string | null = textAnswer

    if (q.type === 'multiple_choice' || q.type === 'true_false' || q.type === 'poll') {
      if (!optionId || !q.options.some((o) => o.id === optionId)) return void fail('invalid_option')
      storedOptIds = [optionId]
      isCorrect = q.type !== 'poll' && optionId === q.correct_option_id
    } else if (q.type === 'multi_select') {
      if (!optionIds || optionIds.length === 0) return void fail('invalid_option')
      if (optionIds.some((id) => !q.options.some((o) => o.id === id))) return void fail('invalid_option')
      storedOptId = null
      storedOptIds = optionIds
      const expected = q.correct_option_ids ?? (q.correct_option_id ? [q.correct_option_id] : [])
      isCorrect = gradeMultiSelect(optionIds, expected)
    } else if (q.type === 'fill_blank') {
      if (!textAnswer) return void fail('invalid_option')
      storedOptId = null
      isCorrect = gradeFillBlank(textAnswer, q.accepted_answers)
    } else if (q.type === 'open_ended') {
      if (!textAnswer) return void fail('invalid_option')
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
    saveDb()
    notifySession(s.id, true)
    res.json({ data: 'accepted', error: null })
    return
  }

  if (fn === 'advance_session') {
    if (!isTeacher || !user) return void fail('not_allowed')
    const sessionId = String(args.p_session_id ?? '')
    const expectedVersion = Number(args.p_expected_version)
    const action = String(args.p_action ?? '')
    const s = db.game_sessions.find((g) => g.id === sessionId && g.host_id === user.id)
    if (!s) return void fail('not_allowed')
    if (s.state_version !== expectedVersion) return void fail('stale_state')

    if (action === 'start' && s.status === 'waiting') {
      if (!db.participants.some((p) => p.session_id === sessionId && p.removed_at === null)) return void fail('no_participants')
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
        openQuestion(sessionId, 1)
      }
    } else if (action === 'close' && s.status === 'question') {
      s.status = 'reveal'
      s.state_version += 1
    } else if (action === 'next' && s.status === 'reveal') {
      const hasNext = db.session_questions.some((q) => q.session_id === sessionId && q.position === s.current_position + 1)
      if (hasNext) openQuestion(sessionId, s.current_position + 1)
      else finishSession(sessionId)
    } else if (action === 'finish' && s.status !== 'finished') {
      finishSession(sessionId)
    } else {
      return void fail('invalid_action')
    }
    saveDb()
    notifySession(sessionId, false)
    res.json({ data: null, error: null })
    return
  }

  if (fn === 'remove_participant') {
    if (!isTeacher || !user) return void fail('not_allowed')
    const participantId = String(args.p_participant_id ?? '')
    const p = db.participants.find((item) => item.id === participantId && item.removed_at === null)
    if (!p) return void fail('not_allowed')
    const s = db.game_sessions.find((g) => g.id === p.session_id && g.host_id === user.id && g.status !== 'finished')
    if (!s) return void fail('not_allowed')
    p.removed_at = nowIso()
    saveDb()
    notifySession(s.id, false)
    res.json({ data: null, error: null })
    return
  }

  if (fn === 'set_lock') {
    if (!isTeacher || !user) return void fail('not_allowed')
    const sessionId = String(args.p_session_id ?? '')
    const locked = Boolean(args.p_locked)
    const s = db.game_sessions.find((g) => g.id === sessionId && g.host_id === user.id && g.status !== 'finished')
    if (!s) return void fail('not_allowed')
    s.is_locked = locked
    saveDb()
    notifySession(sessionId, true)
    res.json({ data: null, error: null })
    return
  }

  if (fn === 'use_powerup_5050') {
    if (!user) return void fail('removed')
    const questionId = String(args.p_session_question_id ?? '')
    const q = db.session_questions.find((item) => item.id === questionId)
    if (!q) return void fail('not_allowed')
    const s = db.game_sessions.find((g) => g.id === q.session_id)
    if (!s) return void fail('not_allowed')
    if (s.allow_powerups === false || s.mode === 'test') return void fail('not_allowed')
    const p = db.participants.find((item) => item.session_id === s.id && item.user_id === user.id && item.removed_at === null)
    if (!p) return void fail('removed')
    if (p.used_5050) return void fail('powerup_used')
    const selfPaced = isSelfMode(s.mode)
    if (s.status !== 'question' || (!selfPaced && s.current_position !== q.position)) return void fail('closed')
    if (q.type !== 'multiple_choice' || q.options.length < 4 || !q.correct_option_id) return void fail('invalid_options')

    const wrongIds = q.options.filter((o) => o.id !== q.correct_option_id).map((o) => o.id)
    const toHide = shuffleArray(wrongIds).slice(0, 2)
    p.used_5050 = true
    saveDb()
    res.json({ data: toHide, error: null })
    return
  }

  if (fn === 'grade_open_ended') {
    if (!isTeacher || !user) return void fail('not_allowed')
    const questionId = String(args.p_session_question_id ?? '')
    const participantId = String(args.p_participant_id ?? '')
    const isCorrect = Boolean(args.p_is_correct)
    const q = db.session_questions.find((item) => item.id === questionId && item.type === 'open_ended')
    if (!q) return void fail('not_allowed')
    const s = db.game_sessions.find((g) => g.id === q.session_id && g.host_id === user.id)
    if (!s) return void fail('not_allowed')
    const ans = db.answers.find((a) => a.session_question_id === q.id && a.participant_id === participantId)
    if (!ans) return void fail('not_allowed')

    ans.is_correct = isCorrect
    ans.score = isCorrect ? Math.max(0, q.points) : 0
    ans.manually_graded = true
    if (s.status === 'finished') {
      recomputeSessionResults(s.id)
    }
    saveDb()
    notifySession(s.id, false)
    res.json({ data: { is_correct: ans.is_correct, score: ans.score }, error: null })
    return
  }

  fail('not_allowed')
})

// Live emoji reaction broadcast (validated against active participant membership)
app.post('/api/local/broadcast', (req: Request, res: Response) => {
  const user = getAuthenticatedUser(req)
  if (!user) {
    res.status(401).json({ error: 'not_authenticated' })
    return
  }
  const topic = String(req.body?.topic ?? '')
  const event = String(req.body?.event ?? '')
  const match = /^session:([^:]+):host$/.exec(topic)
  if (!match || event !== 'reaction') {
    res.status(403).json({ error: 'not_allowed' })
    return
  }
  const sessionId = match[1]
  const participant = db.participants.find((p) => p.session_id === sessionId && p.user_id === user.id && p.removed_at === null)
  if (!participant) {
    res.status(403).json({ error: 'not_allowed' })
    return
  }
  const emoji = typeof req.body?.payload?.emoji === 'string' ? req.body.payload.emoji : ''
  if (!ALLOWED_EMOJIS.has(emoji)) {
    res.status(400).json({ error: 'invalid_reaction' })
    return
  }
  broadcastTopic(topic, 'reaction', { emoji, nickname: participant.nickname.slice(0, 20) })
  res.json({ ok: true })
})

// Authenticated SSE stream for instant updates across browsers/devices
app.get('/api/local/events', (req: Request, res: Response) => {
  const user = getAuthenticatedUser(req)
  if (!user) {
    res.status(401).json({ error: 'not_authenticated' })
    return
  }
  const rawTopics = typeof req.query.topics === 'string' ? req.query.topics.split(',') : []
  const allowedTopics = new Set(rawTopics.filter((t) => t && canSubscribeToTopic(user, t)))
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders?.()
  res.write(': connected\n\n')

  const sub: SseSubscriber = { res, topics: allowedTopics }
  subscribers.add(sub)
  req.on('close', () => {
    subscribers.delete(sub)
  })
})

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ data: null, error: { message: 'not_found' } })
})

// Ensure API errors (including malformed JSON bodies) always respond with JSON
app.use((err: Error & { status?: number }, req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith('/api/')) return next(err)
  const status = typeof err?.status === 'number' ? err.status : 500
  res.status(status).json({
    data: null,
    error: { message: status === 400 ? 'invalid_request' : 'server_unavailable', status },
  })
})

function resolvePort(): number {
  const envPort = Number(process.env.PORT)
  if (Number.isFinite(envPort) && envPort > 0) return envPort
  const idx = process.argv.indexOf('--port')
  if (idx !== -1 && process.argv[idx + 1]) {
    const cliPort = Number(process.argv[idx + 1])
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort
  }
  return 3000
}

async function start() {
  const port = resolvePort()
  const isProd = process.env.NODE_ENV === 'production'

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist')
    app.use(express.static(distDir))
    app.use((_req: Request, res: Response, next: NextFunction) => {
      if (_req.path.startsWith('/api/')) return next()
      res.sendFile(path.resolve(distDir, 'index.html'))
    })
  } else {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true, host: '0.0.0.0', port },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Loomway server listening on http://localhost:${port}`)
  })
}

void start()

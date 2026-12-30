import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  Play,
  Plus,
  Printer,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wand2,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ActionMenu, AppHeader, Button, buttonClass, Card, ClassroomBackdrop, ConfirmDialog, ErrorNote, Input, Loading, Page, Select } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { teacherClient as db } from '../../lib/supabase'
import { ThemeToggle } from '../../lib/theme'
import type { Question, QuestionType, Quiz, SessionMode } from '../../lib/types'
import { isSafeImageUrl } from '../live/grading'
import { BulkImportPanel } from './BulkImportModal'
import {
  CATEGORY_TAGS,
  formatLevelLabel,
  formatQuizDescription,
  LEVEL_TAGS,
  parseQuizMeta,
  type CategoryTag,
  type LevelTag,
} from './metadata'
import { createSession, getQuiz, saveQuestionRpc } from './queries'
import { QuestionForm, questionTypeLabel } from './QuestionForm'
import { exportQuizAsJson } from './quizIO'
import { TeleportPanel } from './TeleportModal'

const TYPE_COLOR: Record<QuestionType, string> = {
  multiple_choice: 'text-teal-700 dark:text-teal-300',
  multi_select: 'text-violet-700 dark:text-violet-300',
  true_false: 'text-sky-700 dark:text-sky-300',
  fill_blank: 'text-amber-700 dark:text-amber-300',
  poll: 'text-pink-700 dark:text-pink-300',
  open_ended: 'text-indigo-700 dark:text-indigo-300',
  slide: 'text-slate-600 dark:text-slate-300',
}

export function QuizEditorPage() {
  const { quizId = '' } = useParams()
  const navigate = useNavigate()
  const { t, lang } = useI18n()

  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [editing, setEditing] = useState<Question | 'new' | null>(null)
  const [showBulk, setShowBulk] = useState(false)
  const [showTeleport, setShowTeleport] = useState(false)

  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(() => {
    try { return window.localStorage.getItem('loomway-shuffle-q') === '1' } catch { return false }
  })
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(() => {
    try { return window.localStorage.getItem('loomway-shuffle-o') === '1' } catch { return false }
  })
  const [sessionMode, setSessionMode] = useState<SessionMode>(() => {
    try {
      const saved = window.localStorage.getItem('loomway-session-mode')
      return saved === 'self_paced' || saved === 'test' ? saved : 'live'
    } catch { return 'live' }
  })
  const [teamMode, setTeamMode] = useState<boolean>(() => {
    try { return window.localStorage.getItem('loomway-team-mode') === '1' } catch { return false }
  })
  const [teamCount, setTeamCount] = useState<number>(() => {
    try {
      const n = Number(window.localStorage.getItem('loomway-team-count'))
      return n >= 2 && n <= 4 ? n : 2
    } catch { return 2 }
  })
  const [instantTransition, setInstantTransition] = useState<boolean>(() => {
    try { return window.localStorage.getItem('loomway-instant-tx') !== '0' } catch { return true }
  })
  const [showLeaderboard, setShowLeaderboard] = useState<boolean>(() => {
    try { return window.localStorage.getItem('loomway-show-lb') !== '0' } catch { return true }
  })
  const [allowPowerups, setAllowPowerups] = useState<boolean>(() => {
    try { return window.localStorage.getItem('loomway-allow-pu') !== '0' } catch { return true }
  })
  const [deadlineLocal, setDeadlineLocal] = useState<string>('')
  const [showSettings, setShowSettings] = useState(false)
  const [deleteQuestionId, setDeleteQuestionId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await getQuiz(quizId)
      setQuiz(data.quiz); setQuestions(data.questions)
    } catch (e) { setError(errorText(e, lang)) }
  }, [quizId, lang])
  useEffect(() => { void load() }, [load])

  async function run(action: PromiseLike<{ error: unknown }>) {
    setError(null)
    const { error } = await action
    if (error) setError(errorText(error, lang))
    await load()
  }

  function move(index: number, delta: number) {
    const ids = questions.map((q) => q.id)
    ;[ids[index], ids[index + delta]] = [ids[index + delta], ids[index]]
    void run(db.rpc('reorder_questions', { p_quiz_id: quizId, p_ids: ids }))
  }

  async function start() {
    try {
      const deadlineAt = (sessionMode === 'self_paced' || sessionMode === 'test') && deadlineLocal
        ? new Date(deadlineLocal).toISOString()
        : null
      const id = await createSession(quizId, {
        shuffleQuestions,
        shuffleOptions,
        mode: sessionMode,
        teamMode,
        teamCount,
        instantTransition,
        showLeaderboard,
        allowPowerups,
        deadlineAt,
      })
      navigate(`/host/${id}`)
    } catch (e) { setError(errorText(e, lang)) }
  }

  const persist = (key: string, val: string) => {
    try { window.localStorage.setItem(key, val) } catch { /* ignore */ }
  }

  async function duplicateQuestion(q: Question) {
    setError(null)
    try {
      await saveQuestionRpc(quizId, null, {
        type: q.type,
        prompt: q.prompt,
        time_limit_s: q.time_limit_s,
        points: q.points,
        explanation: q.explanation ?? null,
        image_url: q.image_url ?? null,
        accepted_answers: q.accepted_answers ?? null,
        options: q.answer_options.map(({ text, is_correct }) => ({ text, is_correct })),
      })
      await load()
    } catch (e) {
      setError(errorText(e, lang))
    }
  }

  async function handleExport() {
    setError(null)
    try { await exportQuizAsJson(quizId) } catch (e) { setError(errorText(e, lang)) }
  }

  const header = (
    <AppHeader
      showTeacherNav
      action={
        <Button variant="outline" onClick={() => void db.auth.signOut()}>
          {t('nav.signOut')}
        </Button>
      }
    />
  )

  if (!quiz) {
    return (
      <div className="relative min-h-screen overflow-x-clip">
        <ClassroomBackdrop />
        {header}
        <Page>
          <ErrorNote message={error} />
          {!error && <Loading />}
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:underline dark:text-teal-300">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backDashboard')}
          </Link>
        </Page>
      </div>
    )
  }

  const meta = parseQuizMeta(quiz.title, quiz.description)
  const updateTags = (nextLevel: LevelTag | null, nextCategory: CategoryTag | null) => {
    const description = formatQuizDescription(quiz.description, nextLevel, nextCategory)
    void run(db.from('quizzes').update({ description }).eq('id', quizId))
  }

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <ClassroomBackdrop />
      {header}
      <Page>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backDashboard')}
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>

        <Card className="animate-fade-in-up space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300 lg:col-span-6">
              <span>{t('editor.quizTitle')}</span>
              <Input
                key={quiz.title}
                defaultValue={quiz.title}
                maxLength={120}
                onBlur={(e) => {
                  const title = e.target.value.trim()
                  if (title && title !== quiz.title) {
                    void run(db.from('quizzes').update({ title }).eq('id', quizId))
                  }
                }}
              />
            </label>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300 lg:col-span-3">
              <span>{t('editor.level')}</span>
              <Select
                className="w-full"
                value={meta.level ?? ''}
                onChange={(e) => updateTags((e.target.value as LevelTag) || null, meta.category)}
              >
                <option value="">{t('dash.noLevel')}</option>
                {LEVEL_TAGS.map((lvl) => (
                  <option key={lvl} value={lvl}>{formatLevelLabel(lvl)}</option>
                ))}
              </Select>
            </label>
            <label className="block space-y-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300 lg:col-span-3">
              <span>{t('editor.category')}</span>
              <Select
                className="w-full"
                value={meta.category ?? ''}
                onChange={(e) => updateTags(meta.level, (e.target.value as CategoryTag) || null)}
              >
                <option value="">{t('dash.noCategory')}</option>
                {CATEGORY_TAGS.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </Select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2ECE9] pt-4 dark:border-[#223B40]">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="amber" onClick={() => void start()} disabled={questions.length === 0}>
                <Play className="h-4 w-4" aria-hidden="true" />
                {t('editor.startSession')}
              </Button>
              <Link to={`/quiz/${quizId}/preview`} className={buttonClass('outline')}>
                <Eye className="h-4 w-4" aria-hidden="true" />
                {t('editor.preview')}
              </Link>
              <Button
                variant={showSettings ? 'primary' : 'outline'}
                aria-expanded={showSettings}
                onClick={() => setShowSettings((v) => !v)}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                {showSettings ? t('editor.hideSettings') : t('editor.sessionSettings')}
              </Button>
            </div>
            <ActionMenu
              label={t('editor.moreTools')}
              showLabel
              items={[
                {
                  label: t('editor.flashcards'),
                  icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
                  to: `/quiz/${quizId}/preview?mode=flashcards`,
                },
                {
                  label: t('editor.teleport'),
                  icon: <Sparkles className="h-4 w-4" aria-hidden="true" />,
                  onClick: () => { setShowTeleport(true); setShowBulk(false); setEditing(null) },
                },
                {
                  label: t('editor.bulkPaste'),
                  icon: <ClipboardPaste className="h-4 w-4" aria-hidden="true" />,
                  onClick: () => { setShowBulk(true); setShowTeleport(false); setEditing(null) },
                },
                {
                  label: t('editor.printWorksheet'),
                  icon: <Printer className="h-4 w-4" aria-hidden="true" />,
                  to: `/quiz/${quizId}/print`,
                },
                {
                  label: t('nav.exportJson'),
                  icon: <Download className="h-4 w-4" aria-hidden="true" />,
                  disabled: questions.length === 0,
                  onClick: () => void handleExport(),
                },
              ]}
            />
          </div>

          {!showSettings && (
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {[
                sessionMode === 'live'
                  ? t('editor.modeLive')
                  : sessionMode === 'self_paced'
                    ? t('editor.modeSelfPaced')
                    : t('editor.modeTest'),
                teamMode ? `${t('editor.teamMode')} (${teamCount})` : null,
                shuffleQuestions ? t('editor.shuffleQuestions') : null,
                shuffleOptions ? t('editor.shuffleOptions') : null,
                sessionMode !== 'test' && allowPowerups ? '50/50 · 2×' : null,
              ].filter(Boolean).join(' · ')}
            </p>
          )}

          {showSettings && (
            <div className="animate-fade-in-up space-y-3 rounded-xl border border-[#D4E4E0] bg-[#F2F8F6] p-4 text-xs text-slate-700 dark:border-[#244147] dark:bg-[#0F1E21] dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-b border-[#DCEAE6] pb-3 dark:border-[#223B40]">
                <label className="inline-flex items-center gap-2">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{t('editor.sessionMode')}</span>
                  <Select
                    aria-label={t('editor.sessionMode')}
                    value={sessionMode}
                    onChange={(e) => {
                      const next = e.target.value as SessionMode
                      setSessionMode(next); persist('loomway-session-mode', next)
                    }}
                    className="min-h-[34px] py-1 text-xs"
                  >
                    <option value="live">{t('editor.modeLive')}</option>
                    <option value="self_paced">{t('editor.modeSelfPaced')}</option>
                    <option value="test">{t('editor.modeTest')}</option>
                  </Select>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <input
                    type="checkbox"
                    checked={teamMode}
                    onChange={(e) => {
                      setTeamMode(e.target.checked); persist('loomway-team-mode', e.target.checked ? '1' : '0')
                    }}
                    className="h-4 w-4 rounded accent-teal-700 dark:accent-teal-400"
                  />
                  <Users className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  <span>{t('editor.teamMode')}</span>
                </label>

                {teamMode && (
                  <label className="inline-flex items-center gap-1.5">
                    <span>{t('editor.teamCount')}</span>
                    <Select
                      aria-label={t('editor.teamCount')}
                      value={teamCount}
                      onChange={(e) => {
                        const n = Number(e.target.value)
                        setTeamCount(n); persist('loomway-team-count', String(n))
                      }}
                      className="min-h-[34px] py-1 text-xs"
                    >
                      <option value={2}>2</option>
                      <option value={3}>3</option>
                      <option value={4}>4</option>
                    </Select>
                  </label>
                )}

                {sessionMode === 'live' && (
                  <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                    <input
                      type="checkbox"
                      checked={instantTransition}
                      onChange={(e) => {
                        setInstantTransition(e.target.checked); persist('loomway-instant-tx', e.target.checked ? '1' : '0')
                      }}
                      className="h-4 w-4 rounded accent-teal-700 dark:accent-teal-400"
                    />
                    <Zap className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span>{t('editor.instantTransition')}</span>
                  </label>
                )}

                {(sessionMode === 'self_paced' || sessionMode === 'test') && (
                  <label className="inline-flex items-center gap-2">
                    <span>{t('editor.deadline')}</span>
                    <input
                      type="datetime-local"
                      value={deadlineLocal}
                      onChange={(e) => setDeadlineLocal(e.target.value)}
                      className="rounded-lg border border-[#C9DBD7] bg-white px-2.5 py-1 text-xs text-slate-800 dark:border-[#2C4B51] dark:bg-[#122225] dark:text-slate-100"
                    />
                    {deadlineLocal && (
                      <button
                        type="button"
                        onClick={() => setDeadlineLocal('')}
                        className="font-semibold text-rose-600 hover:underline dark:text-rose-400"
                      >
                        {t('editor.clearDeadline')}
                      </button>
                    )}
                  </label>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => {
                      setShuffleQuestions(e.target.checked); persist('loomway-shuffle-q', e.target.checked ? '1' : '0')
                    }}
                    className="h-4 w-4 rounded accent-teal-700 dark:accent-teal-400"
                  />
                  <Shuffle className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>{t('editor.shuffleQuestions')}</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <input
                    type="checkbox"
                    checked={shuffleOptions}
                    onChange={(e) => {
                      setShuffleOptions(e.target.checked); persist('loomway-shuffle-o', e.target.checked ? '1' : '0')
                    }}
                    className="h-4 w-4 rounded accent-teal-700 dark:accent-teal-400"
                  />
                  <Shuffle className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>{t('editor.shuffleOptions')}</span>
                </label>
                {sessionMode !== 'test' && (
                  <>
                    <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                      <input
                        type="checkbox"
                        checked={showLeaderboard}
                        onChange={(e) => {
                          setShowLeaderboard(e.target.checked); persist('loomway-show-lb', e.target.checked ? '1' : '0')
                        }}
                        className="h-4 w-4 rounded accent-teal-700 dark:accent-teal-400"
                      />
                      <Trophy className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                      <span>{t('editor.showLeaderboard')}</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                      <input
                        type="checkbox"
                        checked={allowPowerups}
                        onChange={(e) => {
                          setAllowPowerups(e.target.checked); persist('loomway-allow-pu', e.target.checked ? '1' : '0')
                        }}
                        className="h-4 w-4 rounded accent-teal-700 dark:accent-teal-400"
                      />
                      <Wand2 className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                      <span>{t('editor.allowPowerups')}</span>
                    </label>
                  </>
                )}
              </div>
            </div>
          )}
        </Card>

        <ErrorNote message={error} />

        {showTeleport && (
          <TeleportPanel
            quizId={quizId}
            onAdded={() => void load()}
            onClose={() => setShowTeleport(false)}
          />
        )}

        {showBulk && (
          <BulkImportPanel
            quizId={quizId}
            onCancel={() => setShowBulk(false)}
            onDone={() => { setShowBulk(false); void load() }}
          />
        )}

        <div className="space-y-3.5">
          {questions.length === 0 && editing !== 'new' && !showBulk && !showTeleport && (
            <Card className="py-8 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">{t('editor.emptyQuestions')}</p>
            </Card>
          )}

          {questions.map((q, i) =>
            editing !== 'new' && editing?.id === q.id ? (
              <QuestionForm
                key={q.id}
                quizId={quizId}
                question={q}
                onCancel={() => setEditing(null)}
                onDone={() => { setEditing(null); void load() }}
              />
            ) : (
              <Card key={q.id} className="animate-card-pop space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-semibold text-slate-500 tabular-nums dark:text-slate-400">
                      <span className={TYPE_COLOR[q.type]}>
                        {questionTypeLabel(q.type, t as never)}
                      </span>
                      {q.type !== 'slide' && (
                        <>
                          <span>·</span>
                          <span>{t('editor.seconds', { n: q.time_limit_s })}</span>
                        </>
                      )}
                      {q.points > 0 && (
                        <>
                          <span>·</span>
                          <span>{t('editor.points', { n: q.points })}</span>
                        </>
                      )}
                      {isSafeImageUrl(q.image_url) && (
                        <>
                          <span>·</span>
                          <span className="text-sky-700 dark:text-sky-400">{t('editor.imageBadge')}</span>
                        </>
                      )}
                      {q.explanation && (
                        <>
                          <span>·</span>
                          <span className="text-emerald-700 dark:text-emerald-400">{t('editor.explanationBadge')}</span>
                        </>
                      )}
                    </p>
                    <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                      <span className="font-mono text-teal-700 tabular-nums dark:text-teal-400">{i + 1}.</span> {q.prompt}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      variant="outline"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      aria-label={t('editor.moveUp')}
                      title={t('editor.moveUp')}
                      className="px-2.5"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      disabled={i === questions.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label={t('editor.moveDown')}
                      title={t('editor.moveDown')}
                      className="px-2.5"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button variant="outline" onClick={() => { setEditing(q); setShowBulk(false); setShowTeleport(false) }}>
                      {t('nav.edit')}
                    </Button>
                    <Button
                      variant="outline"
                      aria-label={t('editor.duplicateQuestion')}
                      title={t('editor.duplicateQuestion')}
                      onClick={() => void duplicateQuestion(q)}
                      className="px-2.5"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="danger"
                      aria-label={t('nav.delete')}
                      onClick={() => setDeleteQuestionId(q.id)}
                      className="px-2.5"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                {q.answer_options.length > 0 && (
                  <ul className="grid gap-2 text-sm sm:grid-cols-2">
                    {q.answer_options.map((opt) => (
                      <li
                        key={opt.id}
                        className={`truncate rounded-xl px-3.5 py-2 ${
                          opt.is_correct && q.type !== 'poll'
                            ? 'border border-emerald-200 bg-emerald-50 font-semibold text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'bg-[#F2F7F6] text-slate-700 dark:bg-[#0F1E21] dark:text-slate-300'
                        }`}
                      >
                        {opt.is_correct && q.type !== 'poll' ? '✓ ' : ''}{opt.text}
                      </li>
                    ))}
                  </ul>
                )}

                {q.type === 'fill_blank' && q.accepted_answers && q.accepted_answers.length > 0 && (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                    ✓ {q.accepted_answers.join(' / ')}
                  </p>
                )}

                {q.explanation && (
                  <p className="rounded-xl bg-[#F2F7F6] px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 dark:bg-[#0F1E21] dark:text-slate-300">
                    {q.explanation}
                  </p>
                )}
              </Card>
            ),
          )}
        </div>

        {editing === 'new' ? (
          <QuestionForm
            quizId={quizId}
            question={null}
            onCancel={() => setEditing(null)}
            onSavedAndContinue={() => void load()}
            onDone={() => { setEditing(null); void load() }}
          />
        ) : (
          <div className="flex flex-wrap gap-2.5">
            <Button onClick={() => { setEditing('new'); setShowBulk(false); setShowTeleport(false) }}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('editor.addQuestion')}
            </Button>
            <Button variant="outline" onClick={() => { setShowTeleport(true); setShowBulk(false); setEditing(null) }}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {t('editor.teleport')}
            </Button>
            <Button variant="outline" onClick={() => { setShowBulk(true); setShowTeleport(false); setEditing(null) }}>
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              {t('editor.bulkPaste')}
            </Button>
          </div>
        )}
      </Page>

      <ConfirmDialog
        open={Boolean(deleteQuestionId)}
        title={t('editor.confirmDeleteQuestionTitle')}
        description={t('editor.confirmDeleteQuestion')}
        confirmLabel={t('nav.delete')}
        onCancel={() => setDeleteQuestionId(null)}
        onConfirm={() => {
          const targetId = deleteQuestionId
          setDeleteQuestionId(null)
          if (targetId) void run(db.from('questions').delete().eq('id', targetId))
        }}
      />
    </div>
  )
}

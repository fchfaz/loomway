import { ArrowDown, ArrowLeft, ArrowUp, ClipboardPaste, Download, Eye, Play, Plus, Shuffle, Trash2, Users, Zap } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AppHeader, Button, buttonClass, Card, ErrorNote, Input, Loading, Page, Select } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { isLocalMode, teacherClient as db } from '../../lib/supabase'
import { ThemeToggle } from '../../lib/theme'
import type { Question, Quiz, SessionMode } from '../../lib/types'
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
import { createSession, getQuiz } from './queries'
import { QuestionForm } from './QuestionForm'
import { exportQuizAsJson } from './quizIO'

export function QuizEditorPage() {
  const { quizId = '' } = useParams()
  const navigate = useNavigate()
  const { t, lang } = useI18n()

  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [editing, setEditing] = useState<Question | 'new' | null>(null)
  const [showBulk, setShowBulk] = useState(false)
  const [shuffleQuestions, setShuffleQuestions] = useState<boolean>(() => {
    try { return window.localStorage.getItem('loomway-shuffle-q') === '1' } catch { return false }
  })
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(() => {
    try { return window.localStorage.getItem('loomway-shuffle-o') === '1' } catch { return false }
  })
  const [sessionMode, setSessionMode] = useState<SessionMode>(() => {
    try { return window.localStorage.getItem('loomway-session-mode') === 'self_paced' ? 'self_paced' : 'live' } catch { return 'live' }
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
      const id = await createSession(quizId, {
        shuffleQuestions,
        shuffleOptions,
        mode: sessionMode,
        teamMode,
        teamCount,
        instantTransition,
      })
      navigate(`/host/${id}`)
    } catch (e) { setError(errorText(e, lang)) }
  }

  const toggleShuffleQ = (next: boolean) => {
    setShuffleQuestions(next)
    try { window.localStorage.setItem('loomway-shuffle-q', next ? '1' : '0') } catch { /* ignore */ }
  }
  const toggleShuffleO = (next: boolean) => {
    setShuffleOptions(next)
    try { window.localStorage.setItem('loomway-shuffle-o', next ? '1' : '0') } catch { /* ignore */ }
  }
  const changeMode = (next: SessionMode) => {
    setSessionMode(next)
    try { window.localStorage.setItem('loomway-session-mode', next) } catch { /* ignore */ }
  }
  const toggleTeamMode = (next: boolean) => {
    setTeamMode(next)
    try { window.localStorage.setItem('loomway-team-mode', next ? '1' : '0') } catch { /* ignore */ }
  }
  const changeTeamCount = (next: number) => {
    setTeamCount(next)
    try { window.localStorage.setItem('loomway-team-count', String(next)) } catch { /* ignore */ }
  }
  const toggleInstantTx = (next: boolean) => {
    setInstantTransition(next)
    try { window.localStorage.setItem('loomway-instant-tx', next ? '1' : '0') } catch { /* ignore */ }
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
      <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950">
        {header}
        <Page>
          <ErrorNote message={error} />
          {!error && <Loading />}
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-400">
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
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950">
      {header}
      <Page>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backDashboard')}
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>

        <Card className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300 lg:col-span-6">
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
            <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300 lg:col-span-3">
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
            <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300 lg:col-span-3">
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

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <Button onClick={() => void start()} disabled={questions.length === 0}>
              <Play className="h-4 w-4" aria-hidden="true" />
              {t('editor.startSession')}
            </Button>
            <Link to={`/quiz/${quizId}/preview`} className={buttonClass('outline')}>
              <Eye className="h-4 w-4" aria-hidden="true" />
              {t('editor.preview')}
            </Link>
            <Button variant="outline" onClick={() => { setShowBulk(!showBulk); setEditing(null) }}>
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              {t('editor.bulkPaste')}
            </Button>
            <Button variant="outline" disabled={questions.length === 0} onClick={() => void handleExport()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('nav.exportJson')}
            </Button>
          </div>

          <div className="space-y-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            {isLocalMode && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-b border-slate-200 pb-3 dark:border-slate-700">
                <label className="inline-flex items-center gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-200">{t('editor.sessionMode')}</span>
                  <Select
                    aria-label={t('editor.sessionMode')}
                    value={sessionMode}
                    onChange={(e) => changeMode(e.target.value as SessionMode)}
                    className="py-1 text-xs"
                  >
                    <option value="live">{t('editor.modeLive')}</option>
                    <option value="self_paced">{t('editor.modeSelfPaced')}</option>
                  </Select>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                  <input
                    type="checkbox"
                    checked={teamMode}
                    onChange={(e) => toggleTeamMode(e.target.checked)}
                    className="h-4 w-4 rounded accent-indigo-700 dark:accent-indigo-500"
                  />
                  <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>{t('editor.teamMode')}</span>
                </label>

                {teamMode && (
                  <label className="inline-flex items-center gap-1.5">
                    <span>{t('editor.teamCount')}</span>
                    <Select
                      aria-label={t('editor.teamCount')}
                      value={teamCount}
                      onChange={(e) => changeTeamCount(Number(e.target.value))}
                      className="py-1 text-xs"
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
                      onChange={(e) => toggleInstantTx(e.target.checked)}
                      className="h-4 w-4 rounded accent-indigo-700 dark:accent-indigo-500"
                    />
                    <Zap className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>{t('editor.instantTransition')}</span>
                  </label>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => toggleShuffleQ(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-700 dark:accent-indigo-500"
                />
                <Shuffle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t('editor.shuffleQuestions')}</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => toggleShuffleO(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-700 dark:accent-indigo-500"
                />
                <Shuffle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t('editor.shuffleOptions')}</span>
              </label>
            </div>
          </div>
        </Card>

        <ErrorNote message={error} />

        {showBulk && (
          <BulkImportPanel
            quizId={quizId}
            onCancel={() => setShowBulk(false)}
            onDone={() => { setShowBulk(false); void load() }}
          />
        )}

        <div className="space-y-3">
          {questions.length === 0 && editing !== 'new' && !showBulk && (
            <Card>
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
              <Card key={q.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                      {q.type === 'true_false' ? t('editor.typeTf') : t('editor.typeMc')} ·{' '}
                      {t('editor.seconds', { n: q.time_limit_s })} ·{' '}
                      {t('editor.points', { n: q.points })} ·{' '}
                      {t('editor.optionsCount', { n: q.answer_options.length })}
                    </p>
                    <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      <span className="font-mono text-slate-400 tabular-nums dark:text-slate-500">{i + 1}.</span> {q.prompt}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      variant="outline"
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      aria-label={t('editor.moveUp')}
                      title={t('editor.moveUp')}
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="outline"
                      disabled={i === questions.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label={t('editor.moveDown')}
                      title={t('editor.moveDown')}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button variant="outline" onClick={() => { setEditing(q); setShowBulk(false) }}>
                      {t('nav.edit')}
                    </Button>
                    <Button
                      variant="danger"
                      aria-label={t('nav.delete')}
                      onClick={() =>
                        window.confirm(t('editor.confirmDeleteQuestion')) &&
                        void run(db.from('questions').delete().eq('id', q.id))
                      }
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
                  {q.answer_options.map((opt) => (
                    <li
                      key={opt.id}
                      className={`truncate rounded-lg px-3 py-1.5 ${
                        opt.is_correct
                          ? 'bg-emerald-50 font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {opt.is_correct ? `✓ ` : ''}{opt.text}
                    </li>
                  ))}
                </ul>
              </Card>
            ),
          )}
        </div>

        {editing === 'new' ? (
          <QuestionForm
            quizId={quizId}
            question={null}
            onCancel={() => setEditing(null)}
            onDone={() => { setEditing(null); void load() }}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { setEditing('new'); setShowBulk(false) }}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('editor.addQuestion')}
            </Button>
            <Button variant="outline" onClick={() => { setShowBulk(true); setEditing(null) }}>
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              {t('editor.bulkPaste')}
            </Button>
          </div>
        )}
      </Page>
    </div>
  )
}

import { ArrowDown, ArrowLeft, ArrowUp, ClipboardPaste, Download, Eye, Play, Plus, Shuffle, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AppHeader, Button, buttonClass, Card, ErrorNote, Input, Loading, Page, Select } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { teacherClient as db } from '../../lib/supabase'
import type { Question, Quiz } from '../../lib/types'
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
      const id = await createSession(quizId, { shuffleQuestions, shuffleOptions })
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
      <div className="min-h-screen bg-[#F6F7FB]">
        {header}
        <Page>
          <ErrorNote message={error} />
          {!error && <Loading />}
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline">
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
    <div className="min-h-screen bg-[#F6F7FB]">
      {header}
      <Page>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backDashboard')}
          </Link>
          <LanguageToggle />
        </div>

        <Card className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-12">
            <label className="block space-y-1 text-sm font-medium text-slate-700 lg:col-span-6">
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
            <label className="block space-y-1 text-sm font-medium text-slate-700 lg:col-span-3">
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
            <label className="block space-y-1 text-sm font-medium text-slate-700 lg:col-span-3">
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

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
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

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <label className="inline-flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => toggleShuffleQ(e.target.checked)}
                className="h-4 w-4 rounded accent-indigo-700"
              />
              <Shuffle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>{t('editor.shuffleQuestions')}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => toggleShuffleO(e.target.checked)}
                className="h-4 w-4 rounded accent-indigo-700"
              />
              <Shuffle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>{t('editor.shuffleOptions')}</span>
            </label>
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
              <p className="text-sm text-slate-600">{t('editor.emptyQuestions')}</p>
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
                    <p className="text-xs font-medium text-slate-500 tabular-nums">
                      {q.type === 'true_false' ? t('editor.typeTf') : t('editor.typeMc')} ·{' '}
                      {t('editor.seconds', { n: q.time_limit_s })} ·{' '}
                      {t('editor.points', { n: q.points })} ·{' '}
                      {t('editor.optionsCount', { n: q.answer_options.length })}
                    </p>
                    <p className="text-base font-semibold text-slate-900">
                      <span className="font-mono text-slate-400 tabular-nums">{i + 1}.</span> {q.prompt}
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
                          ? 'bg-emerald-50 font-medium text-emerald-800'
                          : 'bg-slate-50 text-slate-600'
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

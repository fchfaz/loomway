import { BookOpen, Copy, Download, Play, Plus, Printer, Search, Tag, Trash2, Upload, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AppHeader, Button, buttonClass, Card, ErrorNote, Input, Loading, Page, Select, SuccessNote } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { teacherClient as db } from '../../lib/supabase'
import { ThemeToggle } from '../../lib/theme'
import type { Quiz, Status } from '../../lib/types'
import {
  CATEGORY_TAGS,
  formatLevelLabel,
  formatQuizDescription,
  LEVEL_TAGS,
  parseQuizMeta,
  type CategoryTag,
  type LevelTag,
} from './metadata'
import { duplicateQuiz, exportQuizAsJson, importQuizFromJson } from './quizIO'
import { importQuizTemplate, QUIZ_TEMPLATES, type QuizTemplate } from './templates'

interface SessionRow { id: string; quiz_title: string; status: Status; created_at: string }

export function DashboardPage() {
  const navigate = useNavigate()
  const { t, lang } = useI18n()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null)
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [newLevel, setNewLevel] = useState<LevelTag | ''>('')
  const [newCategory, setNewCategory] = useState<CategoryTag | ''>('')

  const [quizLevelFilter, setQuizLevelFilter] = useState<LevelTag | 'ALL'>('ALL')
  const [quizCategoryFilter, setQuizCategoryFilter] = useState<CategoryTag | 'ALL'>('ALL')

  const [editingTagId, setEditingTagId] = useState<string | null>(null)
  const [editLevel, setEditLevel] = useState<LevelTag | ''>('')
  const [editCategory, setEditCategory] = useState<CategoryTag | ''>('')
  const [savingTag, setSavingTag] = useState(false)
  const [busyQuizId, setBusyQuizId] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [templateLevelFilter, setTemplateLevelFilter] = useState<LevelTag | 'ALL'>('ALL')
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState<CategoryTag | 'ALL'>('ALL')
  const [previewId, setPreviewId] = useState<string | null>(null)
  const [importingId, setImportingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [q, s] = await Promise.all([
      db.from('quizzes').select('id,title,description,updated_at').order('updated_at', { ascending: false }),
      db.from('game_sessions').select('id,quiz_title,status,created_at').order('created_at', { ascending: false }).limit(20),
    ])
    if (q.error || s.error) return setError(errorText(q.error ?? s.error, lang))
    setQuizzes(q.data as Quiz[]); setSessions(s.data as SessionRow[])
  }, [lang])
  useEffect(() => { void load() }, [load])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = String(new FormData(event.currentTarget).get('title')).trim()
    if (!title) return
    const description = formatQuizDescription(null, newLevel || null, newCategory || null)
    const { data, error } = await db.from('quizzes').insert({ title, description }).select('id').single()
    if (error) setError(errorText(error, lang))
    else navigate(`/quiz/${data.id}`)
  }

  async function remove(quiz: Quiz) {
    if (!window.confirm(t('dash.confirmDeleteQuiz', { title: quiz.title }))) return
    const { error } = await db.from('quizzes').delete().eq('id', quiz.id)
    if (error) setError(errorText(error, lang))
    else await load()
  }

  async function handleDuplicate(quiz: Quiz) {
    setError(null); setNotice(null); setBusyQuizId(quiz.id)
    try {
      await duplicateQuiz(quiz.id, t('dash.copySuffix'))
      await load()
    } catch (e) {
      setError(errorText(e, lang))
    } finally {
      setBusyQuizId(null)
    }
  }

  async function handleExport(quiz: Quiz) {
    setError(null); setBusyQuizId(quiz.id)
    try {
      await exportQuizAsJson(quiz.id)
    } catch (e) {
      setError(errorText(e, lang))
    } finally {
      setBusyQuizId(null)
    }
  }

  async function handleJsonFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError(null); setNotice(null)
    try {
      const text = await file.text()
      const imported = await importQuizFromJson(text)
      setNotice(t('dash.importSuccess', { title: imported.title }))
      await load()
    } catch {
      setError(t('dash.importError'))
    }
  }

  function openTagEditor(quiz: Quiz) {
    const meta = parseQuizMeta(quiz.title, quiz.description)
    setEditingTagId(quiz.id)
    setEditLevel(meta.level ?? '')
    setEditCategory(meta.category ?? '')
  }

  async function saveTags(quiz: Quiz) {
    setSavingTag(true); setError(null)
    const description = formatQuizDescription(quiz.description, editLevel || null, editCategory || null)
    const { error } = await db.from('quizzes').update({ description }).eq('id', quiz.id)
    setSavingTag(false)
    if (error) return setError(errorText(error, lang))
    setEditingTagId(null)
    await load()
  }

  async function handleImport(template: QuizTemplate) {
    setError(null); setImportingId(template.id)
    try {
      const id = await importQuizTemplate(template)
      navigate(`/quiz/${id}`)
    } catch (e) {
      setError(errorText(e, lang))
      setImportingId(null)
    }
  }

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const enrichedQuizzes = (quizzes ?? []).map((quiz) => ({
    quiz,
    meta: parseQuizMeta(quiz.title, quiz.description),
  }))

  const filteredQuizzes = enrichedQuizzes.filter(({ quiz, meta }) => {
    if (quizLevelFilter !== 'ALL' && meta.level !== quizLevelFilter) return false
    if (quizCategoryFilter !== 'ALL' && meta.category !== quizCategoryFilter) return false
    if (normalizedQuery) {
      const hay = `${quiz.title} ${meta.cleanDescription} ${meta.level ?? ''} ${meta.category ?? ''}`.toLowerCase()
      if (!hay.includes(normalizedQuery)) return false
    }
    return true
  })
  const quizFilterActive = quizLevelFilter !== 'ALL' || quizCategoryFilter !== 'ALL' || normalizedQuery.length > 0

  const availableTemplateLevels = LEVEL_TAGS.filter((lvl) => QUIZ_TEMPLATES.some((tpl) => tpl.level === lvl))
  const availableTemplateCategories = CATEGORY_TAGS.filter((cat) => QUIZ_TEMPLATES.some((tpl) => tpl.category === cat))
  const visibleTemplates = QUIZ_TEMPLATES.filter((tpl) => {
    if (templateLevelFilter !== 'ALL' && tpl.level !== templateLevelFilter) return false
    if (templateCategoryFilter !== 'ALL' && tpl.category !== templateCategoryFilter) return false
    if (normalizedQuery) {
      const hay = `${tpl.title} ${tpl.description} ${tpl.level} ${tpl.category}`.toLowerCase()
      if (!hay.includes(normalizedQuery)) return false
    }
    return true
  })
  const templateFilterActive = templateLevelFilter !== 'ALL' || templateCategoryFilter !== 'ALL' || normalizedQuery.length > 0

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950">
      <AppHeader
        showTeacherNav
        action={
          <Button variant="outline" onClick={() => void db.auth.signOut()}>
            {t('nav.signOut')}
          </Button>
        }
      />

      <Page>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{t('dash.title')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('dash.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleJsonFile(e)}
            />
            <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              {t('nav.importJson')}
            </Button>
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>

        <ErrorNote message={error} />
        <SuccessNote message={notice} />

        <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('dash.metricQuizzes')}</p>
            <p className="mt-0.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {quizzes ? quizzes.length : '—'}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('dash.metricTemplates')}</p>
            <p className="mt-0.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {QUIZ_TEMPLATES.length}
            </p>
          </div>
          <div className="px-4 py-3.5 sm:px-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('dash.metricSessions')}</p>
            <p className="mt-0.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {sessions.length}
            </p>
          </div>
        </div>

        <Card className="p-4">
          <form onSubmit={create} className="flex flex-wrap gap-2.5">
            <Input
              name="title"
              placeholder={t('dash.newQuizPlaceholder')}
              required
              maxLength={120}
              className="min-w-48 flex-1"
            />
            <Select
              aria-label={t('dash.levelPlaceholder')}
              value={newLevel}
              onChange={(e) => setNewLevel(e.target.value as LevelTag | '')}
            >
              <option value="">{t('dash.levelPlaceholder')}</option>
              {LEVEL_TAGS.map((lvl) => (
                <option key={lvl} value={lvl}>{formatLevelLabel(lvl)}</option>
              ))}
            </Select>
            <Select
              aria-label={t('dash.categoryPlaceholder')}
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as CategoryTag | '')}
            >
              <option value="">{t('dash.categoryPlaceholder')}</option>
              {CATEGORY_TAGS.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </Select>
            <Button type="submit">
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('dash.createQuiz')}
            </Button>
          </form>
        </Card>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('dash.searchPlaceholder')}
            aria-label={t('dash.searchPlaceholder')}
            className="pl-10 pr-10"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label={t('dash.clearSearch')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
              {t('dash.myQuizzes')} <span className="font-mono text-base font-normal text-slate-500 tabular-nums dark:text-slate-400">({filteredQuizzes.length})</span>
            </h2>
            {quizzes && quizzes.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  aria-label={t('dash.allLevels')}
                  value={quizLevelFilter}
                  onChange={(e) => setQuizLevelFilter(e.target.value as LevelTag | 'ALL')}
                >
                  <option value="ALL">{t('dash.allLevels')}</option>
                  {LEVEL_TAGS.map((lvl) => (
                    <option key={lvl} value={lvl}>{formatLevelLabel(lvl)}</option>
                  ))}
                </Select>
                <Select
                  aria-label={t('dash.allCategories')}
                  value={quizCategoryFilter}
                  onChange={(e) => setQuizCategoryFilter(e.target.value as CategoryTag | 'ALL')}
                >
                  <option value="ALL">{t('dash.allCategories')}</option>
                  {CATEGORY_TAGS.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </Select>
                {quizFilterActive && (
                  <Button
                    variant="outline"
                    onClick={() => { setQuizLevelFilter('ALL'); setQuizCategoryFilter('ALL'); setSearchQuery('') }}
                  >
                    {t('nav.reset')}
                  </Button>
                )}
              </div>
            )}
          </div>

          {!quizzes ? (
            <Loading />
          ) : quizzes.length === 0 ? (
            <Card>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t('dash.emptyQuizzes')}</p>
            </Card>
          ) : filteredQuizzes.length === 0 ? (
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">{t('dash.noFilterMatch')}</p>
              <Button
                variant="outline"
                onClick={() => { setQuizLevelFilter('ALL'); setQuizCategoryFilter('ALL'); setSearchQuery('') }}
              >
                {t('nav.resetFilter')}
              </Button>
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {filteredQuizzes.map(({ quiz, meta }) => {
                const editingTags = editingTagId === quiz.id
                const isBusy = busyQuizId === quiz.id
                const metaParts = [
                  meta.level ? formatLevelLabel(meta.level) : null,
                  meta.category ?? null,
                ].filter(Boolean)

                return (
                  <Card key={quiz.id} className="flex flex-col justify-between space-y-4">
                    <div className="space-y-1">
                      {metaParts.length > 0 && (
                        <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                          {metaParts.join(' · ')}
                        </p>
                      )}
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{quiz.title}</h3>
                      {meta.cleanDescription && (
                        <p className="text-sm text-slate-600 dark:text-slate-400">{meta.cleanDescription}</p>
                      )}
                    </div>

                    {editingTags && (
                      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                        <Select
                          aria-label={t('editor.level')}
                          value={editLevel}
                          onChange={(e) => setEditLevel(e.target.value as LevelTag | '')}
                        >
                          <option value="">{t('dash.noLevel')}</option>
                          {LEVEL_TAGS.map((lvl) => (
                            <option key={lvl} value={lvl}>{formatLevelLabel(lvl)}</option>
                          ))}
                        </Select>
                        <Select
                          aria-label={t('editor.category')}
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as CategoryTag | '')}
                        >
                          <option value="">{t('dash.noCategory')}</option>
                          {CATEGORY_TAGS.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </Select>
                        <Button disabled={savingTag} onClick={() => void saveTags(quiz)}>
                          {savingTag ? t('nav.saving') : t('nav.save')}
                        </Button>
                        <Button variant="ghost" onClick={() => setEditingTagId(null)}>
                          {t('nav.cancel')}
                        </Button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <Link to={`/quiz/${quiz.id}`} className={buttonClass('primary')}>
                        {t('nav.edit')}
                      </Link>
                      <Link to={`/quiz/${quiz.id}/preview?mode=practice`} className={buttonClass('outline')}>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('dash.practiceButton')}
                      </Link>
                      <Link
                        to={`/quiz/${quiz.id}/preview?mode=flashcards`}
                        className={buttonClass('outline')}
                        aria-label={t('editor.flashcards')}
                        title={t('editor.flashcards')}
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <Link
                        to={`/quiz/${quiz.id}/print`}
                        className={buttonClass('outline')}
                        aria-label={t('editor.printWorksheet')}
                        title={t('editor.printWorksheet')}
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <Button
                        variant="outline"
                        onClick={() => (editingTags ? setEditingTagId(null) : openTagEditor(quiz))}
                      >
                        <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                        {editingTags ? t('dash.closeTagButton') : t('dash.tagButton')}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={isBusy}
                        aria-label={t('nav.duplicate')}
                        title={t('nav.duplicate')}
                        onClick={() => void handleDuplicate(quiz)}
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="outline"
                        disabled={isBusy}
                        aria-label={t('nav.exportJson')}
                        title={t('nav.exportJson')}
                        onClick={() => void handleExport(quiz)}
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="danger"
                        className="ml-auto"
                        aria-label={t('nav.delete')}
                        title={t('nav.delete')}
                        onClick={() => void remove(quiz)}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </section>

        <section className="space-y-3 border-t border-slate-200 pt-6 dark:border-slate-800">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{t('dash.templatesTitle')}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t('dash.templatesSubtitle')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                aria-label={t('dash.allLevels')}
                value={templateLevelFilter}
                onChange={(e) => setTemplateLevelFilter(e.target.value as LevelTag | 'ALL')}
              >
                <option value="ALL">{t('dash.allLevels')}</option>
                {availableTemplateLevels.map((lvl) => (
                  <option key={lvl} value={lvl}>{formatLevelLabel(lvl)}</option>
                ))}
              </Select>
              <Select
                aria-label={t('dash.allCategories')}
                value={templateCategoryFilter}
                onChange={(e) => setTemplateCategoryFilter(e.target.value as CategoryTag | 'ALL')}
              >
                <option value="ALL">{t('dash.allCategories')}</option>
                {availableTemplateCategories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </Select>
              {templateFilterActive && (
                <Button
                  variant="outline"
                  onClick={() => { setTemplateLevelFilter('ALL'); setTemplateCategoryFilter('ALL'); setSearchQuery('') }}
                >
                  {t('nav.reset')}
                </Button>
              )}
            </div>
          </div>

          {visibleTemplates.length === 0 ? (
            <Card className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-600 dark:text-slate-400">{t('dash.noTemplateMatch')}</p>
              <Button
                variant="outline"
                onClick={() => { setTemplateLevelFilter('ALL'); setTemplateCategoryFilter('ALL'); setSearchQuery('') }}
              >
                {t('nav.resetFilter')}
              </Button>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleTemplates.map((template) => {
                const expanded = previewId === template.id
                const busy = importingId === template.id
                return (
                  <Card key={template.id} className="flex flex-col justify-between space-y-4">
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {formatLevelLabel(template.level)} · {template.category} · {t('dash.questionsCount', { n: template.questions.length })}
                      </p>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{template.title}</h3>
                      <p className="text-sm text-slate-600 dark:text-slate-400">{template.description}</p>
                    </div>
                    {expanded && (
                      <ol className="space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-300">
                        {template.questions.map((q, idx) => (
                          <li key={idx}>
                            <span className="font-mono font-medium text-slate-500 tabular-nums dark:text-slate-400">{idx + 1}.</span>{' '}
                            {q.prompt}
                          </li>
                        ))}
                      </ol>
                    )}
                    <div className="flex gap-2">
                      <Button
                        className="flex-1"
                        disabled={importingId !== null}
                        onClick={() => void handleImport(template)}
                      >
                        {busy ? t('dash.importing') : t('dash.importTemplate')}
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setPreviewId(expanded ? null : template.id)}
                      >
                        {expanded ? t('dash.hideQuestions') : t('dash.previewQuestions')}
                      </Button>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </section>

        {sessions.length > 0 && (
          <section className="space-y-3 border-t border-slate-200 pt-6 dark:border-slate-800">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{t('dash.sessionsTitle')}</h2>
            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {sessions.map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">{s.quiz_title}</p>
                    <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {s.status === 'finished' ? t('dash.sessionFinished') : t('dash.sessionActive')} ·{' '}
                      {new Date(s.created_at).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID')}
                    </p>
                  </div>
                  <Link
                    to={s.status === 'finished' ? `/results/${s.id}` : `/host/${s.id}`}
                    className={buttonClass(s.status === 'finished' ? 'outline' : 'primary')}
                  >
                    {s.status === 'finished' ? t('dash.viewResults') : t('dash.resumeSession')}
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}
      </Page>
    </div>
  )
}

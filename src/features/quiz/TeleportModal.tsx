import { Check, Plus, Search, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button, Card, ErrorNote, Input, Select } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { useI18n } from '../../lib/i18n'
import { teacherClient as db } from '../../lib/supabase'
import type { Question } from '../../lib/types'
import { saveQuestionRpc } from './queries'
import { questionTypeLabel } from './QuestionForm'
import type { QuestionDraft } from './schema'
import { QUIZ_TEMPLATES } from './templates'

interface BankItem {
  key: string
  source: 'template' | 'mine'
  sourceTitle: string
  category?: string
  draft: QuestionDraft
}

export function TeleportPanel({
  quizId,
  onAdded,
  onClose,
}: {
  quizId: string
  onAdded: () => void
  onClose: () => void
}) {
  const { t, lang } = useI18n()
  const [query, setQuery] = useState('')
  const [sourceFilter, setSourceFilter] = useState<'all' | 'template' | 'mine'>('all')
  const [mineItems, setMineItems] = useState<BankItem[]>([])
  const [addedKeys, setAddedKeys] = useState<Set<string>>(new Set())
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const { data: quizzes } = await db.from('quizzes').select('id,title').order('updated_at', { ascending: false })
      if (!quizzes || quizzes.length === 0) return
      const otherQuizzes = (quizzes as { id: string; title: string }[]).filter((q) => q.id !== quizId)
      const collected: BankItem[] = []
      await Promise.all(
        otherQuizzes.slice(0, 15).map(async (quiz) => {
          const { data: qs } = await db
            .from('questions')
            .select('id,type,prompt,position,time_limit_s,points,explanation,image_url,accepted_answers,answer_options(id,text,position,is_correct)')
            .eq('quiz_id', quiz.id)
            .order('position')
          if (!qs) return
          for (const q of qs as Question[]) {
            collected.push({
              key: `mine-${q.id}`,
              source: 'mine',
              sourceTitle: quiz.title,
              draft: {
                type: q.type,
                prompt: q.prompt,
                time_limit_s: q.time_limit_s,
                points: q.points,
                explanation: q.explanation ?? null,
                image_url: q.image_url ?? null,
                accepted_answers: q.accepted_answers ?? null,
                options: [...(q.answer_options ?? [])]
                  .sort((a, b) => a.position - b.position)
                  .map(({ text, is_correct }) => ({ text, is_correct })),
              },
            })
          }
        }),
      )
      setMineItems(collected)
    })()
  }, [quizId])

  const templateItems = useMemo<BankItem[]>(() => {
    const out: BankItem[] = []
    for (const tpl of QUIZ_TEMPLATES) {
      tpl.questions.forEach((draft, idx) => {
        out.push({
          key: `tpl-${tpl.id}-${idx}`,
          source: 'template',
          sourceTitle: tpl.title,
          category: `${tpl.level} · ${tpl.category}`,
          draft,
        })
      })
    }
    return out
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pool = [...mineItems, ...templateItems]
    return pool.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false
      if (!q) return true
      const hay = `${item.draft.prompt} ${item.sourceTitle} ${item.category ?? ''}`.toLowerCase()
      return hay.includes(q)
    }).slice(0, 40)
  }, [mineItems, templateItems, query, sourceFilter])

  async function addItem(item: BankItem) {
    setBusyKey(item.key)
    setError(null)
    try {
      await saveQuestionRpc(quizId, null, item.draft)
      setAddedKeys((prev) => new Set(prev).add(item.key))
      onAdded()
    } catch (e) {
      setError(errorText(e, lang))
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <Card className="animate-fade-in-up space-y-4 border-indigo-200 dark:border-indigo-900/60">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t('teleport.title')}</h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">{t('teleport.desc')}</p>
        </div>
        <Button variant="ghost" onClick={onClose} aria-label={t('nav.close')}>
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('teleport.searchPlaceholder')}
            className="pl-9"
          />
        </div>
        <Select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'all' | 'template' | 'mine')}
        >
          <option value="all">{t('teleport.sourceAll')}</option>
          <option value="mine">{t('teleport.sourceMine')}</option>
          <option value="template">{t('teleport.sourceTemplates')}</option>
        </Select>
      </div>

      <ErrorNote message={error} />

      <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('teleport.empty')}</p>
        ) : (
          filtered.map((item) => {
            const added = addedKeys.has(item.key)
            const busy = busyKey === item.key
            return (
              <div
                key={item.key}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {questionTypeLabel(item.draft.type, t as never)} · {item.sourceTitle}
                    {item.category ? ` (${item.category})` : ''}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{item.draft.prompt}</p>
                  {item.draft.options.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px]">
                      {item.draft.options.map((o, i) => (
                        <span
                          key={i}
                          className={`rounded px-1.5 py-0.5 ${
                            o.is_correct
                              ? 'bg-emerald-100 font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {o.is_correct ? '✓ ' : ''}{o.text}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <Button
                  variant={added ? 'outline' : 'primary'}
                  disabled={busy || added}
                  onClick={() => void addItem(item)}
                  className="px-3 py-1.5 text-xs"
                >
                  {added ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                  {added ? t('teleport.added') : t('teleport.add')}
                </Button>
              </div>
            )
          })
        )}
      </div>
    </Card>
  )
}

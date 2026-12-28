import { CheckCircle2, AlertCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, Card, ErrorNote } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { useI18n } from '../../lib/i18n'
import { teacherClient as db } from '../../lib/supabase'
import { BULK_EXAMPLE_EN, BULK_EXAMPLE_ID, parseBulkQuestions } from './bulkParser'

export function BulkImportPanel({
  quizId,
  onDone,
  onCancel,
}: {
  quizId: string
  onDone: () => void
  onCancel: () => void
}) {
  const { t, lang } = useI18n()
  const [raw, setRaw] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null)

  const parsed = useMemo(() => parseBulkQuestions(raw), [raw])
  const validItems = parsed.filter((p) => p.draft !== null)
  const invalidItems = parsed.filter((p) => p.error !== null)

  async function importAll() {
    if (validItems.length === 0) return setError(t('bulk.empty'))
    setError(null)
    setSaving({ done: 0, total: validItems.length })
    try {
      for (let i = 0; i < validItems.length; i++) {
        const q = validItems[i].draft!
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
        setSaving({ done: i + 1, total: validItems.length })
      }
      onDone()
    } catch (e) {
      setError(errorText(e, lang))
      setSaving(null)
    }
  }

  return (
    <Card className="animate-fade-in-up space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t('bulk.title')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('bulk.desc')}</p>
        </div>
        <Button
          variant="outline"
          onClick={() => setRaw(lang === 'en' ? BULK_EXAMPLE_EN : BULK_EXAMPLE_ID)}
        >
          {t('bulk.insertExample')}
        </Button>
      </div>

      <textarea
        rows={8}
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder={t('bulk.placeholder')}
        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
      />
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('bulk.formatHint')}</p>

      {parsed.length > 0 && (
        <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t('bulk.previewTitle', { valid: validItems.length, invalid: invalidItems.length })}
          </p>
          <ul className="max-h-56 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
            {parsed.map((item) => (
              <li key={item.index} className="flex items-start gap-2.5 py-2">
                {item.draft ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                    {item.index}. {item.promptPreview}
                  </p>
                  {item.draft ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('editor.optionsCount', { n: item.draft.options.length })}
                    </p>
                  ) : (
                    <p className="text-xs text-rose-700 dark:text-rose-400">
                      {t('bulk.invalidLine', { reason: item.error ?? '' })}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ErrorNote message={error} />

      <div className="flex flex-wrap gap-2">
        <Button
          disabled={saving !== null || validItems.length === 0}
          onClick={() => void importAll()}
        >
          {saving
            ? t('bulk.importing', { done: saving.done, total: saving.total })
            : t('bulk.importAction', { n: validItems.length })}
        </Button>
        <Button variant="outline" disabled={saving !== null} onClick={onCancel}>
          {t('nav.cancel')}
        </Button>
      </div>
    </Card>
  )
}

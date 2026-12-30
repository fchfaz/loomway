import { CheckCircle2, AlertCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, Card, ErrorNote } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { useI18n } from '../../lib/i18n'
import { saveQuestionRpc } from './queries'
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
        await saveQuestionRpc(quizId, null, q)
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
        className="w-full rounded-xl border border-[#C9DBD7] bg-[#F2F8F6] px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-teal-500/15 dark:border-[#2C4B51] dark:bg-[#0F1E21] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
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

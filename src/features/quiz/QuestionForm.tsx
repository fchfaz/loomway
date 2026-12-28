import { useState, type FormEvent } from 'react'
import { Button, Card, ErrorNote, Input, Select } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { useI18n } from '../../lib/i18n'
import { teacherClient as db } from '../../lib/supabase'
import type { Question, QuestionType } from '../../lib/types'
import { questionSchema, type QuestionDraft } from './schema'

const blank = (text = '', is_correct = false) => ({ text, is_correct })

export function QuestionForm({ quizId, question, onDone, onCancel }: {
  quizId: string; question: Question | null; onDone: () => void; onCancel: () => void
}) {
  const { t, lang } = useI18n()
  const defaults: Record<QuestionType, QuestionDraft['options']> = {
    multiple_choice: [blank('', true), blank()],
    true_false: [
      blank(lang === 'en' ? 'True' : 'Benar', true),
      blank(lang === 'en' ? 'False' : 'Salah'),
    ],
  }

  const [draft, setDraft] = useState<QuestionDraft>(() => question
    ? {
        type: question.type,
        prompt: question.prompt,
        time_limit_s: question.time_limit_s,
        points: question.points,
        options: question.answer_options.map(({ text, is_correct }) => ({ text, is_correct })),
      }
    : { type: 'multiple_choice', prompt: '', time_limit_s: 20, points: 1000, options: defaults.multiple_choice })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<QuestionDraft>) => setDraft((d) => ({ ...d, ...patch }))

  async function save(event: FormEvent) {
    event.preventDefault()
    const parsed = questionSchema.safeParse(draft)
    if (!parsed.success) return setError(parsed.error.issues[0].message)
    const q = parsed.data
    setBusy(true); setError(null)
    const { error } = await db.rpc('save_question', {
      p_quiz_id: quizId, p_question_id: question?.id ?? null, p_type: q.type, p_prompt: q.prompt,
      p_time_limit_s: q.time_limit_s, p_points: q.points, p_options: q.options,
    })
    setBusy(false)
    if (error) setError(errorText(error, lang))
    else onDone()
  }

  return (
    <Card className="animate-fade-in-up">
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
            <span>{t('editor.questionType')}</span>
            <Select
              className="w-full"
              value={draft.type}
              onChange={(e) => {
                const type = e.target.value as QuestionType
                set({ type, options: defaults[type] })
              }}
            >
              <option value="multiple_choice">{t('editor.typeMc')}</option>
              <option value="true_false">{t('editor.typeTf')}</option>
            </Select>
          </label>
          <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
            <span>{t('editor.timeLimit')}</span>
            <Input
              type="number"
              min={5}
              max={120}
              value={draft.time_limit_s}
              onChange={(e) => set({ time_limit_s: Number(e.target.value) })}
            />
          </label>
          <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
            <span>{t('editor.pointsLabel')}</span>
            <Input
              type="number"
              min={100}
              max={2000}
              step={100}
              value={draft.points}
              onChange={(e) => set({ points: Number(e.target.value) })}
            />
          </label>
        </div>
        <div className="grid gap-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('editor.timePresets')}</p>
            <div className="flex flex-wrap gap-1.5">
              {[10, 15, 20, 30, 45, 60, 90].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => set({ time_limit_s: sec })}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition ${
                    draft.time_limit_s === sec
                      ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('editor.pointsPresets')}</p>
            <div className="flex flex-wrap gap-1.5">
              {[500, 1000, 1500, 2000].map((pts) => (
                <button
                  key={pts}
                  type="button"
                  onClick={() => set({ points: pts })}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition ${
                    draft.points === pts
                      ? 'bg-indigo-700 text-white dark:bg-indigo-600'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {pts}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
          <span>{t('editor.questionPrompt')}</span>
          <Input value={draft.prompt} maxLength={500} onChange={(e) => set({ prompt: e.target.value })} />
        </label>
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('editor.optionsLegend')}</legend>
          {draft.options.map((option, i) => (
            <div key={i} className="flex items-center gap-2.5">
              <input
                type="radio"
                name="correct"
                className="h-4 w-4 accent-indigo-700 dark:accent-indigo-500"
                checked={option.is_correct}
                aria-label={t('editor.optionCorrectAria', { n: i + 1 })}
                onChange={() => set({ options: draft.options.map((o, j) => ({ ...o, is_correct: i === j })) })}
              />
              <Input
                value={option.text}
                maxLength={200}
                aria-label={t('editor.optionTextAria', { n: i + 1 })}
                onChange={(e) => set({ options: draft.options.map((o, j) => (i === j ? { ...o, text: e.target.value } : o)) })}
              />
              {draft.type === 'multiple_choice' && draft.options.length > 2 && (
                <Button variant="outline" onClick={() => set({ options: draft.options.filter((_, j) => j !== i) })}>
                  {t('nav.delete')}
                </Button>
              )}
            </div>
          ))}
          {draft.type === 'multiple_choice' && draft.options.length < 4 && (
            <Button variant="outline" onClick={() => set({ options: [...draft.options, blank()] })}>
              {t('editor.addOption')}
            </Button>
          )}
        </fieldset>
        <ErrorNote message={error} />
        <div className="flex gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <Button type="submit" disabled={busy}>{t('editor.saveQuestion')}</Button>
          <Button variant="outline" onClick={onCancel}>{t('nav.cancel')}</Button>
        </div>
      </form>
    </Card>
  )
}

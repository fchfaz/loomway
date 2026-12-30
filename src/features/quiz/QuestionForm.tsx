import { Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button, Card, ErrorNote, Input, Select } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { useI18n } from '../../lib/i18n'
import type { Question, QuestionType } from '../../lib/types'
import { parseAcceptedAnswers } from '../live/grading'
import { saveQuestionRpc } from './queries'
import { questionSchema, type QuestionDraft } from './schema'

const blank = (text = '', is_correct = false) => ({ text, is_correct })

export function questionTypeLabel(type: QuestionType, t: (k: never) => string): string {
  switch (type) {
    case 'multiple_choice': return t('editor.typeMc' as never)
    case 'multi_select': return t('editor.typeMs' as never)
    case 'true_false': return t('editor.typeTf' as never)
    case 'fill_blank': return t('editor.typeFb' as never)
    case 'poll': return t('editor.typePoll' as never)
    case 'open_ended': return t('editor.typeOe' as never)
    case 'slide': return t('editor.typeSlide' as never)
  }
}

export function QuestionForm({ quizId, question, onDone, onCancel }: {
  quizId: string; question: Question | null; onDone: () => void; onCancel: () => void
}) {
  const { t, lang } = useI18n()
  const defaultOptions = (type: QuestionType): QuestionDraft['options'] => {
    if (type === 'true_false') {
      return [
        blank(lang === 'en' ? 'True' : 'Benar', true),
        blank(lang === 'en' ? 'False' : 'Salah'),
      ]
    }
    if (type === 'multi_select') {
      return [blank('', true), blank('', false), blank('', false)]
    }
    if (type === 'poll') {
      return [blank('', false), blank('', false)]
    }
    if (type === 'multiple_choice') {
      return [blank('', true), blank('', false)]
    }
    return []
  }

  const [draft, setDraft] = useState<QuestionDraft>(() => question
    ? {
        type: question.type,
        prompt: question.prompt,
        time_limit_s: question.time_limit_s,
        points: question.points,
        explanation: question.explanation ?? '',
        image_url: question.image_url ?? '',
        accepted_answers: question.accepted_answers ?? [],
        options: question.answer_options.map(({ text, is_correct }) => ({ text, is_correct })),
      }
    : {
        type: 'multiple_choice',
        prompt: '',
        time_limit_s: 20,
        points: 1000,
        explanation: '',
        image_url: '',
        accepted_answers: [],
        options: defaultOptions('multiple_choice'),
      })
  const [acceptedRaw, setAcceptedRaw] = useState<string>(() => (question?.accepted_answers ?? []).join(' | '))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<QuestionDraft>) => setDraft((d) => ({ ...d, ...patch }))

  const usesOptions =
    draft.type === 'multiple_choice' ||
    draft.type === 'multi_select' ||
    draft.type === 'true_false' ||
    draft.type === 'poll'
  const isUngraded = draft.type === 'poll' || draft.type === 'open_ended' || draft.type === 'slide'

  async function save(event: FormEvent) {
    event.preventDefault()
    const payload: QuestionDraft = {
      ...draft,
      points: isUngraded ? 0 : draft.points,
      explanation: draft.explanation?.trim() || null,
      image_url: draft.image_url?.trim() || null,
      accepted_answers: draft.type === 'fill_blank' ? parseAcceptedAnswers(acceptedRaw) : null,
      options: usesOptions ? draft.options : [],
    }
    const parsed = questionSchema.safeParse(payload)
    if (!parsed.success) return setError(parsed.error.issues[0].message)

    setBusy(true); setError(null)
    try {
      await saveQuestionRpc(quizId, question?.id ?? null, parsed.data)
      onDone()
    } catch (e) {
      setError(errorText(e, lang))
    } finally {
      setBusy(false)
    }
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
                const ungraded = type === 'poll' || type === 'open_ended' || type === 'slide'
                set({
                  type,
                  options: defaultOptions(type),
                  points: ungraded ? 0 : (draft.points >= 100 ? draft.points : 1000),
                  time_limit_s: type === 'open_ended' ? 60 : type === 'slide' ? 30 : Math.max(5, draft.time_limit_s || 20),
                })
              }}
            >
              <option value="multiple_choice">{t('editor.typeMc')}</option>
              <option value="multi_select">{t('editor.typeMs')}</option>
              <option value="true_false">{t('editor.typeTf')}</option>
              <option value="fill_blank">{t('editor.typeFb')}</option>
              <option value="poll">{t('editor.typePoll')}</option>
              <option value="open_ended">{t('editor.typeOe')}</option>
              <option value="slide">{t('editor.typeSlide')}</option>
            </Select>
          </label>
          <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
            <span>{t('editor.timeLimit')}</span>
            <Input
              type="number"
              min={5}
              max={180}
              disabled={draft.type === 'slide'}
              value={draft.time_limit_s}
              onChange={(e) => set({ time_limit_s: Number(e.target.value) })}
            />
          </label>
          <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
            <span>{t('editor.pointsLabel')}</span>
            <Input
              type="number"
              min={isUngraded ? 0 : 100}
              max={2000}
              step={100}
              disabled={isUngraded}
              value={isUngraded ? 0 : draft.points}
              onChange={(e) => set({ points: Number(e.target.value) })}
            />
          </label>
        </div>

        {draft.type !== 'slide' && (
          <div className="grid gap-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('editor.timePresets')}</p>
              <div className="flex flex-wrap gap-1.5">
                {[10, 15, 20, 30, 45, 60, 90, 120].map((sec) => (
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
            {!isUngraded && (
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
            )}
          </div>
        )}

        <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
          <span>{t('editor.questionPrompt')}</span>
          <textarea
            rows={draft.type === 'slide' ? 3 : 2}
            maxLength={1000}
            value={draft.prompt}
            onChange={(e) => set({ prompt: e.target.value })}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
          />
        </label>

        <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
          <span>{t('editor.imageUrl')}</span>
          <Input
            type="url"
            value={draft.image_url ?? ''}
            placeholder={t('editor.imageUrlPlaceholder')}
            maxLength={1000}
            onChange={(e) => set({ image_url: e.target.value })}
          />
        </label>

        {draft.type === 'open_ended' && (
          <p className="rounded-lg bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
            {t('editor.openEndedNote')}
          </p>
        )}

        {draft.type === 'slide' && (
          <p className="rounded-lg bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
            {t('editor.slideNote')}
          </p>
        )}

        {draft.type === 'fill_blank' && (
          <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
            <span>{t('editor.acceptedAnswers')}</span>
            <Input
              value={acceptedRaw}
              placeholder={t('editor.acceptedAnswersPlaceholder')}
              onChange={(e) => setAcceptedRaw(e.target.value)}
            />
            <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
              {t('editor.acceptedHint')}
            </span>
          </label>
        )}

        {usesOptions && (
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {draft.type === 'multi_select'
                ? t('editor.multiSelectLegend')
                : draft.type === 'poll'
                  ? t('editor.pollLegend')
                  : t('editor.optionsLegend')}
            </legend>
            {draft.options.map((option, i) => (
              <div key={i} className="flex items-center gap-2.5">
                {draft.type === 'multi_select' ? (
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded accent-indigo-700 dark:accent-indigo-500"
                    checked={option.is_correct}
                    aria-label={t('editor.optionCorrectAria', { n: i + 1 })}
                    onChange={(e) =>
                      set({
                        options: draft.options.map((o, j) => (i === j ? { ...o, is_correct: e.target.checked } : o)),
                      })
                    }
                  />
                ) : draft.type !== 'poll' ? (
                  <input
                    type="radio"
                    name="correct"
                    className="h-4 w-4 accent-indigo-700 dark:accent-indigo-500"
                    checked={option.is_correct}
                    aria-label={t('editor.optionCorrectAria', { n: i + 1 })}
                    onChange={() => set({ options: draft.options.map((o, j) => ({ ...o, is_correct: i === j })) })}
                  />
                ) : (
                  <span className="w-4 text-center font-mono text-xs text-slate-400">{i + 1}</span>
                )}
                <Input
                  value={option.text}
                  maxLength={200}
                  aria-label={t('editor.optionTextAria', { n: i + 1 })}
                  onChange={(e) => set({ options: draft.options.map((o, j) => (i === j ? { ...o, text: e.target.value } : o)) })}
                />
                {draft.type !== 'true_false' && draft.options.length > 2 && (
                  <Button
                    variant="outline"
                    aria-label={t('nav.delete')}
                    onClick={() => set({ options: draft.options.filter((_, j) => j !== i) })}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
            ))}
            {draft.type !== 'true_false' && draft.options.length < 6 && (
              <Button variant="outline" onClick={() => set({ options: [...draft.options, blank()] })}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t('editor.addOption')}
              </Button>
            )}
          </fieldset>
        )}

        <label className="block space-y-1 text-sm font-medium text-slate-700 dark:text-slate-300">
          <span>{t('editor.explanation')}</span>
          <textarea
            rows={2}
            maxLength={1000}
            value={draft.explanation ?? ''}
            placeholder={t('editor.explanationPlaceholder')}
            onChange={(e) => set({ explanation: e.target.value })}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500"
          />
        </label>

        <ErrorNote message={error} />
        <div className="flex gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <Button type="submit" disabled={busy}>{t('editor.saveQuestion')}</Button>
          <Button variant="outline" onClick={onCancel}>{t('nav.cancel')}</Button>
        </div>
      </form>
    </Card>
  )
}

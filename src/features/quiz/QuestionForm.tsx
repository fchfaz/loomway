import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Button, Card, ErrorNote, Input, Select, SuccessNote } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { useI18n } from '../../lib/i18n'
import type { Question, QuestionType } from '../../lib/types'
import { isSafeImageUrl, parseAcceptedAnswers } from '../live/grading'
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

export function QuestionForm({ quizId, question, onDone, onSavedAndContinue, onCancel }: {
  quizId: string
  question: Question | null
  onDone: () => void
  onSavedAndContinue?: () => void
  onCancel: () => void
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
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [imgError, setImgError] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<QuestionDraft>) => setDraft((d) => ({ ...d, ...patch }))

  useEffect(() => {
    setImgError(false)
  }, [draft.image_url])

  const usesOptions =
    draft.type === 'multiple_choice' ||
    draft.type === 'multi_select' ||
    draft.type === 'true_false' ||
    draft.type === 'poll'
  const isUngraded = draft.type === 'poll' || draft.type === 'open_ended' || draft.type === 'slide'

  async function save(event?: FormEvent, keepOpen = false) {
    event?.preventDefault()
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

    setBusy(true); setError(null); setSavedNotice(null)
    try {
      await saveQuestionRpc(quizId, question?.id ?? null, parsed.data)
      if (keepOpen && !question) {
        setDraft((d) => ({
          type: d.type,
          prompt: '',
          time_limit_s: d.time_limit_s,
          points: d.points,
          explanation: '',
          image_url: '',
          accepted_answers: [],
          options: defaultOptions(d.type),
        }))
        setAcceptedRaw('')
        setSavedNotice(t('editor.savedNext'))
        onSavedAndContinue?.()
      } else {
        onDone()
      }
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
          <div className="grid gap-3 rounded-xl border border-[#D4E4E0] bg-[#F2F8F6] p-3.5 dark:border-[#244147] dark:bg-[#0F1E21] sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('editor.timePresets')}</p>
              <div className="flex flex-wrap gap-1.5">
                {[10, 15, 20, 30, 45, 60, 90, 120].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => set({ time_limit_s: sec })}
                    className={`tactile-btn whitespace-nowrap rounded-lg px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums ${
                      draft.time_limit_s === sec
                        ? 'bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950'
                        : 'border border-[#C9DBD7] bg-white text-slate-700 hover:bg-teal-50/70 dark:border-[#2C4B51] dark:bg-[#122225] dark:text-slate-300 dark:hover:bg-[#183034]'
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
                      className={`tactile-btn whitespace-nowrap rounded-lg px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums ${
                        draft.points === pts
                          ? 'bg-teal-700 text-white dark:bg-teal-500 dark:text-slate-950'
                          : 'border border-[#C9DBD7] bg-white text-slate-700 hover:bg-teal-50/70 dark:border-[#2C4B51] dark:bg-[#122225] dark:text-slate-300 dark:hover:bg-[#183034]'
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
            className="w-full rounded-xl border border-[#C9DBD7] bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-teal-600 focus:outline-none focus:ring-3 focus:ring-teal-500/15 dark:border-[#2C4B51] dark:bg-[#0F1E21] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
          />
        </label>

        <div className="space-y-2">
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
          {isSafeImageUrl(draft.image_url) && (
            imgError ? (
              <p className="text-xs text-rose-600 dark:text-rose-400">{t('editor.imagePreviewError')}</p>
            ) : (
              <img
                src={draft.image_url!.trim()}
                alt={t('editor.imagePreviewAlt')}
                onError={() => setImgError(true)}
                className="max-h-44 rounded-lg border border-slate-200 object-contain dark:border-slate-700"
              />
            )
          )}
        </div>

        {draft.type === 'open_ended' && (
          <p className="rounded-lg bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
            {t('editor.openEndedNote')}
          </p>
        )}

        {draft.type === 'slide' && (
          <p className="rounded-xl bg-teal-50 px-3.5 py-2.5 text-xs text-teal-900 dark:bg-teal-950/50 dark:text-teal-200">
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
                    className="h-4 w-4 rounded accent-teal-700 dark:accent-teal-400"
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
                    className="h-4 w-4 accent-teal-700 dark:accent-teal-400"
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
            className="w-full rounded-xl border border-[#C9DBD7] bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-teal-600 focus:outline-none focus:ring-3 focus:ring-teal-500/15 dark:border-[#2C4B51] dark:bg-[#0F1E21] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400"
          />
        </label>

        <SuccessNote message={savedNotice} />
        <ErrorNote message={error} />
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <Button type="submit" disabled={busy}>{t('editor.saveQuestion')}</Button>
          {!question && (
            <Button variant="outline" disabled={busy} onClick={() => void save(undefined, true)}>
              {t('editor.saveAndAdd')}
            </Button>
          )}
          <Button variant="outline" onClick={onCancel}>{t('nav.cancel')}</Button>
        </div>
      </form>
    </Card>
  )
}

import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, Card, ErrorNote, Loading, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { useI18n } from '../../lib/i18n'
import type { Question } from '../../lib/types'
import { isSafeImageUrl } from '../live/grading'
import { parseQuizMeta } from './metadata'
import { getQuiz } from './queries'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export function PrintableQuizPage() {
  const { quizId = '' } = useParams()
  const { t, lang } = useI18n()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState<string | null>(null)
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [showKey, setShowKey] = useState(false)
  const [showExplanations, setShowExplanations] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getQuiz(quizId).then(
      (d) => {
        setTitle(d.quiz.title)
        setDescription(d.quiz.description)
        setQuestions(d.questions)
      },
      (e) => setError(errorText(e, lang)),
    )
  }, [quizId, lang])

  const meta = parseQuizMeta(title, description)

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div className="border-b border-[#CFE0DC] bg-[#F2F8F6] px-4 py-3 print:hidden">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <Link to={`/quiz/${quizId}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-teal-800">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backEditor')}
          </Link>
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700">
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={showKey}
                onChange={(e) => setShowKey(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
              <span>{t('print.showKey')}</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
              <input
                type="checkbox"
                checked={showExplanations}
                onChange={(e) => setShowExplanations(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
              <span>{t('print.showExplanations')}</span>
            </label>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              {t('print.printButton')}
            </Button>
          </div>
        </div>
      </div>

      <Page>
        <ErrorNote message={error} />
        {!questions ? (
          !error && <Loading />
        ) : (
          <article className="mx-auto max-w-3xl space-y-6 py-2">
            <header className="space-y-2 border-b-2 border-slate-900 pb-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
                <span className="text-xs font-medium text-slate-500">
                  {[meta.level, meta.category, t('dash.questionsCount', { n: questions.length })].filter(Boolean).join(' · ')}
                </span>
              </div>
              {meta.cleanDescription && <p className="text-sm text-slate-600">{meta.cleanDescription}</p>}
              <div className="flex flex-wrap justify-between gap-4 pt-3 text-sm text-slate-700">
                <span>{t('print.nameField')}</span>
                <span>{t('print.dateField')}</span>
              </div>
            </header>

            <ol className="space-y-5">
              {questions.map((q, idx) => (
                <li key={q.id} className="break-inside-avoid space-y-2 border-b border-slate-200 pb-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-semibold text-slate-900">
                      <span className="mr-1.5 font-mono">{idx + 1}.</span>
                      {q.prompt}
                    </p>
                    <span className="shrink-0 text-[11px] font-medium text-slate-500">
                      {q.type === 'poll'
                        ? t('print.pollLabel')
                        : q.type === 'slide'
                          ? t('print.slideLabel')
                          : q.points > 0
                            ? `${q.points} pts`
                            : ''}
                    </span>
                  </div>

                  {isSafeImageUrl(q.image_url) && (
                    <img
                      src={q.image_url!}
                      alt=""
                      className="max-h-48 rounded-lg border border-slate-200 object-contain"
                    />
                  )}

                  {q.answer_options.length > 0 && (
                    <ul className="grid gap-1.5 pl-5 text-sm sm:grid-cols-2">
                      {q.answer_options.map((opt, optIdx) => {
                        const marked = showKey && opt.is_correct
                        return (
                          <li key={opt.id} className={marked ? 'font-bold text-emerald-800 underline' : 'text-slate-800'}>
                            <span className="mr-1.5 inline-block w-5 font-mono text-xs">
                              {q.type === 'multi_select' ? '☐' : '◯'} {LETTERS[optIdx % LETTERS.length]}.
                            </span>
                            {opt.text}
                            {marked ? ' ✓' : ''}
                          </li>
                        )
                      })}
                    </ul>
                  )}

                  {(q.type === 'fill_blank' || q.type === 'open_ended') && (
                    <div className="space-y-1.5 pl-5 pt-1 text-sm text-slate-600">
                      <p>{t('print.answerLine')} ___________________________________________</p>
                      {q.type === 'open_ended' && <p>___________________________________________________</p>}
                      {showKey && q.type === 'fill_blank' && q.accepted_answers && q.accepted_answers.length > 0 && (
                        <p className="text-xs font-bold text-emerald-800">
                          {t('print.keyLabel')} {q.accepted_answers.join(' / ')}
                        </p>
                      )}
                    </div>
                  )}

                  {(showExplanations || q.type === 'slide') && q.explanation && (
                    <Card className="ml-5 border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
                      {q.explanation}
                    </Card>
                  )}
                </li>
              ))}
            </ol>
          </article>
        )}
      </Page>
    </div>
  )
}

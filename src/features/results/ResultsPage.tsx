import { ArrowLeft, Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AppHeader, Button, Card, ErrorNote, Loading, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { teacherClient as db } from '../../lib/supabase'
import { sanitizeFilename } from '../quiz/quizIO'
import { downloadCsv } from './csv'
import { accuracy } from './stats'

interface Result {
  participant_id: string
  score: number
  rank: number
  correct_count: number
  incorrect_count: number
  unanswered_count: number
  participants: { nickname: string }
}

interface QuestionRow {
  id: string
  position: number
  prompt: string
  answers: { is_correct: boolean; participants: { removed_at: string | null } }[]
}

interface Report {
  title: string
  results: Result[]
  questions: QuestionRow[]
}

export function ResultsPage() {
  const { sessionId = '' } = useParams()
  const { t, lang } = useI18n()
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const [session, results, questions] = await Promise.all([
        db.from('game_sessions').select('quiz_title,status').eq('id', sessionId).single(),
        db.from('session_results').select('*,participants(nickname)').eq('session_id', sessionId).order('rank'),
        db.from('session_questions').select('id,position,prompt,answers(is_correct,participants(removed_at))')
          .eq('session_id', sessionId).not('opened_at', 'is', null).order('position'),
      ])
      const failed = session.error ?? results.error ?? questions.error
      if (failed) return setError(errorText(failed, lang))
      if (session.data!.status !== 'finished') return setError(t('results.notFinished'))
      setReport({
        title: session.data!.quiz_title,
        results: results.data as unknown as Result[],
        questions: questions.data as unknown as QuestionRow[],
      })
    })()
  }, [sessionId, lang, t])

  function exportCsv() {
    if (!report) return
    const headers = [
      t('results.colRank'),
      t('results.colName'),
      t('results.colScore'),
      t('results.colCorrect'),
      t('results.colWrong'),
      t('results.colBlank'),
      `${t('results.colAccuracy')} (%)`,
    ]
    const rows = report.results.map((r) => [
      r.rank,
      r.participants.nickname,
      r.score,
      r.correct_count,
      r.incorrect_count,
      r.unanswered_count,
      accuracy(r.correct_count, report.questions.length),
    ])
    downloadCsv(`${sanitizeFilename(report.title)}-results.csv`, headers, rows)
  }

  const avgScore = report && report.results.length > 0
    ? Math.round(report.results.reduce((s, r) => s + r.score, 0) / report.results.length)
    : 0
  const avgAccuracy = report && report.results.length > 0
    ? Math.round(
        report.results.reduce((s, r) => s + accuracy(r.correct_count, report.questions.length), 0) /
          report.results.length,
      )
    : 0

  return (
    <div className="min-h-screen bg-[#F6F7FB]">
      <AppHeader
        showTeacherNav
        action={
          <Button variant="outline" onClick={() => void db.auth.signOut()}>
            {t('nav.signOut')}
          </Button>
        }
      />

      <Page>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backDashboard')}
          </Link>
          <LanguageToggle />
        </div>

        <ErrorNote message={error} />

        {!report ? (
          !error && <Loading />
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500">{t('results.title')}</p>
                <h1 className="text-3xl font-bold tracking-tight text-slate-900">{report.title}</h1>
              </div>
              <Button disabled={report.results.length === 0} onClick={exportCsv}>
                <Download className="h-4 w-4" aria-hidden="true" />
                {t('results.downloadCsv')}
              </Button>
            </div>

            <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-y-0">
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500">{t('results.participants')}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {report.results.length}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500">{t('results.avgScore')}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {avgScore}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500">{t('results.avgAccuracy')}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-indigo-700 tabular-nums">
                  {avgAccuracy}%
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500">{t('results.openedQuestions')}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {report.questions.length}
                </p>
              </div>
            </div>

            <Card className="space-y-3 overflow-x-auto">
              <h2 className="text-lg font-semibold text-slate-900">{t('results.tableTitle')}</h2>
              <table className="w-full min-w-[540px] text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
                    <th className="py-2.5 pr-3">{t('results.colRank')}</th>
                    <th className="py-2.5 pr-3">{t('results.colName')}</th>
                    <th className="py-2.5 pr-3 text-right">{t('results.colScore')}</th>
                    <th className="py-2.5 pr-3 text-right">{t('results.colCorrect')}</th>
                    <th className="py-2.5 pr-3 text-right">{t('results.colWrong')}</th>
                    <th className="py-2.5 pr-3 text-right">{t('results.colBlank')}</th>
                    <th className="py-2.5 text-right">{t('results.colAccuracy')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.results.map((r) => (
                    <tr key={r.participant_id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono text-slate-500">{r.rank}</td>
                      <td className="py-2.5 pr-3 font-medium text-slate-900">{r.participants.nickname}</td>
                      <td className="py-2.5 pr-3 text-right font-mono font-semibold text-indigo-700">{r.score}</td>
                      <td className="py-2.5 pr-3 text-right font-mono text-emerald-700">{r.correct_count}</td>
                      <td className="py-2.5 pr-3 text-right font-mono text-rose-700">{r.incorrect_count}</td>
                      <td className="py-2.5 pr-3 text-right font-mono text-slate-500">{r.unanswered_count}</td>
                      <td className="py-2.5 text-right font-mono text-slate-900">
                        {accuracy(r.correct_count, report.questions.length)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {report.results.length === 0 && (
                <p className="py-6 text-center text-sm text-slate-500">{t('results.noParticipants')}</p>
              )}
            </Card>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-slate-900">{t('results.perQuestion')}</h2>
              <div className="space-y-2.5">
                {report.questions.map((q) => {
                  const correct = q.answers.filter((a) => a.is_correct && !a.participants.removed_at).length
                  const pct = accuracy(correct, report.results.length)
                  return (
                    <Card key={q.id} className="space-y-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-medium text-slate-900">
                          <span className="font-mono text-slate-400 tabular-nums">{q.position}.</span> {q.prompt}
                        </p>
                        <span className="shrink-0 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                          {t('results.correctOf', { c: correct, t: report.results.length })} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full w-full origin-left rounded-full bg-indigo-600 transition-transform duration-300"
                          style={{ transform: `scaleX(${pct / 100})` }}
                        />
                      </div>
                    </Card>
                  )
                })}
              </div>
            </section>
          </div>
        )}
      </Page>
    </div>
  )
}

import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Printer,
  XCircle,
} from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AppHeader, Button, Card, ErrorNote, Loading, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { teacherClient as db } from '../../lib/supabase'
import { ThemeToggle } from '../../lib/theme'
import type { QuestionType } from '../../lib/types'
import { getAvatar } from '../live/avatars'
import { isGradedType } from '../live/grading'
import { TeamLeaderboard } from '../live/Leaderboard'
import { computeTeamLeaderboard, formatTeamName, TEAM_META } from '../live/teams'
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
  participants: { nickname: string; team?: string | null; avatar?: string | null }
}

interface QuestionAnswer {
  participant_id?: string
  option_id?: string | null
  option_ids?: string[] | null
  text_answer?: string | null
  is_correct: boolean
  response_ms?: number
  score?: number
  participants: { removed_at: string | null }
}

interface QuestionRow {
  id: string
  position: number
  type?: QuestionType
  prompt: string
  options?: { id: string; text: string }[]
  correct_option_id?: string | null
  correct_option_ids?: string[]
  accepted_answers?: string[] | null
  explanation?: string | null
  answers: QuestionAnswer[]
}

interface Report {
  title: string
  results: Result[]
  questions: QuestionRow[]
}

const OPTION_BAR_COLORS = [
  { glyph: '▲', bar: 'bg-[#C81E45]', text: 'text-[#C81E45] dark:text-rose-400' },
  { glyph: '◆', bar: 'bg-[#0369A1]', text: 'text-[#0369A1] dark:text-sky-400' },
  { glyph: '●', bar: 'bg-[#B45309]', text: 'text-[#B45309] dark:text-amber-400' },
  { glyph: '■', bar: 'bg-[#047857]', text: 'text-[#047857] dark:text-emerald-400' },
  { glyph: '★', bar: 'bg-[#6D28D9]', text: 'text-[#6D28D9] dark:text-violet-400' },
  { glyph: '✚', bar: 'bg-[#BE185D]', text: 'text-[#BE185D] dark:text-pink-400' },
]

export function ResultsPage() {
  const { sessionId = '' } = useParams()
  const { t, lang } = useI18n()
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const [session, results, questions] = await Promise.all([
        db.from('game_sessions').select('quiz_title,status').eq('id', sessionId).single(),
        db.from('session_results').select('*,participants(nickname,team,avatar)').eq('session_id', sessionId).order('rank'),
        db.from('session_questions')
          .select('id,position,type,prompt,options,correct_option_id,correct_option_ids,accepted_answers,explanation,answers(participant_id,option_id,option_ids,text_answer,is_correct,response_ms,score,participants(removed_at))')
          .eq('session_id', sessionId)
          .not('opened_at', 'is', null)
          .order('position'),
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

  const gradedQuestions = report
    ? report.questions.filter((q) => !q.type || isGradedType(q.type))
    : []

  function exportCsv() {
    if (!report) return
    const hasTeams = report.results.some((r) => r.participants.team)
    const headers = [
      t('results.colRank'),
      t('results.colName'),
      ...(hasTeams ? [t('results.colTeam')] : []),
      t('results.colScore'),
      t('results.colCorrect'),
      t('results.colWrong'),
      t('results.colBlank'),
      `${t('results.colAccuracy')} (%)`,
    ]
    const rows = report.results.map((r) => [
      r.rank,
      r.participants.nickname,
      ...(hasTeams ? [formatTeamName(r.participants.team, lang)] : []),
      r.score,
      r.correct_count,
      r.incorrect_count,
      r.unanswered_count,
      accuracy(r.correct_count, gradedQuestions.length),
    ])
    downloadCsv(`${sanitizeFilename(report.title)}-results.csv`, headers, rows)
  }

  const avgScore = report && report.results.length > 0
    ? Math.round(report.results.reduce((s, r) => s + r.score, 0) / report.results.length)
    : 0
  const avgAccuracy = report && report.results.length > 0
    ? Math.round(
        report.results.reduce((s, r) => s + accuracy(r.correct_count, gradedQuestions.length), 0) /
          report.results.length,
      )
    : 0
  const hasTeams = Boolean(report?.results.some((r) => r.participants.team))
  const teamStandings = report && hasTeams
    ? computeTeamLeaderboard(
        report.results.map((r) => ({
          nickname: r.participants.nickname,
          score: r.score,
          rank: r.rank,
          team: r.participants.team ?? null,
        })),
      )
    : []
  const hasDetailedBreakdown = Boolean(
    report?.questions.some((q) => q.answers.some((a) => a.participant_id)),
  )

  const hardestQuestions = report && report.results.length > 0
    ? gradedQuestions
        .map((q) => {
          const active = q.answers.filter((a) => !a.participants.removed_at)
          const correct = active.filter((a) => a.is_correct).length
          return { q, pct: accuracy(correct, report.results.length) }
        })
        .filter((x) => x.pct < 60)
        .sort((a, b) => a.pct - b.pct)
        .slice(0, 3)
    : []

  const participantName = (pid?: string) =>
    report?.results.find((r) => r.participant_id === pid)?.participants.nickname ?? '—'

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950">
      <div className="print:hidden">
        <AppHeader
          showTeacherNav
          action={
            <Button variant="outline" onClick={() => void db.auth.signOut()}>
              {t('nav.signOut')}
            </Button>
          }
        />
      </div>

      <Page>
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backDashboard')}
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>

        <ErrorNote message={error} />

        {!report ? (
          !error && <Loading />
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('results.title')}</p>
                <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{report.title}</h1>
              </div>
              <div className="flex flex-wrap gap-2 print:hidden">
                <Button variant="outline" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  {t('results.printReport')}
                </Button>
                <Button disabled={report.results.length === 0} onClick={exportCsv}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  {t('results.downloadCsv')}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-4 sm:divide-y-0">
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('results.participants')}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {report.results.length}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('results.avgScore')}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {avgScore}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('results.avgAccuracy')}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">
                  {avgAccuracy}%
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('results.openedQuestions')}</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {report.questions.length}
                </p>
              </div>
            </div>

            {hardestQuestions.length > 0 && (
              <Card className="border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20">
                <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <span>{t('results.hardestTitle')}</span>
                </div>
                <ul className="space-y-1 text-sm text-amber-950 dark:text-amber-100">
                  {hardestQuestions.map(({ q, pct }) => (
                    <li key={q.id} className="flex items-baseline justify-between gap-2">
                      <span className="truncate">
                        <span className="font-mono text-xs text-amber-700 dark:text-amber-400">{q.position}.</span> {q.prompt}
                      </span>
                      <span className="shrink-0 font-mono text-xs font-semibold tabular-nums">{pct}%</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {teamStandings.length > 0 && <TeamLeaderboard rows={teamStandings} />}

            <Card className="space-y-3 overflow-x-auto">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t('results.tableTitle')}</h2>
                {hasDetailedBreakdown && report.results.length > 0 && (
                  <p className="text-xs text-slate-500 print:hidden dark:text-slate-400">{t('results.clickRowHint')}</p>
                )}
              </div>
              <table className="w-full min-w-[540px] text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="py-2.5 pr-3">{t('results.colRank')}</th>
                    <th className="py-2.5 pr-3">{t('results.colName')}</th>
                    {hasTeams && <th className="py-2.5 pr-3">{t('results.colTeam')}</th>}
                    <th className="py-2.5 pr-3 text-right">{t('results.colScore')}</th>
                    <th className="py-2.5 pr-3 text-right">{t('results.colCorrect')}</th>
                    <th className="py-2.5 pr-3 text-right">{t('results.colWrong')}</th>
                    <th className="py-2.5 pr-3 text-right">{t('results.colBlank')}</th>
                    <th className="py-2.5 text-right">{t('results.colAccuracy')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {report.results.map((r) => {
                    const isOpen = expandedId === r.participant_id
                    const teamMeta = r.participants.team ? TEAM_META[r.participants.team] : null
                    const av = getAvatar(r.participants.avatar)
                    const colSpan = hasTeams ? 8 : 7
                    return (
                      <Fragment key={r.participant_id}>
                        <tr
                          onClick={() => hasDetailedBreakdown && setExpandedId(isOpen ? null : r.participant_id)}
                          className={`transition ${
                            hasDetailedBreakdown ? 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          } ${isOpen ? 'bg-indigo-50/50 dark:bg-indigo-950/30' : ''}`}
                        >
                          <td className="py-2.5 pr-3 font-mono text-slate-500 dark:text-slate-400">{r.rank}</td>
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                            <span className="inline-flex items-center gap-1.5">
                              {hasDetailedBreakdown && (
                                isOpen
                                  ? <ChevronDown className="h-4 w-4 shrink-0 text-indigo-700 print:hidden dark:text-indigo-400" aria-hidden="true" />
                                  : <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 print:hidden" aria-hidden="true" />
                              )}
                              {av && (
                                <span aria-hidden="true" className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs ${av.bg}`}>
                                  {av.emoji}
                                </span>
                              )}
                              <span>{r.participants.nickname}</span>
                            </span>
                          </td>
                          {hasTeams && (
                            <td className="py-2.5 pr-3 text-xs font-medium">
                              {teamMeta && r.participants.team ? (
                                <span className={teamMeta.colorClass}>
                                  {teamMeta.shape} {formatTeamName(r.participants.team, lang)}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          )}
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-indigo-700 dark:text-indigo-400">{r.score}</td>
                          <td className="py-2.5 pr-3 text-right font-mono text-emerald-700 dark:text-emerald-400">{r.correct_count}</td>
                          <td className="py-2.5 pr-3 text-right font-mono text-rose-700 dark:text-rose-400">{r.incorrect_count}</td>
                          <td className="py-2.5 pr-3 text-right font-mono text-slate-500 dark:text-slate-400">{r.unanswered_count}</td>
                          <td className="py-2.5 text-right font-mono text-slate-900 dark:text-slate-100">
                            {accuracy(r.correct_count, gradedQuestions.length)}%
                          </td>
                        </tr>
                        {isOpen && hasDetailedBreakdown && (
                          <tr className="bg-slate-50/80 dark:bg-slate-800/40">
                            <td colSpan={colSpan} className="px-4 py-4">
                              <p className="mb-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {t('results.breakdownTitle', { name: r.participants.nickname })}
                              </p>
                              <div className="divide-y divide-slate-200 dark:divide-slate-700">
                                {report.questions.filter((q) => q.type !== 'slide').map((q) => {
                                  const ans = q.answers.find((a) => a.participant_id === r.participant_id)
                                  const qType = q.type ?? 'multiple_choice'
                                  const graded = isGradedType(qType)
                                  let pickedText: string | null = null
                                  if (ans) {
                                    if (qType === 'fill_blank' || qType === 'open_ended') {
                                      pickedText = ans.text_answer ?? null
                                    } else if (qType === 'multi_select') {
                                      const pset = new Set(ans.option_ids ?? [])
                                      pickedText = q.options?.filter((o) => pset.has(o.id)).map((o) => o.text).join(', ') ?? null
                                    } else if (ans.option_id) {
                                      pickedText = q.options?.find((o) => o.id === ans.option_id)?.text ?? '—'
                                    }
                                  }
                                  let correctText: string | null = null
                                  if (qType === 'fill_blank') {
                                    correctText = (q.accepted_answers ?? []).join(' / ') || null
                                  } else if (qType === 'multi_select') {
                                    const cset = new Set(q.correct_option_ids ?? [])
                                    correctText = q.options?.filter((o) => cset.has(o.id)).map((o) => o.text).join(', ') ?? null
                                  } else if (graded && q.correct_option_id) {
                                    correctText = q.options?.find((o) => o.id === q.correct_option_id)?.text ?? '—'
                                  }
                                  const secText = ans?.response_ms !== undefined
                                    ? t('results.responseTime', { s: (ans.response_ms / 1000).toFixed(1) })
                                    : null
                                  return (
                                    <div key={q.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5 text-xs">
                                      <div className="min-w-0 flex-1 space-y-1">
                                        <p className="flex items-start gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                                          {!graded && ans ? (
                                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                                          ) : ans ? (
                                            ans.is_correct ? (
                                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                                            ) : (
                                              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                                            )
                                          ) : (
                                            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                                          )}
                                          <span>
                                            <span className="font-mono text-slate-400 dark:text-slate-500">{q.position}.</span> {q.prompt}
                                          </span>
                                        </p>
                                        <p className="pl-5 text-slate-600 dark:text-slate-400">
                                          {ans ? (
                                            <>
                                              <span className={!graded ? 'text-slate-800 dark:text-slate-200' : ans.is_correct ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'font-medium text-rose-700 dark:text-rose-400'}>
                                                {t('results.yourAnswer')}: {pickedText ?? '—'}
                                              </span>
                                              {graded && !ans.is_correct && correctText && (
                                                <>
                                                  {' · '}
                                                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                                    {t('results.correctAnswer')}: {correctText}
                                                  </span>
                                                </>
                                              )}
                                            </>
                                          ) : (
                                            <>
                                              <span className="font-medium text-amber-700 dark:text-amber-400">{t('results.noAnswer')}</span>
                                              {correctText && (
                                                <>
                                                  {' · '}
                                                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                                    {t('results.correctAnswer')}: {correctText}
                                                  </span>
                                                </>
                                              )}
                                            </>
                                          )}
                                        </p>
                                      </div>
                                      <div className="shrink-0 pl-5 text-right font-mono text-slate-600 tabular-nums dark:text-slate-400">
                                        {graded && <span className="font-semibold text-indigo-700 dark:text-indigo-400">+{ans?.score ?? 0}</span>}
                                        {secText && <span className="ml-2 text-slate-500 dark:text-slate-400">{secText}</span>}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
              {report.results.length === 0 && (
                <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">{t('results.noParticipants')}</p>
              )}
            </Card>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t('results.perQuestion')}</h2>
              <div className="space-y-3">
                {report.questions.map((q) => {
                  const qType = q.type ?? 'multiple_choice'
                  const graded = isGradedType(qType)
                  const activeAnswers = q.answers.filter((a) => !a.participants.removed_at)
                  const correct = activeAnswers.filter((a) => a.is_correct).length
                  const pct = accuracy(correct, report.results.length)
                  const totalResponses = activeAnswers.length
                  const correctSet = new Set(q.correct_option_ids ?? (q.correct_option_id ? [q.correct_option_id] : []))
                  const hasOptions = Boolean(q.options && q.options.length > 0)
                  return (
                    <Card key={q.id} className="break-inside-avoid space-y-3">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          <span className="font-mono text-slate-400 tabular-nums dark:text-slate-500">{q.position}.</span> {q.prompt}
                        </p>
                        <span className="shrink-0 font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                          {qType === 'poll'
                            ? t('results.pollSummary')
                            : qType === 'open_ended'
                              ? t('results.openEndedSummary', { n: activeAnswers.length })
                              : qType === 'slide'
                                ? t('results.slideSummary')
                                : `${t('results.correctOf', { c: correct, t: report.results.length })} (${pct}%)`}
                        </span>
                      </div>
                      {graded && (
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full w-full origin-left rounded-full bg-indigo-600 transition-transform duration-300 dark:bg-indigo-400"
                            style={{ transform: `scaleX(${pct / 100})` }}
                          />
                        </div>
                      )}

                      {hasOptions && q.options && (
                        <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {t('results.distributionTitle')}
                          </p>
                          <div className="space-y-2">
                            {q.options.map((opt, idx) => {
                              const palette = OPTION_BAR_COLORS[idx % OPTION_BAR_COLORS.length]
                              const count = activeAnswers.filter((a) => {
                                const ids = a.option_ids ?? (a.option_id ? [a.option_id] : [])
                                return ids.includes(opt.id)
                              }).length
                              const optPct = totalResponses > 0 ? Math.round((count / totalResponses) * 100) : 0
                              const isCorrect = qType !== 'poll' && correctSet.has(opt.id)
                              return (
                                <div key={opt.id} className="space-y-1 text-xs">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <span className={`font-bold ${palette.text}`} aria-hidden="true">{palette.glyph}</span>
                                      <span className={`truncate ${isCorrect ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-300'}`}>
                                        {opt.text}
                                      </span>
                                      {isCorrect && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
                                    </span>
                                    <span className="shrink-0 font-mono text-slate-600 tabular-nums dark:text-slate-400">
                                      {count} ({optPct}%)
                                    </span>
                                  </div>
                                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    <div
                                      className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${isCorrect ? 'bg-emerald-600 dark:bg-emerald-400' : palette.bar}`}
                                      style={{ transform: `scaleX(${totalResponses > 0 ? count / totalResponses : 0})` }}
                                    />
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )}

                      {(qType === 'fill_blank' || qType === 'open_ended') && (
                        <div className="space-y-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                          {qType === 'fill_blank' && q.accepted_answers && q.accepted_answers.length > 0 && (
                            <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {t('results.acceptedLabel')}: {q.accepted_answers.join(' / ')}
                            </p>
                          )}
                          <p className="font-medium text-slate-500 dark:text-slate-400">{t('results.textResponsesList')}</p>
                          {activeAnswers.filter((a) => a.text_answer).length === 0 ? (
                            <p className="text-slate-400">{t('host.noTextResponses')}</p>
                          ) : (
                            <ul className="flex flex-wrap gap-2">
                              {activeAnswers.filter((a) => a.text_answer).map((a, idx) => (
                                <li
                                  key={idx}
                                  className={`rounded-md border px-2.5 py-1 ${
                                    qType === 'fill_blank'
                                      ? a.is_correct
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                                        : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                                      : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  <span className="font-medium">{participantName(a.participant_id)}:</span> {a.text_answer}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {q.explanation && (
                        <p className="border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          {q.explanation}
                        </p>
                      )}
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

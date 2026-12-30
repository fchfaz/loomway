import {
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FastForward,
  Lock,
  Play,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ReadAloudButton } from '../../../components/ReadAloudButton'
import { Button, buttonClass, Card, ErrorNote, Loading, Page } from '../../../components/ui'
import { errorCode, errorText } from '../../../lib/errors'
import { LanguageToggle, useI18n } from '../../../lib/i18n'
import { getSavedSoundEnabled, playCue, saveSoundEnabled } from '../../../lib/sound'
import { teacherClient as db } from '../../../lib/supabase'
import { ThemeToggle } from '../../../lib/theme'
import { getAvatar } from '../avatars'
import { isSafeImageUrl } from '../grading'
import { Leaderboard, TeamLeaderboard } from '../Leaderboard'
import { OptionGrid } from '../OptionGrid'
import { Podium } from '../Podium'
import { QrJoinCard } from '../QrJoinCard'
import { formatTeamName, TEAM_META } from '../teams'
import { TimerBar } from '../TimerBar'
import { useCountdown, useLiveSession } from '../useLiveSession'

const AUTO_KEY = 'loomway-auto-advance'
const AUTO_REVEAL_SECONDS = 5

function readAutoAdvance(): boolean {
  try {
    return window.localStorage.getItem(AUTO_KEY) !== '0'
  } catch {
    return true
  }
}

export function HostPage() {
  const { sessionId = '' } = useParams()
  const { t, lang } = useI18n()
  const { snapshot, error, refetch } = useLiveSession(db, sessionId, true)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(getSavedSoundEnabled)
  const [autoAdvance, setAutoAdvance] = useState<boolean>(readAutoAdvance)
  const [autoCountdown, setAutoCountdown] = useState<number | null>(null)
  const [copiedLink, setCopiedLink] = useState(false)

  const prevStatusRef = useRef<string | null>(null)
  const prevQuestionOpenedRef = useRef<string | null>(null)
  const lastTickSecRef = useRef<number | null>(null)
  const advancingQuestionIdRef = useRef<string | null>(null)

  const s = snapshot?.state
  const opening = useCountdown(snapshot, s?.opens_at)
  const left = useCountdown(snapshot, s?.closes_at)

  const call = useCallback(async (fn: string, args: Record<string, unknown>) => {
    setBusy(true); setActionError(null)
    const { error } = await db.rpc(fn, args)
    if (error && errorCode(error) !== 'stale_state') setActionError(errorText(error, lang))
    await refetch()
    setBusy(false)
  }, [refetch, lang])

  const version = s?.version
  const advance = useCallback(
    (action: string) => call('advance_session', { p_session_id: sessionId, p_expected_version: version, p_action: action }),
    [call, sessionId, version],
  )

  const toggleSound = () => {
    const next = !soundEnabled
    setSoundEnabled(next)
    saveSoundEnabled(next)
  }

  const toggleAutoAdvance = () => {
    const next = !autoAdvance
    setAutoAdvance(next)
    try { window.localStorage.setItem(AUTO_KEY, next ? '1' : '0') } catch { /* ignore */ }
  }

  const shareUrl = s ? `${window.location.origin}/join?pin=${s.pin}` : ''
  const classroomShareUrl = s
    ? `https://classroom.google.com/share?url=${encodeURIComponent(shareUrl)}&title=${encodeURIComponent(s.title)}`
    : ''

  const copyShareLink = async () => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopiedLink(true)
      window.setTimeout(() => setCopiedLink(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  useEffect(() => {
    if (!s || !soundEnabled) return
    const prevStatus = prevStatusRef.current
    if (s.status === 'question' && s.question && prevQuestionOpenedRef.current !== s.question.id) {
      prevQuestionOpenedRef.current = s.question.id
      playCue('open')
    } else if (prevStatus === 'question' && s.status === 'reveal') {
      playCue('reveal')
    } else if (prevStatus !== 'finished' && s.status === 'finished' && prevStatus !== null) {
      playCue('finish')
    }
    prevStatusRef.current = s.status
  }, [s, soundEnabled])

  useEffect(() => {
    if (!soundEnabled || s?.status !== 'question' || s.question?.type === 'slide' || (opening && opening > 0) || left === null) {
      lastTickSecRef.current = null
      return
    }
    const sec = Math.ceil(left / 1000)
    if (sec >= 1 && sec <= 3 && sec !== lastTickSecRef.current) {
      lastTickSecRef.current = sec
      playCue('tick')
    }
  }, [soundEnabled, s?.status, s?.question?.type, opening, left])

  const status = s?.status
  const isSelfPaced = s?.mode === 'self_paced' || s?.mode === 'test'
  const isTestMode = s?.mode === 'test'
  const currentType = s?.question?.type

  useEffect(() => {
    if (isSelfPaced || currentType === 'slide' || status !== 'question' || left === null || left > 0) return
    const timer = window.setTimeout(() => void advance('close'), 1100)
    return () => window.clearTimeout(timer)
  }, [isSelfPaced, currentType, status, left === 0, advance]) // eslint-disable-line react-hooks/exhaustive-deps

  const peopleCount = s?.participants?.length ?? 0
  const answeredCount = s?.answered_count ?? 0
  const currentQuestionId = s?.question?.id ?? null
  useEffect(() => {
    if (isSelfPaced || currentType === 'slide' || !autoAdvance || status !== 'question' || !currentQuestionId || peopleCount === 0 || version === undefined) return
    if (answeredCount < peopleCount) return
    if (advancingQuestionIdRef.current === currentQuestionId) return

    const timer = window.setTimeout(() => {
      if (advancingQuestionIdRef.current === currentQuestionId) return
      advancingQuestionIdRef.current = currentQuestionId
      void (async () => {
        setBusy(true)
        setActionError(null)
        const closeRes = await db.rpc('advance_session', {
          p_session_id: sessionId,
          p_expected_version: version,
          p_action: 'close',
        })
        if (!closeRes.error) {
          const nextRes = await db.rpc('advance_session', {
            p_session_id: sessionId,
            p_expected_version: version + 1,
            p_action: 'next',
          })
          if (nextRes.error && errorCode(nextRes.error) !== 'stale_state') {
            setActionError(errorText(nextRes.error, lang))
          }
        } else if (errorCode(closeRes.error) !== 'stale_state') {
          setActionError(errorText(closeRes.error, lang))
        }
        await refetch()
        setBusy(false)
      })()
    }, 300)
    return () => window.clearTimeout(timer)
  }, [isSelfPaced, currentType, autoAdvance, status, currentQuestionId, peopleCount, answeredCount, version, sessionId, lang, refetch])

  useEffect(() => {
    if (isSelfPaced || !autoAdvance || status !== 'reveal') {
      setAutoCountdown(null)
      return
    }
    let remaining = AUTO_REVEAL_SECONDS
    setAutoCountdown(remaining)
    const interval = window.setInterval(() => {
      remaining -= 1
      if (remaining <= 0) {
        window.clearInterval(interval)
        setAutoCountdown(null)
        void advance('next')
      } else {
        setAutoCountdown(remaining)
      }
    }, 1000)
    return () => window.clearInterval(interval)
  }, [isSelfPaced, autoAdvance, status, version, advance])

  if (!s) {
    return (
      <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950">
        <Page>
          <ErrorNote message={error} />
          {!error && <Loading />}
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-400">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backDashboard')}
          </Link>
        </Page>
      </div>
    )
  }

  const people = s.participants ?? []
  const joinOpen = s.status !== 'finished'
  const totalMs = s.opens_at && s.closes_at ? Math.max(1000, Date.parse(s.closes_at) - Date.parse(s.opens_at)) : 20000
  const metaLabels = [
    s.mode === 'self_paced' ? t('host.selfPacedBadge') : s.mode === 'test' ? t('host.testModeBadge') : null,
    s.team_mode ? t('host.teamModeBadge') : null,
    s.deadline_at
      ? t('host.deadlineLabel', { time: new Date(s.deadline_at).toLocaleString(lang === 'en' ? 'en-US' : 'id-ID') })
      : null,
  ].filter(Boolean)

  // Classroom pulse percentage on reveal for MC/TF
  const pulsePct = (() => {
    if (s.status !== 'reveal' || !s.question || !s.distribution) return null
    if (s.question.type === 'poll' || s.question.type === 'open_ended' || s.question.type === 'slide') return null
    if (s.question.type === 'fill_blank') {
      const list = s.text_responses ?? []
      if (list.length === 0) return null
      return Math.round((list.filter((r) => r.is_correct).length / list.length) * 100)
    }
    if (s.question.type === 'multiple_choice' || s.question.type === 'true_false') {
      const totalVotes = Object.values(s.distribution).reduce((a, b) => a + b, 0)
      if (totalVotes === 0 || !s.question.correct_option_id) return null
      const rightVotes = s.distribution[s.question.correct_option_id] ?? 0
      return Math.round((rightVotes / totalVotes) * 100)
    }
    return null
  })()

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950">
      <div className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-400 dark:hover:text-white">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t('nav.dashboard')}
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-slate-900 dark:text-slate-100">{s.title}</h1>
              {metaLabels.length > 0 && (
                <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                  {metaLabels.join(' · ')}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {joinOpen && (
              <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums whitespace-nowrap shrink-0 dark:text-indigo-400">
                {t('host.pinLabel')}: {s.pin}
              </span>
            )}
            <Button variant="outline" onClick={toggleSound} aria-pressed={soundEnabled}>
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span className="hidden sm:inline">{soundEnabled ? t('host.soundOn') : t('host.soundOff')}</span>
            </Button>
            {!isSelfPaced && (
              <Button variant={autoAdvance ? 'primary' : 'outline'} onClick={toggleAutoAdvance} aria-pressed={autoAdvance}>
                <FastForward className="h-4 w-4" />
                <span className="hidden sm:inline">{autoAdvance ? t('host.autoAdvanceOn') : t('host.autoAdvanceOff')}</span>
              </Button>
            )}
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>
      </div>

      <Page>
        <ErrorNote message={actionError ?? error} />

        {s.status === 'waiting' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <QrJoinCard pin={s.pin} />
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => void copyShareLink()}>
                  {copiedLink ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                  {copiedLink ? t('nav.copied') : t('host.copyShareLink')}
                </Button>
                <a
                  href={classroomShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass('outline')}
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  {t('host.shareClassroom')}
                </a>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  className="px-6 py-3 text-base"
                  disabled={busy || people.length === 0}
                  onClick={() => void advance('start')}
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  {t('host.start')}
                </Button>
                <Button variant="danger" disabled={busy} onClick={() => void advance('finish')}>
                  {t('host.cancelSession')}
                </Button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <Card className="h-full space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                    {t('host.participants', { n: people.length })}
                  </h2>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void call('set_lock', { p_session_id: sessionId, p_locked: !s.locked })}
                  >
                    {s.locked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                    {s.locked ? t('host.unlockLobby') : t('host.lockLobby')}
                  </Button>
                </div>
                {people.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('host.waitingParticipants')}</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {people.map((p) => {
                      const teamMeta = p.team ? TEAM_META[p.team] : null
                      const av = getAvatar(p.avatar)
                      return (
                        <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                          <span className="flex min-w-0 items-center gap-2">
                            {av && (
                              <span aria-hidden="true" className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${av.bg}`}>
                                {av.emoji}
                              </span>
                            )}
                            <span className="truncate font-medium text-slate-900 dark:text-slate-100">{p.nickname}</span>
                            {teamMeta && p.team && (
                              <span className={`shrink-0 text-xs font-medium ${teamMeta.colorClass}`}>
                                {teamMeta.shape} {formatTeamName(p.team, lang)}
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            className="rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                            aria-label={t('host.removeParticipant', { name: p.nickname })}
                            onClick={() =>
                              window.confirm(t('host.confirmRemove', { name: p.nickname })) &&
                              void call('remove_participant', { p_participant_id: p.id })
                            }
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        )}

        {isSelfPaced && s.status === 'question' && (
          <div className="space-y-5">
            <Card className="space-y-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {isTestMode ? t('host.testModeBadge') : t('host.selfPacedBadge')}
                  </h2>
                  <p className="text-sm text-slate-500 tabular-nums dark:text-slate-400">
                    {t('host.selfPacedProgress', { done: answeredCount, total: people.length })}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => void copyShareLink()}>
                    {copiedLink ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                    {copiedLink ? t('nav.copied') : t('host.copyShareLink')}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() => window.confirm(t('host.confirmEnd')) && void advance('finish')}
                  >
                    {t('host.finishSelfPaced')}
                  </Button>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {people.map((p) => {
                  const totalQ = p.total_questions ?? s.total
                  const doneQ = p.answered_total ?? 0
                  const ratio = totalQ > 0 ? Math.min(1, doneQ / totalQ) : 0
                  const teamMeta = p.team ? TEAM_META[p.team] : null
                  const av = getAvatar(p.avatar)
                  return (
                    <div key={p.id} className="space-y-1.5 py-3">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          {av && (
                            <span aria-hidden="true" className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${av.bg}`}>
                              {av.emoji}
                            </span>
                          )}
                          <span className="truncate font-medium text-slate-900 dark:text-slate-100">{p.nickname}</span>
                          {teamMeta && p.team && (
                            <span className={`shrink-0 text-xs font-medium ${teamMeta.colorClass}`}>
                              {teamMeta.shape} {formatTeamName(p.team, lang)}
                            </span>
                          )}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-xs font-medium text-slate-600 tabular-nums dark:text-slate-400">
                          {p.finished ? (
                            <>
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                              <span className="text-emerald-700 dark:text-emerald-400">{t('host.selfPacedStudentDone')}</span>
                            </>
                          ) : (
                            t('host.selfPacedStudentCount', { a: doneQ, t: totalQ })
                          )}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full w-full origin-left rounded-full transition-transform duration-300 ${
                            p.finished ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-indigo-600 dark:bg-indigo-400'
                          }`}
                          style={{ transform: `scaleX(${ratio})` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>

            {s.team_leaderboard && s.team_leaderboard.length > 0 && <TeamLeaderboard rows={s.team_leaderboard} />}
            {s.leaderboard && s.leaderboard.length > 0 && <Leaderboard rows={s.leaderboard} />}
          </div>
        )}

        {!isSelfPaced && (s.status === 'question' || s.status === 'reveal') && (
          <div className="space-y-5">
            <Card className="space-y-5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-500 tabular-nums dark:text-slate-400">
                <span>{t('host.questionProgress', { pos: s.position, total: s.total })}</span>
                <div className="flex flex-wrap items-center gap-2">
                  {pulsePct !== null && (
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      pulsePct >= 70
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : pulsePct >= 40
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}>
                      {t('host.classroomPulse', { pct: pulsePct })}
                    </span>
                  )}
                  {s.question && <ReadAloudButton text={s.question.prompt} compact />}
                  <span>{t('host.answeredCount', { answered: answeredCount, total: people.length })}</span>
                </div>
              </div>

              {s.status === 'question' && s.question?.type !== 'slide' && (
                opening && opening > 0 ? (
                  <div className="rounded-xl bg-slate-50 py-8 text-center dark:bg-slate-800/60">
                    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{t('host.getReady')}</p>
                    <p className="mt-1 font-mono text-6xl font-bold text-indigo-700 tabular-nums dark:text-indigo-400">
                      {Math.ceil(opening / 1000)}
                    </p>
                  </div>
                ) : (
                  <TimerBar remainingMs={left} totalMs={totalMs} hurryText={t('host.hurry')} />
                )
              )}

              {s.question && (
                <div className="animate-fade-in-up space-y-5">
                  {isSafeImageUrl(s.question.image_url) && (
                    <img src={s.question.image_url!} alt="" className="mx-auto max-h-60 rounded-xl object-contain" />
                  )}
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{s.question.prompt}</h2>

                  {s.question.type === 'slide' && s.question.explanation && (
                    <div className="rounded-xl bg-indigo-50/70 p-4 text-base leading-relaxed text-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-100">
                      {s.question.explanation}
                    </div>
                  )}

                  {s.question.options.length > 0 && (
                    <>
                      {s.status === 'reveal' && s.question.type === 'poll' && (
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('host.pollNoKey')}</p>
                      )}
                      <OptionGrid
                        options={s.question.options}
                        correct={s.question.type === 'multi_select' || s.question.type === 'poll' ? null : s.question.correct_option_id}
                        correctIds={s.question.type === 'multi_select' ? (s.question.correct_option_ids ?? undefined) : undefined}
                        counts={s.distribution}
                      />
                    </>
                  )}

                  {s.status === 'reveal' && (s.question.type === 'fill_blank' || s.question.type === 'open_ended') && (
                    <div className="space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/50">
                      {s.question.type === 'fill_blank' && s.question.accepted_answers && (
                        <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                          {t('results.acceptedLabel')}: {s.question.accepted_answers.join(' / ')}
                        </p>
                      )}
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {t('host.textResponses', { n: (s.text_responses ?? []).length })}
                      </p>
                      {(s.text_responses ?? []).length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{t('host.noTextResponses')}</p>
                      ) : (
                        <ul className="flex flex-wrap gap-2">
                          {(s.text_responses ?? []).map((resp, i) => (
                            <li
                              key={i}
                              className={`rounded-lg border px-3 py-1.5 text-sm ${
                                s.question!.type === 'fill_blank'
                                  ? resp.is_correct
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                                    : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                                  : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                              }`}
                            >
                              <span className="font-medium">{resp.nickname}:</span> {resp.text}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {s.status === 'reveal' && s.question.type !== 'slide' && s.question.explanation && (
                    <div className="rounded-lg bg-indigo-50/70 px-4 py-3 text-sm text-indigo-950 dark:bg-indigo-950/40 dark:text-indigo-200">
                      <span className="font-semibold">{t('play.explanationTitle')}: </span>
                      {s.question.explanation}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                {s.status === 'question' ? (
                  <Button disabled={busy} onClick={() => void advance('close')}>
                    {s.question?.type === 'slide' ? t('host.slideContinue') : t('host.closeQuestion')}
                  </Button>
                ) : (
                  <Button disabled={busy} onClick={() => void advance('next')}>
                    {s.position < s.total ? t('host.nextQuestion') : t('host.finish')}
                  </Button>
                )}
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() => window.confirm(t('host.confirmEnd')) && void advance('finish')}
                >
                  {t('host.endNow')}
                </Button>
                {autoCountdown !== null && (
                  <span className="ml-auto text-sm font-medium text-indigo-700 tabular-nums dark:text-indigo-400">
                    {t('host.autoAdvanceIn', { n: autoCountdown })}
                  </span>
                )}
              </div>
            </Card>

            {s.team_leaderboard && s.team_leaderboard.length > 0 && <TeamLeaderboard rows={s.team_leaderboard} />}
            {s.leaderboard && s.leaderboard.length > 0 && <Leaderboard rows={s.leaderboard} />}
          </div>
        )}

        {s.status === 'finished' && (
          <div className="animate-fade-in-up space-y-6">
            {s.leaderboard && s.leaderboard.length > 0 && <Podium rows={s.leaderboard} />}
            <div className="flex flex-wrap justify-center gap-3">
              <Link to={`/results/${sessionId}`} className={buttonClass('primary')}>
                <BarChart3 className="h-4 w-4" aria-hidden="true" />
                {t('host.viewReport')}
              </Link>
              <Link to="/" className={buttonClass('outline')}>
                {t('nav.backDashboard')}
              </Link>
            </div>
            {s.team_leaderboard && s.team_leaderboard.length > 0 && <TeamLeaderboard rows={s.team_leaderboard} />}
            {s.leaderboard && s.leaderboard.length > 0 && <Leaderboard rows={s.leaderboard} />}
          </div>
        )}
      </Page>
    </div>
  )
}

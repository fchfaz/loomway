import { ArrowLeft, BarChart3, FastForward, Lock, Play, Unlock, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, buttonClass, Card, ErrorNote, Loading, Page } from '../../../components/ui'
import { errorCode, errorText } from '../../../lib/errors'
import { LanguageToggle, useI18n } from '../../../lib/i18n'
import { getSavedSoundEnabled, playCue, saveSoundEnabled } from '../../../lib/sound'
import { teacherClient as db } from '../../../lib/supabase'
import { Leaderboard } from '../Leaderboard'
import { OptionGrid } from '../OptionGrid'
import { Podium } from '../Podium'
import { QrJoinCard } from '../QrJoinCard'
import { TimerBar } from '../TimerBar'
import { useCountdown, useLiveSession } from '../useLiveSession'

const AUTO_KEY = 'loomway-auto-advance'
const AUTO_REVEAL_SECONDS = 5

function readAutoAdvance(): boolean {
  try {
    return window.localStorage.getItem(AUTO_KEY) === '1'
  } catch {
    return false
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

  const prevStatusRef = useRef<string | null>(null)
  const prevQuestionOpenedRef = useRef<string | null>(null)
  const lastTickSecRef = useRef<number | null>(null)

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

  // Play classroom audio cues on state transitions and final 3 seconds.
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
    if (!soundEnabled || s?.status !== 'question' || (opening && opening > 0) || left === null) {
      lastTickSecRef.current = null
      return
    }
    const sec = Math.ceil(left / 1000)
    if (sec >= 1 && sec <= 3 && sec !== lastTickSecRef.current) {
      lastTickSecRef.current = sec
      playCue('tick')
    }
  }, [soundEnabled, s?.status, opening, left])

  // Auto-close after timer ends (+1s network tolerance matching server).
  const status = s?.status
  useEffect(() => {
    if (status !== 'question' || left === null || left > 0) return
    const timer = window.setTimeout(() => void advance('close'), 1100)
    return () => window.clearTimeout(timer)
  }, [status, left === 0, advance]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-close early when every active participant has answered (if auto-advance is enabled).
  const peopleCount = s?.participants?.length ?? 0
  const answeredCount = s?.answered_count ?? 0
  useEffect(() => {
    if (!autoAdvance || status !== 'question' || !s?.question || peopleCount === 0) return
    if (answeredCount < peopleCount) return
    const timer = window.setTimeout(() => void advance('close'), 800)
    return () => window.clearTimeout(timer)
  }, [autoAdvance, status, s?.question, peopleCount, answeredCount, advance])

  // Auto-advance from reveal to next question/finish after 5 seconds when enabled.
  useEffect(() => {
    if (!autoAdvance || status !== 'reveal') {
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
  }, [autoAdvance, status, version, advance])

  if (!s) {
    return (
      <div className="min-h-screen bg-[#F6F7FB]">
        <Page>
          <ErrorNote message={error} />
          {!error && <Loading />}
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-700 hover:underline">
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

  return (
    <div className="min-h-screen bg-[#F6F7FB]">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t('nav.dashboard')}
            </Link>
            <h1 className="truncate text-lg font-bold text-slate-900">{s.title}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {joinOpen && (
              <span className="font-mono text-sm font-semibold text-indigo-700 tabular-nums whitespace-nowrap shrink-0">
                {t('host.pinLabel')}: {s.pin}
              </span>
            )}
            <Button variant="outline" onClick={toggleSound} aria-pressed={soundEnabled}>
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              <span className="hidden sm:inline">{soundEnabled ? t('host.soundOn') : t('host.soundOff')}</span>
            </Button>
            <Button variant={autoAdvance ? 'primary' : 'outline'} onClick={toggleAutoAdvance} aria-pressed={autoAdvance}>
              <FastForward className="h-4 w-4" />
              <span className="hidden sm:inline">{autoAdvance ? t('host.autoAdvanceOn') : t('host.autoAdvanceOff')}</span>
            </Button>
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
                  <h2 className="text-base font-semibold text-slate-900 tabular-nums">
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
                  <p className="py-8 text-center text-sm text-slate-500">{t('host.waitingParticipants')}</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {people.map((p) => (
                      <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                        <span className="truncate font-medium text-slate-900">{p.nickname}</span>
                        <button
                          type="button"
                          className="rounded-md p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-700"
                          aria-label={t('host.removeParticipant', { name: p.nickname })}
                          onClick={() =>
                            window.confirm(t('host.confirmRemove', { name: p.nickname })) &&
                            void call('remove_participant', { p_participant_id: p.id })
                          }
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        )}

        {(s.status === 'question' || s.status === 'reveal') && (
          <div className="space-y-5">
            <Card className="space-y-5 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-slate-500 tabular-nums">
                <span>{t('host.questionProgress', { pos: s.position, total: s.total })}</span>
                <span>{t('host.answeredCount', { answered: answeredCount, total: people.length })}</span>
              </div>

              {s.status === 'question' && (
                opening && opening > 0 ? (
                  <div className="rounded-xl bg-slate-50 py-8 text-center">
                    <p className="text-sm font-medium text-slate-500">{t('host.getReady')}</p>
                    <p className="mt-1 font-mono text-6xl font-bold text-indigo-700 tabular-nums">
                      {Math.ceil(opening / 1000)}
                    </p>
                  </div>
                ) : (
                  <TimerBar remainingMs={left} totalMs={totalMs} hurryText={t('host.hurry')} />
                )
              )}

              {s.question && (
                <div className="animate-fade-in-up space-y-5">
                  <h2 className="text-2xl font-bold text-slate-900 sm:text-3xl">{s.question.prompt}</h2>
                  <OptionGrid
                    options={s.question.options}
                    correct={s.question.correct_option_id}
                    counts={s.distribution}
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                {s.status === 'question' ? (
                  <Button disabled={busy} onClick={() => void advance('close')}>
                    {t('host.closeQuestion')}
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
                  <span className="ml-auto text-sm font-medium text-indigo-700 tabular-nums">
                    {t('host.autoAdvanceIn', { n: autoCountdown })}
                  </span>
                )}
              </div>
            </Card>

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
            {s.leaderboard && s.leaderboard.length > 0 && <Leaderboard rows={s.leaderboard} />}
          </div>
        )}
      </Page>
    </div>
  )
}

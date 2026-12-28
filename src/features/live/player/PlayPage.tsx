import { CheckCircle2, Clock, Flame, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { buttonClass, Card, ErrorNote, Loading, Page } from '../../../components/ui'
import { errorText } from '../../../lib/errors'
import { LanguageToggle, useI18n } from '../../../lib/i18n'
import { getSavedSoundEnabled, playCue } from '../../../lib/sound'
import { playerClient as db } from '../../../lib/supabase'
import { Leaderboard } from '../Leaderboard'
import { OptionGrid } from '../OptionGrid'
import { Podium } from '../Podium'
import { TimerBar } from '../TimerBar'
import { useCountdown, useLiveSession } from '../useLiveSession'

export function PlayPage() {
  const { sessionId = '' } = useParams()
  const { t, lang } = useI18n()
  const { snapshot, error, removed, refetch } = useLiveSession(db, sessionId, false)
  const [picked, setPicked] = useState<string | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)
  const s = snapshot?.state
  const opening = useCountdown(snapshot, s?.opens_at)
  const left = useCountdown(snapshot, s?.closes_at)
  useEffect(() => { setPicked(null); setSendError(null) }, [s?.position])

  async function answer(questionId: string, optionId: string) {
    setPicked(optionId); setSendError(null)
    if (getSavedSoundEnabled()) playCue('submit')
    const { error } = await db.rpc('submit_answer', { p_session_question_id: questionId, p_option_id: optionId })
    if (error) { setSendError(errorText(error, lang)); setPicked(null) }
    await refetch()
  }

  if (removed) {
    return (
      <div className="min-h-screen bg-[#F6F7FB]">
        <Page narrow>
          <ErrorNote message={t('play.removed')} />
          <Link to="/join" className={buttonClass('outline')}>{t('play.backJoin')}</Link>
        </Page>
      </div>
    )
  }

  if (!s) {
    return (
      <div className="min-h-screen bg-[#F6F7FB]">
        <Page narrow>
          <ErrorNote message={error} />
          {!error && <Loading />}
          <Link to="/join" className="text-sm font-medium text-indigo-700 hover:underline">{t('play.backJoin')}</Link>
        </Page>
      </div>
    )
  }

  const me = s.me
  const chosen = me?.answer_option_id ?? picked
  const totalMs = s.opens_at && s.closes_at ? Math.max(1000, Date.parse(s.closes_at) - Date.parse(s.opens_at)) : 20000

  return (
    <div className="min-h-screen bg-[#F6F7FB]">
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{me?.nickname}</p>
            {s.position > 0 && (
              <p className="text-xs text-slate-500 tabular-nums">
                {t('play.questionProgress', { pos: s.position, total: s.total })}
              </p>
            )}
          </div>
          <LanguageToggle />
        </div>
      </div>

      <Page narrow>
        <ErrorNote message={sendError ?? error} />

        {s.status === 'waiting' && (
          <Card className="animate-fade-in-up space-y-2 py-10 text-center">
            <h1 className="text-2xl font-bold text-slate-900">{t('play.waitingTitle')}</h1>
            <p className="text-sm text-slate-600">{t('play.waitingDesc')}</p>
          </Card>
        )}

        {s.status === 'question' && (
          <div className="space-y-5">
            {opening && opening > 0 ? (
              <Card className="py-10 text-center">
                <p className="text-sm font-medium text-slate-500">{t('play.getReady')}</p>
                <p className="mt-1 font-mono text-6xl font-bold text-indigo-700 tabular-nums">
                  {Math.ceil(opening / 1000)}
                </p>
              </Card>
            ) : (
              <TimerBar
                remainingMs={left}
                totalMs={totalMs}
                hurryText={t('host.hurry')}
              />
            )}

            {s.question && (
              <div className="animate-fade-in-up space-y-4">
                <Card>
                  <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">{s.question.prompt}</h1>
                </Card>
                <OptionGrid
                  options={s.question.options}
                  selected={chosen}
                  disabled={Boolean(chosen) || left === 0}
                  onPick={(id) => void answer(s.question!.id, id)}
                />
                {chosen && (
                  <p className="rounded-lg bg-slate-100 px-4 py-2.5 text-center text-sm font-medium text-slate-700">
                    {t('play.sent')}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {s.status === 'reveal' && (
          <div className="animate-fade-in-up space-y-5">
            <Card className="space-y-2 py-6 text-center">
              <div className="mx-auto flex justify-center">
                {me?.is_correct ? (
                  <CheckCircle2 className="h-10 w-10 text-emerald-600" aria-hidden="true" />
                ) : chosen ? (
                  <XCircle className="h-10 w-10 text-rose-600" aria-hidden="true" />
                ) : (
                  <Clock className="h-10 w-10 text-amber-600" aria-hidden="true" />
                )}
              </div>
              <p className="text-2xl font-bold text-slate-900">
                {me?.is_correct
                  ? t('play.correct')
                  : chosen
                    ? t('play.wrong')
                    : t('play.unanswered')}
              </p>
              <p className="text-sm font-medium text-slate-600 tabular-nums">
                {t('play.pointsGained', { n: me?.gained ?? 0 })} ·{' '}
                {t('play.totalScore', { n: me?.score ?? 0 })} ·{' '}
                {t('play.rankLabel', { n: me?.rank ?? '-' })}
              </p>
              {me?.is_correct && me.streak !== undefined && me.streak >= 2 && (
                <p className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-amber-700 tabular-nums">
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  <span>{t('streak.badge', { n: me.streak })}</span>
                  {me.streak_bonus ? (
                    <span>· {t('streak.bonus', { n: me.streak_bonus })}</span>
                  ) : null}
                </p>
              )}
            </Card>
            {s.question && (
              <div className="space-y-3">
                <h1 className="text-lg font-semibold text-slate-900">{s.question.prompt}</h1>
                <OptionGrid
                  options={s.question.options}
                  selected={chosen}
                  correct={s.question.correct_option_id}
                />
              </div>
            )}
          </div>
        )}

        {s.status === 'finished' && (
          <div className="animate-fade-in-up space-y-5">
            <Card className="space-y-1.5 py-6 text-center">
              <p className="text-sm font-medium text-slate-500">{me?.nickname}</p>
              <p className="text-3xl font-bold text-indigo-700 tabular-nums">
                {t('play.rankLabel', { n: me?.rank ?? '-' })}
              </p>
              <p className="text-sm text-slate-600 tabular-nums">
                {t('podium.points', { n: me?.score ?? 0 })} ·{' '}
                {t('play.finishedCorrect', { n: me?.correct_count ?? 0 })}
              </p>
            </Card>
            {s.leaderboard && s.leaderboard.length > 0 && <Podium rows={s.leaderboard} />}
            <Link to="/join" className={`${buttonClass('outline')} w-full`}>
              {t('play.joinAnother')}
            </Link>
          </div>
        )}

        {(s.status === 'reveal' || s.status === 'finished') && s.leaderboard && s.leaderboard.length > 0 && (
          <Leaderboard rows={s.leaderboard} />
        )}
      </Page>
    </div>
  )
}

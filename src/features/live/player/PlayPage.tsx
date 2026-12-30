import {
  Accessibility,
  CheckCircle2,
  Clock,
  Flame,
  Sparkles,
  XCircle,
  Zap,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ReadAloudButton } from '../../../components/ReadAloudButton'
import { Button, buttonClass, Card, ClassroomBackdrop, ErrorNote, Input, Loading, Page } from '../../../components/ui'
import { useAccessibility } from '../../../lib/accessibility'
import { errorCode, errorText } from '../../../lib/errors'
import { LanguageToggle, useI18n } from '../../../lib/i18n'
import { getSavedSoundEnabled, playCue } from '../../../lib/sound'
import { playerClient as db } from '../../../lib/supabase'
import { ThemeToggle } from '../../../lib/theme'
import { getAvatar } from '../avatars'
import { isSafeImageUrl } from '../grading'
import { Leaderboard, TeamLeaderboard } from '../Leaderboard'
import { OptionGrid } from '../OptionGrid'
import { Podium } from '../Podium'
import { formatTeamName, TEAM_META } from '../teams'
import { TimerBar } from '../TimerBar'
import { useCountdown, useLiveSession } from '../useLiveSession'

const REACTIONS = ['👍', '🔥', '😮', '🎉']

export function PlayPage() {
  const { sessionId = '' } = useParams()
  const { t, lang } = useI18n()
  const { prefs, setPrefs, contentClassName } = useAccessibility()
  const { snapshot, error, removed, refetch, sendReaction } = useLiveSession(db, sessionId, false)

  const [picked, setPicked] = useState<string | null>(null)
  const [pickedIds, setPickedIds] = useState<string[]>([])
  const [textInput, setTextInput] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [showA11y, setShowA11y] = useState(false)
  const [reviewFilter, setReviewFilter] = useState<'all' | 'missed'>('all')
  const [lastReaction, setLastReaction] = useState<string | null>(null)
  const lastReactionAtRef = useRef(0)
  const reactionClearTimerRef = useRef<number | null>(null)

  // Power-ups state (1 each per session when enabled and not test mode)
  const [used5050, setUsed5050] = useState(false)
  const [busy5050, setBusy5050] = useState(false)
  const [usedDouble, setUsedDouble] = useState(false)
  const [doubleArmed, setDoubleArmed] = useState(false)
  const [eliminatedMap, setEliminatedMap] = useState<Record<string, Set<string>>>({})

  useEffect(() => {
    setUsed5050(false)
    setBusy5050(false)
    setUsedDouble(false)
    setDoubleArmed(false)
    setEliminatedMap({})
    setReviewFilter('all')
    setLastReaction(null)
  }, [sessionId])

  useEffect(() => () => {
    if (reactionClearTimerRef.current !== null) {
      window.clearTimeout(reactionClearTimerRef.current)
      reactionClearTimerRef.current = null
    }
  }, [])

  const s = snapshot?.state
  const countdownActive = s?.status === 'question' && s.mode !== 'self_paced' && s.mode !== 'test' && s.question?.type !== 'slide'
  const opening = useCountdown(snapshot, countdownActive ? s?.opens_at : null)
  const left = useCountdown(snapshot, countdownActive ? s?.closes_at : null)

  useEffect(() => {
    if (s?.me?.used_5050) setUsed5050(true)
  }, [s?.me?.used_5050])

  useEffect(() => {
    setPicked(null)
    setPickedIds([])
    setTextInput('')
    setSendError(null)
    setSending(false)
    setDoubleArmed(false)
  }, [s?.position, s?.question?.id])

  async function submitPayload(payload: {
    questionId: string
    optionId?: string | null
    optionIds?: string[] | null
    textAnswer?: string | null
  }) {
    if (sending) return
    setSending(true)
    setSendError(null)
    if (getSavedSoundEnabled()) playCue('submit')
    const isDouble = doubleArmed
    if (isDouble) {
      setUsedDouble(true)
      setDoubleArmed(false)
    }
    const { error } = await db.rpc('submit_answer', {
      p_session_question_id: payload.questionId,
      p_option_id: payload.optionId ?? null,
      p_option_ids: payload.optionIds ?? null,
      p_text_answer: payload.textAnswer ?? null,
      p_used_double: isDouble,
    })
    if (error) {
      setSendError(errorText(error, lang))
      setPicked(null)
      if (isDouble) setUsedDouble(false)
    }
    await refetch()
    setSending(false)
  }

  function pickSingle(questionId: string, optionId: string) {
    setPicked(optionId)
    void submitPayload({ questionId, optionId })
  }

  function toggleMulti(optionId: string) {
    setPickedIds((prev) => (prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId]))
  }

  async function use5050() {
    if (used5050 || busy5050 || !s?.question || s.question.options.length < 4) return
    const questionId = s.question.id
    setBusy5050(true)
    setSendError(null)
    const { data, error } = await db.rpc('use_powerup_5050', { p_session_question_id: questionId })
    setBusy5050(false)
    if (error) {
      if (errorCode(error) === 'powerup_used') setUsed5050(true)
      setSendError(errorText(error, lang))
      return
    }
    const ids = Array.isArray(data) ? data.map(String) : []
    setEliminatedMap((prev) => ({ ...prev, [questionId]: new Set(ids) }))
    setUsed5050(true)
  }

  function triggerReaction(emoji: string) {
    const now = Date.now()
    if (now - lastReactionAtRef.current < 600) return
    lastReactionAtRef.current = now
    setLastReaction(emoji)
    sendReaction(emoji, s?.me?.nickname ?? '')
    if (reactionClearTimerRef.current !== null) {
      window.clearTimeout(reactionClearTimerRef.current)
    }
    reactionClearTimerRef.current = window.setTimeout(() => {
      reactionClearTimerRef.current = null
      setLastReaction((cur) => (cur === emoji ? null : cur))
    }, 1400)
  }

  if (removed) {
    return (
      <div className="relative min-h-screen overflow-x-clip">
        <ClassroomBackdrop />
        <Page narrow>
          <ErrorNote message={t('play.removed')} />
          <Link to="/join" className={buttonClass('outline')}>{t('play.backJoin')}</Link>
        </Page>
      </div>
    )
  }

  if (!s) {
    return (
      <div className="relative min-h-screen overflow-x-clip">
        <ClassroomBackdrop />
        <Page narrow>
          <ErrorNote message={error} />
          {!error && <Loading />}
          <Link to="/join" className="text-sm font-semibold text-teal-700 hover:underline dark:text-teal-300">
            {t('play.backJoin')}
          </Link>
        </Page>
      </div>
    )
  }

  const me = s.me
  const isSelfPaced = s.mode === 'self_paced' || s.mode === 'test'
  const isTestMode = s.mode === 'test'
  const showLeaderboard = s.show_leaderboard !== false && !isTestMode
  const powerupsEnabled = s.allow_powerups !== false && !isTestMode
  const teamMeta = me?.team ? TEAM_META[me.team] : null
  const myAvatar = getAvatar(me?.avatar)

  const chosenSingle = me?.answer_option_id ?? picked
  const alreadySubmitted = Boolean(
    me?.answer_option_id || (me?.answer_option_ids && me.answer_option_ids.length > 0) || me?.text_answer,
  )
  const totalMs = s.opens_at && s.closes_at ? Math.max(1000, Date.parse(s.closes_at) - Date.parse(s.opens_at)) : 20000
  const showBoards =
    (showLeaderboard && (s.status === 'reveal' || (isSelfPaced && Boolean(me?.self_paced_done)))) ||
    s.status === 'finished'
  const eliminatedIds = s.question ? eliminatedMap[s.question.id] : undefined

  const reviewList = me?.review ?? []
  const missedReviewCount = reviewList.filter((r) => r.type !== 'poll' && r.type !== 'open_ended' && !r.is_correct).length
  const visibleReview = reviewFilter === 'missed'
    ? reviewList.filter((r) => r.type !== 'poll' && r.type !== 'open_ended' && !r.is_correct)
    : reviewList

  const reviewSection = !isTestMode && reviewList.length > 0 ? (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{t('play.reviewTitle')}</h2>
        <div className="flex gap-1.5 text-xs">
          <Button
            variant={reviewFilter === 'all' ? 'primary' : 'outline'}
            onClick={() => setReviewFilter('all')}
            className="min-h-[34px] px-3 py-1 text-xs"
          >
            {t('play.reviewAll', { n: reviewList.length })}
          </Button>
          {missedReviewCount > 0 && (
            <Button
              variant={reviewFilter === 'missed' ? 'primary' : 'outline'}
              onClick={() => setReviewFilter('missed')}
              className="min-h-[34px] px-3 py-1 text-xs"
            >
              {t('play.reviewMissedOnly', { n: missedReviewCount })}
            </Button>
          )}
        </div>
      </div>
      {visibleReview.map((item) => (
        <Card key={item.position} className="animate-fade-in-up space-y-1.5 text-sm">
          <p className="font-bold text-slate-900 dark:text-slate-100">
            <span className="font-mono text-teal-700 dark:text-teal-300">{item.position}.</span> {item.prompt}
          </p>
          {item.type === 'poll' || item.type === 'open_ended' ? (
            <p className="text-xs text-slate-600 dark:text-slate-300">{item.user_answer ?? '—'}</p>
          ) : (
            <p className="text-xs">
              {item.is_correct ? (
                <span className="font-bold text-emerald-700 dark:text-emerald-400">✓ {item.user_answer}</span>
              ) : (
                <>
                  <span className="font-semibold text-rose-700 dark:text-rose-400">✕ {item.user_answer ?? t('play.unanswered')}</span>
                  {item.correct_answer && (
                    <>
                      {' · '}
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">✓ {item.correct_answer}</span>
                    </>
                  )}
                </>
              )}
            </p>
          )}
          {item.explanation && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{item.explanation}</p>
          )}
        </Card>
      ))}
    </section>
  ) : null

  const reactionsBar = !isTestMode ? (
    <div className="flex flex-wrap items-center justify-center gap-2 pt-3">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('play.reactionsLabel')}</span>
      {REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => triggerReaction(emoji)}
          className="tactile-btn inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#C9DBD7] bg-white text-xl shadow-xs hover:scale-110 hover:border-teal-400 dark:border-[#2C4B51] dark:bg-[#122225]"
        >
          {emoji}
        </button>
      ))}
      {lastReaction && (
        <span className="animate-bounce-in text-2xl" aria-live="polite">{lastReaction}</span>
      )}
    </div>
  ) : null

  return (
    <div className={`relative min-h-screen overflow-x-clip ${contentClassName}`}>
      <ClassroomBackdrop />
      <div className="sticky top-0 z-30 border-b border-[#CFE0DC]/80 bg-white/85 backdrop-blur-md dark:border-[#213B40]/90 dark:bg-[#0D1C1F]/85">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {myAvatar && (
              <span aria-hidden="true" className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl shadow-xs ${myAvatar.bg}`}>
                {myAvatar.emoji}
              </span>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{me?.nickname}</p>
                {teamMeta && me?.team && (
                  <span className={`text-xs font-semibold ${teamMeta.colorClass}`}>
                    {teamMeta.shape} {formatTeamName(me.team, lang)}
                  </span>
                )}
              </div>
              {s.position > 0 && !me?.self_paced_done && (
                <p className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
                  {t('play.questionProgress', { pos: s.position, total: s.total })}
                  {isTestMode ? ` · ${t('host.testModeBadge')}` : isSelfPaced ? ` · ${t('host.selfPacedBadge')}` : ''}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowA11y((v) => !v)}
              aria-label={t('a11y.title')}
              title={t('a11y.title')}
              className={`tactile-btn inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                showA11y
                  ? 'border-teal-500 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-200'
                  : 'border-[#C9DBD7] bg-white text-slate-600 hover:bg-teal-50/50 dark:border-[#2C4B51] dark:bg-[#122225] dark:text-slate-300'
              }`}
            >
              <Accessibility className="h-4 w-4" aria-hidden="true" />
            </button>
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>
        {showA11y && (
          <div className="animate-fade-in-up border-t border-[#DCEAE6] bg-[#F2F8F6] px-4 py-2.5 dark:border-[#223B40] dark:bg-[#0F1E21]">
            <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-4 text-xs font-medium text-slate-700 dark:text-slate-200">
              <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={prefs.fontSize === 'large'}
                  onChange={(e) => setPrefs({ fontSize: e.target.checked ? 'large' : 'normal' })}
                  className="h-4 w-4 accent-teal-700 dark:accent-teal-400"
                />
                <span>{t('a11y.largeText')}</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={prefs.dyslexiaFriendly}
                  onChange={(e) => setPrefs({ dyslexiaFriendly: e.target.checked })}
                  className="h-4 w-4 accent-teal-700 dark:accent-teal-400"
                />
                <span>{t('a11y.dyslexia')}</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={prefs.highContrast}
                  onChange={(e) => setPrefs({ highContrast: e.target.checked })}
                  className="h-4 w-4 accent-teal-700 dark:accent-teal-400"
                />
                <span>{t('a11y.highContrast')}</span>
              </label>
            </div>
          </div>
        )}
      </div>

      <Page narrow>
        <ErrorNote message={sendError ?? error} />

        {s.status === 'waiting' && (
          <Card className="animate-card-pop space-y-4 py-12 text-center">
            {myAvatar && (
              <div className="relative mx-auto inline-flex h-20 w-20 items-center justify-center">
                <span className="animate-pulse-ring absolute inset-0 rounded-full bg-teal-400/35" aria-hidden="true" />
                <span aria-hidden="true" className={`animate-float-gentle relative inline-flex h-20 w-20 items-center justify-center rounded-full text-4xl shadow-md ${myAvatar.bg}`}>
                  {myAvatar.emoji}
                </span>
              </div>
            )}
            <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">{t('play.waitingTitle')}</h1>
            <p className="mx-auto max-w-sm text-sm text-slate-600 dark:text-slate-400">{t('play.waitingDesc')}</p>
            {teamMeta && me?.team && (
              <p className={`pt-1 text-sm font-bold ${teamMeta.colorClass}`}>
                {teamMeta.shape} {formatTeamName(me.team, lang)}
              </p>
            )}
            {reactionsBar}
          </Card>
        )}

        {s.status === 'question' && isSelfPaced && me?.self_paced_done && (
          <div className="animate-card-pop space-y-5">
            <Card className="space-y-2.5 py-9 text-center">
              <CheckCircle2 className="animate-bounce-in mx-auto h-12 w-12 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {isTestMode ? t('play.testSubmittedTitle') : t('play.selfPacedDoneTitle')}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {isTestMode ? t('play.testSubmittedDesc') : t('play.selfPacedDoneDesc')}
              </p>
              {!isTestMode && (
                <p className="pt-2 font-mono text-sm font-bold text-teal-700 tabular-nums dark:text-teal-300">
                  {t('podium.points', { n: me.score ?? 0 })} · {t('play.rankLabel', { n: me.rank ?? '-' })} · {t('play.finishedCorrect', { n: me.correct_count ?? 0 })}
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('play.selfPacedWaitingClose')}</p>
            </Card>

            {reviewSection}
          </div>
        )}

        {s.status === 'question' && !(isSelfPaced && me?.self_paced_done) && (
          <div className="space-y-4">
            {!isSelfPaced && s.question?.type !== 'slide' && (
              opening && opening > 0 ? (
                <Card className="py-12 text-center">
                  <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{t('play.getReady')}</p>
                  <div className="relative mx-auto mt-3 inline-flex h-24 w-24 items-center justify-center">
                    <span className="animate-pulse-ring absolute inset-0 rounded-full bg-teal-500/35" aria-hidden="true" />
                    <p
                      key={Math.ceil(opening / 1000)}
                      className="animate-bounce-in relative font-mono text-6xl font-bold text-teal-700 tabular-nums dark:text-teal-300"
                    >
                      {Math.ceil(opening / 1000)}
                    </p>
                  </div>
                </Card>
              ) : (
                <TimerBar remainingMs={left} totalMs={totalMs} hurryText={t('host.hurry')} />
              )
            )}

            {isSelfPaced && (
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#DCEAE6] dark:bg-[#193035]">
                <div
                  className="h-full w-full origin-left rounded-full bg-teal-600 transition-transform duration-300 dark:bg-teal-400"
                  style={{ transform: `scaleX(${s.total > 0 ? Math.min(1, (me?.answered_total ?? 0) / s.total) : 0})` }}
                />
              </div>
            )}

            {s.question && (
              <div key={s.question.id} className="animate-card-pop space-y-4">
                <Card className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <h1 className="text-xl font-bold leading-snug text-slate-900 dark:text-slate-100 sm:text-2xl">{s.question.prompt}</h1>
                    <ReadAloudButton text={s.question.prompt} compact />
                  </div>
                  {isSafeImageUrl(s.question.image_url) && (
                    <img
                      src={s.question.image_url!}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="mx-auto max-h-56 rounded-2xl object-contain"
                    />
                  )}
                </Card>

                {powerupsEnabled && !alreadySubmitted && s.question.type !== 'slide' && s.question.type !== 'poll' && s.question.type !== 'open_ended' && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-500 dark:text-slate-400">{t('play.powerupsTitle')}:</span>
                    {s.question.options.length >= 4 && s.question.type === 'multiple_choice' && (
                      <Button
                        variant="outline"
                        disabled={used5050 || busy5050}
                        onClick={() => void use5050()}
                        className="min-h-[36px] px-3 py-1.5 text-xs"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-teal-600 dark:text-teal-300" aria-hidden="true" />
                        {used5050 ? t('play.power5050Used') : t('play.power5050')}
                      </Button>
                    )}
                    <Button
                      variant={doubleArmed ? 'amber' : 'outline'}
                      disabled={usedDouble}
                      onClick={() => setDoubleArmed((v) => !v)}
                      className="min-h-[36px] px-3 py-1.5 text-xs"
                    >
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                      {usedDouble
                        ? t('play.powerDoubleUsed')
                        : doubleArmed
                          ? t('play.powerDoubleActive')
                          : t('play.powerDouble')}
                    </Button>
                  </div>
                )}

                {s.question.type === 'slide' ? (
                  <Card className="space-y-4">
                    {s.question.explanation && (
                      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">{s.question.explanation}</p>
                    )}
                    <Button
                      disabled={alreadySubmitted || sending}
                      onClick={() => void submitPayload({ questionId: s.question!.id, textAnswer: 'read' })}
                      className="w-full"
                    >
                      {t('play.slideReady')}
                    </Button>
                  </Card>
                ) : (s.question.type === 'multiple_choice' || s.question.type === 'true_false' || s.question.type === 'poll') ? (
                  <OptionGrid
                    options={s.question.options}
                    selected={chosenSingle}
                    eliminatedIds={eliminatedIds}
                    disabled={alreadySubmitted || sending || (!isSelfPaced && left === 0)}
                    onPick={(id) => pickSingle(s.question!.id, id)}
                  />
                ) : s.question.type === 'multi_select' ? (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t('play.multiSelectHint')}</p>
                    <OptionGrid
                      options={s.question.options}
                      multiSelect
                      selectedIds={me?.answer_option_ids ?? pickedIds}
                      disabled={alreadySubmitted || sending || (!isSelfPaced && left === 0)}
                      onPick={toggleMulti}
                    />
                    {!alreadySubmitted && (
                      <Button
                        className="w-full py-3"
                        disabled={pickedIds.length === 0 || sending || (!isSelfPaced && left === 0)}
                        onClick={() => void submitPayload({ questionId: s.question!.id, optionIds: pickedIds })}
                      >
                        {t('play.submitAnswer')}
                      </Button>
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!textInput.trim()) return
                      void submitPayload({ questionId: s.question!.id, textAnswer: textInput.trim() })
                    }}
                    className="space-y-3"
                  >
                    {s.question.type === 'open_ended' ? (
                      <textarea
                        rows={3}
                        value={me?.text_answer ?? textInput}
                        disabled={alreadySubmitted || sending || (!isSelfPaced && left === 0)}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder={t('play.openEndedPlaceholder')}
                        className="w-full rounded-xl border border-[#C9DBD7] bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-3 focus:ring-teal-500/15 dark:border-[#2C4B51] dark:bg-[#0F1E21] dark:text-slate-100"
                      />
                    ) : (
                      <Input
                        value={me?.text_answer ?? textInput}
                        disabled={alreadySubmitted || sending || (!isSelfPaced && left === 0)}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder={t('play.fillBlankPlaceholder')}
                        className="py-3.5 text-base"
                      />
                    )}
                    {!alreadySubmitted && (
                      <Button
                        type="submit"
                        className="w-full py-3"
                        disabled={!textInput.trim() || sending || (!isSelfPaced && left === 0)}
                      >
                        {t('play.submitAnswer')}
                      </Button>
                    )}
                  </form>
                )}

                {alreadySubmitted && !isSelfPaced && s.question.type !== 'slide' && (
                  <p className="animate-bounce-in rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-center text-sm font-bold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/60 dark:text-teal-200">
                    {s.question.type === 'poll'
                      ? t('play.pollRecorded')
                      : s.question.type === 'open_ended'
                        ? t('play.openEndedRecorded')
                        : t('play.sent')}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {s.status === 'reveal' && (
          <div className="animate-card-pop space-y-5">
            <Card
              className={`space-y-2.5 py-7 text-center ${
                s.question?.type !== 'poll' && s.question?.type !== 'open_ended' && s.question?.type !== 'slide'
                  ? me?.is_correct
                    ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/35'
                    : alreadySubmitted
                      ? 'animate-shake-soft border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/35'
                      : 'border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/35'
                  : ''
              }`}
            >
              <div className="mx-auto flex justify-center">
                {s.question?.type === 'poll' || s.question?.type === 'open_ended' || s.question?.type === 'slide' ? (
                  <CheckCircle2 className="animate-bounce-in h-12 w-12 text-teal-600 dark:text-teal-300" aria-hidden="true" />
                ) : me?.is_correct ? (
                  <CheckCircle2 className="animate-bounce-in h-12 w-12 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : alreadySubmitted ? (
                  <XCircle className="animate-bounce-in h-12 w-12 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                ) : (
                  <Clock className="animate-bounce-in h-12 w-12 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                )}
              </div>
              <p className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {s.question?.type === 'poll'
                  ? t('play.pollRecorded')
                  : s.question?.type === 'open_ended'
                    ? t('play.openEndedRecorded')
                    : s.question?.type === 'slide'
                      ? t('play.slideReady')
                      : me?.is_correct
                        ? t('play.correct')
                        : alreadySubmitted
                          ? t('play.wrong')
                          : t('play.unanswered')}
              </p>
              {s.question?.type !== 'poll' && s.question?.type !== 'open_ended' && s.question?.type !== 'slide' && (
                <p className="font-mono text-sm font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                  {t('play.pointsGained', { n: me?.gained ?? 0 })}
                  {!isTestMode && (
                    <>
                      {' · '}{t('play.totalScore', { n: me?.score ?? 0 })}
                      {' · '}{t('play.rankLabel', { n: me?.rank ?? '-' })}
                    </>
                  )}
                </p>
              )}
              {!isTestMode && me?.is_correct && me.streak !== undefined && me.streak >= 2 && (
                <p className="animate-bounce-in inline-flex items-center justify-center gap-1.5 text-sm font-bold text-amber-700 tabular-nums dark:text-amber-400">
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  <span>{t('streak.badge', { n: me.streak })}</span>
                  {me.streak_bonus ? <span>· {t('streak.bonus', { n: me.streak_bonus })}</span> : null}
                </p>
              )}
              {reactionsBar}
            </Card>
            {s.question && (
              <div className="space-y-3">
                <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">{s.question.prompt}</h1>
                {s.question.options.length > 0 && (
                  <OptionGrid
                    options={s.question.options}
                    selected={chosenSingle}
                    selectedIds={me?.answer_option_ids ?? undefined}
                    correct={s.question.type === 'multi_select' || s.question.type === 'poll' ? null : s.question.correct_option_id}
                    correctIds={s.question.type === 'multi_select' ? (s.question.correct_option_ids ?? undefined) : undefined}
                  />
                )}
                {s.question.type === 'fill_blank' && s.question.accepted_answers && (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {t('results.acceptedLabel')}: {s.question.accepted_answers.join(' / ')}
                  </p>
                )}
                {s.question.explanation && s.question.type !== 'slide' && (
                  <div className="rounded-xl bg-teal-50/80 px-4 py-3 text-sm text-teal-950 dark:bg-teal-950/50 dark:text-teal-100">
                    <span className="font-bold">{t('play.explanationTitle')}: </span>
                    {s.question.explanation}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {s.status === 'finished' && (
          <div className="animate-card-pop space-y-5">
            <Card className="space-y-2 py-7 text-center">
              {myAvatar && (
                <span aria-hidden="true" className={`animate-float-gentle mx-auto mb-1 inline-flex h-16 w-16 items-center justify-center rounded-full text-3xl shadow-sm ${myAvatar.bg}`}>
                  {myAvatar.emoji}
                </span>
              )}
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{me?.nickname}</p>
              <p className="font-mono text-4xl font-bold text-teal-700 tabular-nums dark:text-teal-300">
                {t('play.rankLabel', { n: me?.rank ?? '-' })}
              </p>
              <p className="text-sm font-medium text-slate-600 tabular-nums dark:text-slate-400">
                {t('podium.points', { n: me?.score ?? 0 })} · {t('play.finishedCorrect', { n: me?.correct_count ?? 0 })}
              </p>
            </Card>
            {s.leaderboard && s.leaderboard.length > 0 && <Podium rows={s.leaderboard} />}
            <Link to="/join" className={`${buttonClass('amber')} w-full py-3`}>
              {t('play.joinAnother')}
            </Link>
            {reviewSection}
          </div>
        )}

        {showBoards && s.team_leaderboard && s.team_leaderboard.length > 0 && (
          <TeamLeaderboard rows={s.team_leaderboard} />
        )}
        {showBoards && s.leaderboard && s.leaderboard.length > 0 && (
          <Leaderboard rows={s.leaderboard} />
        )}
      </Page>
    </div>
  )
}

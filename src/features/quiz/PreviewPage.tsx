import { ArrowLeft, CheckCircle2, Clock, Eye, EyeOff, Flame, Play, RotateCcw, Shuffle, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { AppHeader, Button, Card, ErrorNote, Loading, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { getSavedSoundEnabled, playCue } from '../../lib/sound'
import { teacherClient as db } from '../../lib/supabase'
import { ThemeToggle } from '../../lib/theme'
import type { Option, Question } from '../../lib/types'
import { OptionGrid } from '../live/OptionGrid'
import { calcSpeedScore, shuffleArray, streakBonus } from '../live/scoring'
import { TimerBar } from '../live/TimerBar'
import { accuracy } from '../results/stats'
import { getQuiz } from './queries'

interface PracticeQuestion {
  id: string
  prompt: string
  time_limit_s: number
  points: number
  options: Option[]
  correctId: string
}

interface PracticeRecord {
  question: PracticeQuestion
  chosenId: string | null
  isCorrect: boolean
  gained: number
  bonus: number
}

export function PreviewPage() {
  const { quizId = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, lang } = useI18n()

  const mode = searchParams.get('mode') === 'practice' ? 'practice' : 'slides'
  const [title, setTitle] = useState('')
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Slide preview state
  const [index, setIndex] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)

  // Self-quiz state
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleOptions, setShuffleOptions] = useState(false)
  const [stage, setStage] = useState<'ready' | 'playing' | 'summary'>('ready')
  const [deck, setDeck] = useState<PracticeQuestion[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [startedAt, setStartedAt] = useState(0)
  const [remainingMs, setRemainingMs] = useState(0)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [answered, setAnswered] = useState(false)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [lastGain, setLastGain] = useState<{ base: number; bonus: number; isCorrect: boolean } | null>(null)
  const [history, setHistory] = useState<PracticeRecord[]>([])
  const advanceTimerRef = useRef<number | null>(null)

  const clearAdvanceTimer = () => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current)
      advanceTimerRef.current = null
    }
  }

  useEffect(() => clearAdvanceTimer, [])

  useEffect(() => {
    getQuiz(quizId).then(
      (d) => { setTitle(d.quiz.title); setQuestions(d.questions) },
      (e) => setError(errorText(e, lang)),
    )
  }, [quizId, lang])

  const currentPractice = deck[currentIdx]

  function advanceFromIndex(idx: number, currentDeck: PracticeQuestion[]) {
    if (idx + 1 >= currentDeck.length) {
      setStage('summary')
      if (getSavedSoundEnabled()) playCue('finish')
      return
    }
    const nextIdx = idx + 1
    setCurrentIdx(nextIdx)
    setPickedId(null)
    setAnswered(false)
    setLastGain(null)
    setStartedAt(performance.now())
    setRemainingMs(currentDeck[nextIdx].time_limit_s * 1000)
    if (getSavedSoundEnabled()) playCue('open')
  }

  useEffect(() => {
    if (mode !== 'practice' || stage !== 'playing' || !currentPractice || answered) return
    const limitMs = currentPractice.time_limit_s * 1000
    const timer = window.setInterval(() => {
      const left = Math.max(0, limitMs - (performance.now() - startedAt))
      setRemainingMs(left)
      if (left <= 0) {
        window.clearInterval(timer)
        setAnswered(true)
        setStreak(0)
        setLastGain({ base: 0, bonus: 0, isCorrect: false })
        setHistory((prev) => [
          ...prev,
          { question: currentPractice, chosenId: null, isCorrect: false, gained: 0, bonus: 0 },
        ])
        if (getSavedSoundEnabled()) playCue('reveal')
        clearAdvanceTimer()
        advanceTimerRef.current = window.setTimeout(() => advanceFromIndex(currentIdx, deck), 300)
      }
    }, 100)
    return () => window.clearInterval(timer)
  }, [mode, stage, currentPractice, answered, startedAt, currentIdx, deck])

  function launchPracticeDeck(built: PracticeQuestion[]) {
    if (built.length === 0) return
    clearAdvanceTimer()
    setDeck(built)
    setCurrentIdx(0)
    setScore(0)
    setStreak(0)
    setBestStreak(0)
    setHistory([])
    setPickedId(null)
    setAnswered(false)
    setLastGain(null)
    setStartedAt(performance.now())
    setRemainingMs(built[0].time_limit_s * 1000)
    setStage('playing')
    if (getSavedSoundEnabled()) playCue('open')
  }

  function startPractice() {
    if (!questions || questions.length === 0) return
    const ordered = shuffleQuestions ? shuffleArray(questions) : questions
    const built: PracticeQuestion[] = ordered.map((q) => {
      const opts = shuffleOptions && q.type !== 'true_false'
        ? shuffleArray(q.answer_options)
        : q.answer_options
      const correctId = opts.find((o) => o.is_correct)?.id ?? ''
      return {
        id: q.id,
        prompt: q.prompt,
        time_limit_s: q.time_limit_s,
        points: q.points,
        options: opts,
        correctId,
      }
    })
    launchPracticeDeck(built)
  }

  function retryMissed() {
    const missed = history.filter((h) => !h.isCorrect).map((h) => h.question)
    if (missed.length === 0) return
    launchPracticeDeck(shuffleQuestions ? shuffleArray(missed) : missed)
  }

  function pickPracticeOption(optionId: string) {
    if (!currentPractice || answered) return
    const elapsed = Math.min(currentPractice.time_limit_s * 1000, Math.round(performance.now() - startedAt))
    const isCorrect = optionId === currentPractice.correctId
    const nextStreak = isCorrect ? streak + 1 : 0
    const base = isCorrect ? calcSpeedScore(currentPractice.points, elapsed, currentPractice.time_limit_s) : 0
    const bonus = isCorrect ? streakBonus(nextStreak) : 0
    const total = base + bonus

    setPickedId(optionId)
    setAnswered(true)
    setStreak(nextStreak)
    setBestStreak((prev) => Math.max(prev, nextStreak))
    setScore((prev) => prev + total)
    setLastGain({ base, bonus, isCorrect })
    setHistory((prev) => [
      ...prev,
      { question: currentPractice, chosenId: optionId, isCorrect, gained: total, bonus },
    ])
    if (getSavedSoundEnabled()) playCue(isCorrect ? 'reveal' : 'submit')
    clearAdvanceTimer()
    advanceTimerRef.current = window.setTimeout(() => advanceFromIndex(currentIdx, deck), 300)
  }

  function nextPracticeQuestion() {
    clearAdvanceTimer()
    advanceFromIndex(currentIdx, deck)
  }

  const switchMode = (next: 'slides' | 'practice') => {
    clearAdvanceTimer()
    setSearchParams(next === 'practice' ? { mode: 'practice' } : {})
    if (next === 'practice') setStage('ready')
  }

  const slideQ = questions?.[index]
  const slideCorrectId = slideQ?.answer_options.find((o) => o.is_correct)?.id ?? null
  const correctCount = history.filter((h) => h.isCorrect).length
  const missedCount = history.filter((h) => !h.isCorrect).length

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950">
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
          <Link to={`/quiz/${quizId}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backEditor')}
          </Link>
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800" role="group">
              <button
                type="button"
                onClick={() => switchMode('slides')}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'slides'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {t('preview.modeSlides')}
              </button>
              <button
                type="button"
                onClick={() => switchMode('practice')}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  mode === 'practice'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {t('preview.modePractice')}
              </button>
            </div>
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>

        <ErrorNote message={error} />

        {!questions ? (
          !error && <Loading />
        ) : questions.length === 0 ? (
          <Card><p className="text-sm text-slate-600 dark:text-slate-400">{t('preview.empty')}</p></Card>
        ) : mode === 'slides' && slideQ ? (
          <Card className="mx-auto max-w-3xl space-y-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-500 tabular-nums dark:text-slate-400">
                {t('preview.progress', { i: index + 1, n: questions.length })} ·{' '}
                {t('editor.seconds', { n: slideQ.time_limit_s })} · {t('editor.points', { n: slideQ.points })}
              </p>
              <Button variant="outline" onClick={() => setShowAnswer(!showAnswer)}>
                {showAnswer ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                {showAnswer ? t('preview.hideAnswer') : t('preview.showAnswer')}
              </Button>
            </div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{slideQ.prompt}</h1>
            <OptionGrid options={slideQ.answer_options} correct={showAnswer ? slideCorrectId : null} />
            <div className="flex justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
              <Button
                variant="outline"
                disabled={index === 0}
                onClick={() => { setIndex(index - 1); setShowAnswer(false) }}
              >
                {t('preview.prev')}
              </Button>
              <Button
                variant="outline"
                disabled={index === questions.length - 1}
                onClick={() => { setIndex(index + 1); setShowAnswer(false) }}
              >
                {t('preview.next')}
              </Button>
            </div>
          </Card>
        ) : stage === 'ready' ? (
          <Card className="mx-auto max-w-2xl space-y-5 p-6 text-center">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">{title}</p>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('preview.practiceStartTitle')}</h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t('preview.practiceStartDesc')}</p>
            </div>
            <p className="font-mono text-sm text-slate-500 tabular-nums dark:text-slate-400">
              {t('dash.questionsCount', { n: questions.length })}
            </p>
            <div className="flex flex-wrap justify-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-700"
                />
                <Shuffle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t('editor.shuffleQuestions')}</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-700"
                />
                <Shuffle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t('editor.shuffleOptions')}</span>
              </label>
            </div>
            <div className="pt-2">
              <Button className="px-6 py-2.5 text-base" onClick={startPractice}>
                <Play className="h-4 w-4" aria-hidden="true" />
                {t('preview.practiceStartCta')}
              </Button>
            </div>
          </Card>
        ) : stage === 'playing' && currentPractice ? (
          <Card className="mx-auto max-w-3xl space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 tabular-nums dark:text-slate-400">
              <span>{t('preview.progress', { i: currentIdx + 1, n: deck.length })}</span>
              <span className="flex items-center gap-3">
                {streak >= 2 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                    <Flame className="h-4 w-4" aria-hidden="true" />
                    {t('streak.badge', { n: streak })}
                  </span>
                )}
                <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-400">{score} pts</span>
              </span>
            </div>

            {!answered && (
              <TimerBar
                remainingMs={remainingMs}
                totalMs={currentPractice.time_limit_s * 1000}
                hurryText={t('host.hurry')}
              />
            )}

            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{currentPractice.prompt}</h1>

            <OptionGrid
              options={currentPractice.options}
              selected={pickedId}
              disabled={answered}
              correct={answered ? currentPractice.correctId : null}
              onPick={pickPracticeOption}
            />

            {answered && lastGain && (
              <div className="animate-fade-in-up flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="flex items-center gap-2.5">
                  {lastGain.isCorrect ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : pickedId ? (
                    <XCircle className="h-6 w-6 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                  ) : (
                    <Clock className="h-6 w-6 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  )}
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {lastGain.isCorrect ? t('play.correct') : pickedId ? t('play.wrong') : t('play.unanswered')}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
                      {t('play.pointsGained', { n: lastGain.base + lastGain.bonus })}
                      {lastGain.bonus > 0 ? ` (${t('streak.bonus', { n: lastGain.bonus })})` : ''}
                    </p>
                  </div>
                </div>
                <Button onClick={nextPracticeQuestion}>
                  {currentIdx + 1 < deck.length ? t('preview.practiceNext') : t('preview.practiceFinish')}
                </Button>
              </div>
            )}
          </Card>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            <Card className="animate-fade-in-up space-y-5 p-6 text-center">
              <div className="space-y-1">
                <p className="text-xs font-medium text-indigo-700 dark:text-indigo-400">{title}</p>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('preview.practiceSummaryTitle')}</h1>
                <p className="text-sm text-slate-600 tabular-nums dark:text-slate-400">
                  {t('preview.practiceCorrectCount', { c: correctCount, t: deck.length })}
                </p>
              </div>
              <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                <div className="py-3.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('preview.practiceScore')}</p>
                  <p className="mt-0.5 font-mono text-2xl font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">{score}</p>
                </div>
                <div className="py-3.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('preview.practiceAccuracy')}</p>
                  <p className="mt-0.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                    {accuracy(correctCount, deck.length)}%
                  </p>
                </div>
                <div className="py-3.5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('preview.practiceBestStreak')}</p>
                  <p className="mt-0.5 font-mono text-2xl font-semibold text-amber-700 tabular-nums dark:text-amber-400">{bestStreak}x</p>
                </div>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {missedCount > 0 && (
                  <Button onClick={retryMissed}>
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    {t('preview.practiceRetryMissed', { n: missedCount })}
                  </Button>
                )}
                <Button variant={missedCount > 0 ? 'outline' : 'primary'} onClick={startPractice}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {t('preview.practiceRetryAll')}
                </Button>
                <Link
                  to={`/quiz/${quizId}`}
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {t('nav.backEditor')}
                </Link>
              </div>
            </Card>

            <section className="space-y-2.5">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t('preview.practiceReview')}</h2>
              {history.map((item, idx) => {
                const correctText = item.question.options.find((o) => o.id === item.question.correctId)?.text ?? ''
                const pickedText = item.chosenId
                  ? item.question.options.find((o) => o.id === item.chosenId)?.text ?? ''
                  : t('play.unanswered')
                return (
                  <Card key={`${item.question.id}-${idx}`} className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-slate-400 tabular-nums dark:text-slate-500">{idx + 1}.</span> {item.question.prompt}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {item.isCorrect ? (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">✓ {correctText}</span>
                        ) : (
                          <>
                            <span className="font-medium text-rose-700 dark:text-rose-400">✕ {pickedText}</span>
                            {' · '}
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">✓ {correctText}</span>
                          </>
                        )}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">
                      +{item.gained}
                    </span>
                  </Card>
                )
              })}
            </section>
          </div>
        )}
      </Page>
    </div>
  )
}

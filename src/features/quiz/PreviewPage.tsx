import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  XCircle,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ReadAloudButton } from '../../components/ReadAloudButton'
import { AppHeader, Button, Card, ClassroomBackdrop, ErrorNote, Input, Loading, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { getSavedSoundEnabled, playCue } from '../../lib/sound'
import { teacherClient as db } from '../../lib/supabase'
import { ThemeToggle } from '../../lib/theme'
import type { Option, Question, QuestionType } from '../../lib/types'
import { gradeFillBlank, gradeMultiSelect, isGradedType, isSafeImageUrl } from '../live/grading'
import { OptionGrid } from '../live/OptionGrid'
import { calcSpeedScore, shuffleArray, streakBonus } from '../live/scoring'
import { TimerBar } from '../live/TimerBar'
import { accuracy } from '../results/stats'
import { FlashcardsView } from './FlashcardsView'
import { getQuiz } from './queries'
import { questionTypeLabel } from './QuestionForm'

interface PracticeQuestion {
  id: string
  type: QuestionType
  prompt: string
  time_limit_s: number
  points: number
  explanation?: string | null
  image_url?: string | null
  accepted_answers?: string[] | null
  options: Option[]
  correctId: string
  correctIds: string[]
}

interface PracticeRecord {
  question: PracticeQuestion
  chosenLabel: string | null
  correctLabel: string | null
  isCorrect: boolean
  isGraded: boolean
  gained: number
  bonus: number
}

function buildPracticeQuestion(q: Question, shuffleOptions: boolean): PracticeQuestion {
  const opts = shuffleOptions && q.type !== 'true_false'
    ? shuffleArray(q.answer_options)
    : q.answer_options
  const correctIds = opts.filter((o) => o.is_correct).map((o) => o.id)
  return {
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    time_limit_s: q.time_limit_s,
    points: q.points,
    explanation: q.explanation ?? null,
    image_url: q.image_url ?? null,
    accepted_answers: q.accepted_answers ?? null,
    options: opts,
    correctId: correctIds[0] ?? '',
    correctIds,
  }
}

function getCorrectLabel(q: PracticeQuestion): string | null {
  if (q.type === 'fill_blank') return (q.accepted_answers ?? []).join(' / ') || null
  if (q.type === 'multi_select') {
    const cset = new Set(q.correctIds)
    return q.options.filter((o) => cset.has(o.id)).map((o) => o.text).join(', ') || null
  }
  if (q.type === 'multiple_choice' || q.type === 'true_false') {
    return q.options.find((o) => o.id === q.correctId)?.text ?? null
  }
  return null
}

export function PreviewPage() {
  const { quizId = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const { t, lang } = useI18n()

  const rawMode = searchParams.get('mode')
  const mode = rawMode === 'practice' ? 'practice' : rawMode === 'flashcards' ? 'flashcards' : 'slides'
  const [title, setTitle] = useState('')
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Slide preview state
  const [index, setIndex] = useState(0)
  const [showAnswer, setShowAnswer] = useState(false)

  // Self-quiz state
  const [shuffleQuestions, setShuffleQuestions] = useState(false)
  const [shuffleOptions, setShuffleOptions] = useState(false)
  const [stage, setStage] = useState<'ready' | 'playing' | 'redemption_prompt' | 'redemption' | 'summary'>('ready')
  const [deck, setDeck] = useState<PracticeQuestion[]>([])
  const [currentIdx, setCurrentIdx] = useState(0)
  const [startedAt, setStartedAt] = useState(0)
  const [remainingMs, setRemainingMs] = useState(0)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [pickedIds, setPickedIds] = useState<string[]>([])
  const [textInput, setTextInput] = useState('')
  const [answered, setAnswered] = useState(false)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [bestStreak, setBestStreak] = useState(0)
  const [lastGain, setLastGain] = useState<{ base: number; bonus: number; isCorrect: boolean; isGraded: boolean } | null>(null)
  const [history, setHistory] = useState<PracticeRecord[]>([])
  const [redemptionQ, setRedemptionQ] = useState<PracticeQuestion | null>(null)
  const [redemptionBonus, setRedemptionBonus] = useState(0)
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

  const activeQuestion = stage === 'redemption' ? redemptionQ : deck[currentIdx]

  const finishRound = (finalHistory: PracticeRecord[]) => {
    const missedGraded = finalHistory.filter((h) => h.isGraded && !h.isCorrect)
    if (missedGraded.length > 0 && stage !== 'redemption') {
      const candidate = missedGraded[Math.floor(Math.random() * missedGraded.length)].question
      setRedemptionQ(candidate)
      setStage('redemption_prompt')
    } else {
      setStage('summary')
      if (getSavedSoundEnabled()) playCue('finish')
    }
  }

  function advanceFromIndex(idx: number, currentDeck: PracticeQuestion[], latestHistory: PracticeRecord[]) {
    if (stage === 'redemption') {
      setStage('summary')
      if (getSavedSoundEnabled()) playCue('finish')
      return
    }
    if (idx + 1 >= currentDeck.length) {
      finishRound(latestHistory)
      return
    }
    const nextIdx = idx + 1
    setCurrentIdx(nextIdx)
    setPickedId(null)
    setPickedIds([])
    setTextInput('')
    setAnswered(false)
    setLastGain(null)
    setStartedAt(performance.now())
    setRemainingMs(currentDeck[nextIdx].time_limit_s * 1000)
    if (getSavedSoundEnabled()) playCue('open')
  }

  useEffect(() => {
    if (mode !== 'practice' || (stage !== 'playing' && stage !== 'redemption') || !activeQuestion || answered) return
    if (activeQuestion.type === 'slide') return
    const limitMs = activeQuestion.time_limit_s * 1000
    const timer = window.setInterval(() => {
      const left = Math.max(0, limitMs - (performance.now() - startedAt))
      setRemainingMs(left)
      if (left <= 0) {
        window.clearInterval(timer)
        setAnswered(true)
        if (isGradedType(activeQuestion.type)) setStreak(0)
        setLastGain({ base: 0, bonus: 0, isCorrect: false, isGraded: isGradedType(activeQuestion.type) })
        if (stage === 'playing') {
          setHistory((prev) => [
            ...prev,
            {
              question: activeQuestion,
              chosenLabel: null,
              correctLabel: getCorrectLabel(activeQuestion),
              isCorrect: false,
              isGraded: isGradedType(activeQuestion.type),
              gained: 0,
              bonus: 0,
            },
          ])
        }
        if (getSavedSoundEnabled()) playCue('reveal')
      }
    }, 200)
    return () => window.clearInterval(timer)
  }, [mode, stage, activeQuestion, answered, startedAt])

  function launchPracticeDeck(built: PracticeQuestion[]) {
    if (built.length === 0) return
    clearAdvanceTimer()
    setDeck(built)
    setCurrentIdx(0)
    setScore(0)
    setStreak(0)
    setBestStreak(0)
    setHistory([])
    setRedemptionQ(null)
    setRedemptionBonus(0)
    setPickedId(null)
    setPickedIds([])
    setTextInput('')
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
    launchPracticeDeck(ordered.map((q) => buildPracticeQuestion(q, shuffleOptions)))
  }

  function retryMissed() {
    const missed = history.filter((h) => h.isGraded && !h.isCorrect).map((h) => h.question)
    if (missed.length === 0) return
    launchPracticeDeck(shuffleQuestions ? shuffleArray(missed) : missed)
  }

  function recordOutcome(isCorrect: boolean, chosenLabel: string | null) {
    if (!activeQuestion || answered) return
    const graded = isGradedType(activeQuestion.type)
    const elapsed = Math.min(activeQuestion.time_limit_s * 1000, Math.round(performance.now() - startedAt))
    const nextStreak = graded ? (isCorrect ? streak + 1 : 0) : streak
    const base = graded && isCorrect
      ? calcSpeedScore(activeQuestion.points, elapsed, activeQuestion.time_limit_s)
      : 0
    const bonus = stage === 'redemption'
      ? (isCorrect ? 250 : 0)
      : graded && isCorrect ? streakBonus(nextStreak) : 0
    const total = stage === 'redemption' ? (isCorrect ? Math.round(activeQuestion.points * 0.5) + bonus : 0) : base + bonus

    setAnswered(true)
    if (graded) {
      setStreak(nextStreak)
      setBestStreak((prev) => Math.max(prev, nextStreak))
    }
    setScore((prev) => prev + total)
    if (stage === 'redemption' && isCorrect) setRedemptionBonus(total)
    setLastGain({ base: stage === 'redemption' ? total : base, bonus: stage === 'redemption' ? 0 : bonus, isCorrect, isGraded: graded })

    if (stage === 'playing') {
      setHistory((prev) => [
        ...prev,
        {
          question: activeQuestion,
          chosenLabel,
          correctLabel: getCorrectLabel(activeQuestion),
          isCorrect,
          isGraded: graded,
          gained: total,
          bonus,
        },
      ])
    }
    if (getSavedSoundEnabled()) playCue(isCorrect ? 'reveal' : 'submit')
  }

  function pickSingleOption(optionId: string) {
    if (!activeQuestion || answered) return
    setPickedId(optionId)
    const optText = activeQuestion.options.find((o) => o.id === optionId)?.text ?? null
    const ok = activeQuestion.type !== 'poll' && optionId === activeQuestion.correctId
    recordOutcome(ok, optText)
  }

  function toggleMultiOption(optionId: string) {
    if (answered) return
    setPickedIds((prev) => (prev.includes(optionId) ? prev.filter((id) => id !== optionId) : [...prev, optionId]))
  }

  function submitMultiSelect() {
    if (!activeQuestion || answered || pickedIds.length === 0) return
    const pset = new Set(pickedIds)
    const label = activeQuestion.options.filter((o) => pset.has(o.id)).map((o) => o.text).join(', ')
    recordOutcome(gradeMultiSelect(pickedIds, activeQuestion.correctIds), label)
  }

  function submitTextAnswer() {
    if (!activeQuestion || answered) return
    const trimmed = textInput.trim()
    if (!trimmed) return
    const ok = activeQuestion.type === 'fill_blank' ? gradeFillBlank(trimmed, activeQuestion.accepted_answers) : false
    recordOutcome(ok, trimmed)
  }

  function nextPracticeQuestion() {
    clearAdvanceTimer()
    advanceFromIndex(currentIdx, deck, history)
  }

  const switchMode = (next: 'slides' | 'practice' | 'flashcards') => {
    clearAdvanceTimer()
    setSearchParams(next === 'slides' ? {} : { mode: next })
    if (next === 'practice') setStage('ready')
  }

  const slideQ = questions?.[index]
  const slideCorrectId = slideQ?.type === 'poll' ? null : (slideQ?.answer_options.find((o) => o.is_correct)?.id ?? null)
  const slideCorrectIds = slideQ?.type === 'multi_select' ? slideQ.answer_options.filter((o) => o.is_correct).map((o) => o.id) : []
  const gradedHistory = history.filter((h) => h.isGraded)
  const correctCount = gradedHistory.filter((h) => h.isCorrect).length
  const missedCount = gradedHistory.filter((h) => !h.isCorrect).length

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <ClassroomBackdrop />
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
          <Link to={`/quiz/${quizId}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('nav.backEditor')}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-9 items-center rounded-xl border border-[#C9DBD7] bg-[#E8F1EF] p-0.5 dark:border-[#2C4B51] dark:bg-[#0F1E21]" role="group">
              {(['slides', 'flashcards', 'practice'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => switchMode(m)}
                  className={`h-full whitespace-nowrap rounded-lg px-3 text-xs font-bold transition duration-150 ${
                    mode === m
                      ? 'bg-white text-teal-800 shadow-xs dark:bg-teal-600 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {m === 'slides' ? t('preview.modeSlides') : m === 'flashcards' ? t('preview.modeFlashcards') : t('preview.modePractice')}
                </button>
              ))}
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
        ) : mode === 'flashcards' ? (
          <FlashcardsView questions={questions} />
        ) : mode === 'slides' && slideQ ? (
          <Card className="mx-auto max-w-3xl space-y-6 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-500 tabular-nums dark:text-slate-400">
                {t('preview.progress', { i: index + 1, n: questions.length })} · {questionTypeLabel(slideQ.type, t as never)}
                {slideQ.type !== 'slide' && ` · ${t('editor.seconds', { n: slideQ.time_limit_s })}`}
              </p>
              <div className="flex items-center gap-2">
                <ReadAloudButton text={slideQ.prompt} compact />
                {slideQ.type !== 'slide' && slideQ.type !== 'poll' && slideQ.type !== 'open_ended' && (
                  <Button variant="outline" onClick={() => setShowAnswer(!showAnswer)}>
                    {showAnswer ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    {showAnswer ? t('preview.hideAnswer') : t('preview.showAnswer')}
                  </Button>
                )}
              </div>
            </div>
            {isSafeImageUrl(slideQ.image_url) && (
              <img src={slideQ.image_url!} alt="" referrerPolicy="no-referrer" className="mx-auto max-h-60 rounded-xl object-contain" />
            )}
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{slideQ.prompt}</h1>
            {slideQ.answer_options.length > 0 && (
              <OptionGrid
                options={slideQ.answer_options}
                correct={showAnswer ? (slideQ.type === 'multi_select' ? null : slideCorrectId) : null}
                correctIds={showAnswer && slideQ.type === 'multi_select' ? slideCorrectIds : undefined}
              />
            )}
            {slideQ.type === 'fill_blank' && showAnswer && slideQ.accepted_answers && (
              <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                ✓ {slideQ.accepted_answers.join(' / ')}
              </p>
            )}
            {(showAnswer || slideQ.type === 'slide') && slideQ.explanation && (
              <div className="animate-fade-in-up rounded-xl bg-teal-50/80 px-4 py-3 text-sm text-teal-950 dark:bg-teal-950/50 dark:text-teal-100">
                {slideQ.type !== 'slide' && <p className="mb-1 text-xs font-bold">{t('play.explanationTitle')}</p>}
                <p>{slideQ.explanation}</p>
              </div>
            )}
            <div className="flex justify-between border-t border-[#E4EEEB] pt-4 dark:border-[#20393E]">
              <Button variant="outline" disabled={index === 0} onClick={() => { setIndex(index - 1); setShowAnswer(false) }}>
                {t('preview.prev')}
              </Button>
              <Button variant="outline" disabled={index === questions.length - 1} onClick={() => { setIndex(index + 1); setShowAnswer(false) }}>
                {t('preview.next')}
              </Button>
            </div>
          </Card>
        ) : stage === 'ready' ? (
          <Card className="animate-card-pop mx-auto max-w-2xl space-y-5 p-8 text-center">
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-teal-700 dark:text-teal-300">{title}</p>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">{t('preview.practiceStartTitle')}</h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t('preview.practiceStartDesc')}</p>
            </div>
            <p className="font-mono text-sm font-semibold text-slate-500 tabular-nums dark:text-slate-400">
              {t('dash.questionsCount', { n: questions.length })}
            </p>
            <div className="flex flex-wrap justify-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300">
              <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                <input type="checkbox" checked={shuffleQuestions} onChange={(e) => setShuffleQuestions(e.target.checked)} className="h-4 w-4 rounded accent-teal-700 dark:accent-teal-400" />
                <Shuffle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t('editor.shuffleQuestions')}</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 select-none">
                <input type="checkbox" checked={shuffleOptions} onChange={(e) => setShuffleOptions(e.target.checked)} className="h-4 w-4 rounded accent-teal-700 dark:accent-teal-400" />
                <Shuffle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t('editor.shuffleOptions')}</span>
              </label>
            </div>
            <div className="pt-2">
              <Button variant="amber" className="px-7 py-3 text-base font-bold" onClick={startPractice}>
                <Play className="h-4 w-4" aria-hidden="true" />
                {t('preview.practiceStartCta')}
              </Button>
            </div>
          </Card>
        ) : stage === 'redemption_prompt' && redemptionQ ? (
          <Card className="mx-auto max-w-xl animate-fade-in-up space-y-4 p-8 text-center">
            <Sparkles className="mx-auto h-12 w-12 text-amber-500" aria-hidden="true" />
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('redemption.title')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('redemption.desc')}</p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Button
                onClick={() => {
                  setPickedId(null)
                  setPickedIds([])
                  setTextInput('')
                  setAnswered(false)
                  setLastGain(null)
                  setStartedAt(performance.now())
                  setRemainingMs(redemptionQ.time_limit_s * 1000)
                  setStage('redemption')
                }}
              >
                {t('redemption.start')}
              </Button>
              <Button variant="outline" onClick={() => setStage('summary')}>
                {t('redemption.skip')}
              </Button>
            </div>
          </Card>
        ) : (stage === 'playing' || stage === 'redemption') && activeQuestion ? (
          <Card className="mx-auto max-w-3xl space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600 tabular-nums dark:text-slate-400">
              <span>
                {stage === 'redemption' ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    {t('redemption.title')}
                  </span>
                ) : (
                  t('preview.progress', { i: currentIdx + 1, n: deck.length })
                )}
              </span>
              <span className="flex items-center gap-3">
                <ReadAloudButton text={activeQuestion.prompt} compact />
                {streak >= 2 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                    <Flame className="h-4 w-4" aria-hidden="true" />
                    {t('streak.badge', { n: streak })}
                  </span>
                )}
                <span className="font-mono font-bold text-teal-700 dark:text-teal-300">{score} pts</span>
              </span>
            </div>

            {!answered && activeQuestion.type !== 'slide' && (
              <TimerBar remainingMs={remainingMs} totalMs={activeQuestion.time_limit_s * 1000} hurryText={t('host.hurry')} />
            )}

            {isSafeImageUrl(activeQuestion.image_url) && (
              <img src={activeQuestion.image_url!} alt="" referrerPolicy="no-referrer" className="mx-auto max-h-56 rounded-xl object-contain" />
            )}

            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{activeQuestion.prompt}</h1>

            {activeQuestion.type === 'slide' ? (
              <div className="space-y-4">
                {activeQuestion.explanation && (
                  <p className="rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                    {activeQuestion.explanation}
                  </p>
                )}
                <Button onClick={nextPracticeQuestion}>{t('play.slideReady')}</Button>
              </div>
            ) : (activeQuestion.type === 'multiple_choice' || activeQuestion.type === 'true_false' || activeQuestion.type === 'poll') ? (
              <OptionGrid
                options={activeQuestion.options}
                selected={pickedId}
                disabled={answered}
                correct={answered && activeQuestion.type !== 'poll' ? activeQuestion.correctId : null}
                onPick={pickSingleOption}
              />
            ) : activeQuestion.type === 'multi_select' ? (
              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t('play.multiSelectHint')}</p>
                <OptionGrid
                  options={activeQuestion.options}
                  multiSelect
                  selectedIds={pickedIds}
                  disabled={answered}
                  correctIds={answered ? activeQuestion.correctIds : undefined}
                  onPick={toggleMultiOption}
                />
                {!answered && (
                  <Button disabled={pickedIds.length === 0} onClick={submitMultiSelect}>
                    {t('play.submitAnswer')}
                  </Button>
                )}
              </div>
            ) : (
              <form
                onSubmit={(e) => { e.preventDefault(); submitTextAnswer() }}
                className="space-y-3"
              >
                {activeQuestion.type === 'open_ended' ? (
                  <textarea
                    rows={3}
                    value={textInput}
                    disabled={answered}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={t('play.openEndedPlaceholder')}
                    className="w-full rounded-xl border border-[#C9DBD7] bg-white px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-3 focus:ring-teal-500/15 dark:border-[#2C4B51] dark:bg-[#0F1E21] dark:text-slate-100"
                  />
                ) : (
                  <Input
                    value={textInput}
                    disabled={answered}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={t('play.fillBlankPlaceholder')}
                    className="text-base"
                  />
                )}
                {!answered && (
                  <Button type="submit" disabled={!textInput.trim()}>
                    {t('play.submitAnswer')}
                  </Button>
                )}
              </form>
            )}

            {answered && lastGain && activeQuestion.type !== 'slide' && (
              <div className={`space-y-3 border-t border-[#E4EEEB] pt-4 dark:border-[#20393E] ${lastGain.isGraded && !lastGain.isCorrect && (pickedId || pickedIds.length > 0 || textInput.trim()) ? 'animate-shake-soft' : 'animate-fade-in-up'}`}>
                {activeQuestion.explanation && (
                  <div className="rounded-xl bg-teal-50/80 px-4 py-2.5 text-xs text-teal-950 dark:bg-teal-950/50 dark:text-teal-100">
                    <span className="font-bold">{t('play.explanationTitle')}: </span>
                    {activeQuestion.explanation}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {!lastGain.isGraded ? (
                      <CheckCircle2 className="animate-bounce-in h-7 w-7 text-teal-600 dark:text-teal-300" aria-hidden="true" />
                    ) : lastGain.isCorrect ? (
                      <CheckCircle2 className="animate-bounce-in h-7 w-7 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (pickedId || pickedIds.length > 0 || textInput.trim()) ? (
                      <XCircle className="animate-bounce-in h-7 w-7 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    ) : (
                      <Clock className="animate-bounce-in h-7 w-7 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    )}
                    <div>
                      <p className="font-bold text-slate-900 dark:text-slate-100">
                        {activeQuestion.type === 'poll'
                          ? t('play.pollRecorded')
                          : activeQuestion.type === 'open_ended'
                            ? t('play.openEndedRecorded')
                            : lastGain.isCorrect
                              ? t('play.correct')
                              : (pickedId || pickedIds.length > 0 || textInput.trim())
                                ? t('play.wrong')
                                : t('play.unanswered')}
                      </p>
                      {activeQuestion.type === 'fill_blank' && !lastGain.isCorrect && activeQuestion.accepted_answers && (
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          {t('results.correctAnswer')}: {activeQuestion.accepted_answers.join(' / ')}
                        </p>
                      )}
                      {lastGain.isGraded && (
                        <p className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
                          {stage === 'redemption' && lastGain.isCorrect
                            ? t('redemption.bonusEarned', { n: lastGain.base })
                            : t('play.pointsGained', { n: lastGain.base + lastGain.bonus })}
                          {lastGain.bonus > 0 ? ` (${t('streak.bonus', { n: lastGain.bonus })})` : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <Button variant="amber" onClick={nextPracticeQuestion}>
                    {stage === 'redemption' || currentIdx + 1 >= deck.length ? t('preview.practiceFinish') : t('preview.practiceNext')}
                  </Button>
                </div>
              </div>
            )}
          </Card>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            <Card className="animate-card-pop space-y-5 p-7 text-center">
              <div className="space-y-1">
                <p className="text-xs font-bold text-teal-700 dark:text-teal-300">{title}</p>
                <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">{t('preview.practiceSummaryTitle')}</h1>
                <p className="text-sm text-slate-600 tabular-nums dark:text-slate-400">
                  {t('preview.practiceCorrectCount', { c: correctCount, t: gradedHistory.length })}
                </p>
                {redemptionBonus > 0 && (
                  <p className="text-xs font-bold text-amber-700 dark:text-amber-400">
                    {t('redemption.bonusEarned', { n: redemptionBonus })}
                  </p>
                )}
              </div>
              <div className="grid grid-cols-3 divide-x divide-[#DAE7E4] rounded-2xl border border-[#DAE7E4] dark:divide-[#223B40] dark:border-[#223B40]">
                <div className="py-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t('preview.practiceScore')}</p>
                  <p className="mt-0.5 font-mono text-2xl font-bold text-teal-700 tabular-nums dark:text-teal-300">{score}</p>
                </div>
                <div className="py-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t('preview.practiceAccuracy')}</p>
                  <p className="mt-0.5 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
                    {accuracy(correctCount, gradedHistory.length)}%
                  </p>
                </div>
                <div className="py-4">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t('preview.practiceBestStreak')}</p>
                  <p className="mt-0.5 font-mono text-2xl font-bold text-amber-600 tabular-nums dark:text-amber-400">{bestStreak}x</p>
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
                <Button variant="outline" onClick={() => switchMode('flashcards')}>
                  {t('preview.modeFlashcards')}
                </Button>
              </div>
            </Card>

            <section className="space-y-2.5">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{t('preview.practiceReview')}</h2>
              {history.map((item, idx) => (
                <Card key={`${item.question.id}-${idx}`} className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      <span className="font-mono text-slate-400 tabular-nums dark:text-slate-500">{idx + 1}.</span> {item.question.prompt}
                    </p>
                    {item.isGraded ? (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {item.isCorrect ? (
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">✓ {item.chosenLabel ?? item.correctLabel}</span>
                        ) : (
                          <>
                            <span className="font-medium text-rose-700 dark:text-rose-400">✕ {item.chosenLabel ?? t('play.unanswered')}</span>
                            {item.correctLabel && (
                              <>
                                {' · '}
                                <span className="font-semibold text-emerald-700 dark:text-emerald-400">✓ {item.correctLabel}</span>
                              </>
                            )}
                          </>
                        )}
                      </p>
                    ) : (
                      <p className="text-xs text-slate-600 dark:text-slate-400">{item.chosenLabel ?? '—'}</p>
                    )}
                    {item.question.explanation && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.question.explanation}</p>
                    )}
                  </div>
                  {item.isGraded && (
                    <span className="shrink-0 font-mono text-xs font-bold text-teal-700 tabular-nums dark:text-teal-300">
                      +{item.gained}
                    </span>
                  )}
                </Card>
              ))}
            </section>
          </div>
        )}
      </Page>
    </div>
  )
}

import { CheckCircle2, ChevronLeft, ChevronRight, RotateCcw, Shuffle } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { ReadAloudButton } from '../../components/ReadAloudButton'
import { Button, Card } from '../../components/ui'
import { useI18n } from '../../lib/i18n'
import type { Question } from '../../lib/types'
import { isSafeImageUrl } from '../live/grading'
import { shuffleArray } from '../live/scoring'

function getCardBack(q: Question): string {
  if (q.type === 'fill_blank') return (q.accepted_answers ?? []).join(' / ') || '—'
  if (q.type === 'slide') return q.explanation || '—'
  if (q.type === 'poll') return q.answer_options.map((o) => o.text).join(' · ')
  if (q.type === 'open_ended') return q.explanation || '—'
  const correct = q.answer_options.filter((o) => o.is_correct).map((o) => o.text)
  return correct.join(', ') || '—'
}

export function FlashcardsView({ questions }: { questions: Question[] }) {
  const { t } = useI18n()
  const [deck, setDeck] = useState<Question[]>(() => questions)
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [knownIds, setKnownIds] = useState<Set<string>>(new Set())
  const [learningIds, setLearningIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    setDeck(questions)
    setIndex(0)
    setFlipped(false)
    setKnownIds(new Set())
    setLearningIds(new Set())
  }, [questions])

  const current = deck[index]
  const done = deck.length > 0 && knownIds.size >= deck.length

  const go = useCallback((delta: number) => {
    setFlipped(false)
    setIndex((i) => Math.min(Math.max(0, i + delta), Math.max(0, deck.length - 1)))
  }, [deck.length])

  const mark = useCallback((kind: 'known' | 'learning') => {
    if (!current) return
    if (kind === 'known') {
      setKnownIds((prev) => new Set(prev).add(current.id))
      setLearningIds((prev) => {
        const next = new Set(prev)
        next.delete(current.id)
        return next
      })
    } else {
      setLearningIds((prev) => new Set(prev).add(current.id))
      setKnownIds((prev) => {
        const next = new Set(prev)
        next.delete(current.id)
        return next
      })
    }
    if (index + 1 < deck.length) {
      setFlipped(false)
      setIndex(index + 1)
    }
  }, [current, index, deck.length])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') return
        e.preventDefault()
        setFlipped((f) => !f)
      } else if (e.key === 'ArrowRight') {
        go(1)
      } else if (e.key === 'ArrowLeft') {
        go(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  const shuffleDeck = () => {
    setDeck((d) => shuffleArray(d))
    setIndex(0)
    setFlipped(false)
  }

  const restartAll = () => {
    setDeck(questions)
    setIndex(0)
    setFlipped(false)
    setKnownIds(new Set())
    setLearningIds(new Set())
  }

  const retryLearning = () => {
    const subset = questions.filter((q) => learningIds.has(q.id))
    if (subset.length === 0) return
    setDeck(subset)
    setIndex(0)
    setFlipped(false)
    setKnownIds(new Set())
    setLearningIds(new Set())
  }

  const progressRatio = deck.length > 0 ? Math.min(1, knownIds.size / deck.length) : 0

  if (done) {
    return (
      <Card className="animate-card-pop mx-auto max-w-2xl space-y-5 p-10 text-center">
        <div className="relative mx-auto inline-flex h-16 w-16 items-center justify-center">
          <span className="animate-pulse-ring absolute inset-0 rounded-full bg-emerald-400/35" aria-hidden="true" />
          <CheckCircle2 className="animate-bounce-in relative h-14 w-14 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('flash.completeTitle')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('flash.completeDesc')}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5">
          <Button onClick={restartAll}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('flash.reset')}
          </Button>
          <Button variant="outline" onClick={() => { shuffleDeck(); setKnownIds(new Set()); setLearningIds(new Set()) }}>
            <Shuffle className="h-4 w-4" aria-hidden="true" />
            {t('flash.shuffle')}
          </Button>
        </div>
      </Card>
    )
  }

  if (!current) return null
  const backText = getCardBack(current)

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600 tabular-nums dark:text-slate-400">
        <span>{t('preview.progress', { i: index + 1, n: deck.length })}</span>
        <div className="flex items-center gap-3">
          <span className="text-emerald-700 dark:text-emerald-400">
            {t('flash.progressLabel', { known: knownIds.size, total: deck.length })}
          </span>
          <Button variant="outline" onClick={shuffleDeck} className="min-h-[34px] px-2.5 py-1 text-xs">
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            {t('flash.shuffle')}
          </Button>
        </div>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#DCEAE6] dark:bg-[#193035]">
        <div
          className="h-full w-full origin-left rounded-full bg-emerald-600 transition-transform duration-300 dark:bg-emerald-400"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={() => setFlipped((f) => !f)}
        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setFlipped((f) => !f) } }}
        className="flashcard-scene cursor-pointer select-none focus-visible:rounded-3xl"
        aria-label={flipped ? t('flash.back') : t('flash.front')}
      >
        <div className={`flashcard-inner ${flipped ? 'is-flipped' : ''}`}>
          {/* Front Face */}
          <div className="flashcard-face loomway-surface flex min-h-[300px] flex-col rounded-3xl border-2 border-[#C9DBD7] p-6 text-center dark:border-[#2C4B51] sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <span className="w-9 shrink-0" aria-hidden="true" />
              <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                {t('flash.front')}
              </p>
              <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                <ReadAloudButton text={current.prompt} compact />
              </div>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center space-y-4 py-6">
              {isSafeImageUrl(current.image_url) && (
                <img
                  src={current.image_url!}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="mx-auto max-h-40 rounded-xl object-contain"
                />
              )}
              <p className="text-2xl font-bold leading-snug text-slate-900 break-words dark:text-slate-100 sm:text-3xl">{current.prompt}</p>
            </div>
            <p className="mt-auto pt-2 text-[11px] font-medium text-slate-400">{t('flash.hint')}</p>
          </div>

          {/* Back Face */}
          <div className="flashcard-face flashcard-back flex min-h-[300px] flex-col rounded-3xl border-2 border-teal-400/70 bg-gradient-to-br from-teal-50 to-emerald-50/80 p-6 text-center shadow-md dark:border-teal-500/60 dark:from-[#123035] dark:to-[#102926] sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <span className="w-9 shrink-0" aria-hidden="true" />
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                {t('flash.back')}
              </p>
              <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                <ReadAloudButton text={backText} compact />
              </div>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center space-y-3 py-6">
              <p className="text-2xl font-bold leading-snug text-teal-900 break-words dark:text-teal-100 sm:text-3xl">{backText}</p>
              {current.explanation && current.type !== 'slide' && (
                <p className="mx-auto max-w-lg text-sm leading-relaxed text-slate-700 break-words dark:text-slate-300">{current.explanation}</p>
              )}
            </div>
            <p className="mt-auto pt-2 text-[11px] font-medium text-teal-700/70 dark:text-teal-300/70">{t('flash.hint')}</p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button variant="outline" disabled={index === 0} onClick={() => go(-1)}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t('preview.prev')}
        </Button>

        <div className="flex gap-2">
          <Button variant="danger" onClick={() => mark('learning')}>
            {t('flash.stillLearning')}
          </Button>
          <Button
            onClick={() => mark('known')}
            className="bg-emerald-700 shadow-[0_3px_0_#065f46] hover:bg-emerald-600 dark:bg-emerald-500 dark:text-slate-950 dark:shadow-[0_3px_0_#047857] dark:hover:bg-emerald-400"
          >
            {t('flash.gotIt')}
          </Button>
        </div>

        <Button variant="outline" disabled={index === deck.length - 1} onClick={() => go(1)}>
          {t('preview.next')}
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      {learningIds.size > 0 && (
        <div className="flex justify-center pt-1">
          <Button variant="outline" onClick={retryLearning} className="text-xs">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t('flash.retryLearning', { n: learningIds.size })}
          </Button>
        </div>
      )}
    </div>
  )
}

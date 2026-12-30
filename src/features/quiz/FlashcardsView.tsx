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
      <Card className="mx-auto max-w-2xl space-y-5 p-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('flash.completeTitle')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('flash.completeDesc')}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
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
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-600 tabular-nums dark:text-slate-400">
        <span>{t('preview.progress', { i: index + 1, n: deck.length })}</span>
        <div className="flex items-center gap-3">
          <span className="text-emerald-700 dark:text-emerald-400">
            {t('flash.progressLabel', { known: knownIds.size, total: deck.length })}
          </span>
          <Button variant="outline" onClick={shuffleDeck} className="px-2.5 py-1 text-xs">
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            {t('flash.shuffle')}
          </Button>
        </div>
      </div>

      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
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
        className={`relative flex min-h-[280px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 p-8 text-center shadow-xs transition duration-200 select-none ${
          flipped
            ? 'border-indigo-300 bg-indigo-50/70 dark:border-indigo-700 dark:bg-indigo-950/40'
            : 'border-slate-200 bg-white hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
        }`}
      >
        <div className="absolute right-4 top-4" onClick={(e) => e.stopPropagation()}>
          <ReadAloudButton text={flipped ? backText : current.prompt} compact />
        </div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          {flipped ? t('flash.back') : t('flash.front')}
        </p>
        {!flipped ? (
          <div className="space-y-4">
            {isSafeImageUrl(current.image_url) && (
              <img src={current.image_url!} alt="" className="mx-auto max-h-36 rounded-lg object-contain" />
            )}
            <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{current.prompt}</p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-2xl font-bold text-indigo-800 dark:text-indigo-200 sm:text-3xl">{backText}</p>
            {current.explanation && current.type !== 'slide' && (
              <p className="mx-auto max-w-lg text-sm text-slate-600 dark:text-slate-300">{current.explanation}</p>
            )}
          </div>
        )}
        <p className="absolute bottom-3 text-[11px] text-slate-400">{t('flash.hint')}</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="outline" disabled={index === 0} onClick={() => go(-1)}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t('preview.prev')}
        </Button>

        <div className="flex gap-2">
          <Button
            variant="danger"
            onClick={() => mark('learning')}
          >
            {t('flash.stillLearning')}
          </Button>
          <Button
            onClick={() => mark('known')}
            className="bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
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

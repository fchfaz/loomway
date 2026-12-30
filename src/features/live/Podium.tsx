import { Trophy } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { Standing } from '../../lib/types'
import { getAvatar } from './avatars'

const confettiPieces = [
  { left: '6%', color: 'bg-teal-500', shape: 'h-3 w-2 rounded-xs', delay: '0ms', dur: '2.7s' },
  { left: '16%', color: 'bg-amber-400', shape: 'h-2.5 w-2.5 rounded-full', delay: '320ms', dur: '2.4s' },
  { left: '28%', color: 'bg-rose-500', shape: 'h-3 w-1.5 rounded-xs', delay: '140ms', dur: '2.9s' },
  { left: '40%', color: 'bg-sky-500', shape: 'h-2.5 w-2.5 rounded-xs', delay: '680ms', dur: '2.5s' },
  { left: '52%', color: 'bg-emerald-500', shape: 'h-3 w-1.5 rounded-xs', delay: '220ms', dur: '2.8s' },
  { left: '64%', color: 'bg-amber-500', shape: 'h-2.5 w-2.5 rounded-full', delay: '510ms', dur: '2.6s' },
  { left: '76%', color: 'bg-violet-500', shape: 'h-3 w-2 rounded-xs', delay: '90ms', dur: '3s' },
  { left: '86%', color: 'bg-rose-400', shape: 'h-2.5 w-2.5 rounded-full', delay: '430ms', dur: '2.5s' },
  { left: '94%', color: 'bg-teal-400', shape: 'h-3 w-1.5 rounded-xs', delay: '760ms', dur: '2.7s' },
]

export function Podium({ rows }: { rows: Standing[] }) {
  const { t } = useI18n()
  const top = rows.slice(0, 3)
  if (top.length === 0) return null

  const first = top[0]
  const second = top[1]
  const third = top[2]

  const slots = [
    second && {
      entry: second,
      place: 2,
      height: 'h-28 sm:h-34',
      bg: 'bg-gradient-to-b from-slate-200 to-slate-300 text-slate-900 dark:from-slate-600 dark:to-slate-700 dark:text-slate-100',
      delay: '180ms',
    },
    first && {
      entry: first,
      place: 1,
      height: 'h-38 sm:h-48',
      bg: 'bg-gradient-to-b from-teal-600 to-teal-800 text-white shadow-lg dark:from-teal-500 dark:to-teal-700',
      delay: '40ms',
    },
    third && {
      entry: third,
      place: 3,
      height: 'h-22 sm:h-26',
      bg: 'bg-gradient-to-b from-amber-300 to-amber-400 text-amber-950 dark:from-amber-600 dark:to-amber-700 dark:text-amber-50',
      delay: '310ms',
    },
  ].filter(Boolean) as Array<{
    entry: Standing
    place: number
    height: string
    bg: string
    delay: string
  }>

  return (
    <div className="loomway-surface relative overflow-hidden rounded-3xl border px-5 pb-0 pt-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-56 overflow-hidden">
        {confettiPieces.map((piece, i) => (
          <span
            key={i}
            className={`animate-confetti absolute top-0 ${piece.shape} ${piece.color}`}
            style={{ left: piece.left, animationDelay: piece.delay, animationDuration: piece.dur }}
          />
        ))}
      </div>

      <div className="relative z-10 mb-7 text-center">
        <div className="relative mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center">
          <span className="animate-pulse-ring absolute inset-0 rounded-full bg-amber-400/40" aria-hidden="true" />
          <span className="animate-bounce-in relative inline-flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600 shadow-sm dark:bg-amber-900/60 dark:text-amber-300">
            <Trophy className="h-7 w-7" aria-hidden="true" />
          </span>
        </div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 sm:text-3xl">{t('podium.title')}</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('podium.subtitle')}</p>
      </div>

      <div className="relative z-10 mx-auto flex max-w-xl items-end justify-center gap-3 sm:gap-5">
        {slots.map((slot) => {
          const avatar = getAvatar(slot.entry.avatar)
          return (
            <div
              key={slot.entry.nickname}
              className="animate-podium-rise flex min-w-0 flex-1 flex-col items-center"
              style={{ animationDelay: slot.delay }}
            >
              {avatar && (
                <span
                  aria-hidden="true"
                  className={`mb-2 inline-flex h-12 w-12 items-center justify-center rounded-full text-2xl shadow-sm ${avatar.bg} ${
                    slot.place === 1 ? 'animate-float-gentle ring-3 ring-amber-400' : ''
                  }`}
                >
                  {avatar.emoji}
                </span>
              )}
              <p className="mb-0.5 max-w-full truncate text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
                {slot.entry.nickname}
              </p>
              <p className="mb-2.5 font-mono text-xs font-semibold text-teal-700 tabular-nums dark:text-teal-300">
                {t('podium.points', { n: slot.entry.score })}
              </p>
              <div
                className={`flex w-full items-start justify-center rounded-t-2xl pt-4 ${slot.height} ${slot.bg}`}
              >
                <span className="font-mono text-4xl font-bold tabular-nums">{slot.place}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

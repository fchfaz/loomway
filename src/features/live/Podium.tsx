import { Trophy } from 'lucide-react'
import { useI18n } from '../../lib/i18n'
import type { Standing } from '../../lib/types'
import { getAvatar } from './avatars'

const confettiPieces = [
  { left: '10%', color: 'bg-indigo-500', delay: '0ms' },
  { left: '22%', color: 'bg-amber-400', delay: '120ms' },
  { left: '36%', color: 'bg-emerald-500', delay: '240ms' },
  { left: '49%', color: 'bg-rose-500', delay: '80ms' },
  { left: '63%', color: 'bg-sky-500', delay: '190ms' },
  { left: '78%', color: 'bg-amber-500', delay: '310ms' },
  { left: '90%', color: 'bg-indigo-600', delay: '150ms' },
]

export function Podium({ rows }: { rows: Standing[] }) {
  const { t } = useI18n()
  const top = rows.slice(0, 3)
  if (top.length === 0) return null

  const first = top[0]
  const second = top[1]
  const third = top[2]

  const slots = [
    second && { entry: second, place: 2, height: 'h-28 sm:h-32', bg: 'bg-slate-200 text-slate-900 dark:bg-slate-700 dark:text-slate-100', delay: '140ms' },
    first && { entry: first, place: 1, height: 'h-36 sm:h-44', bg: 'bg-indigo-700 text-white dark:bg-indigo-600', delay: '0ms' },
    third && { entry: third, place: 3, height: 'h-20 sm:h-24', bg: 'bg-amber-200 text-amber-950 dark:bg-amber-700 dark:text-amber-50', delay: '260ms' },
  ].filter(Boolean) as Array<{
    entry: Standing
    place: number
    height: string
    bg: string
    delay: string
  }>

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white px-5 pb-0 pt-7 dark:border-slate-800 dark:bg-slate-900">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-40 overflow-hidden">
        {confettiPieces.map((piece, i) => (
          <span
            key={i}
            className={`animate-confetti absolute top-0 h-2.5 w-1.5 rounded-xs ${piece.color}`}
            style={{ left: piece.left, animationDelay: piece.delay }}
          />
        ))}
      </div>

      <div className="relative z-10 mb-6 text-center">
        <div className="mx-auto mb-2 inline-flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
          <Trophy className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('podium.title')}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t('podium.subtitle')}</p>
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
                  className={`mb-1.5 inline-flex h-10 w-10 items-center justify-center rounded-full text-xl shadow-xs ${avatar.bg}`}
                >
                  {avatar.emoji}
                </span>
              )}
              <p className="mb-1 max-w-full truncate text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
                {slot.entry.nickname}
              </p>
              <p className="mb-2 font-mono text-xs font-medium text-slate-600 tabular-nums dark:text-slate-400">
                {t('podium.points', { n: slot.entry.score })}
              </p>
              <div
                className={`flex w-full items-start justify-center rounded-t-xl pt-4 ${slot.height} ${slot.bg}`}
              >
                <span className="font-mono text-3xl font-bold tabular-nums">{slot.place}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

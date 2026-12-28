import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useI18n } from '../../lib/i18n'

const variants = {
  primary: 'bg-indigo-700 text-white hover:bg-indigo-800 active:scale-[0.99] focus-visible:outline-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500',
  outline: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:scale-[0.99] focus-visible:outline-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800',
  ghost: 'text-slate-700 hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-slate-400 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white',
  danger: 'border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 active:scale-[0.99] focus-visible:outline-rose-500 dark:border-rose-900/60 dark:bg-slate-900 dark:text-rose-400 dark:hover:bg-rose-950/50',
}

export const buttonClass = (variant: keyof typeof variants = 'primary') =>
  `inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-sm font-medium transition duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]}`

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...props} />
}

export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500 ${className}`}
      {...props}
    />
  )
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-indigo-500 ${className}`}
      {...props}
    />
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-slate-200/90 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 ${className}`}>
      {children}
    </div>
  )
}

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return (
    <main className={`mx-auto w-full space-y-6 px-4 py-6 sm:px-6 ${narrow ? 'max-w-lg' : 'max-w-6xl'}`}>
      {children}
    </main>
  )
}

/** Three-zone top navigation bar (brand wordmark · concise links · single action). */
export function AppHeader({
  action,
  showTeacherNav = false,
}: {
  action?: ReactNode
  showTeacherNav?: boolean
}) {
  const { t } = useI18n()
  const { pathname } = useLocation()
  return (
    <header className="border-b border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <Link
          to={showTeacherNav ? '/' : '/login'}
          className="whitespace-nowrap shrink-0 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Loomway
        </Link>
        <nav className="hidden items-center gap-6 text-sm font-medium sm:flex">
          {showTeacherNav && (
            <Link
              to="/"
              className={`whitespace-nowrap shrink-0 transition hover:text-slate-900 dark:hover:text-white ${
                pathname === '/'
                  ? 'text-indigo-700 underline underline-offset-8 dark:text-indigo-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t('nav.dashboard')}
            </Link>
          )}
          <Link
            to="/join"
            className={`whitespace-nowrap shrink-0 transition hover:text-slate-900 dark:hover:text-white ${
              pathname === '/join'
                ? 'text-indigo-700 underline underline-offset-8 dark:text-indigo-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t('nav.join')}
          </Link>
        </nav>
        <div className="shrink-0">{action ?? <Link to="/join" className={buttonClass('outline')}>{t('nav.join')}</Link>}</div>
      </div>
    </header>
  )
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
      {message}
    </p>
  )
}

export function SuccessNote({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200">
      {message}
    </p>
  )
}

export function Loading() {
  const { t } = useI18n()
  return (
    <div className="flex items-center justify-center gap-2.5 py-14 text-sm text-slate-500 dark:text-slate-400">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-indigo-700 dark:border-slate-700 dark:border-t-indigo-400" aria-hidden="true" />
      <span>{t('nav.loading')}</span>
    </div>
  )
}

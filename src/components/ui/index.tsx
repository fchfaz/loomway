import { MoreHorizontal } from 'lucide-react'
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useI18n } from '../../lib/i18n'

const variants = {
  primary:
    'bg-teal-700 text-white shadow-[0_3px_0_#0f4c49] hover:bg-teal-600 focus-visible:outline-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:shadow-[0_3px_0_#0f766e] dark:hover:bg-teal-400',
  amber:
    'bg-amber-500 text-slate-950 shadow-[0_3px_0_#b45309] hover:bg-amber-400 focus-visible:outline-amber-600 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300',
  outline:
    'border border-[#C9DBD7] bg-white text-slate-800 hover:border-teal-500/60 hover:bg-teal-50/50 focus-visible:outline-teal-600 dark:border-[#2C4B51] dark:bg-[#122225] dark:text-slate-100 dark:hover:border-teal-400/60 dark:hover:bg-[#183034]',
  ghost:
    'text-slate-700 hover:bg-teal-900/5 hover:text-slate-950 focus-visible:outline-teal-600 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white',
  danger:
    'border border-rose-200 bg-white text-rose-700 hover:border-rose-300 hover:bg-rose-50 focus-visible:outline-rose-500 dark:border-rose-900/70 dark:bg-[#122225] dark:text-rose-300 dark:hover:bg-rose-950/50',
}

export const buttonClass = (variant: keyof typeof variants = 'primary') =>
  `tactile-btn inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-xl px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]}`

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
      className={`min-h-[42px] w-full rounded-xl border border-[#C9DBD7] bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition duration-150 focus:border-teal-600 focus:outline-none focus:ring-3 focus:ring-teal-500/15 dark:border-[#2C4B51] dark:bg-[#0F1E21] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400 dark:focus:ring-teal-400/20 ${className}`}
      {...props}
    />
  )
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`min-h-[42px] rounded-xl border border-[#C9DBD7] bg-white px-3 py-2 text-sm text-slate-900 transition duration-150 focus:border-teal-600 focus:outline-none focus:ring-3 focus:ring-teal-500/15 dark:border-[#2C4B51] dark:bg-[#0F1E21] dark:text-slate-100 dark:focus:border-teal-400 dark:focus:ring-teal-400/20 ${className}`}
      {...props}
    />
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`loomway-surface rounded-2xl border p-5 ${className}`}>
      {children}
    </div>
  )
}

export function Page({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  return (
    <main className={`relative z-10 mx-auto w-full space-y-6 px-4 py-6 sm:px-6 ${narrow ? 'max-w-xl' : 'max-w-6xl'}`}>
      {children}
    </main>
  )
}

/** Subtle floating geometric classroom motif behind pages — pointer-events-none, low contrast, eye-friendly. */
export function ClassroomBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden print:hidden">
      <div className="animate-orb-a absolute -left-24 -top-20 h-72 w-72 rounded-full bg-teal-300/18 blur-3xl dark:bg-teal-500/12" />
      <div className="animate-orb-b absolute -right-24 top-24 h-80 w-80 rounded-full bg-amber-300/14 blur-3xl dark:bg-amber-500/8" />
      <div className="animate-orb-a absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-sky-300/14 blur-3xl dark:bg-sky-500/10" />
      <svg
        className="animate-float-slow absolute right-[8%] top-[18%] hidden h-9 w-9 text-teal-600/15 dark:text-teal-300/12 lg:block"
        viewBox="0 0 40 40"
        fill="currentColor"
      >
        <path d="M20 4 L36 33 L4 33 Z" />
      </svg>
      <svg
        className="animate-float-gentle absolute left-[6%] top-[44%] hidden h-7 w-7 text-amber-500/20 dark:text-amber-300/14 lg:block"
        viewBox="0 0 40 40"
        fill="currentColor"
      >
        <circle cx="20" cy="20" r="14" />
      </svg>
      <svg
        className="animate-float-slow absolute right-[12%] bottom-[16%] hidden h-8 w-8 text-sky-600/16 dark:text-sky-300/12 lg:block"
        viewBox="0 0 40 40"
        fill="currentColor"
      >
        <rect x="8" y="8" width="24" height="24" rx="6" transform="rotate(45 20 20)" />
      </svg>
    </div>
  )
}

/** Compact geometric Loomway brand mark combining 4 classroom quiz shapes. */
export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="2" y="2" width="12.5" height="12.5" rx="4" fill="#0F766E" />
      <circle cx="23.75" cy="8.25" r="6.25" fill="#F59E0B" />
      <path d="M8.25 17.5 L14.5 29.5 L2 29.5 Z" fill="#E11D48" />
      <rect x="19.5" y="19.5" width="9" height="9" rx="2.5" transform="rotate(45 24 24)" fill="#0284C7" />
    </svg>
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
    <header className="sticky top-0 z-30 border-b border-[#CFE0DC]/80 bg-white/85 backdrop-blur-md dark:border-[#213B40]/90 dark:bg-[#0D1C1F]/85 print:hidden">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3 sm:px-6">
        <Link
          to={showTeacherNav ? '/' : '/login'}
          className="group inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <BrandMark className="h-7 w-7 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:rotate-6 group-hover:scale-105" />
          <span>Loomway</span>
        </Link>
        <nav className="hidden items-center gap-6 text-sm font-semibold sm:flex">
          {showTeacherNav && (
            <Link
              to="/"
              className={`relative whitespace-nowrap shrink-0 py-1 transition hover:text-teal-700 dark:hover:text-teal-300 ${
                pathname === '/'
                  ? 'text-teal-700 dark:text-teal-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t('nav.dashboard')}
              {pathname === '/' && (
                <span className="absolute inset-x-0 -bottom-[15px] h-0.5 rounded-full bg-teal-600 dark:bg-teal-400" aria-hidden="true" />
              )}
            </Link>
          )}
          <Link
            to="/join"
            className={`relative whitespace-nowrap shrink-0 py-1 transition hover:text-teal-700 dark:hover:text-teal-300 ${
              pathname === '/join'
                ? 'text-teal-700 dark:text-teal-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t('nav.join')}
            {pathname === '/join' && (
              <span className="absolute inset-x-0 -bottom-[15px] h-0.5 rounded-full bg-teal-600 dark:bg-teal-400" aria-hidden="true" />
            )}
          </Link>
        </nav>
        <div className="shrink-0">
          {action ?? <Link to="/join" className={buttonClass('outline')}>{t('nav.join')}</Link>}
        </div>
      </div>
    </header>
  )
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="animate-shake-soft rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
      {message}
    </p>
  )
}

export function SuccessNote({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="status" className="animate-fade-in-up rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200">
      {message}
    </p>
  )
}

export function Loading() {
  const { t } = useI18n()
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm font-medium text-slate-600 dark:text-slate-300">
      <div className="flex items-center gap-1.5" aria-hidden="true">
        <span className="h-3 w-3 animate-bounce rounded-full bg-rose-500 [animation-delay:-0.24s]" />
        <span className="h-3 w-3 animate-bounce rounded-full bg-sky-500 [animation-delay:-0.12s]" />
        <span className="h-3 w-3 animate-bounce rounded-full bg-amber-400" />
        <span className="h-3 w-3 animate-bounce rounded-full bg-teal-600 [animation-delay:0.12s]" />
      </div>
      <span>{t('nav.loading')}</span>
    </div>
  )
}

export interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'danger' | 'primary'
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Accessible in-app replacement for browser window.confirm(). */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useI18n()
  const cancelRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, busy, onCancel])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel()
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="animate-card-pop loomway-surface w-full max-w-md space-y-4 rounded-2xl border p-6 shadow-2xl"
      >
        <div className="space-y-1.5">
          <h2 id="confirm-dialog-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          <p id="confirm-dialog-desc" className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {description}
          </p>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            ref={cancelRef}
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={buttonClass('outline')}
          >
            {cancelLabel ?? t('nav.cancel')}
          </button>
          <Button
            variant={variant}
            disabled={busy}
            className={
              variant === 'danger'
                ? 'border-rose-600 bg-rose-600 text-white shadow-[0_3px_0_#9f1239] hover:bg-rose-500 hover:text-white dark:border-rose-500 dark:bg-rose-600 dark:text-white dark:hover:bg-rose-500'
                : ''
            }
            onClick={onConfirm}
          >
            {confirmLabel ?? t('nav.confirm')}
          </Button>
        </div>
      </div>
    </div>
  )
}

export interface ActionMenuItem {
  label: string
  icon?: ReactNode
  to?: string
  onClick?: () => void
  danger?: boolean
  disabled?: boolean
}

/** Compact dropdown menu for secondary quiz card and editor actions. */
export function ActionMenu({
  label,
  items,
  align = 'right',
  showLabel = false,
}: {
  label?: string
  items: ActionMenuItem[]
  align?: 'left' | 'right'
  showLabel?: boolean
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const menuLabel = label ?? t('nav.more')

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative inline-block">
      <Button
        variant="outline"
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        title={menuLabel}
        onClick={() => setOpen((v) => !v)}
        className={showLabel ? '' : 'px-2.5'}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        {showLabel && <span>{menuLabel}</span>}
      </Button>
      {open && (
        <div
          role="menu"
          className={`animate-card-pop absolute z-30 mt-2 min-w-48 overflow-hidden rounded-2xl border border-[#C9DBD7] bg-white py-1.5 shadow-xl dark:border-[#2C4B51] dark:bg-[#122225] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {items.map((item, idx) => {
            const baseClass = `flex min-h-[40px] w-full items-center gap-2.5 px-4 py-2 text-left text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
              item.danger
                ? 'text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/50'
                : 'text-slate-700 hover:bg-teal-50/70 hover:text-teal-900 dark:text-slate-200 dark:hover:bg-[#183034] dark:hover:text-white'
            }`
            if (item.to) {
              return (
                <Link
                  key={idx}
                  role="menuitem"
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className={baseClass}
                >
                  {item.icon && <span className="shrink-0 opacity-80">{item.icon}</span>}
                  <span>{item.label}</span>
                </Link>
              )
            }
            return (
              <button
                key={idx}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false)
                  item.onClick?.()
                }}
                className={baseClass}
              >
                {item.icon && <span className="shrink-0 opacity-80">{item.icon}</span>}
                <span>{item.label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

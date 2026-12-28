import { BarChart3, QrCode, Trophy } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { AppHeader, Button, Card, ErrorNote, Input, Page, SuccessNote } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { teacherClient } from '../../lib/supabase'
import { ThemeToggle } from '../../lib/theme'
import { useSession } from './AuthProvider'

export function LoginPage() {
  const session = useSession()
  const { t, lang } = useI18n()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [register, setRegister] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (session && !session.user.is_anonymous) return <Navigate to={from} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email'))
    const password = String(form.get('password'))
    setBusy(true); setError(null); setInfo(null)
    const { data, error } = register
      ? await teacherClient.auth.signUp({ email, password, options: { data: { display_name: String(form.get('name')) } } })
      : await teacherClient.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setError(errorText(error, lang))
    else if (register && !data.session) setInfo(t('login.checkEmail'))
  }

  async function google() {
    const { error } = await teacherClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
    if (error) setError(errorText(error, lang))
  }

  const features = [
    { icon: QrCode, title: t('login.feature1Title'), desc: t('login.feature1Desc') },
    { icon: Trophy, title: t('login.feature2Title'), desc: t('login.feature2Desc') },
    { icon: BarChart3, title: t('login.feature3Title'), desc: t('login.feature3Desc') },
  ]

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950">
      <AppHeader />
      <Page>
        <div className="flex items-center justify-end gap-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>
        <div className="grid items-center gap-10 py-4 lg:grid-cols-12 lg:py-10">
          <div className="space-y-8 lg:col-span-7">
            <div className="space-y-4">
              <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-5xl">
                Loomway
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-400">
                {t('login.subtitle')}
              </p>
            </div>
            <div className="grid gap-6 border-t border-slate-200 pt-6 dark:border-slate-800 sm:grid-cols-3">
              {features.map((f) => (
                <div key={f.title} className="space-y-1.5">
                  <f.icon className="h-5 w-5 text-indigo-700 dark:text-indigo-400" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{f.title}</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <Card className="space-y-4 p-6">
              <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                {register ? t('login.registerTitle') : t('login.signInTitle')}
              </h2>
              <form onSubmit={submit} className="space-y-3">
                {register && (
                  <Input name="name" placeholder={t('login.namePlaceholder')} required maxLength={60} />
                )}
                <Input name="email" type="email" placeholder={t('login.emailPlaceholder')} required autoComplete="email" />
                <Input
                  name="password"
                  type="password"
                  placeholder={t('login.passwordPlaceholder')}
                  required
                  minLength={8}
                  autoComplete={register ? 'new-password' : 'current-password'}
                />
                <Button type="submit" className="w-full py-2.5" disabled={busy}>
                  {register ? t('login.registerCta') : t('login.signInCta')}
                </Button>
              </form>
              <Button variant="outline" className="w-full" onClick={() => void google()}>
                {t('login.googleCta')}
              </Button>
              <ErrorNote message={error} />
              <SuccessNote message={info} />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm dark:border-slate-800">
                <button
                  type="button"
                  className="font-medium text-indigo-700 hover:underline dark:text-indigo-400"
                  onClick={() => { setRegister(!register); setError(null); setInfo(null) }}
                >
                  {register ? t('login.haveAccount') : t('login.noAccount')}
                </button>
              </div>
            </Card>
            <p className="mt-4 text-center text-sm text-slate-600 dark:text-slate-400">
              {t('login.playerPrompt')}{' '}
              <Link to="/join" className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
                {t('login.playerLink')}
              </Link>
            </p>
          </div>
        </div>
      </Page>
    </div>
  )
}

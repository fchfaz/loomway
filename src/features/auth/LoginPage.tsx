import { BarChart3, QrCode, Sparkles, Trophy } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import loginHeroImg from '../../assets/images/login_hero_quiz_1798612200940.jpg'
import { AppHeader, Button, Card, ClassroomBackdrop, ErrorNote, Input, Page, SuccessNote } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { LanguageToggle, useI18n } from '../../lib/i18n'
import { isLocalMode, teacherClient } from '../../lib/supabase'
import { ThemeToggle } from '../../lib/theme'
import { importQuizTemplate, QUIZ_TEMPLATES } from '../quiz/templates'
import { useSession } from './AuthProvider'

export function LoginPage() {
  const session = useSession()
  const { t, lang } = useI18n()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [register, setRegister] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [seedingDemo, setSeedingDemo] = useState(false)
  if (session && !session.user.is_anonymous && !seedingDemo) return <Navigate to={from} replace />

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

  async function tryDemoTeacher() {
    setBusy(true); setSeedingDemo(true); setError(null); setInfo(null)
    const demoEmail = 'demo@loomway.local'
    const demoPass = 'loomway-demo-2026'
    const signInRes = await teacherClient.auth.signInWithPassword({ email: demoEmail, password: demoPass })
    let authError = signInRes.error
    if (authError) {
      const signUpRes = await teacherClient.auth.signUp({
        email: demoEmail,
        password: demoPass,
        options: { data: { display_name: lang === 'en' ? 'Demo Teacher' : 'Pengajar Demo' } },
      })
      authError = signUpRes.error
    }
    if (authError) {
      setSeedingDemo(false)
      setBusy(false)
      setError(errorText(authError, lang))
      return
    }
    try {
      const existing = await teacherClient.from('quizzes').select('id').limit(1)
      if (!existing.error && Array.isArray(existing.data) && existing.data.length === 0 && QUIZ_TEMPLATES[0]) {
        await importQuizTemplate(QUIZ_TEMPLATES[0])
      }
    } catch {
      // ignore seed failures; teacher can still import templates from dashboard
    }
    setSeedingDemo(false)
    setBusy(false)
  }

  const features = [
    { icon: QrCode, color: 'bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-300', title: t('login.feature1Title'), desc: t('login.feature1Desc') },
    { icon: Trophy, color: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300', title: t('login.feature2Title'), desc: t('login.feature2Desc') },
    { icon: BarChart3, color: 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300', title: t('login.feature3Title'), desc: t('login.feature3Desc') },
  ]

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <ClassroomBackdrop />
      <AppHeader />
      <Page>
        <div className="flex items-center justify-end gap-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>
        <div className="grid items-stretch gap-8 py-2 lg:grid-cols-12 lg:gap-10 lg:py-6">
          <div className="animate-fade-in-up flex flex-col justify-between gap-6 lg:col-span-7">
            <div className="space-y-4">
              <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-5xl">
                Loomway
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
                {t('login.subtitle')}
              </p>
            </div>

            <div className="group relative overflow-hidden rounded-3xl border border-[#CFE0DC] bg-[#EDF5F3] p-2 shadow-sm dark:border-[#244147] dark:bg-[#13262A]">
              <img
                src={loginHeroImg}
                alt={t('login.subtitle')}
                referrerPolicy="no-referrer"
                className="aspect-[4/3] w-full rounded-2xl object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.02]"
              />
            </div>

            <div className="grid gap-5 border-t border-[#D2E2DE] pt-5 dark:border-[#223B40] sm:grid-cols-3">
              {features.map((f, idx) => (
                <div
                  key={f.title}
                  className="animate-card-pop space-y-2"
                  style={{ animationDelay: `${idx * 80}ms` }}
                >
                  <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${f.color}`}>
                    <f.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">{f.title}</h2>
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-center lg:col-span-5">
            <Card className="animate-card-pop space-y-5 p-6 sm:p-7">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {register ? t('login.registerTitle') : t('login.signInTitle')}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {lang === 'en'
                    ? 'Build interactive quizzes and run them live in seconds.'
                    : 'Buat kuis interaktif dan jalankan langsung di kelas dalam hitungan detik.'}
                </p>
              </div>
              <form onSubmit={submit} className="space-y-3.5">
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
                <Button type="submit" className="w-full py-2.5 text-base" disabled={busy}>
                  {register ? t('login.registerCta') : t('login.signInCta')}
                </Button>
              </form>
              {isLocalMode ? (
                <div className="space-y-2 border-t border-[#DFECE9] pt-4 dark:border-[#223B40]">
                  <Button variant="amber" className="w-full py-2.5" disabled={busy} onClick={() => void tryDemoTeacher()}>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    {t('login.tryDemo')}
                  </Button>
                  <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                    {t('login.demoHint')}
                  </p>
                </div>
              ) : (
                <Button variant="outline" className="w-full" onClick={() => void google()}>
                  {t('login.googleCta')}
                </Button>
              )}
              <ErrorNote message={error} />
              <SuccessNote message={info} />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DFECE9] pt-4 text-sm dark:border-[#223B40]">
                <button
                  type="button"
                  className="font-semibold text-teal-700 hover:underline dark:text-teal-300"
                  onClick={() => { setRegister(!register); setError(null); setInfo(null) }}
                >
                  {register ? t('login.haveAccount') : t('login.noAccount')}
                </button>
              </div>
            </Card>
            <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
              {t('login.playerPrompt')}{' '}
              <Link to="/join" className="font-bold text-teal-700 hover:underline dark:text-teal-300">
                {t('login.playerLink')}
              </Link>
            </p>
          </div>
        </div>
      </Page>
    </div>
  )
}

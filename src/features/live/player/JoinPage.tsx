import { Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import joinBannerImg from '../../../assets/images/join_lobby_banner_1798612202800.jpg'
import { AppHeader, Button, Card, ClassroomBackdrop, ErrorNote, Input, Page } from '../../../components/ui'
import { errorText } from '../../../lib/errors'
import { LanguageToggle, useI18n } from '../../../lib/i18n'
import { playerClient as db } from '../../../lib/supabase'
import { ThemeToggle } from '../../../lib/theme'
import { AVATAR_OPTIONS, readSavedAvatar, saveAvatar } from '../avatars'

export function JoinPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { t, lang } = useI18n()
  const initialPin = (searchParams.get('pin') ?? '').replace(/\D/g, '').slice(0, 6)
  const [pin, setPin] = useState(initialPin)
  const [avatar, setAvatar] = useState<string>(readSavedAvatar)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const pickAvatar = (id: string) => {
    setAvatar(id)
    saveAvatar(id)
  }

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true); setError(null)
    try {
      let { data: { session } } = await db.auth.getSession()
      if (session) {
        const { error } = await db.auth.getUser()
        if (error && [401, 403, 404].includes(error.status ?? 0)) {
          await db.auth.signOut({ scope: 'local' })
          session = null
        }
      }
      if (!session) {
        const { error } = await db.auth.signInAnonymously()
        if (error) throw error
      }
      const cleanPin = pin.replace(/\s/g, '')
      const { data, error } = await db.rpc('join_session', {
        p_pin: cleanPin,
        p_nickname: String(form.get('nickname')),
        p_avatar: avatar,
      })
      if (error) throw error
      navigate(`/play/${data}`)
    } catch (e) {
      setError(errorText(e, lang))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <ClassroomBackdrop />
      <AppHeader
        action={
          <Link to="/login" className="text-sm font-bold text-teal-700 hover:underline whitespace-nowrap shrink-0 dark:text-teal-300">
            {t('join.teacherLink')}
          </Link>
        }
      />
      <Page narrow>
        <div className="flex items-center justify-end gap-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>
        <Card className="animate-card-pop overflow-hidden p-0">
          <div className="border-b border-[#DCEAE6] bg-[#EDF5F3] p-3 dark:border-[#244147] dark:bg-[#13262A]">
            <img
              src={joinBannerImg}
              alt={t('join.title')}
              referrerPolicy="no-referrer"
              className="aspect-[16/7] w-full rounded-xl object-cover"
            />
          </div>
          <div className="space-y-5 p-6">
            <div className="space-y-1 text-center">
              <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100">{t('join.title')}</h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t('join.subtitle')}</p>
            </div>
            <form onSubmit={join} className="space-y-4">
              <label className="block space-y-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
                <span>{t('join.pinLabel')}</span>
                <Input
                  name="pin"
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/[^\d\s]/g, '').slice(0, 7))}
                  placeholder={t('join.pinPlaceholder')}
                  inputMode="numeric"
                  required
                  maxLength={7}
                  className="py-3.5 text-center font-mono text-3xl font-bold tracking-[0.22em] text-teal-800 dark:text-teal-200"
                />
              </label>
              <label className="block space-y-1.5 text-sm font-semibold text-slate-700 dark:text-slate-300">
                <span>{t('join.nicknameLabel')}</span>
                <Input
                  name="nickname"
                  placeholder={t('join.nicknamePlaceholder')}
                  required
                  minLength={2}
                  maxLength={20}
                  autoFocus={initialPin.length === 6}
                  className="py-3 text-base font-medium"
                />
              </label>

              <fieldset className="space-y-2.5">
                <legend className="text-sm font-semibold text-slate-700 dark:text-slate-300">{t('join.avatarLabel')}</legend>
                <div className="grid grid-cols-6 gap-2.5">
                  {AVATAR_OPTIONS.map((item) => {
                    const active = avatar === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => pickAvatar(item.id)}
                        aria-label={item.label}
                        aria-pressed={active}
                        className={`tactile-btn flex h-12 items-center justify-center rounded-2xl text-2xl ${item.bg} ${
                          active
                            ? 'scale-105 ring-3 ring-teal-600 ring-offset-2 ring-offset-white dark:ring-teal-400 dark:ring-offset-[#122225]'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      >
                        <span className={active ? 'animate-bounce-in' : ''}>{item.emoji}</span>
                      </button>
                    )
                  })}
                </div>
              </fieldset>

              <Button type="submit" variant="amber" className="w-full py-3.5 text-base font-bold" disabled={busy}>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {t('join.submit')}
              </Button>
              <ErrorNote message={error} />
            </form>
          </div>
        </Card>
      </Page>
    </div>
  )
}

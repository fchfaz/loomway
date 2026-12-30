import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AppHeader, Button, Card, ErrorNote, Input, Page } from '../../../components/ui'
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
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950">
      <AppHeader
        action={
          <Link to="/login" className="text-sm font-medium text-indigo-700 hover:underline whitespace-nowrap shrink-0 dark:text-indigo-400">
            {t('join.teacherLink')}
          </Link>
        }
      />
      <Page narrow>
        <div className="flex items-center justify-end gap-2">
          <ThemeToggle />
          <LanguageToggle />
        </div>
        <Card className="space-y-5 p-6">
          <div className="space-y-1 text-center">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t('join.title')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{t('join.subtitle')}</p>
          </div>
          <form onSubmit={join} className="space-y-4">
            <label className="block space-y-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
              <span>{t('join.pinLabel')}</span>
              <Input
                name="pin"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/[^\d\s]/g, '').slice(0, 7))}
                placeholder={t('join.pinPlaceholder')}
                inputMode="numeric"
                required
                maxLength={7}
                className="py-3 text-center font-mono text-3xl font-semibold tracking-[0.2em]"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
              <span>{t('join.nicknameLabel')}</span>
              <Input
                name="nickname"
                placeholder={t('join.nicknamePlaceholder')}
                required
                minLength={2}
                maxLength={20}
                autoFocus={initialPin.length === 6}
                className="py-2.5 text-base"
              />
            </label>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-slate-700 dark:text-slate-300">{t('join.avatarLabel')}</legend>
              <div className="grid grid-cols-6 gap-2">
                {AVATAR_OPTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => pickAvatar(item.id)}
                    aria-label={item.label}
                    aria-pressed={avatar === item.id}
                    className={`flex h-11 items-center justify-center rounded-xl text-xl transition ${item.bg} ${
                      avatar === item.id
                        ? 'ring-2 ring-indigo-700 ring-offset-2 dark:ring-indigo-400 dark:ring-offset-slate-900'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {item.emoji}
                  </button>
                ))}
              </div>
            </fieldset>

            <Button type="submit" className="w-full py-3 text-base" disabled={busy}>
              {t('join.submit')}
            </Button>
            <ErrorNote message={error} />
          </form>
        </Card>
      </Page>
    </div>
  )
}

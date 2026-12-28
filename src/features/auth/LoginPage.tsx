import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Button, Card, ErrorNote, Input, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { teacherClient } from '../../lib/supabase'
import { useSession } from './AuthProvider'

export function LoginPage() {
  const session = useSession()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const [register, setRegister] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  if (session && !session.user.is_anonymous) return <Navigate to={from} replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email'))
    const password = String(form.get('password'))
    setBusy(true); setError(null); setInfo('')
    const { data, error } = register
      ? await teacherClient.auth.signUp({ email, password, options: { data: { display_name: String(form.get('name')) } } })
      : await teacherClient.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setError(errorText(error))
    else if (register && !data.session) setInfo('Cek email Anda untuk mengonfirmasi akun.')
  }

  async function google() {
    const { error } = await teacherClient.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
    if (error) setError(errorText(error))
  }

  return (
    <Page narrow>
      <h1 className="text-2xl font-bold">Loomway</h1>
      <Card className="space-y-3">
        <h2 className="font-semibold">{register ? 'Daftar sebagai pengajar' : 'Masuk sebagai pengajar'}</h2>
        <form onSubmit={submit} className="space-y-3">
          {register && <Input name="name" placeholder="Nama Anda" required maxLength={60} />}
          <Input name="email" type="email" placeholder="Email" required autoComplete="email" />
          <Input name="password" type="password" placeholder="Kata sandi" required minLength={8}
            autoComplete={register ? 'new-password' : 'current-password'} />
          <Button type="submit" className="w-full" disabled={busy}>{register ? 'Daftar' : 'Masuk'}</Button>
        </form>
        <Button variant="outline" className="w-full" onClick={google}>Lanjutkan dengan Google</Button>
        <ErrorNote message={error} />
        {info && <p className="text-sm text-emerald-700">{info}</p>}
        <button type="button" className="text-sm text-indigo-700 underline" onClick={() => setRegister(!register)}>
          {register ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar'}
        </button>
      </Card>
      <p className="text-center text-sm">Peserta? <Link to="/join" className="text-indigo-700 underline">Gabung dengan PIN</Link></p>
    </Page>
  )
}

import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, ErrorNote, Input, Page } from '../../../components/ui'
import { errorText } from '../../../lib/errors'
import { playerClient as db } from '../../../lib/supabase'

export function JoinPage() {
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true); setError(null)
    try {
      let { data: { session } } = await db.auth.getSession()
      if (session) {
        // Sesi lama dari project Supabase lain (atau sebelum database direset) harus dibuang.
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
      const { data, error } = await db.rpc('join_session', {
        p_pin: String(form.get('pin')).replace(/\s/g, ''), p_nickname: String(form.get('nickname')),
      })
      if (error) throw error
      navigate(`/play/${data}`)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page narrow>
      <h1 className="text-2xl font-bold">Gabung kuis</h1>
      <Card>
        <form onSubmit={join} className="space-y-3">
          <Input name="pin" placeholder="PIN 6 digit" inputMode="numeric" required maxLength={7} className="text-center text-2xl tracking-widest" />
          <Input name="nickname" placeholder="Nama panggilan" required minLength={2} maxLength={20} />
          <Button type="submit" className="w-full" disabled={busy}>Gabung</Button>
          <ErrorNote message={error} />
        </form>
      </Card>
    </Page>
  )
}

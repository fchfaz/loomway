import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, buttonClass, Card, ErrorNote, Loading, Page } from '../../../components/ui'
import { errorCode, errorText } from '../../../lib/errors'
import { teacherClient as db } from '../../../lib/supabase'
import { Leaderboard } from '../Leaderboard'
import { OptionGrid } from '../OptionGrid'
import { useCountdown, useLiveSession } from '../useLiveSession'

export function HostPage() {
  const { sessionId = '' } = useParams()
  const { snapshot, error, refetch } = useLiveSession(db, sessionId, true)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const s = snapshot?.state
  const opening = useCountdown(snapshot, s?.opens_at)
  const left = useCountdown(snapshot, s?.closes_at)

  const call = useCallback(async (fn: string, args: Record<string, unknown>) => {
    setBusy(true); setActionError(null)
    const { error } = await db.rpc(fn, args)
    if (error && errorCode(error) !== 'stale_state') setActionError(errorText(error))
    await refetch()
    setBusy(false)
  }, [refetch])
  const version = s?.version
  const advance = useCallback(
    (action: string) => call('advance_session', { p_session_id: sessionId, p_expected_version: version, p_action: action }),
    [call, sessionId, version])

  // Tutup otomatis setelah waktu habis (+1 detik toleransi jaringan yang sama dengan server).
  const status = s?.status
  useEffect(() => {
    if (status !== 'question' || left === null || left > 0) return
    const timer = window.setTimeout(() => void advance('close'), 1100)
    return () => window.clearTimeout(timer)
  }, [status, left === 0, advance]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!s) return <Page><ErrorNote message={error} />{!error && <Loading />}<Link to="/">← Dashboard</Link></Page>
  const people = s.participants ?? []
  const joinOpen = s.status !== 'finished'

  return (
    <Page>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{s.title}</h1>
        {joinOpen && <p>PIN <span className="text-3xl font-bold tracking-widest">{s.pin}</span></p>}
      </header>
      <ErrorNote message={actionError ?? error} />

      {s.status === 'waiting' && (
        <>
          <p>Peserta membuka <strong>{window.location.host}/join</strong> lalu memasukkan PIN.</p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy || people.length === 0} onClick={() => advance('start')}>Mulai</Button>
            <Button variant="danger" disabled={busy} onClick={() => advance('finish')}>Batalkan sesi</Button>
          </div>
        </>
      )}

      {(s.status === 'question' || s.status === 'reveal') && (
        <>
          <p className="text-sm text-slate-500">
            Soal {s.position} dari {s.total} · {s.answered_count ?? 0}/{people.length} menjawab
          </p>
          {s.status === 'question' && (
            <p className="text-4xl font-bold tabular-nums" aria-live="polite">
              {opening ? `Bersiap… ${Math.ceil(opening / 1000)}` : Math.ceil((left ?? 0) / 1000)}
            </p>
          )}
          {s.question && (
            <>
              <h2 className="text-2xl font-semibold">{s.question.prompt}</h2>
              <OptionGrid options={s.question.options} correct={s.question.correct_option_id} counts={s.distribution} />
            </>
          )}
          <div className="flex gap-2">
            {s.status === 'question'
              ? <Button disabled={busy} onClick={() => advance('close')}>Tutup soal</Button>
              : <Button disabled={busy} onClick={() => advance('next')}>{s.position < s.total ? 'Soal berikutnya' : 'Selesai'}</Button>}
            <Button variant="danger" disabled={busy}
              onClick={() => window.confirm('Akhiri permainan sekarang?') && void advance('finish')}>Akhiri</Button>
          </div>
        </>
      )}

      {s.status === 'finished' && <Link to={`/results/${sessionId}`} className={buttonClass()}>Lihat laporan</Link>}
      {s.leaderboard && <Leaderboard rows={s.leaderboard} />}

      {joinOpen && (
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Peserta ({people.length})</h2>
            <Button variant="outline" disabled={busy} onClick={() => call('set_lock', { p_session_id: sessionId, p_locked: !s.locked })}>
              {s.locked ? 'Buka kunci' : 'Kunci lobby'}
            </Button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {people.map((p) => (
              <li key={p.id} className="rounded-full bg-slate-100 py-1 pl-3 pr-1">
                {p.nickname}
                <button type="button" className="ml-2 rounded-full px-2 text-slate-500 hover:bg-red-100" aria-label={`Keluarkan ${p.nickname}`}
                  onClick={() => window.confirm(`Keluarkan ${p.nickname}?`) && void call('remove_participant', { p_participant_id: p.id })}>×</button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </Page>
  )
}

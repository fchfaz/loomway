import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { buttonClass, Card, ErrorNote, Loading, Page } from '../../../components/ui'
import { errorText } from '../../../lib/errors'
import { playerClient as db } from '../../../lib/supabase'
import { Leaderboard } from '../Leaderboard'
import { OptionGrid } from '../OptionGrid'
import { useCountdown, useLiveSession } from '../useLiveSession'

export function PlayPage() {
  const { sessionId = '' } = useParams()
  const { snapshot, error, removed, refetch } = useLiveSession(db, sessionId, false)
  const [picked, setPicked] = useState<string | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)
  const s = snapshot?.state
  const opening = useCountdown(snapshot, s?.opens_at)
  const left = useCountdown(snapshot, s?.closes_at)
  useEffect(() => { setPicked(null); setSendError(null) }, [s?.position])

  async function answer(questionId: string, optionId: string) {
    setPicked(optionId); setSendError(null)
    const { error } = await db.rpc('submit_answer', { p_session_question_id: questionId, p_option_id: optionId })
    if (error) { setSendError(errorText(error)); setPicked(null) }
    await refetch()
  }

  if (removed) return <Page narrow><ErrorNote message="Anda telah dikeluarkan dari sesi ini." /><Link to="/join">Kembali</Link></Page>
  if (!s) return <Page narrow><ErrorNote message={error} />{!error && <Loading />}<Link to="/join">← Gabung dengan PIN</Link></Page>
  const me = s.me
  const chosen = me?.answer_option_id ?? picked

  return (
    <Page narrow>
      <header className="flex justify-between text-sm text-slate-500">
        <span>{me?.nickname}</span>
        {s.position > 0 && <span>Soal {s.position}/{s.total}</span>}
      </header>
      <ErrorNote message={sendError ?? error} />

      {s.status === 'waiting' && <Card><p className="text-center text-lg">Anda sudah masuk. Tunggu pengajar memulai.</p></Card>}

      {s.status === 'question' && (
        <>
          <p className="text-center text-4xl font-bold tabular-nums">
            {opening ? `Bersiap… ${Math.ceil(opening / 1000)}` : Math.ceil((left ?? 0) / 1000)}
          </p>
          {s.question && (
            <>
              <h1 className="text-xl font-semibold">{s.question.prompt}</h1>
              <OptionGrid options={s.question.options} selected={chosen} disabled={Boolean(chosen) || left === 0}
                onPick={(id) => void answer(s.question!.id, id)} />
              {chosen && <p className="text-center">Jawaban terkirim. Tunggu soal ditutup.</p>}
            </>
          )}
        </>
      )}

      {s.status === 'reveal' && (
        <>
          <Card className="text-center">
            <p className="text-2xl font-bold">{me?.is_correct ? 'Benar!' : chosen ? 'Salah' : 'Tidak menjawab'}</p>
            <p>+{me?.gained ?? 0} poin · total {me?.score ?? 0} · peringkat {me?.rank ?? '-'}</p>
          </Card>
          {s.question && (
            <>
              <h1 className="font-semibold">{s.question.prompt}</h1>
              <OptionGrid options={s.question.options} selected={chosen} correct={s.question.correct_option_id} />
            </>
          )}
        </>
      )}

      {s.status === 'finished' && (
        <>
          <Card className="text-center">
            <p className="text-2xl font-bold">Peringkat {me?.rank ?? '-'}</p>
            <p>{me?.score ?? 0} poin · {me?.correct_count ?? 0} benar</p>
          </Card>
          <Link to="/join" className={buttonClass('outline')}>Gabung sesi lain</Link>
        </>
      )}
      {(s.status === 'reveal' || s.status === 'finished') && s.leaderboard && <Leaderboard rows={s.leaderboard} />}
    </Page>
  )
}

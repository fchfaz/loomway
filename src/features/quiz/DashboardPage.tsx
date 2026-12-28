import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, buttonClass, Card, ErrorNote, Input, Loading, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { teacherClient as db } from '../../lib/supabase'
import type { Quiz, Status } from '../../lib/types'

interface SessionRow { id: string; quiz_title: string; status: Status; created_at: string }

export function DashboardPage() {
  const navigate = useNavigate()
  const [quizzes, setQuizzes] = useState<Quiz[] | null>(null)
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [q, s] = await Promise.all([
      db.from('quizzes').select('id,title,description,updated_at').order('updated_at', { ascending: false }),
      db.from('game_sessions').select('id,quiz_title,status,created_at').order('created_at', { ascending: false }).limit(20),
    ])
    if (q.error || s.error) return setError(errorText(q.error ?? s.error))
    setQuizzes(q.data as Quiz[]); setSessions(s.data as SessionRow[])
  }, [])
  useEffect(() => { void load() }, [load])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = String(new FormData(event.currentTarget).get('title')).trim()
    if (!title) return
    const { data, error } = await db.from('quizzes').insert({ title }).select('id').single()
    if (error) setError(errorText(error))
    else navigate(`/quiz/${data.id}`)
  }

  async function remove(quiz: Quiz) {
    if (!window.confirm(`Hapus kuis "${quiz.title}"? Laporan sesi lama tetap tersimpan.`)) return
    const { error } = await db.from('quizzes').delete().eq('id', quiz.id)
    if (error) setError(errorText(error))
    else await load()
  }

  return (
    <Page>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <Button variant="outline" onClick={() => db.auth.signOut()}>Keluar</Button>
      </header>
      <ErrorNote message={error} />
      <form onSubmit={create} className="flex gap-2">
        <Input name="title" placeholder="Judul kuis baru" required maxLength={120} />
        <Button type="submit" className="shrink-0">Buat kuis</Button>
      </form>
      {!quizzes ? <Loading /> : quizzes.length === 0 ? (
        <Card><p className="text-slate-600">Belum ada kuis. Tulis judul di atas untuk membuat yang pertama.</p></Card>
      ) : quizzes.map((quiz) => (
        <Card key={quiz.id} className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">{quiz.title}</span>
          <span className="flex gap-2">
            <Link to={`/quiz/${quiz.id}`} className={buttonClass('outline')}>Edit</Link>
            <Button variant="danger" onClick={() => remove(quiz)}>Hapus</Button>
          </span>
        </Card>
      ))}
      {sessions.length > 0 && <h2 className="pt-4 text-lg font-semibold">Sesi</h2>}
      {sessions.map((s) => (
        <Card key={s.id} className="flex items-center justify-between gap-2">
          <span>{s.quiz_title} <span className="text-sm text-slate-500">· {new Date(s.created_at).toLocaleString('id-ID')}</span></span>
          <Link to={s.status === 'finished' ? `/results/${s.id}` : `/host/${s.id}`} className={buttonClass('outline')}>
            {s.status === 'finished' ? 'Hasil' : 'Lanjutkan'}
          </Link>
        </Card>
      ))}
    </Page>
  )
}

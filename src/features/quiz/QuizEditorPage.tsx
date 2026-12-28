import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, buttonClass, Card, ErrorNote, Input, Loading, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { teacherClient as db } from '../../lib/supabase'
import type { Question, Quiz } from '../../lib/types'
import { createSession, getQuiz } from './queries'
import { QuestionForm } from './QuestionForm'

export function QuizEditorPage() {
  const { quizId = '' } = useParams()
  const navigate = useNavigate()
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [editing, setEditing] = useState<Question | 'new' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await getQuiz(quizId)
      setQuiz(data.quiz); setQuestions(data.questions)
    } catch (e) { setError(errorText(e)) }
  }, [quizId])
  useEffect(() => { void load() }, [load])

  async function run(action: PromiseLike<{ error: unknown }>) {
    setError(null)
    const { error } = await action
    if (error) setError(errorText(error))
    await load()
  }
  function move(index: number, delta: number) {
    const ids = questions.map((q) => q.id)
    ;[ids[index], ids[index + delta]] = [ids[index + delta], ids[index]]
    void run(db.rpc('reorder_questions', { p_quiz_id: quizId, p_ids: ids }))
  }
  async function start() {
    try { navigate(`/host/${await createSession(quizId)}`) } catch (e) { setError(errorText(e)) }
  }

  if (!quiz) return <Page><ErrorNote message={error} />{!error && <Loading />}<Link to="/">← Dashboard</Link></Page>
  return (
    <Page>
      <Link to="/" className="text-sm text-indigo-700">← Dashboard</Link>
      <label className="block text-sm font-medium">Judul kuis
        <Input key={quiz.title} defaultValue={quiz.title} maxLength={120}
          onBlur={(e) => {
            const title = e.target.value.trim()
            if (title && title !== quiz.title) void run(db.from('quizzes').update({ title }).eq('id', quizId))
          }} />
      </label>
      <div className="flex gap-2">
        <Button onClick={start} disabled={questions.length === 0}>Mulai sesi</Button>
        <Link to={`/quiz/${quizId}/preview`} className={buttonClass('outline')}>Preview</Link>
      </div>
      <ErrorNote message={error} />
      {questions.map((q, i) => editing !== 'new' && editing?.id === q.id ? (
        <QuestionForm key={q.id} quizId={quizId} question={q} onCancel={() => setEditing(null)}
          onDone={() => { setEditing(null); void load() }} />
      ) : (
        <Card key={q.id} className="space-y-2">
          <p className="font-medium">{i + 1}. {q.prompt}</p>
          <p className="text-sm text-slate-500">{q.time_limit_s} detik · {q.points} poin · {q.answer_options.length} opsi</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Naikkan">↑</Button>
            <Button variant="outline" disabled={i === questions.length - 1} onClick={() => move(i, 1)} aria-label="Turunkan">↓</Button>
            <Button variant="outline" onClick={() => setEditing(q)}>Edit</Button>
            <Button variant="danger" onClick={() => window.confirm('Hapus soal ini?') && void run(db.from('questions').delete().eq('id', q.id))}>Hapus</Button>
          </div>
        </Card>
      ))}
      {editing === 'new'
        ? <QuestionForm quizId={quizId} question={null} onCancel={() => setEditing(null)} onDone={() => { setEditing(null); void load() }} />
        : <Button variant="outline" onClick={() => setEditing('new')}>Tambah soal</Button>}
    </Page>
  )
}

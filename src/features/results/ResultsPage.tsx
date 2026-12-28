import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Card, ErrorNote, Loading, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { teacherClient as db } from '../../lib/supabase'
import { accuracy } from './stats'

interface Result {
  participant_id: string; score: number; rank: number
  correct_count: number; incorrect_count: number; unanswered_count: number
  participants: { nickname: string }
}
interface QuestionRow {
  id: string; position: number; prompt: string
  answers: { is_correct: boolean; participants: { removed_at: string | null } }[]
}
interface Report { title: string; results: Result[]; questions: QuestionRow[] }

export function ResultsPage() {
  const { sessionId = '' } = useParams()
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      const [session, results, questions] = await Promise.all([
        db.from('game_sessions').select('quiz_title,status').eq('id', sessionId).single(),
        db.from('session_results').select('*,participants(nickname)').eq('session_id', sessionId).order('rank'),
        db.from('session_questions').select('id,position,prompt,answers(is_correct,participants(removed_at))')
          .eq('session_id', sessionId).not('opened_at', 'is', null).order('position'),
      ])
      const failed = session.error ?? results.error ?? questions.error
      if (failed) return setError(errorText(failed))
      if (session.data!.status !== 'finished') return setError('Sesi ini belum selesai.')
      setReport({
        title: session.data!.quiz_title,
        results: results.data as unknown as Result[],
        questions: questions.data as unknown as QuestionRow[],
      })
    })()
  }, [sessionId])

  return (
    <Page>
      <Link to="/" className="text-sm text-indigo-700">← Dashboard</Link>
      <ErrorNote message={error} />
      {!report ? !error && <Loading /> : (
        <>
          <h1 className="text-2xl font-bold">Hasil: {report.title}</h1>
          <Card className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="text-left text-slate-500">
                  {['#', 'Nama', 'Skor', 'Benar', 'Salah', 'Kosong', 'Akurasi'].map((h) => <th key={h} className="p-1">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {report.results.map((r) => (
                  <tr key={r.participant_id} className="border-t border-slate-100">
                    {[r.rank, r.participants.nickname, r.score, r.correct_count, r.incorrect_count, r.unanswered_count,
                      `${accuracy(r.correct_count, report.questions.length)}%`].map((v, i) => <td key={i} className="p-1">{v}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            {report.results.length === 0 && <p>Tidak ada peserta.</p>}
          </Card>
          <h2 className="text-lg font-semibold">Per soal</h2>
          {report.questions.map((q) => {
            const correct = q.answers.filter((a) => a.is_correct && !a.participants.removed_at).length
            return (
              <Card key={q.id} className="flex justify-between gap-3">
                <span>{q.position}. {q.prompt}</span>
                <span className="shrink-0">{correct}/{report.results.length} benar ({accuracy(correct, report.results.length)}%)</span>
              </Card>
            )
          })}
        </>
      )}
    </Page>
  )
}

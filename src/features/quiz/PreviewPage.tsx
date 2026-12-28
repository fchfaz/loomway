import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button, ErrorNote, Loading, Page } from '../../components/ui'
import { errorText } from '../../lib/errors'
import type { Question } from '../../lib/types'
import { OptionGrid } from '../live/OptionGrid'
import { getQuiz } from './queries'

export function PreviewPage() {
  const { quizId = '' } = useParams()
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { getQuiz(quizId).then((d) => setQuestions(d.questions), (e) => setError(errorText(e))) }, [quizId])
  const q = questions?.[index]

  return (
    <Page narrow>
      <Link to={`/quiz/${quizId}`} className="text-sm text-indigo-700">← Editor</Link>
      <ErrorNote message={error} />
      {!questions ? !error && <Loading /> : !q ? <p>Belum ada soal.</p> : (
        <>
          <p className="text-sm text-slate-500">Soal {index + 1} dari {questions.length} · {q.time_limit_s} detik</p>
          <h1 className="text-xl font-semibold">{q.prompt}</h1>
          <OptionGrid options={q.answer_options} />
          <div className="flex justify-between">
            <Button variant="outline" disabled={index === 0} onClick={() => setIndex(index - 1)}>Sebelumnya</Button>
            <Button variant="outline" disabled={index === questions.length - 1} onClick={() => setIndex(index + 1)}>Berikutnya</Button>
          </div>
        </>
      )}
    </Page>
  )
}

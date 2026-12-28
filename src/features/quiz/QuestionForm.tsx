import { useState, type FormEvent } from 'react'
import { Button, Card, ErrorNote, Input } from '../../components/ui'
import { errorText } from '../../lib/errors'
import { teacherClient as db } from '../../lib/supabase'
import type { Question, QuestionType } from '../../lib/types'
import { questionSchema, type QuestionDraft } from './schema'

const blank = (text = '', is_correct = false) => ({ text, is_correct })
const defaults: Record<QuestionType, QuestionDraft['options']> = {
  multiple_choice: [blank('', true), blank()],
  true_false: [blank('Benar', true), blank('Salah')],
}

export function QuestionForm({ quizId, question, onDone, onCancel }: {
  quizId: string; question: Question | null; onDone: () => void; onCancel: () => void
}) {
  const [draft, setDraft] = useState<QuestionDraft>(() => question
    ? { type: question.type, prompt: question.prompt, time_limit_s: question.time_limit_s, points: question.points,
        options: question.answer_options.map(({ text, is_correct }) => ({ text, is_correct })) }
    : { type: 'multiple_choice', prompt: '', time_limit_s: 20, points: 1000, options: defaults.multiple_choice })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<QuestionDraft>) => setDraft((d) => ({ ...d, ...patch }))

  async function save(event: FormEvent) {
    event.preventDefault()
    const parsed = questionSchema.safeParse(draft)
    if (!parsed.success) return setError(parsed.error.issues[0].message)
    const q = parsed.data
    setBusy(true); setError(null)
    const { error } = await db.rpc('save_question', {
      p_quiz_id: quizId, p_question_id: question?.id ?? null, p_type: q.type, p_prompt: q.prompt,
      p_time_limit_s: q.time_limit_s, p_points: q.points, p_options: q.options,
    })
    setBusy(false)
    if (error) setError(errorText(error))
    else onDone()
  }

  return (
    <Card>
      <form onSubmit={save} className="space-y-3">
        <label className="block text-sm font-medium">Jenis soal
          <select className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2" value={draft.type}
            onChange={(e) => { const type = e.target.value as QuestionType; set({ type, options: defaults[type] }) }}>
            <option value="multiple_choice">Pilihan ganda</option>
            <option value="true_false">Benar/Salah</option>
          </select>
        </label>
        <label className="block text-sm font-medium">Pertanyaan
          <Input value={draft.prompt} maxLength={500} onChange={(e) => set({ prompt: e.target.value })} />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Opsi (tandai jawaban benar)</legend>
          {draft.options.map((option, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="radio" name="correct" checked={option.is_correct} aria-label={`Opsi ${i + 1} benar`}
                onChange={() => set({ options: draft.options.map((o, j) => ({ ...o, is_correct: i === j })) })} />
              <Input value={option.text} maxLength={200} aria-label={`Teks opsi ${i + 1}`}
                onChange={(e) => set({ options: draft.options.map((o, j) => (i === j ? { ...o, text: e.target.value } : o)) })} />
              {draft.type === 'multiple_choice' && draft.options.length > 2 && (
                <Button variant="outline" onClick={() => set({ options: draft.options.filter((_, j) => j !== i) })}>Hapus</Button>
              )}
            </div>
          ))}
          {draft.type === 'multiple_choice' && draft.options.length < 4 && (
            <Button variant="outline" onClick={() => set({ options: [...draft.options, blank()] })}>Tambah opsi</Button>
          )}
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-medium">Waktu (detik)
            <Input type="number" min={5} max={120} value={draft.time_limit_s} onChange={(e) => set({ time_limit_s: Number(e.target.value) })} />
          </label>
          <label className="text-sm font-medium">Poin
            <Input type="number" min={100} max={2000} step={100} value={draft.points} onChange={(e) => set({ points: Number(e.target.value) })} />
          </label>
        </div>
        <ErrorNote message={error} />
        <div className="flex gap-2">
          <Button type="submit" disabled={busy}>Simpan soal</Button>
          <Button variant="outline" onClick={onCancel}>Batal</Button>
        </div>
      </form>
    </Card>
  )
}

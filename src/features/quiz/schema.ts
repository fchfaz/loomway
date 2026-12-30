import { z } from 'zod'

const safeUrlSchema = z
  .string()
  .trim()
  .max(1000, 'URL gambar maksimal 1000 karakter.')
  .refine((val) => {
    if (!val) return true
    try {
      const parsed = new URL(val)
      return parsed.protocol === 'https:' || parsed.protocol === 'http:'
    } catch {
      return false
    }
  }, 'URL gambar harus diawali http:// atau https://.')

export const questionTypeEnum = z.enum([
  'multiple_choice',
  'multi_select',
  'true_false',
  'fill_blank',
  'poll',
  'open_ended',
  'slide',
])

export const questionSchema = z
  .object({
    type: questionTypeEnum,
    prompt: z.string().trim().min(1, 'Tulis pertanyaannya.').max(1000, 'Pertanyaan maksimal 1000 karakter.'),
    time_limit_s: z.number().int().min(5, 'Waktu minimal 5 detik.').max(180, 'Waktu maksimal 180 detik.'),
    points: z.number().int().min(0, 'Poin minimal 0.').max(2000, 'Poin maksimal 2000.'),
    explanation: z.string().trim().max(1000, 'Pembahasan maksimal 1000 karakter.').nullable().optional(),
    image_url: safeUrlSchema.nullable().optional(),
    accepted_answers: z.array(z.string().trim().min(1).max(200)).max(20).nullable().optional(),
    options: z.array(z.object({
      text: z.string().trim().min(1, 'Semua opsi harus diisi.').max(200, 'Opsi maksimal 200 karakter.'),
      is_correct: z.boolean(),
    })).max(6, 'Maksimal 6 opsi.'),
  })
  .superRefine((q, ctx) => {
    const correctCount = q.options.filter((o) => o.is_correct).length
    if (q.type === 'multiple_choice') {
      if (q.options.length < 2) {
        ctx.addIssue({ code: 'custom', message: 'Minimal 2 opsi.' })
      } else if (correctCount !== 1) {
        ctx.addIssue({ code: 'custom', message: 'Pilih tepat satu jawaban benar.' })
      }
      if (q.points < 100) {
        ctx.addIssue({ code: 'custom', message: 'Poin minimal 100.' })
      }
    } else if (q.type === 'true_false') {
      if (q.options.length !== 2) {
        ctx.addIssue({ code: 'custom', message: 'Benar/Salah harus 2 opsi.' })
      } else if (correctCount !== 1) {
        ctx.addIssue({ code: 'custom', message: 'Pilih tepat satu jawaban benar.' })
      }
      if (q.points < 100) {
        ctx.addIssue({ code: 'custom', message: 'Poin minimal 100.' })
      }
    } else if (q.type === 'multi_select') {
      if (q.options.length < 2) {
        ctx.addIssue({ code: 'custom', message: 'Minimal 2 opsi.' })
      } else if (correctCount < 1) {
        ctx.addIssue({ code: 'custom', message: 'Pilih minimal satu jawaban benar.' })
      }
      if (q.points < 100) {
        ctx.addIssue({ code: 'custom', message: 'Poin minimal 100.' })
      }
    } else if (q.type === 'poll') {
      if (q.options.length < 2) {
        ctx.addIssue({ code: 'custom', message: 'Jajak pendapat minimal 2 opsi.' })
      }
    } else if (q.type === 'fill_blank') {
      const answers = (q.accepted_answers ?? []).map((a) => a.trim()).filter(Boolean)
      if (answers.length < 1) {
        ctx.addIssue({ code: 'custom', message: 'Isi minimal satu kunci jawaban.' })
      }
      if (q.points < 100) {
        ctx.addIssue({ code: 'custom', message: 'Poin minimal 100.' })
      }
    }
  })

export type QuestionDraft = z.infer<typeof questionSchema>

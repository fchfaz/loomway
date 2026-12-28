import { z } from 'zod'

export const questionSchema = z
  .object({
    type: z.enum(['multiple_choice', 'true_false']),
    prompt: z.string().trim().min(1, 'Tulis pertanyaannya.').max(500, 'Pertanyaan maksimal 500 karakter.'),
    time_limit_s: z.number().int().min(5, 'Waktu minimal 5 detik.').max(120, 'Waktu maksimal 120 detik.'),
    points: z.number().int().min(100, 'Poin minimal 100.').max(2000, 'Poin maksimal 2000.'),
    options: z.array(z.object({
      text: z.string().trim().min(1, 'Semua opsi harus diisi.').max(200, 'Opsi maksimal 200 karakter.'),
      is_correct: z.boolean(),
    })).min(2, 'Minimal 2 opsi.').max(4, 'Maksimal 4 opsi.'),
  })
  .refine((q) => q.options.filter((o) => o.is_correct).length === 1, 'Pilih tepat satu jawaban benar.')
  .refine((q) => q.type !== 'true_false' || q.options.length === 2, 'Benar/Salah harus 2 opsi.')

export type QuestionDraft = z.infer<typeof questionSchema>

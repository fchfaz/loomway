const messages: Record<string, string> = {
  not_allowed: 'Anda tidak punya akses untuk tindakan ini.',
  pin_not_found: 'PIN tidak ditemukan. Periksa lagi PIN dari pengajar.',
  locked: 'Lobby sudah dikunci oleh pengajar.',
  removed: 'Anda tidak lagi menjadi peserta sesi ini.',
  invalid_nickname: 'Nama panggilan harus 2–20 karakter.',
  nickname_taken: 'Nama itu sudah dipakai. Pilih nama lain.',
  session_full: 'Sesi sudah penuh (100 peserta).',
  active_session: 'Masih ada sesi aktif. Selesaikan dulu dari Dashboard.',
  invalid_quiz: 'Kuis belum lengkap: setiap soal perlu 2–4 opsi dan satu jawaban benar.',
  invalid_options: 'Opsi tidak valid: isi 2–4 opsi dan pilih satu jawaban benar.',
  closed: 'Waktu menjawab sudah habis.',
  no_participants: 'Belum ada peserta yang bergabung.',
  stale_state: 'Status sesi sudah berubah. Layar diperbarui.',
}

export function errorText(error: unknown): string {
  const raw = (error as { message?: string } | null)?.message ?? ''
  return messages[raw] ?? (raw ? `Terjadi kesalahan: ${raw}` : 'Terjadi kesalahan. Coba lagi.')
}
export const errorCode = (error: unknown) => (error as { message?: string } | null)?.message

/** Akurasi = jawaban benar ÷ jumlah soal yang sudah dibuka. */
export const accuracy = (correct: number, opened: number) => (opened ? Math.round((correct / opened) * 100) : 0)

import { teacherClient as db } from '../../lib/supabase'
import { formatQuizDescription, type CategoryTag, type LevelTag } from './metadata'
import type { QuestionDraft } from './schema'

export interface QuizTemplate {
  id: string
  level: LevelTag
  category: CategoryTag
  title: string
  description: string
  questions: QuestionDraft[]
}

const opt = (text: string, is_correct = false) => ({ text, is_correct })

export const QUIZ_TEMPLATES: QuizTemplate[] = [
  {
    id: 'n5-vocab-kanji',
    level: 'N5',
    category: 'Kosakata',
    title: 'JLPT N5: Kosakata & Kanji Dasar',
    description: 'Latihan membaca kanji dasar dan arti kosakata sehari-hari tingkat N5.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Apa arti dari kata 「水」(みず)?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('Air', true), opt('Api'), opt('Angin'), opt('Tanah')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Bagaimana cara membaca kanji 「学校」?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('がっこう', true), opt('がこう'), opt('がっく'), opt('がくこう')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Apa arti dari kata kerja 「食べます」(たべます)?',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Minum'), opt('Makan', true), opt('Tidur'), opt('Pergi')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Bagaimana cara membaca kanji 「時間」?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('ときかん'), opt('じげん'), opt('じかん', true), opt('ちかん')],
      },
      {
        type: 'true_false',
        prompt: '「電車」(でんしゃ) artinya kereta api.',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Benar', true), opt('Salah')],
      },
    ],
  },
  {
    id: 'n5-particles',
    level: 'N5',
    category: 'Tata Bahasa',
    title: 'JLPT N5: Partikel Dasar',
    description: 'Uji pemahaman penggunaan partikel を, に, で, dan の dalam kalimat sederhana.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Pilih partikel yang tepat: 「毎日、朝ご飯（　）食べます。」',
        time_limit_s: 20,
        points: 1000,
        options: [opt('を', true), opt('に'), opt('で'), opt('へ')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Pilih partikel yang tepat: 「あした、東京（　）行きます。」',
        time_limit_s: 20,
        points: 1000,
        options: [opt('を'), opt('に', true), opt('が'), opt('と')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Pilih partikel yang tepat: 「図書館（　）日本語を勉強します。」',
        time_limit_s: 20,
        points: 1000,
        options: [opt('を'), opt('へ'), opt('で', true), opt('の')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Pilih partikel yang tepat: 「これはわたし（　）かばんです。」',
        time_limit_s: 15,
        points: 1000,
        options: [opt('は'), opt('を'), opt('に'), opt('の', true)],
      },
      {
        type: 'true_false',
        prompt: 'Partikel 「を」 dipakai untuk menandai tempat berlangsungnya kegiatan.',
        time_limit_s: 20,
        points: 1000,
        options: [opt('Benar'), opt('Salah', true)],
      },
    ],
  },
  {
    id: 'n4-grammar',
    level: 'N4',
    category: 'Tata Bahasa',
    title: 'JLPT N4: Tata Bahasa Dasar',
    description: 'Pola kalimat penting N4 seperti ～ています, ～たことがある, ～てもいい, dan ので.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Lengkapi kalimat (Sekarang sedang turun hujan): 「今、雨が降って（　）。」',
        time_limit_s: 20,
        points: 1000,
        options: [opt('います', true), opt('あります'), opt('きます'), opt('おきます')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Pilih partikel yang tepat: 「日本へ行ったこと（　）ありますか。」',
        time_limit_s: 20,
        points: 1000,
        options: [opt('を'), opt('が', true), opt('に'), opt('で')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Apa arti dari pola kalimat 「～てもいいですか」?',
        time_limit_s: 20,
        points: 1000,
        options: [
          opt('Bolehkah saya …?', true),
          opt('Haruskah saya …?'),
          opt('Dilarang untuk …'),
          opt('Tidak perlu …'),
        ],
      },
      {
        type: 'multiple_choice',
        prompt: 'Lengkapi kalimat: 「あしたは忙しい（　）、パーティーに行けません。」',
        time_limit_s: 25,
        points: 1000,
        options: [opt('のに'), opt('でも'), opt('ので', true), opt('たり')],
      },
      {
        type: 'true_false',
        prompt: 'Pola 「～てはいけません」 berarti "boleh dilakukan".',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Benar'), opt('Salah', true)],
      },
    ],
  },
  {
    id: 'n4-vocab-kanji',
    level: 'N4',
    category: 'Kanji',
    title: 'JLPT N4: Kanji & Kosakata',
    description: 'Latihan bacaan kanji tempat umum, aktivitas, dan kata benda tingkat N4.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Bagaimana cara membaca kanji 「図書館」?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('としょかん', true), opt('ずしょかん'), opt('としょうかん'), opt('どしょかん')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Apa arti dari kata 「病院」(びょういん)?',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Apotek'), opt('Rumah sakit', true), opt('Kantor pos'), opt('Perpustakaan')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Bagaimana cara membaca kanji 「運転」?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('うんでん'), opt('くんでん'), opt('うんてん', true), opt('うんせん')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Apa arti dari kata 「予定」(よてい)?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('Pengalaman'), opt('Pendapat'), opt('Alasan'), opt('Rencana / jadwal', true)],
      },
      {
        type: 'true_false',
        prompt: '「経験」(けいけん) artinya "pengalaman".',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Benar', true), opt('Salah')],
      },
    ],
  },
  {
    id: 'n3-grammar',
    level: 'N3',
    category: 'Tata Bahasa',
    title: 'JLPT N3: Tata Bahasa Menengah',
    description: 'Pola ekspresi menengah: のせいで, ようにする, にもかかわらず, うちに, dan わけがない.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Pilih ungkapan untuk akibat negatif: 「台風（　）、試合が中止になった。」',
        time_limit_s: 25,
        points: 1200,
        options: [opt('のせいで', true), opt('のおかげで'), opt('のために'), opt('にとって')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Apa arti dari pola 「～ようにする」?',
        time_limit_s: 25,
        points: 1200,
        options: [
          opt('Terlanjur melakukan …'),
          opt('Berusaha membiasakan diri untuk …', true),
          opt('Sepertinya akan …'),
          opt('Berhenti melakukan …'),
        ],
      },
      {
        type: 'multiple_choice',
        prompt: 'Lengkapi kalimat: 「雨が降っている（　）、たくさんの人が来た。」',
        time_limit_s: 25,
        points: 1200,
        options: [opt('につれて'), opt('を中心に'), opt('にもかかわらず', true), opt('に比べて')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Apa nuansa utama 「～うちに」 pada 「若いうちに、いろいろ経験したい」?',
        time_limit_s: 25,
        points: 1200,
        options: [
          opt('Setelah selesai melakukan'),
          opt('Sebagai gantinya'),
          opt('Karena terpaksa'),
          opt('Selagi masih dalam keadaan itu', true),
        ],
      },
      {
        type: 'true_false',
        prompt: 'Pola 「～わけがない」 menyatakan sesuatu "hampir tidak mungkin / mustahil".',
        time_limit_s: 20,
        points: 1200,
        options: [opt('Benar', true), opt('Salah')],
      },
    ],
  },
  {
    id: 'n3-vocab-kanji',
    level: 'N3',
    category: 'Kosakata',
    title: 'JLPT N3: Kanji & Kosakata Menengah',
    description: 'Kosakata dan kanji N3 yang sering muncul dalam percakapan dan bacaan.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Bagaimana cara membaca kanji 「習慣」?',
        time_limit_s: 20,
        points: 1200,
        options: [opt('しゅうかん', true), opt('じゅうかん'), opt('しゅうげん'), opt('しゅかん')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Apa arti dari kata 「相談」(そうだん)?',
        time_limit_s: 20,
        points: 1200,
        options: [opt('Berangkat'), opt('Berdiskusi / berkonsultasi', true), opt('Menolak'), opt('Memutuskan')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Bagaimana cara membaca kanji 「確認」?',
        time_limit_s: 20,
        points: 1200,
        options: [opt('かくぎん'), opt('がくにん'), opt('かくにん', true), opt('かくじん')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Apa arti dari kata sifat 「複雑」(ふくざつ)?',
        time_limit_s: 20,
        points: 1200,
        options: [opt('Sederhana'), opt('Nyaman'), opt('Ramah'), opt('Rumit / kompleks', true)],
      },
      {
        type: 'true_false',
        prompt: '「影響」(えいきょう) artinya "pengaruh" atau "dampak".',
        time_limit_s: 20,
        points: 1200,
        options: [opt('Benar', true), opt('Salah')],
      },
    ],
  },
  {
    id: 'math-basics',
    level: 'Dasar',
    category: 'Matematika',
    title: 'Matematika Dasar: Aljabar & Persentase',
    description: 'Latihan cepat persamaan linear, persentase, kuadrat, dan luas bangun datar.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Berapa nilai x dari persamaan 2x + 6 = 14?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('3'), opt('4', true), opt('5'), opt('10')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Berapa 25% dari 200?',
        time_limit_s: 15,
        points: 1000,
        options: [opt('25'), opt('40'), opt('50', true), opt('75')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Berapa hasil dari 3² + 4²?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('14'), opt('24'), opt('25', true), opt('49')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Sebuah persegi memiliki sisi 7 cm. Berapa luasnya?',
        time_limit_s: 15,
        points: 1000,
        options: [opt('14 cm²'), opt('28 cm²'), opt('42 cm²'), opt('49 cm²', true)],
      },
      {
        type: 'true_false',
        prompt: 'Bilangan prima terkecil adalah 2.',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Benar', true), opt('Salah')],
      },
    ],
  },
  {
    id: 'science-basics',
    level: 'Dasar',
    category: 'Sains',
    title: 'Sains Dasar: Tata Surya & Biologi',
    description: 'Pertanyaan pengantar fisika, kimia, astronomi, dan biologi umum.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Planet manakah yang dijuluki Planet Merah?',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Venus'), opt('Mars', true), opt('Merkurius'), opt('Jupiter')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Proses tumbuhan membuat makanan dengan bantuan cahaya matahari disebut…',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Fotosintesis', true), opt('Respirasi'), opt('Fermentasi'), opt('Transpirasi')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Gas apakah yang paling banyak menyusun atmosfer Bumi (~78%)?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('Oksigen'), opt('Karbon dioksida'), opt('Nitrogen', true), opt('Hidrogen')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Organ manusia manakah yang memompa darah ke seluruh tubuh?',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Paru-paru'), opt('Ginjal'), opt('Hati'), opt('Jantung', true)],
      },
      {
        type: 'true_false',
        prompt: 'Air (H₂O) mendidih pada suhu 100°C pada tekanan udara normal (1 atm).',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Benar', true), opt('Salah')],
      },
    ],
  },
  {
    id: 'history-world-id',
    level: 'Menengah',
    category: 'Sejarah',
    title: 'Sejarah: Indonesia & Dunia',
    description: 'Peristiwa penting dalam sejarah kemerdekaan Indonesia dan peradaban dunia.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Pada tanggal berapakah Proklamasi Kemerdekaan Indonesia dibacakan?',
        time_limit_s: 15,
        points: 1000,
        options: [
          opt('1 Juni 1945'),
          opt('17 Agustus 1945', true),
          opt('28 Oktober 1928'),
          opt('10 November 1945'),
        ],
      },
      {
        type: 'multiple_choice',
        prompt: 'Peristiwa Sumpah Pemuda terjadi pada tahun…',
        time_limit_s: 15,
        points: 1000,
        options: [opt('1908'), opt('1928', true), opt('1945'), opt('1949')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Peradaban kuno manakah yang membangun Piramida Giza?',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Romawi Kuno'), opt('Mesopotamia'), opt('Mesir Kuno', true), opt('Yunani Kuno')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Penemu mesin cetak modern Johannes Gutenberg berasal dari…',
        time_limit_s: 20,
        points: 1000,
        options: [opt('Inggris'), opt('Italia'), opt('Prancis'), opt('Jerman', true)],
      },
      {
        type: 'true_false',
        prompt: 'Kerajaan Majapahit mencapai puncak kejayaan pada masa Hayam Wuruk dan Patih Gajah Mada.',
        time_limit_s: 15,
        points: 1000,
        options: [opt('Benar', true), opt('Salah')],
      },
    ],
  },
  {
    id: 'programming-js',
    level: 'Menengah',
    category: 'Pemrograman',
    title: 'Pemrograman: Dasar JavaScript & Logika',
    description: 'Uji konsep tipe data, struktur data, dan kompleksitas algoritma dasar.',
    questions: [
      {
        type: 'multiple_choice',
        prompt: 'Apa hasil dari `typeof true` di JavaScript?',
        time_limit_s: 15,
        points: 1000,
        options: [opt('boolean', true), opt('string'), opt('number'), opt('object')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Struktur data manakah yang mengikuti prinsip LIFO (Last In, First Out)?',
        time_limit_s: 20,
        points: 1000,
        options: [opt('Queue'), opt('Stack', true), opt('Linked List'), opt('Graph')],
      },
      {
        type: 'multiple_choice',
        prompt: 'Keyword JavaScript untuk deklarasi konstanta yang tidak dapat di-reassign adalah…',
        time_limit_s: 15,
        points: 1000,
        options: [opt('var'), opt('let'), opt('const', true), opt('static')],
      },
      {
        type: 'multiple_choice',
        prompt: "Apa hasil dari ekspresi `2 + '3'` di JavaScript?",
        time_limit_s: 20,
        points: 1000,
        options: [opt('5'), opt("'23'", true), opt('NaN'), opt('Error')],
      },
      {
        type: 'true_false',
        prompt: 'Kompleksitas waktu pencarian biner (binary search) pada array terurut adalah O(log n).',
        time_limit_s: 20,
        points: 1000,
        options: [opt('Benar', true), opt('Salah')],
      },
    ],
  },
]

export async function importQuizTemplate(template: QuizTemplate): Promise<string> {
  const description = formatQuizDescription(template.description, template.level, template.category)
  const { data: quiz, error: quizError } = await db
    .from('quizzes')
    .insert({ title: template.title, description })
    .select('id')
    .single()
  if (quizError || !quiz) throw quizError ?? new Error('Gagal membuat kuis dari template.')

  const quizId = quiz.id as string
  try {
    for (const q of template.questions) {
      const { error } = await db.rpc('save_question', {
        p_quiz_id: quizId,
        p_question_id: null,
        p_type: q.type,
        p_prompt: q.prompt,
        p_time_limit_s: q.time_limit_s,
        p_points: q.points,
        p_options: q.options,
      })
      if (error) throw error
    }
  } catch (err) {
    await db.from('quizzes').delete().eq('id', quizId)
    throw err
  }
  return quizId
}

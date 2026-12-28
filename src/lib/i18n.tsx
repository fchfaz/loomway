import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Lang = 'id' | 'en'

const LANG_KEY = 'loomway-lang'

const idDict = {
  // Common / Nav
  'nav.dashboard': 'Dashboard',
  'nav.join': 'Gabung',
  'nav.signOut': 'Keluar',
  'nav.backDashboard': 'Kembali ke Dashboard',
  'nav.backEditor': 'Kembali ke Editor',
  'nav.cancel': 'Batal',
  'nav.save': 'Simpan',
  'nav.saving': 'Menyimpan…',
  'nav.delete': 'Hapus',
  'nav.edit': 'Edit',
  'nav.close': 'Tutup',
  'nav.reset': 'Reset',
  'nav.resetFilter': 'Reset filter',
  'nav.loading': 'Memuat…',
  'nav.copied': 'Tersalin',
  'nav.copyLink': 'Salin tautan',
  'nav.duplicate': 'Duplikat',
  'nav.exportJson': 'Ekspor JSON',
  'nav.importJson': 'Impor JSON',

  // Auth / Login
  'login.subtitle': 'Kuis langsung untuk kelas yang lebih aktif, cepat, dan menyenangkan.',
  'login.registerTitle': 'Daftar akun pengajar',
  'login.signInTitle': 'Masuk sebagai pengajar',
  'login.namePlaceholder': 'Nama Anda',
  'login.emailPlaceholder': 'Email',
  'login.passwordPlaceholder': 'Kata sandi (min. 8 karakter)',
  'login.registerCta': 'Buat akun',
  'login.signInCta': 'Masuk',
  'login.googleCta': 'Lanjutkan dengan Google',
  'login.checkEmail': 'Cek email Anda untuk mengonfirmasi akun.',
  'login.haveAccount': 'Sudah punya akun? Masuk',
  'login.noAccount': 'Belum punya akun? Daftar',
  'login.playerPrompt': 'Ikut sebagai peserta?',
  'login.playerLink': 'Gabung dengan PIN',
  'login.feature1Title': 'QR & PIN instan',
  'login.feature1Desc': 'Peserta cukup pindai kode dari layar proyektor.',
  'login.feature2Title': 'Skor kecepatan real-time',
  'login.feature2Desc': 'Peringkat diperbarui otomatis dan ditutup podium 3 besar.',
  'login.feature3Title': 'Siap pakai & ekspor CSV',
  'login.feature3Desc': 'Template siap impor, tempel massal, dan laporan rapi.',

  // Dashboard
  'dash.title': 'Dashboard',
  'dash.subtitle': 'Kelola kuis, jalankan sesi kelas langsung, dan pantau hasil belajar.',
  'dash.newQuizPlaceholder': 'Judul kuis baru…',
  'dash.levelPlaceholder': 'Level',
  'dash.categoryPlaceholder': 'Kategori',
  'dash.createQuiz': 'Buat kuis',
  'dash.myQuizzes': 'Kuis saya',
  'dash.allLevels': 'Semua level',
  'dash.allCategories': 'Semua kategori',
  'dash.noLevel': 'Tanpa level',
  'dash.noCategory': 'Tanpa kategori',
  'dash.emptyQuizzes': 'Belum ada kuis. Buat kuis pertama Anda di atas, impor file JSON, atau pilih template di bawah.',
  'dash.noFilterMatch': 'Tidak ada kuis yang cocok dengan filter.',
  'dash.tagButton': 'Tag',
  'dash.closeTagButton': 'Tutup',
  'dash.confirmDeleteQuiz': 'Hapus kuis "{title}"? Laporan sesi lama tetap tersimpan.',
  'dash.copySuffix': '(Salinan)',
  'dash.importSuccess': 'Kuis "{title}" berhasil diimpor.',
  'dash.importError': 'Format file JSON tidak valid. Pastikan file diekspor dari Loomway.',
  'dash.templatesTitle': 'Template kuis siap pakai',
  'dash.templatesSubtitle': 'Pilih template bahasa Jepang JLPT N5–N3 atau mata pelajaran umum.',
  'dash.noTemplateMatch': 'Tidak ada template yang cocok dengan filter.',
  'dash.importTemplate': 'Impor template',
  'dash.importing': 'Mengimpor…',
  'dash.previewQuestions': 'Lihat soal',
  'dash.hideQuestions': 'Sembunyikan',
  'dash.questionsCount': '{n} soal',
  'dash.sessionsTitle': 'Riwayat sesi',
  'dash.sessionFinished': 'Selesai',
  'dash.sessionActive': 'Berlangsung',
  'dash.viewResults': 'Hasil',
  'dash.resumeSession': 'Lanjutkan',
  'dash.metricQuizzes': 'Total kuis',
  'dash.metricTemplates': 'Template',
  'dash.metricSessions': 'Total sesi',
  'dash.searchPlaceholder': 'Cari kuis atau template…',
  'dash.clearSearch': 'Hapus pencarian',
  'dash.practiceButton': 'Latihan',

  // Quiz Editor
  'editor.quizTitle': 'Judul kuis',
  'editor.level': 'Level',
  'editor.category': 'Kategori',
  'editor.startSession': 'Mulai sesi',
  'editor.preview': 'Pratinjau & Latihan',
  'editor.bulkPaste': 'Tempel massal',
  'editor.addQuestion': 'Tambah soal',
  'editor.seconds': '{n} dtk',
  'editor.points': '{n} poin',
  'editor.optionsCount': '{n} opsi',
  'editor.moveUp': 'Naikkan',
  'editor.moveDown': 'Turunkan',
  'editor.confirmDeleteQuestion': 'Hapus soal ini?',
  'editor.emptyQuestions': 'Belum ada soal. Tambahkan satu per satu atau gunakan Tempel massal untuk cepat.',
  'editor.typeMc': 'Pilihan ganda',
  'editor.typeTf': 'Benar/Salah',
  'editor.questionType': 'Jenis soal',
  'editor.questionPrompt': 'Pertanyaan',
  'editor.optionsLegend': 'Opsi jawaban (tandai satu yang benar)',
  'editor.optionCorrectAria': 'Opsi {n} benar',
  'editor.optionTextAria': 'Teks opsi {n}',
  'editor.addOption': 'Tambah opsi',
  'editor.timeLimit': 'Waktu (detik)',
  'editor.pointsLabel': 'Poin',
  'editor.saveQuestion': 'Simpan soal',
  'editor.correctTag': 'Benar',
  'editor.shuffleQuestions': 'Acak urutan soal',
  'editor.shuffleOptions': 'Acak urutan opsi',
  'editor.timePresets': 'Preset waktu:',
  'editor.pointsPresets': 'Preset poin:',
  'editor.sessionMode': 'Mode sesi',
  'editor.modeLive': 'Kuis langsung (host)',
  'editor.modeSelfPaced': 'Mandiri (self-paced)',
  'editor.teamMode': 'Mode tim (squad)',
  'editor.teamCount': 'Jumlah tim',
  'editor.instantTransition': 'Transisi soal instan (tanpa jeda 3 dtk)',

  // Bulk Import
  'bulk.title': 'Impor soal massal',
  'bulk.desc': 'Tempel daftar soal sekaligus. Pisahkan tiap soal dengan baris kosong dan awali jawaban benar dengan tanda *.',
  'bulk.insertExample': 'Isi contoh',
  'bulk.placeholder': 'Apa arti dari 「水」?\n* Air\nApi\nAngin\nTanah',
  'bulk.formatHint': 'Juga mendukung format satu baris: Pertanyaan | *Benar | Salah | Salah',
  'bulk.previewTitle': 'Pratinjau ({valid} siap disimpan, {invalid} perlu perbaikan)',
  'bulk.invalidLine': 'Baris bermasalah: {reason}',
  'bulk.importAction': 'Impor {n} soal',
  'bulk.importing': 'Menyimpan {done}/{total}…',
  'bulk.empty': 'Tempelkan minimal satu soal untuk mulai.',

  // Preview & Self-Quiz
  'preview.title': 'Pratinjau kuis',
  'preview.modeSlides': 'Lihat slide',
  'preview.modePractice': 'Latihan mandiri',
  'preview.progress': 'Soal {i} dari {n}',
  'preview.prev': 'Sebelumnya',
  'preview.next': 'Berikutnya',
  'preview.empty': 'Belum ada soal.',
  'preview.showAnswer': 'Tampilkan kunci',
  'preview.hideAnswer': 'Sembunyikan kunci',
  'preview.practiceStartTitle': 'Mode latihan mandiri',
  'preview.practiceStartDesc': 'Kerjakan kuis ini sendiri dengan hitung mundur, skor kecepatan, dan bonus beruntun.',
  'preview.practiceStartCta': 'Mulai latihan',
  'preview.practiceScore': 'Skor',
  'preview.practiceAccuracy': 'Akurasi',
  'preview.practiceBestStreak': 'Streak terbaik',
  'preview.practiceSummaryTitle': 'Ringkasan latihan',
  'preview.practiceRetryAll': 'Ulangi semua soal',
  'preview.practiceReview': 'Ulasan jawaban',
  'preview.practiceNext': 'Soal berikutnya',
  'preview.practiceFinish': 'Lihat ringkasan',
  'preview.practiceCorrectCount': '{c}/{t} benar',
  'preview.practiceRetryMissed': 'Ulangi yang salah ({n})',

  // Streaks
  'streak.badge': '{n}x beruntun',
  'streak.bonus': '+{n} bonus',

  // Join
  'join.title': 'Gabung sesi kuis',
  'join.subtitle': 'Masukkan PIN 6 digit dari layar pengajar dan nama panggilan Anda.',
  'join.pinLabel': 'PIN sesi',
  'join.pinPlaceholder': '000000',
  'join.nicknameLabel': 'Nama panggilan',
  'join.nicknamePlaceholder': 'Contoh: Budi',
  'join.submit': 'Gabung sekarang',
  'join.teacherLink': 'Masuk sebagai pengajar',

  // Host
  'host.pinLabel': 'PIN gabung',
  'host.scanPrompt': 'Pindai QR atau buka',
  'host.joinUrlHint': 'lalu masukkan PIN di atas.',
  'host.start': 'Mulai sesi',
  'host.cancelSession': 'Batalkan sesi',
  'host.closeQuestion': 'Tutup soal',
  'host.nextQuestion': 'Soal berikutnya',
  'host.finish': 'Selesai & lihat podium',
  'host.endNow': 'Akhiri',
  'host.confirmEnd': 'Akhiri permainan sekarang?',
  'host.viewReport': 'Lihat laporan lengkap',
  'host.participants': 'Peserta ({n})',
  'host.waitingParticipants': 'Menunggu peserta bergabung…',
  'host.lockLobby': 'Kunci lobby',
  'host.unlockLobby': 'Buka kunci',
  'host.removeParticipant': 'Keluarkan {name}',
  'host.confirmRemove': 'Keluarkan {name} dari sesi ini?',
  'host.questionProgress': 'Soal {pos} dari {total}',
  'host.answeredCount': '{answered}/{total} sudah menjawab',
  'host.getReady': 'Bersiap…',
  'host.hurry': 'Waktu hampir habis',
  'host.autoAdvanceOn': 'Lanjut otomatis: Aktif',
  'host.autoAdvanceOff': 'Lanjut otomatis: Nonaktif',
  'host.autoAdvanceIn': 'Lanjut otomatis dalam {n} detik…',
  'host.soundOn': 'Suara: Aktif',
  'host.soundOff': 'Suara: Mati',
  'host.selfPacedBadge': 'Mandiri',
  'host.teamModeBadge': 'Mode tim',
  'host.selfPacedProgress': '{done}/{total} selesai',
  'host.selfPacedStudentDone': 'Selesai',
  'host.selfPacedStudentCount': '{a}/{t} terjawab',
  'host.finishSelfPaced': 'Akhiri sesi & simpan laporan',

  // Play
  'play.removed': 'Anda telah dikeluarkan dari sesi ini.',
  'play.backJoin': 'Kembali ke halaman gabung',
  'play.waitingTitle': 'Anda sudah bergabung!',
  'play.waitingDesc': 'Tunggu pengajar memulai kuis. Tetap di halaman ini.',
  'play.getReady': 'Bersiap…',
  'play.sent': 'Jawaban terkirim. Menunggu hasil dibuka…',
  'play.correct': 'Benar!',
  'play.wrong': 'Belum tepat',
  'play.unanswered': 'Waktu habis',
  'play.pointsGained': '+{n} poin',
  'play.totalScore': 'Total {n}',
  'play.rankLabel': 'Peringkat {n}',
  'play.finishedCorrect': '{n} benar',
  'play.joinAnother': 'Gabung sesi lain',
  'play.questionProgress': 'Soal {pos}/{total}',
  'play.selfPacedDoneTitle': 'Semua soal selesai!',
  'play.selfPacedDoneDesc': 'Anda telah menyelesaikan seluruh soal. Tunggu pengajar menutup sesi atau lihat peringkat sementara.',
  'play.selfPacedWaitingClose': 'Skor tercatat secara otomatis.',

  // Leaderboard & Podium
  'board.title': 'Peringkat teratas',
  'board.teamsTitle': 'Klasemen tim',
  'board.teamAvg': 'Rata-rata {n}',
  'board.teamMembers': '{n} anggota',
  'podium.title': 'Podium juara',
  'podium.subtitle': 'Tiga peserta dengan skor tertinggi di sesi ini.',
  'podium.points': '{n} poin',

  // Results
  'results.title': 'Laporan sesi',
  'results.downloadCsv': 'Unduh CSV',
  'results.notFinished': 'Sesi ini belum selesai.',
  'results.participants': 'Peserta',
  'results.avgScore': 'Rata-rata skor',
  'results.avgAccuracy': 'Rata-rata akurasi',
  'results.openedQuestions': 'Soal dibuka',
  'results.tableTitle': 'Klasemen akhir',
  'results.colRank': '#',
  'results.colName': 'Nama',
  'results.colScore': 'Skor',
  'results.colCorrect': 'Benar',
  'results.colWrong': 'Salah',
  'results.colBlank': 'Kosong',
  'results.colAccuracy': 'Akurasi',
  'results.noParticipants': 'Tidak ada peserta.',
  'results.perQuestion': 'Akurasi & distribusi per soal',
  'results.correctOf': '{c}/{t} benar',
  'results.colTeam': 'Tim',
  'results.clickRowHint': 'Klik baris peserta untuk melihat detail jawaban.',
  'results.breakdownTitle': 'Detail jawaban: {name}',
  'results.noAnswer': 'Tidak dijawab',
  'results.yourAnswer': 'Jawaban',
  'results.correctAnswer': 'Kunci',
  'results.responseTime': '{s} dtk',
  'results.distributionTitle': 'Distribusi jawaban',
  'results.teamStandings': 'Klasemen tim',
  'results.teamAvgLabel': 'Rata-rata poin',

  // Errors
  'err.not_allowed': 'Anda tidak punya akses untuk tindakan ini.',
  'err.pin_not_found': 'PIN tidak ditemukan. Periksa lagi PIN dari pengajar.',
  'err.locked': 'Lobby sudah dikunci oleh pengajar.',
  'err.removed': 'Anda tidak lagi menjadi peserta sesi ini.',
  'err.invalid_nickname': 'Nama panggilan harus 2–20 karakter.',
  'err.nickname_taken': 'Nama itu sudah dipakai. Pilih nama lain.',
  'err.session_full': 'Sesi sudah penuh (100 peserta).',
  'err.active_session': 'Masih ada sesi aktif. Selesaikan dulu dari Dashboard.',
  'err.invalid_quiz': 'Kuis belum lengkap: setiap soal perlu 2–4 opsi dan satu jawaban benar.',
  'err.invalid_options': 'Opsi tidak valid: isi 2–4 opsi dan pilih satu jawaban benar.',
  'err.closed': 'Waktu menjawab sudah habis.',
  'err.no_participants': 'Belum ada peserta yang bergabung.',
  'err.stale_state': 'Status sesi sudah berubah. Layar diperbarui.',
  'err.generic': 'Terjadi kesalahan. Coba lagi.',
} as const

export type TranslationKey = keyof typeof idDict

const enDict: Record<TranslationKey, string> = {
  // Common / Nav
  'nav.dashboard': 'Dashboard',
  'nav.join': 'Join',
  'nav.signOut': 'Sign out',
  'nav.backDashboard': 'Back to Dashboard',
  'nav.backEditor': 'Back to Editor',
  'nav.cancel': 'Cancel',
  'nav.save': 'Save',
  'nav.saving': 'Saving…',
  'nav.delete': 'Delete',
  'nav.edit': 'Edit',
  'nav.close': 'Close',
  'nav.reset': 'Reset',
  'nav.resetFilter': 'Reset filters',
  'nav.loading': 'Loading…',
  'nav.copied': 'Copied',
  'nav.copyLink': 'Copy link',
  'nav.duplicate': 'Duplicate',
  'nav.exportJson': 'Export JSON',
  'nav.importJson': 'Import JSON',

  // Auth / Login
  'login.subtitle': 'Live classroom quizzes built for faster prep, crisp pacing, and clear results.',
  'login.registerTitle': 'Create a teacher account',
  'login.signInTitle': 'Sign in as a teacher',
  'login.namePlaceholder': 'Your name',
  'login.emailPlaceholder': 'Email',
  'login.passwordPlaceholder': 'Password (min. 8 characters)',
  'login.registerCta': 'Create account',
  'login.signInCta': 'Sign in',
  'login.googleCta': 'Continue with Google',
  'login.checkEmail': 'Check your email to confirm your account.',
  'login.haveAccount': 'Already have an account? Sign in',
  'login.noAccount': 'Need an account? Register',
  'login.playerPrompt': 'Joining as a player?',
  'login.playerLink': 'Join with PIN',
  'login.feature1Title': 'Instant QR & PIN join',
  'login.feature1Desc': 'Students scan directly from your projector screen.',
  'login.feature2Title': 'Live scoring & podium',
  'login.feature2Desc': 'Standings update in real time with a top-3 podium.',
  'login.feature3Title': 'Templates & CSV export',
  'login.feature3Desc': 'Ready-made sets, bulk paste import, and clean reports.',

  // Dashboard
  'dash.title': 'Dashboard',
  'dash.subtitle': 'Organize quizzes, host live sessions, and review class performance.',
  'dash.newQuizPlaceholder': 'New quiz title…',
  'dash.levelPlaceholder': 'Level',
  'dash.categoryPlaceholder': 'Category',
  'dash.createQuiz': 'Create quiz',
  'dash.myQuizzes': 'My quizzes',
  'dash.allLevels': 'All levels',
  'dash.allCategories': 'All categories',
  'dash.noLevel': 'No level',
  'dash.noCategory': 'No category',
  'dash.emptyQuizzes': 'No quizzes yet. Create one above, import a JSON file, or pick a template below.',
  'dash.noFilterMatch': 'No quizzes match the selected filters.',
  'dash.tagButton': 'Tags',
  'dash.closeTagButton': 'Close',
  'dash.confirmDeleteQuiz': 'Delete quiz "{title}"? Past session reports will remain saved.',
  'dash.copySuffix': '(Copy)',
  'dash.importSuccess': 'Imported "{title}" successfully.',
  'dash.importError': 'Invalid JSON quiz file. Make sure it was exported from Loomway.',
  'dash.templatesTitle': 'Ready-to-use templates',
  'dash.templatesSubtitle': 'Start fast with JLPT N5–N3 Japanese quizzes and core school subjects.',
  'dash.noTemplateMatch': 'No templates match the selected filters.',
  'dash.importTemplate': 'Import template',
  'dash.importing': 'Importing…',
  'dash.previewQuestions': 'Preview',
  'dash.hideQuestions': 'Hide',
  'dash.questionsCount': '{n} questions',
  'dash.sessionsTitle': 'Session history',
  'dash.sessionFinished': 'Finished',
  'dash.sessionActive': 'Live',
  'dash.viewResults': 'Results',
  'dash.resumeSession': 'Resume',
  'dash.metricQuizzes': 'Quizzes',
  'dash.metricTemplates': 'Templates',
  'dash.metricSessions': 'Sessions',
  'dash.searchPlaceholder': 'Search quizzes or templates…',
  'dash.clearSearch': 'Clear search',
  'dash.practiceButton': 'Practice',

  // Quiz Editor
  'editor.quizTitle': 'Quiz title',
  'editor.level': 'Level',
  'editor.category': 'Category',
  'editor.startSession': 'Start session',
  'editor.preview': 'Preview & Practice',
  'editor.bulkPaste': 'Bulk paste',
  'editor.addQuestion': 'Add question',
  'editor.seconds': '{n}s',
  'editor.points': '{n} pts',
  'editor.optionsCount': '{n} options',
  'editor.moveUp': 'Move up',
  'editor.moveDown': 'Move down',
  'editor.confirmDeleteQuestion': 'Delete this question?',
  'editor.emptyQuestions': 'No questions yet. Add them one by one or use Bulk paste to import faster.',
  'editor.typeMc': 'Multiple choice',
  'editor.typeTf': 'True/False',
  'editor.questionType': 'Question type',
  'editor.questionPrompt': 'Prompt',
  'editor.optionsLegend': 'Answer options (select one correct answer)',
  'editor.optionCorrectAria': 'Mark option {n} correct',
  'editor.optionTextAria': 'Option {n} text',
  'editor.addOption': 'Add option',
  'editor.timeLimit': 'Time (seconds)',
  'editor.pointsLabel': 'Points',
  'editor.saveQuestion': 'Save question',
  'editor.correctTag': 'Correct',
  'editor.shuffleQuestions': 'Shuffle question order',
  'editor.shuffleOptions': 'Shuffle option order',
  'editor.timePresets': 'Time presets:',
  'editor.pointsPresets': 'Points presets:',
  'editor.sessionMode': 'Session mode',
  'editor.modeLive': 'Live (host-paced)',
  'editor.modeSelfPaced': 'Self-paced (students advance)',
  'editor.teamMode': 'Team mode (squads)',
  'editor.teamCount': 'Squads',
  'editor.instantTransition': 'Instant transition (skip 3s countdown)',

  // Bulk Import
  'bulk.title': 'Bulk paste questions',
  'bulk.desc': 'Paste multiple questions at once. Separate blocks with a blank line and prefix the right answer with *.',
  'bulk.insertExample': 'Insert example',
  'bulk.placeholder': 'What is the meaning of 「水」?\n* Water\nFire\nWind\nEarth',
  'bulk.formatHint': 'Also supports single-line format: Question | *Correct | Wrong | Wrong',
  'bulk.previewTitle': 'Preview ({valid} ready, {invalid} need fixes)',
  'bulk.invalidLine': 'Issue: {reason}',
  'bulk.importAction': 'Import {n} questions',
  'bulk.importing': 'Saving {done}/{total}…',
  'bulk.empty': 'Paste at least one question to begin.',

  // Preview & Self-Quiz
  'preview.title': 'Quiz preview',
  'preview.modeSlides': 'Slide preview',
  'preview.modePractice': 'Self-quiz',
  'preview.progress': 'Question {i} of {n}',
  'preview.prev': 'Previous',
  'preview.next': 'Next',
  'preview.empty': 'No questions yet.',
  'preview.showAnswer': 'Show answer',
  'preview.hideAnswer': 'Hide answer',
  'preview.practiceStartTitle': 'Interactive self-quiz',
  'preview.practiceStartDesc': 'Take this quiz yourself with countdown timers, speed scoring, and answer streaks.',
  'preview.practiceStartCta': 'Start practice',
  'preview.practiceScore': 'Score',
  'preview.practiceAccuracy': 'Accuracy',
  'preview.practiceBestStreak': 'Best streak',
  'preview.practiceSummaryTitle': 'Practice summary',
  'preview.practiceRetryAll': 'Retry all questions',
  'preview.practiceReview': 'Answer review',
  'preview.practiceNext': 'Next question',
  'preview.practiceFinish': 'View summary',
  'preview.practiceCorrectCount': '{c}/{t} correct',
  'preview.practiceRetryMissed': 'Retry missed ({n})',

  // Streaks
  'streak.badge': '{n}x streak',
  'streak.bonus': '+{n} bonus',

  // Join
  'join.title': 'Join a quiz',
  'join.subtitle': 'Enter the 6-digit PIN from your teacher screen and pick a nickname.',
  'join.pinLabel': 'Session PIN',
  'join.pinPlaceholder': '000000',
  'join.nicknameLabel': 'Nickname',
  'join.nicknamePlaceholder': 'e.g. Maya',
  'join.submit': 'Join now',
  'join.teacherLink': 'Sign in as a teacher',

  // Host
  'host.pinLabel': 'Join PIN',
  'host.scanPrompt': 'Scan QR or open',
  'host.joinUrlHint': 'and enter the PIN above.',
  'host.start': 'Start quiz',
  'host.cancelSession': 'Cancel session',
  'host.closeQuestion': 'Close question',
  'host.nextQuestion': 'Next question',
  'host.finish': 'Finish & show podium',
  'host.endNow': 'End',
  'host.confirmEnd': 'End the game now?',
  'host.viewReport': 'View full report',
  'host.participants': 'Participants ({n})',
  'host.waitingParticipants': 'Waiting for players to join…',
  'host.lockLobby': 'Lock lobby',
  'host.unlockLobby': 'Unlock lobby',
  'host.removeParticipant': 'Remove {name}',
  'host.confirmRemove': 'Remove {name} from this session?',
  'host.questionProgress': 'Question {pos} of {total}',
  'host.answeredCount': '{answered}/{total} answered',
  'host.getReady': 'Get ready…',
  'host.hurry': 'Time almost up',
  'host.autoAdvanceOn': 'Auto-advance: On',
  'host.autoAdvanceOff': 'Auto-advance: Off',
  'host.autoAdvanceIn': 'Advancing in {n}s…',
  'host.soundOn': 'Sound: On',
  'host.soundOff': 'Sound: Off',
  'host.selfPacedBadge': 'Self-paced',
  'host.teamModeBadge': 'Team mode',
  'host.selfPacedProgress': '{done}/{total} finished',
  'host.selfPacedStudentDone': 'Done',
  'host.selfPacedStudentCount': '{a}/{t} answered',
  'host.finishSelfPaced': 'End session & save report',

  // Play
  'play.removed': 'You have been removed from this session.',
  'play.backJoin': 'Back to join page',
  'play.waitingTitle': 'You are in!',
  'play.waitingDesc': 'Wait for your teacher to start the quiz. Keep this screen open.',
  'play.getReady': 'Get ready…',
  'play.sent': 'Answer submitted. Waiting for reveal…',
  'play.correct': 'Correct!',
  'play.wrong': 'Not quite',
  'play.unanswered': "Time's up",
  'play.pointsGained': '+{n} pts',
  'play.totalScore': 'Total {n}',
  'play.rankLabel': 'Rank {n}',
  'play.finishedCorrect': '{n} correct',
  'play.joinAnother': 'Join another session',
  'play.questionProgress': 'Question {pos}/{total}',
  'play.selfPacedDoneTitle': 'All questions complete!',
  'play.selfPacedDoneDesc': 'You have finished every question. Check the live standings below while others wrap up.',
  'play.selfPacedWaitingClose': 'Your score is saved automatically.',

  // Leaderboard & Podium
  'board.title': 'Top standings',
  'board.teamsTitle': 'Squad standings',
  'board.teamAvg': 'Avg {n}',
  'board.teamMembers': '{n} members',
  'podium.title': 'Final podium',
  'podium.subtitle': 'Top three scorers in this session.',
  'podium.points': '{n} pts',

  // Results
  'results.title': 'Session report',
  'results.downloadCsv': 'Download CSV',
  'results.notFinished': 'This session has not finished yet.',
  'results.participants': 'Participants',
  'results.avgScore': 'Average score',
  'results.avgAccuracy': 'Average accuracy',
  'results.openedQuestions': 'Questions played',
  'results.tableTitle': 'Final standings',
  'results.colRank': '#',
  'results.colName': 'Name',
  'results.colScore': 'Score',
  'results.colCorrect': 'Correct',
  'results.colWrong': 'Wrong',
  'results.colBlank': 'Blank',
  'results.colAccuracy': 'Accuracy',
  'results.noParticipants': 'No participants.',
  'results.perQuestion': 'Accuracy & answer distribution',
  'results.correctOf': '{c}/{t} correct',
  'results.colTeam': 'Squad',
  'results.clickRowHint': 'Click any student row to view their answers.',
  'results.breakdownTitle': 'Answer breakdown: {name}',
  'results.noAnswer': 'Unanswered',
  'results.yourAnswer': 'Picked',
  'results.correctAnswer': 'Correct',
  'results.responseTime': '{s}s',
  'results.distributionTitle': 'Answer distribution',
  'results.teamStandings': 'Squad standings',
  'results.teamAvgLabel': 'Avg score',

  // Errors
  'err.not_allowed': 'You do not have permission for this action.',
  'err.pin_not_found': 'PIN not found. Double-check the PIN on the host screen.',
  'err.locked': 'This lobby has been locked by the host.',
  'err.removed': 'You are no longer a participant in this session.',
  'err.invalid_nickname': 'Nickname must be 2–20 characters.',
  'err.nickname_taken': 'That nickname is already taken. Pick another.',
  'err.session_full': 'This session is full (100 participants).',
  'err.active_session': 'You already have an active session. Finish it from the Dashboard first.',
  'err.invalid_quiz': 'Quiz incomplete: every question needs 2–4 options and one correct answer.',
  'err.invalid_options': 'Invalid options: provide 2–4 options with one correct answer.',
  'err.closed': 'Time is up for this question.',
  'err.no_participants': 'No participants have joined yet.',
  'err.stale_state': 'Session state changed. Refreshing screen.',
  'err.generic': 'Something went wrong. Please try again.',
}

const dicts: Record<Lang, Record<TranslationKey, string>> = { id: idDict, en: enDict }

function readInitialLang(): Lang {
  try {
    const saved = window.localStorage.getItem(LANG_KEY)
    if (saved === 'en' || saved === 'id') return saved
  } catch {
    // ignore storage errors
  }
  return 'id'
}

export function translate(lang: Lang, key: TranslationKey, vars?: Record<string, string | number>): string {
  const template = dicts[lang][key] ?? idDict[key]
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''))
}

interface I18nValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nValue>({
  lang: 'id',
  setLang: () => {},
  t: (key, vars) => translate('id', key, vars),
})

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitialLang)

  useEffect(() => {
    document.documentElement.lang = lang
    try {
      window.localStorage.setItem(LANG_KEY, lang)
    } catch {
      // ignore storage errors
    }
  }, [lang])

  const setLang = (next: Lang) => setLangState(next)
  const t = (key: TranslationKey, vars?: Record<string, string | number>) => translate(lang, key, vars)

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>
}

export const useI18n = () => useContext(I18nContext)

export function LanguageToggle({ className = '' }: { className?: string }) {
  const { lang, setLang } = useI18n()
  return (
    <div
      role="group"
      aria-label="Language"
      className={`inline-flex items-center rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800 ${className}`}
    >
      {(['id', 'en'] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold uppercase transition ${
            lang === code
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-600 dark:text-white'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
          }`}
        >
          {code}
        </button>
      ))}
    </div>
  )
}

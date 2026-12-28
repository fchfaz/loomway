// Menjalankan migration asli di PostgreSQL (PGlite) dengan stub untuk schema auth/realtime Supabase.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'

const stubs = `
create role anon; create role authenticated;
create schema auth; create schema realtime;
create table auth.users (id uuid primary key, email text, is_anonymous boolean default false,
  raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create table realtime.messages (id serial, topic text, extension text, payload jsonb);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
create function realtime.send(p jsonb, e text, t text, private boolean) returns void language sql security definer
  as $$ insert into realtime.messages(topic, extension, payload) values (t, 'broadcast', p) $$;
grant usage on schema public, auth, realtime to authenticated;
grant select on realtime.messages to authenticated;
`
const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`
const [A, B, P1, P2, P3] = [1, 2, 3, 4, 5].map(id)
const anon = new Set([P1, P2, P3])
let db: PGlite

async function as(user: string) {
  await db.exec('reset role')
  await db.query(`select set_config('request.jwt', $1, false)`, [JSON.stringify({ sub: user, is_anonymous: anon.has(user) })])
  await db.exec('set role authenticated')
}
const rows = async (sql: string, p: unknown[] = []) => (await db.query<any>(sql, p)).rows
const one = async (sql: string, p: unknown[] = []) => Object.values((await rows(sql, p))[0] ?? {})[0] as any
const admin = async (sql: string, p: unknown[] = []) => { await db.exec('reset role'); return db.query(sql, p) }

let quiz: string, session: string, pin: string
const state = () => one('select get_session_state($1)', [session])
const advance = async (action: string) => {
  await as(A)
  const s = await state()
  await one('select advance_session($1,$2,$3)', [session, s.version, action])
}
/** Geser waktu soal ke belakang, seolah sudah berjalan `sec` detik. */
const elapse = async (sec: number) => {
  await admin(`update game_sessions set opens_at = clock_timestamp() - make_interval(secs => $1),
    closes_at = clock_timestamp() - make_interval(secs => $1) + interval '20 seconds' where id = $2`, [sec, session])
  await admin(`update session_questions q set opened_at = s.opens_at from game_sessions s
    where s.id = q.session_id and q.position = s.current_position and s.id = $1`, [session])
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(stubs)
  const dir = new URL('../migrations/', import.meta.url)
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), 'utf8'))
  for (const u of [A, B, P1, P2, P3])
    await db.query('insert into auth.users(id, email, is_anonymous) values ($1,$2,$3)', [u, anon.has(u) ? null : `${u.slice(-1)}@x.id`, anon.has(u)])
  await as(A)
  quiz = await one(`insert into quizzes(title) values ('Kuis A') returning id`)
  const opts = JSON.stringify([{ text: 'benar', is_correct: true }, { text: 'salah', is_correct: false }])
  for (const prompt of ['Soal 1', 'Soal 2'])
    await one(`select save_question($1,null,'multiple_choice',$2,20,1000,$3)`, [quiz, prompt, opts])
})

describe('RLS konten', () => {
  it('pengajar B dan user anonim tidak bisa membaca kuis A', async () => {
    for (const u of [B, P1]) {
      await as(u)
      expect(await rows('select * from quizzes')).toHaveLength(0)
      expect(await rows('select * from answer_options')).toHaveLength(0)
    }
  })
  it('user anonim tidak bisa membuat kuis; B tidak bisa memakai kuis A', async () => {
    await as(P1); await expect(rows(`insert into quizzes(title) values ('x')`)).rejects.toThrow()
    await as(B); await expect(one('select create_session($1)', [quiz])).rejects.toThrow('not_allowed')
  })
  it('database menolak soal tanpa tepat satu jawaban benar', async () => {
    await as(A)
    await expect(one(`select save_question($1,null,'true_false','x',20,1000,$2)`, [quiz, '[{"text":"a"},{"text":"b"}]'])).rejects.toThrow('invalid_options')
  })
  it('urutan soal bisa ditukar', async () => {
    await as(A)
    const ids = (await rows('select id from questions order by position')).map((r) => r.id)
    await one('select reorder_questions($1,$2)', [quiz, [ids[1], ids[0]]])
    expect((await rows('select id from questions order by position'))[0].id).toBe(ids[1])
    await one('select reorder_questions($1,$2)', [quiz, ids])
  })
  it('fungsi internal tidak bisa dipanggil client', async () => {
    await as(P1)
    await expect(rows('select * from standings($1)', [quiz])).rejects.toThrow('permission denied')
    await expect(one('select finish_session($1)', [quiz])).rejects.toThrow('permission denied')
  })
})

describe('alur permainan', () => {
  it('membuat sesi dan bergabung', async () => {
    await as(A)
    session = await one('select create_session($1)', [quiz])
    pin = (await state()).pin
    expect(pin).toMatch(/^\d{6}$/)
    await expect(one('select create_session($1)', [quiz])).rejects.toThrow('active_session')
    await as(P1); await one(`select join_session($1,'Ani')`, [pin])
    await as(P2)
    await expect(one(`select join_session($1,'ANI')`, [pin])).rejects.toThrow('nickname_taken')
    await expect(one(`select join_session('abc','Budi')`)).rejects.toThrow('pin_not_found')
    await one(`select join_session($1,'Budi')`, [pin])
  })
  it('hanya anggota yang bisa subscribe channel', async () => {
    const can = async (u: string, t: string) => { await as(u); return one('select can_access_topic($1)', [t]) }
    expect(await can(P1, `session:${session}`)).toBe(true)
    expect(await can(P1, `session:${session}:host`)).toBe(false)
    expect(await can(A, `session:${session}:host`)).toBe(true)
    expect(await can(P3, `session:${session}`)).toBe(false)
  })
  it('soal disembunyikan saat hitung mundur, kunci disembunyikan sampai reveal', async () => {
    await advance('start')
    await as(P1); expect((await state()).question).toBeUndefined()
    await elapse(5)
    await as(P1)
    const s = await state()
    expect(s.question.correct_option_id).toBeNull()
    expect(s.me.is_correct).toBeNull()
    expect(s.leaderboard).toBeUndefined()
    expect(await rows('select * from session_questions')).toHaveLength(0)
  })
  it('menilai jawaban dan menolak jawaban ganda', async () => {
    await as(P1)
    const q = (await state()).question
    const right = q.options.find((o: any) => o.text === 'benar').id
    expect(await one('select submit_answer($1,$2)', [q.id, right])).toBe('accepted')
    expect(await one('select submit_answer($1,$2)', [q.id, q.options[1].id])).toBe('already')
    expect((await state()).me.score).toBeUndefined()
  })
  it('klik ganda host tidak melompati tahap', async () => {
    await as(A)
    const v = (await state()).version
    await one(`select advance_session($1,$2,'close')`, [session, v])
    await expect(one(`select advance_session($1,$2,'next')`, [session, v])).rejects.toThrow('stale_state')
    await as(P1)
    const s = await state()
    expect(s.me.is_correct).toBe(true)
    expect(s.me.gained).toBeGreaterThan(860)
    expect(s.me.gained).toBeLessThanOrEqual(875)
  })
  it('menolak jawaban terlambat', async () => {
    await advance('next'); await elapse(22)
    await as(P2)
    const q = (await state()).question
    await expect(one('select submit_answer($1,$2)', [q.id, q.options[0].id])).rejects.toThrow('closed')
  })
  it('peserta yang dikeluarkan ditolak', async () => {
    await as(P3); await one(`select join_session($1,'Cici')`, [pin])
    await as(A)
    const cici = (await state()).participants.find((p: any) => p.nickname === 'Cici')
    await one('select remove_participant($1)', [cici.id])
    await as(P3)
    await expect(state()).rejects.toThrow('removed')
    await expect(one(`select join_session($1,'Cici2')`, [pin])).rejects.toThrow('removed')
  })
  it('hasil tersimpan dan tetap ada setelah kuis dihapus', async () => {
    await advance('finish')
    await as(A)
    await rows('delete from quizzes where id = $1', [quiz])
    const r = await rows('select score, rank, correct_count, unanswered_count from session_results order by rank')
    expect(r).toHaveLength(2)
    expect(r[0]).toMatchObject({ rank: 1, correct_count: 1, unanswered_count: 1 })
    expect(r[1]).toMatchObject({ score: 0, rank: 2, unanswered_count: 2 })
    await as(B); expect(await rows('select * from session_results')).toHaveLength(0)
  })
})

describe('scoring', () => {
  it.each([[0, 1000], [5000, 875], [15000, 625], [20000, 500], [99000, 500]])('%i ms -> %i', async (ms, score) => {
    await db.exec('reset role')
    expect(await one('select calc_score(1000,$1,20)', [ms])).toBe(score)
  })
})

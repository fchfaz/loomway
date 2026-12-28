-- Sesi permainan. Semua penulisan lewat RPC.
create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  quiz_id uuid references public.quizzes(id) on delete set null,
  quiz_title text not null,
  pin char(6) not null,
  status text not null default 'waiting' check (status in ('waiting','question','reveal','finished')),
  current_position int not null default 0,
  opens_at timestamptz,
  closes_at timestamptz,
  state_version int not null default 0,
  is_locked boolean not null default false,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create table public.session_questions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  position int not null,
  prompt text not null,
  type text not null,
  options jsonb not null,
  correct_option_id uuid not null,
  time_limit_s int not null,
  points int not null,
  opened_at timestamptz,
  unique (session_id, position)
);
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  nickname text not null,
  joined_at timestamptz not null default now(),
  removed_at timestamptz,
  unique (session_id, user_id)
);
create table public.answers (
  id uuid primary key default gen_random_uuid(),
  session_question_id uuid not null references public.session_questions(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  option_id uuid not null,
  is_correct boolean not null,
  response_ms int not null,
  score int not null,
  answered_at timestamptz not null default now(),
  unique (session_question_id, participant_id)
);
create table public.session_results (
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  score int not null,
  rank int not null,
  correct_count int not null,
  incorrect_count int not null,
  unanswered_count int not null,
  primary key (session_id, participant_id)
);
create index sessions_host on public.game_sessions(host_id);
create index answers_participant on public.answers(participant_id);
create index participants_user on public.participants(user_id);
create unique index active_pin on public.game_sessions(pin) where status <> 'finished';
create unique index one_active_session on public.game_sessions(host_id) where status <> 'finished';
create unique index unique_nickname on public.participants(session_id, lower(nickname)) where removed_at is null;

alter table public.game_sessions enable row level security;
alter table public.session_questions enable row level security;
alter table public.participants enable row level security;
alter table public.answers enable row level security;
alter table public.session_results enable row level security;

create policy host_read on public.game_sessions for select to authenticated
  using (public.is_teacher() and host_id = auth.uid());
create policy host_read on public.session_questions for select to authenticated
  using (public.is_teacher() and exists (select 1 from public.game_sessions s where s.id = session_id and s.host_id = auth.uid()));
create policy host_read on public.participants for select to authenticated
  using (public.is_teacher() and exists (select 1 from public.game_sessions s where s.id = session_id and s.host_id = auth.uid()));
create policy host_read on public.answers for select to authenticated
  using (public.is_teacher() and exists (select 1 from public.session_questions x join public.game_sessions s on s.id = x.session_id where x.id = session_question_id and s.host_id = auth.uid()));
create policy host_read on public.session_results for select to authenticated
  using (public.is_teacher() and exists (select 1 from public.game_sessions s where s.id = session_id and s.host_id = auth.uid()));

revoke all on public.game_sessions, public.session_questions, public.participants, public.answers, public.session_results from anon, authenticated;
grant select on public.game_sessions, public.session_questions, public.participants, public.answers, public.session_results to authenticated;

-- ---------- fungsi internal ----------
create function public.calc_score(p_points int, p_elapsed_ms int, p_limit_s int)
returns int language sql immutable set search_path = '' as $$
  select round(p_points * (1 - 0.5 * least(greatest(p_elapsed_ms, 0), p_limit_s * 1000)::numeric / (p_limit_s * 1000)))::int
$$;

-- Topik "session:{id}" untuk semua anggota, "session:{id}:host" khusus host,
-- supaya satu jawaban tidak membuat seluruh kelas mengambil ulang snapshot.
create function public.notify_session(p_session_id uuid, p_host_only boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('v', (select state_version from public.game_sessions where id = p_session_id)),
    'changed',
    'session:' || p_session_id::text || case when p_host_only then ':host' else '' end,
    true);
end $$;

-- Peringkat. Soal yang masih terbuka tidak dihitung agar skor tidak membocorkan kunci.
create function public.standings(p_session_id uuid)
returns table (participant_id uuid, nickname text, score int, rank int, correct_count int, incorrect_count int, unanswered_count int)
language sql stable security definer set search_path = '' as $$
  with closed as (
    select q.id from public.session_questions q join public.game_sessions s on s.id = q.session_id
    where s.id = p_session_id and q.opened_at is not null
      and not (s.status = 'question' and q.position = s.current_position)
  ), totals as (
    select p.id, p.nickname,
      coalesce(sum(a.score), 0)::int as score,
      coalesce(sum(a.response_ms) filter (where a.is_correct), 0) as correct_ms,
      count(a.id) filter (where a.is_correct)::int as correct_count,
      count(a.id) filter (where not a.is_correct)::int as incorrect_count,
      ((select count(*) from closed) - count(a.id))::int as unanswered_count
    from public.participants p
    left join public.answers a on a.participant_id = p.id and a.session_question_id in (select id from closed)
    where p.session_id = p_session_id and p.removed_at is null
    group by p.id, p.nickname
  )
  select id, nickname, score, (rank() over (order by score desc, correct_ms asc))::int,
    correct_count, incorrect_count, unanswered_count
  from totals
$$;

create function public.finish_session(p_session_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Hitung mundur yang belum selesai berarti soal belum pernah terlihat.
  update public.session_questions set opened_at = null
    where session_id = p_session_id and opened_at > clock_timestamp();
  update public.game_sessions set status = 'finished', finished_at = now(),
    state_version = state_version + 1 where id = p_session_id and status <> 'finished';
  if not found then return; end if;
  insert into public.session_results(session_id, participant_id, score, rank, correct_count, incorrect_count, unanswered_count)
  select p_session_id, participant_id, score, rank, correct_count, incorrect_count, unanswered_count
  from public.standings(p_session_id);
end $$;

create function public.open_question(p_session_id uuid, p_position int)
returns void language plpgsql security definer set search_path = '' as $$
declare v_open timestamptz := now() + interval '3 seconds'; v_limit int;
begin
  update public.session_questions set opened_at = v_open
  where session_id = p_session_id and position = p_position
  returning time_limit_s into v_limit;
  update public.game_sessions set status = 'question', current_position = p_position,
    opens_at = v_open, closes_at = v_open + make_interval(secs => v_limit),
    state_version = state_version + 1
  where id = p_session_id;
end $$;

-- ---------- RPC ----------
create function public.create_session(p_quiz_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_quiz public.quizzes; v_id uuid; v_old uuid; v_try int := 0;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  select * into v_quiz from public.quizzes where id = p_quiz_id and owner_id = auth.uid() for update;
  if not found then raise exception 'not_allowed'; end if;

  for v_old in select id from public.game_sessions
    where host_id = auth.uid() and status <> 'finished' and created_at < now() - interval '12 hours'
  loop perform public.finish_session(v_old); end loop;
  if exists (select 1 from public.game_sessions where host_id = auth.uid() and status <> 'finished')
  then raise exception 'active_session'; end if;

  if not exists (select 1 from public.questions where quiz_id = p_quiz_id)
     or exists (
       select 1 from public.questions q where q.quiz_id = p_quiz_id and (
         (select count(*) from public.answer_options o where o.question_id = q.id) not between 2 and 4
         or (q.type = 'true_false' and (select count(*) from public.answer_options o where o.question_id = q.id) <> 2)
         or (select count(*) from public.answer_options o where o.question_id = q.id and o.is_correct) <> 1))
  then raise exception 'invalid_quiz'; end if;

  loop
    begin
      insert into public.game_sessions(host_id, quiz_id, quiz_title, pin)
      values (auth.uid(), v_quiz.id, v_quiz.title, lpad(floor(random() * 1000000)::int::text, 6, '0'))
      returning id into v_id;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 10 then raise; end if;
    end;
  end loop;

  insert into public.session_questions(session_id, position, prompt, type, options, correct_option_id, time_limit_s, points)
  select v_id, row_number() over (order by q.position), q.prompt, q.type,
    (select jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text) order by o.position) from public.answer_options o where o.question_id = q.id),
    (select o.id from public.answer_options o where o.question_id = q.id and o.is_correct),
    q.time_limit_s, q.points
  from public.questions q where q.quiz_id = p_quiz_id;
  return v_id;
end $$;

create function public.join_session(p_pin text, p_nickname text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_s public.game_sessions; v_p public.participants; v_name text := btrim(p_nickname);
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  select * into v_s from public.game_sessions where pin = p_pin and status <> 'finished' for update;
  if not found then raise exception 'pin_not_found'; end if;
  if v_s.host_id = auth.uid() then raise exception 'not_allowed'; end if;
  select * into v_p from public.participants where session_id = v_s.id and user_id = auth.uid();
  if found then
    if v_p.removed_at is not null then raise exception 'removed'; end if;
    return v_s.id;
  end if;
  if v_s.is_locked then raise exception 'locked'; end if;
  if v_name is null or char_length(v_name) not between 2 and 20 then raise exception 'invalid_nickname'; end if;
  if (select count(*) from public.participants where session_id = v_s.id and removed_at is null) >= 100
  then raise exception 'session_full'; end if;
  begin
    insert into public.participants(session_id, user_id, nickname) values (v_s.id, auth.uid(), v_name);
  exception when unique_violation then raise exception 'nickname_taken';
  end;
  perform public.notify_session(v_s.id, true);
  return v_s.id;
end $$;

create function public.get_session_state(p_session_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_s public.game_sessions; v_q public.session_questions; v_p public.participants;
  v_host boolean; v_out jsonb; v_answer public.answers;
begin
  select * into v_s from public.game_sessions where id = p_session_id;
  if not found then raise exception 'not_allowed'; end if;
  v_host := public.is_teacher() and v_s.host_id = auth.uid();
  if v_host is not true then
    select * into v_p from public.participants
    where session_id = p_session_id and user_id = auth.uid() and removed_at is null;
    if not found then raise exception 'removed'; end if;
  end if;

  v_out := jsonb_build_object(
    'server_now', clock_timestamp(),
    'title', v_s.quiz_title, 'pin', v_s.pin, 'status', v_s.status,
    'position', v_s.current_position,
    'total', (select count(*) from public.session_questions where session_id = p_session_id),
    'opens_at', v_s.opens_at, 'closes_at', v_s.closes_at,
    'version', v_s.state_version, 'locked', v_s.is_locked);

  select * into v_q from public.session_questions
  where session_id = p_session_id and position = v_s.current_position;

  -- Soal baru dikirim setelah hitung mundur; kunci baru dikirim saat reveal.
  if v_s.status = 'reveal' or (v_s.status = 'question' and clock_timestamp() >= v_s.opens_at) then
    v_out := v_out || jsonb_build_object('question', jsonb_build_object(
      'id', v_q.id, 'prompt', v_q.prompt, 'type', v_q.type, 'options', v_q.options,
      'points', v_q.points,
      'correct_option_id', case when v_s.status = 'reveal' then v_q.correct_option_id end));
  end if;

  if v_host then
    v_out := v_out || jsonb_build_object(
      'participants', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nickname', nickname) order by joined_at)
        from public.participants where session_id = p_session_id and removed_at is null), '[]'::jsonb),
      'answered_count', (select count(*) from public.answers a join public.participants p on p.id = a.participant_id
        where a.session_question_id = v_q.id and p.removed_at is null));
    if v_s.status = 'reveal' then
      v_out := v_out || jsonb_build_object('distribution', coalesce((
        select jsonb_object_agg(option_id, n) from (
          select a.option_id, count(*) n from public.answers a join public.participants p on p.id = a.participant_id
          where a.session_question_id = v_q.id and p.removed_at is null group by a.option_id) d), '{}'::jsonb));
    end if;
  else
    select * into v_answer from public.answers where session_question_id = v_q.id and participant_id = v_p.id;
    v_out := v_out || jsonb_build_object('me', jsonb_build_object(
      'nickname', v_p.nickname,
      'answer_option_id', v_answer.option_id,
      'is_correct', case when v_s.status = 'reveal' then coalesce(v_answer.is_correct, false) end,
      'gained', case when v_s.status = 'reveal' then coalesce(v_answer.score, 0) end));
    if v_s.status in ('reveal','finished') then
      v_out := jsonb_set(v_out, '{me}', (v_out->'me') || coalesce((
        select jsonb_build_object('score', score, 'rank', rank, 'correct_count', correct_count)
        from public.standings(p_session_id) where participant_id = v_p.id), '{}'::jsonb));
    end if;
  end if;

  if v_s.status in ('reveal','finished') then
    v_out := v_out || jsonb_build_object('leaderboard', coalesce((
      select jsonb_agg(jsonb_build_object('nickname', nickname, 'score', score, 'rank', rank) order by rank, nickname)
      from (select * from public.standings(p_session_id) order by rank, nickname limit 5) t), '[]'::jsonb));
  end if;
  return v_out;
end $$;

create function public.submit_answer(p_session_question_id uuid, p_option_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_q public.session_questions; v_s public.game_sessions; v_p public.participants;
  v_now timestamptz; v_ms int; v_correct boolean; v_rows int;
begin
  select * into v_q from public.session_questions where id = p_session_question_id;
  if not found then raise exception 'not_allowed'; end if;
  select * into v_s from public.game_sessions where id = v_q.session_id for share;
  v_now := clock_timestamp();
  select * into v_p from public.participants
  where session_id = v_q.session_id and user_id = auth.uid() and removed_at is null;
  if not found then raise exception 'removed'; end if;
  if exists (select 1 from public.answers where session_question_id = v_q.id and participant_id = v_p.id)
  then return 'already'; end if;
  if v_s.status <> 'question' or v_s.current_position <> v_q.position
     or v_now < v_s.opens_at or v_now > v_s.closes_at + interval '1 second'
  then raise exception 'closed'; end if;
  if not exists (select 1 from jsonb_array_elements(v_q.options) o where (o->>'id')::uuid = p_option_id)
  then raise exception 'invalid_option'; end if;

  v_ms := least(floor(extract(epoch from (v_now - v_s.opens_at)) * 1000)::int, v_q.time_limit_s * 1000);
  v_correct := p_option_id = v_q.correct_option_id;
  insert into public.answers(session_question_id, participant_id, option_id, is_correct, response_ms, score)
  values (v_q.id, v_p.id, p_option_id, v_correct, v_ms,
    case when v_correct then public.calc_score(v_q.points, v_ms, v_q.time_limit_s) else 0 end)
  on conflict (session_question_id, participant_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return 'already'; end if;
  perform public.notify_session(v_q.session_id, true);
  return 'accepted';
end $$;

create function public.advance_session(p_session_id uuid, p_expected_version int, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_s public.game_sessions;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  select * into v_s from public.game_sessions where id = p_session_id and host_id = auth.uid() for update;
  if not found then raise exception 'not_allowed'; end if;
  if v_s.state_version <> p_expected_version then raise exception 'stale_state'; end if;

  if p_action = 'start' and v_s.status = 'waiting' then
    if not exists (select 1 from public.participants where session_id = p_session_id and removed_at is null)
    then raise exception 'no_participants'; end if;
    perform public.open_question(p_session_id, 1);
  elsif p_action = 'close' and v_s.status = 'question' then
    update public.game_sessions set status = 'reveal', state_version = state_version + 1 where id = p_session_id;
  elsif p_action = 'next' and v_s.status = 'reveal' then
    if exists (select 1 from public.session_questions where session_id = p_session_id and position = v_s.current_position + 1)
    then perform public.open_question(p_session_id, v_s.current_position + 1);
    else perform public.finish_session(p_session_id);
    end if;
  elsif p_action = 'finish' and v_s.status <> 'finished' then
    perform public.finish_session(p_session_id);
  else
    raise exception 'invalid_action';
  end if;
  perform public.notify_session(p_session_id);
end $$;

create function public.remove_participant(p_participant_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_session uuid;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  update public.participants p set removed_at = now() from public.game_sessions s
  where p.id = p_participant_id and s.id = p.session_id and s.host_id = auth.uid()
    and s.status <> 'finished' and p.removed_at is null
  returning s.id into v_session;
  if v_session is null then raise exception 'not_allowed'; end if;
  perform public.notify_session(v_session);
end $$;

create function public.set_lock(p_session_id uuid, p_locked boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  update public.game_sessions set is_locked = p_locked
  where id = p_session_id and host_id = auth.uid() and status <> 'finished';
  if not found then raise exception 'not_allowed'; end if;
  perform public.notify_session(p_session_id, true);
end $$;

-- ---------- Realtime private channel ----------
create function public.can_access_topic(p_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.game_sessions s where
      (p_topic = 'session:' || s.id::text and (
        (public.is_teacher() and s.host_id = auth.uid()) or exists (
          select 1 from public.participants p where p.session_id = s.id and p.user_id = auth.uid() and p.removed_at is null)))
      or (p_topic = 'session:' || s.id::text || ':host' and public.is_teacher() and s.host_id = auth.uid()))
$$;
create policy session_members_receive on realtime.messages for select to authenticated
  using (extension = 'broadcast' and public.can_access_topic((select realtime.topic())));

-- ---------- pembersihan user anonim (jalankan manual atau jadwalkan) ----------
create function public.cleanup_anonymous_users()
returns int language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  delete from auth.users where is_anonymous and created_at < now() - interval '30 days';
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ---------- hak execute ----------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.is_teacher(), public.can_access_topic(text),
  public.save_question(uuid, uuid, text, text, int, int, jsonb),
  public.reorder_questions(uuid, uuid[]),
  public.create_session(uuid), public.join_session(text, text), public.get_session_state(uuid),
  public.submit_answer(uuid, uuid), public.advance_session(uuid, int, text),
  public.remove_participant(uuid), public.set_lock(uuid, boolean)
to authenticated;

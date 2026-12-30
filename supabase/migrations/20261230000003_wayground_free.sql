-- Wayground / Quizizz free-tier feature parity migration
-- Adds: multi_select, fill_blank, poll, open_ended, slide question types,
-- answer explanations, image URLs, accepted answers, session modes (live/self_paced/test),
-- team mode, shuffle options, instant transition, show_leaderboard, power-ups,
-- optional deadline, player avatars, streak bonuses, self-paced review, and full reports.

-- 1. Extend questions table
alter table public.questions drop constraint if exists questions_type_check;
alter table public.questions drop constraint if exists questions_prompt_check;
alter table public.questions drop constraint if exists questions_time_limit_s_check;
alter table public.questions drop constraint if exists questions_points_check;

alter table public.questions
  add constraint questions_type_check
    check (type in ('multiple_choice','multi_select','true_false','fill_blank','poll','open_ended','slide')),
  add constraint questions_prompt_check
    check (char_length(btrim(prompt)) between 1 and 1000),
  add constraint questions_time_limit_s_check
    check (time_limit_s between 5 and 180),
  add constraint questions_points_check
    check (points between 0 and 2000),
  add column if not exists explanation text check (explanation is null or char_length(explanation) <= 1000),
  add column if not exists image_url text check (image_url is null or char_length(image_url) <= 1000),
  add column if not exists accepted_answers jsonb;

-- Allow multiple correct options for multi_select (enforce single-correct in save_question for MC/TF)
drop index if exists public.one_correct_option;

-- 2. Extend game_sessions table
alter table public.game_sessions
  add column if not exists mode text not null default 'live' check (mode in ('live','self_paced','test')),
  add column if not exists team_mode boolean not null default false,
  add column if not exists team_count int not null default 2 check (team_count between 2 and 4),
  add column if not exists instant_transition boolean not null default false,
  add column if not exists show_leaderboard boolean not null default true,
  add column if not exists allow_powerups boolean not null default true,
  add column if not exists deadline_at timestamptz;

-- 3. Extend session_questions table
alter table public.session_questions
  alter column correct_option_id drop not null,
  add column if not exists correct_option_ids jsonb not null default '[]'::jsonb,
  add column if not exists explanation text,
  add column if not exists image_url text,
  add column if not exists accepted_answers jsonb;

update public.session_questions
set correct_option_ids = jsonb_build_array(correct_option_id)
where correct_option_id is not null and correct_option_ids = '[]'::jsonb;

-- 4. Extend participants table
alter table public.participants
  add column if not exists team text,
  add column if not exists avatar text;

-- 5. Extend answers table
alter table public.answers
  alter column option_id drop not null,
  add column if not exists option_ids jsonb,
  add column if not exists text_answer text;

-- 6. Helper functions
create or replace function public.streak_bonus(p_streak int)
returns int language sql immutable set search_path = '' as $$
  select case when p_streak < 2 then 0 else least(500, (p_streak - 1) * 100) end
$$;

create or replace function public.normalize_answer(p_text text)
returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(btrim(coalesce(p_text, '')), '\s+', ' ', 'g'))
$$;

create or replace function public.is_graded_type(p_type text)
returns boolean language sql immutable set search_path = '' as $$
  select p_type in ('multiple_choice','multi_select','true_false','fill_blank')
$$;

-- 7. Updated standings (handles teams, avatars, streaks, polls/slides excluded from graded counts)
drop function if exists public.standings(uuid);
create function public.standings(p_session_id uuid)
returns table (
  participant_id uuid,
  nickname text,
  team text,
  avatar text,
  score int,
  rank int,
  correct_count int,
  incorrect_count int,
  unanswered_count int,
  streak int
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_mode text;
  v_graded_total int;
begin
  select mode into v_mode from public.game_sessions where id = p_session_id;

  select count(*)::int into v_graded_total
  from public.session_questions q
  join public.game_sessions s on s.id = q.session_id
  where s.id = p_session_id
    and q.opened_at is not null
    and public.is_graded_type(q.type)
    and (v_mode in ('self_paced','test') or not (s.status = 'question' and q.position = s.current_position));

  return query
  with closed as (
    select q.id, q.position, q.type
    from public.session_questions q
    join public.game_sessions s on s.id = q.session_id
    where s.id = p_session_id
      and q.opened_at is not null
      and (v_mode in ('self_paced','test') or not (s.status = 'question' and q.position = s.current_position))
  ), graded as (
    select id, position from closed where public.is_graded_type(type)
  ), totals as (
    select
      p.id,
      p.nickname,
      p.team,
      p.avatar,
      coalesce(sum(a.score) filter (where c.id is not null), 0)::int as score,
      coalesce(sum(a.response_ms) filter (where g.id is not null and a.is_correct), 0) as correct_ms,
      count(a.id) filter (where g.id is not null and a.is_correct)::int as correct_count,
      count(a.id) filter (where g.id is not null and not a.is_correct)::int as incorrect_count,
      greatest(0, v_graded_total - count(a.id) filter (where g.id is not null))::int as unanswered_count,
      coalesce((
        select count(*)::int from (
          select r.is_ok,
            row_number() over (order by r.ord desc) as rn,
            sum(case when r.is_ok then 0 else 1 end) over (order by r.ord desc) as breaks
          from (
            select
              case when v_mode in ('self_paced','test') then a2.answered_at else to_timestamp(g2.position) end as ord,
              coalesce(a2.is_correct, false) as is_ok
            from graded g2
            left join public.answers a2 on a2.session_question_id = g2.id and a2.participant_id = p.id
            where v_mode not in ('self_paced','test') or a2.id is not null
          ) r
        ) s2
        where s2.breaks = 0 and s2.is_ok
      ), 0)::int as streak
    from public.participants p
    left join public.answers a on a.participant_id = p.id
    left join closed c on c.id = a.session_question_id
    left join graded g on g.id = a.session_question_id
    where p.session_id = p_session_id and p.removed_at is null
    group by p.id, p.nickname, p.team, p.avatar
  )
  select
    t.id,
    t.nickname,
    t.team,
    t.avatar,
    t.score,
    (rank() over (order by t.score desc, t.correct_ms asc))::int,
    t.correct_count,
    t.incorrect_count,
    t.unanswered_count,
    t.streak
  from totals t;
end $$;

-- 8. Update open_question to respect instant_transition
create or replace function public.open_question(p_session_id uuid, p_position int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_instant boolean;
  v_open timestamptz;
  v_limit int;
  v_type text;
begin
  select coalesce(instant_transition, false) into v_instant from public.game_sessions where id = p_session_id;
  v_open := case when v_instant then now() else now() + interval '3 seconds' end;

  update public.session_questions set opened_at = v_open
  where session_id = p_session_id and position = p_position
  returning time_limit_s, type into v_limit, v_type;

  update public.game_sessions set
    status = 'question',
    current_position = p_position,
    opens_at = v_open,
    closes_at = case when v_type = 'slide' then null else v_open + make_interval(secs => v_limit) end,
    state_version = state_version + 1
  where id = p_session_id;
end $$;

-- 9. Update finish_session to match updated standings columns
create or replace function public.finish_session(p_session_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.session_questions set opened_at = null
    where session_id = p_session_id and opened_at > clock_timestamp();
  update public.game_sessions set status = 'finished', finished_at = now(),
    state_version = state_version + 1 where id = p_session_id and status <> 'finished';
  if not found then return; end if;
  insert into public.session_results(session_id, participant_id, score, rank, correct_count, incorrect_count, unanswered_count)
  select p_session_id, participant_id, score, rank, correct_count, incorrect_count, unanswered_count
  from public.standings(p_session_id);
end $$;

-- 10. Updated save_question RPC (all 7 question types + explanation + image_url + accepted_answers)
drop function if exists public.save_question(uuid, uuid, text, text, int, int, jsonb);
create function public.save_question(
  p_quiz_id uuid,
  p_question_id uuid,
  p_type text,
  p_prompt text,
  p_time_limit_s int,
  p_points int,
  p_options jsonb,
  p_explanation text default null,
  p_image_url text default null,
  p_accepted_answers jsonb default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := p_question_id;
  v_n int;
  v_correct int;
  v_answers jsonb := null;
  v_img text := nullif(btrim(coalesce(p_image_url, '')), '');
  v_exp text := nullif(btrim(coalesce(p_explanation, '')), '');
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  perform 1 from public.quizzes where id = p_quiz_id and owner_id = auth.uid() for update;
  if not found then raise exception 'not_allowed'; end if;
  if p_type not in ('multiple_choice','multi_select','true_false','fill_blank','poll','open_ended','slide')
  then raise exception 'invalid_options'; end if;
  if v_img is not null and v_img !~ '^https?://' then raise exception 'invalid_options'; end if;
  if jsonb_typeof(p_options) is distinct from 'array' then raise exception 'invalid_options'; end if;

  v_n := jsonb_array_length(p_options);
  v_correct := (select count(*) from jsonb_array_elements(p_options) o where coalesce((o->>'is_correct')::boolean, false));

  if p_type = 'multiple_choice' then
    if v_n < 2 or v_n > 6 or v_correct <> 1 then raise exception 'invalid_options'; end if;
  elsif p_type = 'true_false' then
    if v_n <> 2 or v_correct <> 1 then raise exception 'invalid_options'; end if;
  elsif p_type = 'multi_select' then
    if v_n < 2 or v_n > 6 or v_correct < 1 then raise exception 'invalid_options'; end if;
  elsif p_type = 'poll' then
    if v_n < 2 or v_n > 6 then raise exception 'invalid_options'; end if;
  elsif p_type = 'fill_blank' then
    if jsonb_typeof(p_accepted_answers) is distinct from 'array' then raise exception 'invalid_options'; end if;
    select coalesce(jsonb_agg(btrim(val)), '[]'::jsonb) into v_answers
    from jsonb_array_elements_text(p_accepted_answers) val
    where char_length(btrim(val)) > 0;
    if jsonb_array_length(v_answers) < 1 then raise exception 'invalid_options'; end if;
  end if;

  if v_id is null then
    insert into public.questions(quiz_id, type, prompt, position, time_limit_s, points, explanation, image_url, accepted_answers)
    values (
      p_quiz_id, p_type, btrim(p_prompt),
      (select coalesce(max(position), 0) + 1 from public.questions where quiz_id = p_quiz_id),
      p_time_limit_s, p_points, v_exp, v_img, v_answers
    )
    returning id into v_id;
  else
    update public.questions set
      type = p_type,
      prompt = btrim(p_prompt),
      time_limit_s = p_time_limit_s,
      points = p_points,
      explanation = v_exp,
      image_url = v_img,
      accepted_answers = v_answers
    where id = v_id and quiz_id = p_quiz_id;
    if not found then raise exception 'not_allowed'; end if;
    delete from public.answer_options where question_id = v_id;
  end if;

  if p_type in ('multiple_choice','multi_select','true_false','poll') then
    insert into public.answer_options(question_id, text, position, is_correct)
    select
      v_id,
      btrim(o.value->>'text'),
      o.ordinality,
      case when p_type = 'poll' then false else coalesce((o.value->>'is_correct')::boolean, false) end
    from jsonb_array_elements(p_options) with ordinality o;
  end if;

  update public.quizzes set updated_at = now() where id = p_quiz_id;
  return v_id;
end $$;

-- 11. Updated create_session RPC (supports shuffle, modes, team mode, instant transition, leaderboard, power-ups, deadline)
drop function if exists public.create_session(uuid);
create function public.create_session(
  p_quiz_id uuid,
  p_shuffle_questions boolean default false,
  p_shuffle_options boolean default false,
  p_mode text default 'live',
  p_team_mode boolean default false,
  p_team_count int default 2,
  p_instant_transition boolean default false,
  p_show_leaderboard boolean default true,
  p_allow_powerups boolean default true,
  p_deadline_at timestamptz default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_quiz public.quizzes;
  v_id uuid;
  v_old uuid;
  v_try int := 0;
  v_mode text := case when p_mode in ('self_paced','test') then p_mode else 'live' end;
  v_team_count int := least(4, greatest(2, coalesce(p_team_count, 2)));
  v_q record;
  v_pos int := 0;
  v_opts jsonb;
  v_correct_id uuid;
  v_correct_ids jsonb;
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
         (q.type = 'multiple_choice' and (
           (select count(*) from public.answer_options o where o.question_id = q.id) not between 2 and 6
           or (select count(*) from public.answer_options o where o.question_id = q.id and o.is_correct) <> 1))
         or (q.type = 'true_false' and (
           (select count(*) from public.answer_options o where o.question_id = q.id) <> 2
           or (select count(*) from public.answer_options o where o.question_id = q.id and o.is_correct) <> 1))
         or (q.type = 'multi_select' and (
           (select count(*) from public.answer_options o where o.question_id = q.id) not between 2 and 6
           or (select count(*) from public.answer_options o where o.question_id = q.id and o.is_correct) < 1))
         or (q.type = 'poll' and (
           (select count(*) from public.answer_options o where o.question_id = q.id) not between 2 and 6))
         or (q.type = 'fill_blank' and (
           q.accepted_answers is null or jsonb_array_length(q.accepted_answers) < 1))
       ))
  then raise exception 'invalid_quiz'; end if;

  loop
    begin
      insert into public.game_sessions(
        host_id, quiz_id, quiz_title, pin,
        mode, team_mode, team_count, instant_transition, show_leaderboard, allow_powerups, deadline_at
      ) values (
        auth.uid(), v_quiz.id, v_quiz.title, lpad(floor(random() * 1000000)::int::text, 6, '0'),
        v_mode, coalesce(p_team_mode, false), v_team_count,
        coalesce(p_instant_transition, false),
        case when v_mode = 'test' then false else coalesce(p_show_leaderboard, true) end,
        case when v_mode = 'test' then false else coalesce(p_allow_powerups, true) end,
        p_deadline_at
      )
      returning id into v_id;
      exit;
    exception when unique_violation then
      v_try := v_try + 1;
      if v_try >= 10 then raise; end if;
    end;
  end loop;

  for v_q in
    select * from public.questions
    where quiz_id = p_quiz_id
    order by case when coalesce(p_shuffle_questions, false) then random() else position::double precision end
  loop
    v_pos := v_pos + 1;
    if v_q.type in ('multiple_choice','multi_select','true_false','poll') then
      select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'text', o.text)
        order by case when coalesce(p_shuffle_options, false) and v_q.type <> 'true_false' then random() else o.position::double precision end), '[]'::jsonb)
      into v_opts
      from public.answer_options o where o.question_id = v_q.id;

      select o.id into v_correct_id
      from public.answer_options o where o.question_id = v_q.id and o.is_correct
      order by o.position limit 1;

      select coalesce(jsonb_agg(o.id order by o.position), '[]'::jsonb)
      into v_correct_ids
      from public.answer_options o where o.question_id = v_q.id and o.is_correct;
    else
      v_opts := '[]'::jsonb;
      v_correct_id := null;
      v_correct_ids := '[]'::jsonb;
    end if;

    insert into public.session_questions(
      session_id, position, prompt, type, options, correct_option_id, correct_option_ids,
      time_limit_s, points, explanation, image_url, accepted_answers
    ) values (
      v_id, v_pos, v_q.prompt, v_q.type, v_opts, v_correct_id, v_correct_ids,
      v_q.time_limit_s, v_q.points, v_q.explanation, v_q.image_url, v_q.accepted_answers
    );
  end loop;

  return v_id;
end $$;

-- 12. Updated join_session RPC (balanced team assignment + avatar)
drop function if exists public.join_session(text, text);
create function public.join_session(p_pin text, p_nickname text, p_avatar text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_s public.game_sessions;
  v_p public.participants;
  v_name text := btrim(p_nickname);
  v_avatar text := nullif(btrim(coalesce(p_avatar, '')), '');
  v_team text := null;
begin
  if auth.uid() is null then raise exception 'not_allowed'; end if;
  select * into v_s from public.game_sessions where pin = p_pin and status <> 'finished' for update;
  if not found then raise exception 'pin_not_found'; end if;
  if v_s.host_id = auth.uid() then raise exception 'not_allowed'; end if;
  if v_s.deadline_at is not null and clock_timestamp() > v_s.deadline_at then raise exception 'closed'; end if;

  select * into v_p from public.participants where session_id = v_s.id and user_id = auth.uid();
  if found then
    if v_p.removed_at is not null then raise exception 'removed'; end if;
    return v_s.id;
  end if;
  if v_s.is_locked then raise exception 'locked'; end if;
  if v_name is null or char_length(v_name) not between 2 and 20 then raise exception 'invalid_nickname'; end if;
  if (select count(*) from public.participants where session_id = v_s.id and removed_at is null) >= 100
  then raise exception 'session_full'; end if;

  if v_s.team_mode then
    select 'team-' || g.i::text into v_team
    from generate_series(1, least(4, greatest(2, v_s.team_count))) g(i)
    left join public.participants p on p.session_id = v_s.id and p.removed_at is null and p.team = 'team-' || g.i::text
    group by g.i
    order by count(p.id) asc, g.i asc
    limit 1;
  end if;

  begin
    insert into public.participants(session_id, user_id, nickname, team, avatar)
    values (v_s.id, auth.uid(), v_name, v_team, v_avatar);
  exception when unique_violation then raise exception 'nickname_taken';
  end;
  perform public.notify_session(v_s.id, true);
  return v_s.id;
end $$;

-- 13. Updated submit_answer RPC (supports MC, TF, multi_select, fill_blank, poll, open_ended, slide, double-points power-up)
drop function if exists public.submit_answer(uuid, uuid);
create function public.submit_answer(
  p_session_question_id uuid,
  p_option_id uuid default null,
  p_option_ids jsonb default null,
  p_text_answer text default null,
  p_used_double boolean default false
) returns text language plpgsql security definer set search_path = '' as $$
declare
  v_q public.session_questions;
  v_s public.game_sessions;
  v_p public.participants;
  v_now timestamptz;
  v_ms int;
  v_correct boolean := false;
  v_score int := 0;
  v_rows int;
  v_selected jsonb := null;
  v_single_opt uuid := p_option_id;
  v_text text := nullif(btrim(coalesce(p_text_answer, '')), '');
  v_self boolean;
  v_prior_streak int := 0;
  v_mult int := 1;
begin
  select * into v_q from public.session_questions where id = p_session_question_id;
  if not found then raise exception 'not_allowed'; end if;
  select * into v_s from public.game_sessions where id = v_q.session_id for share;
  v_now := clock_timestamp();
  v_self := v_s.mode in ('self_paced','test');

  select * into v_p from public.participants
  where session_id = v_q.session_id and user_id = auth.uid() and removed_at is null;
  if not found then raise exception 'removed'; end if;
  if exists (select 1 from public.answers where session_question_id = v_q.id and participant_id = v_p.id)
  then return 'already'; end if;

  if v_self then
    if v_s.status <> 'question' then raise exception 'closed'; end if;
    if v_s.deadline_at is not null and v_now > v_s.deadline_at then raise exception 'closed'; end if;
  else
    if v_s.status <> 'question' or v_s.current_position <> v_q.position
       or v_now < v_s.opens_at
       or (v_s.closes_at is not null and v_now > v_s.closes_at + interval '1 second')
    then raise exception 'closed'; end if;
  end if;

  if v_q.type in ('multiple_choice','true_false','poll') then
    if p_option_id is null or not exists (
      select 1 from jsonb_array_elements(v_q.options) o where (o->>'id')::uuid = p_option_id
    ) then raise exception 'invalid_option'; end if;
    v_selected := jsonb_build_array(p_option_id);
    v_correct := (v_q.type <> 'poll') and (p_option_id = v_q.correct_option_id);
  elsif v_q.type = 'multi_select' then
    if jsonb_typeof(p_option_ids) is distinct from 'array' or jsonb_array_length(p_option_ids) = 0
    then raise exception 'invalid_option'; end if;
    select coalesce(jsonb_agg(distinct val), '[]'::jsonb) into v_selected
    from jsonb_array_elements_text(p_option_ids) val;
    if exists (
      select 1 from jsonb_array_elements_text(v_selected) s(val)
      where not exists (select 1 from jsonb_array_elements(v_q.options) o where o->>'id' = s.val)
    ) then raise exception 'invalid_option'; end if;
    v_single_opt := null;
    v_correct := (
      (select count(*) from jsonb_array_elements_text(v_selected)) = (select count(*) from jsonb_array_elements_text(v_q.correct_option_ids))
      and not exists (
        select 1 from jsonb_array_elements_text(v_selected) s(val)
        where s.val not in (select jsonb_array_elements_text(v_q.correct_option_ids))
      )
    );
  elsif v_q.type = 'fill_blank' then
    if v_text is null then raise exception 'invalid_option'; end if;
    v_single_opt := null;
    v_correct := exists (
      select 1 from jsonb_array_elements_text(coalesce(v_q.accepted_answers, '[]'::jsonb)) ans
      where public.normalize_answer(ans) = public.normalize_answer(v_text)
    );
  elsif v_q.type = 'open_ended' then
    if v_text is null then raise exception 'invalid_option'; end if;
    v_single_opt := null;
    v_correct := false;
  elsif v_q.type = 'slide' then
    v_single_opt := null;
    v_text := 'read';
    v_correct := false;
  end if;

  v_ms := least(
    greatest(0, floor(extract(epoch from (v_now - coalesce(case when v_self then v_q.opened_at else v_s.opens_at end, v_now))) * 1000)::int),
    v_q.time_limit_s * 1000
  );

  if v_correct and public.is_graded_type(v_q.type) then
    if v_s.mode <> 'test' then
      select count(*)::int into v_prior_streak from (
        select r.is_ok, sum(case when r.is_ok then 0 else 1 end) over (order by r.ord desc) as breaks
        from (
          select
            case when v_self then a2.answered_at else to_timestamp(g2.position) end as ord,
            coalesce(a2.is_correct, false) as is_ok
          from public.session_questions g2
          left join public.answers a2 on a2.session_question_id = g2.id and a2.participant_id = v_p.id
          where g2.session_id = v_s.id
            and g2.opened_at is not null
            and public.is_graded_type(g2.type)
            and g2.id <> v_q.id
            and (case when v_self then a2.id is not null else g2.position < v_q.position end)
        ) r
      ) s2
      where s2.breaks = 0 and s2.is_ok;
    end if;

    v_mult := case when coalesce(p_used_double, false) and v_s.allow_powerups and v_s.mode <> 'test' then 2 else 1 end;
    v_score := (public.calc_score(v_q.points, v_ms, v_q.time_limit_s) * v_mult)
      + case when v_s.mode = 'test' then 0 else public.streak_bonus(v_prior_streak + 1) end;
  end if;

  insert into public.answers(session_question_id, participant_id, option_id, option_ids, text_answer, is_correct, response_ms, score)
  values (v_q.id, v_p.id, v_single_opt, v_selected, v_text, v_correct, v_ms, v_score)
  on conflict (session_question_id, participant_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return 'already'; end if;
  perform public.notify_session(v_q.session_id, true);
  return 'accepted';
end $$;

-- 14. Updated advance_session RPC (handles self_paced/test start by opening all questions)
create or replace function public.advance_session(p_session_id uuid, p_expected_version int, p_action text)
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
    if v_s.mode in ('self_paced','test') then
      update public.session_questions set opened_at = now() where session_id = p_session_id;
      update public.game_sessions set
        status = 'question',
        current_position = 1,
        opens_at = now(),
        closes_at = v_s.deadline_at,
        state_version = state_version + 1
      where id = p_session_id;
    else
      perform public.open_question(p_session_id, 1);
    end if;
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

-- 15. Updated get_session_state RPC (full parity with localBackend)
create or replace function public.get_session_state(p_session_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_s public.game_sessions;
  v_q public.session_questions;
  v_next_q public.session_questions;
  v_p public.participants;
  v_host boolean;
  v_out jsonb;
  v_answer public.answers;
  v_self boolean;
  v_total int;
  v_self_done boolean := false;
  v_dist jsonb;
  v_texts jsonb;
  v_team_lb jsonb;
  v_lb jsonb;
  v_me jsonb;
  v_review jsonb;
begin
  select * into v_s from public.game_sessions where id = p_session_id;
  if not found then raise exception 'not_allowed'; end if;
  v_host := public.is_teacher() and v_s.host_id = auth.uid();
  if v_host is not true then
    select * into v_p from public.participants
    where session_id = p_session_id and user_id = auth.uid() and removed_at is null;
    if not found then raise exception 'removed'; end if;
  end if;

  v_self := v_s.mode in ('self_paced','test');
  select count(*)::int into v_total from public.session_questions where session_id = p_session_id;

  v_out := jsonb_build_object(
    'server_now', clock_timestamp(),
    'title', v_s.quiz_title,
    'pin', v_s.pin,
    'status', v_s.status,
    'mode', v_s.mode,
    'team_mode', v_s.team_mode,
    'show_leaderboard', v_s.show_leaderboard,
    'allow_powerups', v_s.allow_powerups,
    'deadline_at', v_s.deadline_at,
    'position', v_s.current_position,
    'total', v_total,
    'opens_at', v_s.opens_at,
    'closes_at', v_s.closes_at,
    'version', v_s.state_version,
    'locked', v_s.is_locked
  );

  select * into v_q from public.session_questions
  where session_id = p_session_id and position = v_s.current_position;

  if not v_self and v_q.id is not null and (
    v_s.status = 'reveal' or (v_s.status = 'question' and clock_timestamp() >= v_s.opens_at)
  ) then
    v_out := v_out || jsonb_build_object('question', jsonb_build_object(
      'id', v_q.id,
      'prompt', v_q.prompt,
      'type', v_q.type,
      'options', v_q.options,
      'points', v_q.points,
      'image_url', v_q.image_url,
      'explanation', case when v_s.status = 'reveal' or v_q.type = 'slide' then v_q.explanation end,
      'accepted_answers', case when v_s.status = 'reveal' then v_q.accepted_answers end,
      'correct_option_id', case when v_s.status = 'reveal' then v_q.correct_option_id end,
      'correct_option_ids', case when v_s.status = 'reveal' then v_q.correct_option_ids end
    ));
  end if;

  if v_host then
    v_out := v_out || jsonb_build_object(
      'participants', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', p.id,
          'nickname', p.nickname,
          'team', p.team,
          'avatar', p.avatar,
          'answered_total', (
            select count(*)::int from public.answers a
            join public.session_questions sq on sq.id = a.session_question_id
            where sq.session_id = p_session_id and a.participant_id = p.id
          ),
          'total_questions', v_total,
          'finished', v_total > 0 and (
            select count(*)::int from public.answers a
            join public.session_questions sq on sq.id = a.session_question_id
            where sq.session_id = p_session_id and a.participant_id = p.id
          ) >= v_total
        ) order by p.joined_at)
        from public.participants p where p.session_id = p_session_id and p.removed_at is null
      ), '[]'::jsonb),
      'answered_count', case
        when v_self then (
          select count(*)::int from public.participants p
          where p.session_id = p_session_id and p.removed_at is null
            and v_total > 0
            and (
              select count(*)::int from public.answers a
              join public.session_questions sq on sq.id = a.session_question_id
              where sq.session_id = p_session_id and a.participant_id = p.id
            ) >= v_total
        )
        when v_q.id is not null then (
          select count(*)::int from public.answers a
          join public.participants p on p.id = a.participant_id
          where a.session_question_id = v_q.id and p.removed_at is null
        )
        else 0
      end
    );

    if v_s.status = 'reveal' and v_q.id is not null then
      select coalesce(jsonb_object_agg(opt_id, n), '{}'::jsonb) into v_dist
      from (
        select x.opt_id, count(*)::int as n
        from public.answers a
        join public.participants p on p.id = a.participant_id
        cross join lateral (
          select jsonb_array_elements_text(coalesce(a.option_ids, case when a.option_id is not null then jsonb_build_array(a.option_id) else '[]'::jsonb end)) as opt_id
        ) x
        where a.session_question_id = v_q.id and p.removed_at is null
        group by x.opt_id
      ) d;
      v_out := v_out || jsonb_build_object('distribution', v_dist);

      if v_q.type in ('fill_blank','open_ended') then
        select coalesce(jsonb_agg(jsonb_build_object(
          'nickname', p.nickname, 'text', a.text_answer, 'is_correct', a.is_correct
        ) order by a.answered_at), '[]'::jsonb) into v_texts
        from public.answers a
        join public.participants p on p.id = a.participant_id
        where a.session_question_id = v_q.id and p.removed_at is null and a.text_answer is not null;
        v_out := v_out || jsonb_build_object('text_responses', v_texts);
      end if;
    end if;
  else
    v_me := jsonb_build_object(
      'nickname', v_p.nickname,
      'team', v_p.team,
      'avatar', v_p.avatar,
      'answered_total', (
        select count(*)::int from public.answers a
        join public.session_questions sq on sq.id = a.session_question_id
        where sq.session_id = p_session_id and a.participant_id = v_p.id
      ),
      'self_paced_done', false,
      'answer_option_id', null,
      'answer_option_ids', null,
      'text_answer', null,
      'is_correct', null,
      'gained', null
    );

    if v_self and v_s.status = 'question' then
      select sq.* into v_next_q
      from public.session_questions sq
      where sq.session_id = p_session_id
        and not exists (
          select 1 from public.answers a
          where a.session_question_id = sq.id and a.participant_id = v_p.id
        )
      order by sq.position limit 1;

      if v_next_q.id is not null then
        v_out := jsonb_set(v_out, '{position}', to_jsonb(v_next_q.position));
        v_out := v_out || jsonb_build_object('question', jsonb_build_object(
          'id', v_next_q.id,
          'prompt', v_next_q.prompt,
          'type', v_next_q.type,
          'options', v_next_q.options,
          'points', v_next_q.points,
          'image_url', v_next_q.image_url,
          'explanation', case when v_next_q.type = 'slide' then v_next_q.explanation end,
          'correct_option_id', null,
          'correct_option_ids', null
        ));
      else
        v_self_done := true;
        v_me := v_me || jsonb_build_object('self_paced_done', true);
        v_me := v_me || coalesce((
          select jsonb_build_object('score', score, 'rank', rank, 'correct_count', correct_count, 'streak', streak)
          from public.standings(p_session_id) where participant_id = v_p.id
        ), '{}'::jsonb);
      end if;
    elsif v_q.id is not null then
      select * into v_answer from public.answers
      where session_question_id = v_q.id and participant_id = v_p.id;
      v_me := v_me || jsonb_build_object(
        'answer_option_id', v_answer.option_id,
        'answer_option_ids', v_answer.option_ids,
        'text_answer', v_answer.text_answer,
        'is_correct', case when v_s.status = 'reveal' then coalesce(v_answer.is_correct, false) end,
        'gained', case when v_s.status = 'reveal' then coalesce(v_answer.score, 0) end
      );
      if v_s.status in ('reveal','finished') then
        v_me := v_me || coalesce((
          select jsonb_build_object(
            'score', score, 'rank', rank, 'correct_count', correct_count, 'streak', streak,
            'streak_bonus', case when v_s.status = 'reveal' and coalesce(v_answer.is_correct, false) and v_s.mode <> 'test'
              then public.streak_bonus(streak) else 0 end
          )
          from public.standings(p_session_id) where participant_id = v_p.id
        ), '{}'::jsonb);
      end if;
    end if;

    if (v_self_done or v_s.status = 'finished') then
      select coalesce(jsonb_agg(jsonb_build_object(
        'position', sq.position,
        'prompt', sq.prompt,
        'type', sq.type,
        'explanation', sq.explanation,
        'image_url', sq.image_url,
        'is_correct', coalesce(a.is_correct, false),
        'score', coalesce(a.score, 0),
        'user_answer', case
          when sq.type in ('fill_blank','open_ended') then a.text_answer
          when sq.type = 'multi_select' then (
            select string_agg(o->>'text', ', ')
            from jsonb_array_elements(sq.options) o
            where o->>'id' in (select jsonb_array_elements_text(coalesce(a.option_ids, '[]'::jsonb)))
          )
          when sq.type in ('multiple_choice','true_false','poll') then (
            select o->>'text' from jsonb_array_elements(sq.options) o where (o->>'id')::uuid = a.option_id limit 1
          )
          else null
        end,
        'correct_answer', case
          when sq.type = 'fill_blank' then (select string_agg(val, ' / ') from jsonb_array_elements_text(coalesce(sq.accepted_answers, '[]'::jsonb)) val)
          when sq.type = 'multi_select' then (
            select string_agg(o->>'text', ', ')
            from jsonb_array_elements(sq.options) o
            where o->>'id' in (select jsonb_array_elements_text(coalesce(sq.correct_option_ids, '[]'::jsonb)))
          )
          when sq.type in ('multiple_choice','true_false') then (
            select o->>'text' from jsonb_array_elements(sq.options) o where (o->>'id')::uuid = sq.correct_option_id limit 1
          )
          else null
        end
      ) order by sq.position), '[]'::jsonb) into v_review
      from public.session_questions sq
      left join public.answers a on a.session_question_id = sq.id and a.participant_id = v_p.id
      where sq.session_id = p_session_id and sq.type <> 'slide'
        and (v_self_done or sq.opened_at is not null);
      v_me := v_me || jsonb_build_object('review', v_review);
    end if;

    v_out := v_out || jsonb_build_object('me', v_me);
  end if;

  if (
    v_s.status in ('reveal','finished')
    or (v_self and v_s.status = 'question' and (v_host or v_self_done))
  ) and (v_host or v_s.show_leaderboard or v_s.status = 'finished') then
    select coalesce(jsonb_agg(jsonb_build_object(
      'nickname', nickname, 'score', score, 'rank', rank, 'streak', streak, 'team', team, 'avatar', avatar
    ) order by rank, nickname), '[]'::jsonb) into v_lb
    from (
      select * from public.standings(p_session_id)
      order by rank, nickname
      limit case when v_self and v_host then 10 else 5 end
    ) t;
    v_out := v_out || jsonb_build_object('leaderboard', v_lb);

    if v_s.team_mode then
      select coalesce(jsonb_agg(jsonb_build_object(
        'team', team,
        'total_score', total_score,
        'members', members,
        'score', avg_score,
        'rank', rnk
      ) order by rnk, team), '[]'::jsonb) into v_team_lb
      from (
        select
          team,
          sum(score)::int as total_score,
          count(*)::int as members,
          round(avg(score))::int as avg_score,
          (rank() over (order by round(avg(score)) desc, sum(score) desc))::int as rnk
        from public.standings(p_session_id)
        where team is not null
        group by team
      ) tl;
      v_out := v_out || jsonb_build_object('team_leaderboard', v_team_lb);
    end if;
  end if;

  return v_out;
end $$;

-- 16. Grants for updated signatures
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.is_teacher(),
  public.can_access_topic(text),
  public.save_question(uuid, uuid, text, text, int, int, jsonb, text, text, jsonb),
  public.reorder_questions(uuid, uuid[]),
  public.create_session(uuid, boolean, boolean, text, boolean, int, boolean, boolean, boolean, timestamptz),
  public.join_session(text, text, text),
  public.get_session_state(uuid),
  public.submit_answer(uuid, uuid, jsonb, text, boolean),
  public.advance_session(uuid, int, text),
  public.remove_participant(uuid),
  public.set_lock(uuid, boolean)
to authenticated;

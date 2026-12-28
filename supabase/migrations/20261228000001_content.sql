-- Konten milik pengajar + RLS
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
);
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  type text not null check (type in ('multiple_choice','true_false')),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 500),
  position int not null,
  time_limit_s int not null default 20 check (time_limit_s between 5 and 120),
  points int not null default 1000 check (points between 100 and 2000),
  unique (quiz_id, position) deferrable initially deferred
);
create table public.answer_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 200),
  position int not null,
  is_correct boolean not null default false,
  unique (question_id, position)
);
create unique index one_correct_option on public.answer_options(question_id) where is_correct;
create index quizzes_owner on public.quizzes(owner_id);

create function public.is_teacher() returns boolean language sql stable set search_path = '' as $$
  select auth.uid() is not null and not coalesce((auth.jwt()->>'is_anonymous')::boolean, false)
$$;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce(new.is_anonymous, false) then
    insert into public.profiles(id, display_name)
    values (new.id, coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'), ''),
      nullif(btrim(new.raw_user_meta_data->>'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Pengajar'));
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger quizzes_touch before update on public.quizzes
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.answer_options enable row level security;

create policy own_profile_read on public.profiles for select to authenticated
  using (public.is_teacher() and id = auth.uid());
create policy own_profile_update on public.profiles for update to authenticated
  using (public.is_teacher() and id = auth.uid()) with check (public.is_teacher() and id = auth.uid());
create policy own_quizzes on public.quizzes for all to authenticated
  using (public.is_teacher() and owner_id = auth.uid())
  with check (public.is_teacher() and owner_id = auth.uid());
create policy own_questions on public.questions for all to authenticated
  using (public.is_teacher() and exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = auth.uid()))
  with check (public.is_teacher() and exists (select 1 from public.quizzes q where q.id = quiz_id and q.owner_id = auth.uid()));
create policy own_options on public.answer_options for all to authenticated
  using (public.is_teacher() and exists (select 1 from public.questions x join public.quizzes q on q.id = x.quiz_id where x.id = question_id and q.owner_id = auth.uid()))
  with check (public.is_teacher() and exists (select 1 from public.questions x join public.quizzes q on q.id = x.quiz_id where x.id = question_id and q.owner_id = auth.uid()));

revoke all on public.profiles, public.quizzes, public.questions, public.answer_options from anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.quizzes, public.questions, public.answer_options to authenticated;

create function public.save_question(
  p_quiz_id uuid, p_question_id uuid, p_type text, p_prompt text,
  p_time_limit_s int, p_points int, p_options jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_question_id; v_n int;
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  perform 1 from public.quizzes where id = p_quiz_id and owner_id = auth.uid() for update;
  if not found then raise exception 'not_allowed'; end if;
  if jsonb_typeof(p_options) is distinct from 'array' then raise exception 'invalid_options'; end if;
  v_n := jsonb_array_length(p_options);
  if (p_type = 'true_false' and v_n <> 2) or v_n < 2 or v_n > 4
     or (select count(*) from jsonb_array_elements(p_options) o where (o->>'is_correct')::boolean) <> 1
  then raise exception 'invalid_options'; end if;

  if v_id is null then
    insert into public.questions(quiz_id, type, prompt, position, time_limit_s, points)
    values (p_quiz_id, p_type, btrim(p_prompt),
      (select coalesce(max(position), 0) + 1 from public.questions where quiz_id = p_quiz_id),
      p_time_limit_s, p_points)
    returning id into v_id;
  else
    update public.questions set type = p_type, prompt = btrim(p_prompt),
      time_limit_s = p_time_limit_s, points = p_points
    where id = v_id and quiz_id = p_quiz_id;
    if not found then raise exception 'not_allowed'; end if;
    delete from public.answer_options where question_id = v_id;
  end if;

  insert into public.answer_options(question_id, text, position, is_correct)
  select v_id, btrim(o.value->>'text'), o.ordinality, coalesce((o.value->>'is_correct')::boolean, false)
  from jsonb_array_elements(p_options) with ordinality o;
  update public.quizzes set updated_at = now() where id = p_quiz_id;
  return v_id;
end $$;

create function public.reorder_questions(p_quiz_id uuid, p_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_teacher() then raise exception 'not_allowed'; end if;
  perform 1 from public.quizzes where id = p_quiz_id and owner_id = auth.uid() for update;
  if not found then raise exception 'not_allowed'; end if;
  if cardinality(p_ids) <> (select count(*) from public.questions where quiz_id = p_quiz_id)
     or cardinality(p_ids) <> (select count(*) from public.questions where quiz_id = p_quiz_id and id = any(p_ids))
  then raise exception 'invalid_order'; end if;
  update public.questions set position = array_position(p_ids, id) where quiz_id = p_quiz_id;
end $$;

-- Emberform / Supabase schema and security policies.
-- This script is safe to re-run against the existing schema: it adds workspace,
-- publication, analytics and integration features, then refreshes secure RPCs/RLS.

-- Outbound integration delivery (Telegram, email and webhooks) uses Supabase pg_net.
-- pg_net creates its own `net` schema even when the extension is registered in `extensions`.
create schema if not exists extensions;
create extension if not exists pg_net with schema extensions;

create table if not exists public.forms (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  published boolean not null default false,
  by text,
  revision bigint not null default 1,
  created_at timestamptz not null default now()
);

-- Account-level application preferences. The language is also used by
-- server-side notifications so they match the form owner's selected locale.
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users on delete cascade,
  locale text not null default 'ru' check (locale in ('ru', 'en'))
);

create table if not exists public.form_private (
  form_id uuid primary key references public.forms on delete cascade,
  keys jsonb not null default '{}'::jsonb,
  editors text[] not null default '{}',
  revision bigint not null default 1
);

create table if not exists public.responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms on delete cascade,
  answers jsonb not null,
  score integer,
  ip text,
  completion_seconds integer check (completion_seconds is null or completion_seconds between 0 and 86400),
  created_at timestamptz not null default now()
);

alter table public.forms add column if not exists revision bigint not null default 1;
alter table public.form_private add column if not exists revision bigint not null default 1;
alter table public.responses add column if not exists completion_seconds integer check (completion_seconds is null or completion_seconds between 0 and 86400);
create index if not exists responses_form_created_idx
  on public.responses (form_id, created_at desc);
create index if not exists responses_form_ip_created_idx
  on public.responses (form_id, ip, created_at desc);

alter table public.forms enable row level security;
alter table public.form_private enable row level security;
alter table public.responses enable row level security;

create or replace function public.can_edit(p_form_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.forms as f
    left join public.form_private as fp on fp.form_id = f.id
    where f.id = p_form_id
      and (
        f.owner = auth.uid()
        or lower(coalesce(auth.jwt() ->> 'email', '')) = any(fp.editors)
      )
  );
$$;

-- Structural validation is used on both inserts and updates, not only in UI.
create or replace function public.valid_form_data(p_data jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  q jsonb;
  q_id text;
  q_type text;
  q_ord bigint;
  target_id text;
  target_ord bigint;
  boundary_ord bigint;
  option_entry jsonb;
  seen_ids text[] := array[]::text[];
  question_count integer;
begin
  if p_data is null or jsonb_typeof(p_data) is distinct from 'object'
     or octet_length(p_data::text) > 500000 then return false; end if;
  if jsonb_typeof(p_data -> 'title') is distinct from 'string'
     or length(p_data ->> 'title') > 300 then return false; end if;
  if jsonb_typeof(p_data -> 'about') is distinct from 'string'
     or length(p_data ->> 'about') > 5000 then return false; end if;
  if jsonb_typeof(p_data -> 'thanks') is distinct from 'string'
     or length(p_data ->> 'thanks') > 1000 then return false; end if;
  if jsonb_typeof(p_data -> 'questions') is distinct from 'array' then return false; end if;
  question_count := jsonb_array_length(p_data -> 'questions');
  if question_count > 100 then return false; end if;

  if jsonb_typeof(p_data -> 'theme') is distinct from 'object' then return false; end if;
  if coalesce(p_data -> 'theme' ->> 'bg', '') !~ '^#[0-9A-Fa-f]{6}$'
     or coalesce(p_data -> 'theme' ->> 'card', '') !~ '^#[0-9A-Fa-f]{6}$'
     or coalesce(p_data -> 'theme' ->> 'ink', '') !~ '^#[0-9A-Fa-f]{6}$'
     or coalesce(p_data -> 'theme' ->> 'accent', '') !~ '^#[0-9A-Fa-f]{6}$'
     or coalesce(p_data -> 'theme' ->> 'font', '') not in ('Onest', 'Unbounded', 'Lora', 'JetBrains Mono')
     or jsonb_typeof(p_data -> 'theme' -> 'radius') is distinct from 'number'
     or (p_data -> 'theme' ->> 'radius')::numeric not between 0 and 32
     or jsonb_typeof(p_data -> 'theme' -> 'step') is distinct from 'boolean' then
    return false;
  end if;
  if p_data ? 'showScore' and jsonb_typeof(p_data -> 'showScore') <> 'boolean' then
    return false;
  end if;
  if p_data ? 'cover' and (jsonb_typeof(p_data -> 'cover') is distinct from 'string'
      or length(p_data ->> 'cover') > 2000) then return false; end if;

  for q, q_ord in
    select item.value, item.ordinality
    from jsonb_array_elements(p_data -> 'questions') with ordinality as item(value, ordinality)
  loop
    q_id := q ->> 'id';
    q_type := q ->> 'type';

    if q_id is null or q_id <> lower(q_id) or q_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or q_id = any(seen_ids) then return false; end if;
    seen_ids := array_append(seen_ids, q_id);

    if q_type is null or q_type not in (
      'short', 'long', 'one', 'many', 'select', 'scale', 'stars', 'email',
      'date', 'time', 'file', 'grid', 'gridm', 'phone', 'url', 'number', 'nps', 'consent', 'signature', 'daterange', 'section'
    ) then return false; end if;
    if jsonb_typeof(q -> 'title') is distinct from 'string' or length(q ->> 'title') > 500 then
      return false;
    end if;
    if jsonb_typeof(q -> 'required') is distinct from 'boolean' then return false; end if;
    if jsonb_typeof(q -> 'options') is distinct from 'array'
       or jsonb_array_length(q -> 'options') > 100 then return false; end if;

    for option_entry in select value from jsonb_array_elements(q -> 'options') loop
      if jsonb_typeof(option_entry) is distinct from 'string'
         or length(option_entry #>> '{}') > 200
         or btrim(option_entry #>> '{}') = '' then return false; end if;
    end loop;
    if (select count(*) from jsonb_array_elements_text(q -> 'options')) <>
       (select count(distinct value) from jsonb_array_elements_text(q -> 'options')) then
      return false;
    end if;

    if q_type in ('one', 'many', 'select') and jsonb_array_length(q -> 'options') < 1 then
      return false;
    end if;
    if q_type in ('grid', 'gridm') then
      if jsonb_array_length(q -> 'options') < 1
         or jsonb_typeof(q -> 'cols') is distinct from 'array'
         or jsonb_array_length(q -> 'cols') < 1
         or jsonb_array_length(q -> 'cols') > 50 then return false; end if;
      for option_entry in select value from jsonb_array_elements(q -> 'cols') loop
        if jsonb_typeof(option_entry) is distinct from 'string'
           or length(option_entry #>> '{}') > 200
           or btrim(option_entry #>> '{}') = '' then return false; end if;
      end loop;
      if (select count(*) from jsonb_array_elements_text(q -> 'cols')) <>
         (select count(distinct value) from jsonb_array_elements_text(q -> 'cols')) then
        return false;
      end if;
    end if;
    if q ? 'media' and (jsonb_typeof(q -> 'media') is distinct from 'string'
       or length(q ->> 'media') > 2000) then return false; end if;

    if q ? 'jump' then
      if q_type not in ('one', 'select') or jsonb_typeof(q -> 'jump') is distinct from 'object' then
        return false;
      end if;
      for target_id, option_entry in
        select key, value from jsonb_each(q -> 'jump')
      loop
        if not (q -> 'options' @> jsonb_build_array(target_id))
           or jsonb_typeof(option_entry) is distinct from 'string' then return false; end if;
        target_id := option_entry #>> '{}';
        if target_id = 'end' then continue; end if;

        select item.ordinality into target_ord
        from jsonb_array_elements(p_data -> 'questions') with ordinality as item(value, ordinality)
        where item.value ->> 'id' = target_id
          and item.value ->> 'type' = 'section'
          and item.ordinality > q_ord;
        if target_ord is null then return false; end if;

        select min(item.ordinality) into boundary_ord
        from jsonb_array_elements(p_data -> 'questions') with ordinality as item(value, ordinality)
        where item.ordinality > target_ord
          and item.value ->> 'type' = 'section';
        if not exists (
          select 1
          from jsonb_array_elements(p_data -> 'questions') with ordinality as item(value, ordinality)
          where item.ordinality > target_ord
            and (boundary_ord is null or item.ordinality < boundary_ord)
            and item.value ->> 'type' <> 'section'
        ) then return false; end if;
      end loop;
    end if;
  end loop;

  return true;
exception when others then
  return false;
end;
$$;

create or replace function public.create_form_private()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.form_private(form_id) values (new.id)
  on conflict (form_id) do nothing;
  return new;
end;
$$;

drop trigger if exists mk on public.forms;
drop function if exists public.mk();
drop trigger if exists create_form_private_after_insert on public.forms;
create trigger create_form_private_after_insert
after insert on public.forms
for each row execute function public.create_form_private();

-- Backfill private metadata for forms created before this schema revision.
insert into public.form_private(form_id)
select f.id from public.forms as f
on conflict (form_id) do nothing;

-- Save the form document with optimistic concurrency control.
create or replace function public.save_form_data(
  p_form_id uuid,
  p_data jsonb,
  p_by text,
  p_expected_revision bigint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_revision bigint;
begin
  -- Lock the membership row while saving form data. Revoking a collaborator
  -- then waits for an in-flight save, and later saves observe the revocation.
  perform 1 from public.form_private as fp
  where fp.form_id = p_form_id
  for share;
  if not found then
    raise exception using errcode = '42501', message = 'Нет доступа к редактированию формы';
  end if;
  if auth.uid() is null or not public.can_edit(p_form_id) then
    raise exception using errcode = '42501', message = 'Нет доступа к редактированию формы';
  end if;
  if p_expected_revision is null or p_expected_revision < 1 then
    raise exception using errcode = '22023', message = 'Некорректная версия формы';
  end if;
  if not public.valid_form_data(p_data) then
    raise exception using errcode = '22023', message = 'Некорректная структура формы';
  end if;
  if coalesce(length(p_by), 0) > 64 then
    raise exception using errcode = '22023', message = 'Некорректный идентификатор редактора';
  end if;

  update public.forms
  set data = p_data,
      by = p_by,
      revision = revision + 1
  where id = p_form_id
    and revision = p_expected_revision
  returning revision into next_revision;

  if next_revision is null then
    raise exception using errcode = '40001', message = 'FORM_CONFLICT';
  end if;
  return next_revision;
end;
$$;

-- Collaborators may edit quiz answer keys, but only the owner may change editors.
create or replace function public.save_form_private(
  p_form_id uuid,
  p_keys jsonb,
  p_editors text[],
  p_expected_revision bigint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_editors text[];
  owner_id uuid;
  form_data jsonb;
  next_revision bigint;
  key_entry record;
  question_type text;
  question_options jsonb;
  answer_name text;
  normalized_editors text[];
  normalized_current_editors text[];
  key_count integer;
begin
  if auth.uid() is null or not public.can_edit(p_form_id) then
    raise exception using errcode = '42501', message = 'Нет доступа к настройкам формы';
  end if;
  if p_expected_revision is null or p_expected_revision < 1
     or jsonb_typeof(p_keys) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'Некорректные настройки теста';
  end if;
  select count(*) into key_count from jsonb_object_keys(p_keys);
  if key_count > 100 then
    raise exception using errcode = '22023', message = 'Слишком много ключей ответа';
  end if;
  if coalesce(array_ndims(p_editors), 1) <> 1
     or coalesce(array_length(p_editors, 1), 0) > 50 then
    raise exception using errcode = '22023', message = 'Слишком много соавторов';
  end if;

  select f.owner, f.data into owner_id, form_data
  from public.forms as f where f.id = p_form_id;
  select fp.editors into current_editors
  from public.form_private as fp where fp.form_id = p_form_id;

  normalized_editors := coalesce(
    (select array_agg(distinct lower(btrim(email)) order by lower(btrim(email)))
     from unnest(coalesce(p_editors, array[]::text[])) as editor_values(email)
     where btrim(email) <> ''),
    array[]::text[]
  );
  if exists (
    select 1 from unnest(normalized_editors) as editor_values(email)
    where length(email) > 254 or email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ) then
    raise exception using errcode = '22023', message = 'Некорректный адрес соавтора';
  end if;
  normalized_current_editors := coalesce(
    (select array_agg(distinct lower(btrim(email)) order by lower(btrim(email)))
     from unnest(coalesce(current_editors, array[]::text[])) as editor_values(email)
     where btrim(email) <> ''),
    array[]::text[]
  );
  if owner_id <> auth.uid()
     and normalized_editors is distinct from normalized_current_editors then
    raise exception using errcode = '42501', message = 'Только владелец может менять список соавторов';
  end if;

  for key_entry in select key, value from jsonb_each(p_keys) loop
    select q.value ->> 'type', q.value -> 'options'
      into question_type, question_options
    from jsonb_array_elements(form_data -> 'questions') as q(value)
    where q.value ->> 'id' = key_entry.key;
    if question_type is null or question_type not in ('short', 'one', 'many', 'select')
       or jsonb_typeof(key_entry.value) is distinct from 'object' then
      raise exception using errcode = '22023', message = 'Некорректный ключ ответа';
    end if;
    if exists (
      select 1 from jsonb_object_keys(key_entry.value) as fields(field_name)
      where fields.field_name not in ('a', 'p')
    ) then
      raise exception using errcode = '22023', message = 'Неизвестное поле ключа ответа';
    end if;
    if (key_entry.value ? 'a' and jsonb_typeof(key_entry.value -> 'a') is distinct from 'string')
       or length(coalesce(key_entry.value ->> 'a', '')) > 5000 then
      raise exception using errcode = '22023', message = 'Некорректный правильный ответ';
    end if;
    answer_name := coalesce(key_entry.value ->> 'a', '');
    if answer_name <> '' and question_type in ('one', 'select')
       and not (question_options @> jsonb_build_array(answer_name)) then
      raise exception using errcode = '22023', message = 'Правильный ответ отсутствует среди вариантов';
    end if;
    if answer_name <> '' and question_type = 'many' and (
      exists (
        select 1 from unnest(string_to_array(answer_name, ';')) as picked(value)
        where btrim(picked.value) = '' or not exists (
          select 1 from jsonb_array_elements_text(question_options) as options(value)
          where lower(btrim(options.value)) = lower(btrim(picked.value))
        )
      )
      or (select count(*) from unnest(string_to_array(answer_name, ';')) as picked(value)) <>
         (select count(distinct lower(btrim(value))) from unnest(string_to_array(answer_name, ';')) as picked(value))
    ) then
      raise exception using errcode = '22023', message = 'Набор правильных ответов не соответствует вариантам';
    end if;
    if key_entry.value ? 'p' and (
      jsonb_typeof(key_entry.value -> 'p') is distinct from 'number'
      or (key_entry.value ->> 'p') !~ '^[0-9]{1,4}$'
    ) then
      raise exception using errcode = '22023', message = 'Некорректное количество баллов';
    end if;
    if key_entry.value ? 'p' and (key_entry.value ->> 'p')::integer not between 1 and 1000 then
      raise exception using errcode = '22023', message = 'Некорректное количество баллов';
    end if;
  end loop;

  update public.form_private
  set keys = p_keys,
      editors = normalized_editors,
      revision = revision + 1
  where form_id = p_form_id
    and revision = p_expected_revision
  returning revision into next_revision;

  if next_revision is null then
    raise exception using errcode = '40001', message = 'PRIVATE_CONFLICT';
  end if;
  return next_revision;
end;
$$;

-- Internal branch resolver shared by submission validation and score calculation.
-- The first selected jump on each visible page wins, matching the client renderer.
create or replace function public.active_question_ids(p_data jsonb, p_answers jsonb)
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  question jsonb;
  question_id text;
  question_type text;
  answer_value jsonb;
  pending_target text;
  skip_to text;
  active boolean := true;
  step_mode boolean;
  answer_empty boolean;
  active_ids text[] := array[]::text[];
begin
  step_mode := (p_data -> 'theme' ->> 'step')::boolean;

  for question in select value from jsonb_array_elements(p_data -> 'questions') loop
    question_id := question ->> 'id';
    question_type := question ->> 'type';

    if question_type = 'section' then
      if not step_mode and active and pending_target is not null then
        active := false;
        skip_to := pending_target;
        pending_target := null;
      end if;
      if not active and skip_to = question_id then
        active := true;
        skip_to := null;
      end if;
      continue;
    end if;

    if not active then continue; end if;
    active_ids := array_append(active_ids, question_id);
    answer_value := p_answers -> question_id;
    answer_empty := answer_value is null
      or jsonb_typeof(answer_value) = 'null'
      or (jsonb_typeof(answer_value) = 'string' and btrim(answer_value #>> '{}') = '')
      or (jsonb_typeof(answer_value) = 'array' and jsonb_array_length(answer_value) = 0)
      or (jsonb_typeof(answer_value) = 'object' and answer_value = '{}'::jsonb);

    if pending_target is null and question_type in ('one', 'select') and not answer_empty then
      pending_target := question -> 'jump' ->> (answer_value #>> '{}');
    end if;

    if step_mode and pending_target is not null then
      active := false;
      skip_to := pending_target;
      pending_target := null;
    end if;
  end loop;

  return active_ids;
end;
$$;

-- Public response submission. All answer checks and scoring happen here.
drop function if exists public.submit(uuid, jsonb);
drop function if exists public.submit(uuid, jsonb, text);
create or replace function public.submit(fid uuid, ans jsonb, p_password text default null, p_duration_seconds integer default null)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  d jsonb;
  k jsonb;
  x jsonb;
  v jsonb;
  q_id text;
  q_type text;
  answer_key text;
  answer_name text;
  is_empty boolean;
  clean jsonb := '{}'::jsonb;
  active_ids text[] := array[]::text[];
  score_value integer := 0;
  max_value integer := 0;
  point_value integer;
  normalized_answer text;
  normalized_key text;
  addr text;
  answers_count integer;
  form_config record;
begin
  select f.data into d
  from public.forms as f
  where f.id = fid and f.published = true;
  if d is null then
    raise exception using errcode = 'P0001', message = 'Форма закрыта';
  end if;
  select * into form_config from public.form_settings where form_id = fid;
  if form_config.closes_at is not null and now() >= form_config.closes_at then
    raise exception using errcode = 'P0001', message = 'Приём ответов завершён';
  end if;
  if form_config.max_responses is not null and
     (select count(*) from public.responses where form_id = fid) >= form_config.max_responses then
    raise exception using errcode = 'P0001', message = 'Достигнут лимит ответов';
  end if;
  if form_config.access_password_hash is not null and
     (coalesce(p_password, '') = '' or extensions.crypt(p_password, form_config.access_password_hash) <> form_config.access_password_hash) then
    raise exception using errcode = 'P0001', message = 'Неверный пароль формы';
  end if;
  if not public.valid_form_data(d) then
    raise exception using errcode = '22023', message = 'Структура формы некорректна';
  end if;
  if ans is null or jsonb_typeof(ans) is distinct from 'object'
     or octet_length(ans::text) > 50000 then
    raise exception using errcode = '22023', message = 'Ответ имеет неверный формат или слишком большой размер';
  end if;
  select count(*) into answers_count from jsonb_object_keys(ans);
  if answers_count > 100 then
    raise exception using errcode = '22023', message = 'Слишком много ответов';
  end if;

  -- A supplied key must refer to a real non-section field. Answers for fields
  -- hidden by a branch are accepted here and removed from the stored payload.
  for answer_name in select key from jsonb_object_keys(ans) as keys(key) loop
    if not exists (
      select 1 from jsonb_array_elements(d -> 'questions') as question(value)
      where question.value ->> 'id' = answer_name
        and question.value ->> 'type' <> 'section'
    ) then
      raise exception using errcode = '22023', message = 'Ответ содержит неизвестное поле';
    end if;
  end loop;

  active_ids := public.active_question_ids(d, ans);

  addr := md5(coalesce(
    nullif(split_part(coalesce(
      current_setting('request.headers', true)::jsonb ->> 'x-real-ip',
      current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for',
      ''
    ), ',', 1), ''),
    'unknown'
  ));

  -- Serialize response limits and one-response checks to prevent parallel bypasses.
  perform pg_advisory_xact_lock(hashtextextended(fid::text, 0));
  if form_config.max_responses is not null and
     (select count(*) from public.responses where form_id = fid) >= form_config.max_responses then
    raise exception using errcode = 'P0001', message = 'Достигнут лимит ответов';
  end if;
  if coalesce(form_config.one_response_per_user, false) and exists (
    select 1 from public.responses where form_id = fid and ip = addr
  ) then
    raise exception using errcode = 'P0001', message = 'Вы уже отправили ответ';
  end if;
  if (select count(*) from public.responses r
      where r.form_id = fid and r.ip = addr
        and r.created_at > now() - interval '1 minute') >= 5
     or (select count(*) from public.responses r
         where r.form_id = fid
           and r.created_at > now() - interval '1 minute') >= 60 then
    raise exception using errcode = 'P0001', message = 'Слишком много отправок, подождите минуту';
  end if;

  select fp.keys into k from public.form_private as fp where fp.form_id = fid;

  for x in select value from jsonb_array_elements(d -> 'questions') loop
    q_id := x ->> 'id';
    q_type := x ->> 'type';

    if q_type = 'section' or not (q_id = any(active_ids)) then
      continue;
    end if;
    v := ans -> q_id;
    is_empty := v is null
      or jsonb_typeof(v) = 'null'
      or (jsonb_typeof(v) = 'string' and btrim(v #>> '{}') = '')
      or (jsonb_typeof(v) = 'array' and jsonb_array_length(v) = 0)
      or (jsonb_typeof(v) = 'object' and v = '{}'::jsonb);

    if is_empty then
      if coalesce((x ->> 'required')::boolean, false) then
        raise exception using errcode = 'P0001', message = format('Не заполнено: %s', x ->> 'title');
      end if;
    else
      case q_type
        when 'short' then
          if jsonb_typeof(v) is distinct from 'string' or length(v #>> '{}') > 1000 then
            raise exception using errcode = '22023', message = 'Неверный короткий ответ';
          end if;
        when 'long' then
          if jsonb_typeof(v) is distinct from 'string' or length(v #>> '{}') > 5000 then
            raise exception using errcode = '22023', message = 'Неверный текстовый ответ';
          end if;
        when 'one', 'select' then
          if jsonb_typeof(v) is distinct from 'string' or not (x -> 'options' @> jsonb_build_array(v)) then
            raise exception using errcode = '22023', message = 'Неверный вариант ответа';
          end if;
        when 'many' then
          if jsonb_typeof(v) is distinct from 'array'
             or jsonb_array_length(v) > jsonb_array_length(x -> 'options')
             or exists (
               select 1 from jsonb_array_elements(v) as picked(value)
               where jsonb_typeof(picked.value) is distinct from 'string'
                  or not (x -> 'options' @> jsonb_build_array(picked.value))
             )
             or (select count(*) from jsonb_array_elements_text(v)) <>
                (select count(distinct value) from jsonb_array_elements_text(v)) then
            raise exception using errcode = '22023', message = 'Неверный набор вариантов';
          end if;
        when 'email' then
          if jsonb_typeof(v) is distinct from 'string' or length(v #>> '{}') > 254
             or (v #>> '{}') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
            raise exception using errcode = '22023', message = 'Неверная почта';
          end if;
        when 'date' then
          if jsonb_typeof(v) is distinct from 'string' or (v #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
            raise exception using errcode = '22023', message = 'Неверная дата';
          end if;
          begin
            if to_char((v #>> '{}')::date, 'YYYY-MM-DD') <> (v #>> '{}') then
              raise exception using errcode = '22023', message = 'Неверная дата';
            end if;
          exception when others then
            raise exception using errcode = '22023', message = 'Неверная дата';
          end;
        when 'time' then
          if jsonb_typeof(v) is distinct from 'string' or (v #>> '{}') !~ '^(?:[01]\d|2[0-3]):[0-5]\d$' then
            raise exception using errcode = '22023', message = 'Неверное время';
          end if;
        when 'phone' then
          if jsonb_typeof(v) is distinct from 'string' or length(v #>> '{}') not between 7 and 32
             or (v #>> '{}') !~ '^[+0-9() .-]+$' then
            raise exception using errcode = '22023', message = 'Неверный номер телефона';
          end if;
        when 'url' then
          if jsonb_typeof(v) is distinct from 'string' or length(v #>> '{}') > 2048
             or (v #>> '{}') !~ '^https?://[^[:space:]]+$' then
            raise exception using errcode = '22023', message = 'Неверная ссылка';
          end if;
        when 'number' then
          if jsonb_typeof(v) is distinct from 'number' or (v #>> '{}') !~ '^-?[0-9]{1,12}(\.[0-9]{1,6})?$' then
            raise exception using errcode = '22023', message = 'Неверное число';
          end if;
        when 'nps' then
          if jsonb_typeof(v) is distinct from 'number' or (v #>> '{}') !~ '^(10|[0-9])$' then
            raise exception using errcode = '22023', message = 'Оценка NPS должна быть от 0 до 10';
          end if;
        when 'consent' then
          if jsonb_typeof(v) is distinct from 'boolean' or
             (coalesce((x ->> 'required')::boolean, false) and v <> 'true'::jsonb) then
            raise exception using errcode = '22023', message = 'Неверное подтверждение';
          end if;
        when 'signature' then
          if jsonb_typeof(v) is distinct from 'string' or length(v #>> '{}') > 200 then
            raise exception using errcode = '22023', message = 'Неверная подпись';
          end if;
        when 'daterange' then
          if jsonb_typeof(v) is distinct from 'object'
             or jsonb_typeof(v -> 'start') is distinct from 'string'
             or jsonb_typeof(v -> 'end') is distinct from 'string'
             or (v ->> 'start') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
             or (v ->> 'end') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
             or (v ->> 'end')::date < (v ->> 'start')::date then
            raise exception using errcode = '22023', message = 'Неверный диапазон дат';
          end if;
        when 'scale' then
          if jsonb_typeof(v) is distinct from 'number' or (v #>> '{}') !~ '^([1-9]|10)$' then
            raise exception using errcode = '22023', message = 'Неверное значение шкалы';
          end if;
        when 'stars' then
          if jsonb_typeof(v) is distinct from 'number' or (v #>> '{}') !~ '^[1-5]$' then
            raise exception using errcode = '22023', message = 'Неверное количество звёзд';
          end if;
        when 'file' then
          if jsonb_typeof(v) is distinct from 'string'
             or length(v #>> '{}') > 300
             or (v #>> '{}') !~ ('^' || fid::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,16}$')
             or not exists (
               select 1 from storage.objects as object
               where object.bucket_id = 'files' and object.name = (v #>> '{}')
             ) then
            raise exception using errcode = '22023', message = 'Неверный файл';
          end if;
        when 'grid' then
          if jsonb_typeof(v) is distinct from 'object'
             or exists (
               select 1 from jsonb_each(v) as entry(key, value)
               where not (x -> 'options' @> jsonb_build_array(entry.key))
                  or jsonb_typeof(entry.value) is distinct from 'string'
                  or ((entry.value #>> '{}') = '' and coalesce((x ->> 'required')::boolean, false))
                  or ((entry.value #>> '{}') <> '' and not (x -> 'cols' @> jsonb_build_array(entry.value)))
             )
             or (coalesce((x ->> 'required')::boolean, false) and
               (select count(*) from jsonb_object_keys(v)) < jsonb_array_length(x -> 'options')) then
            raise exception using errcode = '22023', message = format('Заполните все строки: %s', x ->> 'title');
          end if;
        when 'gridm' then
          if jsonb_typeof(v) is distinct from 'object'
             or exists (
               select 1 from jsonb_each(v) as entry(key, value)
               where not (x -> 'options' @> jsonb_build_array(entry.key))
                  or jsonb_typeof(entry.value) is distinct from 'array'
                  or exists (
                    select 1 from jsonb_array_elements(entry.value) as cell(value)
                    where jsonb_typeof(cell.value) is distinct from 'string'
                       or not (x -> 'cols' @> jsonb_build_array(cell.value))
                  )
                  or (select count(*) from jsonb_array_elements_text(entry.value)) <>
                     (select count(distinct value) from jsonb_array_elements_text(entry.value))
             )
             or (coalesce((x ->> 'required')::boolean, false) and exists (
               select 1 from jsonb_array_elements_text(x -> 'options') as row_name(value)
               where jsonb_typeof(v -> row_name.value) is distinct from 'array'
                  or jsonb_array_length(coalesce(v -> row_name.value, '[]'::jsonb)) = 0
             )) then
            raise exception using errcode = '22023', message = format('Заполните все строки: %s', x ->> 'title');
          end if;
        else
          raise exception using errcode = '22023', message = 'Неизвестный тип вопроса';
      end case;

      clean := clean || jsonb_build_object(q_id, v);
    end if;

  end loop;

  for answer_key in
    select unnest(active_ids)
  loop
    if not (k ? answer_key) then continue; end if;
    answer_name := k -> answer_key ->> 'a';
    if coalesce(answer_name, '') = '' then continue; end if;
    point_value := coalesce((k -> answer_key ->> 'p')::integer, 1);
    max_value := max_value + point_value;
    v := clean -> answer_key;
    if v is null then continue; end if;

    select string_agg(lower(btrim(entry)), ';' order by lower(btrim(entry)))
      into normalized_answer
    from jsonb_array_elements_text(
      case jsonb_typeof(v) when 'array' then v else jsonb_build_array(v) end
    ) as entries(entry);
    select string_agg(lower(btrim(entry)), ';' order by lower(btrim(entry)))
      into normalized_key
    from unnest(string_to_array(answer_name, ';')) as keys(entry);
    if normalized_answer = normalized_key then
      score_value := score_value + point_value;
    end if;
  end loop;

  insert into public.responses(form_id, answers, score, ip, completion_seconds)
  values (fid, clean, case when max_value > 0 then score_value end, addr,
    case when p_duration_seconds between 0 and 86400 then p_duration_seconds else null end);

  if coalesce((d ->> 'showScore')::boolean, false) and max_value > 0 then
    return json_build_object('score', score_value, 'max', max_value);
  end if;
  return '{}'::json;
end;
$$;

-- Remove broad direct access. Sensitive writes go through the checked RPCs.
revoke all on public.forms from anon, authenticated;
-- The previous schema granted UPDATE(data, published, by) at column level.
-- Revoke it explicitly because table-level REVOKE does not clear column grants.
revoke insert (data) on public.forms from anon, authenticated;
revoke update (data, published, by) on public.forms from anon, authenticated;
revoke all on public.form_private from anon, authenticated;
revoke all on public.responses from anon, authenticated;
grant select on public.forms to anon, authenticated;
grant insert (data) on public.forms to authenticated;
grant update (published, by) on public.forms to authenticated;
grant delete on public.forms to authenticated;
grant select on public.form_private to authenticated;
grant select on public.responses to authenticated;

revoke all on function public.can_edit(uuid) from public;
revoke all on function public.valid_form_data(jsonb) from public;
revoke all on function public.create_form_private() from public;
revoke all on function public.save_form_data(uuid, jsonb, text, bigint) from public;
revoke all on function public.save_form_private(uuid, jsonb, text[], bigint) from public;
revoke all on function public.submit(uuid, jsonb, text, integer) from public;
revoke all on function public.active_question_ids(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.can_edit(uuid) to anon, authenticated;
grant execute on function public.valid_form_data(jsonb) to authenticated;
grant execute on function public.save_form_data(uuid, jsonb, text, bigint) to authenticated;
grant execute on function public.save_form_private(uuid, jsonb, text[], bigint) to authenticated;
grant execute on function public.submit(uuid, jsonb, text, integer) to anon, authenticated;

-- Recreate RLS policies without the previous broad form_private write access.
drop policy if exists r on public.forms;
drop policy if exists i on public.forms;
drop policy if exists u on public.forms;
drop policy if exists d on public.forms;
drop policy if exists forms_read on public.forms;
drop policy if exists forms_insert on public.forms;
drop policy if exists forms_update on public.forms;
drop policy if exists forms_delete on public.forms;
create policy forms_read on public.forms
  for select to anon, authenticated
  using (published or owner = auth.uid() or public.can_edit(id));
create policy forms_insert on public.forms
  for insert to authenticated
  with check (owner = auth.uid() and public.valid_form_data(data));
create policy forms_update on public.forms
  for update to authenticated
  using (public.can_edit(id))
  with check (public.can_edit(id) and public.valid_form_data(data));
create policy forms_delete on public.forms
  for delete to authenticated
  using (owner = auth.uid());

drop policy if exists p on public.form_private;
drop policy if exists form_private_read on public.form_private;
create policy form_private_read on public.form_private
  for select to authenticated
  using (public.can_edit(form_id));

drop policy if exists rr on public.responses;
drop policy if exists responses_read on public.responses;
create policy responses_read on public.responses
  for select to authenticated
  using (public.can_edit(form_id));

-- Storage access is scoped to a UUID form folder and the expected bucket.
insert into storage.buckets(id, name, public, file_size_limit)
values ('files', 'files', false, 10485760), ('media', 'media', true, 5242880)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit;

drop policy if exists up on storage.objects;
drop policy if exists dl on storage.objects;
drop policy if exists md on storage.objects;
drop policy if exists mr on storage.objects;
drop policy if exists sd on storage.objects;
drop policy if exists files_upload on storage.objects;
drop policy if exists files_download_for_editors on storage.objects;
drop policy if exists media_upload_for_editors on storage.objects;
drop policy if exists media_read_for_editors on storage.objects;
drop policy if exists form_assets_delete_for_editors on storage.objects;
create policy files_upload on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'files'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{1,16}$'
    and exists (
      select 1 from public.forms f
      where f.id::text = split_part(name, '/', 1) and f.published
    )
  );
create policy files_download_for_editors on storage.objects
  for select to authenticated
  using (
    bucket_id = 'files'
    and case
      when split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.can_edit(split_part(name, '/', 1)::uuid)
      else false
    end
  );
create policy media_upload_for_editors on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'media'
    and case
      when split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.can_edit(split_part(name, '/', 1)::uuid)
      else false
    end
  );
create policy media_read_for_editors on storage.objects
  for select to authenticated
  using (
    bucket_id = 'media'
    and case
      when split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.can_edit(split_part(name, '/', 1)::uuid)
      else false
    end
  );
create policy form_assets_delete_for_editors on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('media', 'files')
    and case
      when split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.can_edit(split_part(name, '/', 1)::uuid)
      else false
    end
  );

-- Realtime is used for collaborative form edits and response notifications.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'forms'
  ) then
    alter publication supabase_realtime add table public.forms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'responses'
  ) then
    alter publication supabase_realtime add table public.responses;
  end if;
end
$$;

-- Workspace features: folders, favorites, archive/trash, public profile and slugs.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.form_folders (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table if not exists public.form_workspace (
  form_id uuid primary key references public.forms on delete cascade,
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  folder_id uuid references public.form_folders on delete set null,
  is_favorite boolean not null default false,
  is_archived boolean not null default false,
  deleted_at timestamptz,
  public_visible boolean not null default false,
  custom_slug text unique,
  custom_domain text unique,
  tags text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint form_workspace_slug_check check (custom_slug is null or custom_slug ~ '^[a-z0-9][a-z0-9-]{2,48}$'),
  constraint form_workspace_tags_check check (coalesce(array_length(tags, 1), 0) <= 20)
);

create table if not exists public.form_settings (
  form_id uuid primary key references public.forms on delete cascade,
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  max_responses integer check (max_responses is null or max_responses between 1 and 1000000),
  closes_at timestamptz,
  one_response_per_user boolean not null default false,
  redirect_url text check (redirect_url is null or (length(redirect_url) <= 2048 and redirect_url ~ '^https?://')),
  access_password_hash text,
  shuffle_questions boolean not null default false,
  shuffle_options boolean not null default false,
  duration_seconds integer check (duration_seconds is null or duration_seconds between 10 and 86400),
  show_leaderboard boolean not null default false,
  result_title text check (result_title is null or length(result_title) <= 180),
  result_message text check (result_message is null or length(result_message) <= 2000),
  result_button_text text check (result_button_text is null or length(result_button_text) <= 80),
  updated_at timestamptz not null default now()
);

create table if not exists public.form_integrations (
  form_id uuid primary key references public.forms on delete cascade,
  owner uuid not null default auth.uid() references auth.users on delete cascade,
  notification_email text,
  email_notifications boolean not null default false,
  resend_api_key text,
  email_from text,
  telegram_bot_token text,
  telegram_chat_id text,
  telegram_webhook text,
  telegram_notifications boolean not null default false,
  discord_webhook text,
  discord_notifications boolean not null default false,
  google_sheets_webhook text,
  google_sheets_enabled boolean not null default false,
  webhook_url text,
  webhook_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.form_workspace add column if not exists custom_domain text;
create unique index if not exists form_workspace_custom_domain_uidx
  on public.form_workspace(lower(custom_domain)) where custom_domain is not null;

alter table public.form_integrations add column if not exists resend_api_key text;
alter table public.form_integrations add column if not exists email_from text;
alter table public.form_integrations add column if not exists telegram_bot_token text;
alter table public.form_integrations add column if not exists telegram_chat_id text;

create table if not exists public.telegram_test_deliveries (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms on delete cascade,
  owner uuid not null references auth.users on delete cascade,
  request_id bigint,
  status text not null check (status in ('queued', 'enqueue_error')),
  error_message text,
  created_at timestamptz not null default now()
);
create index if not exists telegram_test_deliveries_form_created_idx
  on public.telegram_test_deliveries(form_id, created_at desc);
alter table public.form_settings add column if not exists result_title text;
alter table public.form_settings add column if not exists result_message text;
alter table public.form_settings add column if not exists result_button_text text;

create table if not exists public.form_versions (
  id bigint generated always as identity primary key,
  form_id uuid not null references public.forms on delete cascade,
  owner uuid not null references auth.users on delete cascade,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists form_versions_form_created_idx on public.form_versions(form_id, created_at desc);

create table if not exists public.form_analytics (
  form_id uuid primary key references public.forms on delete cascade,
  views bigint not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.form_members (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms on delete cascade,
  owner uuid not null references auth.users on delete cascade,
  email text not null check (length(email) <= 254),
  role text not null check (role in ('editor', 'viewer')),
  created_at timestamptz not null default now(),
  unique (form_id, email)
);

create table if not exists public.form_api_keys (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms on delete cascade,
  owner uuid not null references auth.users on delete cascade,
  label text not null default 'API key' check (length(label) between 1 and 80),
  token_prefix text not null,
  token_hash text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists form_api_keys_form_idx on public.form_api_keys(form_id, created_at desc);

-- A backfilled workspace row makes the new dashboard features available to existing forms.
insert into public.form_workspace(form_id, owner)
select f.id, f.owner from public.forms f
on conflict (form_id) do nothing;
insert into public.form_settings(form_id, owner)
select f.id, f.owner from public.forms f
on conflict (form_id) do nothing;
insert into public.form_integrations(form_id, owner)
select f.id, f.owner from public.forms f
on conflict (form_id) do nothing;
insert into public.form_analytics(form_id)
select f.id from public.forms f
on conflict (form_id) do nothing;

create or replace function public.can_view(p_form_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.forms f
    where f.id = p_form_id and (f.owner = auth.uid() or public.can_edit(p_form_id)
      or exists (select 1 from public.form_members m
        where m.form_id = f.id and lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', ''))))
  );
$$;

-- Extend editor membership while preserving the original private editor list.
create or replace function public.can_edit(p_form_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.forms f
    left join public.form_private fp on fp.form_id = f.id
    where f.id = p_form_id and (
      f.owner = auth.uid()
      or lower(coalesce(auth.jwt() ->> 'email', '')) = any(fp.editors)
      or exists (select 1 from public.form_members m
        where m.form_id = f.id and m.role = 'editor'
          and lower(m.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
    )
  );
$$;
revoke all on function public.can_view(uuid) from public;
grant execute on function public.can_view(uuid) to anon, authenticated;

create or replace function public.create_form_workspace()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.form_workspace(form_id, owner) values (new.id, new.owner)
  on conflict (form_id) do nothing;
  insert into public.form_analytics(form_id) values (new.id)
  on conflict (form_id) do nothing;
  insert into public.form_settings(form_id, owner) values (new.id, new.owner)
  on conflict (form_id) do nothing;
  insert into public.form_integrations(form_id, owner) values (new.id, new.owner)
  on conflict (form_id) do nothing;
  return new;
end;
$$;
drop trigger if exists create_form_workspace_after_insert on public.forms;
create trigger create_form_workspace_after_insert after insert on public.forms
for each row execute function public.create_form_workspace();

create or replace function public.capture_form_version()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.data is distinct from new.data then
    insert into public.form_versions(form_id, owner, snapshot)
    values (old.id, old.owner, old.data);
  end if;
  return new;
end;
$$;
drop trigger if exists capture_form_version_before_update on public.forms;
create trigger capture_form_version_before_update before update of data on public.forms
for each row execute function public.capture_form_version();

create or replace function public.track_form_view(fid uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.forms where id = fid and published = true) then
    insert into public.form_analytics(form_id, views, updated_at)
    values (fid, 1, now())
    on conflict (form_id) do update set views = public.form_analytics.views + 1, updated_at = now();
  end if;
end;
$$;

create or replace function public.get_public_form_settings(fid uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'password_required', s.access_password_hash is not null,
    'shuffle_questions', s.shuffle_questions,
    'shuffle_options', s.shuffle_options,
    'duration_seconds', s.duration_seconds,
    'redirect_url', s.redirect_url,
    'show_leaderboard', s.show_leaderboard,
    'result_title', s.result_title,
    'result_message', s.result_message,
    'result_button_text', s.result_button_text
  )
  from public.forms f left join public.form_settings s on s.form_id = f.id
  where f.id = fid and f.published = true;
$$;

create or replace function public.get_form_settings(fid uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'max_responses', s.max_responses,
    'closes_at', s.closes_at,
    'one_response_per_user', s.one_response_per_user,
    'redirect_url', s.redirect_url,
    'password_required', s.access_password_hash is not null,
    'shuffle_questions', s.shuffle_questions,
    'shuffle_options', s.shuffle_options,
    'duration_seconds', s.duration_seconds,
    'show_leaderboard', s.show_leaderboard,
    'result_title', s.result_title,
    'result_message', s.result_message,
    'result_button_text', s.result_button_text
  )
  from public.forms f left join public.form_settings s on s.form_id = f.id
  where f.id = fid and public.can_edit(fid);
$$;

create or replace function public.get_form_workspace(fid uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'public_visible', w.public_visible,
    'custom_slug', w.custom_slug,
    'custom_domain', w.custom_domain
  )
  from public.form_workspace w
  where w.form_id = fid and public.can_view(fid);
$$;

create or replace function public.get_form_integrations(fid uuid)
returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'notification_email', i.notification_email,
    'email_notifications', i.email_notifications,
    'resend_configured', i.resend_api_key is not null and i.resend_api_key <> '',
    'email_from', i.email_from,
    'telegram_notifications', i.telegram_notifications,
    'telegram_configured', nullif(btrim(i.telegram_bot_token), '') is not null and nullif(btrim(i.telegram_chat_id), '') is not null,
    'telegram_chat_id', i.telegram_chat_id,
    'telegram_webhook', i.telegram_webhook,
    'discord_webhook', i.discord_webhook,
    'discord_notifications', i.discord_notifications,
    'google_sheets_webhook', i.google_sheets_webhook,
    'google_sheets_enabled', i.google_sheets_enabled,
    'webhook_url', i.webhook_url,
    'webhook_enabled', i.webhook_enabled
  )
  from public.forms f left join public.form_integrations i on i.form_id = f.id
  where f.id = fid and f.owner = auth.uid();
$$;

create or replace function public.save_form_settings(
  p_form_id uuid, p_settings jsonb, p_access_password text default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid;
  normalized_url text;
begin
  select owner into owner_id from public.forms where id = p_form_id;
  if owner_id is null or owner_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'Только владелец может менять настройки публикации';
  end if;
  if jsonb_typeof(p_settings) is distinct from 'object'
    or (p_settings ? 'max_responses' and p_settings -> 'max_responses' <> 'null'::jsonb
      and ((p_settings ->> 'max_responses') !~ '^[0-9]{1,7}$' or (p_settings ->> 'max_responses')::int not between 1 and 1000000))
    or (p_settings ? 'closes_at' and p_settings -> 'closes_at' <> 'null'::jsonb
      and (p_settings ->> 'closes_at') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T')
    or (p_settings ? 'redirect_url' and p_settings ->> 'redirect_url' <> ''
      and (length(p_settings ->> 'redirect_url') > 2048 or (p_settings ->> 'redirect_url') !~ '^https?://'))
    or (p_settings ? 'duration_seconds' and p_settings -> 'duration_seconds' <> 'null'::jsonb
      and ((p_settings ->> 'duration_seconds') !~ '^[0-9]{1,5}$' or (p_settings ->> 'duration_seconds')::int not between 10 and 86400))
    or length(coalesce(p_settings ->> 'result_title','')) > 180
    or length(coalesce(p_settings ->> 'result_message','')) > 2000
    or length(coalesce(p_settings ->> 'result_button_text','')) > 80 then
    raise exception using errcode = '22023', message = 'Некорректные настройки формы';
  end if;
  insert into public.form_settings(
    form_id, owner, max_responses, closes_at, one_response_per_user, redirect_url,
    access_password_hash, shuffle_questions, shuffle_options, duration_seconds, show_leaderboard,
    result_title, result_message, result_button_text, updated_at
  ) values (
    p_form_id, owner_id,
    nullif(p_settings ->> 'max_responses', '')::integer,
    nullif(p_settings ->> 'closes_at', '')::timestamptz,
    coalesce((p_settings ->> 'one_response_per_user')::boolean, false),
    nullif(p_settings ->> 'redirect_url', ''),
    case when p_access_password is null then null
      when p_access_password = '' then null
      else extensions.crypt(p_access_password, extensions.gen_salt('bf')) end,
    coalesce((p_settings ->> 'shuffle_questions')::boolean, false),
    coalesce((p_settings ->> 'shuffle_options')::boolean, false),
    nullif(p_settings ->> 'duration_seconds', '')::integer,
    coalesce((p_settings ->> 'show_leaderboard')::boolean, false),
    nullif(p_settings ->> 'result_title',''), nullif(p_settings ->> 'result_message',''),
    nullif(p_settings ->> 'result_button_text',''), now()
  ) on conflict (form_id) do update set
    max_responses = excluded.max_responses,
    closes_at = excluded.closes_at,
    one_response_per_user = excluded.one_response_per_user,
    redirect_url = excluded.redirect_url,
    access_password_hash = case when p_access_password is null then public.form_settings.access_password_hash else excluded.access_password_hash end,
    shuffle_questions = excluded.shuffle_questions,
    shuffle_options = excluded.shuffle_options,
    duration_seconds = excluded.duration_seconds,
    show_leaderboard = excluded.show_leaderboard,
    result_title = excluded.result_title,
    result_message = excluded.result_message,
    result_button_text = excluded.result_button_text,
    updated_at = now();
end;
$$;

create or replace function public.save_form_integrations(p_form_id uuid, p_integrations jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_id uuid;
begin
  select owner into owner_id from public.forms where id = p_form_id;
  if owner_id is null or owner_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'Только владелец может настраивать интеграции';
  end if;
  if jsonb_typeof(p_integrations) is distinct from 'object' or octet_length(p_integrations::text) > 16000 then
    raise exception using errcode = '22023', message = 'Некорректные настройки интеграций';
  end if;
  if coalesce(p_integrations ->> 'notification_email','') <> '' and
     (p_integrations ->> 'notification_email') !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception using errcode = '22023', message = 'Некорректный адрес уведомлений';
  end if;
  insert into public.form_integrations(form_id, owner, notification_email, email_notifications,
    resend_api_key, email_from, telegram_bot_token, telegram_chat_id,
    telegram_webhook, telegram_notifications, discord_webhook, discord_notifications,
    google_sheets_webhook, google_sheets_enabled, webhook_url, webhook_enabled)
  values (p_form_id, owner_id, nullif(p_integrations ->> 'notification_email',''),
    coalesce((p_integrations ->> 'email_notifications')::boolean,false),
    nullif(p_integrations ->> 'resend_api_key',''), nullif(p_integrations ->> 'email_from',''),
    nullif(btrim(p_integrations ->> 'telegram_bot_token'),''), nullif(btrim(p_integrations ->> 'telegram_chat_id'),''),
    nullif(p_integrations ->> 'telegram_webhook',''), coalesce((p_integrations ->> 'telegram_notifications')::boolean,false),
    nullif(p_integrations ->> 'discord_webhook',''), coalesce((p_integrations ->> 'discord_notifications')::boolean,false),
    nullif(p_integrations ->> 'google_sheets_webhook',''), coalesce((p_integrations ->> 'google_sheets_enabled')::boolean,false),
    nullif(p_integrations ->> 'webhook_url',''), coalesce((p_integrations ->> 'webhook_enabled')::boolean,false))
  on conflict (form_id) do update set
    notification_email=excluded.notification_email,
    email_notifications=excluded.email_notifications,
    resend_api_key=case when nullif(p_integrations ->> 'resend_api_key','') is null then public.form_integrations.resend_api_key else excluded.resend_api_key end,
    email_from=excluded.email_from,
    telegram_bot_token=case when nullif(p_integrations ->> 'telegram_bot_token','') is null then public.form_integrations.telegram_bot_token else excluded.telegram_bot_token end,
    telegram_chat_id=excluded.telegram_chat_id,
    telegram_webhook=excluded.telegram_webhook,
    telegram_notifications=excluded.telegram_notifications,
    discord_webhook=excluded.discord_webhook,
    discord_notifications=excluded.discord_notifications,
    google_sheets_webhook=excluded.google_sheets_webhook,
    google_sheets_enabled=excluded.google_sheets_enabled,
    webhook_url=excluded.webhook_url,
    webhook_enabled=excluded.webhook_enabled,
    updated_at=now();
end;
$$;

-- Queue a real Telegram test message without ever returning the bot token to the client.
-- Prefer the account language saved in user_preferences; p_language is a compatibility fallback.
-- Remove the previous one-argument English-only overload when applying this migration.
drop function if exists public.test_telegram_integration(uuid);
-- pg_net sends the request after this RPC transaction commits; the status RPC reads its result.
create or replace function public.test_telegram_integration(p_form_id uuid, p_language text default 'en')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  form_owner uuid;
  bot_token text;
  target_chat text;
  notification_language text;
  request_id bigint;
  delivery_id uuid := gen_random_uuid();
  enqueue_error text;
begin
  select f.owner, i.telegram_bot_token, i.telegram_chat_id,
      coalesce(preference.locale, p_language, 'ru')
    into form_owner, bot_token, target_chat, notification_language
    from public.forms f
    join public.form_integrations i on i.form_id = f.id
    left join public.user_preferences preference on preference.user_id = f.owner
    where f.id = p_form_id;

  if form_owner is null or form_owner is distinct from auth.uid() then
    raise exception using errcode = '42501', message = 'Только владелец может проверять Telegram';
  end if;
  if coalesce(bot_token, '') = '' or coalesce(target_chat, '') = '' then
    raise exception using errcode = '22023', message = 'Сначала сохраните токен Telegram-бота и Chat ID';
  end if;
  if to_regnamespace('net') is null then
    raise exception using errcode = '55000', message = 'Расширение pg_net не включено. Выполните обновлённый supabase.sql';
  end if;

  begin
    execute 'select net.check_worker_is_up()';
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := $4)'
      into request_id
      using 'https://api.telegram.org/bot' || bot_token || '/sendMessage',
        jsonb_build_object(
          'chat_id', target_chat,
          'text', case lower(coalesce(notification_language, 'ru'))
            when 'ru' then 'Emberform: уведомления Telegram подключены. Это тестовое сообщение.'
            else 'Emberform: Telegram notifications are connected. This is a test message.'
          end
        ),
        jsonb_build_object('Content-Type', 'application/json'), 10000;
    insert into public.telegram_test_deliveries(id, form_id, owner, request_id, status)
      values (delivery_id, p_form_id, form_owner, request_id, 'queued');
  exception when others then
    get stacked diagnostics enqueue_error = message_text;
    insert into public.telegram_test_deliveries(id, form_id, owner, status, error_message)
      values (delivery_id, p_form_id, form_owner, 'enqueue_error', left(enqueue_error, 500));
  end;

  return delivery_id;
end;
$$;

create or replace function public.get_telegram_test_status(p_delivery_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  delivery public.telegram_test_deliveries%rowtype;
  response_status integer;
  response_error text;
  response_content text;
  response_timed_out boolean;
  response_body jsonb := '{}'::jsonb;
begin
  select * into delivery
    from public.telegram_test_deliveries
    where id = p_delivery_id and owner = auth.uid();
  if not found then
    raise exception using errcode = '42501', message = 'Результат проверки недоступен';
  end if;

  if delivery.status = 'enqueue_error' then
    return jsonb_build_object('status', 'error', 'message', coalesce(delivery.error_message, 'Не удалось поставить сообщение в очередь'));
  end if;
  if to_regclass('net._http_response') is null then
    return jsonb_build_object('status', 'queued', 'message', 'Ожидание ответа Telegram');
  end if;

  execute 'select status_code, error_msg, content, timed_out from net._http_response where id = $1 order by created desc limit 1'
    into response_status, response_error, response_content, response_timed_out
    using delivery.request_id;

  if response_status is null and response_error is null and response_content is null then
    return jsonb_build_object('status', 'queued', 'message', 'Ожидание ответа Telegram');
  end if;
  if coalesce(response_error, '') <> '' then
    return jsonb_build_object('status', 'error', 'message', response_error);
  end if;
  if coalesce(response_timed_out, false) then
    return jsonb_build_object('status', 'error', 'message', 'Telegram request timed out');
  end if;

  begin
    response_body := coalesce(response_content, '{}')::jsonb;
  exception when others then
    response_body := '{}'::jsonb;
  end;

  if response_status between 200 and 299 and response_body ->> 'ok' = 'true' then
    return jsonb_build_object('status', 'success', 'message', 'Тестовое сообщение доставлено в Telegram');
  end if;
  return jsonb_build_object(
    'status', 'error',
    'message', coalesce(response_body ->> 'description', 'Telegram API вернул HTTP ' || coalesce(response_status::text, 'без статуса'))
  );
end;
$$;

create or replace function public.save_form_member(p_form_id uuid, p_email text, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_id uuid; normalized_email text;
begin
  select owner into owner_id from public.forms where id = p_form_id;
  normalized_email := lower(btrim(coalesce(p_email,'')));
  if owner_id is null or owner_id <> auth.uid() then raise exception using errcode = '42501', message = 'Только владелец может приглашать участников'; end if;
  if normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or length(normalized_email) > 254 or p_role not in ('editor','viewer') then
    raise exception using errcode = '22023', message = 'Проверьте адрес и роль участника';
  end if;
  insert into public.form_members(form_id, owner, email, role) values (p_form_id, owner_id, normalized_email, p_role)
  on conflict (form_id, email) do update set role=excluded.role;
end;
$$;

create or replace function public.create_form_api_key(p_form_id uuid, p_label text default 'API key')
returns json language plpgsql security definer set search_path = '' as $$
declare owner_id uuid; raw_token text; created public.form_api_keys;
begin
  select owner into owner_id from public.forms where id = p_form_id;
  if owner_id is null or owner_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'Только владелец может создавать API-ключи';
  end if;
  if length(btrim(coalesce(p_label,''))) not between 1 and 80 then
    raise exception using errcode = '22023', message = 'Название ключа должно содержать от 1 до 80 символов';
  end if;
  raw_token := 'ef_live_' || encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.form_api_keys(form_id, owner, label, token_prefix, token_hash)
  values (p_form_id, owner_id, btrim(p_label), left(raw_token, 16), extensions.crypt(raw_token, extensions.gen_salt('bf')))
  returning * into created;
  return json_build_object('id', created.id, 'label', created.label, 'token_prefix', created.token_prefix,
    'created_at', created.created_at, 'token', raw_token);
end;
$$;

create or replace function public.list_form_api_keys(p_form_id uuid)
returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', k.id, 'label', k.label,
    'token_prefix', k.token_prefix, 'created_at', k.created_at, 'last_used_at', k.last_used_at)
    order by k.created_at desc), '[]'::json)
  from public.form_api_keys k where k.form_id = p_form_id and k.owner = auth.uid();
$$;

create or replace function public.delete_form_api_key(p_form_id uuid, p_key_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_id uuid;
begin
  select owner into owner_id from public.forms where id = p_form_id;
  if owner_id is null or owner_id <> auth.uid() then
    raise exception using errcode = '42501', message = 'Только владелец может удалять API-ключи';
  end if;
  delete from public.form_api_keys where form_id = p_form_id and id = p_key_id and owner = owner_id;
end;
$$;

-- This RPC is intentionally callable by anon: possession of the high-entropy
-- bearer token is required, and only the matching form's response export is returned.
create or replace function public.api_list_form_responses(p_form_id uuid, p_token text)
returns json language plpgsql security definer set search_path = '' as $$
declare matched_key uuid; result json;
begin
  select k.id into matched_key from public.form_api_keys k
  where k.form_id = p_form_id and extensions.crypt(coalesce(p_token,''), k.token_hash) = k.token_hash
  limit 1;
  if matched_key is null then
    raise exception using errcode = '42501', message = 'Invalid API token';
  end if;
  update public.form_api_keys set last_used_at = now() where id = matched_key;
  select coalesce(json_agg(json_build_object('id', r.id, 'created_at', r.created_at,
    'score', r.score, 'completion_seconds', r.completion_seconds, 'answers', r.answers) order by r.created_at desc), '[]'::json)
  into result from public.responses r where r.form_id = p_form_id;
  return result;
end;
$$;

-- RLS for the new workspace tables.
alter table public.user_preferences enable row level security;
alter table public.form_folders enable row level security;
alter table public.form_workspace enable row level security;
alter table public.form_settings enable row level security;
alter table public.form_integrations enable row level security;
alter table public.form_versions enable row level security;
alter table public.form_analytics enable row level security;
alter table public.form_members enable row level security;
alter table public.form_api_keys enable row level security;
alter table public.telegram_test_deliveries enable row level security;
revoke all on public.telegram_test_deliveries from public;

drop policy if exists user_preferences_select_own on public.user_preferences;
create policy user_preferences_select_own on public.user_preferences
  for select to authenticated using (user_id = auth.uid());
drop policy if exists user_preferences_insert_own on public.user_preferences;
create policy user_preferences_insert_own on public.user_preferences
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists user_preferences_update_own on public.user_preferences;
create policy user_preferences_update_own on public.user_preferences
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists folders_owner_all on public.form_folders;
create policy folders_owner_all on public.form_folders for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists workspace_owner_all on public.form_workspace;
create policy workspace_owner_all on public.form_workspace for all to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
drop policy if exists workspace_member_read on public.form_workspace;
create policy workspace_member_read on public.form_workspace for select to authenticated using (public.can_view(form_id));
drop policy if exists workspace_public_read on public.form_workspace;
create policy workspace_public_read on public.form_workspace for select to anon, authenticated using (public_visible = true and custom_slug is not null and exists (select 1 from public.forms f where f.id = form_id and f.published));
drop policy if exists settings_owner_read on public.form_settings;
create policy settings_owner_read on public.form_settings for select to authenticated using (owner = auth.uid() or public.can_edit(form_id));
drop policy if exists integrations_owner_read on public.form_integrations;
create policy integrations_owner_read on public.form_integrations for select to authenticated using (owner = auth.uid());
drop policy if exists versions_editor_read on public.form_versions;
create policy versions_editor_read on public.form_versions for select to authenticated using (public.can_edit(form_id));
drop policy if exists analytics_editor_read on public.form_analytics;
create policy analytics_editor_read on public.form_analytics for select to authenticated using (public.can_view(form_id));
drop policy if exists api_keys_owner_read on public.form_api_keys;
create policy api_keys_owner_read on public.form_api_keys for select to authenticated using (owner = auth.uid());
drop policy if exists members_owner_read on public.form_members;
create policy members_owner_read on public.form_members for select to authenticated using (owner = auth.uid() or public.can_view(form_id));

revoke all on public.user_preferences from public, anon, authenticated;
grant select, insert, update on public.user_preferences to authenticated;
revoke all on public.form_folders, public.form_workspace, public.form_settings, public.form_integrations,
  public.form_versions, public.form_analytics, public.form_members, public.form_api_keys,
  public.telegram_test_deliveries from anon, authenticated;
grant select, insert, update, delete on public.form_folders to authenticated;
grant select, insert, update, delete on public.form_workspace to authenticated;
grant select on public.form_versions, public.form_analytics, public.form_members to authenticated;
grant select on public.form_workspace to anon;
grant usage, select on sequence public.form_versions_id_seq to authenticated;
revoke all on function public.track_form_view(uuid) from public;
revoke all on function public.get_public_form_settings(uuid) from public;
revoke all on function public.save_form_settings(uuid, jsonb, text) from public;
revoke all on function public.save_form_integrations(uuid, jsonb) from public;
revoke all on function public.test_telegram_integration(uuid, text) from public;
revoke all on function public.get_telegram_test_status(uuid) from public;
revoke all on function public.get_form_settings(uuid) from public;
revoke all on function public.get_form_workspace(uuid) from public;
revoke all on function public.get_form_integrations(uuid) from public;
revoke all on function public.create_form_api_key(uuid, text) from public;
revoke all on function public.list_form_api_keys(uuid) from public;
revoke all on function public.delete_form_api_key(uuid, uuid) from public;
revoke all on function public.api_list_form_responses(uuid, text) from public;
revoke all on function public.save_form_member(uuid, text, text) from public;
grant execute on function public.track_form_view(uuid) to anon, authenticated;
grant execute on function public.get_public_form_settings(uuid) to anon, authenticated;
grant execute on function public.save_form_settings(uuid, jsonb, text) to authenticated;
grant execute on function public.save_form_integrations(uuid, jsonb) to authenticated;
grant execute on function public.test_telegram_integration(uuid, text) to authenticated;
grant execute on function public.get_telegram_test_status(uuid) to authenticated;
grant execute on function public.get_form_settings(uuid) to authenticated;
grant execute on function public.get_form_workspace(uuid) to authenticated;
grant execute on function public.get_form_integrations(uuid) to authenticated;
grant execute on function public.create_form_api_key(uuid, text) to authenticated;
grant execute on function public.list_form_api_keys(uuid) to authenticated;
grant execute on function public.delete_form_api_key(uuid, uuid) to authenticated;
grant execute on function public.api_list_form_responses(uuid, text) to anon, authenticated;
grant execute on function public.save_form_member(uuid, text, text) to authenticated;

-- Read-only collaborators can view form data and response analytics without editing.
drop policy if exists forms_read on public.forms;
create policy forms_read on public.forms for select to anon, authenticated
  using (published or owner = auth.uid() or public.can_view(id));
drop policy if exists responses_read on public.responses;
create policy responses_read on public.responses for select to authenticated using (public.can_view(form_id));

-- Keep an index for scheduled closures / quota checks.
create index if not exists responses_form_created_count_idx on public.responses(form_id, created_at desc);

create or replace function public.verify_form_password(fid uuid, p_password text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case when s.access_password_hash is null then true
    else coalesce(extensions.crypt(coalesce(p_password, ''), s.access_password_hash) = s.access_password_hash, false) end
  from public.forms f left join public.form_settings s on s.form_id = f.id
  where f.id = fid and f.published = true;
$$;

create or replace function public.get_quiz_leaderboard(fid uuid)
returns json language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(result order by result.score desc, result.created_at asc), '[]'::json)
  from (
    select row_number() over (order by r.score desc, r.created_at asc) as rank,
      r.score, r.created_at
    from public.responses r
    join public.form_settings s on s.form_id = r.form_id and s.show_leaderboard = true
    join public.forms f on f.id = r.form_id and f.published = true
    where r.form_id = fid and r.score is not null
    order by r.score desc, r.created_at asc limit 10
  ) result;
$$;

create or replace function public.delete_form_member(p_form_id uuid, p_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare owner_id uuid;
begin
  select owner into owner_id from public.forms where id = p_form_id;
  if owner_id is null or owner_id <> auth.uid() then raise exception using errcode = '42501', message = 'Только владелец может удалять участников'; end if;
  delete from public.form_members where form_id = p_form_id and lower(email) = lower(btrim(p_email));
end;
$$;

revoke all on function public.verify_form_password(uuid, text) from public;
revoke all on function public.get_quiz_leaderboard(uuid) from public;
revoke all on function public.delete_form_member(uuid, text) from public;
grant execute on function public.verify_form_password(uuid, text) to anon, authenticated;
grant execute on function public.get_quiz_leaderboard(uuid) to anon, authenticated;
grant execute on function public.delete_form_member(uuid, text) to authenticated;

-- Public slugs are readable only for published forms explicitly shared by their owner.
drop policy if exists workspace_public_read on public.form_workspace;
create policy workspace_public_read on public.form_workspace for select to anon, authenticated
  using (public_visible = true and exists (select 1 from public.forms f where f.id = form_id and f.published));

-- Render values in a human-readable way for chat/email notifications. Answers
-- remain UUID-keyed JSON in the database and generic webhooks for API consumers.
create or replace function public.format_response_value(p_value jsonb, p_language text default 'ru')
returns text language plpgsql immutable set search_path = '' as $$
declare
  rendered text;
begin
  if p_value is null or p_value = 'null'::jsonb then
    return '—';
  end if;

  case jsonb_typeof(p_value)
    when 'string' then
      rendered := p_value #>> '{}';
      -- Older integrations may contain Markdown-wrapped mail addresses.
      if left(rendered, 1) = '[' and position('](mailto:' in rendered) > 0 and right(rendered, 1) = ')' then
        rendered := split_part(substr(rendered, 2), '](mailto:', 1);
      end if;
      return rendered;
    when 'array' then
      select string_agg(public.format_response_value(entry.value, p_language), ', ' order by entry.ordinality)
        into rendered
      from jsonb_array_elements(p_value) with ordinality as entry(value, ordinality);
      return coalesce(nullif(rendered, ''), '—');
    when 'object' then
      if p_value ? 'start' and p_value ? 'end'
         and (select count(*) from jsonb_object_keys(p_value)) = 2 then
        return public.format_response_value(p_value -> 'start', p_language) || ' – ' ||
          public.format_response_value(p_value -> 'end', p_language);
      end if;
      select string_agg(entry.key || ': ' || public.format_response_value(entry.value, p_language), '; ' order by entry.key)
        into rendered
      from jsonb_each(p_value) as entry(key, value);
      return coalesce(nullif(rendered, ''), '—');
    when 'boolean' then
      if lower(coalesce(p_language, 'ru')) = 'ru' then
        return case when p_value = 'true'::jsonb then 'Да' else 'Нет' end;
      end if;
      return case when p_value = 'true'::jsonb then 'Yes' else 'No' end;
    else
      return p_value #>> '{}';
  end case;
end;
$$;
revoke all on function public.format_response_value(jsonb, text) from public, anon, authenticated;

-- Optional outbound delivery. Chat/email notifications use form question titles
-- instead of opaque question UUIDs; generic webhooks keep the stable JSON schema.
create or replace function public.dispatch_form_webhooks()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  item record;
  payload jsonb;
  response_text text;
  discord_text text;
  response_request_id bigint;
  form_data jsonb;
  form_owner uuid;
  form_title text;
  notification_language text := 'ru';
  question_record record;
  question_id text;
  question_title text;
  answer_text text;
begin
  select f.owner, f.data into form_owner, form_data
    from public.forms f where f.id = new.form_id;

  select coalesce((
    select preference.locale from public.user_preferences preference
    where preference.user_id = form_owner
  ), 'ru') into notification_language;
  if notification_language not in ('ru', 'en') then notification_language := 'ru'; end if;

  form_title := coalesce(nullif(btrim(form_data ->> 'title'), ''),
    case when notification_language = 'ru' then 'Новая форма' else 'New form' end);
  if notification_language = 'en' and lower(form_title) in ('новая форма', 'без названия') then
    form_title := case lower(form_title) when 'без названия' then 'Untitled' else 'New form' end;
  elsif notification_language = 'ru' and lower(form_title) in ('new form', 'untitled') then
    form_title := case lower(form_title) when 'untitled' then 'Без названия' else 'Новая форма' end;
  end if;

  if notification_language = 'ru' then
    response_text := 'Новый ответ в Emberform' || E'\nФорма: ' || form_title ||
      E'\nБаллы: ' || coalesce(new.score::text, '—');
  else
    response_text := 'New response in Emberform' || E'\nForm: ' || form_title ||
      E'\nScore: ' || coalesce(new.score::text, '—');
  end if;

  for question_record in
    select value as item from jsonb_array_elements(coalesce(form_data -> 'questions', '[]'::jsonb)) as questions(value)
  loop
    question_id := question_record.item ->> 'id';
    if question_id is null or question_record.item ->> 'type' = 'section'
       or not (new.answers ? question_id)
       or new.answers -> question_id = 'null'::jsonb then
      continue;
    end if;

    question_title := coalesce(nullif(btrim(question_record.item ->> 'title'), ''),
      case when notification_language = 'ru' then 'Вопрос' else 'Question' end);
    if notification_language = 'en' and lower(question_title) = 'новый вопрос' then
      question_title := 'New question';
    elsif notification_language = 'ru' and lower(question_title) = 'new question' then
      question_title := 'Новый вопрос';
    end if;

    answer_text := left(public.format_response_value(new.answers -> question_id, notification_language), 1200);
    response_text := response_text || E'\n\n' || question_title || E': ' || coalesce(nullif(answer_text, ''), '—');
  end loop;

  -- Telegram's message limit is 4096 characters; leave a safety margin.
  if length(response_text) > 3900 then
    response_text := left(response_text, 3860) || case when notification_language = 'ru'
      then E'\n… Ответ сокращён до лимита Telegram.'
      else E'\n… Response truncated to fit Telegram.' end;
  end if;
  discord_text := case when length(response_text) > 1900
    then left(response_text, 1870) || E'\n…' else response_text end;

  payload := jsonb_build_object(
    'event', 'response.created', 'form_id', new.form_id, 'response_id', new.id,
    'created_at', new.created_at, 'score', new.score, 'answers', new.answers
  );
  if to_regnamespace('net') is null then
    raise log 'pg_net is not enabled; integration deliveries skipped for form %', new.form_id;
    return new;
  end if;

  -- Generic webhook and Google Apps Script receive a stable machine-readable JSON event.
  for item in
    select endpoint from (
      select webhook_url as endpoint from public.form_integrations where form_id = new.form_id and webhook_enabled
      union all select google_sheets_webhook from public.form_integrations where form_id = new.form_id and google_sheets_enabled
    ) endpoints where endpoint is not null and endpoint ~ '^https://'
  loop
    begin
      execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        into response_request_id
        using item.endpoint, payload, jsonb_build_object('Content-Type', 'application/json');
    exception when others then null;
    end;
  end loop;

  -- Discord expects a `content` field rather than the generic webhook envelope.
  for item in select discord_webhook as endpoint from public.form_integrations
    where form_id = new.form_id and discord_notifications and discord_webhook ~ '^https://'
  loop
    begin
      execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        into response_request_id using item.endpoint,
        jsonb_build_object('content', discord_text),
        jsonb_build_object('Content-Type', 'application/json');
    exception when others then null;
    end;
  end loop;

  -- Telegram Bot API is called only when both the bot token and chat id are configured.
  for item in select telegram_bot_token as token, telegram_chat_id as chat_id
    from public.form_integrations where form_id = new.form_id and telegram_notifications
      and telegram_bot_token is not null and telegram_chat_id is not null
  loop
    begin
      execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        into response_request_id using
        'https://api.telegram.org/bot' || item.token || '/sendMessage',
        jsonb_build_object('chat_id', item.chat_id, 'text', response_text),
        jsonb_build_object('Content-Type', 'application/json'), 10000;
    exception when others then
      raise log 'Telegram notification could not be queued for form %: %', new.form_id, SQLERRM;
    end;
  end loop;

  -- Resend handles email delivery; API keys remain server-side in form_integrations.
  for item in select resend_api_key as api_key, email_from as sender, notification_email as recipient
    from public.form_integrations where form_id = new.form_id and email_notifications
      and resend_api_key is not null and email_from is not null and notification_email is not null
  loop
    begin
      execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        into response_request_id using 'https://api.resend.com/emails',
        jsonb_build_object('from', item.sender, 'to', jsonb_build_array(item.recipient),
          'subject', case when notification_language = 'ru' then 'Новый ответ в Emberform' else 'New Emberform response' end,
          'text', response_text,
          'headers', jsonb_build_object('X-Entity-Ref-ID', new.id::text)),
        jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || item.api_key);
    exception when others then null;
    end;
  end loop;
  return new;
end;
$$;

drop trigger if exists dispatch_form_webhooks_after_response on public.responses;
create trigger dispatch_form_webhooks_after_response after insert on public.responses
for each row execute function public.dispatch_form_webhooks();
revoke all on function public.dispatch_form_webhooks() from public;

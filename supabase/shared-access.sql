create table if not exists public.planner_shared_records (
  id text primary key check (char_length(id) between 1 and 120),
  stamp text not null check (char_length(stamp) <= 80),
  data jsonb check (data is null or (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 12000))
);

alter table public.planner_shared_records enable row level security;
revoke all on public.planner_shared_records from public, anon, authenticated;

do $$
begin
  if to_regclass('public.planner_records') is null then
    return;
  end if;

  if (select count(distinct user_id) from public.planner_records) > 1 then
    raise exception 'Choose which existing planner account to migrate before enabling shared access';
  end if;

  insert into public.planner_shared_records (id, stamp, data)
  select id, stamp, data from public.planner_records
  on conflict (id) do nothing;
end;
$$;

create or replace function public.planner_shared_sync(access_code text, changes jsonb, after_id text default null)
returns table(id text, stamp text, data jsonb)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if access_code is distinct from '55' then
    raise exception 'Invalid planner access code' using errcode = '42501';
  end if;
  if jsonb_typeof(changes) is distinct from 'array' or jsonb_array_length(changes) > 100 then
    raise exception 'Invalid planner changes' using errcode = '22023';
  end if;

  insert into public.planner_shared_records as saved (id, stamp, data)
  select entry.id, entry.stamp, entry.data
  from jsonb_to_recordset(changes) as entry(id text, stamp text, data jsonb)
  on conflict on constraint planner_shared_records_pkey do update
  set stamp = excluded.stamp, data = excluded.data
  where saved.stamp collate "C" < excluded.stamp collate "C";

  return query
    select saved.id, saved.stamp, saved.data
    from public.planner_shared_records as saved
    where after_id is null or saved.id > after_id
    order by saved.id
    limit 500;
end;
$$;

revoke all on function public.planner_shared_sync(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.planner_shared_sync(text, jsonb, text) to anon, authenticated;
notify pgrst, 'reload schema';

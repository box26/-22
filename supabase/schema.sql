create table if not exists public.planner_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 120),
  stamp text not null check (char_length(stamp) <= 80),
  data jsonb check (data is null or (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 12000)),
  primary key (user_id, id)
);

alter table public.planner_records enable row level security;
revoke all on public.planner_records from anon, authenticated;
grant select, insert, update on public.planner_records to authenticated;

drop policy if exists planner_owner on public.planner_records;
create policy planner_owner on public.planner_records
  for all to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create or replace function public.planner_merge(records jsonb)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.planner_records as current_row (user_id, id, stamp, data)
  select auth.uid(), entry.id, entry.stamp, entry.data
  from jsonb_to_recordset(records) as entry(id text, stamp text, data jsonb)
  on conflict (user_id, id) do update
  set stamp = excluded.stamp, data = excluded.data
  where current_row.stamp collate "C" < excluded.stamp collate "C";
$$;

revoke all on function public.planner_merge(jsonb) from public, anon;
grant execute on function public.planner_merge(jsonb) to authenticated;

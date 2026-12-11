-- ROSTRIX: centralised report history.
-- One row per generated / downloaded / printed report. Rows belong to the
-- signed-in user who created them; row-level security enforces that each
-- user reads and changes only their own history.

create table if not exists public.report_history (
  id            text primary key check (char_length(id) between 8 and 64),
  report_type   text not null check (report_type in ('employees', 'roster', 'attendance', 'leave', 'brand_staffing', 'process_staffing')),
  title         text not null check (char_length(title) <= 200),
  scope         text not null default '' check (char_length(scope) <= 1000),
  filters       jsonb not null default '{}'::jsonb,
  row_count     integer not null default 0 check (row_count >= 0),
  action        text not null check (action in ('generated', 'csv', 'print')),
  status        text not null default 'completed' check (status in ('completed', 'failed')),
  created_by    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  creator_name  text not null default '' check (char_length(creator_name) <= 120),
  created_at    timestamptz not null default now()
);

create index if not exists report_history_owner_created_idx on public.report_history (created_by, created_at desc);

alter table public.report_history enable row level security;
alter table public.report_history force row level security;

-- Anonymous (not signed-in) requests get nothing.
revoke all on public.report_history from anon;
grant select, insert, delete on public.report_history to authenticated;

drop policy if exists "report_history_select_own" on public.report_history;
create policy "report_history_select_own" on public.report_history
  for select to authenticated using (created_by = (select auth.uid()));

drop policy if exists "report_history_insert_own" on public.report_history;
create policy "report_history_insert_own" on public.report_history
  for insert to authenticated with check (created_by = (select auth.uid()));

drop policy if exists "report_history_delete_own" on public.report_history;
create policy "report_history_delete_own" on public.report_history
  for delete to authenticated using (created_by = (select auth.uid()));

-- History is append-only: no update policy, so rows can't be altered after the fact.

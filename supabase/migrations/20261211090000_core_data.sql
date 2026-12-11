-- ROSTRIX: centralised workforce data.
--
-- Every row belongs to an organisation. Users join organisations through
-- org_members with a role:
--   owner   — full control, manages members
--   manager — reads and changes all workforce data
--   viewer  — read-only
-- Row-level security enforces this on every table. Workforce data is written
-- atomically through rostrix_replace_data(), which checks the organisation's
-- data_revision so two editors can never silently overwrite each other.
-- Each table keeps relational key columns (with foreign keys) plus the full
-- application record in `data`.

/* ------------------------------ Organisations ------------------------------ */

create table if not exists public.organisations (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 120),
  data_revision bigint not null default 0,
  created_by    uuid not null default auth.uid() references auth.users (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists public.org_members (
  org_id     uuid not null references public.organisations (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('owner', 'manager', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

-- Membership helpers (security definer: they read org_members without recursing into its policies).
create or replace function public.rostrix_role(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from public.org_members where org_id = p_org and user_id = auth.uid()
$$;

create or replace function public.rostrix_is_member(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.rostrix_role(p_org) is not null
$$;

create or replace function public.rostrix_can_edit(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.rostrix_role(p_org) in ('owner', 'manager'), false)
$$;

/* ------------------------------- Workforce -------------------------------- */

create table if not exists public.pods (
  org_id  uuid not null references public.organisations (id) on delete cascade,
  id      text not null,
  name    text not null,
  lead_id text,
  data    jsonb not null,
  primary key (org_id, id)
);

create table if not exists public.processes (
  org_id uuid not null references public.organisations (id) on delete cascade,
  id     text not null,
  name   text not null,
  status text not null,
  data   jsonb not null,
  primary key (org_id, id)
);

create table if not exists public.leave_types (
  org_id uuid not null references public.organisations (id) on delete cascade,
  id     text not null,
  code   text not null,
  name   text not null,
  active boolean not null,
  data   jsonb not null,
  primary key (org_id, id),
  unique (org_id, code)
);

create table if not exists public.brands (
  org_id uuid not null references public.organisations (id) on delete cascade,
  id     text not null,
  name   text not null,
  pod_id text,
  status text not null check (status in ('active', 'paused', 'onboarding')),
  data   jsonb not null,
  primary key (org_id, id),
  foreign key (org_id, pod_id) references public.pods (org_id, id)
);

-- Which processes a brand runs, with its minimum staffing rule.
create table if not exists public.brand_processes (
  org_id     uuid not null,
  brand_id   text not null,
  process_id text not null,
  min_staff  integer not null check (min_staff >= 0),
  primary key (org_id, brand_id, process_id),
  foreign key (org_id, brand_id) references public.brands (org_id, id) on delete cascade,
  foreign key (org_id, process_id) references public.processes (org_id, id)
);

create table if not exists public.employees (
  org_id uuid not null references public.organisations (id) on delete cascade,
  id     text not null,
  name   text not null,
  email  text not null,
  pod_id text,
  status text not null check (status in ('active', 'on_leave', 'inactive')),
  data   jsonb not null,
  primary key (org_id, id),
  foreign key (org_id, pod_id) references public.pods (org_id, id)
);

-- Employee → brand process mapping. The foreign key to brand_processes
-- guarantees an employee is only mapped to processes the brand really runs.
create table if not exists public.employee_assignments (
  org_id      uuid not null,
  employee_id text not null,
  brand_id    text not null,
  process_id  text not null,
  primary key (org_id, employee_id, brand_id, process_id),
  foreign key (org_id, employee_id) references public.employees (org_id, id) on delete cascade,
  foreign key (org_id, brand_id, process_id) references public.brand_processes (org_id, brand_id, process_id) on delete cascade
);

create table if not exists public.leave_requests (
  org_id      uuid not null,
  id          text not null,
  employee_id text not null,
  type_id     text not null,
  status      text not null check (status in ('pending', 'approved', 'rejected')),
  start_date  date not null,
  end_date    date not null check (end_date >= start_date),
  data        jsonb not null,
  primary key (org_id, id),
  foreign key (org_id, employee_id) references public.employees (org_id, id) on delete cascade,
  foreign key (org_id, type_id) references public.leave_types (org_id, id)
);

create table if not exists public.roster_months (
  org_id   uuid not null references public.organisations (id) on delete cascade,
  month    text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  revision integer not null check (revision >= 1),
  saved_at timestamptz not null,
  saved_by text not null,
  primary key (org_id, month)
);

-- One entry per employee per day (the primary key makes duplicates impossible).
-- Brand / process are not foreign keys on purpose: a later brand change must not
-- delete history; the app's validation flags such entries as conflicts instead.
create table if not exists public.roster_entries (
  org_id      uuid not null,
  month       text not null,
  employee_id text not null,
  date        date not null,
  kind        text not null check (kind in ('shift', 'weekly_off', 'holiday')),
  brand_id    text,
  process_id  text,
  shift       text,
  data        jsonb not null,
  primary key (org_id, employee_id, date),
  foreign key (org_id, month) references public.roster_months (org_id, month) on delete cascade,
  foreign key (org_id, employee_id) references public.employees (org_id, id) on delete cascade,
  check (kind <> 'shift' or (brand_id is not null and process_id is not null)),
  check (to_char(date, 'YYYY-MM') = month)
);

-- Organisation-level documents without a relational shape (settings, roster drafts, pod activity log).
create table if not exists public.app_documents (
  org_id uuid not null references public.organisations (id) on delete cascade,
  key    text not null check (key in ('settings', 'roster_drafts', 'pod_activity')),
  data   jsonb not null,
  primary key (org_id, key)
);

create index if not exists employees_pod_idx on public.employees (org_id, pod_id);
create index if not exists brands_pod_idx on public.brands (org_id, pod_id);
create index if not exists leave_requests_employee_idx on public.leave_requests (org_id, employee_id, start_date);
create index if not exists roster_entries_month_idx on public.roster_entries (org_id, month);

/* ----------------------------- Row-level security ----------------------------- */

alter table public.organisations enable row level security;
alter table public.org_members enable row level security;

drop policy if exists organisations_read on public.organisations;
create policy organisations_read on public.organisations for select to authenticated using (public.rostrix_is_member(id));
drop policy if exists organisations_update on public.organisations;
create policy organisations_update on public.organisations for update to authenticated using (public.rostrix_can_edit(id)) with check (public.rostrix_can_edit(id));

drop policy if exists org_members_read on public.org_members;
create policy org_members_read on public.org_members for select to authenticated using (public.rostrix_is_member(org_id));
drop policy if exists org_members_owner_write on public.org_members;
create policy org_members_owner_write on public.org_members for all to authenticated
  using (public.rostrix_role(org_id) = 'owner') with check (public.rostrix_role(org_id) = 'owner');

revoke all on public.organisations, public.org_members from anon;
grant select, update on public.organisations to authenticated;
grant select, insert, update, delete on public.org_members to authenticated;

do $$
declare t text;
begin
  foreach t in array array['pods', 'processes', 'leave_types', 'brands', 'brand_processes', 'employees', 'employee_assignments',
                           'leave_requests', 'roster_months', 'roster_entries', 'app_documents']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.rostrix_is_member(org_id))', t || '_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_write', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.rostrix_can_edit(org_id)) with check (public.rostrix_can_edit(org_id))', t || '_write', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

/* ---------------------------------- RPCs ---------------------------------- */

-- The signed-in user's organisation (first membership) with their role.
create or replace function public.rostrix_my_organisation()
returns table (org_id uuid, name text, role text, data_revision bigint)
language sql stable security invoker set search_path = public as $$
  select o.id, o.name, m.role, o.data_revision
  from public.org_members m join public.organisations o on o.id = m.org_id
  where m.user_id = auth.uid()
  order by m.created_at
  limit 1
$$;

-- Creates an organisation with the caller as owner.
create or replace function public.rostrix_create_organisation(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'Sign in before creating an organisation.' using errcode = '42501'; end if;
  insert into public.organisations (name, created_by) values (trim(p_name), auth.uid()) returning id into v_org;
  insert into public.org_members (org_id, user_id, role) values (v_org, auth.uid(), 'owner');
  return v_org;
end $$;

-- Owners add an existing Supabase user (by email) to their organisation.
create or replace function public.rostrix_add_member(p_org uuid, p_email text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  if public.rostrix_role(p_org) is distinct from 'owner' then raise exception 'Only the organisation owner can add members.' using errcode = '42501'; end if;
  if p_role not in ('manager', 'viewer') then raise exception 'Role must be manager or viewer.'; end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email));
  if v_user is null then raise exception 'No user with email %', p_email; end if;
  insert into public.org_members (org_id, user_id, role) values (p_org, v_user, p_role)
  on conflict (org_id, user_id) do update set role = excluded.role;
end $$;

-- Everything the caller may read for one organisation, as one JSON document.
create or replace function public.rostrix_export_data(p_org uuid) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
begin
  if not public.rostrix_is_member(p_org) then raise exception 'Not a member of this organisation.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'revision',             (select data_revision from public.organisations where id = p_org),
    'pods',                 coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' order by t.id) from public.pods t where t.org_id = p_org), '[]'),
    'processes',            coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' order by t.id) from public.processes t where t.org_id = p_org), '[]'),
    'leave_types',          coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' order by t.id) from public.leave_types t where t.org_id = p_org), '[]'),
    'brands',               coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' order by t.id) from public.brands t where t.org_id = p_org), '[]'),
    'brand_processes',      coalesce((select jsonb_agg(to_jsonb(t) - 'org_id') from public.brand_processes t where t.org_id = p_org), '[]'),
    'employees',            coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' order by t.id) from public.employees t where t.org_id = p_org), '[]'),
    'employee_assignments', coalesce((select jsonb_agg(to_jsonb(t) - 'org_id') from public.employee_assignments t where t.org_id = p_org), '[]'),
    'leave_requests',       coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' order by t.id) from public.leave_requests t where t.org_id = p_org), '[]'),
    'roster_months',        coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' order by t.month) from public.roster_months t where t.org_id = p_org), '[]'),
    'roster_entries',       coalesce((select jsonb_agg(to_jsonb(t) - 'org_id' order by t.date, t.employee_id) from public.roster_entries t where t.org_id = p_org), '[]'),
    'app_documents',        coalesce((select jsonb_agg(to_jsonb(t) - 'org_id') from public.app_documents t where t.org_id = p_org), '[]')
  );
end $$;

-- Atomically replaces an organisation's workforce data. Runs as the caller, so
-- row-level security applies; refuses when the data changed since p_expected_revision.
create or replace function public.rostrix_replace_data(p_org uuid, p_expected_revision bigint, p_data jsonb) returns bigint
language plpgsql security invoker set search_path = public as $$
declare v_current bigint;
begin
  if not public.rostrix_can_edit(p_org) then
    raise exception 'Only owners and managers can change organisation data.' using errcode = '42501';
  end if;
  select data_revision into v_current from public.organisations where id = p_org for update;
  if v_current is distinct from p_expected_revision then
    raise exception 'Revision conflict: the data changed elsewhere (expected %, found %).', p_expected_revision, v_current using errcode = '40001';
  end if;

  delete from public.roster_entries where org_id = p_org;
  delete from public.roster_months where org_id = p_org;
  delete from public.leave_requests where org_id = p_org;
  delete from public.employee_assignments where org_id = p_org;
  delete from public.employees where org_id = p_org;
  delete from public.brand_processes where org_id = p_org;
  delete from public.brands where org_id = p_org;
  delete from public.leave_types where org_id = p_org;
  delete from public.processes where org_id = p_org;
  delete from public.pods where org_id = p_org;
  delete from public.app_documents where org_id = p_org;

  insert into public.pods (org_id, id, name, lead_id, data)
    select p_org, r.id, r.name, r.lead_id, r.data from jsonb_to_recordset(coalesce(p_data -> 'pods', '[]')) as r (id text, name text, lead_id text, data jsonb);
  insert into public.processes (org_id, id, name, status, data)
    select p_org, r.id, r.name, r.status, r.data from jsonb_to_recordset(coalesce(p_data -> 'processes', '[]')) as r (id text, name text, status text, data jsonb);
  insert into public.leave_types (org_id, id, code, name, active, data)
    select p_org, r.id, r.code, r.name, r.active, r.data from jsonb_to_recordset(coalesce(p_data -> 'leave_types', '[]')) as r (id text, code text, name text, active boolean, data jsonb);
  insert into public.brands (org_id, id, name, pod_id, status, data)
    select p_org, r.id, r.name, r.pod_id, r.status, r.data from jsonb_to_recordset(coalesce(p_data -> 'brands', '[]')) as r (id text, name text, pod_id text, status text, data jsonb);
  insert into public.brand_processes (org_id, brand_id, process_id, min_staff)
    select p_org, r.brand_id, r.process_id, r.min_staff from jsonb_to_recordset(coalesce(p_data -> 'brand_processes', '[]')) as r (brand_id text, process_id text, min_staff integer);
  insert into public.employees (org_id, id, name, email, pod_id, status, data)
    select p_org, r.id, r.name, r.email, r.pod_id, r.status, r.data from jsonb_to_recordset(coalesce(p_data -> 'employees', '[]')) as r (id text, name text, email text, pod_id text, status text, data jsonb);
  insert into public.employee_assignments (org_id, employee_id, brand_id, process_id)
    select p_org, r.employee_id, r.brand_id, r.process_id from jsonb_to_recordset(coalesce(p_data -> 'employee_assignments', '[]')) as r (employee_id text, brand_id text, process_id text);
  insert into public.leave_requests (org_id, id, employee_id, type_id, status, start_date, end_date, data)
    select p_org, r.id, r.employee_id, r.type_id, r.status, r.start_date, r.end_date, r.data
    from jsonb_to_recordset(coalesce(p_data -> 'leave_requests', '[]')) as r (id text, employee_id text, type_id text, status text, start_date date, end_date date, data jsonb);
  insert into public.roster_months (org_id, month, revision, saved_at, saved_by)
    select p_org, r.month, r.revision, r.saved_at, r.saved_by from jsonb_to_recordset(coalesce(p_data -> 'roster_months', '[]')) as r (month text, revision integer, saved_at timestamptz, saved_by text);
  insert into public.roster_entries (org_id, month, employee_id, date, kind, brand_id, process_id, shift, data)
    select p_org, r.month, r.employee_id, r.date, r.kind, r.brand_id, r.process_id, r.shift, r.data
    from jsonb_to_recordset(coalesce(p_data -> 'roster_entries', '[]')) as r (month text, employee_id text, date date, kind text, brand_id text, process_id text, shift text, data jsonb);
  insert into public.app_documents (org_id, key, data)
    select p_org, r.key, r.data from jsonb_to_recordset(coalesce(p_data -> 'app_documents', '[]')) as r (key text, data jsonb);

  update public.organisations set data_revision = v_current + 1, updated_at = now() where id = p_org;
  return v_current + 1;
end $$;

revoke all on function public.rostrix_role(uuid), public.rostrix_is_member(uuid), public.rostrix_can_edit(uuid),
  public.rostrix_my_organisation(), public.rostrix_create_organisation(text), public.rostrix_add_member(uuid, text, text),
  public.rostrix_export_data(uuid), public.rostrix_replace_data(uuid, bigint, jsonb) from public, anon;
grant execute on function public.rostrix_role(uuid), public.rostrix_is_member(uuid), public.rostrix_can_edit(uuid),
  public.rostrix_my_organisation(), public.rostrix_create_organisation(text), public.rostrix_add_member(uuid, text, text),
  public.rostrix_export_data(uuid), public.rostrix_replace_data(uuid, bigint, jsonb) to authenticated;

/* ------------------------- Organisation report history ------------------------- */

-- Report history becomes visible to everyone in the creator's organisation.
alter table public.report_history add column if not exists org_id uuid references public.organisations (id) on delete cascade;
create index if not exists report_history_org_created_idx on public.report_history (org_id, created_at desc);

drop policy if exists "report_history_select_own" on public.report_history;
drop policy if exists report_history_select on public.report_history;
create policy report_history_select on public.report_history for select to authenticated
  using (created_by = (select auth.uid()) or (org_id is not null and public.rostrix_is_member(org_id)));

drop policy if exists "report_history_insert_own" on public.report_history;
drop policy if exists report_history_insert on public.report_history;
create policy report_history_insert on public.report_history for insert to authenticated
  with check (created_by = (select auth.uid()) and (org_id is null or public.rostrix_is_member(org_id)));

-- Creators delete their own entries; owners and managers can tidy the organisation's history.
drop policy if exists "report_history_delete_own" on public.report_history;
drop policy if exists report_history_delete on public.report_history;
create policy report_history_delete on public.report_history for delete to authenticated
  using (created_by = (select auth.uid()) or (org_id is not null and public.rostrix_can_edit(org_id)));

-- =====================================================================
-- WorkLog — database schema
-- Run this once in Supabase → SQL Editor → New query → Run.
-- Safe to re-run: uses IF NOT EXISTS / OR REPLACE where possible.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Enums ----------------------------------------------------
do $$ begin
  create type task_status as enum ('todo', 'in_progress', 'review', 'blocked', 'done');
exception when duplicate_object then null; end $$;

do $$ begin
  create type task_priority as enum ('low', 'medium', 'high', 'urgent');
exception when duplicate_object then null; end $$;

-- ---------- Helpers --------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- Websites -------------------------------------------------
create table if not exists public.websites (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 200),
  url         text,
  client      text,
  platform    text,            -- WordPress, Shopify, Next.js ...
  hosting     text,            -- RunCloud, Hostinger, Vercel ...
  status      text not null default 'active' check (status in ('active', 'maintenance', 'archived')),
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists websites_user_idx on public.websites(user_id, name);

-- ---------- Tasks ----------------------------------------------------
create table if not exists public.tasks (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  website_id         uuid references public.websites(id) on delete set null,
  title              text not null check (char_length(title) between 1 and 300),
  description        text,
  status             task_status not null default 'todo',
  priority           task_priority not null default 'medium',
  category           text,            -- Bug fix, New feature, Design, Audit ...
  source             text,            -- Job / Freelance / Personal or company name
  tags               text[] not null default '{}',
  started_at         timestamptz,
  due_date           date,
  completed_at       timestamptz,
  estimated_minutes  integer check (estimated_minutes is null or estimated_minutes >= 0),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists tasks_user_created_idx on public.tasks(user_id, created_at desc);
create index if not exists tasks_user_status_idx  on public.tasks(user_id, status);
create index if not exists tasks_website_idx      on public.tasks(website_id);

-- Auto-manage completed_at when status flips to / from 'done'
create or replace function public.tasks_completed_at()
returns trigger language plpgsql as $$
begin
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at = coalesce(new.completed_at, now());
  elsif new.status <> 'done' then
    new.completed_at = null;
  end if;
  return new;
end $$;

-- ---------- Time entries (time spent on a task) ----------------------
create table if not exists public.time_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  task_id     uuid not null references public.tasks(id) on delete cascade,
  work_date   date not null default current_date,
  minutes     integer not null check (minutes > 0 and minutes <= 1440),
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists time_entries_task_idx on public.time_entries(task_id);
create index if not exists time_entries_user_date_idx on public.time_entries(user_id, work_date desc);

-- ---------- Credentials (secret is AES-256-GCM encrypted by the app) --
create table if not exists public.credentials (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
  website_id         uuid not null references public.websites(id) on delete cascade,
  label              text not null,       -- "WP Admin", "RunCloud", "cPanel"...
  kind               text not null default 'admin',
  login_url          text,
  username           text,
  secret_ciphertext  text not null,       -- never stored in plain text
  notes              text,
  last_rotated_at    timestamptz not null default now(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists credentials_website_idx on public.credentials(website_id);

-- ---------- Credential shares (who you gave access to) ---------------
create table if not exists public.credential_shares (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  credential_id  uuid not null references public.credentials(id) on delete cascade,
  shared_with    text not null,     -- person's name
  contact        text,              -- email / phone / Slack handle
  channel        text,              -- Slack, WhatsApp, Email, In person ...
  purpose        text,
  shared_at      timestamptz not null default now(),
  revoked_at     timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists shares_credential_idx on public.credential_shares(credential_id);
create index if not exists shares_user_idx on public.credential_shares(user_id, shared_at desc);

-- ---------- Activity log (audit trail) -------------------------------
create table if not exists public.activity_log (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entity_type  text not null,   -- task | website | credential | share | time_entry
  entity_id    uuid,
  action       text not null,   -- created | updated | deleted | status_changed | revealed | shared | revoked ...
  summary      text not null,
  meta         jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists activity_user_idx on public.activity_log(user_id, created_at desc);

-- ---------- Triggers -------------------------------------------------
drop trigger if exists websites_updated_at on public.websites;
create trigger websites_updated_at before update on public.websites
  for each row execute function public.set_updated_at();

drop trigger if exists tasks_updated_at on public.tasks;
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();

drop trigger if exists tasks_completed on public.tasks;
create trigger tasks_completed before insert or update of status on public.tasks
  for each row execute function public.tasks_completed_at();

drop trigger if exists credentials_updated_at on public.credentials;
create trigger credentials_updated_at before update on public.credentials
  for each row execute function public.set_updated_at();

-- ---------- Row Level Security ---------------------------------------
-- Every row belongs to one user. Nobody (not even another logged-in user)
-- can read or write rows they don't own. Foreign keys are also checked
-- for ownership so you can't attach data to someone else's website/task.

alter table public.websites          enable row level security;
alter table public.tasks             enable row level security;
alter table public.time_entries      enable row level security;
alter table public.credentials       enable row level security;
alter table public.credential_shares enable row level security;
alter table public.activity_log      enable row level security;

drop policy if exists "own websites" on public.websites;
create policy "own websites" on public.websites
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own tasks" on public.tasks;
create policy "own tasks" on public.tasks
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (website_id is null or exists (
      select 1 from public.websites w where w.id = website_id and w.user_id = auth.uid()))
  );

drop policy if exists "own time entries" on public.time_entries;
create policy "own time entries" on public.time_entries
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid())
  );

drop policy if exists "own credentials" on public.credentials;
create policy "own credentials" on public.credentials
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.websites w where w.id = website_id and w.user_id = auth.uid())
  );

drop policy if exists "own shares" on public.credential_shares;
create policy "own shares" on public.credential_shares
  for all using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.credentials c where c.id = credential_id and c.user_id = auth.uid())
  );

-- Activity log is append-only from the app: read + insert, no update/delete.
drop policy if exists "read own activity" on public.activity_log;
create policy "read own activity" on public.activity_log
  for select using (user_id = auth.uid());

drop policy if exists "insert own activity" on public.activity_log;
create policy "insert own activity" on public.activity_log
  for insert with check (user_id = auth.uid());

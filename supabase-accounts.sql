-- Konton för Flugfiske. Kör efter supabase.sql: SQL Editor → New query → klistra in allt → Run.
-- Stäng först av Authentication → Sign In / Providers → Email → "Confirm email".

-- 1. Varje konto har en rad med sina framsteg (statistik, fångstlogg, upplåsta flugor och utrustning).
create table if not exists public.players (
  id         uuid primary key references auth.users on delete cascade,
  name       text not null check (char_length(name) between 1 and 24),
  key        text not null unique check (char_length(key) between 1 and 24),
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.players enable row level security;
drop policy if exists "egen rad läsa" on public.players;
drop policy if exists "egen rad skapa" on public.players;
drop policy if exists "egen rad ändra" on public.players;
create policy "egen rad läsa"  on public.players for select to authenticated using (id = auth.uid());
create policy "egen rad skapa" on public.players for insert to authenticated with check (id = auth.uid());
create policy "egen rad ändra" on public.players for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
grant select, insert, update on public.players to authenticated;

-- 2. Topplistan: bara inloggade kan lägga till, och bara under sitt eget namn.
alter table public.catches add column if not exists user_id uuid references auth.users on delete set null default auth.uid();

drop policy if exists "alla kan lägga till" on public.catches;
drop policy if exists "inloggade lägger till egna" on public.catches;
drop policy if exists "alla kan läsa" on public.catches;
create policy "alla kan läsa" on public.catches for select to anon, authenticated using (true);
create policy "inloggade lägger till egna" on public.catches for insert to authenticated
  with check (user_id = auth.uid() and name = (select p.name from public.players p where p.id = auth.uid()));

revoke insert on public.catches from anon;
grant select on public.catches to anon, authenticated;
grant insert on public.catches to authenticated;

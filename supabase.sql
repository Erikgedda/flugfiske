-- Gemensam topplista för Flugfiske. Klistra in allt i Supabase: SQL Editor → New query → Run.

create table if not exists public.catches (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  stretch    text not null check (char_length(stretch) between 1 and 40),
  name       text not null check (char_length(name) between 1 and 24),
  player     text not null check (char_length(player) between 1 and 24),
  species    text not null check (species in ('Öring', 'Harr', 'Sik', 'Regnbåge')),
  weight     numeric(5,2) not null check (weight > 0 and weight <= 5),
  fly        text not null check (char_length(fly) between 1 and 60)
);

create index if not exists catches_top on public.catches (stretch, weight desc);

-- Alla får läsa och lägga till fångster. Ingen kan ändra eller radera via webben.
alter table public.catches enable row level security;
drop policy if exists "alla kan läsa" on public.catches;
drop policy if exists "alla kan lägga till" on public.catches;
create policy "alla kan läsa" on public.catches for select to anon using (true);
create policy "alla kan lägga till" on public.catches for insert to anon with check (true);

grant select, insert on public.catches to anon;

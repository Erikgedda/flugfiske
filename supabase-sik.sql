-- Tillåt Sik på topplistan (Regnbåge får ligga kvar för gamla fångster).
-- SQL Editor → New query → klistra in → Run.
alter table public.catches drop constraint if exists catches_species_check;
alter table public.catches add constraint catches_species_check check (species in ('Öring', 'Harr', 'Sik', 'Regnbåge'));
create index if not exists catches_species_top on public.catches (stretch, species, weight desc);

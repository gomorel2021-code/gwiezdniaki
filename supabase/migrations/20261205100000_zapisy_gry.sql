-- =========================================================
-- Migracja 1: zapisy gry w chmurze
-- Jeden wiersz = jeden slot (1–3) jednego gracza.
-- Migracja to przepis na zmianę bazy. Raz dodanej migracji
-- się nie zmienia: kolejne zmiany to NOWE pliki w tym folderze.
-- =========================================================

create table public.zapisy (
  -- kto: id konta z wbudowanej tabeli auth.users (domyślnie zalogowany gracz)
  gracz_id   uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  -- który slot w grze (tak jak „Zapis 1 / 2 / 3” na ekranie tytułowym)
  slot       smallint    not null check (slot between 1 and 3),
  -- kilka pól „na wierzchu”, żeby dało się je łatwo oglądać i liczyć w SQL
  imie       text        not null check (char_length(imie) between 1 and 20),
  etap       smallint    not null default 0 check (etap between 0 and 100),
  -- cały stan gry (drużyna, plecak, zadania...) jako JSON — to samo, co dziś leży w localStorage
  dane       jsonb       not null check (pg_column_size(dane) < 200000),
  -- kiedy ostatnio zmieniono zapis (ustawia baza, nie przeglądarka)
  zmieniono  timestamptz not null default now(),
  primary key (gracz_id, slot)
);

comment on table public.zapisy is 'Zapisy gry Gwiezdniaki: maks. 3 sloty na gracza.';

-- ---------------------------------------------------------
-- Bezpieczeństwo: RLS (Row Level Security)
-- Przeglądarce NIE ufamy. Każdy może wysłać dowolne zapytanie,
-- więc to baza pilnuje, że gracz widzi i zmienia tylko SWOJE wiersze.
-- ---------------------------------------------------------
alter table public.zapisy enable row level security;

-- Niezalogowani (rola anon) nie mają do tej tabeli żadnego dostępu.
revoke all on table public.zapisy from anon;

create policy "Gracz widzi tylko swoje zapisy"
  on public.zapisy for select to authenticated
  using ((select auth.uid()) = gracz_id);

create policy "Gracz dodaje zapisy tylko na swoje konto"
  on public.zapisy for insert to authenticated
  with check ((select auth.uid()) = gracz_id);

create policy "Gracz zmienia tylko swoje zapisy"
  on public.zapisy for update to authenticated
  using ((select auth.uid()) = gracz_id)
  with check ((select auth.uid()) = gracz_id);

create policy "Gracz usuwa tylko swoje zapisy"
  on public.zapisy for delete to authenticated
  using ((select auth.uid()) = gracz_id);

-- ---------------------------------------------------------
-- Czas zmiany ustawia baza przy każdej aktualizacji
-- (dzięki temu przy zapisie lokalnym + w chmurze wiemy, który jest nowszy).
-- ---------------------------------------------------------
create function public.ustaw_czas_zmiany()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.zmieniono := now();
  return new;
end;
$$;

create trigger zapisy_czas_zmiany
  before update on public.zapisy
  for each row execute function public.ustaw_czas_zmiany();

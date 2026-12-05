-- =========================================================
-- Migracja 2: jawne uprawnienia do tabeli zapisy
-- W chmurze nowe tabele NIE dostają automatycznie dostępu przez API
-- (tak ustawiliśmy projekt — bezpieczniej). Dlatego mówimy wprost:
-- zalogowany gracz może czytać, dodawać, zmieniać i usuwać wiersze tej tabeli,
-- a KTÓRE wiersze — o tym decydują reguły RLS z migracji 1.
-- =========================================================
grant select, insert, update, delete on table public.zapisy to authenticated;
revoke all on table public.zapisy from anon;

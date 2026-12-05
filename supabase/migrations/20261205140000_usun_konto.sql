-- =========================================================
-- Migracja 3: gracz może sam usunąć swoje konto (prawo do usunięcia danych)
-- Usunięcie konta z auth.users kasuje też jego zapisy
-- (w tabeli zapisy jest „on delete cascade”).
-- „security definer” = funkcja działa z uprawnieniami właściciela (postgres),
-- ale usuwa WYŁĄCZNIE konto osoby, która ją wywołała (auth.uid()).
-- =========================================================
create function public.usun_moje_konto()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Najpierw się zaloguj';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

comment on function public.usun_moje_konto() is 'Usuwa konto zalogowanego gracza razem z jego zapisami.';

revoke execute on function public.usun_moje_konto() from public, anon;
grant execute on function public.usun_moje_konto() to authenticated;

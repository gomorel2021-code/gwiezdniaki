# Baza danych Gwiezdniaków — przewodnik dla Jana

Gra ma (na razie tylko na Twoim komputerze) prawdziwą bazę danych: **Supabase**,
czyli PostgreSQL + logowanie graczy + gotowe API. Cała baza działa w **Dockerze**.

## Co to jest Docker?

Docker uruchamia programy w **kontenerach** — małych, zamkniętych „pudełkach”.
Supabase to kilkanaście takich pudełek: baza (Postgres), logowanie (Auth),
API (Kong/PostgREST), panel do oglądania bazy (Studio) i skrzynka na maile testowe (Mailpit).
Nie trzeba niczego z nich instalować osobno — wystarczy Docker Desktop.

Zobacz je: otwórz **Docker Desktop → Containers → gwiezdniaki**.

## Codzienne polecenia (w folderze `C:\Users\marci\dev\gwiezdniaki`)

| Polecenie | Co robi |
|---|---|
| `npm run db:start` | uruchamia bazę (Docker Desktop musi być włączony) |
| `npm run db:stop` | wyłącza bazę (dane zostają) |
| `npm run db:reset` | kasuje lokalną bazę i buduje ją od nowa z migracji + `seed.sql` |
| `npm run test:db` | sprawdza, czy zapisy działają i czy gracze nie podglądają się nawzajem |
| `npx supabase status` | pokazuje adresy i klucze lokalnej bazy |

## Gdzie co jest

- **Studio** (panel bazy): http://127.0.0.1:54323 → *Table Editor* → tabela `zapisy`
- **SQL Editor** w Studio — tu piszesz zapytania SQL
- **Mailpit** (maile wysłane przez lokalną bazę): http://127.0.0.1:54324
- `supabase/migrations/` — **migracje**: pliki SQL, które budują bazę. Każda zmiana bazy = nowy plik.
- `supabase/seed.sql` — przykładowe dane do ćwiczeń
- `tests/db.mjs` — test bazy

## Tabela `zapisy`

| kolumna | co to |
|---|---|
| `gracz_id` | kto (konto gracza) |
| `slot` | Zapis 1, 2 albo 3 |
| `imie` | imię postaci w grze |
| `etap` | numer zadania (0–25) |
| `dane` | cały stan gry jako JSON |
| `zmieniono` | kiedy ostatnio zapisano (ustawia baza) |

## Najważniejsza lekcja: RLS

Przeglądarka gracza może wysłać do bazy **dowolne** zapytanie — także złośliwe.
Dlatego to **baza** pilnuje zasad: włączone RLS (Row Level Security) i reguły
„gracz widzi i zmienia tylko swoje wiersze”. Test `npm run test:db` to sprawdza:
Bartek próbuje podejrzeć, zmienić i usunąć zapis Ali — i nie może.

Sprawdziliśmy to też odwrotnie: gdy na chwilę wyłączyliśmy RLS, test od razu
pokazał ❌ przy prawie wszystkim. Dobry test musi umieć coś złapać!

## Ćwiczenia

1. Uruchom `npm run test:db`, potem otwórz Studio → `zapisy`. Kto tam jest?
2. W SQL Editor: `select imie, etap, zmieniono from zapisy order by zmieniono desc;`
3. Ile Gwiezdniaków ma każdy gracz w drużynie?
   `select imie, jsonb_array_length(dane->'party') as druzyna from zapisy;`
4. Zajrzyj do *Authentication → Users* — to konta z testu.
5. Trudniejsze: napisz nową migrację (`npx supabase migration new ranking`),
   która dodaje tabelę z rankingiem. Pamiętaj o RLS! Potem `npm run db:reset`.

## Co dalej (plan)

1. ✅ Baza lokalnie w Dockerze + tabela zapisów + RLS + test
2. ✅ GitHub Actions uruchamia bazę w Dockerze i `test:db` przy każdej zmianie —
   gra trafia pod link tylko wtedy, gdy testy gry I bazy są zielone
   (zakładka *Actions* na GitHubie)
3. Gra dostaje logowanie i zapis w chmurze (lokalnie + chmura, nowszy wygrywa)
4. Projekt Supabase w chmurze (region UE) — dopiero gdy wszystko działa lokalnie
5. Przed kontami kolegów: wiadomość do rodziców i strona prywatności

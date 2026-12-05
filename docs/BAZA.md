# Baza danych Gwiezdniaków — przewodnik dla Jana

Gra ma prawdziwą bazę danych: **Supabase**, czyli PostgreSQL + logowanie graczy + gotowe API.
Na Twoim komputerze cała baza działa w **Dockerze**, a gracze korzystają z kopii w chmurze.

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

## Logowanie w grze

**Konto jest obowiązkowe.** Bez zalogowania ekran tytułowy pokazuje tylko
„🔑 Zaloguj się” i „✨ Załóż konto” — zapisów nie widać (funkcja `loginGate` w `index.html`).

Wybór bazy przez adres:

| adres | baza |
|---|---|
| zwykły link | chmura (domyślnie) |
| `?baza=lokalna` | baza w Dockerze (gra to zapamięta) |
| `?baza=chmura` | powrót do chmury |
| `?baza=wylacz` | tryb testowy bez bazy i bez konta — tylko dla testów i programistów |

Żeby zagrać z lokalną bazą:

1. `npm run db:start` (Docker Desktop musi być włączony)
2. `npm run graj` i otwórz w przeglądarce adres, który pokaże:
   http://127.0.0.1:8080/?baza=lokalna
   (gra zapamięta wybór bazy; `?baza=wylacz` go wyłącza).
3. Na ekranie tytułowym pojawi się **👤 Zaloguj się albo załóż konto**.

Jak to działa:

- **Konto = nick + hasło, bez e-maila.** W bazie nick jest zapisany jako
  `nick@gracze.gwiezdniaki.invalid` (domena `.invalid` z definicji nie istnieje),
  bo Supabase wymaga adresu w polu e-mail. Dzięki temu nie zbieramy maili dzieci.
- Po zalogowaniu gra pokazuje **zapisy konta**. Jeśli na urządzeniu są stare zapisy
  z czasów gry bez konta, gra proponuje skopiowanie ich na konto.
- Gdy sesja wygaśnie, gra prosi o ponowne logowanie, ale zapisy zostają w miejscu
  tego gracza (`SES.dead`) — nie mieszają się z innymi.
- Każdy zapis gry idzie najpierw do przeglądarki, a po ~2 s do chmury
  (`POST /rest/v1/zapisy`). Bez internetu gra działa dalej i dośle zapis później.
- Na innym urządzeniu po zalogowaniu gra pobiera zapisy z chmury.
  Gdy zapis jest w obu miejscach, **wygrywa nowszy** (pole `upd` w danych gry).
- Kod tej części: w `index.html` szukaj `KONTO I ZAPIS W CHMURZE`.
  To zwykłe zapytania `fetch` do API Supabase — bez dodatkowych bibliotek.

Test: `npm run test:cloud` — dwie przeglądarki (dwa „urządzenia”) i jedno konto:
sprawdza, że bez logowania nie widać zapisów, zakłada konto, zapisuje grę, loguje się
na drugim urządzeniu, sprawdza złe hasło, wygasłą sesję i to, że nowszy zapis wygrywa.

## Baza w chmurze

- Projekt Supabase `gwiezdniaki`, region **eu-west-1 (Irlandia, UE)**, plan Free.
- Panel: https://supabase.com/dashboard/project/brhqsoownworvlbarrzy
- Gra jest pod jednym linkiem: https://gomorel2021-code.github.io/gwiezdniaki/ — i do gry trzeba
  się zalogować (konto obowiązkowe od v0.6).
- **Migracje wgrywa CI** (zadanie „Migracje bazy w chmurze”): nowy plik w
  `supabase/migrations` → `git push` → testy → `supabase db push --remote` → publikacja gry.
  Nigdy nie zmieniaj tabel ręcznie w panelu — tylko migracjami!
- Sekrety CI (Settings → Secrets and variables → Actions): `SUPABASE_ACCESS_TOKEN`,
  `SUPABASE_DB_PASSWORD`; zmienna `SUPABASE_PROJECT_REF`. Sekretów nie wklejamy nigdzie indziej.
- Testy na prawdziwej chmurze (zakładają konta testowe — potem usuń je w panelu: Authentication → Users):
  - `SUPABASE_URL=https://brhqsoownworvlbarrzy.supabase.co SUPABASE_KEY=<klucz publishable> node tests/db.mjs`
  - `BAZA=chmura node tests/cloud.mjs`
- Darmowy projekt usypia się po 7 dniach bez ruchu — wybudzasz go w panelu (dane zostają).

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
3. ✅ Gra ma logowanie (nick + hasło) i zapis w chmurze (lokalnie + chmura, nowszy wygrywa) — na razie z lokalną bazą
4. ✅ Projekt Supabase w chmurze (Irlandia, UE), migracje wgrywane przez CI
5. ✅ Strona prywatności, zgoda rodzica przy zakładaniu konta, usuwanie konta w grze
6. ✅ Jeden link, konto obowiązkowe
7. Dalej: test z kolegami, potem ranking i wymiany (sprawdzane przez serwer)

# Gwiezdniaki

Przygodowa gra w przeglądarce: ratujesz, uspokajasz i łapiesz Gwiezdniaki — stworzenia, które spadły z nieba.

**Zagraj:** https://gomorel2021-code.github.io/gwiezdniaki/

## Jak to działa

- Cała gra to jeden plik: `index.html`.
- Po każdym `git push` na gałąź `main` GitHub Actions uruchamia testy (`tests/smoke.mjs`), a jeśli przejdą — publikuje grę na GitHub Pages. Gdy testy nie przejdą, pod linkiem zostaje poprzednia, działająca wersja.
- Zapisy gry są w przeglądarce gracza (localStorage), osobno na każdym urządzeniu.

## Testy na własnym komputerze

```
npm install
npx playwright install chromium
npm test
```

## Baza danych

Lokalna baza Supabase w Dockerze, tabela zapisów i zabezpieczenia RLS — zobacz [docs/BAZA.md](docs/BAZA.md).

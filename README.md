# Gwiezdniaki

Przygodowa gra w przeglądarce: ratujesz, uspokajasz i łapiesz Gwiezdniaki — stworzenia, które spadły z nieba.

**Zagraj:** https://gomorel2021-code.github.io/gwiezdniaki/

## Co jest w grze (v0.7)

- 9 krain: Dżungla, Pustynia, Łąka, Bagno, Góry, Wulkan Żaru, Kryształowe Jaskinie, Wyspy Burz i Gwiezdne Ruiny (finał).
- 171 Gwiezdniaków w 57 liniach — każda ma trzy formy ewolucji.
- Poziom trenera (do 20): więcej miejsc w drużynie (3 → 6) i bonus do doświadczenia.
- Alchemia: jagody z krzaków → mikstury, toniki i eliksiry.
- Pomocnicy w każdej krainie: prezenty i nauka nowych ataków.
- Moce w terenie: ogień, woda (pływanie, studzenie lawy), natura, ziemia (kruszenie głazów), wiatr (mosty z obłoków).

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

// Test dymny gry: otwiera index.html w prawdziwej przeglądarce (Chromium)
// i sprawdza, czy gra się uruchamia, wszystko się rysuje, a mapy da się przejść.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(path.join(root, 'index.html'));

// 1. Składnia JavaScriptu (szybki błąd zamiast pustego ekranu)
const script = html.toString('utf8').match(/<script>([\s\S]*)<\/script>/)[1];
try { new Function(script); } catch (e) { console.error('❌ Błąd składni JavaScript:', e.message); process.exit(1); }
console.log('✔ Składnia JavaScript poprawna');

// 1b. Strona prywatności istnieje i nie ma niewypełnionych pól
const priv = await readFile(path.join(root, 'prywatnosc.html'), 'utf8').catch(() => '');
if (!priv || priv.includes('{{')) { console.error('❌ prywatnosc.html: brak pliku albo niewypełnione pola {{...}}'); process.exit(1); }
console.log('✔ Strona prywatności gotowa');

// 2. Mały serwer HTTP (localStorage nie działa na file://)
const server = createServer((req, res) => {
  if (req.url === '/' || req.url.startsWith('/?') || req.url.startsWith('/index.html')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); }
  else { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

let failed = false;
const check = (ok, msg, extra) => { console.log(`${ok ? '✔' : '❌'} ${msg}`); if (!ok) { failed = true; if (extra !== undefined) console.log('   ', JSON.stringify(extra)); } };

try {
  // Zwykły link: konto obowiązkowe — najpierw logowanie, zapisów jeszcze nie widać
  await page.goto(url);
  await page.waitForSelector('.menuSlots', { timeout: 15000 });
  const gate = await page.evaluate(() => [...document.querySelectorAll('.menuSlots .mi')].map(e => e.textContent));
  check(gate.length === 2 && gate.some(t => t.includes('Zaloguj się')) && gate.some(t => t.includes('Załóż konto')) && !gate.some(t => t.includes('Pusty')),
    'Bez konta: ekran logowania zamiast zapisów', gate);

  // Dalej tryb testowy bez bazy (?baza=wylacz) — sprawdzamy samą grę
  await page.goto(url + '?baza=wylacz');
  await page.waitForFunction(() => [...document.querySelectorAll('.menuSlots .mi')].some(e => e.textContent.includes('Pusty')), null, { timeout: 15000 });
  check(true, 'Tryb testowy: ekran tytułowy z wyborem zapisu');

  const r = await page.evaluate(() => {
    const out = { spriteErr: [], missing: [], maps: {}, drawErr: [] };
    // wszystkie stworzenia się rysują (także czyste wersje bossów)
    for (const k of DEX_ORDER) { try { sprite(k); sprite(k, true); } catch (e) { out.spriteErr.push(k + ': ' + e.message); } }
    // spójność danych
    for (const k in SPECIES) {
      const s = SPECIES[k];
      if (!EL[s.el]) out.missing.push(`${k}: żywioł ${s.el}`);
      for (const [, id] of s.learn) if (!MOVES[id]) out.missing.push(`${k}: atak ${id}`);
      if (s.evoMove && !MOVES[s.evoMove]) out.missing.push(`${k}: atak ewolucji ${s.evoMove}`);
      if (s.evo && !SPECIES[s.evo.to]) out.missing.push(`${k}: ewolucja w ${s.evo.to}`);
      if (!DEX_ORDER.includes(k)) out.missing.push(`${k}: brak w Gwiezdniku`);
    }
    for (const id in WILD) for (const h of ['n', 's']) for (const row of WILD[id][h]) if (!SPECIES[row[0]]) out.missing.push(`WILD ${id}: ${row[0]}`);
    for (const id in WATER) for (const row of WATER[id]) if (!SPECIES[row[0]]) out.missing.push(`WATER ${id}: ${row[0]}`);
    for (const k in BOSS) if (!SPECIES[k]) out.missing.push(`BOSS ${k}`);
    // każda postać / ranny / boss jest osiągalny, gdy wszystkie przeszkody są pokonane
    const gates = '~wGIg^zJZłoź';
    for (const id of OUT_MAPS) {
      const md = MAPS[id], seen = new Set([md.start.join(',')]), q = [md.start];
      const ok = t => PASS.includes(t) || gates.includes(t);
      while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const nx = x+dx, ny = y+dy, k = nx+','+ny; if (nx<0||ny<0||nx>=md.W||ny>=md.H||seen.has(k)||!ok(md.map[ny][nx])) continue; seen.add(k); q.push([nx,ny]); } }
      out.maps[id] = md.ents.filter(e => ![[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => seen.has((e.x+dx)+','+(e.y+dy)))).map(e => e.id);
    }
    // każda linia Gwiezdniaków ma trzy formy, każda postać ma wygląd, nauczyciele uczą istniejących ataków
    out.no3 = DEX_BASE.filter(k => { let n = 0, x = k; while (x) { n++; x = SPECIES[x].evo && SPECIES[x].evo.to; } return n < 3; });
    for (const id in MAPS) for (const e of MAPS[id].ents) if (e.kind === 'npc' && !LOOKS[e.look]) out.missing.push(`wygląd ${e.look}`);
    for (const l of Object.values(TUTOR)) for (const m of l) if (!MOVES[m]) out.missing.push(`TUTOR ${m}`);
    // każda mapa i każde tło walki da się narysować
    const prev = CUR;
    for (const id in MAPS) { try { useMap(id); placePlayer(MD.home.x, MD.home.y, MD.home.dir); drawWorld(); } catch (e) { out.drawErr.push(id + ': ' + e.message); } }
    useMap(prev);
    return out;
  });
  check(r.spriteErr.length === 0, `Rysowanie ${await page.evaluate(() => DEX_ORDER.length)} stworzeń`, r.spriteErr);
  check(r.missing.length === 0, 'Spójność danych (ataki, żywioły, ewolucje, tabele spotkań)', r.missing);
  for (const [id, bad] of Object.entries(r.maps)) check(bad.length === 0, `Mapa ${id}: wszystko osiągalne`, bad);
  check(r.drawErr.length === 0, 'Rysowanie wszystkich map', r.drawErr);
  check(r.no3.length === 0, 'Każdy Gwiezdniak ma trzecią formę', r.no3);

  // 3. Krótka rozgrywka: nowa gra w slocie 1 → wybór postaci → imię → świat
  await page.evaluate(() => { document.querySelector('.menuSlots .mi').click(); });
  await page.waitForFunction(() => document.querySelectorAll('.menuCards .mi').length === 2, null, { timeout: 5000 });
  await page.evaluate(() => document.querySelector('.menuCards .mi').click());
  await page.waitForSelector('.namePanel input', { timeout: 5000 });
  await page.fill('.namePanel input', 'Test');
  await page.keyboard.press('Enter');
  for (let i = 0; i < 60; i++) { if (await page.evaluate(() => state.mode === 'world' && !busy)) break; await page.keyboard.press('Space'); await page.waitForTimeout(250); }
  const st = await page.evaluate(() => ({ mode: state.mode, name: S.name, saved: !!localStorage.getItem('gwiezdniaki_slot_1') }));
  check(st.mode === 'world' && st.name === 'Test', 'Nowa gra startuje w dżungli', st);
  check(st.saved, 'Gra zapisuje się w przeglądarce', st);

  // 4. Nowe zasady: poziom trenera, startery w dziczy, siła bossów, alchemia
  const lg = await page.evaluate(() => { const o = {}; o.pm1 = partyMax(); const xp = S.tr.xp; S.tr.xp = trNeed(10); o.pm10 = partyMax(); S.tr.xp = xp;
    const st0 = S.starter, y0 = P.y; S.starter = 'pnaczek'; P.y = 30; o.s = wildTable().map(r => r[0]); P.y = 5; o.n = wildTable().map(r => r[0]); S.starter = st0; P.y = y0;
    const b = makeMon('zmrocznik', 10, { boss: true }), j = makeMon('zmrocznik', 10, { pure: true }); o.boss = [maxHp(b), stat(b, 'atk'), maxHp(j), stat(j, 'atk')];
    const jr = S.items.jr; S.items.jr = 3; o.can = canCraft(RECIPES[0]); S.items.jr = jr; return o; });
  check(lg.pm1 === 3 && lg.pm10 === 5, 'Poziom trenera: 3 miejsca w drużynie na start, 5 na poziomie 10', lg);
  check(lg.s.includes('kropelek') && !lg.s.includes('iskrzyk') && !lg.s.includes('pnaczek') && lg.n.includes('iskrzyk'), 'Startery: Kropelek w trawie przy Stacji, Iskrzyk za rzeką', lg);
  check(lg.boss[0] === lg.boss[2] && lg.boss[1] === lg.boss[3], 'Boss po dołączeniu jest tak samo silny jak w walce', lg.boss);
  check(lg.can, 'Alchemia: 3 Malinki wystarczą na Miksturę leczniczą', lg);

  check(errors.length === 0, 'Brak błędów w konsoli', errors);
} catch (e) {
  check(false, 'Test przerwany: ' + e.message);
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);

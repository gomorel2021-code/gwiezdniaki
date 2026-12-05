// Test konta i zapisu w chmurze: dwa „urządzenia” (dwie osobne przeglądarki), jedno konto.
// Wymaga działającej lokalnej bazy: `npx supabase start`, potem `npm run test:cloud`.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = await readFile(path.join(root, 'index.html'));
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/?baza=${process.env.BAZA || 'lokalna'}`; // BAZA=chmura — test na bazie w chmurze

let failed = false;
const check = (ok, msg, extra) => { console.log(`${ok ? '✔' : '❌'} ${msg}`); if (!ok) { failed = true; if (extra !== undefined) console.log('   ', JSON.stringify(extra)); } };
const nick = 'test_' + Date.now().toString(36), pass = 'haslo-testowe-123';
const browser = await chromium.launch();
const errors = [];

// pomocnicze: kliknij pozycję menu zawierającą tekst; przewijaj dialogi Spacją
async function open() {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url); await page.waitForSelector('.menuSlots'); return page;
}
const pick = (page, text) => page.evaluate(t => { const el = [...document.querySelectorAll('.menu .mi')].find(e => e.textContent.includes(t)); if (!el) return false; el.click(); return true; }, text);
async function waitPick(page, text, ms = 8000) { for (let t = 0; t < ms; t += 150) { if (await pick(page, text)) return true; await page.waitForTimeout(150); } return false; }
const cardTexts = page => page.evaluate(() => [...document.querySelectorAll('.menuSlots .mi')].map(e => e.textContent));
async function login(page, reg) {
  const t = await cardTexts(page);
  check(!t.some(x => x.includes('Pusty')) && t.some(x => x.includes('Załóż konto')), 'Bez logowania nie widać zapisów — jest tylko logowanie', t);
  check(await waitPick(page, reg ? 'Załóż konto' : 'Zaloguj się'), reg ? 'Wybór: załóż konto' : 'Wybór: zaloguj się');
  await page.waitForSelector('.loginPanel input.nick');
  await page.fill('.loginPanel .nick', nick); await page.fill('.loginPanel .pass', pass);
  if (reg) {
    await page.click('.loginPanel .ok');
    check(await page.evaluate(() => !SES && /zgodą rodzica/.test(document.querySelector('.loginPanel .lmsg').textContent)), 'Bez zgody rodzica konta nie da się założyć');
    await page.check('.loginPanel .zgoda');
  }
  await page.click('.loginPanel .ok');
}
const until = async (page, fn, ms = 10000) => { for (let t = 0; t < ms; t += 200) { if (await page.evaluate(fn)) return true; await page.waitForTimeout(200); } return false; };

try {
  // --- urządzenie 1: nowe konto, nowa gra, zapis ---
  const p1 = await open();
  await login(p1, true);
  check(await until(p1, () => SES && document.querySelector('.menuSlots')), 'Konto założone i gracz zalogowany');
  check(await waitPick(p1, 'Pusty'), 'Wybór pustego slotu');
  await p1.waitForFunction(() => document.querySelectorAll('.menuCards .mi').length === 2);
  await p1.evaluate(() => document.querySelector('.menuCards .mi').click());
  await p1.waitForSelector('.namePanel input'); await p1.fill('.namePanel input', 'Chmurka'); await p1.keyboard.press('Enter');
  for (let i = 0; i < 60 && !(await p1.evaluate(() => state.mode === 'world' && !busy)); i++) { await p1.keyboard.press('Space'); await p1.waitForTimeout(200); }
  const flushed = await p1.evaluate(async () => { S.items.herb = 42; save(); return await cloudFlush(); });
  check(flushed, 'Zapis wysłany do chmury');

  // --- urządzenie 2: czysta przeglądarka, logowanie tym samym kontem ---
  const p2 = await open();
  check(await p2.evaluate(() => !peekSlot(0)), 'Nowe urządzenie: na początku pusto');
  // najpierw złe hasło
  check(await waitPick(p2, 'Zaloguj się'), 'Urządzenie 2: ekran logowania');
  await p2.waitForSelector('.loginPanel input.nick');
  await p2.fill('.loginPanel .nick', nick); await p2.fill('.loginPanel .pass', 'zle-haslo'); await p2.click('.loginPanel .ok');
  check(await until(p2, () => /Zły nick albo hasło/.test(document.querySelector('#dlgText').textContent)), 'Złe hasło: komunikat „Zły nick albo hasło”');
  await p2.keyboard.press('Space');
  await p2.waitForSelector('.loginPanel input.nick');
  await p2.fill('.loginPanel .nick', nick); await p2.fill('.loginPanel .pass', pass); await p2.click('.loginPanel .ok');
  check(await until(p2, () => { const d = SES && peekSlot(0); return d && d.name === 'Chmurka' && d.items.herb === 42; }), 'Urządzenie 2 widzi zapis z urządzenia 1 (to samo konto)');

  // --- nowszy zapis wygrywa: zmiana na urządzeniu 2 trafia na urządzenie 1 ---
  await p2.evaluate(async () => { load(0); S.items.herb = 7; save(); await cloudFlush(); });
  await p1.evaluate(async () => { SLOT = null; await cloudSync(); });
  check(await p1.evaluate(() => peekSlot(0).items.herb === 7), 'Nowszy zapis z urządzenia 2 wygrywa na urządzeniu 1');

  // --- wygasła sesja: gra prosi o ponowne logowanie, ale zapis zostaje na koncie gracza ---
  const dead = await p2.evaluate(async () => { const uid = SES.uid; SES.exp = 0; SES.rt = 'zly-token'; const ok = await fresh();
    return { ok, dead: !!(SES && SES.dead), key: slotKey(0).includes(uid), logged: logged() }; });
  check(!dead.ok && dead.dead && dead.key && !dead.logged, 'Wygasła sesja: wymaga logowania, zapisy dalej pod kontem gracza', dead);

  // --- wylogowanie: zapisy konta znikają z ekranu, zapisy urządzenia zostają osobno ---
  await p2.evaluate(() => { setSes(null); });
  check(await p2.evaluate(() => !peekSlot(0)), 'Po wylogowaniu nie widać zapisów konta');

  // --- usunięcie konta z menu konta (urządzenie 1): znika konto, zapisy w chmurze i na urządzeniu ---
  await p1.keyboard.press('m');
  check(await waitPick(p1, 'Zmień gracza') && await waitPick(p1, 'Tak'), 'W grze: menu → Zmień gracza → ekran tytułowy');
  check(await waitPick(p1, 'synchronizuj, wyloguj'), 'Menu konta');
  check(await waitPick(p1, 'Usuń konto'), 'Opcja „Usuń konto”');
  check(await waitPick(p1, 'Tak, usuń na zawsze'), 'Potwierdzenie usunięcia');
  check(await until(p1, () => !SES && !Object.keys(localStorage).some(k => /_slot_/.test(k) && !/^gwiezdniaki_slot_/.test(k))), 'Konto wylogowane, zapisy konta usunięte z urządzenia');
  check(await until(p1, () => { const t = [...document.querySelectorAll('.menuSlots .mi')].map(e => e.textContent); return t.length === 2 && t.some(x => x.includes('Załóż konto')); }), 'Po usunięciu konta gra wraca do ekranu logowania');
  const relog = await p2.evaluate(async n => { try { await authReq('login', n, 'haslo-testowe-123'); return 'zalogowano'; } catch (e) { return authMsg(e); } }, nick);
  check(/Zły nick albo hasło/.test(relog), 'Na usunięte konto nie da się już zalogować', relog);

  check(errors.length === 0, 'Brak błędów JavaScript', errors);
} catch (e) {
  check(false, 'Test przerwany: ' + e.message);
} finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);

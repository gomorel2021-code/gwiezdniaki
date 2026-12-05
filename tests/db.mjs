// Test bazy: czy zapisy w chmurze działają i czy RLS pilnuje, że gracz widzi tylko swoje.
// Uruchom lokalną bazę (`npx supabase start`), a potem `npm run test:db`.
import { createClient } from '@supabase/supabase-js';
import { execSync } from 'node:child_process';

// Adres i klucz publiczny lokalnej bazy bierzemy z `supabase status`
let url = process.env.SUPABASE_URL, key = process.env.SUPABASE_KEY;
if (!url || !key) {
  const st = JSON.parse(execSync('npx supabase status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  url = st.API_URL; key = st.PUBLISHABLE_KEY || st.ANON_KEY;
}
if (!url || !key) { console.error('❌ Nie znam adresu lub klucza bazy. Czy działa `npx supabase start`?'); process.exit(1); }

let failed = false;
const check = (ok, msg, extra) => { console.log(`${ok ? '✔' : '❌'} ${msg}`); if (!ok) { failed = true; if (extra !== undefined) console.log('   ', extra); } };
const nowy = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const id = Date.now().toString(36);

// Dwóch graczy testowych: Ala i Bartek
const ala = nowy(), bartek = nowy(), gosc = nowy();
const a = await ala.auth.signUp({ email: `ala-${id}@test.local`, password: 'haslo-testowe-123' });
const b = await bartek.auth.signUp({ email: `bartek-${id}@test.local`, password: 'haslo-testowe-123' });
check(!a.error && !b.error, 'Rejestracja dwóch graczy', a.error?.message || b.error?.message);
const alaId = a.data.user?.id;

// Ala zapisuje grę w slocie 1
const stan = { quest: 3, party: [{ sp: 'iskrzyk', lvl: 9 }], items: { herb: 4 } };
let r = await ala.from('zapisy').insert({ slot: 1, imie: 'Ala', etap: 3, dane: stan }).select().single();
check(!r.error && r.data.gracz_id === alaId, 'Ala zapisuje grę (gracz_id ustawia baza)', r.error?.message);
const pierwszyCzas = r.data?.zmieniono;

r = await ala.from('zapisy').select('slot, imie, dane');
check(r.data?.length === 1 && r.data[0].dane.party[0].sp === 'iskrzyk', 'Ala wczytuje swój zapis', r.error?.message || r.data);

// RLS: Bartek nie widzi i nie zmieni cudzego zapisu
r = await bartek.from('zapisy').select('*');
check(r.data?.length === 0, 'Bartek NIE widzi zapisu Ali', r.data);
r = await bartek.from('zapisy').update({ imie: 'Haker' }).eq('gracz_id', alaId).select();
check(r.data?.length === 0, 'Bartek NIE może zmienić zapisu Ali', r.data);
r = await bartek.from('zapisy').delete().eq('gracz_id', alaId).select();
check(r.data?.length === 0, 'Bartek NIE może usunąć zapisu Ali', r.data);
r = await bartek.from('zapisy').insert({ gracz_id: alaId, slot: 2, imie: 'Podróbka', dane: {} });
check(!!r.error, 'Bartek NIE może dopisać zapisu na konto Ali', r.error?.message);

// Niezalogowany gość nie ma dostępu
r = await gosc.from('zapisy').select('*');
check(!!r.error || r.data?.length === 0, 'Gość bez konta nie widzi żadnych zapisów', r.data);

// Zasady w bazie: slot tylko 1–3
r = await ala.from('zapisy').insert({ slot: 4, imie: 'Ala', dane: {} });
check(!!r.error, 'Baza odrzuca slot 4 (dozwolone 1–3)', r.error?.message);

// Aktualizacja (upsert) i automatyczny czas zmiany
await new Promise(res => setTimeout(res, 50));
r = await ala.from('zapisy').upsert({ slot: 1, imie: 'Ala', etap: 4, dane: { ...stan, quest: 4 } }).select().single();
check(!r.error && r.data.etap === 4 && r.data.zmieniono > pierwszyCzas, 'Ala nadpisuje zapis, baza ustawia nowy czas zmiany', r.error?.message || r.data);

r = await ala.from('zapisy').select('*');
check(r.data?.length === 1, 'Ala nadal ma dokładnie 1 zapis', r.data?.length);

// Usuwanie konta: gość nie może, Bartek usuwa tylko SIEBIE, Ala usuwa siebie razem z zapisami
r = await gosc.rpc('usun_moje_konto');
check(!!r.error, 'Gość bez konta nie może wywołać usuwania konta', r.error?.message);
await bartek.from('zapisy').insert({ slot: 1, imie: 'Bartek', dane: {} });
r = await bartek.rpc('usun_moje_konto');
check(!r.error, 'Bartek usuwa swoje konto', r.error?.message);
r = await ala.from('zapisy').select('slot');
check(r.data?.length === 1, 'Zapis Ali nietknięty po usunięciu konta Bartka', r.data);
r = await nowy().auth.signInWithPassword({ email: `bartek-${id}@test.local`, password: 'haslo-testowe-123' });
check(!!r.error, 'Na usunięte konto Bartka nie da się już zalogować', r.error?.message);
r = await ala.rpc('usun_moje_konto');
check(!r.error, 'Ala usuwa swoje konto (sprzątanie po teście)', r.error?.message);

process.exit(failed ? 1 : 0);

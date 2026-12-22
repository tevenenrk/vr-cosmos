// Język aplikacji: polski (teksty w kodzie) albo angielski (tłumaczenia w en.js).
// Wybór: adres z ?lang=en / ?lang=pl, potem zapamiętany w przeglądarce, na końcu polski.
const STORE = 'vr-cosmos.lang';
function pick() {
  const q = new URLSearchParams(location.search).get('lang');
  let saved = null;
  try { if (q === 'en' || q === 'pl') localStorage.setItem(STORE, q); saved = localStorage.getItem(STORE); } catch (e) { /* pamięć zablokowana */ }
  return q === 'en' || q === 'pl' ? q : saved === 'en' ? 'en' : 'pl';
}
let lang = pick(), dict = null;
if (lang === 'en') {
  try { dict = (await import('./en.js')).default; } catch (e) { console.warn('[język] nie udało się wczytać en.js', e); lang = 'pl'; }
}
export const LANG = lang;
export const LOCALE = lang === 'en' ? 'en-US' : 'pl-PL';
export const DEC = lang === 'en' ? '.' : ',';          // przecinek dziesiętny

// $t('tekst') albo $t`tekst z ${liczbą}` -> tekst w wybranym języku
const cache = new WeakMap();
export function $t(s, ...v) {
  if (typeof s === 'string') return dict && Object.hasOwn(dict, s) ? dict[s] : s;
  let p = cache.get(s);
  if (!p) {
    const key = s.reduce((a, x, i) => a + `{${i - 1}}` + x);
    p = (dict && Object.hasOwn(dict, key) ? dict[key] : key).split(/\{(\d+)\}/);   // co drugi element to numer wartości
    cache.set(s, p);
  }
  let out = p[0];
  for (let i = 1; i < p.length; i += 2) out += v[+p[i]] + p[i + 1];
  return out;
}

// Zmiana języka: strona wczytuje się od nowa (wszystkie podpisy powstają przy starcie)
export function switchLang(to = lang === 'en' ? 'pl' : 'en') {
  try { localStorage.setItem(STORE, to); } catch (e) { /* zostaje sam adres */ }
  const u = new URL(location.href);
  u.searchParams.set('lang', to);
  location.replace(u);
}

// VERSION ANGLAISE (07/12/2026) — le jeu reste écrit en français ; en
// anglais, un traducteur d'interface réécrit les TEXTES DU DOM à la volée :
// - dictionnaire chargé au démarrage (GET /api/i18n/en), partagé par tous ;
// - texte inconnu → envoyé par lots (POST /api/i18n/en, Claude Haiku côté
//   serveur, traduit une seule fois pour tout le monde), affiché en français
//   le temps de la réponse ;
// - les nombres deviennent {0}, {1}… (« 3 élim. » et « 12 élim. » = une entrée) ;
// - jamais traduits : chat, pseudos, répliques des PNJ (déjà dans la langue
//   du joueur), champs de saisie — tout ce qui porte `data-noi18n`.
// Les textes dessinés sur canvas passent par `tr(texte)` (synchrone : la
// traduction connue, sinon l'original et une demande en fond).
// Langue : localStorage `lyon_lang`, sinon ?lang= (version Steam), sinon la
// langue du navigateur (fr… → français, le reste → anglais).

const LS = 'lyon_lang';
export const LANG = (() => {
  try {
    const saved = localStorage.getItem(LS);
    if (saved === 'fr' || saved === 'en') return saved;
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'fr' || q === 'en') return q;
  } catch { /* stockage indisponible */ }
  return /^fr\b/i.test(navigator.language || 'fr') ? 'fr' : 'en';
})();
export const EN = LANG === 'en';

export function setLang(lang) {
  try { localStorage.setItem(LS, lang); } catch { /* */ }
  location.reload();
}

const dict = new Map();
const pending = new Set();
let flushT = null;
const NUM = /\d+(?:[.,]\d+)?/g;

// « 3 élim. sur 12 » → clé « {0} élim. sur {1} » + valeurs
function keyOf(text) {
  const nums = [];
  const key = text.replace(NUM, (m) => `{${nums.push(m) - 1}}`);
  return { key, nums };
}
function fill(dst, nums) {
  return dst.replace(/\{(\d+)\}/g, (m, i) => nums[+i] ?? m);
}
const worthIt = (t) => /\p{L}{2}/u.test(t) && t.length <= 400;

// Traduction synchrone (canvas, bulles) : connue → anglais, sinon original
export function tr(text) {
  if (!EN || !text) return text;
  const s = String(text);
  const trimmed = s.trim();
  if (!worthIt(trimmed)) return s;
  const { key, nums } = keyOf(trimmed);
  const dst = dict.get(key);
  if (dst == null) { ask(key); return s; }
  return s.replace(trimmed, fill(dst, nums));
}

function ask(key) {
  if (pending.has(key) || dict.has(key)) return;
  pending.add(key);
  clearTimeout(flushT);
  flushT = setTimeout(flush, 350);
}
async function flush() {
  const batch = [...pending].slice(0, 40);
  if (!batch.length) return;
  try {
    const r = await fetch('/api/i18n/en', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texts: batch }),
    });
    const j = await r.json();
    for (const k of batch) pending.delete(k);
    let any = false;
    for (const [k, v] of Object.entries(j.dict ?? {})) { dict.set(k, v); any = true; }
    // texte sans traduction possible (IA coupée) : on n'insiste pas
    for (const k of batch) if (!dict.has(k)) dict.set(k, null);
    if (any) sweep(document.body);
  } catch {
    for (const k of batch) pending.delete(k);
  }
  if (pending.size) flushT = setTimeout(flush, 600);
}

// --- Réécriture du DOM ---------------------------------------------------------
const done = new WeakMap(); // nœud texte → valeur qu'on y a écrite
const SKIP = 'script,style,textarea,input,select,canvas,[data-noi18n],#chatfeed,.chatline';
const ATTRS = ['placeholder', 'title', 'aria-label'];

function translateText(node) {
  const v = node.nodeValue;
  if (!v || done.get(node) === v) return;
  const p = node.parentElement;
  if (!p || p.closest(SKIP)) return;
  const trimmed = v.trim();
  if (!worthIt(trimmed)) return;
  const { key, nums } = keyOf(trimmed);
  const dst = dict.get(key);
  if (dst === undefined) { ask(key); return; }
  if (dst === null) return;
  const out = v.replace(trimmed, fill(dst, nums));
  done.set(node, out);
  if (out !== v) node.nodeValue = out;
}
const doneAttr = new WeakMap(); // élément → { attribut: valeur écrite }
function translateAttrs(el) {
  if (!el.getAttribute || el.closest?.('[data-noi18n]')) return;
  const mine = doneAttr.get(el) ?? {};
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v || mine[a] === v) continue;
    const t = tr(v);
    if (t !== v) { mine[a] = t; doneAttr.set(el, mine); el.setAttribute(a, t); }
  }
}
function sweep(root) {
  if (!root) return;
  if (root.nodeType === 3) { translateText(root); return; }
  if (root.nodeType !== 1) return;
  translateAttrs(root);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n;
  while ((n = w.nextNode())) {
    if (n.nodeType === 3) translateText(n);
    else if (n.hasAttribute?.('placeholder') || n.hasAttribute?.('title') || n.hasAttribute?.('aria-label')) translateAttrs(n);
  }
}

export async function startI18n() {
  document.documentElement.lang = LANG;
  if (!EN) return;
  globalThis.__i18n = { dict, sweep, pending }; // (débogage)
  try {
    const r = await fetch('/api/i18n/en');
    const j = await r.json();
    for (const [k, v] of Object.entries(j.dict ?? {})) dict.set(k, v);
  } catch { /* hors ligne : on traduira au fil de l'eau */ }
  sweep(document.body);
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') translateText(m.target);
      else if (m.type === 'attributes') translateAttrs(m.target);
      else for (const n of m.addedNodes) sweep(n);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

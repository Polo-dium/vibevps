// CONTRATS DU JOUR DE L'ARÈNE (07/12/2026, demande de Polo) — trois objectifs
// tirés au sort chaque jour, LES MÊMES pour tous (graine = n° du jour UTC,
// aucun trafic réseau), suivis côté client (localStorage lyon_contrats).
// Ils complètent les « Défis du jour » du serveur (tag, PvP, arcade) : ici
// on vise une arme, des tirs à la tête, de la distance… Récompense : un
// contrat rempli compte GOLD_BONUS éliminations de plus vers l'or de son
// arme (celle du contrat, sinon l'arme principale de la classe) — l'or reste
// cosmétique et local, donc rien à protéger côté serveur.

export const GOLD_BONUS = 10;

const GUNS = ['ak', 'm4', 'm16', 'famas', 'mp5', 'pompe', 'kar98k', 'kar98ks', 'sniper', 'akimbo'];
const BLADES = new Set(['epee', 'dagues', 'lance', 'marteau', 'couteau', 'papillon', 'karambit', 'baton']);

// Modèles : `test(ev)` dit si l'élimination compte, `n` = objectif
// (ev : { wid, code, hs, far, air, multi, revenge })
const KINDS = [
  { k: 'arme', n: [8, 12], icon: '🔫', label: (c, nom) => `${c.n} élim. au ${nom(c.w)}`, test: (e, c) => e.wid === c.w },
  { k: 'tete', n: [4, 6], icon: '🎯', label: (c) => `${c.n} tirs à la tête`, test: (e) => e.hs },
  { k: 'loin', n: [2, 4], icon: '🔭', label: (c) => `${c.n} élim. à plus de 45 m`, test: (e) => e.far },
  { k: 'air', n: [3, 4], icon: '🦘', label: (c) => `${c.n} élim. en saut/glissade`, test: (e) => e.air },
  { k: 'lame', n: [3, 5], icon: '🗡️', label: (c) => `${c.n} élim. à l'arme blanche`, test: (e) => BLADES.has(e.wid) },
  { k: 'boom', n: [2, 3], icon: '💥', label: (c) => `${c.n} élim. grenade ou fût`, test: (e) => e.code === 100 || e.code === 102 },
  { k: 'multi', n: [1, 2], icon: '⚡', label: (c) => `${c.n} doublé${c.n > 1 ? 's' : ''} de gone`, test: (e) => e.multi === 2 },
  { k: 'venge', n: [2, 3], icon: '😤', label: (c) => `${c.n} vengeance${c.n > 1 ? 's' : ''}`, test: (e) => e.revenge },
];

const dayKey = () => Math.floor(Date.now() / 86400000);
function rng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Les trois contrats d'un jour : toujours un contrat d'arme, plus deux autres
export function contractsOf(day) {
  const r = rng(day + 977);
  for (let i = 0; i < 4; i++) r(); // (jours voisins = graines voisines : on mélange)
  const pick = (a) => a[Math.floor(r() * a.length)];
  const out = [];
  const arme = KINDS[0];
  out.push({ k: 'arme', w: pick(GUNS), n: arme.n[0] + Math.floor(r() * (arme.n[1] - arme.n[0] + 1)) });
  const rest = KINDS.slice(1);
  while (out.length < 3) {
    const kd = rest.splice(Math.floor(r() * rest.length), 1)[0];
    out.push({ k: kd.k, n: kd.n[0] + Math.floor(r() * (kd.n[1] - kd.n[0] + 1)) });
  }
  return out;
}

export function createContracts({ nom }) {
  const kind = (k) => KINDS.find((x) => x.k === k);
  let st = null;
  function load() {
    const day = dayKey();
    if (st?.day === day) return st;
    try { st = JSON.parse(localStorage.getItem('lyon_contrats') || 'null'); } catch { st = null; }
    if (!st || st.day !== day || !Array.isArray(st.p)) st = { day, p: [0, 0, 0] };
    st.list = contractsOf(day);
    return st;
  }
  const save = () => { try { localStorage.setItem('lyon_contrats', JSON.stringify({ day: st.day, p: st.p })); } catch { /* plein */ } };
  return {
    // [{ icon, label, n, p, done, w }]
    list() {
      const s = load();
      return s.list.map((c, i) => ({ ...c, icon: kind(c.k).icon, label: kind(c.k).label(c, nom), p: Math.min(c.n, s.p[i]), done: s.p[i] >= c.n }));
    },
    // une élimination : renvoie les contrats qui viennent d'être remplis
    record(ev) {
      const s = load();
      const done = [];
      s.list.forEach((c, i) => {
        if (s.p[i] >= c.n || !kind(c.k).test(ev, c)) return;
        s.p[i] += 1;
        if (s.p[i] >= c.n) done.push({ ...c, icon: kind(c.k).icon, label: kind(c.k).label(c, nom) });
      });
      save();
      return done;
    },
  };
}

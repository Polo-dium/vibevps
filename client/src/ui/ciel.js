// LYON VU DU CIEL (28/12/2026, demande de Polo : « on voit la map de haut, et on soit jeté dessus un peu à la
// Battlefield ») : la photo à plomb du Lyon DU JEU (tools/photo-ville.mjs), derrière l'accueil, le chargement et la carte
// d'arrivée — une seule image du début à la fin, dans laquelle on finit par tomber (ui/arrivee.js).
import './arrivee.css';

const q = new URLSearchParams(location.search), DEMI = 3500;
/** à Lyon, page visible, et rien dans l'adresse qui dise déjà où l'on va */
export const CIEL = !q.has('ville') && !['ami', 'coco', 'arrivee', 'tournage', 'banc', 'sarra', 'labo', 'noarrivee'].some((k) => q.has(k)) && q.get('cadre') !== 'attente' && (!navigator.webdriver || q.has('ciel'));
const mois = new Date().getMonth(), saison = q.get('saison') ?? (mois === 11 || mois < 2 ? 'hiver' : 'ete');

export function creerCiel() {
  if (!CIEL) return null;
  try { if (sessionStorage.getItem('lyon_voyage')) return null; } catch { /* rien */ } // (on revient d'un voyage : on a déjà un point d'arrivée)
  const el = document.createElement('div'); el.id = 'ciel'; el.innerHTML = '<div class="ciel-derive"><img alt="" draggable="false"></div>'; document.body.append(el); document.body.classList.add('au-ciel');
  const derive = el.firstChild, img = derive.firstChild; img.decoding = 'async';
  const V = { cx: 0, cz: 0, mpp: 7 }; let taille = 3072;
  const poser = () => { const k = (2 * DEMI) / V.mpp / taille; img.style.transform = `translate(${innerWidth / 2 + (-DEMI - V.cx) / V.mpp}px, ${innerHeight / 2 + (-DEMI - V.cz) / V.mpp}px) scale(${k})`; suivre?.(); };
  const couvrir = () => (2 * DEMI) / Math.max(innerWidth, innerHeight) * 0.93; let suivre = null, anim = 0;
  img.onload = () => { taille = img.naturalWidth; img.style.width = `${taille}px`; el.classList.add('la'); poser(); };
  img.onerror = () => el.classList.add('sans'); img.src = `/photo/lyon-${saison === 'hiver' ? 'hiver' : 'ete'}-v1.webp`;
  V.mpp = couvrir(); V.cz = 150; poser(); addEventListener('resize', poser);
  return {
    el, img, vue: V, DEMI, poser, couvrir, suivre: (f) => { suivre = f; },
    px: (x) => innerWidth / 2 + (x - V.cx) / V.mpp, py: (z) => innerHeight / 2 + (z - V.cz) / V.mpp,
    /** la lente dérive s'arrête en douceur */
    calmer() { const m = getComputedStyle(derive).transform; derive.style.animation = 'none'; derive.style.transform = m; void derive.offsetWidth; derive.style.transition = 'transform 1s ease'; derive.style.transform = 'none'; },
    vers(b, ms = 700) { const a = { ...V }, t0 = performance.now(), moi = ++anim; return new Promise((ok) => { const pas = () => { if (moi !== anim) return ok(false); const u = Math.min(1, (performance.now() - t0) / ms), k = u * u * (3 - 2 * u); V.mpp = a.mpp * (b.mpp / a.mpp) ** k; const kk = Math.abs(b.mpp / a.mpp - 1) < 0.02 ? k : (V.mpp - a.mpp) / (b.mpp - a.mpp); V.cx = a.cx + (b.cx - a.cx) * kk; V.cz = a.cz + (b.cz - a.cz) * kk; poser(); if (u < 1) requestAnimationFrame(pas); else ok(true); }; pas(); }); },
    /** même mouvement, tenu par le navigateur (transition CSS) : il continue même quand le jeu fige une image */
    glisser(b, ms, courbe = 'ease-in-out') { anim++; Object.assign(V, b); img.style.transition = `transform ${ms}ms ${courbe}`; void img.offsetWidth; poser(); return new Promise((r) => setTimeout(r, ms)); },
    /** la photo reste exactement où elle en est, puis on la pose à la main */
    tenir() { anim++; img.style.transition = 'none'; },
    arreter() { anim++; },
    oter() { anim++; removeEventListener('resize', poser); el.remove(); document.body.classList.remove('au-ciel'); img.src = ''; },
  };
}

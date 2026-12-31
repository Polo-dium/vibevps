import { volEnCours, vueNuages } from './vueNuages.js';
import { initialiserRaccord, vueTunnel } from '../world/raccordAlpes.js';

// Écran persistant pendant les téléchargements et la construction de la ville.
const TIPS = [
  'F sort la bombe de peinture · G pose ton tag',
  'M ouvre la carte · les lieux se révèlent en explorant',
  'Sur mobile, touche le décor et utilise les boutons d’action',
];

// Montagne (?ville=chamonix | route) : « CHAMONIX VIBE », le Mont Blanc au
// lieu des toits de Lyon, des skieurs et une voile de parapente, et des
// astuces de montagne — sinon on croyait être revenu sur Lyon (Polo, 18/12/2026)
const VILLE = new URLSearchParams(location.search).get('ville');
const OR = VILLE === 'montsdor'; // les Monts d'Or : mêmes cartes, autres mots
const FORET = VILLE === 'foret'; // le val des Veilleurs
const MONTAGNE = FORET || VILLE === 'chamonix' || VILLE === 'route' || VILLE === 'ciel' || OR;
const TIPS_MONTAGNE = FORET ? [
  'Un Veilleur qui charge ne juge qu’une chose : est-ce que tu bouges ?',
  'Dans l’eau, le regard mène : vise le fond et avance pour plonger',
  'Les Oreilles-de-lune soignent. Approche-toi doucement',
  'Les colonnes de lumière verte portent jusqu’aux jardins suspendus',
  'La forêt n’est sur aucune carte',
] : OR ? [
  'E pour prendre ta machine · franchis la ligne : le chrono part',
  'Retour arrière (ou ↩) : reprendre au départ',
  'Le panneau près de la grille : choisir une voiture ou une moto',
  'En bas de la montée : le château de la Barollière',
  'Après l’arrivée, la route des crêtes file vers le Mont Thou',
] : VILLE === 'route' ? [
  'E pour monter dans ta voiture · franchis la ligne : le chrono part',
  'Retour arrière (ou ↩) : reprendre au départ',
  '🔭 jumelles : vise un sommet pour connaître son nom',
  'À l’arrivée : continue jusqu’à Chamonix, au pied du Mont Blanc',
] : [
  'K : skis puis snowboard · Y : parapente (face à la pente)',
  'À ski, SAUT maintenu = plus haut · en l’air Z/S salto, Q/D cork',
  'E en gare : téléphériques, télécabines et télésièges',
  'Chaque descente compte ses points : figures, vitesse, dénivelé',
  '🔭 jumelles : vise un sommet · ⛰️ : points de départ',
  'Le train de la gare ramène à Lyon (Part-Dieu)',
];
const MONT_BLANC_SVG = `<svg viewBox="0 0 520 120" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="ld-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#173a5e"/><stop offset="1" stop-color="#f6b26b"/></linearGradient></defs>
  <rect width="520" height="120" fill="url(#ld-sky)" opacity=".35"/>
  <circle cx="430" cy="30" r="14" fill="#ffd27a"/>
  <path d="M0 120 L60 74 L95 90 L150 46 L185 62 L235 18 L262 30 L300 22 L330 44 L370 34 L420 70 L470 58 L520 84 L520 120 Z" fill="#26384c"/>
  <path d="M150 46 L170 56 L160 60 L185 62 L196 52 M235 18 L262 30 L300 22 L318 34 L296 34 L280 44 L262 38 L248 46 L238 34 Z" fill="#eef4fb"/>
  <path d="M0 120 L80 96 L160 110 L250 88 L340 104 L430 92 L520 108 L520 120 Z" fill="#dfe9f4"/>
  <path d="M235 18 L262 30 L300 22" stroke="#fff" stroke-width="2" fill="none"/>
  <g class="ld-skieur"><circle cx="0" cy="0" r="2.6" fill="#e8432a"/><path d="M-6 3 L6 4" stroke="#222" stroke-width="1.4"/></g>
  <g class="ld-voile"><path d="M-12 0 Q0 -7 12 0" stroke="#f2c230" stroke-width="3.5" fill="none"/><path d="M-11 0 L0 11 L11 0" stroke="#333" stroke-width=".5" fill="none"/><circle cx="0" cy="12" r="1.6" fill="#222"/></g>
</svg>`;

const MONTS_DOR_SVG = `<svg viewBox="0 0 520 120" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="ld-or" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3f63"/><stop offset="1" stop-color="#f4b45e"/></linearGradient></defs>
  <rect width="520" height="120" fill="url(#ld-or)" opacity=".45"/>
  <circle cx="404" cy="40" r="15" fill="#ffdc8c"/>
  <path d="M0 120 L0 84 Q70 56 140 66 Q210 30 290 44 Q350 34 410 62 Q470 64 520 80 L520 120 Z" fill="#4c4a35"/>
  <path d="M0 120 L0 100 Q90 78 190 92 Q290 74 390 92 Q460 88 520 98 L520 120 Z" fill="#6d6434"/>
  <g fill="#e2b768"><rect x="196" y="66" width="46" height="26"/><rect x="190" y="56" width="13" height="36"/><rect x="235" y="56" width="13" height="36"/></g>
  <path d="M188 57 L196.500 47 L205 57 Z M233 57 L241.500 47 L250 57 Z M203 67 L219 59 L235 67 Z" fill="#a4512f"/>
  <path d="M250 120 Q300 108 268 98 Q236 90 286 84 Q330 78 304 68" stroke="#26262a" stroke-width="5" fill="none"/>
  <path d="M250 120 Q300 108 268 98 Q236 90 286 84 Q330 78 304 68" stroke="#fff" stroke-width=".7" stroke-dasharray="5 4" fill="none"/>
</svg>`;

const FORET_SVG = `<svg viewBox="0 0 520 120" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="ld-fo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#06131c"/><stop offset="1" stop-color="#2f6f78"/></linearGradient></defs>
  <rect width="520" height="120" fill="url(#ld-fo)"/><circle cx="262" cy="34" r="15" fill="#02060a"/><ellipse cx="262" cy="34" rx="44" ry="5" fill="none" stroke="#ffb066" stroke-width="3"/>
  <path d="M0 120 V64 Q20 30 46 66 Q62 20 92 60 Q120 38 140 78 Q176 52 196 92 L330 92 Q352 44 384 74 Q404 24 436 58 Q470 32 488 62 Q506 44 520 60 V120 Z" fill="#123036"/>
  <path d="M0 120 Q130 90 262 104 Q400 88 520 108 V120 Z" fill="#8defff" opacity=".35"/>
  <g fill="#ff9a2e"><circle cx="112" cy="82" r="2"/><circle cx="120" cy="82" r="2"/><circle cx="404" cy="80" r="2"/><circle cx="412" cy="80" r="2"/></g>
</svg>`;

export function createLoadingScreen() {
  const overlay = document.createElement('div');
  overlay.className = 'loading-screen' + (MONTAGNE ? ' montagne' : '');
  overlay.setAttribute('role', 'status');
  overlay.setAttribute('aria-live', 'polite');
  const tips = MONTAGNE ? TIPS_MONTAGNE : TIPS;
  overlay.innerHTML = MONTAGNE ? `
    <div class="loading-card">
      <div class="loading-kicker">${FORET ? 'COUZON · DERRIÈRE LA FLEUR DE ZÉPHYRIN' : OR ? 'AU-DESSUS DE LYON · PIERRE DORÉE ET VIRAGES' : VILLE === 'route' ? 'LYON → MONT BLANC · LA ROUTE DES ALPES' : 'AU PIED DU MONT BLANC'}</div>
      <div class="loading-title">${FORET ? 'LE VAL DES <span>VEILLEURS</span>' : OR ? 'LES MONTS <span>D’OR</span>' : VILLE === 'route' ? 'ROUTE DES <span>ALPES</span>' : 'CHAMONIX <span>VIBE</span>'}</div>
      <div class="loading-mont">${FORET ? FORET_SVG : OR ? MONTS_DOR_SVG : MONT_BLANC_SVG}</div>
      <p id="loading-status">${FORET ? 'On écarte les fougères…' : OR ? 'On chauffe les pneus…' : VILLE === 'route' ? 'On trace la route…' : 'On chausse les skis…'}</p>
      <div class="loading-track"><div id="loading-progress"></div></div>
      <p id="loading-tip" class="loading-tip">ASTUCE · ${tips[0]}</p>
    </div>` : `
    <div class="loading-card">
      <div class="loading-title">VIBE <span>LYON</span></div>
      <p id="loading-status">Préparation de Bellecour…</p>
      <div class="loading-track"><div id="loading-progress"></div></div>
      <p id="loading-tip" class="loading-tip">ASTUCE · ${TIPS[0]}</p>
    </div>`;
  const vol = volEnCours(), trajet = initialiserRaccord();
  const carte = overlay.querySelector('.loading-card');
  let tunnel;
  const nuages = vol ? vueNuages(overlay, vol) : null; if (nuages) carte.style.display = 'none';
  if (trajet) {
    carte.style.display = 'none';
    tunnel = vueTunnel(overlay, trajet.ville);
  }
  function afficherCarte() {
    tunnel?.remove(); nuages?.remove();
    carte.style.removeProperty('display');
  }
  // En cas de chargement lent, rendre la progression à nouveau visible.
  const secours = trajet ? setTimeout(afficherCarte, 12000) : null;
  document.body.appendChild(overlay);

  const status = overlay.querySelector('#loading-status');
  const progress = overlay.querySelector('#loading-progress');
  const tip = overlay.querySelector('#loading-tip');
  let tipIndex = 0;
  let currentPercent = 0;
  const tipTimer = setInterval(() => {
    tipIndex = (tipIndex + 1) % tips.length;
    tip.textContent = `ASTUCE · ${tips[tipIndex]}`;
  }, 2800);

  function set(message, percent) {
    status.textContent = message;
    currentPercent = Math.max(currentPercent, Math.min(100, percent));
    progress.style.width = `${Math.max(4, currentPercent)}%`; nuages?.avance(currentPercent);
  }

  function done() {
    clearTimeout(secours);
    clearInterval(tipTimer);
    set(MONTAGNE ? (FORET ? 'Marche doucement.' : OR ? 'Bienvenue dans les Monts d’Or !' : VILLE === 'route' ? 'En voiture !' : 'Bienvenue à Chamonix !') : 'Bienvenue à Lyon !', 100);
    overlay.classList.add('is-done');
    setTimeout(() => { overlay.remove(); nuages?.remove(); }, 420);
  }

  function fail(message, retry = () => location.reload()) {
    clearInterval(tipTimer);
    clearTimeout(secours);
    afficherCarte();
    overlay.classList.add('has-error');
    status.textContent = message;
    tip.innerHTML = '<button id="loading-retry">RÉESSAYER</button>';
    tip.querySelector('#loading-retry').onclick = retry;
  }

  return { set, done, fail };
}

// Rend la main au navigateur SANS attendre une image (requestAnimationFrame
// ne vient jamais dans un onglet en arrière-plan) : saisies, réponse au
// « la page ne répond pas » ; toutes les ~200 ms, un vrai délai laisse aussi
// repeindre la barre de chargement.
let lastBreath = 0;
const ATTENTE = new URLSearchParams(location.search).get('cadre') === 'attente';
export function yieldTask() {
  // chargé caché derrière le monde où l'on roule (cadre.js) : chaque pause
  // laisse à celui-ci le temps de dessiner une image
  // (et davantage après un gros morceau : la moitié du temps passé à travailler, 60 ms au plus — on a trois minutes de vol devant soi)
  if (ATTENTE) { const t = performance.now(), pause = Math.min(60, Math.max(14, (t - lastBreath) * 0.5)); return new Promise((r) => setTimeout(() => { lastBreath = performance.now(); r(); }, pause)); }
  const now = performance.now();
  if (now - lastBreath > 200) {
    lastBreath = now;
    return new Promise((r) => setTimeout(r, 16));
  }
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  return new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
}

export function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

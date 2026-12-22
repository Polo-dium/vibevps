// Interface du mini-jeu coco.png (world/cocoPng.js) : objectif, sous-titres
// parlés, flèches du guide, faux plantage (JAMAIS un vrai message d'erreur :
// il doit se voir du premier coup d'œil que c'est une blague), diplôme, la
// légende et la vraie histoire.
import { state } from '../state.js';
import { audio } from '../audio.js';
import { ecrire } from '../world/cocoDecor.js';

const CSS = `
.coco-ui { position: fixed; inset: 0; pointer-events: none; z-index: 40; font-family: system-ui, sans-serif; color: #fff; }
.coco-but { position: absolute; top: max(10px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); max-width: min(560px, 62vw); padding: 8px 14px; border-radius: 10px; background: rgba(20, 24, 28, 0.86); border: 2px solid #d9a35b; font-weight: 700; font-size: 15px; text-align: center; }
.coco-but small { display: block; font-weight: 500; opacity: 0.8; font-size: 12.5px; margin-top: 2px; }
.coco-sous { position: absolute; left: 50%; bottom: 24%; transform: translateX(-50%); width: max-content; max-width: min(680px, 84vw); padding: 9px 16px; border-radius: 10px; background: rgba(10, 12, 14, 0.82); font-size: 18px; line-height: 1.35; text-align: center; }
.coco-sous b { color: #f0b765; } .coco-sous[hidden] { display: none; }
.coco-signe { position: absolute; left: 50%; top: 40%; width: 190px; height: 190px; margin: -95px 0 0 -95px; opacity: 0; transition: opacity 0.25s; }
.coco-signe.on { opacity: 1; transition: none; }
.coco-guide { position: absolute; left: 50%; bottom: calc(10px + env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; gap: 8px; pointer-events: auto; }
.coco-guide[hidden] { display: none; }
.coco-guide button, .coco-outils button { width: 58px; height: 58px; border-radius: 12px; border: 2px solid #fff; background: rgba(47, 158, 91, 0.92); color: #fff; font-size: 28px; font-weight: 900; cursor: pointer; touch-action: manipulation; }
.coco-guide button.stop { background: rgba(216, 55, 44, 0.94); }
.coco-outils { position: absolute; top: calc(10px + env(safe-area-inset-top)); left: calc(50% + min(290px, 32vw)); display: flex; gap: 6px; pointer-events: auto; }
.coco-outils button { width: auto; height: 38px; padding: 0 12px; font-size: 14px; background: rgba(20, 24, 28, 0.86); border: 1px solid #d9a35b; }
.coco-plante { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; background: rgba(40, 60, 90, 0.35); backdrop-filter: grayscale(1) contrast(1.15); font-family: system-ui, sans-serif; }
.coco-fen { width: min(430px, 86vw); background: #ece6d2; color: #2a2015; border: 3px solid #5a3a1c; border-radius: 6px; box-shadow: 9px 9px 0 rgba(60, 35, 12, 0.55); }
.coco-fen h3 { margin: 0; padding: 7px 12px; font-size: 14px; color: #fff; background: #8a5a2b; } .coco-fen .c { display: flex; gap: 14px; padding: 16px; align-items: center; font-size: 16px; line-height: 1.35; }
.coco-fen img { width: 84px; transform: rotate(180deg); }
.coco-fen .b { display: flex; justify-content: flex-end; gap: 8px; padding: 0 14px 14px; } .coco-fen .b span { border: 2px solid #5a3a1c; border-radius: 4px; padding: 3px 14px; font-weight: 700; font-size: 14px; }
.coco-page { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; background: rgba(12, 16, 18, 0.78); font-family: system-ui, sans-serif; }
.coco-feuille { width: min(760px, 94vw); max-height: 92vh; overflow-y: auto; touch-action: pan-y; box-sizing: border-box; padding: 18px 20px; border-radius: 12px; background: #fbf6e8; color: #2a2015; }
.coco-feuille h2 { margin: 0 0 8px; font-size: 22px; } .coco-feuille p { margin: 0 0 11px; font-size: 16px; line-height: 1.5; }
.coco-feuille canvas { width: 100%; max-height: 58vh; object-fit: contain; display: block; margin-bottom: 12px; }
.coco-feuille a { color: #7a4310; }
.coco-bts { display: flex; flex-wrap: wrap; gap: 8px; position: sticky; bottom: -18px; padding: 8px 0 4px; background: #fbf6e8; }
.coco-bts button { flex: 1 1 auto; min-height: 44px; padding: 0 14px; border: 0; border-radius: 8px; background: #5a3a1c; color: #fff; font: 700 15px system-ui, sans-serif; cursor: pointer; touch-action: manipulation; }
.coco-bts button.p { background: #2f7d4b; }
body.coco-on :is(#hud-quest, #hud-compass, #help, #crosshair, #hud-info, #hud-hp, #hud-xp, #hud-daily, #intro-mission, #hud-ammo, #survie-hud) { visibility: hidden !important; }
body.coco-on #toasts { display: none; }
body.coco-on :is(#tb-fire, #tb-aim, #tb-spray, #tb-stamp, #tb-emote, #tb-hold, #tb-nade, #tb-smoke, #tb-ping, #tb-swap, #tb-holster, #tb-crouch) { visibility: hidden; }
@media (max-height: 460px) { .coco-sous { bottom: 27%; font-size: 15px; } .coco-guide button { width: 50px; height: 50px; } .coco-but { font-size: 13px; padding: 5px 10px; } }`;

const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

// La légende (fausse, et drôle) puis les faits. Sources lues le 22/12/2026.
const LEGENDE = [
  'On raconte qu’au fin fond des fichiers de Team Fortress 2 dort une image de noix de coco.',
  'Personne ne saurait pourquoi elle est là. Mais si on la supprime, le jeu refuse de démarrer.',
  'Un développeur aurait laissé un mot à côté : il ignore qui l’a mise là, il ignore ce qu’elle fait, il a essayé de l’enlever, plus rien ne marchait. Alors la noix de coco est restée.',
  'Tous les gens qui ont déjà touché à du code y croient immédiatement. C’est ça le plus inquiétant.',
];
const VRAIE = [
  'La noix de coco existe vraiment : une texture nommée « coconut » se trouve bien dans les fichiers de Team Fortress 2, parmi les images d’effets.',
  'Le reste est faux. On peut la supprimer, et même effacer toutes les textures : le jeu tourne quand même, il devient seulement très laid.',
  'Le fameux commentaire de développeur ne vient pas de Valve. C’est une plaisanterie d’un internaute sur Reddit, recopiée ensuite comme si c’était une citation officielle.',
  'Si la blague a si bien marché, c’est qu’elle parle d’une chose vraie : dans beaucoup de logiciels, il y a un morceau que plus personne n’ose enlever. Ici, elle s’appelle Coco, et elle a un CDI.',
];
const SOURCES = [
  ['VERIFY (WTOL) — la noix de coco de Team Fortress 2', 'https://wtol.com/article/news/verify/no-coconut-picture-tf2-not-keeping-computer-game-running/536-6b1f2929-803d-4e96-8347-231cf0273420'],
  ['Dot Esports — coconut.jpg expliqué', 'https://dotesports.com/general/news/is-the-tf2-coconut-photo-real-explained'],
];

const VOIX = { Coco: { pitch: 1.7, rate: 1.05 }, Gardien: { pitch: 0.55, rate: 0.95 }, 'Le Stagiaire': { pitch: 1.25, rate: 1.2 } };

export function creerCocoUi({ surSigne, surSortir, surInviter }) {
  const style = el('style'); style.textContent = CSS;
  const racine = el('div', 'coco-ui');
  const but = el('div', 'coco-but'); const butT = el('span'); const butS = el('small'); but.append(butT, butS);
  const sous = el('div', 'coco-sous'); sous.hidden = true; const qui = el('b'); const dit = el('span'); sous.append(qui, dit);
  const signe = el('div', 'coco-signe');
  signe.innerHTML = '<svg viewBox="0 0 100 100"><g class="fl"><path d="M50 6 L92 52 L66 52 L66 94 L34 94 L34 52 L8 52 Z" fill="#35d07a" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></g><g class="st" style="display:none"><path d="M32 6 H68 L94 32 V68 L68 94 H32 L6 68 V32 Z" fill="#e2231a" stroke="#fff" stroke-width="5"/><text x="50" y="61" font-size="29" font-weight="900" text-anchor="middle" fill="#fff" font-family="system-ui">STOP</text></g></svg>';
  const guide = el('div', 'coco-guide'); guide.hidden = true;
  for (const [k, t] of [['gauche', '⬅'], ['avance', '⬆'], ['stop', '✋'], ['recule', '⬇'], ['droite', '➡']]) {
    const b = el('button', k === 'stop' ? 'stop' : '', t); b.title = k;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); surSigne(k); });
    guide.append(b);
  }
  const outils = el('div', 'coco-outils');
  const bInv = el('button', '', '🔗 Inviter'); bInv.onclick = (e) => { e.stopPropagation(); surInviter(); };
  const bSor = el('button', '', '🚪 Sortir'); bSor.onclick = (e) => { e.stopPropagation(); surSortir(); };
  outils.append(bInv, bSor);
  racine.append(but, sous, signe, guide, outils);
  document.head.append(style); document.body.append(racine); document.body.classList.add('coco-on');

  // --- Répliques : une à la fois, sous-titre + synthèse vocale ---
  let file = [], finDit = 0;
  function dire(lignes, { vider = false } = {}) {
    if (vider) { file = []; finDit = 0; try { speechSynthesis.cancel(); } catch { /* pas de voix */ } }
    file.push(...lignes);
  }
  function suivante(now) {
    if (now < finDit) return;
    const l = file.shift();
    if (!l) { sous.hidden = true; return; }
    const [nom, texte, silence = 0] = l;
    if (!nom) { sous.hidden = true; finDit = now + silence; return; }
    qui.textContent = `${nom} — `; dit.textContent = texte; sous.hidden = false;
    if (VOIX[nom]) audio.speak(texte, { ...VOIX[nom], volume: 0.9 });
    finDit = now + 1200 + texte.length * 58 + silence;
  }

  // --- Faux plantage ---
  const PLANTES = [
    ['Coco est tombée.', 'Le mardi est introuvable. Voulez-vous continuer sans mardi ?', 'Oui', 'Aussi'],
    ['coco.png a rencontré le sol.', 'Le sol va bien. Il est en CDI, lui aussi.', 'Ouf', 'Ah'],
    ['Une noix de coco a cessé de rouler.', 'Recherche d’une solution dans le bocal à trombones…', 'Patienter', 'Trombone'],
    ['Avez-vous essayé de la reposer', 'puis de la reprendre ?', 'Non', 'C’est mon métier'],
  ];
  let nPlante = 0;
  function planter() {
    const [t, x, a, b] = PLANTES[Math.min(nPlante, PLANTES.length - 1)];
    const duree = nPlante++ ? 1500 : 2700;
    const d = el('div', 'coco-plante'), f = el('div', 'coco-fen');
    const h3 = el('h3', '', '🥥 Service après-vente de la noix de coco'), c = el('div', 'c'), img = el('img'); img.src = '/coco.png'; img.alt = '';
    const p = el('div'); p.append(el('b', '', t), el('br'), x); c.append(img, p);
    const bs = el('div', 'b'); bs.append(el('span', '', a), el('span', '', b)); f.append(h3, c, bs); d.append(f); document.body.append(d);
    state.overlayOpen = true;
    audio.thud();
    setTimeout(() => { d.remove(); if (!page) state.overlayOpen = false; audio.neonPop(0.6); }, duree);
    return duree;
  }

  // --- Pages (diplôme, légende, vraie histoire) ---
  let page = null;
  function fermer() { page?.remove(); page = null; state.overlayOpen = false; }
  function ouvrir(remplir, boutons) {
    fermer();
    page = el('div', 'coco-page'); const f = el('div', 'coco-feuille'); remplir(f);
    const bs = el('div', 'coco-bts');
    for (const [t, action, p] of boutons) { const b = el('button', p ? 'p' : '', t); b.onclick = (e) => { e.stopPropagation(); action(); }; bs.append(b); }
    f.append(bs); page.append(f); document.body.append(page);
    state.overlayOpen = true; document.exitPointerLock?.();
  }
  const texte = (titre, lignes, sources) => (f) => {
    f.append(el('h2', '', titre)); for (const l of lignes) f.append(el('p', '', l));
    if (sources) { const p = el('p'); p.append('Pour vérifier : '); sources.forEach(([t, u], i) => { if (i) p.append(' · '); const a = el('a', '', t); a.href = u; a.target = '_blank'; a.rel = 'noopener'; p.append(a); }); f.append(p); }
  };
  function diplome({ noms, chutes, duree, solo, image }) {
    const cv = el('canvas'); cv.width = 1200; cv.height = 800; const g = cv.getContext('2d');
    g.fillStyle = '#fffaf0'; g.fillRect(0, 0, 1200, 800);
    g.strokeStyle = '#8a5a2b'; g.lineWidth = 14; g.strokeRect(24, 24, 1152, 752); g.lineWidth = 3; g.strokeRect(46, 46, 1108, 708);
    g.textAlign = 'center'; g.fillStyle = '#8a5a2b'; g.font = '700 26px Georgia, serif'; g.fillText('RÉPUBLIQUE DES GONES — LOCAL TECHNIQUE N° 7', 600, 104);
    g.fillStyle = '#2a2015'; g.font = '700 74px Georgia, serif'; g.fillText('Diplôme d’ingénieur', 600, 196); g.fillText('en fruits critiques', 600, 276);
    g.font = 'italic 28px Georgia, serif'; g.fillText('décerné à', 600, 338);
    g.fillStyle = '#a3331f'; ecrire(g, noms.join(solo ? '' : '  &  ') + (solo ? '  (et son Stagiaire)' : ''), 600, 400, 1040, 54, '800');
    g.fillStyle = '#2a2015'; g.font = '28px Georgia, serif';
    g.fillText('pour avoir déplacé coco.png sans redémarrer Lyon', 600, 462);
    const s = Math.round(duree / 1000), m = `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;
    g.fillText(`Durée : ${m}   —   Noix de coco lâchées : ${chutes}   —   Mardis perdus : ${Math.max(1, chutes)}`, 600, 508);
    if (image) g.drawImage(image, 500, 540, 200, 200);
    g.font = 'italic 24px Georgia, serif'; g.textAlign = 'left'; g.fillText('Le Gardien (il n’a rien vu)', 96, 700);
    g.textAlign = 'right'; g.fillText('Coco, déléguée du personnel', 1104, 700);
    g.lineWidth = 2; g.strokeStyle = '#2a2015'; g.beginPath(); g.moveTo(96, 664); g.bezierCurveTo(140, 610, 170, 700, 220, 640); g.bezierCurveTo(260, 610, 280, 690, 340, 646); g.moveTo(860, 650); g.bezierCurveTo(900, 690, 940, 600, 980, 652); g.lineTo(1100, 640); g.stroke();
    return cv;
  }
  function fin(o) {
    const cv = diplome(o);
    const accueil = () => ouvrir((f) => f.append(cv), [
      ['💾 Garder le diplôme', () => cv.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'diplome-coco.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }), true],
      ['🥥 La légende', () => ouvrir(texte('La légende de la noix de coco', LEGENDE), [['Et la vraie histoire ?', vraie, true], ['Retour', accueil]])],
      ['🔁 Rejouer', () => { fermer(); o.rejouer(); }], ['🚪 Rentrer à Lyon', () => { fermer(); surSortir(); }],
    ]);
    const vraie = () => ouvrir(texte('La vraie histoire', VRAIE, SOURCES), [['Retour au diplôme', accueil, true]]);
    accueil();
  }

  let tSigne = 0;
  return {
    but(t, s = '') { if (butT.textContent !== t) butT.textContent = t; if (butS.textContent !== s) butS.textContent = s; },
    dire, planter, fin, fermer,
    guide(on) { guide.hidden = !on; },
    inviter(on) { bInv.style.display = on ? '' : 'none'; },
    // angle : direction à l'écran (0 = devant soi, sens horaire) ; null = STOP
    signe(angle) {
      signe.querySelector('.fl').style.display = angle == null ? 'none' : ''; signe.querySelector('.st').style.display = angle == null ? '' : 'none';
      signe.querySelector('svg').style.transform = angle == null ? '' : `rotate(${angle}rad)`;
      signe.classList.add('on'); clearTimeout(tSigne); tSigne = setTimeout(() => signe.classList.remove('on'), 900);
    },
    maj: suivante,
    detruire() { fermer(); racine.remove(); style.remove(); document.body.classList.remove('coco-on'); try { speechSynthesis.cancel(); } catch { /* pas de voix */ } },
  };
}

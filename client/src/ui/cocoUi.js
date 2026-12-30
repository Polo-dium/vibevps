// Interface du mini-jeu coco.png (world/cocoPng.js) : objectif, sous-titres
// parlés, flèches du guide, faux plantage (JAMAIS un vrai message d'erreur :
// il doit se voir du premier coup d'œil que c'est une blague), diplôme, la
// légende et la vraie histoire.
import { state } from '../state.js';
import { audio } from '../audio.js';
import { ecrire, dessinerSymbole } from '../world/cocoDecor.js';
import { TEXTES } from '../../../shared/coco-textes.js';
import { SYMBOLES } from '../../../shared/coco-regles.js';

const CSS = `
.coco-ui { position: fixed; inset: 0; pointer-events: none; z-index: 40; font-family: system-ui, sans-serif; color: #fff; }
.coco-but { position: absolute; top: max(14px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); max-width: 66vw; font-weight: 600; font-size: 16px; text-align: center; text-shadow: 0 1px 2px #000, 0 0 10px rgba(0,0,0,0.7); opacity: 0; transition: opacity 0.6s; }
.coco-but.on { opacity: 1; } .coco-but small { display: block; font-weight: 400; opacity: 0.85; font-size: 13px; margin-top: 2px; }
.coco-sous { position: absolute; left: 50%; bottom: calc(7% + env(safe-area-inset-bottom)); transform: translateX(-50%); width: max-content; max-width: min(720px, 62vw); font: 500 21px/1.35 system-ui, sans-serif; text-align: center; text-wrap: balance; text-shadow: 0 0 3px #000, 0 1px 3px #000, 0 0 12px rgba(0,0,0,0.8); }
.coco-sous[hidden] { display: none; } .coco-sous.C { color: #ffe08a; } .coco-sous.S { color: #a9e4ff; }
.coco-signe { position: absolute; left: 50%; top: 36%; width: 84px; height: 84px; margin: -42px 0 0 -42px; opacity: 0; transition: opacity 0.35s; filter: drop-shadow(0 2px 5px rgba(0,0,0,0.6)); }
.coco-signe.on { opacity: 0.95; transition: none; }
.coco-guide { position: absolute; left: 50%; bottom: calc(23% + env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; gap: 10px; pointer-events: auto; }
.coco-guide[hidden] { display: none; }
.coco-guide button { width: 50px; height: 50px; padding: 0; border-radius: 50%; border: 1.5px solid rgba(255,255,255,0.75); background: rgba(0,0,0,0.28); color: #fff; font-size: 22px; cursor: pointer; touch-action: manipulation; }
.coco-guide button:active { background: rgba(255,255,255,0.4); }
.coco-guide canvas { width: 32px; height: 32px; display: block; margin: auto; } .coco-guide button.sym { background: rgba(255,246,226,0.88); border: 0; }
.coco-outils { position: absolute; top: calc(12px + env(safe-area-inset-top)); left: 14px; display: flex; gap: 14px; pointer-events: auto; }
.coco-outils button { padding: 6px 0; border: 0; background: none; color: #fff; opacity: 0.7; font: 500 14px system-ui, sans-serif; text-shadow: 0 1px 3px #000; cursor: pointer; touch-action: manipulation; }
.coco-vote { position: fixed; left: 50%; top: 30%; transform: translateX(-50%); z-index: 95; width: min(360px, 84vw); padding: 14px 16px; border: 3px solid #5a3a1c; border-radius: 8px; background: #ece6d2; color: #2a2015; font: 600 16px/1.35 system-ui, sans-serif; text-align: center; box-shadow: 8px 8px 0 rgba(60, 35, 12, 0.5); }
.coco-vote div { display: flex; gap: 8px; margin-top: 12px; } .coco-vote button { flex: 1; min-height: 44px; border: 2px solid #5a3a1c; border-radius: 6px; background: #fffaf0; color: #2a2015; font: 700 15px system-ui, sans-serif; cursor: pointer; touch-action: manipulation; }
.coco-page { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; background: rgba(12, 16, 18, 0.78); font-family: system-ui, sans-serif; }
.coco-feuille { width: min(760px, 94vw); max-height: 92vh; overflow-y: auto; touch-action: pan-y; box-sizing: border-box; padding: 18px 20px; border-radius: 12px; background: #fbf6e8; color: #2a2015; }
.coco-feuille h2 { margin: 0 0 8px; font-size: 22px; } .coco-feuille p { margin: 0 0 11px; font-size: 16px; line-height: 1.5; }
.coco-feuille canvas { width: 100%; max-height: 58vh; object-fit: contain; display: block; margin-bottom: 12px; }
.coco-feuille a { color: #7a4310; }
.coco-bts { display: flex; flex-wrap: wrap; gap: 8px; position: sticky; bottom: -18px; padding: 8px 0 4px; background: #fbf6e8; }
.coco-bts button { flex: 1 1 auto; min-height: 44px; padding: 0 14px; border: 0; border-radius: 8px; background: #5a3a1c; color: #fff; font: 700 15px system-ui, sans-serif; cursor: pointer; touch-action: manipulation; }
.coco-bts button.p { background: #2f7d4b; }
.coco-sang { position: absolute; inset: 0; opacity: 0; background: radial-gradient(ellipse at center, rgba(120,0,0,0) 38%, rgba(150,6,0,0.62) 78%, rgba(90,0,0,0.92) 100%); }
.coco-griffe { position: absolute; left: 50%; top: 46%; width: min(62vw, 90vh); height: min(62vw, 90vh); transform: translate(-50%, -50%); opacity: 0; } .coco-griffe.on { animation: coco-griffe 0.75s ease-out; }
@keyframes coco-griffe { 0% { opacity: 0; clip-path: inset(0 0 100% 0); } 14% { opacity: 1; clip-path: inset(0 0 0 0); } 45% { opacity: 0.9; } 100% { opacity: 0; clip-path: inset(0 0 0 0); } }
.coco-noir { position: absolute; inset: 0; background: #000; opacity: 0; transition: opacity 0.4s; } .coco-noir.on { opacity: 1; }
body.coco-on :is(#hud-quest, #hud-compass, #compass-caps, #help, #crosshair, #hud-info, #hud-hp, #hud-xp, #hud-daily, #intro-mission, #hud-ammo, #survie-hud) { visibility: hidden !important; }
body.coco-on #toasts { display: none; }
body.coco-negatif canvas { filter: invert(1) hue-rotate(35deg); }
body.coco-on :is(#tb-fire, #tb-aim, #tb-spray, #tb-stamp, #tb-emote, #tb-hold, #tb-nade, #tb-smoke, #tb-ping, #tb-swap, #tb-holster, #tb-crouch, #tb-bas) { visibility: hidden; }
@media (max-height: 460px) { .coco-sous { font-size: 17px; } .coco-guide button { width: 44px; height: 44px; } .coco-but { font-size: 14px; } }`;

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
// (l'article de WTOL renvoyait depuis l'Europe vers sa chaîne YouTube : retiré)
const SOURCES = [
  ['Dot Esports : l’image de noix de coco de Team Fortress 2, expliquée (en anglais)', 'https://dotesports.com/general/news/is-the-tf2-coconut-photo-real-explained'],
];


const REGISTRE = [
  '3 mars 1998. Pose d’une image provisoire, « coco.png », pour tester l’affichage. À retirer demain.',
  '4 mars 1998. Image retirée. Plus de feux rouges sur la rive gauche. Image remise.',
  '11 juin 2003. Un consultant demande à quoi elle sert, et à quoi je sers. Consultant raccompagné.',
  '2 septembre 2009. Coco obtient un CDI. Je n’ai toujours pas trouvé le mien.',
  '21 décembre 2026. Le socle chauffe. Prévoir deux opérateurs et un endroit froid. Le frigo dépend d’elle, il faudra trouver autre chose.',
  'Dans la marge, au crayon : « et si c’était nous, l’image de test ? » — Rayé. Puis réécrit.',
];
export function creerCocoUi({ surSigne, surSortir, surInviter, surRejouer }) {
  const style = el('style'); style.textContent = CSS;
  const racine = el('div', 'coco-ui');
  const but = el('div', 'coco-but'); const butT = el('span'); const butS = el('small'); but.append(butT, butS);
  const sous = el('div', 'coco-sous'); sous.hidden = true; const dit = el('span'); sous.append(dit);
  const signe = el('div', 'coco-signe');
  signe.innerHTML = '<svg viewBox="0 0 100 100"><g class="fl"><path d="M50 6 L92 52 L66 52 L66 94 L34 94 L34 52 L8 52 Z" fill="#fff" fill-opacity="0.92"/></g><g class="sy" style="display:none"><circle cx="50" cy="50" r="46" fill="#fff6e2" stroke="#5a3a1c" stroke-width="5"/><image x="17" y="17" width="66" height="66"/></g><g class="st" style="display:none"><path d="M32 6 H68 L94 32 V68 L68 94 H32 L6 68 V32 Z" fill="none" stroke="#fff" stroke-width="6"/><text x="50" y="61" font-size="29" font-weight="900" text-anchor="middle" fill="#fff" font-family="system-ui">STOP</text></g></svg>';
  const barreDe = (liste) => {
    const g = el('div', 'coco-guide'); g.hidden = true;
    for (const [k, contenu, cls, titre] of liste) {
      const b = el('button', cls); b.append(contenu); b.title = titre; b.setAttribute('aria-label', titre);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); surSigne(k); });
      g.append(b);
    }
    return g;
  };
  const dessins = SYMBOLES.map((_, k) => { const c = el('canvas'); c.width = c.height = 96; dessinerSymbole(c.getContext('2d'), k, 48, 48, 32, '#3a2412'); return c; });
  const urls = dessins.map((c) => c.toDataURL());
  const guide = barreDe([['gauche', '←', '', 'à gauche'], ['avance', '↑', '', 'tout droit'], ['stop', '■', '', 'stop'], ['recule', '↓', '', 'recule'], ['droite', '→', '', 'à droite']]);
  const syms = barreDe(SYMBOLES.map((k, i) => [k, dessins[i], 'sym', ['triangle', 'rond', 'vagues', 'croix'][i]]));
  const outils = el('div', 'coco-outils');
  const bInv = el('button', '', 'Inviter'); bInv.onclick = (e) => { e.stopPropagation(); surInviter(); };
  const bSor = el('button', '', 'Sortir'); bSor.onclick = (e) => { e.stopPropagation(); surSortir(); };
  const bRe = el('button', '', 'Recommencer'); bRe.onclick = (e) => { e.stopPropagation(); surRejouer(); };
  outils.append(bSor, bRe, bInv);
  const sang = el('div', 'coco-sang'), griffe = el('div', 'coco-griffe'), noir = el('div', 'coco-noir');
  griffe.innerHTML = `<svg viewBox="0 0 100 100">${[[24, 9, 13, 88], [42, 5, 30, 94], [60, 6, 48, 93], [77, 11, 66, 86]].map(([a, b, c, d]) => `<path d="M${a} ${b} Q${(a + c) / 2 + 7} ${(b + d) / 2} ${c} ${d} Q${(a + c) / 2 + 1.5} ${(b + d) / 2} ${a} ${b} Z" fill="#a80f06" stroke="#3b0200" stroke-width="0.7"/>`).join('')}</svg>`;
  racine.append(sang, griffe, noir, but, sous, signe, guide, syms, outils);
  document.head.append(style); document.body.append(racine); document.body.classList.add('coco-on');

  // --- Répliques : une à la fois. Voix ENREGISTRÉE (public/voix/coco, faite par
  // tools/voix depuis shared/coco-textes.js) + sous-titre de film. Fichier absent
  // ou pas encore chargé : le sous-titre seul, le temps de le lire.
  // file : id de réplique, ou un nombre de secondes de silence
  let file = [], finDit = 0, cave = false, idParle = null;
  for (const id of Object.keys(TEXTES)) if (!/^[vi]_/.test(id)) audio.chargerVoix(`coco/${id}`);
  function dire(lignes, { vider = false } = {}) {
    if (vider) { file = []; finDit = 0; audio.taire(); sous.hidden = true; idParle = null; }
    file.push(...lignes);
  }
  function suivante(now) {
    if (now < finDit) return;
    const l = file.shift(); idParle = typeof l === 'string' ? l : null;
    if (l == null) { sous.hidden = true; return; }
    if (typeof l === 'number') { sous.hidden = true; finDit = now + l * 1000; return; }
    const [qui, texte] = TEXTES[l];
    dit.textContent = texte; sous.className = `coco-sous ${qui}`; sous.hidden = false;
    const d = audio.voix(`coco/${l}`, { cave: cave && qui !== 'C' });
    finDit = now + (d ? d * 1000 + 260 : 900 + texte.length * 52);
  }

  // --- Pages (diplôme, légende, vraie histoire) ---
  let page = null;
  function fermer() { finVote(); page?.remove(); page = null; state.overlayOpen = false; }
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
    g.font = 'italic 24px Georgia, serif'; g.textAlign = 'left'; g.fillText('Le Gardien.png', 96, 700);
    g.textAlign = 'right'; g.fillText('Coco, déléguée du personnel', 1104, 700);
    g.lineWidth = 2; g.strokeStyle = '#2a2015'; g.beginPath(); g.moveTo(96, 664); g.bezierCurveTo(140, 610, 170, 700, 220, 640); g.bezierCurveTo(260, 610, 280, 690, 340, 646); g.moveTo(860, 650); g.bezierCurveTo(900, 690, 940, 600, 980, 652); g.lineTo(1100, 640); g.stroke();
    return cv;
  }
  function fin(o) {
    const cv = diplome(o);
    const accueil = () => ouvrir((f) => f.append(cv), [
      ['Garder le diplôme', () => cv.toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'diplome-coco.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }), true],
      ['La légende', () => ouvrir(texte('La légende de la noix de coco', LEGENDE), [['Et la vraie histoire ?', vraie, true], ['Retour', accueil]])],
      ['Rejouer', () => { fermer(); o.rejouer(); }], ['Retourner voir la maquette', fermer], ['Rentrer à Lyon', () => { fermer(); surSortir(); }],
    ]);
    const vraie = () => ouvrir(texte('La vraie histoire', VRAIE, SOURCES), [['Retour au diplôme', accueil, true]]);
    accueil();
  }

  // Recommencer : l'autre opérateur donne son avis (« Oui » ou « Aussi »)
  let urne = null;
  function finVote() { if (urne) { clearTimeout(urne.t); urne.d.remove(); urne = null; } }
  function vote(nom, oui, non) {
    finVote();
    const d = el('div', 'coco-vote', `${nom} propose de tout recommencer. D’accord ?`), b = el('div');
    for (const [t, f] of [['Oui', oui], ['Aussi', oui], ['Pas encore', non]]) { const q = el('button', '', t); q.onclick = (e) => { e.stopPropagation(); finVote(); f(); }; b.append(q); }
    d.append(b); document.body.append(d); document.exitPointerLock?.();
    urne = { d, t: setTimeout(finVote, 24_000) };
  }
  function montrer(classe) {
    for (const c of ['fl', 'st', 'sy']) signe.querySelector(`.${c}`).style.display = c === classe ? '' : 'none';
    signe.classList.add('on'); clearTimeout(tSigne); tSigne = setTimeout(() => signe.classList.remove('on'), classe === 'sy' ? 2200 : 900);
  }
  let tSigne = 0, tBut = 0;
  return {
    // la consigne se montre quand elle change, puis s'efface (elle revient si on traîne)
    but(t, s = '') { const n = performance.now(); if (butT.textContent !== t || butS.textContent !== s) { butT.textContent = t; butS.textContent = s; tBut = n; } const a = (n - tBut) / 1000; but.classList.toggle('on', !!t && (a < 6 || (a > 26 && (a - 26) % 24 < 6))); },
    dire, fin, fermer, vote, cave(on) { cave = on; }, get idParle() { return idParle; }, get quiParle() { return idParle && TEXTES[idParle][0]; }, get resteParle() { return (finDit - performance.now()) / 1000 - 0.26; }, get muet() { return !file.length && sous.hidden; },
    // la fosse : bords rouges (0 → 1), un coup de griffe, le noir
    sang(k) { sang.style.opacity = k.toFixed(2); },
    griffe(i) { griffe.firstChild.style.transform = i % 2 ? 'scaleX(-1)' : ''; griffe.classList.remove('on'); void griffe.offsetWidth; griffe.classList.add('on'); },
    noir(on) { noir.classList.toggle('on', !!on); },
    negatif(on) { document.body.classList.toggle('coco-negatif', !!on); },
    // 'fleches' (le guide), 'symboles' (le porteur devant la barrière) ou null
    barre(k) { guide.hidden = k !== 'fleches'; syms.hidden = k !== 'symboles'; },
    registre() { ouvrir(texte('Registre du laboratoire', REGISTRE), [['Refermer sans faire de bruit', fermer, true]]); },
    symbole(k) { signe.querySelector('image').setAttribute('href', urls[k]); signe.querySelector('svg').style.transform = ''; montrer('sy'); },
    inviter(on) { bInv.style.display = on ? '' : 'none'; },
    // angle : direction à l'écran (0 = devant soi, sens horaire) ; null = STOP
    signe(angle) {
      signe.querySelector('svg').style.transform = angle == null ? '' : `rotate(${angle}rad)`;
      montrer(angle == null ? 'st' : 'fl');
    },
    maj: suivante,
    detruire() { fermer(); audio.taire(); document.body.classList.remove('coco-negatif'); racine.remove(); style.remove(); document.body.classList.remove('coco-on'); },
  };
}

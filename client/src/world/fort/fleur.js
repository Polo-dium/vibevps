// ACTE II, « LA FLEUR QUI CHANTE » (28/12/2026, d'après docs/CAMPAGNE-COCO-VACCIN.md, acte 1) : l'appel du
// Couvre-Feu est caché dans l'image que toutes les machines ont, Coco ; une fleur le couvre. Deux échos à
// écouter dans les Monts d'Or (en Rafale, en voiture, à pied : au choix), puis le bloc de Couzon, Zéphyrin,
// une marcheuse calmée, trois airs à rejouer, un pétale au laboratoire. Rien ne casse, rien ne tue : en vol,
// seuls les CADRANS se trompent (state.cadransFous). Règles : fleurRegles.js ; gens : zephyrin.js.
import { ECHOS, AIRS, FOLIE, NOTES, echoA, echoSuivant, force, jouerNote, nouvellePartie, rythme } from './fleurRegles.js';
import { creerBivouaqueurs } from './zephyrin.js';
import { AX } from './plan.js';
import { ouvrirChoix } from '../../ui/choix.js';
import { audio } from '../../audio.js';
import { apiFetch, state } from '../../state.js';
import { EN } from '../../i18n.js';
import { carton } from './textes.js';

const T = (fr, en) => (EN ? en : fr), NUIT = 0.7, HAUT = 24; // (à moins de 24 m du bivouac : la nuit et la fleur)

export function creerFleur(ctx, fort, P, H, { etat, garder, scene }) {
  const S = etat, pos = () => ctx.playerPos?.(), B = ctx.bivouacCouzon;
  const dire = (nom, f) => scene(nom, f).catch((e) => console.error('[fort] fleur', e));
  let gens = null, occupe = false; // occupe : une scène de l'acte, on n'en lance pas une autre
  const jouer = async (nom, f) => { occupe = true; try { await scene(nom, f); } finally { occupe = false; } };

  // ---------- la carte et le GPS (repère de Lyon quand les Monts d'Or y sont posés)
  const la = (x, z) => { const w = ctx.dehors?.(x, 0, z); return w ? [w[0], w[2]] : [x, z]; };
  const marques = []; let but = '';
  const guider = (x, z, label, cle) => { if (but === cle) return; but = cle; const [wx, wz] = la(x, z); ctx.guide?.go?.({ x: wx, z: wz, label, phone: true }); };
  const lacherGuide = () => { if (!but) return; const L = ctx.guide?.active?.label; if (L && L === marques.guide) ctx.guide.stop(); but = ''; };
  const marquer = () => {
    const tous = (ctx.monde ?? ctx).mapMarks ??= []; for (const m of marques) { const i = tous.indexOf(m); if (i >= 0) tous.splice(i, 1); } marques.length = 0;
    const s = S(), L = s.c === 1 ? ECHOS.filter((e) => !(s.cE & e.bit)).map((e) => [e.x, e.z, '🎵', T(...e.nom)]) : s.c === 2 && B ? [[B.fleur.x, B.fleur.z, '🌸', T('La fleur qui chante', 'The singing flower')]] : [];
    for (const [x, z, emoji, label] of L) { const [wx, wz] = la(x, z), m = { x: wx, z: wz, emoji, label, color: '#ff9ad0' }; marques.push(m); tous.push(m); }
  };
  const viser = () => {
    const s = S(), q = pos(); marquer(); if (!q) return;
    if (s.c === 1) { const e = echoSuivant(q.x, q.z, s.cE); if (e) { marques.guide = T(...e.nom); guider(e.x, e.z, marques.guide, `e${e.bit}`); } }
    else if (s.c === 2 && B) { marques.guide = T('Le Bloc debout, à Couzon', 'The Standing Rock, Couzon'); guider(B.fleur.x, B.fleur.z, marques.guide, 'fleur'); }
    else lacherGuide();
  };

  // ---------- échos : une phrase de guitare et de fleur, d'autant plus nette qu'on approche
  let sorti = false, tEcho = 2, tVol = 0, folie = -1, foliePassee = false, nuit = null, pretVol = 0;
  const echo = async (e) => {
    const s = S(), premier = !s.cE; s.cE |= e.bit; garder(); audio.reward?.(); but = '';
    await jouer(premier ? 'c_un' : 'c_deux'); if (S().cE === 3 && S().c === 1) { await jouer('c_trois'); S().c = 2; garder(); } viser();
  };

  // ---------- le jeu de la fleur : elle joue, on rejoue
  let J = null, ui = null, touches = null, montre = null, tJ = 0, sourdA = 0, manette = [];
  const VOL = 0.5;
  const allumer = (n, d = 0.35) => { const b = ui?.querySelectorAll('button')[n]; if (b) { b.style.transform = 'scale(1.16)'; b.style.filter = 'brightness(1.5)'; clearTimeout(b.t); b.t = setTimeout(() => { b.style.transform = ''; b.style.filter = ''; }, d * 1000); } B.note(NOTES[n].couleur, d); audio.fleur?.(NOTES[n].hz, VOL, d); };
  const etiquette = (t) => { const e = ui?.firstChild; if (e && e.textContent !== t) e.textContent = t; };
  function ouvrir() {
    if (ui) return; ui = document.createElement('div'); ui.id = 'fleur-jeu'; ui.dataset.noi18n = '';
    ui.style.cssText = 'position:fixed;left:50%;bottom:max(3%,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:46;display:flex;flex-wrap:wrap;gap:12px;justify-content:center;width:min(94vw,560px);user-select:none;-webkit-user-select:none;touch-action:none';
    const mot = document.createElement('div'); mot.style.cssText = 'position:absolute;left:0;bottom:66vh;width:100%;text-align:center;color:#fff;font:600 clamp(15px,2.4vmin + 6px,20px) system-ui,sans-serif;text-shadow:0 1px 3px #000,0 0 10px #000;pointer-events:none'; ui.append(mot);
    NOTES.forEach((N, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `${i + 1}, ${N.nom}`);
      b.style.cssText = `width:clamp(62px,15vmin,96px);height:clamp(62px,15vmin,96px);border-radius:58% 58% 58% 14%;border:2px solid rgba(255,255,255,.8);background:${N.couleur};color:#16121a;font:800 26px/1 system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.45);transition:transform .08s,filter .12s;touch-action:none`;
      b.innerHTML = `${N.forme}<br><span style="font-size:15px">${i + 1}</span>`; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); appui(i); }); ui.append(b);
    });
    const f = document.createElement('button'); f.type = 'button'; f.textContent = T('Arrêter', 'Stop'); f.style.cssText = 'flex:0 0 auto;align-self:center;border:0;border-radius:10px;padding:12px 14px;background:rgba(8,14,18,.7);color:#dfe8ea;font:600 14px system-ui,sans-serif'; f.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fermer(); }); ui.append(f);
    document.body.append(ui); state.overlayOpen = true; touches = new AbortController();
    addEventListener('keydown', (e) => { const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code); if (m) appui(+m[1] - 1); else if (e.code === 'Escape' || e.code === 'KeyE') { if (!e.repeat) fermer(); } else return; e.preventDefault(); e.stopImmediatePropagation(); }, { capture: true, signal: touches.signal });
  }
  function fermer() { ui?.remove(); touches?.abort(); if (ui) state.overlayOpen = false; ui = touches = J = montre = null; }
  const montrer = () => { montre = rythme(J.air, J.fautes); tJ = 0; };
  function commencer() {
    if (J || occupe || S().c !== 2) return; const q = pos(); J = nouvellePartie(); ouvrir(); montrer(); etiquette(T('Écoute la fleur…', 'Listen to the flower…'));
    const dx = B.fleur.x - q.x, dz = B.fleur.z - q.z; ctx.setLook?.(Math.atan2(-dx, -dz), Math.atan2(B.fleur.y + 0.1 - (q.y + 1.62), Math.hypot(dx, dz)) - 0.12);
  }
  async function appui(n) {
    if (!J || montre || performance.now() < sourdA) return; allumer(n); const r = jouerNote(J, n);
    if (r === 'suite') return; sourdA = performance.now() + 900;
    if (r === 'faux') { audio.fleur?.(329.63 / 2, VOL * 0.5, 0.7); etiquette(T('Pas tout à fait…', 'Not quite…')); const p = J; dire(J.fautes % 2 ? 'c_faux' : 'c_faux2').then(() => { if (J === p) montrer(); }); montre = []; return; }
    audio.guitare?.([392, 493.88, 587.33, 783.99], 0.5); B.chanter();
    if (r === 'bon') { etiquette(T('Oui !', 'Yes!')); const p = J; montre = []; dire(J.air === 1 ? 'c_bon1' : 'c_bon2').then(() => { if (J === p) montrer(); }); return; }
    fermer(); reveil().catch((e) => console.error('[fort] fleur', e));
  }
  async function reveil() { // elle chante pour de bon : Lucette revient, quelques secondes
    occupe = true; B.chanter(26); [0, 1, 2, 3, 2, 3].forEach((n, i) => setTimeout(() => { audio.fleur?.(NOTES[n].hz * (i > 3 ? 2 : 1), VOL * 0.8, 1.6); }, i * 520)); setTimeout(() => audio.guitare?.([196, 293.66, 392, 493.88, 587.33], 0.45), 900);
    gens?.malade(false);
    try { await scene('c_chante', (i) => { if (i === 5) gens?.dormir(true); }); } finally { occupe = false; }
    S().c = 3; try { localStorage.setItem('lyon_fleur_couzon', '1'); } catch { /* navigation privée */ } ctx.fleurCouzon = true; garder(); audio.reward?.(); viser();
    ctx.notify?.(T('🌸 Un pétale de la fleur, encore tiède. Rapporte-le au professeur Vernaison, au laboratoire du fort.', '🌸 A petal, still warm. Take it to Professor Vernaison, in the fort laboratory.'), 7000);
    await jouer('c_petale');
    ouvrirChoix({ titre: T('🌸 Rapporter le pétale au laboratoire', '🌸 Take the petal to the laboratory'), texte: T('Zita peut venir te chercher en hélicoptère.', 'Zita can pick you up by helicopter.'), annuler: T('Échap — Je rentre par mes propres moyens', 'Esc — I’ll make my own way back'), options: [{ label: T('Monter avec Zita', 'Ride with Zita'), action: rentrer }] });
  }
  async function rentrer() {
    const c = carton(T('Un peu plus tard', 'A little later'), T('Au laboratoire du fort', 'In the fort laboratory'), 2600); setTimeout(() => { heure(null); fort.aller('labo'); ctx.setLook?.(-1.3, 0); }, 1300); await c;
  }

  // ---------- la nuit, pour le joueur seul, là-haut
  const heure = (h) => { if (h === null) { if (nuit !== null) state.phaseImposee = null; nuit = null; } else nuit ??= state.phaseImposee ?? h - 0.12; };

  // ---------- la rencontre
  async function rencontre() {
    if (occupe || J) return; if (S().c === 2 && !S().cZ) { await jouer('c_zeph'); S().cZ = 1; garder(); return; }
    if (S().c === 2) return commencer(); await jouer('c_zeph_libre');
  }
  if (B) {
    gens = creerBivouaqueurs(ctx, P, H, B.centre, B.fleur); const z = gens.zephyrin;
    ctx.interactables.push({ x: z.x, z: z.z, y: z.y + 1.45, y0: z.y - 1.2, y1: z.y + 2.6, r: 2.3, get label() { return S().c === 2 && S().cZ ? T('E — Écouter Zéphyrin', 'E — Listen to Zéphyrin') : T('E — Parler à Zéphyrin', 'E — Talk to Zéphyrin'); }, when: () => gens.G.visible && !occupe && !J && !(S().c === 2 && S().cZ), action: rencontre });
    B.mission = { label: () => (S().c === 2 && S().cZ ? T('E — Répondre à la fleur', 'E — Answer the flower') : null), action: () => { if (S().c !== 2 || !S().cZ) return false; if (!occupe) commencer(); return true; } };
  }

  // ---------- chaque image (seulement dans les parages : les tâches des Monts d'Or dorment ailleurs)
  function tick(dt) {
    const s = S(), q = pos(); if (!q) return; if (!vu) { vu = true; marquer(); } const vol = !!fort.rafale?.auVol?.() && !fort.envol && !fort.dedans;
    const proche = B ? Math.hypot(q.x - B.centre.x, q.z - B.centre.z) : 1e9;
    if (gens) { const on = proche < 260 && s.c >= 1; if (gens.G.visible !== on) { gens.montrer(on, s.c <= 2); if (on) gens.malade(s.c <= 2); } gens.tick(dt); }
    // cadrans : un quart de minute après le décollage, une seule fois
    if (s.c === 1 && vol && folie < 0 && !foliePassee) { if ((pretVol += dt) > 7 && !occupe) { folie = 0; foliePassee = true; jouer('c_vol'); } } else if (!vol) pretVol = 0;
    if (folie >= 0) { folie += dt; if (folie > FOLIE || !vol) folie = -1; }
    const f = folie >= 0 ? folie : null; if (state.cadransFous !== f && (f !== null || folieMienne)) { state.cadransFous = f; folieMienne = f !== null; }
    if (s.c === 1) {
      if (!sorti && !fort.dedans) { sorti = true; viser(); if (!s.cE) dire('c_depart'); }
      const e = occupe ? null : echoA(q.x, q.z, s.cE); if (e) echo(e).catch((x) => console.error('[fort] écho', x));
      const v = echoSuivant(q.x, q.z, s.cE), k = v ? force(Math.hypot(q.x - v.x, q.z - v.z)) : 0; signal = k;
      if (k > 0.02 && (tEcho -= dt) <= 0) { tEcho = 4.2 - 2.4 * k; AIRS[v.bit - 1].forEach((n, i) => setTimeout(() => audio.fleur?.(NOTES[n].hz, 0.06 + 0.3 * k * k, 0.5), i * 300)); }
      if (proche < HAUT && B && Math.abs(q.y - B.fleur.y) < 8 && !occupe) { s.c = 2; garder(); viser(); } // (qui connaît déjà le chemin n'a pas à chercher)
    }
    // là-haut
    const enHaut = s.c === 2 && proche < HAUT && Math.abs(q.y - B.fleur.y) < 8; if (enHaut) heure(NUIT); else if (proche > 70 && nuit !== null) heure(null);
    if (nuit !== null) { nuit += Math.max(-0.05 * dt, Math.min(0.05 * dt, NUIT - nuit)); state.phaseImposee = ((nuit % 1) + 1) % 1; }
    if (gens) P.signaler('zephyrin', s.c === 2 && !s.cZ ? '❗' : null);
    if (J) {
      if (proche > HAUT + 10) return fermer();
      if (montre?.length) { tJ += dt; while (montre.length && montre[0].t <= tJ) { const m = montre.shift(); allumer(m.n, m.d); if (!montre.length) { sourdA = performance.now() + 250; montre = null; etiquette(T(`À toi : ${AIRS[J.air].length} notes`, `Your turn: ${AIRS[J.air].length} notes`)); break; } etiquette(T('Écoute la fleur…', 'Listen to the flower…')); } }
      const g = navigator.getGamepads?.()?.find?.((x) => x); if (g) for (let i = 0; i < 4; i++) { const p = !!g.buttons[i]?.pressed; if (p && !manette[i]) appui(i); manette[i] = p; }
    }
  }
  let folieMienne = false, signal = 0, vu = false;
  ctx.updatables.push(tick);

  // ---------- la suite au fort
  async function labo() {
    const neuf = S().c === 3; fort.valse = true; fort.lumiere('labo', [1, 0.72, 0.9]);
    try { await jouer('c_labo', (i) => { if (i === 4) coco(true); if (i === 6) { coco(false); fort.alarme(true, { sirene: false }); } }); } finally { fort.alarme(false); fort.lumiere('labo', null); coco(false); fort.valse = false; }
    if (!neuf) return; S().c = 4; garder();
    apiFetch('/quests/fleur', { method: 'POST', body: '{}' }).then((o) => { if (o.xpGain) { ctx.gagnerXp?.(o.xp); ctx.notify?.(`⭐ +${o.xpGain} XP`, 4000); } }).catch(() => {});
    await carton(T('Acte II — La fleur qui chante', 'Act II — The singing flower'), T('À suivre — Acte III : l’autre Lyon', 'To be continued — Act III: the other Lyon'));
  }
  const coco = (on) => { fort.ecran.image = on; };

  return {
    tick, viser, marquer, get jeu() { return J; }, get gens() { return gens; }, get occupe() { return occupe; }, appui, commencer, rencontre, rentrer,
    /** l'encart de quête suit le joueur dans les Monts d'Or, tant que l'acte n'est pas fini */
    dehors: (q) => { const c = S().c; return c >= 1 && c <= 3 && Math.abs(q.x) < 4300 && Math.abs(q.z) < 4300; },
    quitter() { fermer(); heure(null); if (folieMienne) state.cadransFous = null; lacherGuide(); marquer(); sorti = foliePassee = false; folie = -1; gens?.dormir(false); },
    rejouer() { Object.assign(S(), { c: 0, cE: 0, cZ: 0, cVu: 0 }); this.quitter(); garder(); },
    async parler(id) {
      const s = S(); if ((s.r ?? 0) < 3 || !s.rVu) return false;
      if (id === 'brindas') {
        if (s.c === 0) { fort.ecran.titre = T('SIGNAL', 'SIGNAL'); fort.ecran.lignes = [T('origine : partout', 'origin: everywhere'), T('support : une image', 'medium: a picture'), 'coco.png']; await jouer('c_brief', (i) => { if (i === 1) coco(true); }); coco(false); fort.ecran.titre = 'VEILLE'; fort.ecran.lignes = []; s.c = 1; s.cE = 0; sorti = foliePassee = false; garder(); viser(); return true; }
        if (s.c === 1 || s.c === 2) { await jouer('c_relance'); viser(); return true; }
        if (s.c === 4 && !s.cVu) { await jouer('c_apres'); s.cVu = 1; garder(); return true; }
      }
      if (id === 'vernaison' && s.c === 3) { await labo(); return true; }
      return false;
    },
    signes: () => { const s = S(); return (s.r ?? 0) < 3 || !s.rVu ? {} : { brindas: s.c === 0 || (s.c === 4 && !s.cVu) ? '❗' : null, vernaison: s.c === 3 ? '❗' : null }; },
    encart() {
      const s = S(), title = T('La fleur qui chante', 'The singing flower'), L = (label, done = false) => ({ label, done }), icon = '🌸'; if ((s.r ?? 0) < 3 || !s.rVu) return null;
      if (s.c === 0) return { icon, title, items: [L(T('Le général a du nouveau', 'The general has news'))], hint: T('salle de commandement', 'command room') };
      if (s.c === 1) return { icon, title, items: ECHOS.map((e) => L(`${T('Écho', 'Echo')} : ${T(...e.nom)}`, !!(s.cE & e.bit))), hint: fort.dedans ? T('le Rafale est au hangar ; par la route, ça marche aussi', 'the Rafale is in the hangar; the road works too') : T('survole les 🎵 de la carte, ou vas-y par la route : la musique te guide', 'fly over the 🎵 on the map, or drive there: follow the music') };
      if (s.c === 2) return { icon, title, items: [L(T('Monter sur le Bloc debout, à Couzon', 'Reach the top of the Standing Rock, Couzon'), !!s.cZ), L(T('Répondre à la fleur', 'Answer the flower'))], hint: s.cZ ? T('elle joue, tu rejoues : quatre pétales', 'she plays, you play it back: four petals') : T('en grimpant, en jetpack ou en parachute', 'by climbing, jetpack or parachute') };
      if (s.c === 3) return { icon, title, items: [L(T('Rapporter le pétale au professeur Vernaison', 'Take the petal to Professor Vernaison'))], hint: T('laboratoire du fort, couloir à l’est de la place', 'fort laboratory, corridor east of the plaza') };
      return null;
    },
  };
}

// TISSER À L'ATELIER DU PÈRE JOANNÈS (24/12/2026, demande de Polo : « il faut pas
// négliger l'aspect grind : être fier d'avoir fait un truc, pouvoir le montrer »).
// Le métier est un instrument à quatre temps : BIS la pédale, TAN le battant, CLAQUE
// la navette, PAN le battant. Les signes arrivent dans le cadre, on fait le geste au
// passage ; le vrai métier obéit sous les yeux et tisse la soie que l'on gagnera.
// Pour apprendre, le métier ATTEND le bon geste ; puis il prend son rythme, et
// s'accélère tant qu'on tient. Règles et paliers : shared/canuts.js ; mètres gardés
// par le serveur (server/src/canuts.js). Sans réseau : on tisse, rien n'est gardé.
import './tissage.css';
import { state } from '../state.js';
import { audio } from '../audio.js';
import { tr } from '../i18n.js';
import { EQ_ASSIS } from '../player/enginCodes.js';
import { toile } from '../world/soie.js';
import { TEMPS, SYLLABES, BON, PALIERS, tempo, note, cmPassee, gagnees, suivant, titreDe, enMetres } from '../../../shared/canuts.js';

const GESTES = ['pedale', 'battant', 'navette'];
const DESSIN = { // un signe par geste : jamais la couleur seule
  pedale: '<svg viewBox="0 0 48 48"><path d="M10 34 L38 24 L41 30 L13 40 Z"/><path d="M24 6 v13 M18 14 l6 7 l6 -7" class="t"/></svg>',
  battant: '<svg viewBox="0 0 48 48"><path d="M12 6 h5 v30 h-5 Z M31 6 h5 v30 h-5 Z M8 32 h32 v8 H8 Z"/><path d="M20 19 h8 M25 15 l4 4 l-4 4 M23 15 l-4 4 l4 4" class="t"/></svg>',
  navette: '<svg viewBox="0 0 48 48"><path d="M4 26 Q24 12 44 26 Q24 40 4 26 Z"/><path d="M17 26 h14" class="n"/><path d="M12 9 h22 M29 4 l6 5 l-6 5" class="t"/></svg>',
};
const NOMS = { pedale: 'PÉDALE', battant: 'BATTANT', navette: 'NAVETTE' };
const TOUCHES = { ArrowDown: 0, KeyS: 0, Digit1: 0, Numpad1: 0, ArrowLeft: 1, KeyA: 1, Digit2: 1, Numpad2: 1, ArrowRight: 2, KeyD: 2, Digit3: 2, Numpad3: 2 };
const CAP = ['↓', '←', '→'];
const DEVANT = 2.1; // secondes de signes visibles à l'avance
const LECON = 8;    // gestes où le métier attend

export function createTissage(ctx, { apiFetch, notify, setXp }) {
  const A = ctx.canut;
  if (!A) return null;
  let etat = { cm: 0, soie: 0, top: [] }, S = null;
  const recu = (r) => {
    if (!r || r.cm == null) return;
    etat = { cm: r.cm, soie: r.soie ?? 0, top: r.top ?? etat.top };
    A.peindreTableaux(etat); ctx.porterSoie?.(etat.soie);
    if (r.xp != null) setXp?.(r.xp);
  };
  const lire = () => apiFetch('/canuts').then((r) => { recu(r); A.metiers.soie(1, enCours()); }).catch(() => {});
  /** la soie que l'on est en train de gagner (la dernière, une fois maître) */
  const enCours = (cm = etat.cm) => Math.min(PALIERS.length, gagnees(cm) + 1);
  setTimeout(lire, 3500);

  // --- le panneau ---------------------------------------------------------------
  const el = (c, h = '') => { const d = document.createElement('div'); d.className = c; d.innerHTML = h; return d; };
  function interfaceMetier() {
    const R = el('tissage'), haut = el('ts-haut', '<div class="ts-soie"></div><div class="ts-txt"><b></b><span></span><div class="ts-jauge"><i></i></div></div><button class="ts-fin" type="button">Se lever</button>');
    const dit = el('ts-dit'), piste = el('ts-piste', '<div class="ts-cadre"></div><div class="ts-mot"></div><div class="ts-suite"></div>'), bas = el('ts-bas');
    const touches = GESTES.map((g, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = `ts-geste ts-${g}`; b.innerHTML = `${DESSIN[g]}<b>${NOMS[g]}</b><kbd>${CAP[i]}</kbd>`;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); jouer(i, e.timeStamp); });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      bas.append(b);
      return b;
    });
    for (const t of ['touchstart', 'touchmove', 'mousedown', 'click', 'wheel']) R.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    haut.querySelector('.ts-fin').addEventListener('click', () => finir());
    R.append(haut, dit, piste, bas);
    document.body.append(R);
    return { R, dit, piste, touches, cadre: piste.querySelector('.ts-cadre'), mot: piste.querySelector('.ts-mot'), suite: piste.querySelector('.ts-suite'), titre: haut.querySelector('b'), sous: haut.querySelector('span'), jauge: haut.querySelector('i'), soie: haut.querySelector('.ts-soie') };
  }
  const vue = () => S.cm + S.attente; // longueur affichée : gardée + pas encore envoyée
  function avancement() {
    const cm = vue(), n = suivant(cm), r = enCours(cm), base = PALIERS[gagnees(cm) - 1]?.cm ?? 0;
    S.ui.titre.textContent = `${enMetres(cm)} m`;
    S.ui.sous.textContent = n ? tr(`encore ${enMetres(Math.max(10, n.cm - cm))} m pour « ${n.nom} »`) : tr('Maître canut : toutes les soies sont à toi');
    S.ui.jauge.style.width = `${n ? Math.min(100, ((cm - base) / (n.cm - base)) * 100) : 100}%`;
    if (S.rang !== r) { S.rang = r; S.ui.soie.style.backgroundImage = `url(${toile(r).toDataURL()})`; A.metiers.soie(1, r); }
  }

  // --- Joannès -------------------------------------------------------------------
  function parole(cle, rang = null, ms = 0) {
    const q = A.dire(A.replique(cle, rang));
    S.ui.dit.textContent = `« ${q.texte} »`; S.ui.dit.classList.add('on');
    S.muet = performance.now() + (ms || 2600 + q.texte.length * 62);
  }

  // --- la partition ----------------------------------------------------------------
  function remplir() {
    while (S.file.length < 9) {
      const n = S.n++, d = S.file.at(-1) ?? S.dernier;
      const c = el(`ts-signe ts-${TEMPS[n % 4]}`, `${DESSIN[TEMPS[n % 4]]}<b>${SYLLABES[n % 4]}</b>`);
      S.ui.piste.append(c);
      S.file.push({ n, k: n % 4, t: d.t + tempo(S.suite), c });
    }
  }
  /** l'heure du métier à l'instant `ts` d'un événement */
  const heure = (ts) => S.H + (S.attend ? 0 : Math.max(-0.1, Math.min(0.1, (ts - S.ts) / 1000)));
  function coup(e, q) { // le geste `e` est joué (q : 1 juste, 0,6 bon, 0 manqué)
    S.file.shift();
    S.dernier = e;
    e.c.classList.add(q >= 1 ? 'juste' : q > 0 ? 'bon' : 'rate');
    setTimeout(() => e.c.remove(), 260);
    A.metiers.geste(1, e.k);
    audio.metier?.(e.k, q > 0 ? 0.85 : 0.2, 0);
    S.q[e.k] = q;
    if (q > 0) { S.lecon--; S.rates = 0; } else { S.rates++; S.suite = 0; }
    S.ui.mot.textContent = q > 0 ? `${SYLLABES[e.k]} !` : '…';
    S.ui.mot.className = `ts-mot ${q >= 1 ? 'juste' : q > 0 ? 'bon' : 'rate'}`; void S.ui.mot.offsetWidth; S.ui.mot.classList.add('on');
    if (S.rates >= 5) { S.lecon = LECON / 2; S.rates = 0; if (!S.gronde || performance.now() - S.gronde > 25000) { S.gronde = performance.now(); parole('doucement'); } }
    if (e.k === 3) passee();
    remplir();
  }
  function passee() {
    const q = S.q; S.q = [0, 0, 0, 0];
    const cm = cmPassee(q), pleine = q.every((v) => v > 0);
    S.suite = pleine ? S.suite + 1 : 0;
    S.ui.suite.textContent = S.suite > 1 ? `× ${S.suite}` : '';
    S.passees++; S.qualite += cm / cmPassee([1, 1, 1, 1]);
    const avant = Math.floor(vue() / 100), palier = gagnees(vue());
    S.attente += cm;
    avancement();
    if (S.suite === 6 && !S.felicite) { S.felicite = true; parole('bravo'); }
    if (Math.floor(vue() / 100) > avant || gagnees(vue()) > palier || S.passees >= 10) envoyer();
  }
  function envoyer() {
    if (!S.passees || S.envoi) return;
    const s = S, n = s.passees, q = s.qualite / n, plus = s.attente;
    s.passees = 0; s.qualite = 0; s.envoi = true;
    const ancien = Math.floor(s.cm / 100);
    const suite = (r) => {
      s.envoi = false; s.attente = Math.max(0, s.attente - plus);
      if (r) { recu(r); s.cm = r.cm; } else s.cm += plus; // sans réseau : on tisse quand même
      if (r?.palier) gagne(r.palier, r.xpGain, s);
      else if (Math.floor(s.cm / 100) > ancien && S === s) { // un mètre de plus : il raconte
        const i = Math.floor(s.cm / 100) - 1, t = A.histoires;
        parole('histoire', i % t);
        if (r?.xpGain) notify?.(tr(`🪡 Un mètre de plus ! +${r.xpGain} XP`));
      }
      if (S === s) avancement();
    };
    apiFetch('/canuts/tisser', { method: 'POST', body: JSON.stringify({ n, q }) }).then(suite, () => { if (!s.horsLigne) { s.horsLigne = true; notify?.(tr('Pas de réseau : tu tisses pour le plaisir, rien n’est gardé.')); } suite(null); });
  }
  function gagne(rang, xp, s) {
    const p = PALIERS[rang - 1];
    const c = el('ts-gain', `<div class="ts-carre"></div><b></b><span></span><i></i>`);
    c.firstChild.style.backgroundImage = `url(${toile(rang).toDataURL()})`;
    c.children[1].textContent = tr(p.nom); c.children[2].textContent = tr(`Tissé de tes mains — ${p.titre}. Il est à ton cou, tout le monde le voit.`); c.children[3].textContent = `+${xp} XP`;
    document.body.append(c); setTimeout(() => c.classList.add('on'), 30); setTimeout(() => { c.classList.remove('on'); setTimeout(() => c.remove(), 600); }, 6500);
    audio.reward?.();
    if (S === s) parole('palier', rang === 1 ? 0 : rang === PALIERS.length ? 2 : 1);
    ctx.canutPalier?.(rang);
  }

  // --- le geste du joueur --------------------------------------------------------------
  function jouer(g, ts = performance.now()) {
    if (!S) return;
    const b = S.ui.touches[g]; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    const e = S.file[0], d = heure(ts) - e.t, bon = GESTES[g] === TEMPS[e.k];
    if (d < -BON) { if (S.lecon <= 0) S.ui.mot.textContent = tr('trop tôt'); else S.ui.mot.textContent = tr('attends…'); S.ui.mot.className = 'ts-mot on'; return; }
    if (S.lecon > 0) { // on apprend : seul le bon geste compte, et le métier attend
      if (bon) { S.attend = false; S.H = Math.max(S.H, e.t); coup(e, 1); } else { S.ui.mot.textContent = tr(`${SYLLABES[e.k]} : ${NOMS[TEMPS[e.k]].toLowerCase()}`); S.ui.mot.className = 'ts-mot on'; }
      return;
    }
    coup(e, bon ? note(d) : 0);
  }
  function image() {
    if (!S) return;
    const now = performance.now(), dt = Math.min(0.25, (now - S.ts) / 1000);
    S.ts = now;
    S.H += dt;
    const e = S.file[0];
    S.attend = S.lecon > 0 && S.H >= e.t;
    if (S.attend) S.H = e.t; // la partition s'arrête sur le geste attendu
    else if (S.H > e.t + BON + Math.max(0, dt - 0.05)) coup(e, 0); // (appareil lent : on laisse une image de plus)
    const L = S.ui.piste.clientWidth, x0 = L * 0.24, v = (L - x0) / DEVANT;
    for (const q of S.file) { const d = q.t - S.H; q.c.style.transform = `translate3d(${(x0 + d * v).toFixed(1)}px,0,0)`; q.c.style.opacity = d > DEVANT ? 0 : 1; }
    S.ui.touches.forEach((b, i) => b.classList.toggle('vise', S.lecon > 0 && GESTES[i] === TEMPS[S.file[0].k]));
    S.ui.cadre.classList.toggle('attend', S.attend);
    if (S.muet && now > S.muet) { S.muet = 0; S.ui.dit.classList.remove('on'); }
    // les mains : la gauche sur le battant, la droite à la poignée de la navette
    const m = A.metiers.mains(1), P = ([x, y, d]) => { const [a, b] = A.monde(S.u + x, S.w + d); return [a, A.sol + y, b]; };
    ctx.armsHold = { l: P(m.g), r: P(m.d), axe: S.axe };
    S.image = requestAnimationFrame(image);
  }

  // --- s'asseoir, se lever ------------------------------------------------------------
  function tisser() {
    if (S || state.overlayOpen || ctx.isDriving?.()) return;
    ctx.rangerArme?.();
    document.exitPointerLock?.();
    const { u, w, cap } = A.place, [x, z] = A.monde(u, w), [x1, z1] = A.monde(u + 1, w), now = performance.now();
    A.tisse = true; state.overlayOpen = true; document.body.classList.add('tisse');
    ctx.rideFollow(() => ({ x, y: A.sol, z, eye: 1.3 }));
    ctx.setLook?.(cap, -0.3);
    ctx.selfPose = { sit: true, yaw: cap, x, y: A.sol, z };
    state.engin = { eq: EQ_ASSIS, vry: cap };
    S = { ui: null, u, w: w + 0.42, axe: [x1 - x, 0, z1 - z], cm: etat.cm, attente: 0, file: [], n: 0, H: 0, ts: now, dernier: { t: 1.6 }, suite: 0, q: [0, 0, 0, 0], lecon: LECON, rates: 0, passees: 0, qualite: 0, rang: 0, muet: 0, attend: false, clavier: new AbortController() };
    S.ui = interfaceMetier();
    remplir(); avancement();
    parole(etat.cm < 100 ? 'lecon' : 'bonjour', etat.cm < 100 ? 0 : 2);
    addEventListener('keydown', (e) => {
      const g = TOUCHES[e.code];
      if (g != null) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) jouer(g, e.timeStamp); } else if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); finir(); }
    }, { capture: true, signal: S.clavier.signal });
    S.image = requestAnimationFrame(image);
  }
  function finir(sec = false) {
    if (!S) return;
    envoyer();
    const s = S; S = null;
    cancelAnimationFrame(s.image); s.clavier.abort(); s.ui.R.remove();
    A.metiers.repos(1); A.tisse = false; ctx.armsHold = null; ctx.selfPose = null; state.engin = null;
    state.overlayOpen = false; document.body.classList.remove('tisse');
    ctx.rideFollow(null);
    if (!sec) { const [x, z] = A.monde(s.u - 1.25, s.w - 0.75); ctx.rideTick?.(x, A.sol + 0.02, z); } // debout à côté du banc
    const t = titreDe(s.cm);
    if (s.cm + s.attente >= 100 && !sec) notify?.(tr(`🪡 ${enMetres(s.cm + s.attente)} m de soie tissés, à vie${t ? ` — ${t}` : ''}.`), 5000);
  }
  ctx.abortRides?.push(() => finir(true));

  // --- le casier : choisir la soie qu'on porte ------------------------------------------
  function casier() {
    if (S || state.overlayOpen) return;
    document.exitPointerLock?.();
    const C = new AbortController(), P = el('ts-casier', '<h3></h3><p></p><div class="ts-liste"></div><button type="button" class="ts-fermer"></button>');
    const fermer = () => { P.remove(); C.abort(); state.overlayOpen = false; };
    const liste = P.querySelector('.ts-liste'), n = gagnees(etat.cm);
    P.querySelector('h3').textContent = tr('Le casier aux soies');
    P.querySelector('p').textContent = n ? tr('Tissées de tes mains. Celle que tu choisis se voit au cou, de tous les joueurs.') : tr('Tisse un premier mètre, et la première est à toi.');
    P.querySelector('.ts-fermer').textContent = tr('Fermer');
    const choisir = (r) => {
      if (r > n) { const p = PALIERS[r - 1]; notify?.(tr(`« ${p.nom} » : encore ${enMetres(Math.max(10, p.cm - etat.cm))} m à tisser.`)); return; }
      apiFetch('/canuts/foulard', { method: 'POST', body: JSON.stringify({ soie: r }) }).then((q) => { recu(q); peindre(); }).catch(() => notify?.(tr('Pas de réseau, réessaie.')));
    };
    const boutons = [0, 1, 2, 3, 4, 5].map((r) => {
      const b = document.createElement('button'); b.type = 'button';
      const p = PALIERS[r - 1], ok = r <= n;
      b.innerHTML = '<i></i><b></b><span></span>';
      if (p) b.firstChild.style.backgroundImage = `url(${toile(r).toDataURL()})`; else b.firstChild.textContent = '∅';
      b.children[1].textContent = p ? tr(p.nom) : tr('Sans foulard'); b.children[2].textContent = p ? (ok ? tr(p.titre) : tr(`à ${enMetres(p.cm)} m`)) : '';
      b.classList.toggle('pasencore', !ok);
      b.onclick = () => choisir(r);
      liste.append(b);
      return b;
    });
    const peindre = () => boutons.forEach((b, r) => b.classList.toggle('porte', r === etat.soie));
    peindre();
    P.querySelector('.ts-fermer').onclick = fermer;
    for (const t of ['touchstart', 'touchmove', 'mousedown']) P.addEventListener(t, (e) => e.stopPropagation(), { passive: true });
    addEventListener('keydown', (e) => {
      const m = /^(?:Digit|Numpad)([0-5])$/.exec(e.code);
      if (m) { e.preventDefault(); e.stopImmediatePropagation(); choisir(Number(m[1])); } else if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); fermer(); }
    }, { capture: true, signal: C.signal });
    document.body.append(P); state.overlayOpen = true;
  }
  A.tisser = tisser; A.casier = casier;
  // (bancs) : l'état de la partie, et un geste
  A.partie = () => S && { cm: vue(), suite: S.suite, lecon: S.lecon, attend: S.attend, prochain: S.file[0].k, dans: S.file[0].t - S.H, garde: etat };
  A.jouer = jouer;
  A.lever = finir;
  return { lire, get etat() { return etat; } };
}

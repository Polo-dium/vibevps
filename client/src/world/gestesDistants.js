// GESTES DES AUTRES JOUEURS (29/12/2026, demande de Polo : « que les autres voient les mouvements des armes »). Le réseau ne dit
// que « il recharge, 2,1 s » ou « tel coup d'épée » (shared/gestes-reseau.js) ; le mouvement se joue ici, chez celui qui regarde :
//   recharge  : l'arme se couche, la main gauche prend le chargeur, descend à la ceinture, revient, claque, remonte au garde-main
//   inspection : l'arme se lève et tourne sur ses deux flancs
//   coup      : les MÊMES gestes que chez celui qui frappe (melee.js) · tour de couteau : la même pose (jeuCouteau.js)
// Rend à l'avatar (avatars.js, `gesteArme`) un décalage de l'arme, une rotation, et où va la main gauche.
import * as THREE from 'three';
import { COUP, INSPECTE, RECHARGE, TOUR, TOURS_RESEAU, lireGeste } from '../../../shared/gestes-reseau.js';
export * as RESEAU from '../../../shared/gestes-reseau.js'; // (banc)
import { dureeCoup, poseCoup } from '../player/melee.js';
import { CENTRE, TOURS, poseTour, socle, versSocle } from '../player/jeuCouteau.js';

const borne = (x) => Math.max(0, Math.min(1, x)), rampe = (a, b, u) => { const k = borne((u - a) / (b - a)); return k * k * (3 - 2 * k); };
const fenetre = (a, b, c, d, u) => rampe(a, b, u) * (1 - rampe(c, d, u));
// main gauche pendant une recharge : [instant, lieu] ; elle glisse de l'un à l'autre
const CHEMIN = [[0, 'prise'], [0.14, 'puits'], [0.22, 'puits'], [0.4, 'ceinture'], [0.48, 'ceinture'], [0.66, 'puits'], [0.74, 'puits'], [0.84, 'levier'], [0.89, 'arme'], [1, 'prise']];

/** le code reçu (0 = rien) : début, changement ou fin d'un geste */
export function recevoirGeste(r, code) {
  if (code === (r.geCode ?? 0)) return; r.geCode = code;
  if (!code) { if (r.geste && r.geste.genre !== COUP) r.geste.fin = true; return; } // (un coup va au bout ; le reste s'arrête en douceur)
  const G = lireGeste(code); r.geste = { ...G, t: 0, k: 1, fin: false };
}
const _so = [0, 0, 0], M = { p: [0, 0, 0], r: [0, 0, 0], g: null, lame: false, libre: 0 }, C = { p: [0, 0, 0], r: [0, 0, 0] }, lieuG = { arme: [0, 0, 0], corps: 0, k: 0 };
const _q = new THREE.Quaternion(), _x = new THREE.Vector3(1, 0, 0), _c = new THREE.Vector3();

/** à chaque image, avant d'animer l'avatar : `id` arme en main, `modele` son objet. Rend la pose à passer à `gesteArme`, ou null */
export function poserGeste(r, id, modele, prises, dt, pres) {
  const G = r.geste, lame = id && !!prises?.r?.on && id !== 'dagues'; let actif = false;
  for (let j = 0; j < 3; j++) M.p[j] = M.r[j] = 0; M.g = null; M.lame = false; M.libre = 0;
  if (G) {
    const nom = G.genre === TOUR ? TOURS_RESEAU[id]?.[G.detail] : null, d = G.genre === COUP ? dureeCoup(id, G.detail) : G.genre === TOUR ? TOURS[id]?.[nom]?.d ?? 0 : G.detail / 10;
    G.t += dt; if (G.fin) G.k -= dt / 0.16; const u = d > 0 ? G.t / d : 1; actif = u < 1 && G.k > 0;
    if (!actif) r.geste = null;
    else if (G.genre === RECHARGE && prises) recharge(u, G.k, id, modele, prises);
    else if (G.genre === INSPECTE) { const k = fenetre(0, 0.15, 0.85, 1, u) * G.k; M.p[1] = 0.05 * k; M.p[2] = -0.06 * k; M.r[0] = 0.3 * k; M.r[1] = 0.45 * k; M.r[2] = (u < 0.5 ? 1.1 : -0.8) * fenetre(0.1, 0.25, 0.4, 0.55, u < 0.5 ? u : u - 0.4) * k; }
    else if (G.genre === TOUR && nom && pres) tour(id, nom, u, G.k, modele);
  }
  if (lame) { // la lame, dressée ou couchée comme chez son porteur, coup compris
    const c = G && actif && G.genre === COUP; poseCoup(id, c ? G.detail : null, c ? Math.min(0.999, G.t / dureeCoup(id, G.detail)) : 1, C);
    const nT = r.geste?.genre === TOUR && actif && pres ? TOURS_RESEAU[id]?.[r.geste.detail] : null, v = nT ? versSocle(id, nT, r.geste.t / (TOURS[id]?.[nT]?.d ?? 1)) * r.geste.k : 0; if (v > 0) { socle(id, _so); for (let j = 0; j < 3; j++) C.r[j] += (_so[j] - C.r[j]) * v; } // (un tour part de la lame droit devant)
    const a = !c ? 0.5 : id === 'lance' ? 0.7 : 1.35; for (let j = 0; j < 3; j++) { M.p[j] += C.p[j] * a; M.r[j] += C.r[j]; } M.lame = true;
    if (id === 'lance') { // la lance seule s'en va : le bouclier reste devant lui
      const o = modele?.children[0]; if (o) { const H = o.userData.chezLui ??= { p: o.position.clone(), q: o.quaternion.clone() }; o.position.set(H.p.x + M.p[0], H.p.y + M.p[1], H.p.z + M.p[2]); o.quaternion.copy(H.q); }
      for (let j = 0; j < 3; j++) M.r[j] = 0;
    }
  } else if (id === 'dagues' && G && actif && G.genre === COUP) { poseCoup(id, G.detail, G.t / dureeCoup(id, G.detail), C); for (let j = 0; j < 3; j++) { M.p[j] = C.p[j] * 1.2; M.r[j] = C.r[j] * 0.5; } }
  const mag = modele?.userData.mag?.group; if (mag && r.magCache && !(actif && G.genre === RECHARGE)) { mag.visible = true; r.magCache = false; }
  if (mag && actif && G.genre === RECHARGE) { const parti = G.t / (G.detail / 10); mag.visible = !(parti > 0.24 && parti < 0.62); r.magCache = true; }
  if (r.tourMis && !(actif && G.genre === TOUR && pres)) { r.tourMis = false; if (modele?.userData.chezLui) { modele.position.copy(modele.userData.chezLui.p); modele.quaternion.copy(modele.userData.chezLui.q); } papillon(modele, 0, 0); }
  if (actif && G.genre === TOUR && pres) r.tourMis = true;
  return actif || M.lame ? M : null;
}

function recharge(u, k, id, modele, prises) {
  const e = fenetre(0, 0.12, 0.86, 1, u) * k, rP = prises.r.pos, lP = prises.l.pos, mag = modele?.userData.mag?.grab;
  M.p[1] = -0.045 * e; M.r[0] = 0.2 * e; M.r[2] = 0.38 * e - 0.1 * fenetre(0.64, 0.7, 0.72, 0.8, u) * k;
  // lieux dans le repère de l'arme ; la ceinture est au corps
  const puits = mag ? [mag.x, mag.y, mag.z] : [rP[0], rP[1] - 0.04, rP[2] - 0.12], L = { prise: lP, arme: lP, puits, levier: [rP[0] + 0.02, 0.03, rP[2] - 0.08], ceinture: puits };
  let i = 0; while (i < CHEMIN.length - 2 && u > CHEMIN[i + 1][0]) i++;
  const [t0, a] = CHEMIN[i], [t1, b] = CHEMIN[i + 1], s = rampe(t0, t1, u);
  for (let j = 0; j < 3; j++) lieuG.arme[j] = L[a][j] + (L[b][j] - L[a][j]) * s;
  lieuG.corps = (a === 'ceinture' ? 1 - s : 0) + (b === 'ceinture' ? s : 0); lieuG.k = k; M.g = lieuG;
}

function papillon(modele, theta, psi) { modele?.traverse((o) => { const b = o.userData.papillon; if (b) { b.lame.rotation.x = theta; b.manche.rotation.x = psi; } }); }
function tour(id, nom, u, k, modele) {
  const P = poseTour(id, nom, u); for (let j = 0; j < 3; j++) { M.p[j] = P.p[j] * k; M.r[j] = P.r[j] * 0.8 * k; }
  papillon(modele, P.theta * k, P.psi * k); const a = Math.max(P.vol, P.index) * k; M.libre = a; if (!modele) return;
  const H = modele.userData.chezLui ??= { p: modele.position.clone(), q: modele.quaternion.clone() }; // (certains modèles ont leur propre rotation)
  _c.fromArray(P.vol ? [0, 0, -0.075] : CENTRE[id]); _q.setFromAxisAngle(_x, P.phi * a); modele.quaternion.copy(_q).multiply(H.q); modele.position.copy(H.p).sub(_c).applyQuaternion(_q).add(_c); modele.position.y += P.h * a;
}

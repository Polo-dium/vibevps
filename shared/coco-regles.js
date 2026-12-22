// « DÉPENDANCE : coco.png » (22/12/2026, script B de docs/VISION-VIBE-LYON.md,
// prototype validé par Polo) — règles PURES de l'énigme à deux, partagées par
// le serveur (qui décide) et le client (qui dessine). Aucun three.js, aucun DOM.
//
// Le local est un couloir : u = profondeur (0 → L), v = travers (−W/2 → W/2).
//   sas (deux boutons éloignés) → socle de Coco → dalles A → socle relais
//   → dalles B → antichambre et PORTE TIMIDE → pièce susceptible (trois
//   réceptacles) → « supprimer ? » (deux boutons) → la fin.
// Celui qui porte Coco ne voit plus que des noix de coco ; l'autre voit les
// bonnes dalles et le guide. Au relais, on échange les rôles.
export const W = 12, L = 60, H = 5.2;
export const FOND = 8.5; // m : l'alcôve de la maquette, derrière le mur du fond (ouvert à la fin)
export const BOUTONS = [{ u: 4, v: -5.2 }, { u: 4, v: 5.2 }];
export const PORTE_U = 6.5;
export const SOCLES = [{ u: 11, v: 0 }, { u: 26.5, v: 0 }]; // Coco au départ, relais
export const COLS = 5, RANGS = 5, DU = 2, DV = W / COLS;
export const ZONES = [14, 29.5]; // début (u) des deux zones de dalles
export const RECEPTACLES = [
  { id: 'serveur', u: 57, v: -3.6 },
  { id: 'corbeille', u: 57, v: 0 },
  { id: 'gobelet', u: 57, v: 3.6 },
];
// PORTE TIMIDE : elle s'ouvre quand plus personne ne la regarde (il faut lui
// tourner le dos et reculer). TIMIDE_U0 → TIMIDE_U : l'antichambre.
export const TIMIDE_U0 = 39.8, TIMIDE_U = 47;
// Mauvais réceptacle : la pièce réagit. 'negatif' passe tout seul ; 'renverse'
// (le sol devient plafond) attend qu'on touche l'interrupteur.
export const EFFETS = { serveur: ['negatif', 14_000], corbeille: ['renverse', 60_000] };
export const INTERRUPTEUR = { u: 52.6, v: -2.2 }; // position au sol UNE FOIS la pièce retournée
// « Supprimer coco.png ? » : deux boutons éloignés, comme à l'entrée
export const FINAUX = [{ u: 51, v: -5.2 }, { u: 51, v: 5.2 }];
// LA FOSSE, en ms depuis la chute (V4) : la corde ne descend qu'une fois la
// porte ouverte ; le tigre attaque ; sans corde à `mort`, on repart au début.
// Seul, le Stagiaire la lance toujours à temps (`solo`) — de justesse.
export const FOSSE_MS = { corde: 4500, attaque: 6200, solo: 9200, mort: 10_500 };
export const MORSURES = [6400, 7400, 8400, 9400, 10_300];
// Barrière au milieu des dalles B : le PORTEUR seul voit un symbole sur Coco,
// l'AUTRE seul atteint les leviers. L'information change de sens.
export const VERROU_U = ZONES[1] + 2 * DU;
export const SYMBOLES = ['triangle', 'rond', 'vague', 'croix'];
export const LEVIERS = SYMBOLES.map((id, i) => ({ id, u: ZONES[1] + 0.3 + i * 1.1, v: 5.55 }));
export const PORTEE = 2.8; // distance d'action
const FENETRE = 1600; // ms : les deux boutons à la fois
const MARGE = 0.32; // m : on ne tombe pas pour un orteil

// hachage entier (même tirage chez tous)
function h(a, b, c) {
  let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647 ^ 0x5bd1e995)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

// Chemin d'une zone, en S : un rang droit, un rang qu'on traverse, un droit, un
// qu'on retraverse dans l'autre sens, un droit. (Deux traversées sur des rangs
// voisins se recouvriraient : on pourrait filer tout droit.) Rend un Set des
// colonnes sûres par rang.
export function chemin(graine, zone) {
  for (let essai = 0; ; essai++) {
    const [a, b, c] = [0, 1, 2].map((k) => Math.floor(h(graine + k, zone, essai + 17 * k) * COLS));
    if (Math.abs(a - b) < 2 || Math.abs(b - c) < 2 || (a - b) * (b - c) >= 0 || Math.abs(a - b) + Math.abs(b - c) < 5) continue;
    const suite = (p, q) => new Set(Array.from({ length: Math.abs(p - q) + 1 }, (_, k) => Math.min(p, q) + k));
    return [new Set([a]), suite(a, b), new Set([b]), suite(b, c), new Set([c])];
  }
}

// Dalle sous un point : { zone, rang, col, bord } ou null hors des dalles
export function dalleEn(u, v) {
  for (let zone = 0; zone < 2; zone++) {
    const du = u - ZONES[zone];
    if (du < 0 || du >= RANGS * DU || Math.abs(v) >= W / 2) continue;
    const rang = Math.floor(du / DU), dv = v + W / 2, col = Math.min(COLS - 1, Math.floor(dv / DV));
    const fu = du - rang * DU, fv = dv - col * DV;
    return { zone, rang, col, bord: Math.min(fu, DU - fu, fv, DV - fv) };
  }
  return null;
}
export function dalleSure(graine, zone, rang, col) { return chemin(graine, zone)[rang]?.has(col) ?? false; }

// Conseil vers la prochaine bonne dalle : 'avance' | 'gauche' | 'droite'
// (sens de la marche : u croissant ; gauche = v croissant, voir cocoPng.js)
export function conseil(graine, zone, u, v, ouvert = true) {
  if (zone === 1 && !ouvert && u > VERROU_U - 1.1) return 'stop';
  const ch = chemin(graine, zone);
  const c = Math.max(0, Math.min(COLS - 1, Math.floor((v + W / 2) / DV)));
  const rang = Math.floor((u - ZONES[zone]) / DU);
  if (rang >= RANGS - 1) return 'avance';
  const suivant = ch[Math.max(-1, rang) + 1];
  // colonne commune au rang courant et au suivant : le passage
  const ici = rang >= 0 ? ch[rang] : suivant;
  const but = [...suivant].filter((k) => ici.has(k)).sort((a, b) => Math.abs(a - c) - Math.abs(b - c))[0];
  const milieu = -W / 2 + (but + 0.5) * DV;
  if (Math.abs(v - milieu) < DV * 0.32) return 'avance';
  return v < milieu ? 'gauche' : 'droite';
}

// --- Partie -----------------------------------------------------------------
// phase : 'sas' | 'coco' | 'fini' ; tour 0 (dalles A) ou 1 (dalles B)
// coco : { lieu: 'socle' | 'mains', par }
export function nouvellePartie({ graine, solo = false, now = 0 }) {
  return {
    graine, solo, fosse: null, timide: false, effet: null, phase: 'sas', tour: 0, coco: { lieu: 'socle', par: null },
    dernier: null, symbole: Math.floor(h(graine, 5, 9) * 4), ouvert: false, leviers: 0, levierA: 0, vote: null, chutes: [0, 0], morts: 0, essais: 0, joueurs: [], boutons: [null, null], debut: now, fin: null,
  };
}
export const complet = (g) => g.solo ? g.joueurs.length >= 1 : g.joueurs.length === 2;

export function entrer(g, id) {
  if (g.joueurs.includes(id)) return true;
  if (g.joueurs.length >= (g.solo ? 1 : 2)) return false;
  g.joueurs.push(id);
  return true;
}
export function sortir(g, id) {
  g.joueurs = g.joueurs.filter((j) => j !== id);
  if (g.fosse) { if (g.fosse.id === id || !g.joueurs.length) g.fosse = null; if (g.coco.lieu === 'fosse') g.coco = { lieu: 'socle', par: null }; }
  if (g.coco.par === id) g.coco = { lieu: 'socle', par: null }; // rien n'est perdu : retour au socle
}
const pres = (p, q, r = PORTEE) => Math.hypot(p.u - q.u, p.v - q.v) <= r;

// Chaque action rend un événement { ev, … } à diffuser, ou null (refusée).
export function bouton(g, id, i, pos, now) {
  const fin = g.phase === 'choix', B = fin ? FINAUX : BOUTONS;
  if ((g.phase !== 'sas' && !fin) || !B[i] || !g.joueurs.includes(id) || !pres(pos, B[i])) return null;
  g.boutons[i] = { id, t: now };
  const autre = g.boutons[1 - i];
  const ok = g.solo || (autre && autre.id !== id && now - autre.t <= FENETRE);
  if (!ok) return { ev: 'bouton', i, par: id };
  g.boutons = [null, null];
  if (fin) { finir(g, now); return { ev: 'supprimer', par: id }; }
  g.phase = 'coco';
  g.debut = now;
  return { ev: 'porte', par: id };
}
export function prendre(g, id, pos) {
  if (g.phase !== 'coco' || g.coco.lieu !== 'socle' || !g.joueurs.includes(id) || !pres(pos, SOCLES[g.tour])) return null;
  if (!complet(g)) return { ev: 'refus', motif: 'seul', par: id };
  if (g.tour === 1 && !g.solo && g.dernier === id) return { ev: 'refus', motif: 'echange', par: id };
  g.coco = { lieu: 'mains', par: id };
  return { ev: 'prise', par: id };
}
// Position du porteur : chute s'il pose le pied sur une mauvaise dalle
export function marcher(g, id, pos, now = 0) {
  if (g.coco.par !== id) return null;
  const d = dalleEn(pos.u, pos.v);
  if (!d || d.bord < MARGE) return null;
  if (d.zone === g.tour && dalleSure(g.graine, d.zone, d.rang, d.col)) return null;
  if (d.zone < g.tour) return null; // déjà franchies
  g.chutes[g.tour]++;
  // il TOMBE pour de vrai, avec elle : la partie attend la corde
  g.coco = { lieu: 'fosse', par: null };
  g.fosse = { id, t: now, zone: d.zone, rang: d.rang, col: d.col };
  return { ev: 'chute', par: id, zone: d.zone, rang: d.rang, col: d.col };
}
export const centreDalle = (d) => ({ u: ZONES[d.zone] + (d.rang + 0.5) * DU, v: -W / 2 + (d.col + 0.5) * DV });
// La corde : l'AUTRE la lance du bord du trou. Seul (ou l'autre est parti),
// elle tombe toute seule, au dernier moment.
export function corde(g, id, pos, now) {
  const f = g.fosse;
  if (!f) return null;
  const age = now - f.t, seul = g.solo || g.joueurs.length < 2;
  if (id == null ? !seul || age < FOSSE_MS.solo : id === f.id || age < FOSSE_MS.corde || age >= FOSSE_MS.mort || !g.joueurs.includes(id) || !pres(pos, centreDalle(f), 3.4)) return null;
  g.fosse = null;
  g.coco = { lieu: 'socle', par: null };
  return { ev: 'corde', par: id, pour: f.id };
}
// Trop tard : le tigre a gagné, tout le monde repart du début (mêmes chemins)
export function mourir(g, now) {
  if (!g.fosse || now - g.fosse.t < FOSSE_MS.mort) return null;
  const par = g.fosse.id;
  Object.assign(g, { fosse: null, tour: 0, coco: { lieu: 'socle', par: null }, dernier: null, ouvert: false, timide: false, morts: g.morts + 1 });
  return { ev: 'mort', par };
}
// Porte timide : `postures` = [{ u, avant }], avant = composante du regard vers
// la porte (1 = on la fixe, −1 = on lui tourne le dos). true = elle ose.
export function oser(postures) {
  const la = postures.filter((p) => p.u > TIMIDE_U0 && p.u < TIMIDE_U + 0.9);
  return la.length > 0 && la.every((p) => p.avant < -0.2);
}
export function interrupteur(g, id, pos) {
  if (g.effet?.k !== 'renverse' || !g.joueurs.includes(id) || !pres(pos, INTERRUPTEUR)) return null;
  g.effet = null;
  return { ev: 'endroit', par: id };
}
export function poser(g, id, cible, pos, now = 0) {
  if (g.coco.par !== id) return null;
  if (cible === 'relais') {
    if (g.tour !== 0 || !pres(pos, SOCLES[1])) return null;
    g.tour = 1; g.dernier = id;
    g.coco = { lieu: 'socle', par: null };
    return { ev: 'relais', par: id };
  }
  const r = RECEPTACLES.find((q) => q.id === cible);
  if (!r || g.tour !== 1 || !pres(pos, r)) return null;
  if (g.effet?.k === 'renverse') return null;
  g.essais++;
  if (r.id === 'gobelet') { g.effet = null; g.phase = 'choix'; g.coco = { lieu: 'gobelet', par: null }; return { ev: 'gobelet', par: id }; }
  g.effet = { k: EFFETS[r.id][0], fin: now + EFFETS[r.id][1] };
  return { ev: 'refus', motif: r.id, par: id };
}
export function levier(g, id, i, pos, now) {
  if (g.phase !== 'coco' || g.tour !== 1 || g.ouvert || !g.coco.par || !g.joueurs.includes(id)) return null;
  if (!LEVIERS[i] || now - g.levierA < 900) return null;
  // seul, on montre le symbole au Stagiaire, qui tire le levier
  if (!g.solo && (id === g.coco.par || !pres(pos, LEVIERS[i]))) return null;
  g.levierA = now; g.leviers++;
  if (i === g.symbole) { g.ouvert = true; return { ev: 'verrou', i, par: id }; }
  // le symbole change : essayer les quatre leviers à la suite ne sert à rien
  g.symbole = (g.symbole + 1 + Math.floor(h(g.graine, g.leviers, 31) * 3)) % 4;
  return { ev: 'levier', i, par: id };
}
// Recommencer : seul, tout de suite ; à deux, l'autre doit dire oui (ou aussi)
export function voter(g, id, now) {
  if (!g.joueurs.includes(id)) return null;
  if (g.joueurs.length < 2) return 'oui';
  if (g.vote && g.vote.id !== id && now - g.vote.t < 25_000) return 'oui';
  if (g.vote?.id === id && now - g.vote.t < 4000) return null;
  g.vote = { id, t: now };
  return 'demande';
}
// ABSURDITÉ (0 → 1) : la part du décor que le porteur voit en noix de coco.
// Elle suit l'AVANCÉE dans la pièce, pas le temps : presque rien au départ, un
// tiers au relais, tout au fond. Chaque chute en rajoute un peu.
export function absurdite(tour, u, chutes = 0, porteur = true) {
  const f = (a, b) => Math.max(0, Math.min(1, (u - a) / (b - a)));
  const k = tour === 0 ? 0.02 + 0.33 * f(ZONES[0] - 1, ZONES[0] + RANGS * DU) : 0.28 + 0.72 * f(ZONES[1] - 1, ZONES[1] + RANGS * DU);
  const c = Math.min(0.2, chutes * 0.04);
  return porteur ? Math.min(1, k + c) : tour === 0 ? 0 : 0.05 * f(ZONES[1], ZONES[1] + RANGS * DU) + c * 0.15;
}
export function finir(g, now) {
  g.phase = 'fini'; g.fin = now;
  g.effet = null;
  g.coco = { lieu: 'gobelet', par: null };
}

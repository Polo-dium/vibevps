import { avatarsEnabled } from './avatars.js';

// VISAGES QUI SUIVENT LA VOIX (23/12/2026) : un PNJ de cette liste, dont le
// corps est un avatar Rocketbox, remue les lèvres, te regarde et change
// d'expression pendant que ui/talk.js le fait parler (voix enregistrée, Piper ou
// synthèse du navigateur). Aucun fichier, aucun appel de dessin.
// Pour en ajouter un : `donnerVisage(ctx, id, () => groupe)` là où il est posé
// (id = celui de `ctx.talkTo`). `groupe` peut changer d'un dialogue à l'autre
// (les marchands des marchés) : chaque corps garde son propre visage.

// Le visage d'un avatar déjà posé, animé après chacun de ses gestes (null si le
// personnage est sculpté)
export function visageDe(groupe) { // (un seul visage par corps, quel que soit qui le demande)
  return groupe ? groupe.userData.visage ??= preparerVisage(groupe) : Promise.resolve(null);
}
async function preparerVisage(groupe) {
  const { creerVisage } = await import('./visage.js');
  const visage = creerVisage(groupe);
  if (!visage) return null;
  let avant = 0;
  groupe.userData.apres = () => {
    const t = performance.now();
    visage.appliquer(Math.min(0.1, (t - avant) / 1000));
    avant = t;
  };
  return visage;
}

export function donnerVisage(ctx, id, groupe, { apres } = {}) {
  const prets = new WeakMap(), ATTENTE = {}; // corps → visage préparé
  const regard = () => ctx.camera?.position ?? ctx.playerPos?.();
  const preparer = async () => {
    if (!avatarsEnabled()) throw Error('Palier Bas : personnage sculpté, sans visage articulé');
    let g = groupe();
    for (let i = 0; i < 240 && !g; i++) { await new Promise((r) => setTimeout(r, 500)); g = groupe(); }
    let present = false;
    const visage = await visageDe(g);
    if (!visage) throw Error('Visage indisponible');
    await apres?.(g);
    return {
      montrer() { present = true; visage.regarder(regard); },
      visible: () => present,
      parler: visage.parler,
      exprimer: visage.exprimer,
      masquer() { present = false; visage.regarder(null); visage.parler(null); visage.exprimer('neutre'); },
      liberer() {},
      etat: visage.etat,
      // les yeux du personnage, dans le monde
      tete: () => { const o = g.getObjectByName('Bip01_Head'), p = g.position.clone(); o.getWorldPosition(p); p.y += 0.1; return p; },
    };
  };
  (ctx.visages ??= {})[id] = () => {
    const cle = groupe() ?? ATTENTE; // (avatar pas encore chargé)
    if (!prets.has(cle)) {
      prets.set(cle, preparer().then(
        (v) => { if (cle === ATTENTE) { prets.delete(cle); const g = groupe(); if (g) prets.set(g, Promise.resolve(v)); } return v; },
        (e) => { prets.delete(cle); throw e; },
      ));
    }
    return prets.get(cle);
  };
}

// Une marionnette n'a pas de mâchoire : elle parle avec les bras et la tête.
// `geste` (0 à 1) est lu par qui l'anime.
export function donnerGestes(ctx, id) {
  let lecture = null, present = false, k = 0;
  const v = {
    montrer() { present = true; }, visible: () => present, parler(fn) { lecture = fn; }, exprimer() {},
    masquer() { present = false; lecture = null; }, liberer() {},
  };
  (ctx.visages ??= {})[id] = () => Promise.resolve(v);
  return (dt) => { const n = lecture ? lecture() : 0; k += (n - k) * (1 - Math.exp(-dt / (n > k ? 0.04 : 0.12))); return k; };
}

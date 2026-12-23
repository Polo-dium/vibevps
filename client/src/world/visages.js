import { avatarsEnabled } from './avatars.js';

// VISAGES QUI SUIVENT LA VOIX (23/12/2026) : un PNJ de cette liste, dont le
// corps est un avatar Rocketbox, remue les lèvres, te regarde et change
// d'expression pendant que ui/talk.js le fait parler (voix enregistrée, Piper ou
// synthèse du navigateur). Aucun fichier, aucun appel de dessin.
// Pour en ajouter un : `donnerVisage(ctx, id, () => groupe)` là où il est posé
// (id = celui de `ctx.talkTo`). Prêts à faire : guide, conducteur, supporter
// (missions.js), marchand (marches.js).
export function donnerVisage(ctx, id, groupe, { apres } = {}) {
  let present = false, visage = null, avant = 0, pret = null;
  const regard = () => ctx.camera?.position ?? ctx.playerPos?.();
  const preparer = async () => {
    if (!avatarsEnabled()) throw Error('Palier Bas : personnage sculpté, sans visage articulé');
    const { creerVisage } = await import('./visage.js');
    let g = groupe();
    for (let i = 0; i < 240 && !g; i++) { await new Promise((r) => setTimeout(r, 500)); g = groupe(); }
    visage = g && creerVisage(g);
    if (!visage) throw Error('Visage indisponible');
    await apres?.(g);
    g.userData.apres = () => {
      const t = performance.now();
      visage.appliquer(Math.min(0.1, (t - avant) / 1000));
      avant = t;
    };
    return {
      montrer() { present = true; visage.regarder(regard); },
      visible: () => present,
      parler: visage.parler,
      exprimer: visage.exprimer,
      masquer() { present = false; visage.regarder(null); visage.parler(null); visage.exprimer('neutre'); },
      liberer() {},
      etat: visage.etat,
    };
  };
  (ctx.visages ??= {})[id] = () => (pret ??= preparer().catch((e) => { pret = null; throw e; }));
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

// PRÉSENCES (28/12/2026) : un personnage de Polo debout à sa place, qui respire, regarde alentour, et rien de
// plus : le pilote de chasse près du Rafale de Bron, le soldat qui garde l'aérodrome, le poilu de l'île du
// Souvenir. Chargé à l'approche, animé de près seulement ; humain sculpté au palier Bas.
//   sentinelle(ctx, { nom, avatar, x, y, z, cap, clips, look, variante, etiquette: { label, titre, texte } })
import { avatarsEnabled, buildAvatar, garderVisage } from './avatars.js';
import { buildHuman } from './human.js';
import { varier } from './variantes.js';
import { ouvrirChoix } from '../ui/choix.js';

const PRES = 70, LOIN = 130, TOUR = 11; // m, m, secondes par clip

export function sentinelle(ctx, o) {
  garderVisage(o.avatar);
  let h = null, demande = false, t = o.x % 7, age = 0;
  if (o.etiquette) ctx.interactables?.push({ x: o.x, z: o.z, y: o.y + 1.4, r: 2.6, label: o.etiquette.label, when: () => Boolean(h), action: () => ouvrirChoix({ ...o.etiquette, lecture: true, options: [], annuler: 'Fermer' }) });
  const S = { nom: o.nom, get corps() { return h; }, x: o.x, z: o.z };
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.(); if (!p) return; age += dt; const d = Math.hypot(p.x - o.x, p.z - o.z, p.y - o.y);
    if (!demande) {
      if (age < 4 || d > PRES) return; demande = true;
      (avatarsEnabled() ? buildAvatar(o.avatar) : Promise.reject(Error('sculpté'))).catch(() => buildHuman(o.look ?? {})).then(async (a) => {
        if (o.variante) await varier(a, o.avatar, o.variante).catch(() => {}); h = a; const g = a.group; g.name = o.nom; g.userData.noCull = g.userData.noTile = true; g.position.set(o.x, o.y, o.z); g.rotation.y = o.cap; g.userData.baseY = o.y; ctx.scene.add(g);
      });
      return;
    }
    if (!h) return; const g = h.group; g.visible = d < LOIN; if (d > PRES) return;
    t += dt; g.userData.clip = (o.clips ?? ['wait', null, 'look'])[Math.floor(t / TOUR) % (o.clips?.length ?? 3)]; h.animate(t, 0);
  });
  (ctx.sentinelles ??= []).push(S); return S;
}

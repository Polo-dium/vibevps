// ARTISTES DE LA RUE (28/12/2026, demande de Polo) : qui joue où, et comment ils parlent. Musiciens :
// musiciens.js ; Fernand, la statue vivante : statueVivante.js ; répliques : shared/artistes-textes.js.
import * as THREE from 'three';
import { audio } from '../audio.js';
import { EN } from '../i18n.js';
import { ARTISTES } from '../../../shared/artistes-textes.js';
import { touchesXZ } from '../player/colShape.js';
import { visageDe } from './visages.js';
import { poserGroupe } from './musiciens.js';
import { poserStatue } from './statueVivante.js';
import { lyonXZ } from './squares.js';

/** Un seul parle à la fois : bulle au-dessus de la tête, voix entendue de là où il est, lèvres qui suivent. */
function parleur(ctx) {
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = 176; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); b.center.set(0.5, 0); b.scale.set(3.1, 0.71, 1); b.visible = false; b.name = 'artiste-bulle'; b.userData.noShadow = b.userData.repereJeu = b.userData.noCull = b.userData.noTile = true; ctx.scene.add(b);
  const oreille = new THREE.Vector3(), fwd = new THREE.Vector3(), tete = new THREE.Vector3(), derniers = {}; let en = null, no = 0;
  const ecrire = (t) => { const g = cv.getContext('2d'); g.clearRect(0, 0, 768, 176); g.font = '600 34px system-ui, sans-serif'; const L = ['']; for (const m of t.split(' ')) { if (g.measureText(L.at(-1) + m).width > 690) L.push(''); L[L.length - 1] += m + ' '; } const w = Math.max(...L.map((l) => g.measureText(l.trim()).width)) + 48, h = 22 + L.length * 42, y = 150 - h; g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.roundRect(384 - w / 2, y, w, h, 22); g.moveTo(370, 149); g.lineTo(384, 172); g.lineTo(400, 149); g.fill(); g.fillStyle = '#1b2340'; g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((l, i) => g.fillText(l.trim(), 384, y + 33 + i * 42)); tex.needsUpdate = true; };
  const situation = (g) => { const cam = ctx.camera; cam.getWorldDirection(fwd); oreille.setFromMatrixPosition(cam.matrixWorld); const dx = g.position.x - oreille.x, dz = g.position.z - oreille.z, d = Math.hypot(dx, dz) || 1, n = Math.hypot(fwd.x, fwd.z) || 1; return [Math.min(1, 3.4 / d) * Math.max(0, 1 - d / 50), 0.75 * (dz * fwd.x - dx * fwd.z) / (d * n) * Math.min(1, d / 2)]; };
  const taire = () => { if (!en) return; en.son?.couper(); en.visage?.parler(null); en = null; b.visible = false; };
  ctx.updatables.push((dt) => { if (!en) return; en.reste -= dt; const g = en.g, o = g.getObjectByName('Bip01_Head'); if (o) { o.getWorldPosition(tete); b.position.set(tete.x, tete.y + 0.36, tete.z); } else b.position.set(g.position.x, g.position.y + 2, g.position.z); b.visible = g.visible && ctx.playerPos().distanceTo(b.position) < 45; en.son?.situer(...situation(g)); if (en.reste <= 0 || en.son?.finie) taire(); });
  return function dire(moment, g, rang = null) {
    const L = ARTISTES[moment]; if (!L || !g) return; let i = rang ?? Math.floor(Math.random() * L.length); if (rang == null && L.length > 1 && i === derniers[moment]) i = (i + 1) % L.length; i = Math.min(L.length - 1, i); derniers[moment] = i; const l = L[i]; taire(); ecrire(EN ? l[2] : l[1]); const n = ++no; en = { g, reste: 1.7 + l[1].length * 0.055, son: null, visage: null }; visageDe(g).then((v) => { if (n === no && en) { en.visage = v; v?.exprimer(l[3]); if (en.son) v?.parler(en.son.signal); } }).catch(() => {});
    if (!EN) audio.parole(`artistes/${moment}_${i}`, ...situation(g)).then((o) => { if (!o) return; if (n !== no || !en) { o.couper(); return; } en.son = o; en.reste = o.duree + 0.4; en.visage?.parler(o.signal); }).catch(() => {});
  };
}

// une place libre et plate autour d'un point : ni mur, ni arbre, ni banc à moins de `r`
export function placeLibre(ctx, x0, z0, r, max = 26) {
  const H = (x, z) => ctx.terrainHeight?.(x, z) ?? 0, y0 = H(x0, z0);
  const libre = (x, z) => { const y = H(x, z); if (Math.abs(y - y0) > 1.2) return false; for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (Math.abs(H(x + a, z + b) - y) > 0.16) return false; for (const c of ctx.colliders.nearby ? ctx.colliders.nearby(x, z, r + 1) : ctx.colliders) if (!c.car && c.maxY > y + 0.12 && c.minY < y + 2 && touchesXZ(c, x, z, r)) return false; return !ctx.surChaussee?.(x, z, r); };
  for (let d = 0; d <= max; d += 1.2) for (let a = 0, n = Math.max(1, Math.round(d * 4)); a < n; a++) { const t = (a / n) * Math.PI * 2, x = x0 + Math.cos(t) * d, z = z0 + Math.sin(t) * d; if (libre(x, z)) return [x, z, H(x, z)]; }
  return null;
}

export function createArtistes(ctx, { parle } = {}) {
  if (!ctx.belleRot || !ctx.statueRoi) return null; const dire = parleur(ctx), o = { dire, groupes: [] }, R = ctx.belleRot, vers = (x, z, a, b) => Math.atan2(-(a - x), -(b - z)); // cap pour regarder (a, b)
  { // Fernand, à vingt pas du Roi, et tourné vers lui
    const [u, v] = [ctx.statueRoi.x, ctx.statueRoi.z], [x0, z0] = R.apply(24, 14), p = placeLibre(ctx, x0, z0, 1.5); if (p) o.statue = poserStatue(ctx, { x: p[0], y: p[2], z: p[1], cap: vers(p[0], p[1], u, v) }, { dire, parle });
  }
  { // Élio, seul avec sa guitare, à l'ombre des platanes de Bellecour
    const [x0, z0] = R.apply(-6, 41), p = placeLibre(ctx, x0, z0, 1.7), [a, b] = R.apply(-6, 10); if (p) o.groupes.push(poserGroupe(ctx, { id: 'guitariste', nom: 'Élio, guitare', emoji: '🎸', morceau: 'quai', x: p[0], y: p[2], z: p[1], cap: vers(p[0], p[1], a, b), etui: [0.15, -1.15, 0.2], merci: 'guitare', gens: [{ avatar: 'male_adult_07', instrument: 'guitare', assis: true, d: [0, 0] }] }, { dire, parle }));
  }
  { // le trio de Margot, place Saint-Jean, devant la cathédrale
    const [x0, z0] = lyonXZ(45.76085, 4.82655, ctx.osmScale ?? 1), p = placeLibre(ctx, x0, z0, 2.4, 34), [a, b] = lyonXZ(45.7608, 4.82725, ctx.osmScale ?? 1);
    if (p) o.groupes.push(poserGroupe(ctx, { id: 'trio', nom: 'Le trio de Margot', emoji: '🪗', morceau: 'valse', decalage: 31, x: p[0], y: p[2], z: p[1], cap: vers(p[0], p[1], a, b), etui: [0.1, -1.5, 0.15], chef: 0, merci: 'trio', gens: [{ avatar: 'female_adult_09', instrument: 'accordeon', d: [0, -0.35] }, { avatar: 'male_adult_02', instrument: 'guitare', assis: true, d: [1.35, 0.1], cap: 0.35, volume: 0.9 }, { avatar: 'male_adult_12', instrument: 'contrebasse', d: [-1.3, 0.25], cap: -0.3, volume: 1.1 }] }, { dire, parle }));
  }
  ctx.artistes = o; return o;
}

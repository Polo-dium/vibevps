#!/usr/bin/env node
// BANC PHOTO (11/12/2026) : photographie la VRAIE ville (lyon-osm.json) en
// des lieux fixes, au palier choisi, de jour et de nuit, pour comparer deux
// versions du rendu sans attendre une capture de Polo.
//
//   1. données : `git fetch origin osm-data && git show FETCH_HEAD:lyon-osm.json
//      > client/public/lyon-osm.json` (branche publiée par l'action osm-data)
//   2. `npm run dev` (serveur 3000 + Vite 5173)
//   3. `node tools/banc-photos.mjs [--url=http://localhost:5173]
//      [--out=banc] [--palier=eleve|moyen|bas] [--heures=jour,nuit]
//      [--lieux=bellecour,saintjean] [--size=1280x720] [--compare] [--frames=40]`
//
// --serie : en pas fixe, réutilise la même ville et les mêmes tirages pour
// les heures jour, nuit, gris. Le changement de météo est local au banc.
// --fixe : neutraliser les ajustements automatiques de portée et de résolution.
// --pas-fixe : inclut --fixe, graine commune et étapes de 50 ms sous Vite.
// --compare : portée fixe et deux rendus de la même pose. Le rendu sans
// regroupement est enregistré dans <out>/avant. CHROME_BIN force le navigateur.
// Playwright + Chrome (rendu logiciel SwiftShader en headless : lent, ~1 à
// 3 s par image en Élevé, mais fidèle). Écrit <out>/<lieu>-<heure>.jpg et
// <out>/stats.json (draw calls, triangles, portée par lieu).
import { REPERE, versMonde } from '../shared/bellecour.js';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d; // tout après le 1er « = » (--query=fov=120)
const URL = arg('url', 'http://localhost:5173');
const QUERY = arg('query', ''); // paramètres en plus (ex. nomatieres)
const OUT = arg('out', 'banc');
const PALIER = arg('palier', 'eleve');
const FRAMES = Number(arg('frames', '40'));
if (!Number.isInteger(FRAMES) || FRAMES < 1) throw new Error('Nombre d’images invalide');
const HEURES = arg('heures', 'jour,nuit').split(',');
const [W, H] = arg('size', '1280x720').split('x').map(Number);

// Playwright : paquet local, sinon installation globale
async function loadPlaywright() {
  try { return await import('playwright'); } catch { /* global */ }
  const root = execSync('npm root -g').toString().trim();
  return import(path.join(root, 'playwright', 'index.mjs'));
}

// Lieux : point de vue = POI `from` (repéré par son id, position lue en jeu →
// suit l'échelle de la carte) + décalage (dx, dz) en mètres ; regard vers le
// POI `to`, ou cap `yaw` (rad, 0 = nord −z, sens trigo) ; tangage `pitch`.
// Ids : voir <out>/pois.json.
// VOYAGE EN TER (terRide.js) : on cherche l'instant où le TER n° 0 arrive à
// quai à Perrache (l'heure du banc suit la vraie horloge) ; à bord, `apres` =
// secondes après le DÉPART, `regard` = quart de tour (1 = fenêtre de gauche)
const terJs = (monter, apres = null, regard = 0, lat = -1.9) => `
  const c = g.ctx, T = c.ter, r = T.runs[0], t0 = (window.__terT0 ??= Date.now());
  c.terRide && c.abortRides.forEach((a) => a());
  let td = t0;
  for (let d = 0; d < r.cycle; d += 1) {
    const e = T.etat(r, t0 / 1000 + d);
    if (e.stop && e.stop.left >= 44 && e.dirS < 0 && e.stop.k === 1) { td = t0 + d * 1000; break; }
  }
  Date.now = () => td + 3000;
  const e = T.etat(r, Date.now() / 1000), p = T.carPose(r, e.s, e.dirS, 1), L = T.MOD - 0.4;
  const cs = Math.cos(p.yaw), sn = Math.sin(p.yaw), lx = ${lat}, lz = -L * 0.3;
  g.controls.teleport(p.x + lx * cs + lz * sn, p.y + 0.1, p.z - lx * sn + lz * cs, g.controls.yaw);
  for (const u of c.updatables) { try { u(0.3); } catch {} }
  if (${monter}) {
    c.interactables.find((i) => /Monter dans le TER/.test(i.label))?.action();
    ${apres == null ? '' : `Date.now = () => td + (45 + ${apres}) * 1000;`}
    for (let k = 0; k < 3; k++) for (const u of c.updatables) { try { u(0.05); } catch {} }
    g.controls.setLook(g.controls.yaw + ${regard} * Math.PI / 2, -0.06);
  }
`;
const BL = (u, v, du, dv, pitch = 0, o = {}) => { const [x, z] = versMonde(u, v), c = Math.cos(REPERE.yaw), s = Math.sin(REPERE.yaw); return { x, z, yaw: Math.atan2(-(du * c + dv * s), du * s - dv * c), pitch, ...o }; };
const LIEUX = {
  // pied des façades en pente (tools/eval-pieds.js, 23/12/2026) : rez-de-chaussée enterrés avant ce jour
  pied1: { x: -40, z: -2837, yaw: -0.62, pitch: 0.05 }, // Croix-Rousse
  pied10: { x: -945, z: -58, yaw: 2.4, pitch: 0.12 }, // Saint-Just, l'ancien pire cas (13 m sous la rue)
  pied2: { x: -141.3, z: -1509.2, yaw: 2.472, pitch: 0.05 }, // pentes
  pied3: { x: -486.4, z: -1522.4, yaw: 0.982, pitch: 0.05 }, // pentes, face au quai
  pied4: { x: -546.9, z: -830.3, yaw: 0.514, pitch: 0.05 }, // Saint-Paul
  pied5: { x: 364.7, z: -1352.9, yaw: 1.588, pitch: 0.05 }, // bas des pentes
  pied6: { x: -1569.2, z: 313.4, yaw: 2.042, pitch: 0.05 }, // Saint-Just
  pied7: { x: -920.4, z: 267.5, yaw: -1.268, pitch: 0.05 }, // Saint-Georges
  pied8: { x: -480.8, z: -389.4, yaw: -2.372, pitch: 0.05 }, // Vieux Lyon
  pied9: { x: -640.2, z: -284.9, yaw: 0.332, pitch: 0.05 }, // Fourvière
  // pentes de Fourvière : escaliers et chemins (données du 17/12/2026), bois des balmes
  pentes1: { x: -1176, z: -657, hauteur: 200, yaw: -1.57, pitch: -0.95 },
  pentes2: { x: -928, z: -586, yaw: -1.57, pitch: -0.15 },
  balme: { from: 'basilique', dx: 200, dz: 60, yaw: -1.57, pitch: -0.08 },
  // descente de VTT de la Sarra (vtt.js, pisteVtt.js) : plan, départ, épingles, saut, vue de la ville
  vttplan: { x: -1235, z: -690, hauteur: 235, yaw: 0, pitch: -1.5 },
  vttdepart: { x: -1308, z: -611, yaw: -2.75 + 3.1416, pitch: -0.12 },
  vttair: { x: -1180, z: -640, hauteur: 128, yaw: 0.75, pitch: -0.5 },
  vttsaut: { x: -1239, z: -712, yaw: -1.2, pitch: -0.15 },
  // transition arbres proches / lointains (captures de Polo du 22/12/2026, --meteo=neige)
  arbres1: { x: -505, z: -292, hauteur: 118, to: 'basilique', from: 'basilique', pitch: -0.28 },
  arbres2: { x: -475, z: -259, hauteur: 112, to: 'basilique', from: 'basilique', pitch: -0.3 },
  fourvsud: { from: 'basilique', dx: 60, dz: 620, hauteur: 210, to: 'basilique', pitch: -0.38 }, // la colline boisée, vue du sud (capture de Polo)
  fourvest: { from: 'basilique', dx: 520, dz: 120, hauteur: 230, to: 'basilique', pitch: -0.5 }, // comme Google Earth, depuis l'est
  fourvpres: { from: 'basilique', dx: 300, dz: 40, hauteur: 120, to: 'basilique', pitch: -0.35 },
  balmeair: { from: 'basilique', dx: 420, dz: 0, hauteur: 190, yaw: 1.57, pitch: -0.42 },
  croixair: { x: -150, z: -1250, hauteur: 230, yaw: 0, pitch: -0.55 },
  bandeair: { x: -1080, z: -330, hauteur: 260, yaw: 0, pitch: -0.75 },
  toitsair: { x: 40, z: -260, hauteur: 170, yaw: 0, pitch: -0.9 }, // vrais toits (toitsReels.js) : la Presqu'île d'en haut
  toitsbas: { x: 120, z: -380, hauteur: 75, yaw: 0.6, pitch: -0.42 }, // toits de près, en biais
  toitsvieux: { x: -300, z: -120, hauteur: 95, yaw: -1.4, pitch: -0.5 }, // Vieux Lyon et Fourvière
  toitpres: { x: 150, z: -330, hauteur: 34, yaw: 0.6, pitch: -0.55 }, // tuiles et pignons de près
  choulans: { x: -1018, z: 414, yaw: 0, pitch: -0.12 }, // montée de Choulans (capture de Polo, 18/12)
  choulansair: { x: -1018, z: 414, hauteur: 90, yaw: 0, pitch: -1.5 }, // la montée vue d'en haut
  choulans1: { x: -1460, z: -67, yaw: 3.14, pitch: -0.1 }, // carrefour en pente, voitures (capture de Polo)
  // mur des pionniers, à côté de la salle d'arcade (murPionniers.js), et le bureau de Jean-Mi (geek.js), 28/12/2026
  pionniers: { x: 67.3, z: 64.2, yaw: 2.56, pitch: 0.03 }, pionniersdos: { x: 58.3, z: 78.3, yaw: -0.51, pitch: 0.03 }, pionniersloin: { x: 78.1, z: 51.3, yaw: 2.75, pitch: 0.06 },
  bellecourpolo: { x: -8, z: 11, yaw: 0, pitch: -0.35 }, // stabilisé de Bellecour (capture de Polo, bandes noires)
  burdeau: { x: -40, z: -1381, yaw: 1.4, pitch: -0.2 }, // rue Burdeau (23 %) : voitures garées penchées sur la pente
  // MONTS D'OR (--query=ville=montsdor, world/montsdor.js) : mètres réels, Limonest à l'ouest
  ordepart: { x: 0, z: 0, js: 'const s = g.ctx.villeSpawn; g.controls.teleport(s.x, s.y, s.z, s.ry); g.controls.setLook(s.ry + 0.35, -0.05);' },
  orair: { x: -2350, z: 420, hauteur: '+230', yaw: -0.95, pitch: -0.3 }, // Limonest et la montée
  orlacets: { x: -1900, z: -420, hauteur: '+150', yaw: -1.35, pitch: -0.5 },
  orchateau: { x: -1588, z: -20, hauteur: '+14', yaw: -0.85, pitch: -0.1 },
  orchateau2: { x: -1534, z: -61, yaw: -0.785, pitch: 0.12 }, // sur la terrasse, face au portail
  orcour: { x: -1512, z: -83, yaw: -1.6, pitch: 0.2 },
  orroute: { x: 0, z: 0, js: 'const C = g.ctx.course.data, i = 560, x = C.xs[i], z = C.zs[i], y = Math.atan2(C.xs[i] - C.xs[i + 6], C.zs[i] - C.zs[i + 6]); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.2, z, y); g.controls.setLook(y, -0.05);' },
  orroute2: { x: 0, z: 0, js: 'const C = g.ctx.course.data, i = 1080, x = C.xs[i], z = C.zs[i], y = Math.atan2(C.xs[i] - C.xs[i + 6], C.zs[i] - C.zs[i + 6]); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.2, z, y); g.controls.setLook(y, -0.05);' },
  orstand: { x: -1753, z: -309, yaw: Math.PI / 2, pitch: -0.05 },
  // carrière de Couzon (les vues des photos de Polo : d'avion, du sud, d'en face)
  // le fort des Gones (ville=montsdor) : world/fort/plan.js donne les cotes
  ftair: { x: -300, z: -130, yaw: -0.75, pitch: -0.12, hauteur: 645 },
  ftboule: { x: -223, z: -216, yaw: -0.76, pitch: 0.16 },
  ftportail: { x: -399, z: -268, yaw: -1.4, pitch: 0.08 },
  ftbouche: { x: -180, z: 170, yaw: 0.22, pitch: 0.12 },
  fthaut: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('haut');  g.controls.teleport(-370, 527.35, -264, -1.62); g.controls.setLook(-1.62, 0.0);" },
  ftassis: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('commande'); g.controls.teleport(-206.6, 495.6, -298.0, 0); g.controls.setLook(1.35, -0.12); await new Promise((r) => setTimeout(r, 4000));" },
  ftmornant: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('haut'); const [x, y, z, c] = F.gens.POSTES.mornant.p, d = 1.7; g.controls.teleport(x - Math.sin(c) * d, y + 0.05, z - Math.cos(c) * d, 0); g.controls.setLook(c + Math.PI, 0.02); for (let i = 0; i < 60 && !F.gens.gens.mornant.av; i++) await new Promise((r) => setTimeout(r, 300));" },
  ftbrindas: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('commande'); const [x, y, z, c] = F.gens.POSTES.brindas.p, d = 1.7; g.controls.teleport(x - Math.sin(c) * d, y + 0.05, z - Math.cos(c) * d, 0); g.controls.setLook(c + Math.PI, 0.02); for (let i = 0; i < 60 && !F.gens.gens.brindas.av; i++) await new Promise((r) => setTimeout(r, 300));" },
  ftzita: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('hangar'); const [x, y, z, c] = F.gens.POSTES.zita.p, d = 2.0; g.controls.teleport(x - Math.sin(c) * d, y + 0.05, z - Math.cos(c) * d, 0); g.controls.setLook(c + Math.PI, 0.02); for (let i = 0; i < 60 && !F.gens.gens.zita.av; i++) await new Promise((r) => setTimeout(r, 300));" },
  ftoctave: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('cage'); F.e.verre = F.verre.cible = 613.6; F.faire('boule'); const [x, y, z, c] = F.gens.POSTES.octave.p, d = 1.7; g.controls.teleport(x - Math.sin(c) * d, y + 0.05, z - Math.cos(c) * d, 0); g.controls.setLook(c + Math.PI, 0.02); for (let i = 0; i < 60 && !F.gens.gens.octave.av; i++) await new Promise((r) => setTimeout(r, 300));" },
  ftvernaison: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('labo'); const [x, y, z, c] = F.gens.POSTES.vernaison.p, d = 1.6; g.controls.teleport(x - Math.sin(c) * d, y + 0.05, z - Math.cos(c) * d, 0); g.controls.setLook(c + Math.PI, 0.02); for (let i = 0; i < 60 && !F.gens.gens.vernaison.av; i++) await new Promise((r) => setTimeout(r, 300));" },
  ftsoucieu: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('infirmerie'); const [x, y, z, c] = F.gens.POSTES.soucieu.p, d = 1.7; g.controls.teleport(x - Math.sin(c) * d, y + 0.05, z - Math.cos(c) * d, 0); g.controls.setLook(c + Math.PI, 0.02); for (let i = 0; i < 60 && !F.gens.gens.soucieu.av; i++) await new Promise((r) => setTimeout(r, 300));" },
  ftgarde: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('haut');  g.controls.teleport(-318.5, 527.35, -263, 1.25); g.controls.setLook(1.25, 0.0);" },
  ftpuits: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('haut');F.faire('puits');  g.controls.teleport(-289, 527.35, -258, -1.2); g.controls.setLook(-1.2, -0.1);" },
  ftgalerie: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('galerie');F.faire('puits');F.faire('place'); F.e.monte = F.monte.cible = 496; g.controls.teleport(-272, 496.05, -260.5, -1.52); g.controls.setLook(-1.52, 0.02);" },
  ftplace: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('galerie');F.faire('place');F.faire('couloir');F.faire('sasHangar');F.faire('cage');  g.controls.teleport(-212.3, 496.05, -263.5, -1.5); g.controls.setLook(-1.5, 0.14);" },
  ftplace2: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('galerie');F.faire('place');F.faire('couloir');F.faire('sasHangar');F.faire('cage');  g.controls.teleport(-181.5, 496.05, -249.5, 0.9); g.controls.setLook(0.9, 0.1);" },
  ftcommande: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('commande');F.faire('place');  g.controls.teleport(-192.4, 496.05, -289.5, 0.05); g.controls.setLook(0.05, -0.06);" },
  ftcommande2: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('commande');F.faire('place');  g.controls.teleport(-206.5, 494.25, -312.5, -2.3); g.controls.setLook(-2.3, 0.05);" },
  ftcouloir: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('couloir');F.faire('place');  g.controls.teleport(-175, 496.05, -261, -1.6); g.controls.setLook(-1.6, 0.0);" },
  ftlabo: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('labo');F.faire('couloir');  g.controls.teleport(-157, 496.05, -268.4, -0.35); g.controls.setLook(-0.35, -0.05);" },
  ftlit: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('infirmerie'); await F.pieces.infirmerie.objets; g.controls.teleport(-159.4, 496.05, -246.6, 2.5); g.controls.setLook(2.5, -0.35);" },
  ftradio: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('infirmerie'); await F.pieces.infirmerie.objets; g.controls.teleport(-151.6, 496.05, -252.2, -2.0); g.controls.setLook(-2.0, -0.12);" },
  ftmoteur: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('hangar'); await F.pieces.hangar.objets; g.controls.teleport(-180.2, 496.05, -198.2, -2.0); g.controls.setLook(-2.0, -0.2);" },
  ftatelier: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('hangar'); await F.pieces.hangar.objets; g.controls.teleport(-184, 496.05, -201, -2.1); g.controls.setLook(-2.1, -0.05);" },
  ftmoteur2: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('hangar'); await F.pieces.hangar.objets; g.controls.teleport(-179.4, 496.05, -197.4, -2.05); g.controls.setLook(-2.05, -0.12);" },
  ftlit2: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('infirmerie'); await F.pieces.infirmerie.objets; g.controls.teleport(-160.2, 496.05, -245.4, 2.55); g.controls.setLook(2.55, -0.55);" },
  ftradio2: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('infirmerie'); await F.pieces.infirmerie.objets; g.controls.teleport(-150.2, 496.05, -250.9, -1.57); g.controls.setLook(-1.57, 0.02);" },
  ftservante: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('hangar'); await F.pieces.hangar.objets; g.controls.teleport(-177.2, 496.05, -191.2, -1.8); g.controls.setLook(-1.8, -0.35);" },
  ftinfirmerie: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('infirmerie');F.faire('couloir');  g.controls.teleport(-153.5, 496.05, -256, 2.7); g.controls.setLook(2.7, -0.05);" },
  ftmess: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('mess');F.faire('couloir');  g.controls.teleport(-126, 496.05, -267.6, 0.12); g.controls.setLook(0.12, -0.04);" },
  ftchambree: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('chambree');F.faire('couloir');  g.controls.teleport(-125.5, 496.05, -256, 2.7); g.controls.setLook(2.7, -0.05);" },
  ftsilo: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('silo');F.faire('couloir'); F.badge = 3; g.controls.teleport(-111, 496.05, -262, -1.57); g.controls.setLook(-1.57, 0.02);" },
  fthangar: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('hangar');F.faire('piste');F.faire('sasHangar');  g.controls.teleport(-206, 496.05, -202, -2.7); g.controls.setLook(-2.7, 0.06);" },
  fthangar2: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('hangar');F.faire('piste');F.faire('sasHangar');  g.controls.teleport(-214, 501.25, -186, -2.1); g.controls.setLook(-2.1, -0.12);" },
  ftpiste: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('hangar');F.faire('piste');  g.controls.teleport(-193.5, 496.05, -70, 3.1); g.controls.setLook(3.1, 0.02);" },
  ftenvol: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('hangar');F.faire('piste'); F.portes.piste.ouvrir(); F.portes.piste.k = 0.98; g.controls.teleport(-195.5, 496.05, 72, 3.14); g.controls.setLook(3.14, 0.02);" },
  ftronde: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('boule');F.faire('cage'); F.e.verre = F.verre.cible = 613.6; g.controls.teleport(-186, 613.65, -249.5, 2.75); g.controls.setLook(2.75, -0.06);" },
  ftdansboule: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('boule');F.faire('cage'); F.e.verre = F.verre.cible = 613.6; g.controls.teleport(-185.6, 613.65, -259.5, -1.35); g.controls.setLook(-1.35, 0.3);" },
  ftverre: { x: 0, z: 0, js: "const F = g.ctx.fort; F.faire('place');F.faire('cage');F.faire('boule'); F.e.verre = 560; F.verre.cible = 613.6; F.verre.v = 0; g.controls.teleport(-195, 560.05, -262, -1.57); g.controls.setLook(-1.57, 0.02);" },
  czavion: { x: 2392, z: -1672, yaw: 1.72, pitch: -0.42, hauteur: 300 },
  czsud: { x: 2247, z: -1622, yaw: -0.18, pitch: 0.2 },
  czface: { x: 2322, z: -1706, yaw: Math.PI / 2, pitch: 0.12, hauteur: 214 },
  czpied: { x: 2291, z: -1690, yaw: 1.15, pitch: 0.42 },
  czfente: { x: 2256.4, z: -1691, yaw: 0.0, pitch: 0.42 },
  czhaut: { x: 2267.4, z: -1709.8, yaw: 0.5, pitch: -0.12 },
  czbiv: { x: 2263.4, z: -1717.4, yaw: -2.75, pitch: -0.12 },
  czfleur: { x: 2268.4, z: -1715.8, yaw: -0.95, pitch: -0.28 },
  czloin: { x: 2760, z: -1500, yaw: 1.25, pitch: -0.12, hauteur: 300 },
  czdessus: { x: 2290, z: -1690, yaw: 1.2, pitch: -1.25, hauteur: 380 },
  orepingle: { x: -1722, z: -339, yaw: 1.75, pitch: -0.02 },
  orlyon: { x: -60, z: 420, hauteur: '+70', yaw: Math.PI + 0.12, pitch: -0.1 }, // Lyon depuis le Mont Thou
  oralpes: { x: 500, z: 300, hauteur: '+60', yaw: -1.6, pitch: -0.05 }, // les Alpes, au-dessus de la Saône
  orvillage: { x: -82, z: 2999, yaw: 0.4, pitch: 0.02 }, // Saint-Didier
  orpoley: { x: 60, z: -2010, hauteur: '+40', yaw: 0.6, pitch: -0.35 }, // Poleymieux
  orbois: { x: -700, z: -560, yaw: 1.2, pitch: 0 },
  // CHAMONIX (?ville=chamonix, world/montagne.js) : mètres réels, Mont Blanc au sud (z ≈ +10 km)
  chamonix: { x: -7.7, z: 17.1, js: 'const s = g.ctx.villeSpawn; g.controls.setLook(s.ry, 0.15);' }, // le bourg (départ du jeu), vue vers le Mont Blanc
  chamair: { x: 600, z: -2600, hauteur: '+420', yaw: Math.PI + 0.25, pitch: -0.12 }, // la vallée d'en haut, le massif en face
  chamhaut: { x: -6000, z: -9000, hauteur: '+1800', yaw: 2.55, pitch: -0.22 }, // grand panorama : vallée + massif
  chamglacier: { x: -1500, z: 6200, hauteur: '+250', yaw: Math.PI, pitch: -0.05 }, // au-dessus des glaciers, vers le sommet
  chammidi: { x: -2444, z: -1135, hauteur: '+3', yaw: -2.7, pitch: 0.02 }, // depuis le Brévent : les aiguilles de Chamonix (carte postale)
  // téléphérique de l'Aiguille du Midi : à bord (2e tronçon) puis au sommet
  chamtph2: { x: 1200, z: 2500, js: 'const r = g.ctx.remontees; const i = r.lines.findIndex((l) => /TPH Aiguille du Midi/.test(l.n)); r.monter(i, 1); r.ride.s = r.lines[i].L * 0.55; r.ride.lx = 1.1; r.ride.lz = -1.6; await new Promise((q) => setTimeout(q, 400)); g.controls.setLook(g.controls.yaw - 1.0, -0.25);' }, // dans la benne, près d'une vitre ouverte
  chamtph: { x: 1200, z: 2500, js: 'const r = g.ctx.remontees; const i = r.lines.findIndex((l) => /TPH Aiguille du Midi/.test(l.n)); r.monter(i, 1); r.ride.s = r.lines[i].L * 0.55;' },
  chamcable: { x: 600, z: 1500, hauteur: '+120', yaw: -2.9, pitch: 0.25 }, // les câbles du Plan de l'Aiguille vus de côté
  chambosse: { x: -1500, z: 6200, js: 'const c = g.ctx.bosses.liste.filter((b) => b.type === 0 && b.s > 1.2).sort((a, b) => Math.hypot(a.x + 1500, a.z - 6200) - Math.hypot(b.x + 1500, b.z - 6200))[0]; const x = c.x + c.dx * 9 - c.dz * 24, z = c.z + c.dz * 9 + c.dx * 24; const a = Math.atan2(x - c.x + c.dx * 6, z - c.z + c.dz * 6); g.controls.teleport(x, g.ctx.montagne.H(x, z) + 0.2, z, a); g.controls.setLook(a, -0.05); await new Promise((r) => setTimeout(r, 1500));' }, // un grand tremplin de glacier, de profil
  chambosse2: { x: -1500, z: 6200, js: 'const c = g.ctx.bosses.liste.filter((b) => b.type === 0 && b.s > 1.2).sort((a, b) => Math.hypot(a.x + 1500, a.z - 6200) - Math.hypot(b.x + 1500, b.z - 6200))[0]; const x = c.x - c.dx * 40, z = c.z - c.dz * 40; const a = Math.atan2(-c.dx, -c.dz); g.controls.teleport(x, g.ctx.montagne.H(x, z) + 0.2, z, a); g.controls.setLook(a, -0.2); await new Promise((r) => setTimeout(r, 1500));' }, // le même, vu par le skieur qui arrive
  chambosses: { x: -1500, z: 6200, hauteur: '+60', yaw: Math.PI, pitch: -0.45 }, // les bosses du glacier vues de haut
  chammoto: { x: 0, z: 0, js: 'const s = g.ctx.motoneige.spots[0]; const a = s.yaw + 2.4; const x = s.x + Math.sin(a) * 4.5, z = s.z + Math.cos(a) * 4.5; g.controls.teleport(x, g.ctx.montagne.H(x, z) + 0.2, z, a); g.controls.setLook(a, -0.22); await new Promise((r) => setTimeout(r, 1500));' }, // les motoneiges garées dans le bourg
  chammotobord: { x: 0, z: 0, js: 'const S = g.ctx.motoneige.spots; g.ctx.motoneige.descendre(); const i = S.findIndex((s) => s.ou === "altitude"); g.controls.teleport(S[i].x + 2, g.ctx.montagne.H(S[i].x + 2, S[i].z) + 0.2, S[i].z, 0); await new Promise((r) => setTimeout(r, 3000)); g.ctx.motoneige.etat.vue = "bord"; g.ctx.motoneige.monter(i); await new Promise((r) => setTimeout(r, 2500)); g.controls.setLook(g.controls.yaw, -0.25); await new Promise((r) => setTimeout(r, 500));' }, // en selle, vue à bord
  chammotoautre: { x: 0, z: 0, js: "const s = g.ctx.motoneige.spots[0], H = g.ctx.montagne.H; const x = s.x + 5, z = s.z + 8, y = H(x, z), O = 0; const cx = x + 4, cz = z + 3.5, a = Math.atan2(cx - x, cz - z); g.controls.teleport(cx, H(cx, cz) + 0.2, cz, a); g.controls.setLook(a, -0.2); const st = () => g.net.inject({ t: 'states', s: [['m1', x + O, y, z, 0.6, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0, 32, 0, 0]] }); g.net.inject({ t: 'pjoin', id: 'm1', name: 'Motard', p: [x + O, y, z], ry: 0, bot: 1 }); for (let k = 0; k < 30; k++) { st(); await new Promise((r) => setTimeout(r, 120)); }" }, // un autre joueur sur sa motoneige (faux joueur)
  chammotoautre2: { x: 0, z: 0, js: "const s = g.ctx.motoneige.spots[0], H = g.ctx.montagne.H; const x = s.x + 5, z = s.z + 8, y = H(x, z), O = 0; const cx = x + 1.3, cz = z - 2.2, a = Math.atan2(cx - x, cz - z); g.controls.teleport(cx, H(cx, cz) + 0.2, cz, a); g.controls.setLook(a, -0.2); const st = () => g.net.inject({ t: 'states', s: [['m1', x + O, y, z, 0.6, 0, 0, 0.6, 0, 0, 0, 0, 0, 0, 0, 0, 32, 0, 0]] }); g.net.inject({ t: 'pjoin', id: 'm1', name: 'Motard', p: [x + O, y, z], ry: 0, bot: 1 }); for (let k = 0; k < 30; k++) { st(); await new Promise((r) => setTimeout(r, 120)); }" }, // le même, de près et de trois quarts avant : ses mains sur le guidon
  chammotoroule: { x: 0, z: 0, js: 'const c = g.ctx, S = c.motoneige.spots; c.motoneige.descendre(); const i = S.findIndex((s) => s.ou === "altitude"); g.controls.teleport(S[i].x + 2, c.montagne.H(S[i].x + 2, S[i].z) + 0.2, S[i].z, 0); await new Promise((r) => setTimeout(r, 3500)); c.motoneige.etat.vue = "dos"; c.motoneige.monter(i); const ax = c.moveAxes; c.moveAxes = () => ({ fwd: 1, strafe: 0 }); for (let k = 0; k < 150; k++) { g.controls.update(1 / 30); for (const u of c.updatables) u(1 / 30); } g.controls.setLook(g.controls.yaw + 0.55, 0); await new Promise((r) => setTimeout(r, 250));' }, // plein gaz, vue de dos : gerbe et traces
  chamforet: { x: -886, z: -706, yaw: 0.3, pitch: -0.18 }, // piste en forêt (Polo : neige verte, dessous des sapins)
  chammotobraque: { x: 0, z: 0, js: 'const c = g.ctx, S = c.motoneige.spots; c.motoneige.descendre(); const i = S.findIndex((s) => s.ou === "altitude"); g.controls.teleport(S[i].x + 2, c.montagne.H(S[i].x + 2, S[i].z) + 0.2, S[i].z, 0); await new Promise((r) => setTimeout(r, 3000)); c.motoneige.etat.vue = "bord"; c.motoneige.monter(i); const ax = c.moveAxes; c.moveAxes = () => ({ fwd: 0, strafe: 1 }); await new Promise((r) => setTimeout(r, 1500)); g.controls.setLook(g.controls.yaw, -0.45); await new Promise((r) => setTimeout(r, 500)); c.moveAxes = ax;' }, // à bord, guidon braqué à DROITE, regard vers les mains
  chammotodos: { x: 0, z: 0, js: 'const S = g.ctx.motoneige.spots; g.ctx.motoneige.descendre(); g.ctx.motoneige.etat.vue = "dos"; const i = S.findIndex((s) => s.ou === "altitude"); g.controls.teleport(S[i].x + 2, g.ctx.montagne.H(S[i].x + 2, S[i].z) + 0.2, S[i].z, 0); await new Promise((r) => setTimeout(r, 800)); g.ctx.motoneige.monter(i); await new Promise((r) => setTimeout(r, 2500)); g.controls.setLook(g.controls.yaw + 0.9, -0.1); await new Promise((r) => setTimeout(r, 800));' }, // en selle, vue de dos, en altitude
  chammotogants: { x: 0, z: 0, js: 'const S = g.ctx.motoneige.spots; g.ctx.motoneige.descendre(); g.ctx.motoneige.etat.vue = "dos"; const i = S.findIndex((s) => s.ou === "altitude"); g.controls.teleport(S[i].x + 2, g.ctx.montagne.H(S[i].x + 2, S[i].z) + 0.2, S[i].z, 0); await new Promise((r) => setTimeout(r, 800)); g.ctx.motoneige.monter(i); await new Promise((r) => setTimeout(r, 2500)); g.controls.setLook(g.controls.yaw + 1.5, -0.05); g.camera.zoom = 4.5; g.camera.updateProjectionMatrix(); await new Promise((r) => setTimeout(r, 800));' }, // gants de l'avatar vus de près (zoom) — remettre camera.zoom à 1 ensuite
  chamski: { x: -1451, z: -1532, js: 'const H = g.ctx.montagne.H, p = g.controls.position; const gx = H(p.x + 3, p.z) - H(p.x - 3, p.z), gz = H(p.x, p.z + 3) - H(p.x, p.z - 3); g.controls.setLook(Math.atan2(gx, gz), -0.35); g.ctx.glisse.cycleSki(); await new Promise((r) => setTimeout(r, 2500)); g.controls.setLook(g.controls.yaw, -0.45);' }, // à skis sur la Combe Vioz (Brévent)
  chamvol: { x: -2400, z: -1110, js: 'g.controls.setLook(-2.0, -0.1); g.ctx.glisse.decoller(); await new Promise((r) => setTimeout(r, 2500)); g.controls.setLook(-2.0, 0.35);' }, // en parapente depuis le Brévent, la voile au-dessus
  // Lyon : le Mont Blanc aux jumelles depuis Fourvière (voyage.js : carte « visitable… destination ? »)
  jumellesmb: { from: 'belvedere-fourviere', dx: 2, dz: 6, js: 'g.controls.setLook(-1.518, 0.03); g.ctx.voyage.jumelles(true); await new Promise((r) => setTimeout(r, 600));' },
  gareperrache: { x: 0, z: 0, js: 'const gr = g.ctx.voyage.gares.find((x) => x.id === "perrache"); const q = gr.quais[0] ?? gr; g.controls.teleport(q.x, (q.top ?? 0) + 0.3, q.z, 0);' },
  // course Lyon → Mont Blanc (?ville=route, world/routeAlpes.js) — `courseAt(f)` : point du tracé à la fraction f
  routedepart: { x: 0, z: 0, js: 'const sp = g.ctx.villeSpawn; g.controls.teleport(sp.x, sp.y, sp.z, sp.ry); g.controls.setLook(sp.ry + 0.5, -0.08);' },
  routevolant: { x: 0, z: 0, js: 'g.ctx.course.monter(); await new Promise((r) => setTimeout(r, 1500)); g.controls.vehicle.thirdPerson = false; await new Promise((r) => setTimeout(r, 1500));' }, // vue intérieure du coupé (le banc re-rend après la boucle : image fidèle ici)
  routevoiture: { x: 0, z: 0, js: 'g.ctx.course.monter(); await new Promise((r) => setTimeout(r, 2500));' },
  routeair: { x: -1500, z: 300, hauteur: '+260', yaw: -1.82, pitch: -0.3 },
  routeairest: { x: 600, z: 500, hauteur: '+220', yaw: -1.82, pitch: -0.1 },
  routelac: { x: -1405, z: -46, yaw: -2.72, pitch: -0.06 },
  routemb: { x: 1960, z: 98, yaw: -1.876, pitch: 0.12 },
  routearrivee: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((c.sArrivee - 120) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.06);' },
  // tunnels (19/12/2026) : s = abscisse le long du tracé
  routetunnel: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((c.sGrille - 30) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)) + (0); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.02);' },
  routesortie: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((c.tunnels[0].s1 - 60) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)) + (0); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.02);' },
  routetete: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((c.tunnels[0].s1 + 70) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)) + (Math.PI); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.08);' },
  routechatelard: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((c.tunnels[1].s0 - 90) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)) + (0); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.05);' },
  routereveal: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((c.tunnels[1].s1 - 45) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)) + (0); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.1);' },
  routereveal2: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((c.tunnels[1].s1 + 60) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)) + (0); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.1);' },
  routechavants: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((c.tunnels[2].s0 - 80) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)) + (0); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.05);' },
  routegorge: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((1350) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)) + (0); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.03);' },
  routelacets: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round((5600) / c.step); const x = c.xs[i], z = c.zs[i], j = i + 20; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)) + (0); g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, 0.03);' },
  routebarre: { x: -1400, z: 2500, hauteur: '+450', yaw: -1.57, pitch: -0.22 },
  routebarre2: { x: -600, z: -600, hauteur: '+700', yaw: -1.2, pitch: -0.35 },
  routevirage: { x: 0, z: 0, js: 'const c = g.ctx.course.data, i = Math.round(0.62 * c.xs.length); const x = c.xs[i], z = c.zs[i], j = i + 15; const yaw = Math.atan2(-(c.xs[j] - x), -(c.zs[j] - z)); g.controls.teleport(x + 1, g.ctx.terrainHeight(x, z) + 0.3, z, yaw); g.controls.setLook(yaw, -0.02);' },
  // arrivée à Chamonix par le tunnel de la Route Blanche (--query=ville=chamonix)
  chamtunnel: { x: 0, z: 0, js: 'const d = g.ctx.tunnelCham; const x = d.x - d.ux * 30 + d.uz * 2, z = d.z - d.uz * 30 - d.ux * 2; g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z); g.controls.setLook(Math.atan2(-d.ux, -d.uz), 0.04);' },
  chamtunnelair: { x: 0, z: 0, js: 'const d = g.ctx.tunnelCham; const x = d.x - d.ux * 70 + d.uz * 50, z = d.z - d.uz * 70 - d.ux * 50; g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 45, z); g.controls.setLook(Math.atan2(-d.ux, -d.uz) - 0.55, -0.45);' },
  chamsortie: { x: 0, z: 0, js: 'const d = g.ctx.tunnelCham; const x = d.x + d.ux * 70, z = d.z + d.uz * 70; g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z); g.controls.setLook(Math.atan2(d.ux, d.uz), 0);' },
  // tunnel de l'Est (sortie de Lyon vers la route des Alpes)
  tunnelest: { from: 'roi', dx: 0, dz: 0, js: 'const d = g.ctx.voyage.depart; const x = d.x - d.ux * 34 + d.uz * 5, z = d.z - d.uz * 34 - d.ux * 5; g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z); g.controls.setLook(Math.atan2(-d.ux, -d.uz) - 0.12, 0.06);' },
  tunnelestair: { from: 'roi', dx: 0, dz: 0, js: 'const d = g.ctx.voyage.depart; const x = d.x - d.ux * 60 + d.uz * 60, z = d.z - d.uz * 60 - d.ux * 60; g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 55, z); g.controls.setLook(Math.atan2(-d.ux, -d.uz) - 0.6, -0.5);' },
  tunnelestdedans: { from: 'roi', dx: 0, dz: 0, js: 'const d = g.ctx.voyage.depart; const x = d.x + d.ux * 150, z = d.z + d.uz * 150; g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z); g.controls.setLook(Math.atan2(-d.ux, -d.uz), 0);' },
  tunnelestretour: { from: 'roi', dx: 0, dz: 0, js: 'const d = g.ctx.voyage.depart; const x = d.x + d.ux * 60, z = d.z + d.uz * 60; g.controls.teleport(x, g.ctx.terrainHeight(x, z) + 0.3, z); g.controls.setLook(Math.atan2(d.ux, d.uz), 0);' },
  departest: { from: 'roi', dx: 0, dz: 0, js: 'const d = g.ctx.voyage.depart; g.controls.teleport(d.x - 30, g.ctx.terrainHeight(d.x - 30, d.z) + 0.3, d.z, -1.5708); g.controls.setLook(-1.5708, 0.05);' },
  chamtoit1: { x: -1562, z: 1360, yaw: -0.78, pitch: 0.02 }, // chalets de la capture de Polo (toits)
  chamtoit2: { x: 1175, z: 2474, hauteur: '+30', yaw: -1.57, pitch: -0.3 },
  chamgares: { x: 0, z: 0, js: 'const l = g.ctx.remontees.lines.find((x) => /Brévent/.test(x.n)) ?? g.ctx.remontees.lines[0]; const a = l.a0; const H = g.ctx.terrainHeight; const x = a[0] + 40, z = a[2] + 30; g.controls.teleport(x, H(x, z) + 0.3, z); g.controls.setLook(Math.atan2(-(a[0] - x), -(a[2] - z)), 0.15);' },
  chammotomains: { x: 0, z: 0, js: 'const c = g.ctx, S = c.motoneige.spots; c.motoneige.descendre(); const i = S.findIndex((s) => s.ou === "altitude"); g.controls.teleport(S[i].x + 2, c.montagne.H(S[i].x + 2, S[i].z) + 0.2, S[i].z, 0); await new Promise((r) => setTimeout(r, 3000)); c.motoneige.etat.vue = "bord"; c.motoneige.monter(i); await new Promise((r) => setTimeout(r, 1200)); g.controls.setLook(g.controls.yaw, -0.55);' }, // à bord, guidon droit, regard vers les mains (paumes à plat sur les poignées)
  chamarme: { x: -1451, z: -1532, js: 'g.ctx.motoneige?.descendre(); g.ctx.glisse.retirer(); g.controls.setLook(0.6, -0.05); g.weapon.give("m4"); await new Promise((r) => setTimeout(r, 1500));' }, // bras de la vue subjective, arme en main (avant-bras modelés)
  chamskibatons: { x: -1451, z: -1532, js: 'const H = g.ctx.montagne.H, p = g.controls.position; const gx = H(p.x + 3, p.z) - H(p.x - 3, p.z), gz = H(p.x, p.z + 3) - H(p.x, p.z - 3); g.ctx.motoneige?.descendre(); g.ctx.glisse.retirer(); g.controls.setLook(Math.atan2(gx, gz), -0.2); g.ctx.glisse.cycleSki(); await new Promise((r) => setTimeout(r, 900));' }, // skis : bâtons en main, glisse
  chamskischuss: { x: -1451, z: -1532, js: 'const H = g.ctx.montagne.H, p = g.controls.position; const gx = H(p.x + 3, p.z) - H(p.x - 3, p.z), gz = H(p.x, p.z + 3) - H(p.x, p.z - 3); g.ctx.motoneige?.descendre(); g.ctx.glisse.retirer(); g.controls.setLook(Math.atan2(gx, gz), -0.2); g.ctx.glisse.cycleSki(); const M = g.ctx.glisse.etat; await new Promise((r) => setTimeout(r, 300)); M.vx = -Math.sin(M.yaw) * 24; M.vz = -Math.cos(M.yaw) * 24; await new Promise((r) => setTimeout(r, 700));' }, // skis : position de vitesse
  chamskivirage: { x: -1451, z: -1532, js: 'const H = g.ctx.montagne.H, p = g.controls.position; const gx = H(p.x + 3, p.z) - H(p.x - 3, p.z), gz = H(p.x, p.z + 3) - H(p.x, p.z - 3); g.ctx.motoneige?.descendre(); g.ctx.glisse.retirer(); g.controls.setLook(Math.atan2(gx, gz), -0.2); g.ctx.glisse.cycleSki(); const M = g.ctx.glisse.etat; g.ctx.moveAxes = () => ({ fwd: 0, strafe: 1 }); M.vx = -Math.sin(M.yaw) * 9; M.vz = -Math.cos(M.yaw) * 9; await new Promise((r) => setTimeout(r, 500)); g.controls.setLook(g.controls.yaw, -0.5);' }, // skis : virage à droite, mains écartées (laisse moveAxes forcé : à passer en dernier)
  chamskipousse: { x: 0, z: 0, js: 'g.ctx.motoneige?.descendre(); g.ctx.glisse.retirer(); g.ctx.glisse.cycleSki(); g.ctx.moveAxes = () => ({ fwd: 1, strafe: 0 }); await new Promise((r) => setTimeout(r, 1300)); g.controls.setLook(g.controls.yaw, -0.8);' }, // skis : poussée sur les bâtons, pas de patineur (laisse moveAxes forcé : à passer en dernier)
  chamskipose: { x: -1451, z: -1532, js: 'const H = g.ctx.montagne.H, p = g.controls.position; const gx = H(p.x + 3, p.z) - H(p.x - 3, p.z), gz = H(p.x, p.z + 3) - H(p.x, p.z - 3); g.controls.setLook(Math.atan2(gx, gz), -0.35); g.ctx.glisse.cycleSki(); g.ctx.glisse.cycleSki(); await new Promise((r) => setTimeout(r, 1500)); g.controls.setLook(g.controls.yaw, -1.1);' }, // snowboard aux pieds
  chamsommet: { x: -327, z: 10112, js: 'const H = g.ctx.terrainHeight; g.controls.teleport(-327, H(-327, 10112) + 0.5, 10112, 0); g.controls.setLook(0.25, -0.12); await new Promise((r) => setTimeout(r, 1500));' }, // sommet du Mont Blanc, vers Chamonix
  chamgare: { x: 0, z: 0, js: 'const gr = g.ctx.voyage.gares[0]; g.controls.teleport(gr.x, g.ctx.terrainHeight(gr.x, gr.z) + 0.3, gr.z, gr.yaw); g.controls.setLook(gr.yaw + 1.57, 0.12);' },
  chamrue: { x: 60, z: -60, yaw: 0.9, pitch: 0.05 }, // dans les rues du bourg
  // virage appuyé à skis : gerbe de poudreuse et traces derrière soi (neigeFx.js)
  chamcarve: { x: -1451, z: -1532, js: "const c = g.ctx, H = c.montagne.H, p = g.controls.position; const gx = H(p.x + 3, p.z) - H(p.x - 3, p.z), gz = H(p.x, p.z + 3) - H(p.x, p.z - 3); const y0 = Math.atan2(gx, gz); g.controls.setLook(y0, -0.35); c.glisse.cycleSki(); const run = (n) => { for (let k = 0; k < n; k++) for (const u of c.updatables) { try { u(0.05); } catch {} } }; run(50); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd' })); run(9); g.controls.setLook(g.controls.yaw + 0.55, -0.42);" },
  // heures imposées (globalThis.__forcePhase : 0 = aube, 0,25 = midi, 0,5 = coucher) — à passer en dernier
  chamsoir: { x: 600, z: -2600, hauteur: '+420', yaw: Math.PI + 0.25, pitch: -0.12, js: 'globalThis.__forcePhase = 0.468; await new Promise((r) => setTimeout(r, 1500));' }, // couchant : ombres des versants, alpenglow
  chamaube: { x: 2600, z: -1500, hauteur: '+260', yaw: 2.2, pitch: -0.1, js: 'globalThis.__forcePhase = 0.03; await new Promise((r) => setTimeout(r, 1500));' },
  chamfumee: { x: -7.7, z: 17.1, hauteur: '+16', js: 'const s = g.ctx.villeSpawn; g.controls.setLook(s.ry + 0.9, -0.12);' }, // les toits du bourg : souches de cheminée et fumées
  chamnuit: { x: -7.7, z: 17.1, js: 'globalThis.__forcePhase = 0.75; const s = g.ctx.villeSpawn; g.controls.setLook(s.ry, 0.2); await new Promise((r) => setTimeout(r, 1500));' }, // guirlandes du bourg
  chamtraces: { x: -1451, z: -1532, js: "globalThis.__forcePhase = 0.3; const c = g.ctx, H = c.montagne.H, p = g.controls.position; const gx = H(p.x + 3, p.z) - H(p.x - 3, p.z), gz = H(p.x, p.z + 3) - H(p.x, p.z - 3); const y0 = Math.atan2(gx, gz); g.controls.setLook(y0, -0.35); c.glisse.cycleSki(); const run = (n) => { for (let k = 0; k < n; k++) for (const u of c.updatables) { try { u(0.05); } catch {} } }; run(40); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd' })); run(10); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', key: 'd' })); run(14); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'a' })); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', key: 'a' })); run(12); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ', key: 'a' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyA', key: 'a' })); run(14); c.glisse.cycleSki(); c.glisse.cycleSki(); const q = g.controls.position; g.controls.teleport(q.x, q.y + 7, q.z, 0); g.controls.setLook(g.controls.yaw + Math.PI, -0.5);" }, // traces laissées dans la neige, vues d'un peu plus haut
  // banc des effets de glisse : un skieur fictif dessine des S devant la caméra (traces + gerbes), à passer avec --frames=3
  chamfx: { x: -1451, z: -1532, js: "const c = g.ctx, H = c.montagne.H, p = g.controls.position; const gx = H(p.x + 3, p.z) - H(p.x - 3, p.z), gz = H(p.x, p.z + 3) - H(p.x, p.z - 3); const y0 = Math.atan2(gx, gz); g.controls.setLook(y0, -0.3); const dx = -Math.sin(y0), dz = -Math.cos(y0); for (let i = 0; i < 110; i++) { const s = 3 + i * 0.3, lat = Math.sin(i * 0.12) * 3, x = p.x + dx * s - dz * lat, z = p.z + dz * s + dx * lat, lv = Math.cos(i * 0.12) * 7; c.glisse.fx.step(0.03, { x, y: H(x, z), z, fx: dx, fz: dz, vx: dx * 10 - dz * lv, vz: dz * 10 + dx * lv, air: false, board: false }); }" },
  chamvallee: { x: 2600, z: -1500, hauteur: '+260', yaw: 2.2, pitch: -0.1 }, // la vallée en enfilade vers l'aval, ombres des versants
  ruesair: { x: 640, z: 60, hauteur: 140, yaw: 0.6, pitch: -0.95 }, // rive gauche vue d'en haut : largeurs des rues (voies OSM)
  ruesbas: { x: 700, z: 120, hauteur: 22, yaw: 0.3, pitch: -0.35 }, // une avenue de la rive gauche à 22 m : voies et marquage
  sousbois: { from: 'basilique', dx: 260, dz: -40, yaw: -1.2, pitch: -0.18 },
  // vie des rues (passersby.js) : scènes de passants — groupes qui discutent, solitaires occupés
  pnj0: { from: 'roi', dx: 0, dz: -300, js: 'const c = g.ctx, W = (ms) => new Promise((r) => setTimeout(r, ms)); await W(9000); { const q = g.controls.position; g.controls.teleport(q.x + 260, q.y + 2, q.z + 40, 0); } await W(6000); let sc = null; for (let k = 0; k < 40; k++) { sc = c.passersby.scenes[0]; if (sc && sc.seg && sc.members.every((m) => m.h.isAvatar && m.h.group.visible)) break; await W(1000); } const s = sc.seg, tx = -s.n[1], tz = s.n[0], px = sc.x - s.n[0] * 3.4 + tx * 0.0, pz = sc.z - s.n[1] * 3.4 + tz * 0.0; g.controls.teleport(px, (c.terrainHeight(px, pz) ?? 0) + 0.05, pz, 0); g.controls.setLook(Math.atan2(-(sc.x - px), -(sc.z - pz)), -0.06); await W(3500);' },
  pnj1: { from: 'roi', dx: 0, dz: -300, js: 'const c = g.ctx, W = (ms) => new Promise((r) => setTimeout(r, ms)); await W(9000); { const q = g.controls.position; g.controls.teleport(q.x + 260, q.y + 2, q.z + 40, 0); } await W(6000); let sc = null; for (let k = 0; k < 40; k++) { sc = c.passersby.scenes[1]; if (sc && sc.seg && sc.members.every((m) => m.h.isAvatar && m.h.group.visible)) break; await W(1000); } const s = sc.seg, tx = -s.n[1], tz = s.n[0], px = sc.x - s.n[0] * 3.0 + tx * 1.2, pz = sc.z - s.n[1] * 3.0 + tz * 1.2; g.controls.teleport(px, (c.terrainHeight(px, pz) ?? 0) + 0.05, pz, 0); g.controls.setLook(Math.atan2(-(sc.x - px), -(sc.z - pz)), -0.06); await W(3500);' },
  pnj3: { from: 'roi', dx: 0, dz: -300, js: 'const c = g.ctx, W = (ms) => new Promise((r) => setTimeout(r, ms)); await W(9000); { const q = g.controls.position; g.controls.teleport(q.x + 260, q.y + 2, q.z + 40, 0); } await W(6000); let sc = null; for (let k = 0; k < 40; k++) { sc = c.passersby.scenes[3]; if (sc && sc.seg && sc.members.every((m) => m.h.isAvatar && m.h.group.visible)) break; await W(1000); } const s = sc.seg, tx = -s.n[1], tz = s.n[0], px = sc.x - s.n[0] * 2.6 + tx * 0.0, pz = sc.z - s.n[1] * 2.6 + tz * 0.0; g.controls.teleport(px, (c.terrainHeight(px, pz) ?? 0) + 0.05, pz, 0); g.controls.setLook(Math.atan2(-(sc.x - px), -(sc.z - pz)), -0.06); await W(3500);' },
  // rayons de soleil à travers les arbres (world/rayons.js) : soleil bas imposé, à passer en dernier
  rayons1: { from: 'basilique', dx: 260, dz: -40, yaw: -1.57, pitch: 0.12, js: 'globalThis.__forcePhase = 0.05; await new Promise((r) => setTimeout(r, 1500));' },
  rayons2: { from: 'basilique', dx: 200, dz: 60, yaw: -1.2, pitch: 0.05, js: 'globalThis.__forcePhase = 0.05; await new Promise((r) => setTimeout(r, 1500));' },
  rayons3: { from: 'basilique', dx: 260, dz: -40, yaw: 0.4, pitch: 0.05, js: 'globalThis.__forcePhase = 0.05; await new Promise((r) => setTimeout(r, 1500));' },
  rayons4: { from: 'basilique', dx: 200, dz: 60, yaw: -1.2, pitch: 0.05, js: 'globalThis.__forcePhase = 0.13; await new Promise((r) => setTimeout(r, 1500));' },
  rayons5: { from: 'roi', dx: 1309, dz: -2115, yaw: -1.57, pitch: 0.08, js: 'globalThis.__forcePhase = 0.05; await new Promise((r) => setTimeout(r, 1500));' },
  // retours de Polo du 21/12/2026 (tablette) : sols sans texture, Saint-Jean, fontaines
  solbelle: { x: 141, z: -11, hauteur: '+0.1', yaw: 0.1, pitch: -0.42 },
  solbelle2: { x: 111, z: -32, hauteur: '+0.1', yaw: 1.0, pitch: -0.3 },
  solstjean: { x: -340, z: -232, hauteur: '+0.1', yaw: -0.3, pitch: -0.45 },
  // FOURVIÈRE à sa vraie place (21/12/2026, colline.js)
  velov: { x: 0, z: 0, js: 'const s = g.ctx.velovStats.stations[0]; const x = s[0] + 4.6, z = s[1] + 3.4; g.controls.teleport(x, g.ctx.terrainHeight(x, z), z, 0.9); g.controls.setLook(0.75, -0.28); await new Promise((r) => setTimeout(r, 1500));' },
  velovselle: { x: 0, z: 0, js: 'const s = g.ctx.velovStats.stations[0]; g.controls.teleport(s[0] + 1.2, g.ctx.terrainHeight(s[0], s[1]), s[1] + 1.4, 0); await new Promise((r) => setTimeout(r, 2500)); const i = g.ctx.interactables.find((q) => /Emprunter le V/.test(q.label)); i.action(); await new Promise((r) => setTimeout(r, 2500)); window.__velo = { conduit: g.controls.vehicle?.bike, label: i.label }; g.controls.setLook(g.controls.yaw, -0.35);' },
  fvparvis: { x: -806, z: -522, yaw: -1.9, pitch: 0.16 }, // la façade depuis la place
  fvchevet: { x: -668, z: -478, yaw: 0.95, pitch: 0.28 }, // l'abside et la crypte depuis le jardin
  fvcrypte: { x: -686, z: -494, yaw: 1.62, pitch: 0.1 },
  fvespl: { x: -735, z: -545, yaw: -1.6, pitch: -0.05 }, // l'esplanade vers la ville
  fvbord: { x: -701, z: -549.6, yaw: -1.5, pitch: -0.14 }, // à la balustrade
  fvair: { x: -560, z: -430, hauteur: 175, yaw: 1.15, pitch: -0.35 }, // la colline vue de l'est
  fvairnord: { x: -640, z: -690, hauteur: 190, yaw: 2.4, pitch: -0.5 },
  fvsud: { x: -700, z: -425, hauteur: '+14', yaw: 0.6, pitch: 0.05 }, // chapelle et clocher
  gareht: { x: -802, z: -508, yaw: 1.6, pitch: 0.05 }, // gare de Fourvière
  garebas: { x: -427, z: -236.5, yaw: 1.1, pitch: 0.05 }, // gare du Vieux Lyon
  garevia: { x: -503, z: -285, yaw: 3.0, pitch: 0.22 }, // le viaduc au-dessus de la rue Tramassac
  gareair: { x: -524, z: -214, hauteur: 45, yaw: -2.3, pitch: -0.75 },
  minimes: { x: -806, z: -84, hauteur: 92, yaw: 1.1, pitch: -0.75 },
  minimeshaut: { x: -826, z: -94, hauteur: 118, yaw: 0, pitch: -1.55 },
  minimesq: { x: -820, z: -91.5, hauteur: 72.8, yaw: 1.2, pitch: 0.05 },
  // captures de Polo du 22/12/2026 (à lancer avec --meteo=neige ; lampe* : --meteo=pluie, nuit)
  neige1: { x: -1231, z: 123, yaw: 2.05, pitch: 0 }, neige2: { x: -1189, z: 135, yaw: -0.15, pitch: 0 },
  escal1: { x: -430, z: -902, yaw: 1.85, pitch: 0.05 }, escal2: { x: -417, z: -898, yaw: 1.65, pitch: 0 },
  escal3: { x: -363, z: -911, yaw: 1.35, pitch: -0.4 },
  lampe1: { x: -599, z: -459, yaw: -0.55, pitch: 0, js: "const m = await import('/src/render/road.js'); m.setRoadWetness(1); await new Promise((r) => setTimeout(r, 1200)); m.setRoadWetness(1);" }, lampe2: { x: -601, z: -450, yaw: 2.1, pitch: 0, js: "const m = await import('/src/render/road.js'); m.setRoadWetness(1); await new Promise((r) => setTimeout(r, 1200)); m.setRoadWetness(1);" },
  lampe3: { x: -363, z: -911, yaw: 1.0, pitch: -0.05, js: "const m = await import('/src/render/road.js'); m.setRoadWetness(1); await new Promise((r) => setTimeout(r, 1200)); m.setRoadWetness(1);" },
  // intérieur de la basilique (axe de la nef : ouest → est)
  // cathédrale Saint-Jean (22/12/2026) : façade, nef, chœur, revers, bas-côté, horloge, bras sud, flanc nord
  sjfacade: { x: -410.3, z: -356.96, yaw: -2.089, pitch: 0.12 },
  sjporte: { x: -396.9, z: -347.71, yaw: -2.168, pitch: 0.06 },
  sjnef: { x: -376.2, z: -335.21, yaw: -1.99, pitch: 0.14 },
  sjnef2: { x: -383.91, z: -337.55, yaw: -1.99, pitch: 0.35 },
  sjchoeur: { x: -341.89, z: -318.84, yaw: -1.99, pitch: 0.16 },
  sjrose: { x: -343.31, z: -320.57, yaw: 1.152, pitch: 0.3 },
  sjbas: { x: -379.82, z: -322.16, yaw: -1.94, pitch: 0.1 },
  sjhorloge: { x: -344.49, z: -328.98, yaw: -0.241, pitch: 0.36 },
  sjautomates: { x: -343.89, z: -333.52, hauteur: 5.4, yaw: -0.419, pitch: 0, js: 'g.ctx.cathedrale.figer(13)' },
  sjtransept: { x: -346.17, z: -328.41, yaw: 2.723, pitch: 0.4 },
  sjnord: { x: -339.22, z: -369.1, yaw: 3.014, pitch: 0.2 },
  nef1: { x: -768, z: -499, yaw: -1.57, pitch: 0.12 }, nef2: { x: -745, z: -499, yaw: -1.57, pitch: 0.3 }, nef3: { x: -722, z: -499, yaw: 1.57, pitch: 0.12 }, nef4: { x: -745, z: -505, yaw: -2.6, pitch: 0.15 },
  choeur: { x: -712, z: -499, yaw: -1.65, pitch: -0.15 },
  stjust: { x: -1219, z: 105, yaw: 0, pitch: 0.08, js: 'const p = g.ctx.pois.find((q) => q.id === "ficelle-st-just"); g.controls.teleport(-1219, g.ctx.terrainHeight(-1219, 104.5) + 0.2, 104.5, -2.3);' }, // terminus du F1
  stjusthaut: { x: -1190, z: 70, hauteur: '+28', yaw: 0.75, pitch: -0.55 },
  chneuf: { x: -629, z: -124, yaw: -0.45, pitch: -0.06 }, // montée du Chemin Neuf
  bouchon: { x: -459, z: -466, yaw: -2.2, pitch: 0.03 }, // Bouchon des Gones, angle Bombarde / Tramassac
  bouchonporte: { x: -455.6, z: -453.4, yaw: -1.6, pitch: 0.02 },
  bouchonsalle: { x: -450.2, z: -452.2, yaw: -1.95, pitch: -0.04 }, // sur le pas de la porte
  bouchondede: { x: -446.9, z: -447.4, yaw: -1.9, pitch: -0.02 }, // au comptoir
  bouchonfond: { x: -449.4, z: -446.2, yaw: 2.6, pitch: -0.05 }, // la salle vers le sud
  bouchonrue: { x: -444.8, z: -446.4, yaw: 1.3, pitch: 0 }, // du comptoir vers la rue
  bouchonnord: { x: -443, z: -459, yaw: 3.0, pitch: 0.04 }, // sa façade rue de la Bombarde
  // l'atelier du Père Joannès, rue Dumenge (canutAtelier.js)
  canutrue: { x: 140.5, z: -2100.6, yaw: 0, pitch: 0.16 },
  canutporte: { x: 135.4, z: -2105.6, yaw: -0.35, pitch: 0.02 },
  canutsalle: { x: 136.5, z: -2111.4, yaw: -1.12, pitch: 0.02 }, // le pas de la porte
  canutmetier: { x: 137.9, z: -2111.1, yaw: -1.35, pitch: 0.12 }, // les deux métiers de près
  canutfond: { x: 138.4, z: -2115.3, yaw: 0.75, pitch: -0.06 }, // casier, registre, soupente
  canutdos: { x: 143.6, z: -2115.4, yaw: 3.0, pitch: 0.1 }, // les métiers vus du fond
  canutnuit: { x: 160, z: -2098, yaw: 0.9, pitch: 0.2 }, // la rue, le soir
  gaspard: { from: 'bouquinistes', dx: 1.6, dz: 0.4, yaw: 1.45, pitch: -0.03 },
  bouchon2: { x: -462, z: -446, yaw: -1.6, pitch: 0.03 }, // sa façade ouest
  chneuf2: { x: -545, z: -350, yaw: 2.9, pitch: 0.02 },
  gourg: { x: -640, z: -36, yaw: -0.95, pitch: -0.12 }, // montée du Gourguillon, moitié haute
  gourg2: { x: -540, z: -143, yaw: 2.5, pitch: 0.02 },
  stbarth: { x: -613, z: -440, yaw: -0.15, pitch: 0 },
  crypte: { x: -686, z: -494, js: 'const i = g.ctx.interactables.find((q) => /crypte/.test(q.label)); i.action(); await new Promise((r) => setTimeout(r, 800));' },
  ficellebord: { x: -436, z: -246, js: 'const i = g.ctx.interactables.find((q) => /F2 : monter/.test(q.label)); const t0 = Date.now(); for (let k = 0; k < 120; k++) { Date.now = () => t0 + k * 1000; for (const u of g.ctx.updatables) { try { u(0.01); } catch {} } i.action(); if (g.ctx.updatables && !i.when()) break; } const d = Date.now(); Date.now = () => d + 26000; for (const u of g.ctx.updatables) { try { u(0.01); } catch {} } g.controls.update(0.01); await new Promise((r) => setTimeout(r, 500));' },
  solfourv: { x: -696, z: -476, hauteur: '+0.1', yaw: 1.3, pitch: -0.1 },
  solrue: { x: -101, z: -110, hauteur: '+0.1', yaw: 1.4, pitch: -0.4 },
  stjeanface: { x: -418, z: -359, hauteur: '+0.1', yaw: -2.2, pitch: 0.28 },
  fontbelle: { x: -38, z: 26, hauteur: '+0.1', yaw: 1.45, pitch: 0.0 },
  fontjacobins: { from: 'place-des-jacobins', dx: 14, dz: 6, to: 'place-des-jacobins', pitch: 0.12 },
  troncs: { x: -624, z: -486, hauteur: '+0.1', yaw: -1.57, pitch: 0.5 },
  troncs2: { x: 111, z: -32, hauteur: '+0.1', yaw: 1.2, pitch: 0.25 },
  // parapluie tenu en main : --meteo=pluie --eval=tools/eval-parapluie.js --ecran (se place devant un PNJ de Bellecour)
  aerien: { x: 1800, z: -1650, hauteur: 158, yaw: 0, pitch: -1.24 },
  leclerc: { x: 953, z: -2156, hauteur: 2, yaw: -1.57, pitch: 0.1 },
  porte: { x: 1045, z: -2156, hauteur: 2, yaw: -1.67, pitch: 0.06 },
  serre: { x: 1735, z: -1728, hauteur: 4, yaw: -2.25, pitch: 0.08 },
  recul: { x: 1612, z: -1818, hauteur: 29, yaw: -2.214, pitch: -0.1 },
  ile: { x: 1301, z: -2482, hauteur: 6, yaw: -1.7, pitch: -0.011 },
  lac: { x: 1410, z: -2150, hauteur: 358, yaw: -0.2, pitch: -0.74 },
  // Coordonnées en mètres dans Lyon 1:1, indépendantes du déplacement du POI.
  arches: { x: -229, z: -224, hauteur: 0.1, yaw: 2.56, pitch: -0.035 },
  justice: { x: -135, z: -402, hauteur: 3.6, yaw: 1.80, pitch: -0.07 },
  // retours du 24/12/2026 : bout du pont de la Guillotière (bassin des berges), pont Churchill, buvettes des quais
  fondcarte: { x: 497, z: -787, hauteur: 518, yaw: -1.25, pitch: -0.5 },
  fondcarte2: { x: 497, z: -787, hauteur: 518, yaw: -0.6, pitch: -0.3 },
  guillofin: { x: 545, z: 135, hauteur: '+3', yaw: -1.95, pitch: -0.12 },
  guillocote: { x: 588, z: 178, hauteur: 5, yaw: 0.15, pitch: -0.12 },
  churchill: { x: 880, z: -2285, hauteur: '+12', yaw: 1.1, pitch: -0.25 },
  gnafron: { x: 318, z: 172, hauteur: '+5', yaw: -2.5, pitch: -0.16 },
  quaidesgones: { x: 706, z: -318, hauteur: '+6', yaw: 0.98, pitch: -0.2 },
  peniche: { x: 426, z: 512, hauteur: '+6', yaw: 2.32, pitch: -0.2 },
  bonaparte: { x: -241, z: -185, hauteur: 4.8, yaw: 0.13, pitch: -0.105 },
  guillotiere: { x: 439, z: -102, hauteur: 4.5, yaw: -2.35, pitch: -0.095 },
  quairhone: { x: 425, z: -30, hauteur: 32, yaw: -2.0, pitch: -0.45 }, // (17/12/2026) rive gauche du Rhône vue d'en haut, depuis le fleuve
  marche2: { x: 438.5, z: -100.064, hauteur: 4.5, yaw: -2.35, pitch: -0.095 },
  marche4: { x: 438, z: -98.128, hauteur: 4.5, yaw: -2.35, pitch: -0.095 },
  barre: { x: -915, z: 2780, hauteur: 7, yaw: 1.68, pitch: 0.045 },
  pasteur: { x: -1001, z: 2672, hauteur: 11, yaw: 2.56, pitch: 0.10 },
  darse: { x: -1226, z: 1686, hauteur: 9, yaw: -2.13, pitch: -0.105 },
  orange: { x: -1412, z: 2042, hauteur: 5, yaw: -2.04, pitch: 0.045 },
  vert: { x: -1340, z: 2563, hauteur: 5, yaw: -1.84, pitch: 0.035 },
  // place Bellecour refaite (23/12/2026) : repère (u, v) de shared/bellecour.js, regard vers (du, dv)
  bellehaut: { x: 20, z: 190, yaw: 0, pitch: -0.55, hauteur: 120 }, bellehautest: { x: 190, z: 40, yaw: 1.5, pitch: -0.5, hauteur: 90 },
  bellesol: BL(-24, 26, 1, -0.25, 0.1), bellefacade: BL(101.5, 5, 0, 1, 0.08), belleporte: BL(91, 21, 0.62, 1, 0.12), bellearriere: BL(80, 62, 1, -0.75, 0.1),
  bellesalle: BL(101.5, 34.6, 0.12, 1, 0.08), bellesalle2: BL(88, 47.5, 1, -0.55, 0.06), bellesalle3: BL(114, 36.5, -1, 0.62, 0.1), bellejumeau: BL(-68, 14, -0.45, 1, 0.08),
  belleroue: BL(6, -8, 1, -0.16, 0.36), bellepied: BL(40, -2, 1, -0.72, 0.3), bellenacelle: { ...BL(58, -18, -1, 0, -0.16), js: 'const r = g.ctx.grandeRoue, i = [...Array(28).keys()].sort((a, b) => r.cabine(b)[0] - r.cabine(a)[0])[0]; r.monter(i); await new Promise((f) => setTimeout(f, 300));' },
  bellestand: BL(94, -24, 0, -1, -0.02), bellestand2: BL(70, -30, 1, -0.45, 0), bellerond: BL(-36, 72, -1, 0.4, -0.02), belletri: BL(60, 63, -1, 0.72, -0.08), bellemail: BL(0, 64, -1, 0.02, 0.05), bellenord: BL(-96, -72, 1, 0.02, 0.06), belleex: BL(-100, 46, -1, 0.66, 0.16),
  bellecour: { from: 'roi', dx: -150, dz: 70, to: 'roi', pitch: 0.03 },
  saintjean: { from: 'place-saint-jean', dx: -30, dz: 0, to: 'saint-jean', pitch: 0.16 },
  fourviere: { from: 'belvedere-fourviere', dx: 2, dz: 6, to: 'hotel-dieu', pitch: -0.1 }, // à la balustrade
  panorama: { from: 'belvedere-fourviere', dx: 2, dz: 6, to: 'hotel-dieu', pitch: -0.16 }, // la Presqu'île sous la balustrade
  avion: { x: -600, z: 300, hauteur: 520, yaw: -1.25, pitch: -0.3 }, // l'agglomération vers l'est, d'avion
  banlieue: { x: 2950, z: -900, hauteur: 260, yaw: -1.57, pitch: -1.2 }, // barres et hangars en volume à l'est, d'avion
  bordest: { x: 2700, z: -900, hauteur: 1.8, yaw: -1.57, pitch: 0.02 }, // au sol, au bord est de la carte
  avionsud: { x: -900, z: 1200, hauteur: 650, yaw: 3.14, pitch: -0.28 }, // le Rhône vers Pierre-Bénite, d'avion
  terreaux: { from: 'place-des-terreaux', dx: -45, dz: 0, to: 'opera', pitch: 0.06 },
  hdv: { from: 'hotel-de-ville', dx: -105, dz: 12, to: 'hotel-de-ville', pitch: 0.12 }, // façade des Terreaux de l'Hôtel de Ville (pierre de taille, 21/12/2026)
  stpierre: { from: 'palais-saint-pierre', dx: -30, dz: -95, to: 'palais-saint-pierre', pitch: 0.1 }, // Palais Saint-Pierre depuis les Terreaux (21/12/2026)
  stpierreair: { from: 'palais-saint-pierre', dx: -110, dz: -110, hauteur: 75, to: 'palais-saint-pierre', pitch: -0.4 },
  // Saint-Paul d'après les photos de Polo (26/12/2026)
  gspface: { x: -352, z: -902, vers: [-381, -914], pitch: 0.16 }, // la gare, comme sur sa photo
  gspporte: { x: -368, z: -911, vers: [-381, -912.6], pitch: 0.1 },
  gsphall: { x: -384, z: -911.5, hauteur: 6.0, vers: [-394, -911], pitch: 0.02 },
  gsphall2: { x: -393, z: -906, hauteur: 6.0, vers: [-383, -914], pitch: 0.02 },
  gspvoies: { x: -418, z: -924, vers: [-404, -910], pitch: 0.12 },
  gspair: { x: -345, z: -885, hauteur: 34, vers: [-395, -915], pitch: -0.42 },
  bourg: { x: -304.6, z: -804.6, vers: [-313.4, -803.2], pitch: 0.72 }, // la maison de 1516
  bourg2: { x: -303.4, z: -808.2, vers: [-313.4, -803.6], pitch: 0.28 },
  bourgpres: { x: -308.6, z: -804.6, hauteur: 7.2, vers: [-313.2, -803.4], pitch: 0.12 },
  hdvair: { from: 'hotel-de-ville', dx: -120, dz: 70, hauteur: 60, to: 'hotel-de-ville', pitch: -0.3 },
  saintnizier: { from: 'saint-nizier', dx: 10, dz: 90, to: 'saint-nizier', pitch: 0.1 },
  pentes: { from: 'escalier-montee-de-la-grande-cote', dx: 0, dz: 0, to: 'place-des-terreaux', pitch: -0.05 },
  croixrousse: { from: 'marche-25', dx: 0, dz: 0, to: 'escalier-montee-du-boulevard', pitch: 0.02 },
  quais: { from: 'peniches', dx: -25, dz: 60, yaw: 0, pitch: 0.0 },
  carnot: { from: 'place-carnot', dx: 0, dz: -70, to: 'roi', pitch: 0.04 },
  prairie: { from: 'saintex', dx: -14, dz: -12, to: 'saintex', pitch: -0.28 }, // pelouse de Bellecour, de près
  herbecarnot: { from: 'place-carnot', dx: 0, dz: -40, to: 'place-carnot', pitch: -0.3 },
  tetedor: { from: 'roi', dx: 1309, dz: -2115, yaw: -0.65, pitch: 0.02 },
  // parc paysager de la Tête d'Or (16/12/2026) : plan vu d'en haut (nord en haut)
  parcplan: { x: 1650, z: -2420, hauteur: 1150, yaw: 0, pitch: -1.5707 },
  baienord: { x: 1880, z: -2720, hauteur: 320, yaw: 0, pitch: -1.5707 }, // îles du nord du lac
  ilesouest: { x: 1440, z: -2470, hauteur: 320, yaw: 0, pitch: -1.5707 }, // île du Souvenir et voisines
  rivest: { x: 1852, z: -2560, hauteur: 1.7, yaw: 1.57, pitch: 0.0 }, // le lac depuis la rive est
  rivenord: { x: 1552, z: -2276, hauteur: 1.7, yaw: -0.03, pitch: 0.0 },
  rivesud: { x: 1572, z: -2695, hauteur: 1.7, yaw: 3.05, pitch: 0.0 },
  bosquet: { x: 1950, z: -1850, hauteur: 1.7, yaw: 2.21, pitch: 0.03 }, // prairie face aux bosquets
  pelouse: { x: 1800, z: -2000, hauteur: 1.7, yaw: -0.29, pitch: 0.03 },
  cygnes: { x: 1636, z: -2506, hauteur: 0.6, yaw: 2.24, pitch: -0.15 }, // depuis une barque (cygnes : teteDor.js)
  pirogue: { from: 'pirogue', dx: 3.6, dz: 4.4, hauteur: 0.1, to: 'pirogue', pitch: -0.2 }, // la pirogue monoxyle sous son abri, depuis l'allée
  pirogue2: { from: 'pirogue', dx: -4, dz: -3, hauteur: 3.2, to: 'pirogue', pitch: -0.55 },
  // pédalos à tête de canard et barques du lac (lacLoisirs.js), 16/12/2026
  embarcadere: { x: 1426, z: -2524, yaw: -1.19, pitch: -0.1 },
  ponton: { x: 1434.4, z: -2531.45, yaw: 3.14, pitch: -0.25, js: "for (const u of g.ctx.updatables) { try { u(0.3); } catch {} } g.ctx.interactables.find((i) => /canard/i.test(i.label))?.action();" },
  // ce que les AUTRES voient (equipement.js) : pédalo, jetpack, parachute ; voiture et Vélo'v
  equip: { x: 1431, z: -2533.5, yaw: -1.45, pitch: 0.12, js: "const n = g.net, ny = g.ctx.lacLoisirs.niveau; const J = [['p1', 'Pédaleur', [1442, ny, -2528.5], 4, 1.2], ['p2', 'Volant', [1441, ny + 3.2, -2536], 1, 0], ['p3', 'Parachutiste', [1452, ny + 7, -2526], 2, 0]]; for (const [id, name, p] of J) n.inject({ t: 'pjoin', id, name, p, ry: 0, bot: 1 }); for (let k = 0; k < 3; k++) n.inject({ t: 'states', s: J.map(([id, , p, eq, vry]) => [id, ...p, vry, 0, 0, vry, 0, 0, 0, 0, 0, 0, 0, 0, eq, 0, 0]) });" },
  equip3: { x: 1437.5, z: -2532.5, yaw: -1.9, pitch: -0.12, js: "const n = g.net, ny = g.ctx.lacLoisirs.niveau; const J = [['p1', 'Pédaleur', [1442, ny, -2528.5], 4, 1.2], ['p2', 'Volant', [1441, ny + 3.2, -2536], 1, 0], ['p3', 'Parachutiste', [1452, ny + 7, -2526], 2, 0]]; for (const [id, name, p] of J) n.inject({ t: 'pjoin', id, name, p, ry: 0, bot: 1 }); for (let k = 0; k < 3; k++) n.inject({ t: 'states', s: J.map(([id, , p, eq, vry]) => [id, ...p, vry, 0, 0, vry, 0, 0, 0, 0, 0, 0, 0, 0, eq, 0, 0]) });" },
  equip2: { x: -24, z: 14, yaw: -0.61, pitch: -0.08, js: "const n = g.net; const y = g.ctx.terrainHeight(-20, 6); const J = [['c1', 'Conductrice', [-20, y, 6], 1, 1.2, 4, 0xc0392b], ['c2', 'Cycliste', [-14, y, 2], 3, 0.6, 0, 0]]; for (const [id, name, p] of J) n.inject({ t: 'pjoin', id, name, p, ry: 0, bot: 1 }); for (let k = 0; k < 3; k++) n.inject({ t: 'states', s: J.map(([id, , p, veh, vry, vt, vc]) => [id, ...p, vry, 0, veh, vry, 0, 0, 0, 0, 0, 0, 0, 0, 0, vt, vc]) });" },
  // immeubles 1900 d'angle : rotonde, dôme, balcons de fer forgé (rotondes.js)
  rot1: { x: 25.7, z: 122.3, yaw: 2.05, pitch: 0.42 },
  rot2: { x: -6.4, z: -143.8, yaw: 0.29, pitch: 0.42 },
  rot3: { x: -76.7, z: 181.2, yaw: -2.83, pitch: 0.42 },
  rot4: { x: 8.8, z: -196.6, yaw: -1.08, pitch: 0.4 },
  // audit des voies (passages.js) : halle ferroviaire, rue couverte de la Confluence, immeuble sur pilotis
  halle: { x: 1250, z: 2640, hauteur: 9, yaw: -2.3, pitch: -0.12 },
  ruecouverte: { x: 1480, z: -2860, hauteur: 32, yaw: -0.68, pitch: -0.45 },
  pilotis: { x: 2340, z: -3330, yaw: 0, pitch: 0.1 },
  // voies en tranchée sous les rues (tranchees.js) et pont routier sur rampes au-dessus d'un faisceau (passagesSup.js)
  tranchee: { x: 2112, z: 1185.6, yaw: 3.1, pitch: -0.62 },
  trancheefond: { x: 2114, z: 1225, yaw: 0.12, pitch: 0.1, hauteur: -7.6 },
  trancheeair: { x: 2150, z: 1290, yaw: 0.33, pitch: -0.3, hauteur: 16 },
  trancheeair2: { x: 2240, z: 840, yaw: 0.85, pitch: -0.45, hauteur: 60 },
  trancheetram: { x: 1925, z: 1975, yaw: 0.45, pitch: -0.42, hauteur: 26 },
  trancheebord: { x: 2222, z: 800, yaw: 1.5, pitch: -0.45, hauteur: 12 },
  rampeair: { x: 1190, z: 2440, yaw: 0.1, pitch: -0.42, hauteur: 45 },
  rampe: { x: 1060, z: 2333, yaw: -1.62, pitch: 0.02 },
  // échangeurs : rue-pont au-dessus d'autres rues (passagesSup.js)
  ech2: { x: -140, z: -2690, yaw: 0.64, pitch: -0.4, hauteur: 100 },
  // Perrache : centre d'échanges, A7, gare
  perrache1: { x: -300, z: 1150, yaw: 0.45, pitch: -0.4, hauteur: 60 },
  perrache2: { x: -500, z: 700, yaw: -2.76, pitch: -0.4, hauteur: 50 },
  perrache3: { x: -360, z: 1010, yaw: 0.6, pitch: 0.05 },
  cep: { x: -600, z: 836, yaw: -2.0, pitch: -0.05, hauteur: 2 }, // l'autoroute entre sous le centre d'échanges
  gare: { x: -478, z: 1072, yaw: -2.11, pitch: 0.3, hauteur: 6.6 }, // sous la halle de Perrache, à hauteur de quai
  gare2: { x: -250, z: 985, yaw: 1.91, pitch: 0.1, hauteur: 2 }, // la halle vue du cours de Verdun
  carnot: { x: -280, z: 740, yaw: 2.52, pitch: 0.12, hauteur: 2 }, // le centre d'échanges vu de la place Carnot
  dallehaut: { x: -346, z: 887, yaw: -2.05, pitch: -0.05, hauteur: 7 }, // sur la dalle du centre d'échanges
  escalier: { x: -362, z: 878, yaw: -2.05, pitch: 0.3, hauteur: 0.05 }, // au pied de l'escalier de la dalle
  passerelle: { x: -456, z: 938.5, yaw: 2.61, pitch: -0.03, hauteur: 7 }, // de la dalle vers la gare
  gcbord: { x: -505, z: 1094, yaw: 3.14, pitch: -0.12, hauteur: 7.05 }, // garde-corps au bord de la halle de Perrache
  gcbreche: { x: -425, z: 1116, yaw: 2.2, pitch: -0.12, hauteur: 7.05 }, // brèche de 36 m (voie le long du bord)
  gcrue: { x: -515, z: 1150, yaw: 0.2, pitch: 0.32, hauteur: 0.3 }, // le même vu de la rue
  gcair: { x: -470, z: 1150, yaw: 0.5, pitch: -0.55, hauteur: 45 }, // la halle vue d'en haut
  terquai: { x: -636, z: 1008, yaw: 2.54, pitch: 0.12, js: terJs(false, null, 0, -3.5) }, // devant la porte d'un TER à quai (Perrache)
  terdedans: { x: -644, z: 1007, yaw: 0, pitch: 0, js: terJs(true) }, // à bord, à quai
  terroule: { x: -218, z: 1208, yaw: 0, pitch: 0, js: terJs(true, 40, 1) }, // en route, regard par la fenêtre
  terroule2: { x: -218, z: 1208, yaw: 0, pitch: 0, js: terJs(true, 40, 0) }, // en route, regard vers l'avant
  passerelle2: { x: -495, z: 1005, yaw: 2.61, pitch: 0, hauteur: 7 }, // arrivée sous la verrière
  passair: { x: -420, z: 1010, yaw: 1.2, pitch: -0.35, hauteur: 32 },
  cepair: { x: -680, z: 700, yaw: -2.4, pitch: -0.45, hauteur: 70 },
  ech3: { x: -1150, z: 2600, yaw: -2.5, pitch: -0.35, hauteur: 30 },
  ech1: { x: -1000, z: 2750, yaw: 0.64, pitch: -0.4, hauteur: 40 },
  ech4: { x: 190, z: -2770, yaw: 0.64, pitch: -0.4, hauteur: 100 },
  ech5: { x: 225, z: -2775, yaw: 0.78, pitch: -0.5, hauteur: 88 },
  ruecouverte2: { x: 1530, z: -2922, yaw: -0.99, pitch: 0.12 },
  embhaut: { x: 1400, z: -2510, hauteur: 25, yaw: -1.02, pitch: -0.5 },
  pedale: { x: 1434.4, z: -2531.45, yaw: -1.44, pitch: 0, js: "const L = g.ctx.lacLoisirs; L.monter(); L.ride.crank = 0.9; for (const u of g.ctx.updatables) { try { u(0.016); } catch {} } g.ctx.setLook(L.ride.h + 0.25, -0.6);" },
  pedale2: { x: 1434.4, z: -2531.45, yaw: -1.44, pitch: 0, js: "const L = g.ctx.lacLoisirs; L.monter(); L.ride.crank = 2.5; for (const u of g.ctx.updatables) { try { u(0.016); } catch {} } g.ctx.setLook(L.ride.h - 0.2, -0.75);" },
  pavillons: { x: 1880, z: -2640, hauteur: 70, yaw: 2.1, pitch: -0.45 }, // pavillons du parc vus d'en haut
  ilenord: { x: 1865, z: -2700, hauteur: 1.7, yaw: 1.57, pitch: 0.0 }, // la grande île de la baie nord
  partdieu: { from: 'crayon', dx: -110, dz: 85, to: 'crayon', pitch: 0.23 },
  // place Antonin-Poncet et clocher de la Charité (14/12/2026) : depuis le
  // point du banc des lots (?banc=lots), puis en hauteur
  poncet: { from: 'roi', dx: 55, dz: 40, to: 'charite', pitch: 0.1 },
  poncethaut: { from: 'charite', dx: -95, dz: -45, hauteur: 28, to: 'charite', pitch: -0.12 },
  poncetsol: { from: 'charite', dx: 45, dz: 12, to: 'charite', pitch: 0.18 },
  // la ville au ras du sol (14/12/2026) : rue Saint-Jean (pavée, piétonne,
  // vers le nord depuis la place) et quai Saint-Antoine
  stjean: { x: -383, z: -376, yaw: -0.283, pitch: 0.04 },
  stjean2: { x: -357, z: -462, yaw: -0.27, pitch: 0.03 },
  antoine: { from: 'marche-18', dx: 4, dz: 45, yaw: 0, pitch: 0.03 },
  // une boulangerie rue Saint-Jean vue en biais des deux côtés (vitrines.js)
  vitrinehaut: { x: -385, z: -486, hauteur: 38, yaw: -1.5708, pitch: -0.75 },
  palaisarr: { x: -358.5, z: -468, yaw: -1.85, pitch: 0.38 },
  palaisdiag: { x: -363.2, z: -450.6, yaw: -0.65, pitch: 0.22 },
  banc: { x: -26.84, z: -86.25, yaw: 2.78, pitch: -0.25 },
  bancrue: { x: 75.24, z: 141.94, yaw: 2.87, pitch: -0.2 },
  // assis sur le banc de bancrue (interaction « S'asseoir » de mobilier.js)
  assis: { x: 75.65, z: 144.95, yaw: 2.87, pitch: 0, js: "const gate = g.ctx.interactables.find((i) => /asseoir/i.test(i.label)); for (const u of g.ctx.updatables) { try { u(0.3); } catch {} } gate?.action();" },
  bancquai: { x: -218.76, z: -490.88, yaw: -1.762, pitch: -0.15 },
  // quais de Saône au ras du contour OSM (quaisRues.js rendreLitSec), rampes des passerelles, bouquinistes
  passpalais: { x: -252, z: -446, yaw: -1.95, pitch: -0.04 }, // la place devant le Palais, bout de la passerelle
  passpalaisair: { x: -228, z: -470, hauteur: 34, yaw: 3.0, pitch: -0.5 },
  passest: { x: -52, z: -378, yaw: 1.25, pitch: 0.02 },
  bouquins: { x: -50, z: -742, yaw: 2.95, pitch: -0.12 },
  bouquinsair: { x: -95, z: -760, hauteur: 22, yaw: -1.9, pitch: -0.45 },
  saintpaul: { x: -170, z: -830, hauteur: 32, yaw: 1.45, pitch: -0.32 },
  // plaques de fonte (regards.js) et arceaux à vélos (mobilier.js), 15/12/2026
  // pas de porte des commerces (devantures.js), 15/12/2026
  ardoise: { x: -117.75, z: -128.94, yaw: 0.098, pitch: -0.22 },
  fleuriste: { x: 112.35, z: -350.01, yaw: -1.077, pitch: -0.22 },
  presse: { x: 144.06, z: -66.56, yaw: 1.993, pitch: -0.22 },
  livres: { x: 91.73, z: -343.83, yaw: 0.537, pitch: -0.22 },
  boulange: { x: -578.14, z: -178.58, yaw: -2.728, pitch: -0.22 },
  // balcons filants en volume (balcons.js), 15/12/2026
  balcons: { x: -176.5, z: 70.5, yaw: 2.044, pitch: 0.32 },
  jardiniere: { x: -176.5, z: 70.5, yaw: 1.55, pitch: 0.5 },
  jardiniere2: { x: -176.5, z: 70.5, yaw: 2.75, pitch: 0.45 },
  // portes cochères en volume (portes.js), 15/12/2026
  cochere: { x: 6, z: -79.9, yaw: 0.093, pitch: 0.12 },
  interdit: { x: -239.2, z: 32.1, yaw: 1.16, pitch: 0.1 },
  sensunique: { x: 173.9, z: 421.7, yaw: 1.05, pitch: 0.1 },
  incendie: { x: 419.6, z: -28.2, yaw: 1.32, pitch: -0.28 },
  boite: { x: -412.6, z: -60.2, yaw: 0.96, pitch: -0.05 },
  // enseignes en drapeau (enseignes.js), 15/12/2026
  croix: { x: -226.3, z: 51.6, yaw: 2.184, pitch: 0.3 },
  carotte: { x: -212, z: 97.7, yaw: 2.205, pitch: 0.3 },
  plaque: { x: -178.7, z: 35, yaw: 2.185, pitch: 0.3 },
  corniche: { x: -176.5, z: 70.5, yaw: 2.35, pitch: 0.62 },
  arceaux: { x: -178.33, z: 72.97, yaw: 2.044, pitch: -0.3 },
  avaloir: { x: 67.1, z: -47.1, yaw: 0.785, pitch: -0.45 },
  tampon: { x: 102.6, z: -42.5, yaw: 1.571, pitch: -0.4 },
  vitrine: { x: -353.8, z: -486.4, yaw: 2.087, pitch: -0.06 },
  vitrine2: { x: -358.3, z: -488.5, yaw: -2.953, pitch: -0.06 },
};
for (const l of Object.values(LIEUX)) if (l.vers) l.yaw = Math.atan2(l.x - l.vers[0], l.z - l.vers[1]); // `vers` : le point regardé
const choisis = (arg('lieux', '') || Object.keys(LIEUX).join(',')).split(',');

// main.js envPhase : les premiers 80 % du cycle sont en plein jour.
const CYCLE = 10 * 60 * 1000;
const HEURE = { jour: 0.3, soir: 0.78, nuit: 0.9, aube: 0.035, couchant: 0.47 };

const { chromium } = await loadPlaywright();
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || (fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const pasFixe = process.argv.includes('--pas-fixe');
const fixe = pasFixe || process.argv.includes('--fixe');
const pair = process.argv.includes('--compare');
const mesurer = process.argv.includes('--reflets');
if (mesurer) fs.mkdirSync(path.join(OUT,'avant'),{recursive:true});
const stats = {}, before = {};
if (pair) fs.mkdirSync(path.join(OUT, 'avant'), { recursive: true });
const serie = process.argv.includes('--serie');
if (serie && !pasFixe) throw Error('Série réservée au pas fixe');
for (const depart of serie ? [HEURES[0]] : HEURES) {
  // --tactile : écran tactile émulé (IS_TOUCH vrai : moulinet au doigt, boutons…)
  const page = await browser.newPage({ viewport: { width: W, height: H }, hasTouch: process.argv.includes('--tactile') });
  const errs = [];
  if (serie) await page.route(/world\/weather\.js(\?|$)/, async route => {
    const response = await route.fetch();
    const source = await response.text();
    const body = source.replace('if (FORCED) return FORCED;', 'if (window.meteoBanc) return window.meteoBanc; if (FORCED) return FORCED;');
    if (source === body) throw Error('Météo du banc indisponible');
    await route.fulfill({response,body});
  });
  page.on('crash', () => { throw Error('Arrêt du moteur de rendu'); });
  page.on('pageerror', (e) => { errs.push(e.message); console.log('erreur de la page :', e.message); });
  page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|THREE/i.test(m.text())) errs.push(m.text()); });
  const base = Math.floor(Date.now() / CYCLE) * CYCLE + (HEURE[depart] ?? 0.3) * CYCLE;
  // Fixer le soleil sans remplacer requestAnimationFrame (caméra figée sous certaines versions de Playwright).
  await page.addInitScript((t) => { Date.now = () => t; }, base);
  await page.addInitScript(([p]) => {
    localStorage.setItem('lyon_quality', p);
    localStorage.setItem('lyon_quality_manual', '1');
    localStorage.setItem('lyon_lang', 'fr');
    localStorage.setItem('lyon_tuto_done', '1');
  }, [PALIER]);
  // Option de mesure en développement. Avancer uniquement la boucle de jeu,
  // au même rythme sur les deux versions, indépendamment du débit de SwiftShader.
  if (pasFixe) await page.addInitScript(() => {
    let seed = 1234567;
    Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const raf = window.requestAnimationFrame.bind(window);
    let time = 60000;
    window.requestAnimationFrame = (cb) => {
      if (cb.name !== 'loop' || !window.__game?.hifi) return raf(cb);
      performance.now = () => time;
      window.bancStep = () => cb(time += 50);
      return 0;
    };
  });
  if (mesurer) {
    // Conserver les sources initiales uniquement sur le banc. Ainsi chaque
    // paire est prise à la même pose et avec les mêmes rides et passants.
    await page.route(/render\/reflets\.js(\?|$)/, async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace('delete ctx.feuxRives;', 'window.sourcesBanc=valeurs; delete ctx.feuxRives;');
      await route.fulfill({response,body});
    });
  }
  const start = Date.now();
  await page.goto(`${URL}/?debug&meteo=${arg("meteo", "") || (depart === "gris" ? "gris" : "clair")}${QUERY ? "&" + QUERY : ""}`); // --meteo=pluie|orage|neige|brume
  await page.fill('input[placeholder="Ton pseudo"]', `Banc${Date.now() % 1e6}`);
  await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
  await page.waitForFunction(() => window.__game?.ctx?.pois?.length > 5 && window.__game.ctx.worldBound, null, { timeout: 600000 });
  console.log(depart, 'monde prêt en', Date.now() - start, 'ms');
  if (pair || fixe) await page.evaluate(() => { window.__game.state.tournage = true; });
  if (pasFixe) await page.waitForFunction(() => !!window.bancStep, null, { timeout: 120000 });
  await page.waitForTimeout(serie ? 500 : 8000);
  if (pair && !(await page.evaluate(() => window.__game.ctx.scene.children.some(o => o.isBatchedMesh)))) throw new Error('Regroupement indisponible');
  if (arg('masquer', '')) await page.evaluate((l) => { window.__masquer = l; }, arg('masquer', '').split(','));
  const pois = await page.evaluate(() => window.__game.ctx.pois.map((p) => ({ id: p.id, nom: p.nom, x: p.x, z: p.z })));
  fs.writeFileSync(path.join(OUT, 'pois.json'), JSON.stringify(pois, null, 1));
  // --eval=fichier.js : expression évaluée dans la page, monde prêt (diagnostic)
  if (arg('eval', '')) console.log('eval', JSON.stringify(await page.evaluate(fs.readFileSync(arg('eval', ''), 'utf8')), null, 1));
  // un script peut laisser des images : window.__vues = { nom: dataURL jpeg }
  for (const [nom, d] of Object.entries(await page.evaluate(() => window.__vues ?? {}))) fs.writeFileSync(path.join(OUT, `${nom}.jpg`), Buffer.from(d.split(',')[1], 'base64'));
  // --ecran : capture de la PAGE juste après --eval (HUD et panneaux HTML compris ; les photos des lieux ne prennent que le canvas)
  if (process.argv.includes('--ecran')) await page.screenshot({ path: path.join(OUT, 'ecran.png') });
  for (const heure of serie ? HEURES : [depart]) {
    if (serie) await page.evaluate(([t, meteo]) => {
      Date.now = () => t;
      window.meteoBanc = meteo;
    }, [base + ((HEURE[heure] ?? 0.3) - (HEURE[depart] ?? 0.3)) * CYCLE, heure === 'gris' ? 'gris' : 'clair']);
  for (const nom of choisis) {
    if (nom.startsWith('marche') && heure !== 'nuit') continue;
    const L = LIEUX[nom];
    if (!L) continue;
    const from = pois.find((p) => p.id === L.from), to = L.to && pois.find((p) => p.id === L.to);
    if ((L.from && !from) || (L.to && !to)) { console.log(`· ${nom} : POI introuvable (voir ${OUT}/pois.json)`); continue; }
    const x = L.x ?? (from.x + L.dx), z = L.z ?? (from.z + L.dz);
    const yaw = to ? Math.atan2(-(to.x - x), -(to.z - z)) : L.yaw ?? 0;
    const r = await page.evaluate(async ([x, z, yaw, pitch, pair, frames, hauteur, serie, js]) => {
      const g = window.__game;
      // --masquer=nom1,nom2 : matériaux des objets de ce nom rendus invisibles (diagnostic)
      for (const nom of window.__masquer ?? []) g.ctx.scene.traverse((o) => { if (o.name === nom && o.material) o.material.visible = false; });
      // hauteur négative ou chaîne « +N » : N m au-dessus du sol (montagne)
      const sol = (g.ctx.terrainHeight?.(x, z) ?? 0);
      if (typeof hauteur === 'string') hauteur = sol + parseFloat(hauteur);
      const y = hauteur ?? (sol + 0.05);
      g.controls.setRideFollow(hauteur == null ? null : () => ({ x, y, z }));
      g.controls.teleport(x, y, z, yaw);
      g.controls.setLook(yaw, pitch);
      // lieu.js : code joué une fois posé (ex. s'asseoir sur le banc voisin)
      if (js) await new (Object.getPrototypeOf(async () => {}).constructor)('g', js)(g); // (peut attendre)
      // quelques images pour la portée de vue, les tuiles, les avatars
      if (window.bancStep) {
        // Les étapes intermédiaires mettent à jour la scène sans composer l'image.
        const render = g.post.render;
        try {
          g.post.render = () => {};
          for (let i = 1; i < frames + (serie ? 1 : 0); i++) window.bancStep();
        } finally { g.post.render = render; }
        if (!serie) window.bancStep();
      } else await new Promise((ok) => { let n = 0; const f = () => (++n > frames ? ok() : requestAnimationFrame(f)); f(); });
      // une image complète comptée (passe d'ombre + composeur), puis l'info
      // de three rendue à son fonctionnement normal
      const r = g.renderer;
      if (!js && Math.hypot(g.camera.position.x - x, g.camera.position.z - z) > 10)
        throw new Error('Caméra éloignée du lieu demandé');
      const compteurs = [];
      const capture = (off) => {
        let reflets = 0, trianglesReflets = 0;
        const postes = {};
        g.ctx.noBatches = off;
        r.info.autoReset = false; r.info.reset(); r.shadowMap.needsUpdate = true;
        // Coût propre aux nouveaux repères, ombres comprises, sans le trafic variable.
        const render = r.renderBufferDirect;
        let monuments = 0, trianglesMonuments = 0, parc = 0, trianglesParc = 0;
        r.renderBufferDirect = function (cam, scene, geo, mat, obj) {
          const info = r.info.render;
          const c = info.calls, t = info.triangles;
          const result = render.apply(this, arguments);
          if (obj.parent?.userData.teteDor || obj.userData.teteDor) {
            parc += info.calls - c;
            trianglesParc += info.triangles - t;
          }
          if (obj.parent?.userData.confluence) {
            monuments += info.calls - c;
            trianglesMonuments += info.triangles - t;
          }
          const poste = obj.isSkinnedMesh ? 'squelettes' : obj.isBatchedMesh ? 'lots'
            : obj.isInstancedMesh ? 'instances' : obj.isPoints ? 'points' : 'autres';
          const mesure = postes[poste] ??= { appels: 0, triangles: 0 };
          mesure.appels += info.calls - c;
          mesure.triangles += info.triangles - t;
          if (obj.name === 'reflets-des-quais') {
            reflets += info.calls - c;
            trianglesReflets += info.triangles - t;
          }
          return result;
        };
        try { g.post.render(); } finally { r.renderBufferDirect = render; }
        compteurs.push({reflets,trianglesReflets,postes});
        const { calls, triangles: tris } = r.info.render;
        const photo = r.domElement.toDataURL('image/jpeg', 0.9).split(',')[1];
        return { calls, tris, monuments, trianglesMonuments, parc, trianglesParc, y, view: g.ctx.viewDistance, photo };
      };
      try {
        const original = pair ? capture(true) : null;
        const current = capture(false);
        if (original) Object.assign(original, compteurs[0]);
        return { original, current: Object.assign(current, compteurs.at(-1)) };
      } finally {
        r.info.autoReset = true;
        g.ctx.noBatches = false;
      }
    }, [x, z, yaw, L.pitch ?? 0, pair, FRAMES, L.hauteur, serie, L.js]);
    if (['serre','aerien','recul'].includes(nom)) {
      const { compterVitrage } = await import('./vitrage-parc.mjs');
      r.current.vitrage = await page.evaluate(compterVitrage);
    }
    // herbe de près (world/grass.js) : touffes posées et durée du replacement
    r.current.herbe = await page.evaluate(() => { const g = window.__game.grass; if (!g) return null; const c = window.__game.camera.position; g.rebuild(c.x, c.z); const froid = g.ms; g.rebuild(c.x + 2.5, c.z); const chaud = g.ms; g.rebuild(c.x, c.z); return { touffes: g.count, froid: +froid.toFixed(2), pas: +chaud.toFixed(2) }; }).catch(() => null);
    // sous-bois des forêts (world/sousbois.js) : instances par sorte, ms du dernier pas
    r.current.sousbois = await page.evaluate(() => { const c = window.__game.ctx; return c.sousBois ? { n: c.sousBois.counts, ms: +c.sousBois.ms.toFixed(1), foret: c.foretStats } : null; }).catch(() => null);
    r.current.nef = await page.evaluate(() => { const n = window.__game.ctx.nef; return n ? { triangles: n.triangles, ms: n.ms } : null; }).catch(() => null);
    // jardinières et descentes d'eau affichées (world/fenetres.js)
    r.current.fenetres = await page.evaluate(() => { const s = window.__game.ctx.fenetresStats; return s ? { jardinieres: s.jardinieres?.vus(), descentes: s.descentes?.vus(), portes: s.portes?.vus() } : null; }).catch(() => null);
    const file = path.join(OUT, `${nom}-${heure}.jpg`);
    if (mesurer) {
      const { mesurerReflets } = await import('./mesure-reflets.mjs');
      const mesure = await page.evaluate(mesurerReflets,nom==='bonaparte');
      const {photo,...mesures}=mesure;
      fs.writeFileSync(path.join(OUT,'avant',nom+'-'+heure+'.jpg'),Buffer.from(photo,'base64'));
      Object.assign(r.current,mesures);
      console.log(nom,mesures);
    }
    const save = (dest, { photo, ...metrics }) => {
      fs.writeFileSync(dest, Buffer.from(photo, 'base64'));
      return metrics;
    };
    if (pair) before[`${nom}-${heure}`] = save(path.join(OUT, 'avant', path.basename(file)), r.original);
    const metrics = save(file, r.current);
    stats[`${nom}-${heure}`] = metrics;
    const prefix = pair ? `${r.original.calls} → ` : '';
    console.log(`✔ ${file}  ${prefix}${metrics.calls} draw calls, ${(metrics.tris / 1e6).toFixed(2)} M triangles`);
    if (pair) fs.writeFileSync(path.join(OUT, 'avant', 'stats.json'), JSON.stringify(before, null, 1));
    fs.writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify(stats, null, 1));
  }
  }
  if (errs.length) { console.error('Erreurs :', errs.slice(0, 8).join('\n')); process.exitCode = 1; }
  await page.close();
}
fs.writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify(stats, null, 1));
await browser.close();

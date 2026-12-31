// LE VAL DES VEILLEURS (31/12/2026) : `?ville=foret`, la forêt fantastique de Polo et GPT (PR #163), devenue un vrai
// monde du jeu — même personnage, mêmes commandes, même sauvegarde. On y entre par la fleur de Zéphyrin, au bivouac
// de Couzon. Rien n'est téléchargé : tout est bâti ici. Le val est posé à 3 km de l'origine : ce que le jeu construit
// d'office autour de Bellecour reste hors de vue.
//   ctx.foret = { O, decor, jeu } ; ctx.ambianceMonde (main.js) = la lumière et la brume du val, dehors, sous terre, sous l'eau
import * as THREE from 'three';
import * as P from '../../../../shared/foret-plan.js';
import { creerDecor } from './decor.js';
import { creerBetes } from './betes.js';
import { creerSons } from './sons.js';
import { creerJeu } from './jeu.js';
import { createNage } from '../nage.js';

export const O = { x: 3000, z: 3000 };
const DEHORS = { brume: 0x6f949f, dens: 0.0098, ciel: 0xddefff, sol: 0x92768a, hemi: 2.7, cle: 0xffe2b0, soleil: 3.9 }, GROTTE = { brume: 0x07131c, dens: 0.024 }, NOYE = { brume: 0x0d5f6b, dens: 0.044 };

export async function buildForet(ctx) {
  ctx.ville = 'foret'; const scene = ctx.scene, pause = ctx.buildPause ?? (async () => {});
  const U = { t: { value: 0 }, oeil: { value: new THREE.Vector3() }, brume: { value: new THREE.Vector4(0.12, 0.25, 0.3, DEHORS.dens) }, aura: { value: new THREE.Vector4(0.62, 0.8, 1, 0) }, eveil: { value: 0 }, sousEau: { value: 0 } };
  await pause('Les racines se souviennent de toi…', 76);
  const decor = creerDecor(U, { palier: ctx.detail, pause }); decor.groupe.position.set(O.x, 0, O.z); await decor.finir(); scene.add(decor.groupe);
  const L = (x, z) => [x - O.x, z - O.z];

  // ---------- le sol, les jardins, la voûte
  const jardinAt = (x, z, y) => { for (const [a, b, h] of P.JARDINS) if (y > h - 0.9 && Math.hypot(x - a, z - b) < 4.5) return h; return null; };
  ctx.terrainHeight = (X, Z) => { const [x, z] = L(X, Z); if (Math.hypot(x, z) > 700) return 0; const y = ctx.solY; return (y != null && y > 7 ? jardinAt(x, z, y) : null) ?? P.sol(x, z); };
  // on ne remonte pas une falaise à pied et on ne sort pas du val (vaut aussi en l'air)
  ctx.waterGuard = (X, Z, y) => { const [x, z] = L(X, Z); if (Math.hypot(x, z) > P.RAYON) return true; if (y > 7 && jardinAt(x, z, y) != null) return false; return P.sol(x, z) > (y ?? 0) + 0.9; }; ctx.waterGuard.paroi = true;
  for (const [x, z, r, b, h] of decor.murs) { const k = r * 0.86; ctx.colliders.push({ minX: x - k + O.x, maxX: x + k + O.x, minZ: z - k + O.z, maxZ: z + k + O.z, minY: b, maxY: h, noClimb: true }); }
  for (const [ax, az, bx, bz, b, h] of P.murs()) ctx.colliders.push({ minX: Math.min(ax, bx) + O.x - 0.3, maxX: Math.max(ax, bx) + O.x + 0.3, minZ: Math.min(az, bz) + O.z - 0.3, maxZ: Math.max(az, bz) + O.z + 0.3, minY: b, maxY: h, seg: [ax + O.x, az + O.z, bx + O.x, bz + O.z], noClimb: true });
  ctx.pasDeCarte = 'La forêt n’est sur aucune carte.'; ctx.sansArmes = true;

  // ---------- lumière et brume : dehors, dans la grotte, sous l'eau
  let g = 0, w = 0; const cB = new THREE.Color(), c1 = new THREE.Color(), c2 = new THREE.Color(), dir = new THREE.Vector3(45, 50, -22).normalize();
  scene.fog = new THREE.FogExp2(DEHORS.brume, DEHORS.dens); ctx.fogBaseDensity = DEHORS.dens; ctx.viewDistance = 400;
  ctx.ambianceMonde = (o) => {
    const b = ctx.brumeVal ?? 0; cB.setHex(DEHORS.brume); if (b) cB.lerp(c1.setHex(0x8fb4ba), b * 0.6); cB.lerp(c1.setHex(GROTTE.brume), g).lerp(c2.setHex(NOYE.brume), w);
    const d = (DEHORS.dens + 0.03 * b * b) * (1 - g) + GROTTE.dens * g; scene.fog.density = d + (NOYE.dens - d) * w; scene.fog.color.copy(cB); scene.background?.copy?.(cB); U.brume.value.set(cB.r, cB.g, cB.b, scene.fog.density);
    o.hemi.color.setHex(DEHORS.ciel); o.hemi.groundColor.setHex(DEHORS.sol); o.hemi.intensity = DEHORS.hemi * (1 - 0.86 * g) * (1 - 0.25 * w); o.sun.color.setHex(DEHORS.cle); o.sun.intensity = DEHORS.soleil * (1 - g) * (1 - 0.6 * w); o.fill.intensity = 0.22 * (1 - g); o.lightDir.copy(dir);
    if (w > 0.4) o.hemi.color.setHex(0x9ff0ee); o.renderer.toneMappingExposure = 1.06;
  };

  const cacher = ['ciel', 'nuages']; // le dôme bleu du jeu : ici, un trou noir
  // ---------- la nage, les bêtes, le jeu (créés à la première image : les commandes existent alors)
  let jeu = null, sons = null; const caches = {}; const quitter = () => { try { sessionStorage.setItem('lyon_voyage', '1'); } catch { /* privé */ } const q = new URLSearchParams(location.search); q.delete('ville'); q.delete('monde'); q.set('arrivee', 'couzon'); location.search = q.toString(); };
  ctx.updatables.push((dt) => {
    if (!ctx.rideFollow || !ctx.playerPos) return;
    if (!jeu) {
      createNage(ctx, { eau: (X, Z) => P.eau(...L(X, Z)), sol: (X, Z) => P.sol(...L(X, Z)), plafond: (X, Z) => P.plafond(...L(X, Z)),
        // la Fente se remonte par les racines ; vers le nord, pas avant d'avoir fait le bond
        berge: (X, Z) => { const [a, b] = L(X, Z); return P.fenteD(a, b) < 9 ? (b < P.fenteZ(a) && (jeu?.q.e ?? 0) <= 2 ? 0 : 11) : 3; },
        ouvert: (X, Z) => { const [a, b] = L(X, Z); return (jeu?.q.e ?? 0) >= 9 || !(P.passeD(a, b).d < 0.6 && b < -67.5 && b > -116); }, // (la passe noyée reste fermée jusqu'à la plongée)
        libre: (X, Z) => { const [a, b] = L(X, Z); return !decor.murs.some(([u, v, r]) => Math.hypot(u - a, v - b) < r + 0.4); } }, { peutNager: () => !jeu?.monture.on });
      sons = creerSons(); jeu = creerJeu(ctx, { O, decor, betes: creerBetes(decor.groupe, decor), sons, U, scene, quitter }); ctx.foret = { O, decor, jeu, U, P };
      ctx.nage.surPlonge((X, Z, choc) => { if (choc > 2) { decor.impact.value.set(X, Z, U.t.value); gerbe(X, Z, choc); } }); ctx.nageBulles = (X, Y, Z) => bulle(X, Y, Z);
      decor.palmeEnroulee = () => sons.coup('visqueux', 0.18, 0, 0, 2); const r = jeu.reprise(); ctx.teleport(r.x + O.x, P.sol(r.x, r.z) + 0.1, r.z + O.z, r.cap); ctx.setLook?.(r.cap, 0.04);
    }
    for (const n of cacher) { const o = caches[n] ??= scene.getObjectByName(n); if (o) o.visible = false; }
    dt = Math.min(dt, 0.08); U.t.value += dt; const p = ctx.playerPos(), [x, z] = L(p.x, p.z), c = ctx.camera.position; U.oeil.value.copy(c);
    g += (P.noirceur(...L(c.x, c.z)) - g) * Math.min(1, dt * 3); w += ((ctx.sousEau ?? 0) - w) * Math.min(1, dt * 16); U.sousEau.value = w; U.aura.value.w = 0.04 + 1.25 * g + 0.3 * w;
    jeu.maj(dt, x, p.y, z, ctx.lookYaw?.() ?? 0); decor.maj(dt, x, c.y, z); decor.ciel.position.set(c.x - O.x, c.y, c.z - O.z); decor.ciel.visible = g < 0.96 && w < 0.96; majGouttes(dt);
    if (Math.hypot(x, z) > 900) { const r = jeu.reprise(); ctx.teleport(r.x + O.x, P.sol(r.x, r.z) + 0.1, r.z + O.z, r.cap); } // (retour de l'arène, mort sans point de reprise…)
  });
  // gerbe d'eau et bulles : UN nuage de points à texture ronde
  const N = 90, pos = new Float32Array(N * 3).fill(-99), vit = new Float32Array(N * 4); let nG = 0; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.17, map: decor.halo, color: 0xd6fbff, transparent: true, opacity: 0.75, depthWrite: false })); pts.frustumCulled = false; pts.userData.noCull = pts.userData.noTile = true; scene.add(pts);
  const jeter = (X, Y, Z, vx, vy, vz, vie) => { const i = nG++ % N; pos.set([X, Y, Z], i * 3); vit.set([vx, vy, vz, vie], i * 4); };
  const gerbe = (X, Z, k) => { for (let i = 0; i < Math.min(60, 12 + k * 5); i++) { const a = i * 2.4, r = 0.4 + Math.random() * 1.6; jeter(X + Math.cos(a) * 0.4, 0.05, Z + Math.sin(a) * 0.4, Math.cos(a) * r, 2 + Math.random() * Math.min(6.5, k * 0.7), Math.sin(a) * r, 1.2); } }, bulle = (X, Y, Z) => { for (let i = 0; i < 7; i++) jeter(X + (Math.random() - 0.5) * 0.5, Y - Math.random() * 0.3, Z + (Math.random() - 0.5) * 0.5, 0, 0.9 + Math.random() * 0.6, 0, -2.6); };
  function majGouttes(dt) { let un = false; for (let i = 0; i < N; i++) { const j = i * 4, v = vit[j + 3]; if (!v) continue; un = true; const k = i * 3; if (v > 0) { vit[j + 1] -= 13 * dt; vit[j + 3] = Math.max(0, v - dt); } else vit[j + 3] = Math.min(0, v + dt); pos[k] += vit[j] * dt; pos[k + 1] += vit[j + 1] * dt; pos[k + 2] += vit[j + 2] * dt; if (!vit[j + 3] || (v > 0 ? pos[k + 1] < -0.1 : pos[k + 1] > 0)) { vit[j + 3] = 0; pos[k + 1] = -99; } } if (un) geo.attributes.position.needsUpdate = true; }
  for (const [a, b] of [[P.BULLES.x, P.BULLES.z], [P.PASSE[0][0], P.PASSE[0][1]]]) ctx.updatables.push(() => { if (w > 0.5 && Math.random() < 0.09 && Math.hypot(ctx.camera.position.x - a - O.x, ctx.camera.position.z - b - O.z) < 26) bulle(a + O.x + (Math.random() - 0.5) * 2, P.sol(a, b) + 0.4, b + O.z + (Math.random() - 0.5) * 2); });

  ctx.villeSpawn = { get x() { return (jeu?.reprise() ?? P.DEPART).x + O.x; }, get z() { return (jeu?.reprise() ?? P.DEPART).z + O.z; }, get y() { const r = jeu?.reprise() ?? P.DEPART; return P.sol(r.x, r.z) + 0.1; }, get ry() { return jeu?.reprise().cap ?? 0; } };
  console.info('🌳 Val des Veilleurs', JSON.stringify(decor.stats)); return decor;
}

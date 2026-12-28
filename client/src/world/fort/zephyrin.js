// ZÉPHYRIN ET LUCETTE (28/12/2026), au bivouac du bloc debout (bivouac.js). Lui : les cheveux longs, le bandeau,
// la moustache et la barbiche, posés sur l'os de la tête d'un avatar ordinaire. Elle : une marcheuse que la
// fleur a calmée, assise sur le rondin ; elle se réveille quelques secondes, puis s'endort.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildHuman } from '../human.js';
import { swapForAvatar, garderVisage } from '../avatars.js';
import { donnerVisage } from '../visages.js';
import { makeLabelSprite, setLabel } from '../missions.js';
import { repos, buste, mettreFoulard } from '../soie.js';
import { mesurer } from '../bijoux.js';
import { makeGlowSprite } from '../utils.js';

const peint = (g, f) => { if (!g.index) { g = g.clone(); } const n = g.attributes.position.count, a = new Float32Array(n * 3), q = new THREE.Color(); for (let i = 0; i < n; i++) { f(q, i); a.set([q.r, q.g, q.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
let matCheveux = null;
function coiffer(av) { // origine : 7,5 cm sous le haut du crâne ; z vers l'arrière
  const R = repos(av.model), B = R && buste(R); if (!B) return;
  const m = mesurer(R, B), u = R.unite(B.nom), o = B.cou.clone().addScaledVector(B.x, m.cx * u).addScaledVector(B.y, (m.haut - 0.075) * u).addScaledVector(B.z, m.cz * u);
  const a = R.attacher('Bip01_Head', o, B.x, B.y, B.z), L = [], rx = m.rx, rz = m.rz, gris = new THREE.Color(0x8d8376), clair = new THREE.Color(0xb9ae9c);
  // la nappe de cheveux : du bandeau aux épaules, ouverte devant ; des mèches dans le relief et la couleur
  const N = 72, M = 12, pos = [], col = [], idx = [], q = new THREE.Color();
  for (const cote of [0, 1]) for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { // (dehors, puis dedans, plus sombre)
    const v = j / M, t = i / N, b = (t - 0.5) * 2 * 2.08, bord = 1 - Math.abs(t - 0.5) * 2; // 0 = nuque, ±2,08 rad = devant les oreilles
    const meche = Math.sin(t * 61) * 0.5 + Math.sin(t * 143 + 1.3) * 0.5, ample = 1.035 + 0.16 * Math.sin(Math.min(1, v * 1.5) * 1.7) + 0.022 * meche * (0.3 + v) - cote * 0.05, longueur = (0.27 + 0.05 * Math.sin(t * 29) * bord) * (0.72 + 0.28 * Math.min(1, bord * 2.4));
    const y = 0.012 - v * longueur, rentre = v > 0.45 ? 1 - 0.18 * (v - 0.45) : 1;
    pos.push(Math.sin(b) * rx * ample * rentre, y, Math.cos(b) * rz * ample * rentre + 0.012 * v); q.copy(gris).lerp(clair, 0.45 + 0.45 * meche).multiplyScalar(cote ? 0.45 : 0.72 + 0.28 * (1 - v)); col.push(q.r, q.g, q.b);
  }
  const P = (c, j, i) => c * (M + 1) * (N + 1) + j * (N + 1) + i;
  for (const c of [0, 1]) for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const [p, r, s, w] = [P(c, j, i), P(c, j, i + 1), P(c, j + 1, i), P(c, j + 1, i + 1)]; idx.push(...(c ? [p, r, s, r, w, s] : [p, s, r, r, s, w])); }
  const nappe = new THREE.BufferGeometry(); nappe.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); nappe.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); nappe.setIndex(idx); nappe.computeVertexNormals(); L.push(nappe);
  // le bandeau tissé, trois rangs de couleur, noué sur le côté
  const RANGS = [0x2f8f83, 0xe8b23a, 0xc8452f].map((c) => new THREE.Color(c));
  RANGS.forEach((c, k) => { const g = new THREE.TorusGeometry(1, 0.055, 6, 48).rotateX(Math.PI / 2).scale(rx * 1.04, 0.13, rz * 1.045).translate(0, 0.024 - k * 0.0095, 0); L.push(peint(g, (z, i) => z.copy(c).multiplyScalar(i % 4 < 2 ? 1 : 0.78))); });
  for (const [dx, dz, l] of [[0.012, 0.02, 0.1], [0.02, -0.004, 0.075]]) L.push(peint(new THREE.CapsuleGeometry(0.0065, l, 3, 6).rotateZ(0.25).translate(rx * 1.06 + dx, -0.03 - l / 2, rz * 0.35 + dz), (z) => z.copy(RANGS[0])));
  matCheveux ??= Object.assign(new THREE.MeshLambertMaterial({ vertexColors: true }), { defines: { NO_SNOW: '' } });
  const T = new THREE.Mesh(mergeGeometries(L.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; })), matCheveux);
  T.name = 'zephyrin-cheveux'; T.userData.noShadow = true; T.frustumCulled = false; T.matrixAutoUpdate = false; T.matrix.copy(a.mat); a.os.add(T);
}

export function creerBivouaqueurs(ctx, P, H, { x: X, z: Z }, fleur) {
  const G = new THREE.Group(); G.name = 'bivouac-gens'; G.userData.noCull = G.userData.noTile = true; G.visible = false; ctx.scene.add(G);
  const pos = () => ctx.playerPos?.(), cap = (x, z, bx, bz) => Math.atan2(-(bx - x), -(bz - z));
  const poser = (id, corps, look, x, z, c, seated, pret) => {
    const y = H(x, z), hu = buildHuman({ ...look, seated }), h = hu.group; if (seated) { hu.legL.rotation.x = hu.legR.rotation.x = 1.45; hu.kneeL.rotation.x = hu.kneeR.rotation.x = -1.35; } h.position.set(x, y, z); h.rotation.y = c; h.userData.baseY = y; G.add(h);
    const o = { id, av: null, x, y, z, cap: c, dort: false, P: { p: [x, y, z, c] }, get groupe() { return h.userData.avatar?.group ?? h; } };
    const b = makeLabelSprite('❗', 0.5); b.position.set(x, y + (seated ? 1.75 : 2.2), z); b.userData.repereJeu = true; b.visible = false; G.add(b); o.bulle = b;
    donnerVisage(ctx, `fort_${id}`, () => o.av?.group ?? null); P.gens[id] = o;
    o.habiller = () => swapForAvatar(ctx, h, garderVisage(corps), { seated, pret: (a) => { o.av = a; try { pret(a); } catch (e) { console.warn('[bivouac]', e); } } });
    return o;
  };
  const zx = fleur.x - 2.1, zz = fleur.z + 0.35; // (à côté du sentier, pas dessus ; couzon.js y laisse la place)
  const zephyrin = poser('zephyrin', 'male_adult_03', { shirt: 0x6a4a86, pants: 0x4d6d8c, hair: 0x9a9184, barbe: true, style: 'long' }, zx, zz, cap(zx, zz, X, Z), false, (a) => { chauffer(a); coiffer(a); if (matCheveux) chauds.push(Object.assign(matCheveux, { doux: 0.22 })); import('../visage.js').then((v) => chauds.push(Object.assign(v.moustache(a.group, 0xb9ae9c)?.material ?? {}, { doux: 0.22 }))); });
  const lx = X + 0.1, lz = Z + 1.35;
  const lucette = poser('lucette', 'female_adult_09', { shirt: 0x7a6a52, pants: 0x2b2b28, hair: 0x6b5a48, fem: true, style: 'chignon' }, lx, lz, cap(lx, lz, fleur.x, fleur.z), true, (a) => { chauffer(a); mettreFoulard(a, 1); a.setZombie?.(malade); });
  let malade = true, vu = false, t = 0;
  // le feu de camp, rallumé : lueurs et rond de lumière au sol (aucune vraie lampe), visages un peu éclairés
  const yF = H(X, Z), feu = new THREE.Group(); G.add(feu); const flammes = [[0xff6a1c, 1.5, 0.34], [0xffa63a, 0.95, 0.3], [0xffe08a, 0.5, 0.24]].map(([c, k, h]) => { const s = makeGlowSprite(c, k, 0.75); s.position.set(X, yF + h, Z); feu.add(s); return { s, k, h }; });
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; { const g = cv.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(255,150,60,.75)'); r.addColorStop(0.35, 'rgba(255,120,45,.34)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }
  const rond = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 14, 14).rotateX(-Math.PI / 2).scale(10.5, 1, 10.5), new THREE.MeshBasicMaterial({ map: Object.assign(new THREE.CanvasTexture(cv), { colorSpace: THREE.SRGBColorSpace }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  { const p = rond.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, H(X + p.getX(i), Z + p.getZ(i)) - yF + 0.05); rond.position.set(X, yF, Z); rond.userData.noShadow = true; feu.add(rond); }
  const chauffer = (a) => a.group.traverse((m) => { for (const q of [m.material].flat()) if (q?.emissive && q.map) { q.emissiveMap = q.map; q.needsUpdate = true; chauds.push(q); } }), chauds = [];
  ctx.colliders.push({ minX: zx - 0.25, maxX: zx + 0.25, minZ: zz - 0.25, maxZ: zz + 0.25, minY: zephyrin.y - 0.5, maxY: zephyrin.y + 1.8 });
  return {
    zephyrin, lucette, G,
    /** montrer (ou non) ; Lucette n'est plus là une fois ramenée au fort */
    montrer(on, avecLucette = true) { G.visible = on; lucette.groupe.visible = avecLucette; if (!avecLucette) lucette.bulle.visible = false; if (on && !vu) { vu = true; zephyrin.habiller(); lucette.habiller(); } },
    malade(on) { malade = on; lucette.av?.setZombie?.(on); },
    dormir(on) { lucette.dort = on; setLabel(lucette.bulle, '💤'); lucette.bulle.visible = on; },
    tick(dt) {
      const q = pos(); if (!q || !G.visible) return;
      const g = zephyrin.groupe, d = Math.hypot(q.x - zx, q.z - zz), vise = d < 7 && Math.abs(q.y - zephyrin.y) < 3 ? cap(zx, zz, q.x, q.z) : zephyrin.cap;
      let e = vise - g.rotation.y; e = Math.atan2(Math.sin(e), Math.cos(e)); if (Math.abs(e) > 0.03) g.rotation.y += e * (1 - Math.exp(-dt * 4));
      t += dt; const n = Math.max(0, Math.min(1, ((ctx.env?.night ?? 0) - 0.15) * 2)), v = 0.86 + 0.09 * Math.sin(t * 9.1) + 0.06 * Math.sin(t * 17.3 + 1);
      feu.visible = n > 0.02; if (feu.visible) { flammes.forEach((f, i) => { f.s.scale.setScalar(f.k * (v + 0.05 * Math.sin(t * (11 + i * 4)))); f.s.material.opacity = 0.8 * n * v; f.s.position.y = yF + f.h + 0.03 * Math.sin(t * (7 + i * 3)); }); rond.material.opacity = 0.5 * n * v; }
      for (const m of chauds) { const k = n * v * (m.doux ?? 1); m.emissive?.setRGB(0.19 * k, 0.115 * k, 0.065 * k); }
      if (zephyrin.bulle.visible) zephyrin.bulle.position.y = zephyrin.y + 2.2 + 0.05 * Math.sin(performance.now() / 380);
    },
  };
}

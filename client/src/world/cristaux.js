import * as THREE from 'three';
import { MINERAUX, foursDuJour, jourDe, lieuDe, site } from '../../../shared/cristaux.js';
import { bouche, tapis, bellePiece, matiereCristal, matiereRoc, uEclat, FACE, FENTE, VIRE, PENTE_VIRE } from './cristalModele.js';
import { uCape } from './bijoux.js';

// LES FOURS À CRISTAUX DU JOUR (24/12/2026) : une douzaine de fissures ouvertes dans les
// parois de Chamonix, les mêmes pour tous (shared/cristaux.js, d'après la date). De loin,
// un ÉCLAT qui répond au soleil, puis plus rien : on le cherche à la jumelle, il se
// repère (carte), on monte. De près, un rocher de granite fendu et la vire où se tenir ;
// ouvrir, c'est ui/cristaux.js. Posés sur le relief par tools/cristaux-sites.mjs.
//
// Rendu : une bouche et son tapis de cristaux par four à moins de PRES mètres (2 appels),
// les éclats en UN nuage de points.
const PRES = 700, LOIN = 9500;

export function buildCristaux(ctx, { H, patch, neige = () => 1 }) {
  const G = new THREE.Group(); G.name = 'cristaux';
  ctx.scene.add(G);
  const roc = matiereRoc(); patch?.(roc);
  const mc = matiereCristal();
  const api = { fours: [], jour: -1, vides: new Set(), reperes: new Set(), G, ouvrir: null, surRepere: null };

  // --- les éclats, vus de loin --------------------------------------------------------
  const N = 24, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), don = new Float32Array(N * 4);
  const ge = new THREE.BufferGeometry();
  ge.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); ge.setAttribute('aDon', new THREE.BufferAttribute(don, 4));
  const U = { uT: { value: 0 }, uZoom: { value: 1 }, uPx: { value: 1 }, uJour: { value: 1 }, uOeil: { value: new THREE.Vector3() } };
  const me = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uT, uZoom, uPx, uJour; uniform vec3 uOeil; attribute vec4 aDon; varying vec4 vC; varying float vK;
      void main() {
        vec3 v = uOeil - position; float d = length(v); v /= d;
        // l'éclat vit : double éclair, long silence ; et il faut être du bon côté de la paroi
        float p = fract(uT / (3.4 + aDon.w * 2.2) + aDon.w * 7.0), f = exp(-pow((p - 0.10) * 26.0, 2.0)) + 0.75 * exp(-pow((p - 0.19) * 34.0, 2.0));
        float face = smoothstep(0.02, 0.35, dot(v, normal));
        vK = (0.05 + f) * face * smoothstep(${LOIN.toFixed(1)}, ${(LOIN * 0.8).toFixed(1)}, d) * smoothstep(9.0, 30.0, d) * uJour;
        vC = vec4(aDon.rgb, 1.0);
        vec4 m = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * m;
        vec4 plus = projectionMatrix * vec4(m.xyz * 0.985, 1.0); // (devant le relief simplifié du lointain)
        gl_Position.z = plus.z / plus.w * gl_Position.w;
        gl_PointSize = uPx * (7.0 + 10.0 * sqrt(uZoom)) * (0.45 + 0.9 * min(1.0, f)) * (0.75 + 0.5 * smoothstep(2500.0, 200.0, d));
        if (vK < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      varying vec4 vC; varying float vK;
      void main() { // un point, quatre branches fines
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = length(q);
        float a = exp(-r * r * 26.0) * 1.4 + (exp(-abs(q.x) * 26.0) * exp(-abs(q.y) * 3.6) + exp(-abs(q.y) * 26.0) * exp(-abs(q.x) * 3.6)) * 0.8 * smoothstep(1.0, 0.55, r);
        gl_FragColor = vec4(mix(vC.rgb, vec3(1.0), 0.55 * exp(-r * r * 30.0)) * a * vK, 1.0);
      }`,
  });
  const eclats = new THREE.Points(ge, me);
  eclats.name = 'eclats-cristaux'; eclats.frustumCulled = false; eclats.renderOrder = 6; eclats.userData.noCull = eclats.userData.noTile = eclats.userData.noShadow = true;
  ctx.scene.add(eclats);

  // --- les fours ------------------------------------------------------------------------
  const monde = (f, x, z) => [f.x + Math.cos(f.cap) * x + Math.sin(f.cap) * z, f.z - Math.sin(f.cap) * x + Math.cos(f.cap) * z];
  const local = (f, x, z) => { const dx = x - f.x, dz = z - f.z, c = Math.cos(f.cap), s = Math.sin(f.cap); return [dx * c - dz * s, dx * s + dz * c]; };
  api.monde = monde;
  function reperer(f, muet = false) {
    if (api.reperes.has(f.four)) return;
    api.reperes.add(f.four);
    f.marque = { x: f.x, z: f.z, emoji: '💎', color: '#bfe6ff', label: lieuDe(f.four) };
    if (!api.vides.has(f.four)) (ctx.mapMarks ??= []).push(f.marque);
    if (!muet) api.surRepere?.(f);
  }
  api.reperer = (i, muet) => { const f = api.fours.find((q) => q.four === i); if (f) reperer(f, muet); };
  function effacer(f) {
    if (f.marque) { const k = ctx.mapMarks?.indexOf(f.marque) ?? -1; if (k >= 0) ctx.mapMarks.splice(k, 1); }
    if (f.it) { const k = ctx.interactables.indexOf(f.it); if (k >= 0) ctx.interactables.splice(k, 1); }
    if (f.bloc) ctx.colliders.remove?.(f.bloc);
    if (f.g) G.remove(f.g);
  }
  function etablir(jour) {
    for (const f of api.fours) effacer(f);
    api.jour = jour; api.vides.clear(); api.reperes.clear();
    api.fours = foursDuJour(jour).map((q) => {
      const s = site(q.four), f = { ...s, ...q, jour, y: H(s.x, s.z) }, n = [Math.sin(s.cap), Math.cos(s.cap)];
      const [bx, bz] = monde(f, 0, -1.7), ex = 3.4, m = MINERAUX[q.mineral];
      f.bloc = { minX: bx - ex, maxX: bx + ex, minZ: bz - ex, maxZ: bz + ex, minY: f.y - 6, maxY: f.y + 2.9, obb: [bx, bz, s.cap, 1.9, 2.75], noClimb: true };
      ctx.colliders.push(f.bloc);
      f.n = [n[0], 0.25, n[1]]; f.coul = new THREE.Color(m.id === 'fluorite' ? 0xff8fb0 : m.id === 'fume' ? 0xffd9a0 : m.id === 'gwindel' ? 0xc8ffd9 : 0xdff2ff); f.nb = q.n;
      const [ix, iz] = monde(f, 0, 1.5);
      f.it = { x: ix, z: iz, y: f.y + 1.05, y0: f.y - 3.4, y1: f.y + 3, r: 3.2, label: `E — ⛏️ Ouvrir le four`, when: () => !api.vides.has(f.four) && !ctx.isDriving?.(), action: () => api.ouvrir?.(f) };
      ctx.interactables.push(f.it);
      return f;
    });
    peindreEclats();
  }
  function peindreEclats() {
    let k = 0;
    for (const f of api.fours) {
      if (api.vides.has(f.four) || k >= N) continue;
      const [x, z] = monde(f, 0, FACE + 0.15);
      pos.set([x, f.y + FENTE, z], k * 3); nor.set(f.n, k * 3); don.set([f.coul.r, f.coul.g, f.coul.b, ((f.four * 37) % 97) / 97], k * 4); k++;
    }
    ge.setDrawRange(0, k);
    for (const a of ['position', 'normal', 'aDon']) ge.attributes[a].needsUpdate = true;
  }
  function batir(f) {
    const g = new THREE.Group();
    const r = new THREE.Mesh(bouche(neige(f.y)), roc), t = new THREE.Mesh(tapis(f.mineral), mc), b = new THREE.Mesh(bellePiece(f.mineral), mc);
    b.scale.setScalar(0.3); b.position.set(0.1, FENTE - 0.27, FACE - 0.32); b.rotation.set(0.35, 0.4, 0.1); // la belle, au milieu : c'est elle qu'on sort
    for (const m of [r, t, b]) { m.userData.noTile = m.userData.noCull = true; m.receiveShadow = m === r; g.add(m); }
    r.castShadow = true; t.userData.noShadow = b.userData.noShadow = true;
    g.position.set(f.x, f.y, f.z); g.rotation.y = f.cap; g.name = `four-${f.four}`;
    G.add(g);
    f.g = g; f.tapis = t; f.belle = b;
    montrerVide(f);
  }
  function montrerVide(f) { if (!f.g) return; const v = api.vides.has(f.four); f.belle.visible = !v; f.tapis.visible = !v; }
  /** fours déjà vidés aujourd'hui (serveur) */
  api.vider = (liste) => {
    for (const i of liste) {
      if (api.vides.has(i)) continue;
      api.vides.add(i);
      const f = api.fours.find((q) => q.four === i); if (!f) continue;
      montrerVide(f);
      const k = f.marque ? ctx.mapMarks?.indexOf(f.marque) ?? -1 : -1; if (k >= 0) ctx.mapMarks.splice(k, 1);
    }
    peindreEclats();
  };

  // la vire : un sol plat devant la bouche
  const avant = ctx.terrainHeight;
  ctx.terrainHeight = (x, z) => {
    for (const f of api.fours) {
      if (Math.abs(x - f.x) > 5.4 || Math.abs(z - f.z) > 5.4) continue;
      const [a, b] = local(f, x, z);
      if (Math.abs(a) < 4.5 && b > 0.1 && b < 2.6) return Math.max(avant(x, z), f.y - 0.04 - Math.max(0, Math.abs(a) - VIRE) * PENTE_VIRE);
    }
    return avant(x, z);
  };

  // --- chaque image -----------------------------------------------------------------------
  let t = 0, tj = 0, tv = 0, vise = null, tenu = 0;
  const _d = new THREE.Vector3();
  const visible = (f, c) => { // rien entre l'œil et le four (relief au pas de ~1/60 du trajet)
    const y1 = f.y + FENTE, d = Math.hypot(f.x - c.x, f.z - c.z), n = Math.min(90, Math.max(12, Math.ceil(d / 45)));
    for (let i = 1; i < n; i++) { const k = i / n; if (k * d > d - 14) break; if (H(c.x + (f.x - c.x) * k, c.z + (f.z - c.z) * k) > c.y + (y1 - c.y) * k + 3 * k) return false; }
    return true;
  };
  api.visible = visible;
  ctx.updatables.push((dt) => {
    t += dt; U.uT.value = t; uEclat.value = t; uCape.value = t;
    const cam = ctx.camera, c = cam.position;
    U.uOeil.value.copy(c); U.uZoom.value = cam.zoom; U.uPx.value = Math.min(2, window.innerHeight / 640) * (ctx.renderer?.getPixelRatio?.() ?? 1);
    const nuit = ctx.env?.night ?? 0;
    U.uJour.value = 1 - 0.72 * nuit; // (la lune les fait briller un peu)
    eclats.visible = !ctx.inHiFi && !ctx.inPocket?.();
    if ((tj -= dt) <= 0) {
      tj = 1;
      const j = jourDe(Date.now());
      if (j !== api.jour) { etablir(j); api.surJour?.(j); }
      for (const f of api.fours) {
        const d = Math.hypot(f.x - c.x, f.z - c.z);
        if (d < PRES && !f.g) batir(f);
        if (f.g) f.g.visible = d < PRES * 1.15;
        if (d < 45 && Math.abs(c.y - f.y) < 30 && !api.vides.has(f.four)) reperer(f); // tombé dessus : repéré
      }
    }
    // à la jumelle : tenir un éclat au centre des oculaires une demi-seconde le repère
    if ((tv -= dt) > 0) return;
    tv = 0.1;
    if (!ctx.voyage?.jumellesOn) { vise = null; return; }
    cam.getWorldDirection(_d);
    let best = null, ba = 0.13 / cam.zoom;
    for (const f of api.fours) {
      if (api.vides.has(f.four) || api.reperes.has(f.four)) continue;
      const dx = f.x - c.x, dy = f.y + FENTE - c.y, dz = f.z - c.z, d = Math.hypot(dx, dy, dz);
      if (d > LOIN * 0.95 || -(dx * f.n[0] + dz * f.n[2]) / d < 0.05) continue;
      const a = Math.acos(Math.min(1, (dx * _d.x + dy * _d.y + dz * _d.z) / d));
      if (a < ba) { ba = a; best = f; }
    }
    if (best && best === vise) { tenu += 0.1; if (tenu >= 0.5 && visible(best, c)) { reperer(best); vise = null; } } else { vise = best; tenu = 0; }
  });
  etablir(jourDe(Date.now()));
  ctx.cristaux = api;
  return api;
}

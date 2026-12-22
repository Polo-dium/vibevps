// LA MAQUETTE de coco.png, V3 (22/12/2026, Polo : « améliore le rendu de la
// ville, notamment le Crayon ; et la salle, devant ») : ce n'est plus une ville
// inventée. Les immeubles sont ceux de la carte du jeu (ctx.mapGeo : emprises
// et hauteurs réelles), le relief et les fleuves aussi, au 1/480, hauteurs
// × 1,7. Devant, CE laboratoire : ses propres murs et meubles, réduits.
// Repère de la table : est à droite, nord au fond (−x, +z du local).
import * as THREE from 'three';

export const ECH = 1 / 480, HAUT = 1.7;
const CX = 520, CZ = -330; // milieu de la table, en mètres du jeu (Bellecour = 0, 0)
const CRAYON = [1690, -362];

export function batirMaquette(ctx, T, U, hash) {
  const g3 = new THREE.Group(); g3.name = 'coco-maquette'; g3.position.set(T.v, T.y, T.u); g3.rotation.y = Math.PI;
  const geo = ctx.mapGeo, demiX = (T.l / 2 - 0.05) / ECH, demiZ = (T.p / 2 - 0.05) / ECH, jet = [];
  const dansX = (x) => Math.abs(x - CX) < demiX, dansZ = (z) => Math.abs(z - CZ) < demiZ;
  const M = ctx.waterMask, sec = (x, z) => { if (!M?.grid) return true; const c = Math.floor((x + M.bound) / M.res), r = Math.floor((z + M.bound) / M.res); return !(c >= 0 && r >= 0 && c < M.n && r < M.n && M.grid[r * M.n + c]); };
  const sol = (x, z) => { const s = ctx.solY; ctx.solY = -1e9; const y = ctx.terrainHeight(x, z); ctx.solY = s; return Number.isFinite(y) ? Math.max(0, Math.min(160, y)) : 0; };
  // --- le sol : une toile (terre, parcs, eau, rues) drapée sur le relief ----
  const PW = 1840, PH = Math.round(PW * demiZ / demiX), px = PW / (2 * demiX);
  const X = (x) => (x - CX + demiX) * px, Z = (z) => (z - CZ + demiZ) * px;
  const peindre = (nuit) => { const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d');
    g.fillStyle = nuit ? '#000' : '#8d8a7c'; g.fillRect(0, 0, PW, PH);
    if (!geo) return c;
    const trace = (P, i) => { const a = P.st[i], b = P.st[i + 1]; g.moveTo(X(P.xy[a]), Z(P.xy[a + 1])); for (let k = a + 2; k < b; k += 2) g.lineTo(X(P.xy[k]), Z(P.xy[k + 1])); };
    if (!nuit) { g.fillStyle = '#5f7f4d'; g.beginPath(); for (let i = 0; i < geo.greens.n; i++) trace(geo.greens, i); g.fill('nonzero'); }
    if (!nuit) { const pas = 2, im = g.getImageData(0, 0, PW, PH), d = im.data; for (let j = 0; j < PH; j += pas) for (let i = 0; i < PW; i += pas) if (!sec(CX - demiX + (i + 1) / px, CZ - demiZ + (j + 1) / px)) for (let q = 0; q < pas; q++) for (let r = 0; r < pas; r++) { const o = ((j + q) * PW + i + r) * 4; if (i + r < PW && j + q < PH) { d[o] = 38; d[o + 1] = 78; d[o + 2] = 112; } } g.putImageData(im, 0, 0); }
    g.lineCap = g.lineJoin = 'round';
    for (const [mini, l, t] of nuit ? [[4.5, 5, '#5a3c1a'], [5.5, 8, '#a8702c'], [7, 12, '#ffb558']] : [[4.5, 7, '#b9b4a6'], [7, 14, '#cfcabb']]) { g.strokeStyle = t; g.lineWidth = Math.max(1, l * px); g.beginPath(); for (let i = 0; i < geo.roads.n; i++) if (geo.roads.w[i] >= mini) trace(geo.roads, i); g.stroke(); }
    return c; };
  const tx = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; jet.push(t); return t; };
  const NX = 150, NZ = 74, plan = new THREE.PlaneGeometry(demiX * 2 * ECH, demiZ * 2 * ECH, NX, NZ).rotateX(-Math.PI / 2), pp = plan.attributes.position;
  for (let i = 0; i < pp.count; i++) pp.setY(i, sol(CX + pp.getX(i) / ECH, CZ + pp.getZ(i) / ECH) * ECH * HAUT);
  plan.computeVertexNormals();
  const ALLUME = `uniform float uVille; float allume(vec2 p) { float q = length(p - vec2(${(1.2).toFixed(1)}, ${(demiZ * ECH).toFixed(2)})) * 0.125; return smoothstep(q, q + 0.09, uVille * 1.25); }`;
  const matSol = new THREE.ShaderMaterial({ uniforms: { uVille: U.uVille, tJour: { value: tx(peindre(false)) }, tNuit: { value: tx(peindre(true)) } },
    vertexShader: 'varying vec2 vU, vP; varying float vN; void main() { vU = uv; vP = position.xz; vN = dot(normal, normalize(vec3(-0.45, 0.8, 0.35))); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${ALLUME} uniform sampler2D tJour, tNuit; varying vec2 vU, vP; varying float vN; void main() { vec3 c = texture2D(tJour, vU).rgb * (0.10 + 0.26 * uVille) * (0.35 + 0.9 * vN); c += texture2D(tNuit, vU).rgb * allume(vP) * 1.15; gl_FragColor = vec4(c, 1.0); #include <colorspace_fragment>\n }`.replace('#include', '\n#include') });
  const mS = new THREE.Mesh(plan, matSol); jet.push(plan, matSol);
  // --- les immeubles --------------------------------------------------------
  const pos = [], nor = [], fen = [], tei = [];
  const T0 = [[0.91, 0.82, 0.66], [0.88, 0.74, 0.58], [0.93, 0.88, 0.78], [0.84, 0.79, 0.72], [0.9, 0.79, 0.7]], T1 = [[0.62, 0.68, 0.74], [0.72, 0.74, 0.76], [0.54, 0.62, 0.7]];
  const pt = (x, y, z) => pos.push((x - CX) * ECH, y * ECH * HAUT, (z - CZ) * ECH);
  let nb = 0;
  if (geo?.bld.h) {
    const mini = ctx.detail === 'bas' ? 420 : 150, B = geo.bld;
    for (let i = 0; i < B.n; i++) {
      const x0 = B.box[i * 4], z0 = B.box[i * 4 + 1], x1 = B.box[i * 4 + 2], z1 = B.box[i * 4 + 3];
      if (!dansX(x0) || !dansX(x1) || !dansZ(z0) || !dansZ(z1)) continue;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (Math.hypot(mx - CRAYON[0], mz - CRAYON[1]) < 45) continue; // refait à part
      // contour simplifié : à cette échelle, un décrochement de 2,5 m = 5 mm
      const c = []; for (let k = B.st[i]; k < B.st[i + 1]; k += 2) { const x = B.xy[k], z = B.xy[k + 1]; if (!c.length || Math.hypot(x - c.at(-1).x, z - c.at(-1).y) > 2.5) c.push(new THREE.Vector2(x, z)); }
      while (c.length > 3 && c[0].distanceTo(c.at(-1)) < 2.5) c.pop();
      const aire = THREE.ShapeUtils.area(c); if (c.length < 3 || Math.abs(aire) < mini) continue;
      if (aire < 0) c.reverse();
      const h = Math.max(6, Math.min(140, B.h[i])), y0 = sol(mx, mz), q = hash(i, 5), t = h > 45 ? T1[i % 3] : T0[Math.floor(q * 5)], bas = y0 - 8, haut = y0 + h;
      let u = Math.floor(q * 900) * 4;
      for (let k = 0; k < c.length; k++) { const a = c[k], b = c[(k + 1) % c.length], l = a.distanceTo(b), nx = (b.y - a.y) / l, nz = -(b.x - a.x) / l;
        for (const [p, y] of [[a, bas], [a, haut], [b, bas], [b, bas], [a, haut], [b, haut]]) { pt(p.x, y, p.y); nor.push(nx, 0, nz); fen.push(p === a ? u : u + l, y - y0); tei.push(...t); }
        u += l; }
      const toit = h > 45 || Math.abs(aire) > 2600 ? [0.55, 0.55, 0.53] : [0.68 + q * 0.1, 0.38 + q * 0.07, 0.27];
      for (const f of THREE.ShapeUtils.triangulateShape(c, [])) for (const k of [f[0], f[2], f[1]]) { pt(c[k].x, haut, c[k].y); nor.push(0, 1, 0); fen.push(0, -1); tei.push(...toit); }
      nb++;
    }
  }
  // LE CRAYON : fût cylindrique à fenêtres, bandeau, puis une POINTE pleine
  const tour = (x, z, y0, y1, r0, r1, n, t, vitre) => { for (let k = 0; k < n; k++) { const a = k / n * 6.2832, b = (k + 1) / n * 6.2832, P = [[a, y0, r0], [a, y1, r1], [b, y0, r0], [b, y0, r0], [a, y1, r1], [b, y1, r1]]; for (const [w, y, r] of P) { pt(x + Math.cos(w) * r, y, z + Math.sin(w) * r); const m = (a + b) / 2; nor.push(Math.cos(m), r1 < r0 ? 0.5 : 0, Math.sin(m)); fen.push(vitre ? 4000 + w * r0 : 0, vitre ? y - y0 : -1); tei.push(...t); } } };
  { const [x, z] = CRAYON, y = sol(x, z), br = [0.75, 0.5, 0.38]; tour(x, z, y - 4, y + 138, 21, 21, 28, br, true); tour(x, z, y + 138, y + 142, 22.5, 22.5, 28, [0.6, 0.42, 0.33], false); tour(x, z, y + 142, y + 165, 21, 0.4, 28, [0.8, 0.55, 0.42], false); }
  // la basilique : quatre tours crénelées ; la tour métallique de Fourvière
  const bas = ctx.pois?.find((p) => p.id === 'basilique');
  if (bas && dansX(bas.x) && dansZ(bas.z)) { const y = sol(bas.x, bas.z), bl = [0.97, 0.94, 0.86]; for (const [a, b] of [[-26, -13], [-26, 13], [30, -13], [30, 13]]) { tour(bas.x + a, bas.z + b, y - 6, y + 46, 6, 5.4, 8, bl, false); tour(bas.x + a, bas.z + b, y + 46, y + 49, 6.8, 6.8, 8, bl, false); } }
  const gI = new THREE.BufferGeometry();
  gI.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gI.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(nor, (v) => v * 127), 3, true)); gI.setAttribute('aFen', new THREE.Float32BufferAttribute(fen, 2)); gI.setAttribute('aTeinte', new THREE.BufferAttribute(Uint8Array.from(tei, (v) => v * 255), 3, true));
  const matI = new THREE.ShaderMaterial({ uniforms: { uVille: U.uVille }, side: THREE.DoubleSide,
    vertexShader: 'attribute vec2 aFen; attribute vec3 aTeinte; varying vec2 vF, vP; varying vec3 vT, vN; void main() { vF = aFen; vT = aTeinte; vN = normal; vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${ALLUME} varying vec2 vF, vP; varying vec3 vT, vN;
      float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        float on = allume(vP), l = 0.42 + 0.5 * max(0.0, vN.y) + 0.22 * dot(vN, vec3(-0.6, 0.0, 0.8));
        vec3 c = vT * vT * l * (0.07 + 0.42 * uVille);
        if (vF.y > 0.0) {
          vec2 f = vec2(vF.x / 3.6, vF.y / 3.3), i = floor(f), r = fract(f), w = fwidth(f);
          float fl = clamp(1.6 - 2.2 * max(w.x, w.y), 0.0, 1.0); // fenêtres nettes de près, moyennées de loin
          vec2 b = smoothstep(vec2(0.22, 0.2) - w, vec2(0.22, 0.2) + w, r) * (1.0 - smoothstep(vec2(0.78, 0.82) - w, vec2(0.78, 0.82) + w, r));
          float al = step(0.5, h2(i + 3.0)); float v = mix(0.33 * 0.5, b.x * b.y * al, fl);
          c = mix(c, c * 0.35, mix(0.16, b.x * b.y * (1.0 - al), fl)); vec3 amb = mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.84, 0.6), h2(i + 9.0));
          if (vF.y < 3.3) { amb = vec3(1.0, 0.75, 0.42); v = max(v, 0.3); }
          c += amb * v * on * 0.95;
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }` });
  const mI = new THREE.Mesh(gI, matI); jet.push(gI, matI);
  for (const m of [mS, mI]) { m.userData.noCull = m.userData.noTile = true; m.frustumCulled = false; g3.add(m); }
  g3.userData.immeubles = nb;
  return { groupe: g3, detruire() { g3.removeFromParent(); jet.forEach((j) => j.dispose()); } };
}

// Ce laboratoire en réduction : les VRAIS maillages de la pièce (mêmes
// géométries, matériaux simples sans contamination), sans plafond. Les murs ne
// se voient que de l'intérieur : celui de devant s'efface tout seul.
export function reduire(sources, echelle) {
  const g = new THREE.Group(), mats = new Map(), jet = [];
  for (const { m, dans } of sources) {
    const o = m.material, cle = o.uuid;
    if (!mats.has(cle)) { const n = new THREE.MeshBasicMaterial({ map: o.map ?? null, vertexColors: !!o.vertexColors, side: o.side, transparent: o.transparent, alphaTest: o.alphaTest, opacity: o.opacity, fog: false }); mats.set(cle, n); jet.push(n); }
    const c = new THREE.Mesh(m.geometry, mats.get(cle)); c.matrixAutoUpdate = false; c.matrix.copy(dans); c.userData.noCull = c.userData.noTile = true; c.frustumCulled = false; g.add(c);
  }
  g.scale.setScalar(echelle); g.rotation.y = -Math.PI / 2; // on avance vers −x
  return { groupe: g, detruire() { g.removeFromParent(); jet.forEach((j) => j.dispose()); } };
}

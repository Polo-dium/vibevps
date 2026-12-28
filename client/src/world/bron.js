// L'AÉRODROME DE LYON-BRON (26/12/2026, Polo : « l'aérodrome au milieu de la ville c'est bizarre, à voir si on pourra le
// déplacer à l'aérodrome de Bron ») : le vrai, à sa vraie place, 9 km à l'est de Bellecour, dans la campagne de
// couronne.js. Piste 16/34, voies, aires et bâtiments relevés par l'IGN et OpenStreetMap (public/bron/SOURCES.md) ; on y
// vient par le menu (voyages.js) ou en vol. Bâti par tranches quand on s'en approche ; avions : aviation.js.
//   ctx.bron = { etat, charger(), borner(p), loin(p) }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AXE, CAP, CHAMP, O, PISTE, PLACES, Y, borner, local, monde } from '../../../shared/bron.js';
import { creerSouffle, derouler } from './decale.js';
import { withMatiere } from '../render/matieres.js';
import { compilerLot, attendrePrets } from '../render/prechauffe.js';
import { flattenColored } from './utils.js';
import { buildPlaneModel } from './aviation.js';
import { state } from '../state.js';
import { EN } from '../i18n.js';

const T = (fr, en) => (EN ? en : fr);
const paires = (p) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };

// Repère de l'aérodrome : à 9 km de l'origine, une position monde interpolée dans le shader saute de 1,6 mm en moyenne
// (jusqu'à 10) d'une image à l'autre, soit plusieurs pixels au ras du sol : le bitume GLISSAIT sous les pieds
// (client/banc-sol.html). Sommets et motifs partent donc d'ici, la grande translation se fait en double : 0,05 mm.
const ORI = [8487, Y, 3000];

export function createBron(ctx, { renderer, scene, camera, cible, qualite }) {
  if (!ctx.airport?.bron) return null;
  const C = { etat: 'repos', erreur: null, ms: 0, triangles: 0 }, G = new THREE.Group(); G.name = 'bron'; Object.assign(G.userData, { noCull: true, noTile: true }); scene.add(G); G.visible = false;
  const file = [], vus = new Set(); let attente = false, J = null;
  const mettre = (o, nom, ombre = false) => { if (o.isMesh && !o.isInstancedMesh && !o.position.lengthSq()) { o.geometry.translate(-ORI[0], -ORI[1], -ORI[2]); o.geometry.computeBoundingSphere(); o.position.set(...ORI); } o.name = `bron-${nom}`; Object.assign(o.userData, { noCull: true, noTile: true, noSeason: true }); if (!ombre) o.userData.noShadow = true; o.castShadow = ombre; o.receiveShadow = true; const g = o.geometry; C.triangles += ((g.index?.count ?? g.attributes.position.count) / 3) * (o.count ?? 1); file.push(o); return o; };
  C.loin = (p) => Math.hypot(p.x - PLACES.arrivee[0], p.z - PLACES.arrivee[1]);
  C.borner = (p) => { const q = borner(p.x, p.z); if (!q) return false; p.x = q[0]; p.z = q[1]; return true; };

  // ---------- revêtement : le vrai contour, îlots d'herbe compris ; la photo donne sa patine, la matière son grain
  const plat = (geos, y) => { const g = mergeGeometries(geos); g.translate(0, y, 0); return g; };
  function polygone(P, trous = []) { // à plat, vers le haut
    const v = (p) => { const L = paires(p).map(([x, z]) => new THREE.Vector2(x, z)); const [a, b] = [L[0], L.at(-1)]; if (a.distanceTo(b) < 0.05) L.pop(); return L; };
    const a = v(P), T_ = trous.map(v), F = THREE.ShapeUtils.triangulateShape(a, T_), V = [a, ...T_].flat(), pos = new Float32Array(V.length * 3), nor = new Float32Array(V.length * 3), uv = new Float32Array(V.length * 2), idx = [];
    V.forEach((q, i) => { pos.set([q.x, 0, q.y], i * 3); nor[i * 3 + 1] = 1; });
    for (const [i, j, k] of F) { const s = (V[j].x - V[i].x) * (V[k].y - V[i].y) - (V[j].y - V[i].y) * (V[k].x - V[i].x); idx.push(i, s > 0 ? k : j, s > 0 ? j : k); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  function ruban(L, l, d = 0) { // bande de largeur l le long d'une ligne, décalée de d
    const n = L.length, pos = [], idx = [], nor = [], uv = [];
    for (let i = 0; i < n; i++) { const a = L[Math.max(0, i - 1)], b = L[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], k = Math.hypot(dx, dz) || 1, nx = -dz / k, nz = dx / k; for (const s of [-1, 1]) { pos.push(L[i][0] + nx * (d + s * l / 2), 0, L[i][1] + nz * (d + s * l / 2)); nor.push(0, 1, 0); uv.push(0, 0); } if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q - 1, q + 1, q); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  const rect = (u0, u1, v0, v1) => ruban([monde(u0, (v0 + v1) / 2), monde(u1, (v0 + v1) / 2)], Math.abs(v1 - v0));
  const peinture = (c, k) => { const m = new THREE.MeshLambertMaterial({ color: c, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -k, side: THREE.DoubleSide }); m.userData.noSeason = true; return m; };

  function* batirSol() {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), H = ctx.couronne.uniformesPhoto();
    m.userData.shaderPatch = (sh) => {
      Object.assign(sh.uniforms, ctx.couronne.uniformesBron(), H);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBr;').replace('#include <project_vertex>', '#include <project_vertex>\nvBr = transformed.xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vBr; uniform sampler2D uCBron; uniform vec4 uCBr; uniform float uCNuit, uCHiver; ${ctx.couronne.glslTon}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { // bitume : gris un peu bleuté, taches et reprises de la photo, joints des dalles (7,5 m)
            vec3 b = texture2D(uCBron, (vBr - (uCBr.xy - vec2(${ORI[0].toFixed(1)}, ${ORI[2].toFixed(1)}))) / uCBr.zw).rgb; float l = dot(b, vec3(0.3, 0.6, 0.1));
            vec3 c = mix(vec3(0.115, 0.118, 0.122), vec3(l) * vec3(0.96, 0.98, 1.0), 0.62);
            vec2 j = abs(fract(vec2(dot(vBr, vec2(${AXE[0]}, ${AXE[1]})), dot(vBr, vec2(${AXE[1]}, ${-AXE[0]}))) / 7.5) - 0.5) * 7.5; float px = max(length(dFdx(vBr)), length(dFdy(vBr)));
            c *= 1.0 - 0.35 * smoothstep(3.70, 3.735, max(j.x, j.y)) * (1.0 - smoothstep(0.03, 0.14, px));
            diffuseColor.rgb = c * mix(1.0, 0.40, uCNuit);
          }`);
    };
    m.userData.shaderPatchKey = 'bron-sol'; withMatiere(m, 'asphalte', { size: 3, bump: 0.5, chroma: 0, far: 60, local: true }); if (m.onBeforeCompile !== m.userData.shaderPatch) { m.onBeforeCompile = m.userData.shaderPatch; m.customProgramCacheKey = () => m.userData.shaderPatchKey; }
    mettre(new THREE.Mesh(plat(J.piste.map(([p, ...t]) => polygone(p, t)), Y + 0.03), m), 'revetement'); yield;

    // ---------- piste 16/34 : bords, axe, seuils, zones de toucher ; chiffres
    const { L, l, t16, t34 } = PISTE, B = [], e = 0.9;
    B.push(rect(t16, t34, -l / 2 + 0.6, -l / 2 + 0.6 + e), rect(t16, t34, l / 2 - 0.6 - e, l / 2 - 0.6));
    for (let u = t16 + 90; u < t34 - 90; u += 50) B.push(rect(u, u + 30, -0.45, 0.45));
    for (const [t, s] of [[t16, 1], [t34, -1]]) {
      B.push(rect(t, t + s * 1.8, -l / 2, l / 2)); for (let k = 0; k < 6; k++) for (const c of [-1, 1]) { const v = c * (2.7 + k * 3.4); B.push(rect(t + s * 8, t + s * 38, v - 0.85, v + 0.85)); }
      for (const [d, long, larg] of [[150, 22.5, 3], [300, 45, 6], [450, 22.5, 3]]) for (const c of [-1, 1]) B.push(rect(t + s * d, t + s * (d + long), c * 9 - larg / 2, c * 9 + larg / 2));
    }
    // flèches vers les seuils décalés
    for (const [a, t, s] of [[60, t16, 1], [L - 40, t34, -1]]) for (let u = a; s * (t - u) > 45; u += s * 48) { B.push(rect(u, u + s * 22, -0.45, 0.45)); for (const c of [-1, 1]) B.push(ruban([monde(u + s * 22, 0), monde(u + s * 13, c * 4.2)], 0.9)); }
    mettre(new THREE.Mesh(plat(B, Y + 0.05), peinture(0xe9e8e0, 16)), 'marques'); yield;
    for (const [txt, t, s] of [['16', t16, 1], ['34', t34, -1]]) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#ecebe4'; g.font = '900 118px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 64, 70, 120);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const q = new THREE.PlaneGeometry(9.5, 14).rotateX(-Math.PI / 2).rotateY(s > 0 ? CAP[16] : CAP[34]), [x, z] = monde(t + s * 52, 0); q.translate(x, Y + 0.055, z);
      const mt = peinture(0xffffff, 18); mt.map = tex; mt.transparent = true; mt.depthWrite = false; mettre(new THREE.Mesh(q, mt), `numero-${txt}`);
    }
    yield;
    // voies de circulation : axe jaune ; aires : contours blancs et places
    const N = []; for (const v of J.voies) N.push(ruban(paires(v), 0.32)); for (const [x, z] of ['plane-0', 'plane-1', 'plane-2', 'mirage'].map((k) => PLACES[k])) { const [u, v] = local(x, z); N.push(rect(u - 0.2, u + 0.2, v - 6, v + 16), rect(u - 5, u + 5, v - 6.4, v - 6)); }
    mettre(new THREE.Mesh(plat(N, Y + 0.05), peinture(0xd9a21b, 16)), 'axes');
  }

  // ---------- bâtiments : vrais contours, bardage et grandes portes des hangars dans le shader
  function matiereBati() {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff }); m.defines = { NO_SNOW: '' }; m.userData.noSeason = true;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uCNuit = ctx.couronne.uniformesPhoto().uCNuit;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aM; attribute vec3 aC; varying vec4 vM; varying vec3 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM; vC = aC;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vM; varying vec3 vC; uniform float uCNuit; float bH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          // vM : distance le long du mur, hauteur, longueur du mur, genre + hauteur/100 (genre : 0 divers, 1 hangar, 2 aérogare, 3 atelier ; 9 toit)
          float g = floor(vM.w), hT = fract(vM.w) * 100.0, bLum = 0.0; vec3 c = vC; float px = max(length(dFdx(vM.xy)), length(dFdy(vM.xy))), net = 1.0 - smoothstep(0.05, 0.4, px);
          if (g > 8.5) { c *= 1.0 - 0.18 * net * step(0.92, fract(vM.x / 1.1)); }
          else if (g == 1.0 || g == 3.0) {
            c = g == 1.0 ? mix(vec3(0.46, 0.50, 0.53), vC, 0.25) : mix(vec3(0.40, 0.40, 0.38), vC, 0.3);
            c *= 0.86 + 0.14 * mix(0.5, smoothstep(0.2, 0.5, abs(fract(vM.x / 0.32) - 0.5)), net);
            if (vM.y < 1.1) c = vec3(0.30, 0.30, 0.29);
            float bord = min(vM.x, vM.z - vM.x), porte = g == 1.0 && vM.z > 24.0 ? step(vM.z * 0.09, bord) * step(vM.y, hT * 0.76) : 0.0;
            if (porte > 0.5) { // vantaux coulissants : cadre, nervures, bande vitrée
              float w = (vM.z * 0.82) / max(4.0, floor(vM.z * 0.82 / 6.0)), x = fract((vM.x - vM.z * 0.09) / w) * w, cadre = max(step(x, 0.12), step(w - 0.12, x));
              c = mix(vec3(0.62, 0.65, 0.66), vec3(0.25, 0.27, 0.29), max(cadre, step(abs(vM.y - hT * 0.30), 0.06)));
              float vit = step(hT * 0.52, vM.y) * step(vM.y, hT * 0.66) * step(0.35, x) * step(x, w - 0.35); c = mix(c, vec3(0.10, 0.13, 0.16), vit); bLum = vit * 0.55;
            }
            c = mix(c, vec3(0.78, 0.80, 0.80), step(hT - 0.55, vM.y));
          } else {
            c = g == 2.0 ? vec3(0.70, 0.70, 0.67) : mix(vec3(0.60, 0.56, 0.49), vC, 0.2);
            vec2 u = vec2(vM.x / (g == 2.0 ? 1.8 : 3.0), vM.y / 3.1), f = fract(u); float fen = g == 2.0 ? step(0.10, f.x) * step(f.x, 0.94) * step(0.22, f.y) * step(f.y, 0.90) : step(0.24, f.x) * step(f.x, 0.76) * step(0.32, f.y) * step(f.y, 0.80);
            fen *= step(vM.y, hT - 0.7) * step(0.4, min(vM.x, vM.z - vM.x)); float r = bH(floor(u) + vM.z);
            c = mix(c, mix(vec3(0.09, 0.12, 0.15), vec3(0.26, 0.33, 0.39), f.y * (0.4 + 0.6 * r)), fen * mix(0.45, 1.0, net)); bLum = fen * step(0.55, r) * 0.8;
          }
          diffuseColor.rgb = c * mix(1.0, 0.42, uCNuit);`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.78, 0.48) * bLum * uCNuit;');
    };
    m.customProgramCacheKey = () => 'bron-bati'; return m;
  }
  function* batirBatis() {
    const pos = [], nor = [], aM = [], aC = [], lin = (v) => Math.pow(v / 255, 2.2);
    const som = (p, n, m, c) => { pos.push(...p); nor.push(...n); aM.push(...m); aC.push(...c); };
    for (const [genre, h, r, v, b, p] of J.batis) {
      if (!(pos.length % 7)) yield; let P = paires(p), aire = 0; for (let i = 0; i < P.length; i++) { const [a, c] = [P[i], P[(i + 1) % P.length]]; aire += a[0] * c[1] - c[0] * a[1]; } if (aire > 0) P = P.reverse(); // (murs vers le dehors)
      const [cx, cz] = P.reduce((s, q) => [s[0] + q[0] / P.length, s[1] + q[1] / P.length], [0, 0]), y0 = Math.min(...P.map(([x, z]) => ctx.terrainHeight(x, z))) - 0.3, y1 = y0 + 0.3 + Math.max(3, h), col = [lin(r), lin(v), lin(b)], w = genre + Math.min(0.99, (y1 - y0) / 100);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const presDuTerrain = (() => { const [u, q] = local(cx, cz); return u > -300 && u < 1840 && q > -620 && q < 160; })();
      for (let i = 0; i < P.length; i++) {
        const a = P[i], c = P[(i + 1) % P.length], dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz); x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); z0 = Math.min(z0, a[1]); z1 = Math.max(z1, a[1]); if (l < 0.2) continue; const n = [dz / l * -1, 0, dx / l], q = (e, y) => [[a[0] + dx * e, y, a[1] + dz * e], n, [l * e, y - y0 - 0.3, l, w], col];
        for (const [e, y] of [[0, y0], [0, y1], [1, y0], [1, y0], [0, y1], [1, y1]]) som(...q(e, y));
        if (presDuTerrain && l > 0.8) ctx.colliders.push({ minX: Math.min(a[0], c[0]) - 0.15, maxX: Math.max(a[0], c[0]) + 0.15, minZ: Math.min(a[1], c[1]) - 0.15, maxZ: Math.max(a[1], c[1]) + 0.15, minY: y0, maxY: y1, seg: [a[0], a[1], c[0], c[1]] });
      }
      if (presDuTerrain) ctx.colliders.push({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, minY: y1 - 0.6, maxY: y1, poly: P });
      const S = P.map(([x, z]) => new THREE.Vector2(x, z)); for (const t of THREE.ShapeUtils.triangulateShape(S, [])) { const s = (S[t[1]].x - S[t[0]].x) * (S[t[2]].y - S[t[0]].y) - (S[t[1]].y - S[t[0]].y) * (S[t[2]].x - S[t[0]].x); for (const k of s > 0 ? [t[0], t[2], t[1]] : t) som([S[k].x, y1, S[k].y], [0, 1, 0], [S[k].x * AXE[0] + S[k].y * AXE[1], 0, 0, 9.5], col); }
    }
    yield; const g = new THREE.BufferGeometry(); for (const [n, a, d] of [['position', pos, 3], ['normal', nor, 3], ['aM', aM, 4], ['aC', aC, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, d)); g.computeBoundingSphere();
    mettre(new THREE.Mesh(g, matiereBati()), 'batiments', true);
  }

  // ---------- tour de contrôle, manches à air, enseigne, avions de l'aéroclub
  const peint = (g, c) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, k = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv'); return q; };
  function* batirReste() {
    const [tx, tz] = PLACES.tour, L = [], cyl = (r0, r1, h, y, c, n = 8) => L.push(peint(new THREE.CylinderGeometry(r1, r0, h, n).translate(0, y + h / 2, 0), c));
    cyl(3.3, 2.7, 17, 0, 0xcfcabd); for (let k = 0; k < 4; k++) cyl(3.32 - k * 0.12, 3.3 - k * 0.12, 0.35, 3.6 + k * 3.6, 0x8d8a82);
    cyl(2.7, 4.4, 1.6, 17, 0xbcb7aa); cyl(5.0, 5.0, 0.28, 18.6, 0x6e7378); cyl(5.1, 5.3, 0.5, 21.9, 0xe4e2da); cyl(1.4, 1.2, 1.4, 22.4, 0x9aa0a6); cyl(0.09, 0.05, 6, 23.8, 0xd23b3b, 5); L.push(peint(new THREE.BoxGeometry(2.6, 0.5, 0.16).translate(0, 24.6, 0), 0xe8e6dd));
    for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.2832; L.push(peint(new THREE.BoxGeometry(0.05, 1.05, 0.05).translate(Math.cos(a) * 4.9, 19.4, Math.sin(a) * 4.9), 0xb9bec2)); }
    L.push(peint(new THREE.TorusGeometry(4.9, 0.045, 4, 32).rotateX(Math.PI / 2).translate(0, 19.92, 0), 0xb9bec2));
    const mc = new THREE.MeshLambertMaterial({ vertexColors: true }), tour = new THREE.Mesh(mergeGeometries(L), mc); tour.position.set(tx, Y, tz); mettre(tour, 'tour', true);
    const verre = new THREE.MeshLambertMaterial({ color: 0x4f6f80, emissive: 0x88b8c8, emissiveIntensity: 0.12 }); C.verre = verre; const v = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 3.7, 3.1, 8, 1, true), verre); v.position.set(tx, Y + 20.35, tz); mettre(v, 'vigie', true);
    ctx.colliders.push({ minX: tx - 3, maxX: tx + 3, minZ: tz - 3, maxZ: tz + 3, minY: Y, maxY: Y + 18.8 }, { minX: tx - 4, maxX: tx + 4, minZ: tz - 4, maxZ: tz + 4, minY: Y + 18.6, maxY: Y + 22.4 }); yield;
    // enseigne sur l'aérogare
    { const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#12395c'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#f4f1e6'; g.font = '800 84px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('AÉRODROME DE LYON-BRON', 512, 68, 980);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.BoxGeometry(14, 1.75, 0.2), [0, 1, 2, 3, 4, 5].map((k) => new THREE.MeshLambertMaterial(k === 4 ? { map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.3 } : { color: 0x0d2a44 }))); const [x, z] = [8342.4, 3405.0]; m.position.set(x, Y + 8.6, z); m.rotation.y = CAP.est + Math.PI; m.material.uuid = 'bron-enseigne'; G.add(m); m.name = 'bron-enseigne'; m.userData.noCull = m.userData.noTile = true;
}
    // l'aéroclub : mêmes coucous, rangés sur les aires
    const base = flattenColored(buildPlaneModel(0xffffff), { material: new THREE.MeshLambertMaterial({ vertexColors: true }) });
    if (base) {
      const S = J.aires.map((a) => paires(a)).map((P) => P.reduce((s, q) => [s[0] + q[0] / P.length, s[1] + q[1] / P.length], [0, 0])).filter(([x, z]) => Object.values(PLACES).every(([a, b]) => Math.hypot(x - a, z - b) > 21)), K = [0xe8ecef, 0xd9c38a, 0x9fb7c9, 0xd98c7a, 0xcfd8c2], places = [];
      S.forEach(([x, z], i) => { for (const d of i % 3 ? [-7, 7] : [0]) { const px = x + AXE[0] * d, pz = z + AXE[1] * d; places.push([px, pz, CAP.est + ((i * 37) % 11 - 5) * 0.02, K[(i * 3 + (d > 0 ? 1 : 0)) % K.length]]); } });
      const im = new THREE.InstancedMesh(base.geometry, base.material, places.length), M = new THREE.Matrix4(); places.forEach(([x, z, a, c], i) => { M.makeRotationY(a).setPosition(x, Y, z); im.setMatrixAt(i, M); im.setColorAt(i, new THREE.Color(c)); ctx.colliders.push({ minX: x - 2.6, maxX: x + 2.6, minZ: z - 2.6, maxZ: z + 2.6, minY: Y, maxY: Y + 2.3 }); }); im.computeBoundingSphere(); mettre(im, 'aeroclub', true);
    } yield;
    // manches à air
    C.manches = [[8349, 3322], [8763, 4240], [8528, 2850]].map(([x, z]) => { const g = new THREE.Group(), p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 6, 6).translate(0, 3, 0), new THREE.MeshLambertMaterial({ color: 0xe6e6e0 })), q = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.48, 2.8, 10, 1, true).rotateZ(Math.PI / 2).translate(1.5, 5.8, 0), new THREE.MeshLambertMaterial({ color: 0xff6a1a, side: THREE.DoubleSide })); g.add(p, q); g.position.set(x, Y, z); g.userData.noCull = g.userData.noTile = true; g.name = 'bron-manche'; G.add(g); return q; });
    // ---------- balisage : bords blancs, seuils verts et rouges, voies bleues, indicateur de pente (deux blancs, deux rouges : tu es bien)
    const pos = [], col = [], pap = [], pt = (u, w, c, a = 0) => { const [x, z] = monde(u, w); pos.push(x, Y + 0.45, z); col.push(...c); pap.push(a); };
    const { L: LP, l, t16, t34 } = PISTE; for (let u = 0; u <= LP; u += 60) for (const s of [-1, 1]) pt(u, s * (l / 2 + 1.5), [1, 0.93, 0.8]);
    for (const [t, s] of [[t16, 1], [t34, -1]]) for (let k = -5; k <= 5; k++) { pt(t - s * 1.5, k * 4, [0.15, 1, 0.45]); pt(s > 0 ? LP + 2 : -2, k * 4, [1, 0.12, 0.08]); }
    for (const [t, s] of [[t16, 1], [t34, -1]]) for (let k = 0; k < 4; k++) pt(t + s * 300, -s * -(l / 2 + 15 + k * 9), [1, 1, 1], s * (2.5 + k * 0.35));
    for (const v of J.voies) { const P = paires(v); for (let i = 0; i + 1 < P.length; i += 2) { const [x, z] = P[i], [a, b] = P[i + 1], n = Math.hypot(a - x, b - z) || 1; for (const s of [-1, 1]) { pos.push(x - ((b - z) / n) * 9 * s, Y + 0.4, z + ((a - x) / n) * 9 * s); col.push(0.15, 0.35, 1); pap.push(0); } } }
    const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gl.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); gl.setAttribute('aP', new THREE.Float32BufferAttribute(pap, 1)); gl.computeBoundingSphere();
    C.uS = { value: 500 }; C.uF = { value: 0.3 };
    const lm = new THREE.ShaderMaterial({ uniforms: { uS: C.uS, uF: C.uF }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 color; attribute float aP; uniform float uS, uF; varying vec3 vC; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = length(mv.xyz); vec3 c = color; float f = uF;
        if (aP != 0.0) { vec3 o = (inverse(viewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - position; vec2 a = vec2(${AXE[0]}, ${AXE[1]}) * -sign(aP); float av = dot(o.xz, a), e = degrees(atan(o.y, length(o.xz))); c = e > abs(aP) ? vec3(1.0, 0.97, 0.9) : vec3(1.0, 0.06, 0.04); f = av > 0.0 ? max(uF, 0.8) : 0.0; }
        float px = clamp((aP != 0.0 ? 2.2 : 1.1) * uS / d, 1.6, aP != 0.0 ? 11.0 : 8.0); vC = c * f * exp(-d / 9000.0); gl_PointSize = f > 0.01 ? px : 0.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord - 0.5; float r = clamp(1.0 - dot(q, q) * 4.0, 0.0, 1.0); gl_FragColor = vec4(vC * r * (0.5 + 1.2 * r), 1.0); }' });
    const pts = new THREE.Points(gl, lm); pts.renderOrder = 3; mettre(pts, 'balisage');
  }

  C.charger = () => (C.promesse ??= (async () => {
    C.etat = 'charge'; const t0 = performance.now(), souffle = creerSouffle(() => (state.driving ? 4 : 6));
    await ctx.couronne.charger(); if (ctx.couronne.etat === 'echec') throw new Error('couronne'); // (c'est elle qui porte le sol)
    const [j] = await Promise.all([fetch('/bron/bron.json').then((r) => { if (!r.ok) throw new Error(`bron ${r.status}`); return r.json(); }), ctx.couronne.photoBron(qualite?.() === 'bas' ? 1024 : 2048)]); J = j; souffle.repartir();
    await derouler(batirSol(), souffle); await derouler(batirBatis(), souffle); await derouler(batirReste(), souffle); J = null;
    ctx.recalerAvions?.(); C.etat = 'pret'; C.ms = Math.round(performance.now() - t0);
  })().catch((e) => { console.error('[bron]', e); C.erreur = String(e?.stack ?? e); C.etat = 'echec'; }));

  function poser() { // un objet par image, son programme compilé avant (même façon que couronne.js)
    if (attente || !file.length) return; const o = file[0], k = o.material.uuid + !!o.isInstancedMesh;
    if (!vus.has(k)) { vus.add(k); attente = true; const progs = new Set(), a = renderer.getRenderTarget(); renderer.setRenderTarget(cible?.() ?? null); try { compilerLot(renderer, [o], camera, scene, progs); } finally { renderer.setRenderTarget(a); } attendrePrets(renderer, progs, 8000).then(() => { attente = false; }); return; }
    file.shift(); G.add(o); o.updateMatrixWorld(true);
  }
  C.restant = () => file.length;

  // ---------- la navette du retour
  const [nx, nz] = PLACES.navette;
  ctx.interactables.push({ x: nx, z: nz, y: Y + 1.3, y0: Y - 2, y1: Y + 4, r: 5, label: T('E — 🚐 Navette pour Bellecour', 'E — 🚐 Shuttle to Bellecour'), action: () => ctx.voyages?.aller('bellecour') });
  const v2 = new THREE.Vector2(); let t = 0;
  ctx.updatables.push((dt) => {
    const p = ctx.playerPos?.(); if (!p) return;
    if ((t -= dt) <= 0) { t = 0.4; const d = C.loin(p); if (C.etat === 'repos' && d < 7500 && !ctx.inHiFi && ctx.couronne?.etat === 'pret') C.charger(); G.visible = C.etat !== 'repos' && d < 11000 && !ctx.inHiFi && !ctx.dansCoco; }
    if (C.etat === 'repos') return; poser(); if (!G.visible) return;
    const n = ctx.env?.night ?? 0; if (C.uF) { C.uF.value = 0.12 + 0.88 * Math.max(0, Math.min(1, n * 1.8)) + 0.4 * (ctx.env?.overcast ?? 0); renderer.getDrawingBufferSize(v2); C.uS.value = v2.y / 2 / Math.tan((camera.fov * Math.PI) / 360); }
    if (C.verre) C.verre.emissiveIntensity = 0.12 + 0.75 * n;
    const vent = Date.now() / 1000; for (const m of C.manches ?? []) { m.rotation.y = CAP[16] + Math.sin(vent / 7) * 0.35 + Math.sin(vent * 1.7) * 0.08; m.rotation.z = -0.12 + Math.sin(vent * 2.3) * 0.05; }
  });
  C.stats = () => ({ etat: C.etat, ms: C.ms, file: file.length, erreur: C.erreur, triangles: Math.round(C.triangles) });
  return C;
}

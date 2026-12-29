// POSTE DE PILOTAGE DU RAFALE (24/12/2026, modèles de Polo : Meshy → tools/avions/
// cockpit.py), téléchargé quand on s'installe dans l'avion : cuve et planche de bord,
// minimanche et manette des gaz qui bougent, siège éjectable. Par-dessus, le vivant :
// trois écrans, horizon de secours, rétroviseurs de l'arceau, et le VISEUR DE CASQUE
// (viseur.js) qui suit la tête du pilote. Tout est exprimé depuis l'ŒIL (0, 0, 0), nez en −z, en mètres.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { chargerGlb } from '../render/glb.js';
import { detail } from '../render/detail.js';
import { creerViseur } from './viseur.js';
import { state } from '../state.js';
import { cadrans } from './fort/fleurRegles.js';
import { creerPoignee, POIGNEE } from './siegeEjectable.js';

const FICHIER = '/avions/rafale-cockpit.glb';
const HORIZON = [0.203, -0.235, -0.9325];
// relevés sur le modèle (cockpit.py) : pivots, écrans [centre, largeur, hauteur, pente]
const MANCHE = [0.4, -0.735, -0.435], MANETTE = [-0.4, -0.72, -0.4];
const ECRANS = [[-0.2475, -0.422, -0.8905, 0.161, 0.18, 0.206], [-0.0015, -0.5055, -0.8514, 0.181, 0.19, 0.179], [0.2475, -0.4225, -0.8892, 0.161, 0.179, 0.199]];

let promesse = null;
export function chargerCockpit() {
  return (promesse ??= chargerGlb(FICHIER).catch((e) => { console.warn('✈️ Cockpit non chargé :', e?.message); promesse = null; return null; }));
}

// Matière commune : rétroviseurs (les parties blanches de l'arceau renvoient le ciel et
// le sol de derrière), voyants allumés, fond de cuve plus sombre.
const U = { uNuit: { value: 0 } };
function matiere(src, objet, cuve) {
  const std = detail.high, m = std ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap, normalScale: src.normalScale });
  if (std) m.envMapIntensity = 0.55;
  m.side = THREE.DoubleSide;
  m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  const uS = { value: objet.scale.x }, uT = { value: cuve ? objet.position.clone() : new THREE.Vector3(0, -0.7, 0) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uCkS: uS, uCkT: uT });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCk, vMir; uniform float uCkS; uniform vec3 uCkT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vCk = position * uCkS + uCkT;
      { // rétroviseurs : inclinés pour renvoyer l'arrière vers l'œil, un peu bombés
        vec2 c = abs( vCk.x ) > 0.25 ? vec2( sign( vCk.x ) * 0.42, 0.02 ) : vec2( 0.0, 0.275 );
        vMir = normalMatrix * vec3( -1.13 * c + 1.1 * ( vCk.xy - c ), 1.0 );
      }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCk, vMir; uniform float uNuit; float ckGlace;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 ckC = diffuseColor.rgb;
        ckGlace = ${cuve ? 'step( vCk.z, -0.3 ) * step( -0.62, vCk.z ) * step( -0.28, vCk.y ) * smoothstep( 0.5, 0.75, min( ckC.r, min( ckC.g, ckC.b ) ) )' : '0.0'};
        // (peinture sombre : relevée, sinon la planche se lit en noir sur noir devant le ciel)
        diffuseColor.rgb = pow( ckC, vec3( 0.86 ) ) * mix( ${std ? '0.62, 1.12' : '0.8, 1.55'}, smoothstep( -0.95, -0.25, vCk.y ) ) * ( 1.0 - ckGlace );`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { // voyants, petits écrans, instruments éclairés : ce qui est vif dans la peinture
          float hi = max( ckC.r, max( ckC.g, ckC.b ) ), lo = min( ckC.r, min( ckC.g, ckC.b ) );
          float vif = ${cuve ? 'step( vCk.z, -0.6 ) * smoothstep( 0.16, 0.4, hi - lo ) * ( 1.0 - ckGlace )' : '0.0'};
          totalEmissiveRadiance += ckC * ( vif * 0.9 + 0.09 + uNuit * 0.05 );
        }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        if ( any( isnan( gl_FragColor ) ) || any( isinf( gl_FragColor ) ) ) gl_FragColor = vec4( 0.02, 0.02, 0.02, 1.0 );
        gl_FragColor.rgb = clamp( gl_FragColor.rgb, 0.0, 9.0 );`)
      // (après la brume : sa couleur est alors dans le même espace que l'image)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        ${cuve ? `if ( ckGlace > 0.0 ) {
          vec3 V = normalize( vViewPosition ), R = ( vec4( reflect( -V, normalize( vMir ) ), 0.0 ) * viewMatrix ).xyz;
          #ifdef USE_FOG
          vec3 h = fogColor;
          #else
          vec3 h = vec3( 0.7 );
          #endif
          vec3 ciel = mix( h, h * vec3( ${std ? '0.16, 0.34, 0.88' : '0.42, 0.6, 0.95'} ), smoothstep( 0.0, 0.7, R.y ) );
          vec3 terre = h * vec3( ${std ? '0.105, 0.12, 0.093' : '0.36, 0.38, 0.34'} ); // (Élevé : image linéaire, l'écran vient après)
          gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( terre, ciel, smoothstep( -0.05, 0.03, R.y ) ) * ${std ? '0.7' : '0.85'}, ckGlace );
        }` : ''}`);
  };
  m.customProgramCacheKey = () => `rafale-cockpit|${std}|${cuve}`;
  return m;
}

// DERRIÈRE LE SIÈGE (24/12/2026, Polo : « texture manquante entre le siège et la partie avant ») :
// la cuve du modèle s'arrête net (bord ébréché) à 23 cm derrière l'œil, on voyait la ville de chaque côté du
// siège. Sa section ne change plus sur ses 55 derniers centimètres : on les reprend EN MIROIR à
// partir de ce bord (même matière, même peinture, raccord exact), jusqu'à une cloison.
const BORD = 0.2, MIROIR = -0.35, CLOISON = 2 * BORD - MIROIR - 0.005; // z, depuis l'œil
function arriere(cuve) {
  const g = cuve.geometry, P = g.attributes.position, ix = g.index, k = cuve.scale.z, t = cuve.position.z, z = (i) => P.getZ(i) * k + t;
  const nv = new Map(), idx = [], A = Object.fromEntries(['position', 'normal', 'uv'].map((n) => [n, []]));
  const som = (i) => {
    let j = nv.get(i);
    if (j === undefined) {
      nv.set(i, (j = nv.size));
      A.position.push(P.getX(i), P.getY(i), (2 * BORD - z(i) - t) / k);
      const N = g.attributes.normal, uv = g.attributes.uv;
      A.normal.push(N.getX(i), N.getY(i), -N.getZ(i)); A.uv.push(uv.getX(i), uv.getY(i));
    }
    return j;
  };
  for (let i = 0; i < ix.count; i += 3) {
    const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2);
    if (Math.max(z(a), z(b), z(c)) > MIROIR && Math.min(z(a), z(b), z(c)) < BORD) idx.push(som(a), som(c), som(b));
  }
  const G = new THREE.BufferGeometry().setIndex(idx);
  for (const [n, l] of Object.entries(A)) G.setAttribute(n, new THREE.Float32BufferAttribute(l, n === 'uv' ? 2 : 3));
  const o = new THREE.Mesh(G, cuve.material); o.name = 'cuve-arriere'; o.position.copy(cuve.position); o.scale.copy(cuve.scale); o.quaternion.copy(cuve.quaternion);
  return o;
}
function cloison() {
  const L = [], boite = (w, h, d, x, y, zz, c, rx = 0) => {
    const b = new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, zz), n = b.attributes.position.count, q = new THREE.Color(c), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) q.toArray(col, i * 3);
    b.setAttribute('color', new THREE.BufferAttribute(col, 3)); L.push(b);
  };
  boite(1.3, 0.62, 0.03, 0, -0.68, CLOISON, 0x4a4f54);
  for (const x of [-0.42, -0.14, 0.14, 0.42]) boite(0.035, 0.46, 0.03, x, -0.68, CLOISON - 0.02, 0x6a7176);
  for (const y of [-0.46, -0.9]) boite(1.16, 0.035, 0.03, 0, y, CLOISON - 0.02, 0x6a7176);
  // plage arrière, sous la verrière : elle remonte vers le dos du fuselage
  boite(1.2, 0.03, 0.62, 0, -0.29, CLOISON + 0.27, 0x43484c, -0.42);
  for (const x of [-0.3, 0.3]) boite(0.2, 0.05, 0.3, x, -0.27, CLOISON + 0.24, 0x5c6367, -0.42);
  const m = new THREE.Mesh(mergeGeometries(L), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: 0x14171a }));
  m.material.defines = { NO_SNOW: '' }; m.name = 'cloison';
  return m;
}

export function creerCockpit(oeil) {
  const groupe = new THREE.Group(); groupe.name = 'rafale-cockpit'; groupe.position.set(oeil.x, oeil.y, oeil.z);
  const marquer = (o) => { Object.assign(o.userData, { noShadow: true, noCull: true, noTile: true }); o.frustumCulled = false; };
  let manche = null, manette = null, pret = false, siege = null; const poignee = creerPoignee(); groupe.add(poignee);
  const charge = chargerCockpit().then((M) => {
    if (!M?.cuve) return false;
    const piece = (nom) => { const o = M[nom].clone(); o.material = matiere(M[nom].material, M[nom], nom === 'cuve'); return o; };
    const pivot = (o, p) => { const g = new THREE.Group(); g.position.set(...p); g.add(o); groupe.add(g); return g; };
    const cuve = piece('cuve');
    siege = piece('siege'); groupe.add(cuve, siege, arriere(cuve), cloison());
    manche = pivot(piece('manche'), MANCHE); manette = pivot(piece('manette'), MANETTE);
    groupe.traverse(marquer); pret = true;
    return true;
  });
  // verrière : à peine un reflet, plus franc en rasant
  const bulle = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.56, 0.42, 1.95).translate(0, -0.08, -0.03), new THREE.MeshBasicMaterial({ color: 0xbcd6e6, transparent: true, opacity: 0.5, side: THREE.BackSide, depthWrite: false }));
  const rasant = (m, a, b, bas = '1.0') => {
    m.defines = { NO_SNOW: '' };
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vB, vBy;').replace('#include <project_vertex>', '#include <project_vertex>\nvBy = position.y; vB = 1.0 - abs( dot( normalize( normalMatrix * normal ), normalize( mvPosition.xyz ) ) );');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vB, vBy;').replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.a *= ( ${a} + ${b} * pow( vB, 4.0 ) ) * ${bas};`);
    };
    m.customProgramCacheKey = () => `verriere|${a}|${b}`;
  };
  rasant(bulle.material, '0.03', '0.5', 'smoothstep( -0.04, 0.12, vBy )'); bulle.renderOrder = 4; groupe.add(bulle);
  // glace du collimateur, dans son cadre
  const f = new THREE.Shape([[-0.116, -0.125], [0.116, -0.125], [0.108, 0.105], [0.082, 0.137], [-0.082, 0.137], [-0.108, 0.105]].map(([x, y]) => new THREE.Vector2(x, y)));
  const glace = new THREE.Mesh(new THREE.ShapeGeometry(f).rotateX(-0.45).translate(0, 0.004, -0.895), new THREE.MeshBasicMaterial({ color: 0x9fd8c4, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
  rasant(glace.material, '0.16', '0.8'); glace.renderOrder = 5; groupe.add(glace);

  const toile = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; return { c, g, x }; };
  const morceau = (g, u0, v0, u1, v1) => { const uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v0 + (v1 - v0) * uv.getY(i)); return g; };
  // horizon de secours : petit instrument à droite de la planche
  const V = toile(128, 160);
  const mh = new THREE.Mesh(new THREE.PlaneGeometry(0.062, 0.078).rotateX(-0.215).translate(...HORIZON), new THREE.MeshBasicMaterial({ map: V.x, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  mh.renderOrder = 6; mh.material.defines = { NO_SNOW: '' }; groupe.add(mh);
  // viseur de casque : il suit la tête (viseur.js)
  const viseur = creerViseur(); groupe.add(viseur.groupe);
  // écrans : une seule toile, trois carrés
  const E = toile(1536, 512);
  const me = new THREE.Mesh(mergeGeometries(ECRANS.map(([x, y, z, w, h, a], i) => morceau(new THREE.PlaneGeometry(w, h), i / 3, 0, (i + 1) / 3, 1).translate(0, 0, 0.002).rotateX(-a).translate(x, y, z))), new THREE.MeshBasicMaterial({ map: E.x, fog: false, toneMapped: false })); me.material.defines = { NO_SNOW: '' }; groupe.add(me);
  groupe.traverse(marquer);

  let tv = 1, te = 1;
  const eul = new THREE.Euler(), vl = new THREE.Vector3();
  const nb = (n, k = 3) => String(Math.max(0, Math.round(n))).padStart(k, '0');

  function dessinerHorizon({ q }) {
    const { g } = V;
    eul.setFromQuaternion(q, 'YXZ');
    g.setTransform(1.25, 0, 0, 1.25, 0, 0); g.clearRect(0, 0, 103, 128);
    g.save(); g.beginPath(); g.roundRect(1, 1, 100, 126, 16); g.clip(); g.translate(51, 64);
    g.save(); g.rotate(eul.z); g.translate(0, eul.x * 150);
    g.fillStyle = '#3f9fdc'; g.fillRect(-200, -500, 400, 500); g.fillStyle = '#9a5f2c'; g.fillRect(-200, 0, 400, 500);
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-90, 0); g.lineTo(90, 0); for (const d of [-20, -10, 10, 20]) { g.moveTo(-14, d * 2.62); g.lineTo(14, d * 2.62); } g.stroke(); g.restore();
    g.strokeStyle = '#111'; g.lineWidth = 7; g.beginPath(); g.moveTo(-34, 0); g.lineTo(-12, 0); g.moveTo(12, 0); g.lineTo(34, 0); g.stroke();
    g.strokeStyle = '#ffd23c'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#ffd23c'; g.fillRect(-3, -3, 6, 6); g.restore();
    V.x.needsUpdate = true;
  }

  let imCoco = null;
  function dessinerEcrans({ q, p, gaz, pois, avions, bombe, vitesse, alt }) {
    const { g } = E;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#04080c'; g.fillRect(0, 0, 1536, 512); g.setTransform(1, 0, 0, 1, 256, 0);
    eul.setFromQuaternion(q, 'YXZ');
    // centre : carte tournante, 3 km de rayon
    const R = 3000, k = 236 / R, C = Math.cos(eul.y), S = Math.sin(eul.y);
    g.save(); g.translate(512, 296); g.beginPath(); g.rect(-254, -294, 508, 508); g.clip();
    g.strokeStyle = '#1d5b52'; g.lineWidth = 2; for (const r of [1 / 3, 2 / 3, 1]) { g.beginPath(); g.arc(0, 0, 236 * r, 0, 7); g.stroke(); }
    g.beginPath(); g.moveTo(0, -240); g.lineTo(0, 240); g.moveTo(-240, 0); g.lineTo(240, 0); g.stroke();
    const place = (x, z) => { const dx = x - p.x, dz = z - p.z; return [(dx * C - dz * S) * k, (dx * S + dz * C) * k]; };
    g.font = '600 17px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const vus = [];
    for (const o of pois ?? []) {
      const [x, y] = place(o.x, o.z);
      if (Math.hypot(x, y) > 232 || vus.some(([a, b]) => Math.abs(a - x) < 72 && Math.abs(b - y) < 46)) continue;
      vus.push([x, y]); if (vus.length > 10) break;
      g.font = '32px system-ui, sans-serif'; g.fillText(o.emoji ?? '•', x, y);
      if (vus.length < 5) { g.font = '700 21px system-ui, sans-serif'; g.fillStyle = '#9fe9d3'; g.fillText(String(o.nom ?? '').slice(0, 14), x, y + 30); }
    }
    for (const a of avions ?? []) { const [x, y] = place(a.x, a.z); if (Math.hypot(x, y) > 236) continue; g.fillStyle = '#ff6a5a'; g.beginPath(); g.moveTo(x, y - 14); g.lineTo(x + 11, y + 11); g.lineTo(x - 11, y + 11); g.fill(); }
    g.fillStyle = '#e9fff6'; g.beginPath(); g.moveTo(0, -24); g.lineTo(16, 19); g.lineTo(0, 10); g.lineTo(-16, 19); g.fill();
    g.restore();
    g.fillStyle = '#6fe0c0'; g.font = '700 25px ui-monospace, Menlo, monospace'; g.textAlign = 'left'; g.fillText(state.cadransFous == null ? 'CARTE 3 KM' : 'CARTE DES VINS', 272, 26);
    // gauche : moteurs (dessinés dans un carré de 256, agrandi deux fois)
    g.setTransform(2, 0, 0, 2, 0, -512);
    const cadre = (x, titre) => { g.fillStyle = '#071017'; g.fillRect(x, 256, 256, 256); g.fillStyle = '#6fe0c0'; g.textAlign = 'left'; g.font = '700 23px ui-monospace, Menlo, monospace'; g.fillText(titre, x + 12, 282); };
    cadre(0, 'MOTEURS');
    for (const [i, x] of [[0, 74], [1, 182]]) {
      const n = Math.min(1, 0.22 + 0.78 * gaz + 0.006 * Math.sin(performance.now() / 90 + i));
      g.lineWidth = 11; g.strokeStyle = '#17313a'; g.beginPath(); g.arc(x, 372, 42, 2.4, 7.0); g.stroke();
      g.strokeStyle = gaz > 0.9 ? '#ff9a3c' : '#5fe6b4'; g.beginPath(); g.arc(x, 372, 42, 2.4, 2.4 + 4.6 * n); g.stroke();
      g.fillStyle = '#e9fff6'; g.textAlign = 'center'; g.font = '700 25px ui-monospace, Menlo, monospace'; g.fillText(String(Math.round(n * 100)), x, 374);
    }
    g.font = '600 17px ui-monospace, Menlo, monospace'; g.fillStyle = gaz > 0.9 ? '#ff9a3c' : '#5b7d78'; g.fillText('POSTCOMBUSTION', 128, 452);
    g.fillStyle = '#9fe9d3'; g.fillText(`${nb(vitesse * 3.6)} KM/H`, 128, 484);
    // droite : armement, train
    g.setTransform(2, 0, 0, 2, 1024 - 1536, -512);
    cadre(768, 'ARMEMENT');
    g.textAlign = 'left'; g.font = '700 23px ui-monospace, Menlo, monospace';
    const ligne = (y, a, b, ok) => { g.fillStyle = '#9fe9d3'; g.fillText(a, 780, y); g.textAlign = 'right'; g.fillStyle = ok ? '#5fe6b4' : '#ff9a3c'; g.fillText(b, 1012, y); g.textAlign = 'left'; };
    ligne(330, 'CANON', 'PRÊT', true); ligne(376, 'BOMBE', bombe ? 'PRÊTE' : 'ATTENTE', bombe); ligne(422, 'TRAIN', alt < 9 || (alt < 45 && vitesse < 75) ? 'SORTI' : 'RENTRÉ', true); ligne(468, 'SOL', `${nb(alt)} M`, alt > 60);
    if (state.cadransFous != null) { // Coco déborde (acte II du fort) : les écrans changent de sujet, l'avion ne change rien
      const t = state.cadransFous, fou = cadrans(t, alt, vitesse); imCoco ??= Object.assign(new Image(), { src: '/coco.png' });
      cadre(768, 'LE MENU'); g.textAlign = 'left'; g.font = '700 23px ui-monospace, Menlo, monospace'; ligne(330, 'QUENELLE', 'PRÊTE', true); ligne(376, 'BOMBE', 'GLACÉE', true); ligne(422, 'TRAIN', '14 H 07', true); ligne(468, 'SOL', String(fou.alt), alt > 60);
      g.setTransform(2, 0, 0, 2, 0, -512); cadre(0, 'FOURNEAUX'); g.textAlign = 'center'; g.fillStyle = '#ffd257'; g.font = '700 40px system-ui, sans-serif'; g.fillText('🔥 🔥', 128, 372); g.font = '600 17px ui-monospace, Menlo, monospace'; g.fillText(`${fou.vit} ${fou.uVit}`, 128, 452);
      g.setTransform(1, 0, 0, 1, 0, 0); if (imCoco.naturalWidth) for (let y = 0; y < 16; y++) g.drawImage(imCoco, 0, y * 32, 512, 32, 578 + (Math.random() < 0.14 ? (Math.random() - 0.5) * 80 : Math.sin(t * 4 + y) * 2), 96 + y * 23, 380, 23.4);
    }
    E.x.needsUpdate = true;
  }

  // les commandes suivent l'avion : manche d'après sa rotation, manette d'après les gaz
  const avantQ = new THREE.Quaternion(), dq = new THREE.Quaternion(), prise = { l: [0, 0, 0], r: [0, 0, 0], axe: [1, 0, 0], axeR: [0, 1, 0] };
  const ecart = { l: [0, 0, 0], r: [0, 0, 0] };
  let tx = 0, tz = 0, vu = false, hors = false;
  function commandes(dt, { q, gaz }) {
    if (!pret) return;
    if (vu && dt > 1e-4) {
      dq.copy(avantQ).invert().multiply(q); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
      const k = 1 - Math.exp(-9 * dt), borne = (v, m) => Math.max(-m, Math.min(m, v));
      tx += (borne((2 * dq.x / dt) * 0.2, 0.2) - tx) * k; tz += (borne((2 * dq.z / dt) * 0.1, 0.22) - tz) * k;
    }
    avantQ.copy(q); vu = true;
    manche.rotation.set(tx, 0, tz);
    manette.position.z += (MANETTE[2] + 0.03 - 0.075 * gaz - manette.position.z) * (1 - Math.exp(-6 * dt));
  }

  return {
    groupe, charge, get pret() { return pret; }, pieceSiege: () => siege,
    /** vu de dehors, à travers la vraie verrière : ni bulle, ni visée */
    dehors(on) { if (on !== hors) { hors = on; bulle.visible = !on; viseur.groupe.visible = !on; } }, prises: { l: [MANETTE[0] + 0.012, MANETTE[1] + 0.05, MANETTE[2]], r: [MANCHE[0], MANCHE[1] + 0.16, MANCHE[2]] },
    /** éjection : siège et verrière montrés ou partis ; poignée tirée (0 → 1) */
    siege(s, v) { if (s != null) { if (siege) siege.visible = s; poignee.visible = s; if (s) this.poignee(0); } if (v != null) bulle.visible = v; },
    poignee(k) { poignee.position.set(POIGNEE[0], POIGNEE[1] + 0.07 * k, POIGNEE[2] + 0.05 * k); },
    /** de combien les commandes ont bougé (repère de l'avion) : les mains du corps suivent */
    ecarts() { ecart.l[2] = manette.position.z - MANETTE[2]; ecart.r[0] = -Math.sin(manche.rotation.z) * 0.13; ecart.r[2] = Math.sin(manche.rotation.x) * 0.13; return ecart; },
    /** où poser les deux mains (monde) : manette des gaz à gauche, manche à droite */
    mains() {
      if (!pret) return null;
      groupe.updateWorldMatrix(true, false); manche.updateMatrixWorld(true); manette.updateMatrixWorld(true);
      vl.set(0.012, 0.045, 0.012).applyMatrix4(manette.matrixWorld).toArray(prise.l); vl.set(0, 0.165, 0.004).applyMatrix4(manche.matrixWorld).toArray(prise.r);
      vl.set(1, 0, 0).transformDirection(manette.matrixWorld).toArray(prise.axe); vl.set(-0.1, 1, -0.12).transformDirection(manche.matrixWorld).toArray(prise.axeR);
      return prise;
    },
    maj(dt, e) {
      tv += dt; te += dt; U.uNuit.value = e.nuit ?? 0;
      commandes(dt, e);
      viseur.maj(dt, e);
      if (tv > 1 / 24) { tv = 0; dessinerHorizon(e); }
      if (te > 0.2) { te = 0; dessinerEcrans(e); }
    },
  };
}

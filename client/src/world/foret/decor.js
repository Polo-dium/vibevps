// LE DÉCOR DU VAL (31/12/2026) : relief, arbres géants, eau, cascades, jardins suspendus, grotte des Échos.
// D'après le prototype V12 (PR #163). Tout ce qui se répète est rangé par SECTEURS de 56 m : un maillage instancié
// par modèle et par secteur, masqué par distance ; la vallée peut grandir sans coûter plus cher à l'image.
// Repère : local au val (P.sol…) ; le groupe est posé par index.js.
import { geoQuartz, tailler } from './quartz.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as P from '../../../../shared/foret-plan.js';
import { withMatiere } from '../../render/matieres.js';
import { surface, creerCiel } from './ciel.js';

const { sin, cos, hypot, PI, abs, max, min } = Math, TAU = 2 * PI, V = THREE.Vector3, C = THREE.Color, HAUT = new V(0, 1, 0);
export const SECTEUR = 56;

export function creerDecor(U, { palier, pause }) {
  const bas = palier === 'bas', eleve = palier === 'eleve';
  const groupe = new THREE.Group(); groupe.name = 'val-des-veilleurs';
  let graine = 19931021;
  const hasard = () => { graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0; return graine / 4294967296; };

  // ---------- LUMIÈRE PROPRE : dans la grotte, une aura autour du joueur (le pétale) et les cristaux réveillés.
  // Aucune vraie lampe : un terme émissif, ajouté à tous les matériaux du val.
  const eclairer = (mat, cle = 'f', lueurs = false) => { // (lueurs : écrites dans le code, la copie du palier Élevé perd les `defines`)
    const D = lueurs ? '#define LUEURS\n' : '';
    const avant = mat.userData.shaderPatch;
    const patch = (sh) => {
      avant?.(sh); sh.uniforms.uAura = U.aura; sh.uniforms.uEveil = U.eveil;
      sh.vertexShader = D + sh.vertexShader.replace('#include <common>', '#include <common>\n#ifdef LUEURS\nattribute vec3 lueurA, lueurB; varying vec3 vLA, vLB;\n#endif')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef LUEURS\nvLA = lueurA; vLB = lueurB;\n#endif');
      sh.fragmentShader = D + sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uAura; uniform float uEveil;\n#ifdef LUEURS\nvarying vec3 vLA, vLB;\n#endif')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float au = smoothstep(22.0, 0.5, length(vViewPosition)); totalEmissiveRadiance += diffuseColor.rgb * uAura.rgb * uAura.a * au * au; totalEmissiveRadiance += diffuseColor.rgb * vec3(0.16, 0.42, 0.4) * uAura.a * uEveil; } // (réveillés, les cristaux sortent aussi les rochers du noir)
          #ifdef LUEURS
          totalEmissiveRadiance += (diffuseColor.rgb * 1.6 + 0.04) * (vLA + vLB * uEveil);
          #endif`);
    };
    mat.onBeforeCompile = patch; mat.userData.shaderPatch = patch; mat.userData.leger = true;
    const k = `val-${cle}|${mat.userData.shaderPatchKey ?? ''}`; mat.userData.shaderPatchKey = k; mat.customProgramCacheKey = () => k;
    return mat;
  };

  // ---------- textures peintes, partagées
  const texture = (n, dessine) => { const a = document.createElement('canvas'); a.width = a.height = n; dessine(a.getContext('2d'), n); const m = new THREE.CanvasTexture(a); m.colorSpace = THREE.SRGBColorSpace; m.wrapS = m.wrapT = THREE.RepeatWrapping; m.anisotropy = 4; return m; };
  const ecorce = texture(512, (g, n) => { g.fillStyle = '#b9b1a3'; g.fillRect(0, 0, n, n); for (let i = 0; i < 2700; i++) { const a = hasard() * n, b = hasard() * n - 95; g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + hasard() * 12, b + 50, a + sin(a) * 6, b + hasard() * 190); g.lineWidth = hasard() * 4; g.strokeStyle = i % 3 ? '#1a121331' : '#fff3ce52'; g.stroke(); } });
  const mousse = texture(512, (g, n) => { g.fillStyle = '#b8bfb3'; g.fillRect(0, 0, n, n); for (let i = 0; i < 38000; i++) { const r = i < 2400 ? 9 : 2; g.fillStyle = i % 2 ? '#ffffff33' : '#1a252644'; g.fillRect(hasard() * n, hasard() * n, r, r); } });
  const halo = texture(64, (g) => { const h = g.createRadialGradient(32, 32, 0, 32, 32, 32); h.addColorStop(0, '#fff'); h.addColorStop(0.24, '#ffffff70'); h.addColorStop(1, '#ffffff00'); g.fillStyle = h; g.fillRect(0, 0, 64, 64); });
  const etincelle = texture(64, (g) => { const h = g.createRadialGradient(32, 32, 0, 32, 32, 32); h.addColorStop(0, '#fff'); h.addColorStop(0.3, '#fff'); h.addColorStop(0.42, '#ffffff66'); h.addColorStop(0.7, '#ffffff14'); h.addColorStop(1, '#ffffff00'); g.fillStyle = h; g.fillRect(0, 0, 64, 64); }); // un point net, à peine nimbé (lucioles, pollen)
  const feuillage = texture(256, (g) => { for (let j = 0; j < 390; j++) { const a = TAU * hasard(), r = 116 * Math.sqrt(hasard()), x = 128 + r * cos(a), y = 128 + r * sin(a) * 0.89; g.fillStyle = ['#7b9079', '#d0dca4', '#9bb380', '#e5edb6'][j % 4]; g.beginPath(); g.ellipse(x, y, 5 + hasard() * 8, 3 + hasard() * 3, a, 0, TAU); g.fill(); } });
  const fronde = texture(256, (g) => { g.strokeStyle = '#efeeb9'; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 256); g.lineTo(128, 0); g.stroke(); for (let j = 0; j < 21; j++) for (const s of [-1, 1]) { const y = 248 - j * 11, r = s * (19 + 92 * sin(PI * (j + 5) / 26)); g.fillStyle = j % 2 ? '#b1ce8a' : '#e0eab8'; g.beginPath(); g.moveTo(128, y); g.quadraticCurveTo(128 + r * 0.43, y - 26, 128 + r, y - 45); g.quadraticCurveTo(128 + r * 0.51, y - 7, 128, y + 3); g.fill(); } });
  const herbes = texture(128, (g) => { for (let j = 0; j < 52; j++) { const u = hasard() * 128, h = hasard() * 93 + 20; g.fillStyle = ['#bdd889', '#94b670', '#536f4b'][j % 3]; g.beginPath(); g.moveTo(u, 128); g.quadraticCurveTo(u, 128 - h * 0.65, u + sin(j) * 23, 128 - h); g.lineTo(u + 5, 128); g.fill(); } });
  const peauChapeau = texture(128, (g, n) => { const d = g.createLinearGradient(0, 0, 0, n); d.addColorStop(0, '#366691'); d.addColorStop(0.76, '#82d5d9'); d.addColorStop(1, '#e1ffff'); g.fillStyle = d; g.fillRect(0, 0, n, n); g.fillStyle = '#fffa'; for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(64 + 62 * sin(i * 18), 95 + 30 * sin(i * 11), 1.2, 0, TAU); g.fill(); } });
  for (const m of [herbes, fronde, feuillage]) m.wrapS = m.wrapT = THREE.ClampToEdgeWrapping;

  // ---------- modèles : { geo, mat, items, portee, ombre }
  const modeles = [];
  const LOIN = bas ? 135 : eleve ? 190 : 165, PRES = bas ? 44 : eleve ? 82 : 64;
  const modele = (nom, geo, { map = null, clair = false, portee = LOIN, ombre = false, decoupe = false, cle = 'i' } = {}) => {
    const mat = clair ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial(); if (map) mat.map = map;
    if (decoupe) { mat.side = THREE.DoubleSide; mat.alphaTest = 0.4; } if (!clair) eclairer(mat, cle);
    const m = { nom, geo, mat, items: [], portee, ombre }; modeles.push(m); return m;
  };
  const M = {
    pierre: modele('pierre', new THREE.DodecahedronGeometry(1, 0), { map: mousse, ombre: true }),
    caillou: modele('caillou', new THREE.DodecahedronGeometry(1, 0), { map: mousse, portee: PRES }),
    bois: modele('bois', new THREE.CylinderGeometry(0.76, 1, 1, bas ? 6 : 9, 1, true), { map: ecorce, ombre: true }),
    couronne: modele('couronne', new THREE.IcosahedronGeometry(1, 1), { map: mousse, ombre: true }),
    trait: modele('trait', new THREE.CylinderGeometry(0.65, 1, 1, 5, 1, true), { portee: PRES * 1.6 }),
    gemme: modele('gemme', geoQuartz(), { clair: true, portee: PRES * 1.6 }),
    ombrelle: modele('ombrelle', new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, PI / 2), { clair: true, map: peauChapeau, portee: PRES * 1.6 }),
    bouquet: modele('bouquet', new THREE.PlaneGeometry(), { map: feuillage, decoupe: true, cle: 'd' }),
    fougere: modele('fougere', new THREE.PlaneGeometry(), { map: fronde, decoupe: true, portee: PRES * 1.15, cle: 'd' }),
    touffe: modele('touffe', new THREE.PlaneGeometry(), { map: herbes, decoupe: true, portee: PRES, cle: 'd' }),
  };
  tailler(M.gemme.mat);
  const axe = new THREE.Object3D();
  // la vue depuis la sortie de la cascade reste dégagée jusqu'au ciel (ce qui y tomberait est tiré au sort mais pas posé)
  let muet = false; const face = (x, z) => x < P.PONTON.x1 - 20 && abs(z - P.PONTON.z) < 10 + (P.PONTON.x1 - x) * 0.62;
  function pose(l, x, y, z, a, b, c, col, q) { axe.position.set(x, y, z); axe.scale.set(a, b, c); if (q) axe.quaternion.copy(q); else axe.rotation.set(0, hasard() * TAU, 0); axe.updateMatrix(); if (!muet) l.items.push(axe.matrix.clone(), col); }
  const _q = new THREE.Quaternion(), _d = new V(), _e = new THREE.Euler();
  function tige(l, a, b, r, c) { _d.subVectors(b, a); const n = _d.length(); pose(l, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r, n * 1.08, r, c, _q.setFromUnitVectors(HAUT, _d.divideScalar(n || 1))); }
  function courbe(l, points, r, c, n = 8) { const L = new THREE.CatmullRomCurve3(points).getPoints(n); for (let j = 0; j < n; j++) tige(l, L[j], L[j + 1], r * (1 - 0.67 * j / n), c); }
  const rot = (a, b, c) => _q.setFromEuler(_e.set(a, b, c, 'YXZ'));
  const lueurs = []; const feu = (x, y, z, c, r) => { if (!muet) lueurs.push(x, y, z, c, r); };
  const sol = P.sol, murs = []; // [x, z, rayon, bas, haut] : troncs et rochers
  const ombres = [];
  const obstacle = (x, z, r, h = 14) => { if (muet) return; murs.push([x, z, r, sol(x, z) - 2, sol(x, z) + h]); ombres.push([x, z, r * 2.4]); };
  const sitesLibres = [...P.ECLATS, P.SEUIL, P.DEPART, P.PLANTE, ...[...P.VEILLEURS, ...P.OREILLES].map(([x, z]) => ({ x, z }))];
  const libre = (x, z, r) => sitesLibres.every((s) => hypot(s.x - x, s.z - z) > r + 3) && P.fenteD(x, z) > r + 1.5 && P.grotteD(x, z).d > r + 3.4 && P.passeD(x, z).d > r + 3
    && hypot(x - P.LAC.x, z - P.LAC.z) > P.LAC.rx + r + 2 && hypot(x - P.SOURCE.x, z - P.SOURCE.z) > P.SOURCE.r + r + 3 && hypot(x + 20, z + 88) > 13 + r
    && (z < 40 || abs(x - P.riviere(z)) > r + 6) && !P.GREVES.some((g) => abs(x - g) < 11 + r && abs(z - P.fenteZ(x)) < 34)
    && hypot(x - P.CLAIRIERE.x, z - P.CLAIRIERE.z) > 13 + r && murs.every(([a, b, k]) => hypot(a - x, b - z) > k + r);

  // ---------- rochers, falaises
  function falaise(x, z, r, h, bloque = true) {
    if (bloque) obstacle(x, z, r * 0.9, h); const y = sol(x, z);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, u = x + r * 0.42 * cos(a), v = z + r * 0.42 * sin(a), k = h * (0.62 + hasard() * 0.44);
      pose(M.pierre, u, y + k * 0.37 - 1, v, r * 0.67, k * 0.69, r * 0.68, i % 2 ? 0x60585e : 0x575560);
      pose(M.couronne, u, y + k * 0.99 - 1, v, r * 0.63, r * 0.29, r * 0.69, 0x437151);
    }
  }
  for (let i = 0; i < 96; i++) { const a = i * 2.4 % TAU + i * 0.002; const r = 15 + hasard() * 18, h = 24 + hasard() * 62; falaise(288 * cos(a), 288 * sin(a), r, face(288 * cos(a), 288 * sin(a)) ? 6 + h * 0.12 : h, false); }
  for (const p of [[-25, 156, 9, 24], [-16, 152, 7, 18], [20, 151, 9, 22], [32, 161, 10, 36], [-161, 101, 8, 24], [-139, 110, 7, 16], [26, -201, 5, 31], [43, -200, 5, 26], [158, -48, 9, 20], [170, -44, 7, 18]]) falaise(...p);
  for (const q of P.PIERRES) murs.push([q.x, q.z, 0.75, sol(q.x, q.z) - 1, sol(q.x, q.z) + 4]);
  // les deux portes de la grotte : la falaise qui l'ouvre
  for (const p of [[-31.5, -100, 6, 13], [-8.5, -100, 6, 14], [-39, -96, 5, 9], [-1.5, -96, 5, 8]]) falaise(...p);
  for (let i = 0; i < 150; i++) { const x = hasard() * 460 - 230, z = hasard() * 460 - 230, r = 4 + hasard() * 6; if (hypot(x, z) < 232 && libre(x, z, r + 2) && !(z > 125 && abs(x) < 34)) { muet = face(x, z); falaise(x, z, r, 7 + hasard() * 17); muet = false; } }
  // l'arche au-dessus du torrent
  for (let j = 0; j <= 32; j++) {
    const a = PI * j / 32, x = 1 + 18 * cos(a), y = 3 + 17 * sin(a), z = 153 + sin(a * 4);
    pose(M.pierre, x, y, z, 2.5, 2.2, 3, 0x615963); pose(M.couronne, x, y + 1.6, z, 2.2, 0.9, 2.8, 0x468052);
    if (j % 3 === 0) courbe(M.trait, [new V(x, y + 1, z + 2), new V(x - 0.5, y - 2, z + 2), new V(x + 1, y - 6 * hasard() - 2, z + 2)], 0.11, 0x284735, 4);
  }
  await_(5);

  // ---------- eau : une nappe à 0, vue seulement où le sol est dessous ; rond d'impact du plongeon
  const impact = { value: new V(0, 0, -100) };
  const eau = surface(new THREE.PlaneGeometry(540, 540, bas ? 120 : 230, bas ? 120 : 230).rotateX(-PI / 2), `
    vec2 p=v.xz; float px=length(fwidth(p)); // rides : bruit de GRADIENT à octaves tournées, pente exacte (l'ancien bruit étiré dessinait des rectangles)
    mat2 T=mat2(.8,.6,-.6,.8); vec2 q=T*p; vec3 o1=nd(p*.52+vec2(.1,-.42)*t), o2=nd(q*1.27+vec2(-.3,-.55)*t+o1.yz*.35), o3=nd(T*q*2.9+vec2(.5,-.9)*t);
    float w2=1.-smoothstep(.25,.7,px), w3=1.-smoothstep(.09,.3,px); vec2 pente=o1.yz*.10+(o2.yz*T)*.11*w2+(o3.yz*T*T)*.075*w3;
    float f=.5+.75*o1.x+.3*o2.x*w2, b=.5+.7*o2.x*w2+.45*o3.x*w3;
    vec3 vu=normalize(oeil-v); float dessous=step(oeil.y,v.y);
    vec3 N=normalize(vec3(-pente.x,1.,-pente.y));
    vec3 R=reflect(-vu,N); float rim=pow(1.-clamp(abs(dot(N,vu)),0.,1.),3.);
    vec3 ciel=mix(vec3(.02,.12,.15),vec3(.24,.5,.6),smoothstep(.05,.46,R.y+.33*f));
    vec3 c=mix(vec3(.005,.09,.115)+vec3(.015,.17,.16)*f,ciel,.14+.7*rim);
    c+=vec3(1.,.82,.51)*(2.*pow(max(0.,dot(R,normalize(vec3(.9,.48,-.44)))),74.)+.35*smoothstep(.86,1.,b)*smoothstep(.55,.78,f));
    c=mix(c,vec3(.10,.42,.46)*(.5+f)+vec3(.8,1.,.95)*smoothstep(.55,.95,b)*.55,dessous);
    float age=t-hit.z;
    if(age>=0.&&age<3.){ float r=distance(p,hit.xy); float ring=abs(r-2.6*age+.07*b);
      c+=vec3(.55,.93,1.)*(1.-smoothstep(.025,.19,ring))*(1.-age/3.); c+=vec3(.68,.9,1.)*smoothstep(.25,.78,b)*(1.-smoothstep(.2,1.9,r))*exp(-age*3.); }
    float d=distance(oeil,v); gl_FragColor=vec4(mix(c,brume.rgb,1.-exp(-d*d*brume.a*brume.a)),1.);`, U,
  { uniforms: { hit: impact }, declare: 'uniform vec3 hit;', vertex: 'v.y+=.047*sin(v.x*1.5+t*1.4)+.034*sin(v.z*1.82-t*1.8+v.x);' });
  eau.name = 'eau-foret'; eau.userData.noCull = eau.userData.noTile = true; groupe.add(eau);
  function cascade(x, z, y, h, w, cap = 0) { // cap 0 : elle regarde le sud ; −π/2 : l'ouest
    const g = new THREE.PlaneGeometry(1, 1, bas ? 20 : 44, bas ? 16 : 32), p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const u = g.attributes.uv.getX(j), d = 1 - g.attributes.uv.getY(j), a = u * 19 + x, haut = h + 0.36 * sin(a * 0.7) + 0.24 * cos(a * 1.6);
      p.setXYZ(j, (u - 0.5) * w * (0.91 + 0.19 * d * d) + 0.09 * sin(13 * d + a), haut - (haut + 0.8) * d * d, -3.6 + 3.65 * d + 0.34 * sin(a) + 0.11 * cos(3 * a));
    }
    const m = surface(g, `float d=1.-st.y; float u=st.x+.009*sin(d*21.-t*4.)+.012*(n(vec2(st.x*14.,d*7.-t*3.))-.5);
      float f=fb(vec2(u*42.,d*9.-t*4.2)); float lane=n(vec2(u*16.,.26*t)); float spray=smoothstep(.85,.99,d+.09*f);
      float edge=smoothstep(.0,.105,min(u,1.-u)+.05*(f-.5)); float beam=1.-smoothstep(.02,.32,abs(u-.48+.06*sin(t)));
      vec3 c=mix(vec3(.025,.21,.29),vec3(.53,.94,1.),smoothstep(.21,.83,f+.17*lane)); c+=vec3(1.,.78,.44)*(.43*beam*(1.-lane)+.55*smoothstep(.66,.86,f)); c=mix(c,vec3(.89,1.,1.),spray*.87);
      float e=distance(oeil,v); gl_FragColor=vec4(mix(c,brume.rgb,(1.-exp(-e*e*brume.a*brume.a))*.8),edge*clamp(.19+.55*f+.32*lane+.3*spray-.2*beam,.1,.96));`, U, { transparent: true, depthWrite: false });
    m.position.set(x, y, z); m.rotation.y = cap; m.renderOrder = 2; groupe.add(m);
    const cx = cos(cap), sx = sin(cap);
    for (let j = 0; j < 20; j++) { const a = (hasard() - 0.5) * w, c = hasard(); feu(x + a * cx + c * sx, y + hasard() * 0.78, z - a * sx + c * cx, 0xadf6ff, 1.7 + hasard() * 2.9); }
    const ecume = surface(new THREE.PlaneGeometry(w * 1.65, 4.4).rotateX(-PI / 2), `float r=length((st-.5)*2.); float b=fb(v.xz*3.+t*.55); float f=.5+.5*cos(r*26.-t*5.+b*7.);
      gl_FragColor=vec4(mix(vec3(.03,.36,.38),vec3(.84,1.,1.),b*f+.21),(1.-smoothstep(.27,1.,r))*(.36+.55*f));`, U, { transparent: true, depthWrite: false });
    ecume.position.set(x, y + 0.105, z); ecume.rotation.y = cap; ecume.renderOrder = 1; groupe.add(ecume);
    cascades.push([x, y + 2, z, w]);
  }
  const cascades = [];
  // (31/12/2026, Polo : « c'est tout petit et pas du tout impressionnant ») : plus hautes, plus larges, un nuage d'embruns au pied
  const embruns = (x, y, z, w, n, ax = 1, az = 0) => { for (let j = 0; j < n; j++) { const a = (hasard() - 0.5) * w * 1.3, b = 1 + hasard() * 4; feu(x + a * ax + b * (az ? -1 : 0), y + 0.6 + hasard() * 3.2, z + a * az + b * (az ? 0 : 1), 0x5f8f98, 5 + hasard() * 5); } };
  falaise(1, 135, 10, 27); falaise(14, 139, 7, 22); cascade(1, 148, 0, 25, 9); cascade(8.5, 147, 0, 19, 4); cascade(-4.6, 147.4, 0, 17, 2.4); embruns(2, 0, 149, 13, 12); // (à l'ouest, x < −6, le sentier passe : rien n'y touche)
  cascade(155, -39, sol(155, -39), 16, 4); cascade(163, -38, sol(163, -38), 13, 3);
  { const x = P.riviere(52), z = P.fenteZ(x) - P.FENTE.demi + 1.5; cascade(x, z, 0, 6.8, 20); embruns(x, 0, z, 20, 10); for (const s of [-1, 1]) { falaise(x + s * 14, z - 3, 5, 12, false); pose(M.pierre, x + s * 11.4, 5, z - 0.6, 2.6, 4.4, 2.4, 0x59606a); } } // le plateau se vide dans la Fente
  cascade(P.PONTON.x0 - 4, P.PONTON.z, 0, 21, 17, -PI / 2); embruns(P.PONTON.x0 - 5, 0, P.PONTON.z, 17, 12, 0, 1); // le rideau devant la sortie de la grotte

  // ---------- plantes
  function plante(x, z, r, c) { const y = sol(x, z); for (let j = 0; j < 6; j++) { const a = j * 2.4 + x, b = 0.45 + hasard() * 0.82, h = r * (0.62 + hasard() * 0.53); pose(M.fougere, x + sin(a) * sin(b) * h * 0.47, y + 0.47 * h * cos(b), z + cos(a) * sin(b) * h * 0.47, h * 0.62, h, 1, c, rot(b, a, 0)); } }
  function champi(x, y, z, r, c) { tige(M.trait, new V(x, y - 0.05, z), new V(x, y + r, z), r * 0.09, 0xb5cddd); pose(M.ombrelle, x, y + r, z, r * 0.56, r * 0.38, r * 0.56, c); feu(x, y + r, z, c, r * 2.35); }
  function arbre(x, z, h, detail) {
    const y = sol(x, z), r = 0.064 * h, a = x * 0.4; obstacle(x, z, r * 1.12, h);
    const base = new V(x, y - 1.6, z), m = new V(x + r * sin(a), y + h * 0.46, z + r * cos(a)), sommet = new V(x - r, y + h * 0.89, z - r);
    courbe(M.bois, [base, m, sommet], r * 1.18, 0x514142, 5);
    for (let i = 0; i < 6; i++) {
      const b = i * 2.4 + a, u = cos(b), v = sin(b), p = x + r * u * 2.9, q = z + r * v * 2.9;
      if (detail) {
        courbe(M.bois, [new V(x, y + r * 2.7, z), new V(x + r * u * 1.25, y + 0.87, z + r * v * 1.25), new V(p, sol(p, q) - 0.5, q)], r * 0.47, 0x463537, 5);
        courbe(M.bois, [new V(x + r * u * 0.94, y - 1, z + r * v * 0.94), new V(m.x + 0.67 * r * u, m.y, m.z + 0.67 * r * v), sommet], r * 0.26, i % 2 ? 0x474137 : 0x544341, 5);
      }
      const fin = new V(x + h * 0.32 * u, y + h * (0.6 + 0.41 * hasard()), z + h * 0.32 * v);
      courbe(M.bois, [m, new V(m.x + u * h * 0.19, m.y + h * 0.12, m.z + v * h * 0.19), fin], 0.48 * r, 0x382c36, 3);
      pose(M.couronne, fin.x, fin.y, fin.z, h * 0.225, h * 0.086, h * 0.22, i % 2 ? 0x205249 : 0x22423f);
      for (let j = 0; j < (detail && !bas ? 12 : 4); j++) { const w = j * 2.4; pose(M.bouquet, fin.x + h * 0.185 * cos(w), fin.y + h * (hasard() - 0.5) * 0.11, fin.z + h * 0.18 * sin(w), h * 0.26, h * 0.23, 1, j % 2 ? 0x42896e : 0x387656, rot(0.8 * hasard(), -w + 1.57, w * 0.21)); }
      if (detail && i % 2 === 0) {
        const l = fin.clone().lerp(m, 0.65); l.y -= h * (0.16 + 0.2 * hasard()); courbe(M.trait, [m, l, fin], 0.086, 0x326046, 12);
        for (let j = 0; j < 10; j++) pose(M.gemme, l.x + sin(j) * 0.16, l.y - j * 0.47, l.z + 0.1 * cos(j), 0.055, 0.15, 0.06, 0x6ffbdc);
        feu(l.x, l.y, l.z, 0x52e6bf, 1.42);
      }
    }
    if (detail) for (let i = 0; i < 14; i++) { const b = i * 0.58 + x; pose(M.ombrelle, x + cos(b) * r, y + 1 + i * 0.36, z + r * sin(b), 0.4, 0.11, 0.44, i % 4 ? 0x508d88 : 0x9fe5db); }
  }
  for (const p of [[-9, 200, 35], [21, 198, 31], [-17, 183, 28], [23, 174, 29], [-12, 224, 34], [14, 226, 30]]) arbre(...p, true);
  let plantes = 0;
  for (let i = 0; i < 1500; i++) {
    const x = hasard() * 500 - 250, z = hasard() * 500 - 250, h = 13 + hasard() * 23;
    if (hypot(x, z) > 248 || !libre(x, z, 4.6) || (z > 138 && z < 215 && abs(x) < 17)) continue;
    // une allée naturelle vers le nord : on sent où passer sans tracer de route
    const allee = x + 12 * sin(z * 0.03 + 1) + (z < 40 ? 14 : 24); if (z < 132 && z > -84 && abs(allee) < 6.5) continue;
    muet = face(x, z); arbre(x, z, h, plantes++ % 3 === 0); muet = false;
  }
  const dehors = (x, z) => P.grotteD(x, z).d > 2.5 && P.passeD(x, z).d > 1.8 && !P.ponton(x, z);
  const nP = bas ? 7000 : 13500;
  for (let i = 0; i < nP; i++) {
    const x = hasard() * 480 - 240, z = hasard() * 480 - 240; if (hypot(x, z) > 238 || !dehors(x, z)) continue; const y = sol(x, z); if (y < 0.08) continue;
    if (i % 3 === 0) plante(x, z, 0.58 + hasard() * 1.61, i % 2 ? 0x378366 : 0x4c9580);
    else if (i % 8 === 0) for (let j = 0; j < 4; j++) champi(x + sin(j) * 0.44, y - 0.12, z + 0.33 * cos(j), 0.26 + hasard() * 0.73, i % 16 ? 0x54f0ef : 0xd599ff);
    else pose(M.caillou, x, y - 0.16, z, 0.22 + hasard(), 0.15 + 0.48 * hasard(), 0.56, 0x526557);
  }
  for (let j = 0; j < 1600; j++) { const z = 215 - hasard() * 166, x = P.riviere(z) + (j % 2 ? 1 : -1) * (3.4 + hasard() * 7), y = sol(x, z); if (y < -0.1) continue; if (j % 4 === 0) plante(x, z, 0.55 + hasard(), 0x40956e); else pose(M.caillou, x, y - 0.12, z, 0.2 + hasard() * 0.42, 0.12 + hasard() * 0.26, 0.48, 0x536064); }
  for (let j = 0; j < 130; j++) { const a = j * 2.4, r = 3 + hasard() * 13, E = P.ECLATS[0], x = E.x + r * cos(a), z = E.z + r * sin(a); champi(x, sol(x, z), z, 0.36 + hasard(), 0xc977ff); }
  for (let j = 0; j < 12; j++) { const a = j * 2.4, x = P.SEUIL.x + cos(a) * 3, z = P.SEUIL.z + sin(a) * 3, y = sol(x, z) + 1.4 + sin(a * 3); pose(M.gemme, x, y, z, 0.17, 0.48, 0.17, 0xffcb74); feu(x, y, z, 0xff9f40, 2.4); }
  for (let j = 0; j < (bas ? 14000 : 27000); j++) {
    const berge = j < 3000, z0 = 214 - hasard() * 166, a = berge ? P.riviere(z0) + (j % 2 ? 1 : -1) * (3.6 + hasard() * 11) : hasard() * 476 - 238, b = berge ? z0 : hasard() * 476 - 238;
    if (hypot(a, b) > 238 || !dehors(a, b)) continue; const y = sol(a, b), r = 0.18 + hasard() * 0.52; if (y > 0.05) pose(M.touffe, a, y + r * 0.39, b, 1.3 * r, r, 1, j % 2 ? 0x68a982 : 0x589677);
  }
  // voiles de lianes à l'entrée
  for (const [x, z, s] of [[-9, 200, 1], [21, 198, -1], [-17, 183, 1], [23, 174, -1]]) for (let j = 0; j < 5; j++) {
    const a = x + s * (1 + j * 1.1), b = z - j * 0.4, h = 5 + hasard() * 6; courbe(M.trait, [new V(a, 14, b), new V(a + s * 2, h, b - 1), new V(x + s * 7, 16, b - 3)], 0.092, 0x243b2b, 16);
    for (let i = 0; i < 24; i++) { const y = h + 2.5 - i * 0.22, w = a + s * 2 + sin(i * 0.46) * 0.26; pose(M.fougere, w, y, b - 1, 0.51, 0.73, 1, i % 3 ? 0x6bb98b : 0x367b61, rot(0, i, PI)); if (i % 4 === 0) feu(w, y, b - 1, 0x70ffda, 0.52); }
  }

  // ---------- LA GROTTE : cristaux toujours allumés (lueurA), cristaux à réveiller (lueurB), concrétions
  const cristauxA = []; // [x, y, z, couleur]
  const grappe = (x, z, col, k = 1) => { const y = sol(x, z); for (let j = 0; j < 6; j++) { const a = j * 2.4 + x, e = j ? 0.2 + 0.05 * j : 0, h = (j ? 0.66 - 0.07 * j : 1) * 1.15 * k, inc = j ? 0.34 + 0.05 * j : 0.05; _d.set(cos(a) * sin(inc), cos(inc), sin(a) * sin(inc)); pose(M.gemme, x + cos(a) * e * k + _d.x * h * 0.5, y + h * 0.5 * _d.y - 0.06, z + sin(a) * e * k + _d.z * h * 0.5, 0.15 * k * (j ? 0.75 : 1.15), h * 0.62, 0.15 * k * (j ? 0.75 : 1.15), col, _q.setFromUnitVectors(HAUT, _d)); } feu(x, y + 0.62 * k, z, col, 2.5 * k); if (z < -106 || P.passeD(x, z).d < 1) cristauxA.push([x, y + 0.8, z, new C(col)]); };
  for (const [x, z, k] of [[-13, -90, 0.7], [-27, -91, 0.6], [-16, -98, 0.8], [-24, -104, 1], [-17, -112, 1], [-30, -121, 1.1], [-15.5, -127, 1], [-24, -132, 0.9], [-36, -128, 0.8]]) grappe(x, z, 0x66ffe2, k);
  for (const [x, z, k] of [[-69, -124, 0.9], [-75, -125.5, 0.7], [-88, -121, 1], [-92, -143, 1.1], [-107, -119.5, 1], [-111, -144, 1.2], [-101, -146, 0.8]]) grappe(x, z, 0xb07bff, k);
  for (const [x, z, k] of [[-126, -129, 0.9], [-131, -136.5, 0.9]]) grappe(x, z, 0xffcf8a, k);
  P.PASSE.forEach(([x, z, w], i) => { for (const s of [-1, 1]) if ((i + s) % 2) grappe(x + s * w * 0.62, z, i > 2 ? 0xffd98a : 0x7dfff0, 0.9); });
  for (let i = 0; i < 130; i++) { // stalactites et stalagmites au bord des salles
    const n = 1 + (i % (P.GROTTE.length - 3)), A = P.GROTTE[n], a = hasard() * TAU, r = A[2] * (0.72 + 0.34 * hasard()), x = A[0] + r * cos(a), z = A[1] + r * sin(a), g = P.grotteD(x, z);
    if (g.d > -0.4 || g.d < -A[2] * 0.42 || z > -104) continue; const h = 0.7 + 2.2 * hasard(), y = g.y, w = P.voute(g, A[2]);
    pose(M.pierre, x, w - h * 0.4, z, 0.34 + 0.2 * hasard(), h, 0.34 + 0.2 * hasard(), 0x46505f); if (i % 2) pose(M.pierre, x, y + h * 0.16, z, 0.4, h * 0.5, 0.42, 0x434c5a);
  }
  const M3 = P.murs();
  for (let i = 0; i < M3.length; i++) { const [ax, az, bx, bz, b, h] = M3[i], x = (ax + bx) / 2, z = (az + bz) / 2; pose(M.pierre, x, b + 3 + hasard() * 1.4, z, 1.9 + hasard(), 2.6 + hasard() * 2.4, 1.9 + hasard(), i % 2 ? 0x4a5365 : 0x3f4a5c); if (i % 3 === 0) pose(M.pierre, x, b + 7.5, z, 2.1, 2.4, 2.1, 0x3b4556); void h; }
  await_(8);

  // ---------- relief : carreaux de 48 m, couleurs et ombres de contact cuites
  const PAS = bas ? 2.4 : 1.6, COTE = 48, NC = Math.round(COTE / PAS);
  const occ = new Map(), cleO = (x, z) => Math.round(x / 1.5) * 4096 + Math.round(z / 1.5);
  for (const [x, z, r] of ombres) for (let a = x - r; a <= x + r; a += 1.5) for (let b = z - r; b <= z + r; b += 1.5) { const k = cleO(a, b); occ.set(k, (occ.get(k) ?? 1) * (0.27 + 0.73 * P.doux(0, r, hypot(a - x, b - z)))); }
  const eveil = P.CRISTAUX.map(([x, z, h]) => [x, sol(x, z) + h, z, new C(0x7affea)]);
  const lueurAt = (L, x, y, z, R, k, out) => { out.set(0, 0, 0); for (const [a, b, c, col] of L) { const d2 = ((x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / (R * R); if (d2 < 1) { const w = (1 - d2) ** 2 * k; out.r += col.r * w; out.g += col.g * w; out.b += col.b * w; } } return out; };
  const _la = new C(), _lb = new C();
  function lueursDe(pos, G) { const n = pos.count, A = new Float32Array(n * 3), B = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); lueurAt(cristauxA, x, y, z, 8.5, 0.85, _la).toArray(A, i * 3); lueurAt(eveil, x, y, z, 21, 0.9, _lb).toArray(B, i * 3); } G.setAttribute('lueurA', new THREE.BufferAttribute(A, 3)); G.setAttribute('lueurB', new THREE.BufferAttribute(B, 3)); }
  const matSol = new THREE.MeshLambertMaterial({ vertexColors: true, map: mousse });
  withMatiere(matSol, 'sousbois', { size: 3.4, bump: 0.8, mix: 0.85, chroma: 0.35, far: 46, layers: [{ name: 'herbe', w: 'MAT_GREEN * 0.75', size: 2.2, bump: 0.6, chroma: 0.25 }] });
  matSol.defines = { ...(matSol.defines ?? {}), NO_SNOW: '' }; eclairer(matSol, 'sol', true);
  const carreaux = [];
  const T0 = new C(), VERT = new C(0x456944), TERRE = new C(0x796659), ROCHE = new C(0x49505f), SABLE = new C(0x8b7f68), VASE = new C(0x35595a);
  async function relief() {
    let n = 0;
    for (let cx = -6; cx < 6; cx++) for (let cz = -6; cz < 6; cz++) {
      const x0 = cx * COTE, z0 = cz * COTE; if (hypot(x0 + COTE / 2, z0 + COTE / 2) > 312) continue;
      const g = new THREE.PlaneGeometry(COTE, COTE, NC, NC).rotateX(-PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3), uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i) + x0 + COTE / 2, z = p.getZ(i) + z0 + COTE / 2, y = P.relief(x, z); p.setXYZ(i, x, y, z); uv.setXY(i, x / 5.2, z / 5.2);
        const pente = max(abs(sol(x + 0.8, z) - y), abs(sol(x, z + 0.8) - y)) / 0.8, gd = P.grotteD(x, z).d;
        T0.copy(VERT).lerp(TERRE, 1 - P.doux(0.05, 1.42, y)); if (y < 0.1) T0.lerp(VASE, P.doux(0.1, -3, y)); if (P.GREVES.some((a) => abs(x - a) < 12) && abs(z - P.fenteZ(x)) < 26) T0.lerp(SABLE, 0.5);
        T0.lerp(ROCHE, max(P.doux(1.1, 2.2, pente), (1 - P.doux(-0.5, 2.5, gd)) * 0.85)); // les parois et le sol de la grotte sont de roche
        T0.multiplyScalar((occ.get(cleO(x, z)) ?? 1) * (0.9 + 0.38 * sin(x * 0.72) * cos(z * 0.34) + hasard() * 0.46)); T0.toArray(col, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); lueursDe(p, g); // normales : pentes de la fonction, sans couture entre carreaux
      const nn = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); T1.set(P.relief(x - 0.9, z) - P.relief(x + 0.9, z), 1.8, P.relief(x, z - 0.9) - P.relief(x, z + 0.9)).normalize(); nn.setXYZ(i, T1.x, T1.y, T1.z); }
      const m = new THREE.Mesh(g, matSol); m.receiveShadow = true; m.name = 'sol-foret'; m.userData.noCull = m.userData.noTile = true; m.userData.c = [x0 + COTE / 2, z0 + COTE / 2]; g.computeBoundingSphere(); groupe.add(m); carreaux.push(m);
      if (++n % 12 === 0) await pause(`La forêt sort de terre… ${n}`, 80 + n / 14);
    }
  }
  const T1 = new V();

  // la voûte : un boyau de roche balayé le long de l'axe ; le couvercle de mousse par-dessus
  const matRoche = eclairer(new THREE.MeshLambertMaterial({ vertexColors: true, map: mousse, side: THREE.DoubleSide }), 'roche', true); matRoche.defines = { ...(matRoche.defines ?? {}), NO_SNOW: '' };
  function tube(L, hautDe, noir) {
    const S = []; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 1.6); for (let k = i === 1 ? 0 : 1; k <= n; k++) { const t = k / n; S.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * P.doux(0, 1, t)]); } }
    const N = 18, pos = [], uv = [], col = [], idx = [];
    S.forEach(([x, z, w], i) => {
      const A = S[max(0, i - 2)], B = S[min(S.length - 1, i + 2)], dx = B[0] - A[0], dz = B[1] - A[1], l = hypot(dx, dz) || 1, y0 = sol(x, z);
      for (let j = 0; j <= N; j++) {
        const a = PI * j / N, k = 1 + 0.09 * sin(i * 0.9 + j * 1.7) + 0.06 * sin(i * 2.3 - j * 0.8), c = cos(a) * (w + 1.1) * k, h = hautDe(x, z, w) - y0;
        const X = x - (dz / l) * c, Z = z + (dx / l) * c, Y = y0 - 1 + (h + 1) * Math.pow(max(0, sin(a)), 0.62) * k; pos.push(X, Y, Z); uv.push(i * 0.4, j * 0.5);
        const v = (0.5 + 0.35 * hasard()) * noir; col.push(v * 0.86, v * 0.96, v * 1.18);
        if (i && j) { const q = i * (N + 1) + j; idx.push(q - N - 2, q - 1, q, q - N - 2, q, q - N - 1); }
      }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); lueursDe(g.attributes.position, g);
    const m = new THREE.Mesh(g, matRoche); m.name = 'voute-foret'; m.castShadow = false; m.receiveShadow = false; m.userData.noCull = m.userData.noTile = true; groupe.add(m); return m;
  }
  const iFin = P.GROTTE.length;
  const voute = tube(P.GROTTE.slice(0, iFin).map((g, i) => (i === 0 ? [g[0], g[1] - 5, g[2]] : g)), (x, z, w) => P.voute({ y: sol(x, z), d: -w }, w), 0.42);
  const voutePasse = tube(P.PASSE.slice(0, -1).map((q) => [q[0], q[1], q[2] + 0.4]), (x, z) => (hypot(x - P.BULLES.x, z - P.BULLES.z) < 3.4 ? 1.95 : P.passeD(x, z).haut + 0.35), 0.75);
  // les bouches des boyaux : une couronne de roche, sinon la voûte se voyait par la tranche, mince comme une feuille
  const bouche = (x, z, w, h, y0, cap, r = 1.5, n = 13) => { for (let k = 0; k < 2; k++) for (let j = 0; j <= n; j++) { const a = PI * j / n, e = w + 0.9 + k * r * 0.85, u = cos(a) * e, d = (k ? 0.9 : -0.2) + (hasard() - 0.5) * 0.7; pose(M.pierre, x + u * cos(cap) + d * sin(cap), y0 - 0.8 + (h + 1.1 + k * r * 0.8) * Math.pow(sin(a), 0.62), z - u * sin(cap) + d * cos(cap), r * (0.8 + 0.5 * hasard()), r * (0.8 + 0.5 * hasard()), r * (0.9 + 0.5 * hasard()), j % 2 ? 0x7d8a99 : 0x66737f); } };
  { const [a, b, w, f, v] = P.PASSE[0]; bouche(a, b + 0.6, w, v - f, f, 0, 1.7); const [c, d, w2, f2, v2] = P.PASSE[P.PASSE.length - 1]; bouche(c, d + 0.4, w2, v2 - f2, f2, PI + 0.35, 1.6); }
  // l'entrée de la grotte des Échos : une arche haute, ses grands cristaux, ses lianes
  { const x = -20, z = -95.5; bouche(x, z + 1.5, 7.4, 11.5, 1.6, 0, 2.6, 15); for (const s of [-1, 1]) { falaise(x + s * 14.5, z + 1, 6, 20, false); grappe(x + s * 8.2, z + 4, 0x66ffe2, 2.6); grappe(x + s * 10.6, z + 6.2, 0x8dc8ff, 1.7); }
    for (let j = 0; j < 9; j++) { const u = x - 6 + j * 1.5, h = 3 + 3 * hasard(); courbe(M.trait, [new V(u, 13.4 - abs(j - 4) * 0.5, z + 2.4), new V(u + 0.3, 13 - h * 0.5, z + 2.9), new V(u, 13 - h, z + 2.6)], 0.07, 0x2c5a48, 6); feu(u, 12.8 - h, z + 2.6, 0x7dffd8, 0.8); } }
  { // couvercle
    const pas = 2.2, x0 = -186, x1 = 6, z0 = -166, z1 = -62, nx = Math.ceil((x1 - x0) / pas), nz = Math.ceil((z1 - z0) / pas), pos = [], col = [], uv = [], id = new Int32Array((nx + 1) * (nz + 1)).fill(-1), idx = [];
    const couvre = (x, z) => { const g = P.grotteD(x, z), p = P.passeD(x, z); return (g.d < 3.6 && z < -103.5 && x > -138.5) || (p.d < 3.2 && z > -112 && z < -72); };
    const hautC = (x, z) => { const g = P.grotteD(x, z), p = P.passeD(x, z); let h = P.colline(x, z); if (g.d < 3.6) h = max(h, P.voute({ y: g.y, d: -9 }, 9) + 1.4 - max(0, g.d) * 0.7); if (p.d < 3.2 && z > -112) h = max(h, 1.6); return h; };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * pas, z = z0 + j * pas; if (!couvre(x, z)) continue; id[j * (nx + 1) + i] = pos.length / 3; pos.push(x, hautC(x, z), z); uv.push(x / 5.2, z / 5.2); const v = 0.8 + 0.4 * hasard(); T0.copy(VERT).multiplyScalar(v); col.push(T0.r, T0.g, T0.b); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = id[j * (nx + 1) + i], b = id[j * (nx + 1) + i + 1], c = id[(j + 1) * (nx + 1) + i], d = id[(j + 1) * (nx + 1) + i + 1]; if (a >= 0 && b >= 0 && c >= 0 && d >= 0) idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); lueursDe(g.attributes.position, g);
    const m = new THREE.Mesh(g, matSol); m.name = 'couvercle-foret'; m.receiveShadow = true; m.userData.noCull = m.userData.noTile = true; groupe.add(m);
    for (let i = 0; i < 260; i++) { const x = x0 + hasard() * (x1 - x0), z = z0 + hasard() * (z1 - z0); if (!couvre(x, z)) continue; const y = hautC(x, z); if (i % 3) pose(M.couronne, x, y, z, 1.8 + hasard() * 2, 0.8, 1.8 + hasard() * 2, 0x35614a); else pose(M.pierre, x, y, z, 1.4 + hasard() * 1.6, 1.2 + hasard(), 1.4 + hasard() * 1.6, 0x545a62); }
  }
  // le ponton de pierre
  { // (31/12/2026, Polo : « la pierre, c'est juste un triangle uni ») : une proue de roche moussue, bosselée, bordée de blocs
    const { x0, x1, z, y } = P.PONTON, demi = (u) => (u - x1) * 0.34 + 0.35, N = 22, K = 10, pos = [], uv = [], col = [], idx = [], c = new C(), gris = new C(0x9aa29c), vert = new C(0x5d8a5c);
    for (let i = 0; i <= N; i++) for (let j = 0; j <= K; j++) { const u = x0 + 1.5 - (x0 + 1.5 - x1) * i / N, w = (j / K * 2 - 1), e = demi(u), bord = Math.pow(abs(w), 6), r = 0.05 * sin(u * 3.1 + w * 4) + 0.04 * sin(u * 7.3 - w * 9); pos.push(u, y + 0.03 + r - bord * 0.28, z + w * e * (1 + 0.06 * sin(u * 4.7))); uv.push(u / 2.6, w * e / 2.6); c.copy(gris).lerp(vert, max(0, min(1, 0.45 + 0.6 * sin(u * 1.3 + w * 3.1)))).multiplyScalar(0.75 + 0.4 * hasard()); col.push(c.r, c.g, c.b); if (i && j) { const q = i * (K + 1) + j; idx.push(q - K - 2, q - 1, q, q - K - 2, q, q - K - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, eclairer(new THREE.MeshLambertMaterial({ map: mousse, vertexColors: true, side: THREE.DoubleSide }), 'pont')); m.receiveShadow = true; m.name = 'ponton-foret'; m.userData.noCull = m.userData.noTile = true; groupe.add(m);
    for (let i = 0; i < 20; i++) { const u = x1 + 0.6 + (x0 - x1) * Math.floor(i / 2) / 9.5, s = i % 2 ? 1 : -1, e = demi(u), r = 0.55 + 0.05 * (u - x1) + 0.3 * hasard(); pose(M.pierre, u, y - r * 1.02, z + s * e * 0.86, r * 1.25, r * 1.1, r, i % 3 ? 0x6a7077 : 0x565d66); if (i % 3 === 0) pose(M.fougere, u, y + 0.28, z + s * e * 0.92, 0.7, 0.8, 1, 0x74b78c, rot(0, i, 0.2 * s)); }
    for (let i = 0; i < 9; i++) { const u = x1 + 2 + i * 1.35, k = (u - x1) / (x0 - x1); pose(M.pierre, u, y - 1.7 - 2.6 * k, z + sin(i * 2.4) * demi(u) * 0.4, 1.3 + k * 1.5, 1.3 + 2.6 * k, demi(u) * 0.95, 0x4f565f); }
    for (let i = 0; i < 10; i++) champi(x0 - 0.6 - hasard() * 4, y - 0.1, z + (i % 2 ? 1 : -1) * (2.2 + hasard() * 1.2), 0.2 + hasard() * 0.25, i % 3 ? 0x54f0ef : 0xd599ff);
  }

  // ---------- JARDINS SUSPENDUS
  const jardins = P.JARDINS.map(([a, b, y]) => {
    const pieces = [], col = new C(), add = (geo, c, x, yy, z, sx, sy, sz, rx = 0, rz = 0) => { const g = geo.clone().toNonIndexed(); g.deleteAttribute('uv'); axe.position.set(x, yy, z); axe.scale.set(sx, sy, sz); axe.rotation.set(rx, 0, rz); axe.updateMatrix(); g.applyMatrix4(axe.matrix); col.set(c); const n = g.attributes.position.count, k = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(k, i * 3); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); pieces.push(g); };
    const cone = new THREE.ConeGeometry(1, 1, 10), dode = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 20; i++) { const h = i * 1.77, d = 3.63 - 0.77 * (i % 4); add(dode, i % 2 ? 0x5d5662 : 0x565466, d * cos(h), -1.62 - (i % 4), d * sin(h), 1.2, 1.35, 1.32); if (i % 2 === 0) add(cone, 0x478369, 3.8 * cos(h), -1.2, 3.8 * sin(h), 0.068, 2.4 + i * 0.22, 0.068); pose(M.fougere, a + 3.8 * cos(h), y + 0.6, b + 3.8 * sin(h), 1.3, 1.75, 1, 0x8fd6a0, rot(-0.6, -h, 0)); }
    add(new THREE.ConeGeometry(1, 1, 11), 0x423e53, 0, -2.1, 0, 4.6, 4.3, 4.6, 0, PI); add(new THREE.CylinderGeometry(1, 0.95, 1, 16), 0x427357, 0, -0.28, 0, 4.65, 0.57, 4.65);
    for (let i = 0; i < 16; i++) { const u = cos(i * 2.4) * 4.3, v = sin(i * 2.4) * 4.3; add(dode, 0x264f45, u, -0.14, v, 0.85, 0.36, 0.78); pose(M.gemme, a + u, y - 0.92, b + v, 0.06, 0.7 + 0.5 * cos(i), 0.06, 0x63efd0); if (i % 4 === 0) { pose(M.gemme, a + u, y + 0.52, b + v, 0.16, 0.68, 0.16, 0x88ffe0); feu(a + u, y + 0.6, b + v, 0x88ffe0, 2); } }
    const m = new THREE.Mesh(mergeGeometries(pieces), eclairer(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'jardin')); m.position.set(a, y, b); m.castShadow = true; m.name = 'jardin-suspendu'; groupe.add(m); return m;
  });

  // ---------- PALMES du val : elles s'enroulent quand on approche (prototype V12)
  const palmes = [], matPalme = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true });
  const feuille = () => { const g = new THREE.BufferGeometry(), c = [], id = []; for (let j = 0; j < 23; j++) { let b = j * 12; for (let k = 0; k < 3; k++) { const q = new C(k === 0 ? 0x9feabc : j % 2 ? 0x269683 : 0x287a72).lerp(new C(0x71ffd2), 0.34 * j / 23); for (let h = 0; h < 4; h++) c.push(...q.clone().multiplyScalar((h === 2 ? 1.64 : h === 1 ? 0.58 : 1) * 0.62).toArray()); id.push(b, b + 1, b + 2, b, b + 2, b + 3); b += 4; } } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(c.length), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(id); return g; };
  const enrouler = (geo, c) => { const p = geo.attributes.position; let x = 0, y = 0; for (let j = 0; j < 23; j++) { const u = j / 23, a = 0.68 - 1.95 * u + c * (0.48 + 7.6 * u * u), dx = cos(a) / 23, dy = sin(a) / 23; let k = j * 12; p.setXYZ(k, x, y, -0.007); p.setXYZ(k + 1, x, y, 0.007); p.setXYZ(k + 2, x + dx, y + dy, 0.007); p.setXYZ(k + 3, x + dx, y + dy, -0.007); for (const s of [-1, 1]) { const w = s * (0.018 + 0.157 * Math.pow(sin(PI * (u + 0.015)), 0.64)) * (1 - 0.82 * c); k += 4; p.setXYZ(k, x, y, 0); p.setXYZ(k + 1, x + 0.44 * dx, y + 0.44 * dy + 0.012, w * 0.57); p.setXYZ(k + 2, x + 1.93 * dx, y + 1.93 * dy + 0.022, w); p.setXYZ(k + 3, x + 1.37 * dx, y + 1.37 * dy, w * 0.48); } x += dx; y += dy; } p.needsUpdate = true; };
  const placesPalmes = [[-5, 204, 5], [6, 202, 14], [-10, 197, 7], [13, 186, 17], [-7, 165, 12], [12, 142, 8], [-14, 122, 16], [17, 108, 20], [-140, 91, 15], [-146, 118, 8], [-96, 62, 12], [148, -26, 17], [30, -184, 19], [-34, -84, 13], [-9, -84, 9], [-150, -40, 13], [-136, -52, 15], [-165, -44, 11], [-182, -108, 14], [60, 70, 15], [-60, 72, 14], [40, 12, 15], [-44, 4, 17], [8, -30, 14]];
  for (const [x, z, h] of placesPalmes) {
    const g = new THREE.Group(); g.position.set(x, sol(x, z) - 0.35, z); groupe.add(g); const geo = feuille(); enrouler(geo, 0);
    courbe(M.bois, [new V(x, g.position.y - 0.3, z), new V(x + 0.28, g.position.y + h * 0.4, z + 0.14), new V(x - 0.16, g.position.y + h * 0.77, z), new V(x, g.position.y + h, z)], 0.4, 0x4a7a6a, 6);
    for (let j = 0; j < 9; j++) { const r = new THREE.Group(); r.position.y = h - j * 0.107; r.rotation.y = j * 2.4; const f = new THREE.Mesh(geo, matPalme); f.frustumCulled = false; f.rotation.z = 0.23 - 0.126 * j; f.scale.setScalar((4 + h * 0.22) * (1 - 0.024 * j)); r.add(f); g.add(r); }
    palmes.push({ g, geo, x, z, h, c: 0, pres: false });
  }

  // ---------- halos : tous en UN maillage, tournés vers l'œil dans le shader
  const nuees = (() => {
    const n = lueurs.length / 5, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const o = new Float32Array(n * 4), k = new Float32Array(n * 3), c = new C(); for (let i = 0; i < n; i++) { o.set([lueurs[i * 5], lueurs[i * 5 + 1], lueurs[i * 5 + 2], lueurs[i * 5 + 4]], i * 4); c.set(lueurs[i * 5 + 3]).toArray(k, i * 3); }
    g.setAttribute('ou', new THREE.InstancedBufferAttribute(o, 4)); g.setAttribute('teinte', new THREE.InstancedBufferAttribute(k, 3)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { t: U.t, map: { value: halo } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 ou; attribute vec3 teinte; uniform float t; varying vec2 st; varying vec3 k; void main(){ st=uv; vec4 p=modelViewMatrix*vec4(ou.xyz,1.); float d=-p.z; float f=smoothstep(78.,40.,d)*smoothstep(.3,1.6,d); k=teinte*f*.26; p.xy+=position.xy*ou.w*(1.+.1*sin(t+ou.x))*step(.001,f); gl_Position=projectionMatrix*p; }',
      fragmentShader: 'uniform sampler2D map; varying vec2 st; varying vec3 k; void main(){ gl_FragColor=vec4(k*texture2D(map,st).a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    m.frustumCulled = false; m.renderOrder = 4; m.name = 'halos-foret'; m.userData.noCull = m.userData.noTile = true; groupe.add(m); return n;
  })();
  // pollen : une boîte de grains qui suit l'œil, repliée dans le shader
  { const N = bas ? 160 : 380, p = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) p[i] = hasard() * 44; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { t: U.t, oeil: U.oeil, map: { value: etincelle }, sousEau: U.sousEau }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float t, sousEau; uniform vec3 oeil; varying float f; void main(){ vec3 q=position+vec3(.56*cos(t*.7+position.z),.7*sin(t*.5+position.x)+t*mix(.05,.5,sousEau),.63*sin(t*.6+position.y)); vec3 w=mod(q-oeil,44.)-22.; w.y=mod(q.y-oeil.y,22.)-9.; vec4 p=viewMatrix*vec4(oeil+w,1.); float d=-p.z; f=smoothstep(22.,8.,d)*smoothstep(.4,2.,d)*(1.-sousEau)*smoothstep(.05,.5,oeil.y+w.y); gl_PointSize=f>0.?clamp(42./d,1.2,5.5):0.; gl_Position=projectionMatrix*p; }',
      fragmentShader: 'uniform sampler2D map; uniform float sousEau; varying float f; void main(){ gl_FragColor=vec4(mix(vec3(1.,.86,.5),vec3(.6,.95,1.),sousEau)*texture2D(map,gl_PointCoord).a*f*.55,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    m.frustumCulled = false; m.renderOrder = 4; m.name = 'pollen-foret'; m.userData.noCull = m.userData.noTile = true; groupe.add(m); }
  // rais de lumière obliques entre les troncs
  if (!bas) { for (const [x, z, h, w] of [[-13, 190, 26, 9], [12, 178, 30, 10], [-34, 112, 28, 11], [40, 100, 30, 12], [-70, 60, 28, 11], [70, 96, 26, 10], [-40, -20, 30, 12], [36, -60, 30, 12], [92, -70, 28, 11], [-90, -20, 28, 11], [20, -150, 30, 12], [-150, -44, 24, 9]]) {
    const m = surface(new THREE.PlaneGeometry(w, h), 'float x=st.x-.5; float e=1.-smoothstep(.01,.49-.22*st.y,abs(x)); float s=.2+.8*n(vec2(19.*st.x+.08*sin(.17*t),.4)); float f=smoothstep(0.,.16,st.y)*(1.-smoothstep(.45,1.,st.y)); float d=distance(oeil,v); gl_FragColor=vec4(vec3(.97,.73,.41),.16*s*e*f*smoothstep(1.,6.,d)*(1.-smoothstep(38.,72.,d)));', U, { transparent: true, depthWrite: false });
    m.position.set(x, sol(x, z) + h * 0.43, z); m.rotation.z = -0.42; m.renderOrder = 3; groupe.add(m); } }
  const ciel = creerCiel(U); groupe.add(ciel);

  // ---------- secteurs
  const secteurs = [];
  function ranger() {
    for (const { nom, geo, mat, items, portee, ombre } of modeles) {
      const S = new Map(); for (let i = 0; i < items.length; i += 2) { const e = items[i].elements, k = Math.floor(e[12] / SECTEUR) * 64 + Math.floor(e[14] / SECTEUR); (S.get(k) ?? S.set(k, []).get(k)).push(i); }
      const col = new C();
      for (const L of S.values()) {
        const im = new THREE.InstancedMesh(geo, mat, L.length); L.forEach((i, n) => { im.setMatrixAt(n, items[i]); im.setColorAt(n, col.set(items[i + 1])); });
        im.computeBoundingSphere(); im.name = 'val-' + nom; im.castShadow = ombre; im.receiveShadow = !mat.isMeshBasicMaterial; im.userData.noCull = im.userData.noTile = true; im.matrixAutoUpdate = false; groupe.add(im); secteurs.push({ im, portee, c: im.boundingSphere.center, r: im.boundingSphere.radius });
      }
      items.length = 0;
    }
  }
  function await_() { /* (repères de lecture : la construction rend la main dans relief()) */ }

  // ---------- chaque image
  let tri = 0;
  function maj(dt, x, y, z) {
    if ((tri -= dt) <= 0) {
      tri = 0.25; const dedans = P.sousVoute(x, z), noye = y < -0.3;
      for (const s of secteurs) { const d = hypot(s.c.x - x, s.c.z - z) - s.r; s.im.visible = d < (noye ? min(45, s.portee) : dedans ? min(60, s.portee) : s.portee); }
      for (const m of carreaux) m.visible = hypot(m.userData.c[0] - x, m.userData.c[1] - z) < (noye ? 80 : dedans ? 95 : LOIN + 34);
      voute.visible = hypot(x + 78, z + 122) < 100; voutePasse.visible = hypot(x + 164, z + 92) < 70;
    }
    for (const f of palmes) {
      const d = hypot(x - f.x, z - f.z); f.g.visible = d < (bas ? 70 : 110); if (!f.g.visible) continue;
      if (!f.pres && d < 5.4) { f.pres = true; api.palmeEnroulee?.(f); } if (d > 7) f.pres = false;
      const c = f.pres ? min(1, f.c + dt * 1.35) : max(0, f.c - dt * 0.24); if (c !== f.c) { f.c = c; enrouler(f.geo, c * c * (3 - 2 * c)); }
    }
  }
  const api = {
    groupe, murs, jardins, cascades, impact, halo, etincelle, eclairer, ciel, palmeEnroulee: null, maj,
    async finir() { await relief(); ranger(); await pause('Les bêtes se réveillent…', 92); api.stats = { secteurs: secteurs.length, carreaux: carreaux.length, halos: nuees, arbres: plantes, instances: secteurs.reduce((n, s) => n + s.im.count, 0) }; },
  };
  return api;
}

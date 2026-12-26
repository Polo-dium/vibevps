import * as THREE from 'three';
import { groundFogAt } from '../render/atmosphere.js';

// HORIZON RÉEL DE LYON (10/12/2026, demande de Polo) : un « rendu plat » à
// 360° de ce qu'on voit vraiment depuis la ville — Monts d'Or au nord, Monts
// du Lyonnais à l'ouest, Pilat au sud-ouest, Bugey, Chartreuse, Vercors,
// Belledonne et le Mont Blanc à l'est. Les silhouettes viennent du relief
// réel (tools/horizon.mjs → public/horizon.json : par azimut et par couche de
// distance, l'angle apparent, l'altitude et la distance du point le plus
// haut). UN cylindre qui suit la caméra, UN shader qui :
//   - empile les couches de la plus lointaine à la plus proche,
//   - colore chaque pixel d'après l'altitude qu'il représente (champs et
//     bois, roche, neige au-dessus de la limite de la saison),
//   - éclaire les faces tournées vers Lyon quand le soleil est à l'ouest
//     (rougeoiement des Alpes au couchant),
//   - noie chaque plan dans la brume selon sa VRAIE distance (visibilité qui
//     suit la météo : par temps gris, les Alpes disparaissent comme en vrai).
// Les Alpes réelles ne font qu'un degré au-dessus de l'horizon : les plans
// lointains sont rehaussés (EXAG) pour se lire à l'écran, les collines
// proches restent à leur taille.
const EXAG = 2.2;
const SNOWLINE = { hiver: 1100, printemps: 1700, ete: 2900, automne: 2200 };

export function buildHorizon(ctx, data, { season = 'hiver' } = {}) {
  const n = data.n, L = data.bins.length;
  const px = Uint8Array.from(atob(data.data), (c) => c.charCodeAt(0));
  // ANGLES LISSÉS (26/12/2026, captures en Rafale : crêtes en marches d'escalier). Le fichier range chaque valeur
  // sur 256 niveaux ; là où le relief varie doucement, on moyenne les voisins qui ne diffèrent que d'un niveau —
  // une vraie marche (une crête derrière une autre) reste nette.
  const vf = new Float32Array(px.length), demi = new Uint16Array(px.length);
  for (let l = 0; l < L; l++) for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) {
    const v = px[(l * n + i) * 4 + k]; let s = v, m = 1;
    for (const d of [-1, 1]) { let u = v; for (let q = 1; q <= 14; q++) { const w = px[(l * n + ((i + d * q + n) % n)) * 4 + k]; if (Math.abs(w - u) > 1 || Math.abs(w - v) > 3) break; u = w; const p = 15 - q; s += (w * p) / 15; m += p / 15; } }
    vf[(l * n + i) * 4 + k] = s / m / 255;
  }
  // distance LISSÉE sur ±9° (canal libre) : vue d'en haut, chaque crête descend selon sa distance, et là où la crête
  // la plus haute saute de 8 à 30 km la silhouette faisait une marche
  for (let l = 0; l < L; l++) { let s = 0; const W = 52, at = (i) => vf[(l * n + ((i % n) + n) % n) * 4 + 2]; for (let i = -W; i <= W; i++) s += at(i); for (let i = 0; i < n; i++) { vf[(l * n + i) * 4 + 3] = s / (2 * W + 1); s += at(i + W + 1) - at(i - W); } }
  for (let i = 0; i < vf.length; i++) demi[i] = THREE.DataUtils.toHalfFloat(vf[i]);
  const tex = new THREE.DataTexture(demi, n, L, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;

  const U = {
    uHz: { value: tex },
    uLayers: { value: L },
    uHorizon: { value: new THREE.Color(0xc8d2dc) },
    uSunCol: { value: new THREE.Color(0xffe2b8) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uDay: { value: 1 },
    uVis: { value: 70 },
    uEdge: { value: 1 },
    uHaut: { value: 0 }, uVoile: { value: 0 }, // vu de très haut (hauteCiel.js) : les crêtes proches s'effacent, les lointaines sortent de la brume sans socle
    uGround: { value: 0 },
    uGroundE: { value: -90 },
    uSnowLine: { value: SNOWLINE[season] ?? 2000 },
    // ?alpes=3 : rehausse des plans lointains au choix (essais en jeu)
    uExag: { value: Number(new URLSearchParams(location.search).get('alpes')) || EXAG },
    uEyeDrop: { value: 0 }, // œil au-dessus / au-dessous de l'œil du calcul (m)
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    depthTest: true, // la ville (plus proche) le recouvre ; c'est un objet transparent, dessiné après elle
    fog: false,
    side: THREE.BackSide,
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uHz;
      uniform float uLayers;
      uniform vec3 uHorizon, uSunCol, uSunDir;
      uniform float uDay, uVis, uSnowLine, uExag, uEyeDrop, uEdge, uGround, uGroundE, uHaut, uVoile;
      varying vec3 vW;
      float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
      void main() {
        vec3 d = vW - cameraPosition;
        float hd = length(d.xz);
        // azimut boussole (x = est, z = sud) et hauteur apparente en degrés
        float az = atan(d.x, -d.z);
        float u = fract(az / 6.2831853);
        float e = degrees(atan(d.y, hd));
        float pxw = max(fwidth(e), 1e-4);
        vec3 dirH = normalize(vec3(d.x, 0.0, d.z));
        vec3 sunH = normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-5);
        // faces tournées vers Lyon : éclairées quand le soleil est derrière nous
        float faceLit = clamp(dot(-dirH, sunH), 0.0, 1.0) * smoothstep(-0.05, 0.12, uSunDir.y);
        float lowSun = 1.0 - smoothstep(0.04, 0.28, uSunDir.y); // couchant : rose-orangé
        vec3 col = vec3(0.0);
        float alpha = 0.0;
        // de la couche la plus lointaine à la plus proche : la plus proche gagne
        for (int i = 3; i >= 0; i--) {
          if (float(i) >= uLayers) continue;
          vec4 t = texture2D(uHz, vec2(u, (float(i) + 0.5) / uLayers));
          float distKm = 4.0 * exp(t.b * log(65.0));
          float ex = mix(1.0, uExag, smoothstep(30.0, 120.0, distKm));
          // angle vu depuis l'œil du joueur (Fourvière : la plaine plonge)
          float ang = t.r * 6.0 - 1.0 - degrees(uEyeDrop / (4000.0 * exp(t.a * log(65.0))));
          float top = ang > 0.0 ? ang * ex : ang;
          float cover = smoothstep(-pxw, pxw, top - e) * (1.0 - uHaut * (1.0 - smoothstep(35.0, 70.0, distKm)));
          if (cover <= 0.0) continue;
          // altitude représentée par ce pixel : on descend sous la crête
          float ridgeAlt = t.g * 4900.0;
          float below = max(0.0, top - e) / ex;
          float altHere = ridgeAlt - radians(below) * distKm * 1000.0;
          // plaine à portée du disque de campagne (banlieue.js, jusqu'au plan
          // lointain) : c'est lui, en vrai sol, qui la montre
          // … et toute couche (même lointaine : sa silhouette « descend » sous
          // l'horizon) sous l'angle où le disque finit : le sol est devant
          if (altHere < 330.0 && (distKm < uGround || e < uGroundE)) continue;
          // matière : plaine / bois → roche → neige (couloirs irréguliers)
          float rough = n1(u * 900.0 + float(i) * 17.0) * 0.6 + n1(u * 3100.0) * 0.4;
          // couleurs en espace LINÉAIRE (le shader convertit en sRGB à la fin)
          vec3 land = mix(vec3(0.105, 0.098, 0.066), vec3(0.052, 0.072, 0.044), smoothstep(300.0, 900.0, altHere));
          land = mix(land, vec3(0.17, 0.175, 0.205), smoothstep(1500.0, 2300.0, altHere + rough * 300.0));
          float snow = smoothstep(uSnowLine - 150.0, uSnowLine + 150.0, altHere + (rough - 0.5) * 500.0);
          // sous la limite des forêts (~1900 m) les versants boisés restent sombres,
          // la neige n'y est qu'un voile : la chaîne garde ses reliefs
          snow *= mix(0.3, 1.0, smoothstep(1700.0, 2200.0, altHere + (rough - 0.5) * 400.0));
          vec3 snowShade = mix(uHorizon * 1.05, vec3(0.30, 0.38, 0.58), 0.6 * uDay);
          vec3 snowSun = vec3(0.95, 0.93, 0.9) * mix(vec3(1.0), uSunCol * vec3(1.05, 0.82, 0.78), 0.55 * lowSun);
          vec3 snowCol = mix(snowShade, snowSun, faceLit * (0.55 + 0.45 * rough) * uDay);
          vec3 c = mix(land * (0.55 + 0.6 * uDay) * mix(vec3(1.0), uSunCol, 0.25 * faceLit), snowCol, snow);
          // nuit : silhouettes à peine plus sombres que le ciel, neige au clair de lune
          c = mix(uHorizon * mix(0.82, 1.15, snow), c, smoothstep(0.0, 0.35, uDay));
          // perspective aérienne : la VRAIE distance, la visibilité du jour
          // l'air est plus pur en altitude : les crêtes alpines gardent leur contraste
          float haze = 1.0 - exp(-distKm / (uVis * (1.0 + 3.0 * smoothstep(800.0, 2800.0, altHere))));
          // BRUME DE PLAINE : la ville est fondue dans le blanc à la limite de
          // la carte ; la plaine (< 300 m) y reste noyée, seuls les reliefs
          // en émergent (Monts d'Or, Lyonnais, Pilat, Alpes) — pas de mur gris
          // (14/12/2026) noyée AUTANT que le sol au bout de la carte (uEdge :
          // même brume en hauteur que la ville) — d'en bas c'est tout blanc
          // comme avant ; d'avion la plaine garde sa couleur, plus de bandeau
          // blanc au-dessus de la banlieue
          haze = max(haze, (1.0 - smoothstep(260.0, 720.0, altHere)) * uEdge);
          // pied des montagnes plus noyé que les crêtes (brume de vallée)
          haze = max(haze, (1.0 - smoothstep(0.0, 0.6, top - e + 0.15)) * 0.55 * smoothstep(20.0, 80.0, distKm));
          c = mix(c, uHorizon, clamp(haze, 0.0, 0.97));
          c = mix(c, uHorizon, 0.92 * uHaut * (1.0 - smoothstep(1300.0, 3300.0, altHere)));
          cover *= mix(1.0, smoothstep(350.0, 1700.0, altHere), uHaut);
          col = mix(col, c, cover);
          alpha = max(alpha, cover);
        }
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(col, alpha * (1.0 - uVoile));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  // cylindre centré sur l'œil : de −4° à +9°, au-delà de toute la ville
  const R = Math.max(5000, (ctx.worldBound ?? 3000) * 2);
  const y0 = -R * Math.tan((9 * Math.PI) / 180), y1 = R * Math.tan((9 * Math.PI) / 180);
  const geo = new THREE.CylinderGeometry(R, R, y1 - y0, 128, 1, true);
  geo.translate(0, (y0 + y1) / 2, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'horizon';
  mesh.frustumCulled = false;
  mesh.renderOrder = -5; // après le dôme (-10) et les astres : les montagnes passent devant
  mesh.userData.noShadow = true;
  mesh.userData.noCull = true;
  mesh.userData.noTile = true;
  ctx.scene.add(mesh);
  // le vrai relief des Monts d'Or est là (orDansLyon.js) : sa silhouette proche se retire, k = 1 → 0
  mesh.userData.voiler = (k, a0, a1) => { // azimuts en tours, 0 = nord
    for (let i = 0; i < n; i++) { const a = ((i / n - a0) % 1 + 1) % 1, l = ((a1 - a0) % 1 + 1) % 1; if (a > l) continue; const bord = Math.min(1, Math.min(a, l - a) * 40), v = 1 - (1 - k) * bord; demi[i * 4] = THREE.DataUtils.toHalfFloat(vf[i * 4] * v); }
    tex.needsUpdate = true;
  };

  const fogCol = new THREE.Color();
  ctx.updatables.push(() => {
    const cam = ctx.camera?.position ?? ctx.playerPos?.();
    if (cam) mesh.position.set(cam.x, cam.y ?? 0, cam.z);
    // altitude de l'œil : quais à ~168 m + hauteur dans le jeu (horizon calculé à data.h0)
    U.uEyeDrop.value = 168 + (cam?.y ?? 0) - (data.h0 ?? 200);
    mesh.visible = !ctx.inHiFi;
    const fog = ctx.scene.fog;
    if (fog?.color) U.uHorizon.value.copy(fogCol.copy(fog.color));
    U.uHaut.value = mesh.userData.haut ?? 0; U.uVoile.value = mesh.userData.voile ?? 0; if (U.uVoile.value > 0.99) mesh.visible = false;
    U.uDay.value = THREE.MathUtils.clamp(ctx.env?.daylight ?? 1, 0, 1);
    if (ctx.env?.sunDir) U.uSunDir.value.copy(ctx.env.sunDir);
    // visibilité (km) : 70 par beau temps, quelques km dans le gris / la pluie
    const oc = ctx.env?.overcast ?? 0, st = ctx.env?.storm ?? 0;
    U.uVis.value = THREE.MathUtils.lerp(70, 9, Math.max(oc * 0.85, st));
    // brume du sol au bout du disque de campagne (plan lointain de la caméra)
    const far = ctx.camera?.far ?? 10000;
    U.uGround.value = far * 0.95 / 1000;
    // angle (degrés) sous lequel on voit le bord du disque de campagne (~BED_Y)
    U.uGroundE.value = -THREE.MathUtils.radToDeg(Math.atan2(Math.max(0.5, (cam?.y ?? 0) + 8), far * 0.95));
    U.uEdge.value = fog?.density ? groundFogAt(far * 0.97, cam?.y ?? 0, fog.density) : 1;
  });
  return mesh;
}

// Chargement : /horizon.json (calculé par tools/horizon.mjs) ; null si absent
export async function loadHorizon() {
  try {
    const res = await fetch('/horizon.json');
    if (!res.ok) return null;
    const d = await res.json();
    return d?.version === 1 && d.data ? d : null;
  } catch { return null; }
}

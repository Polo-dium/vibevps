import * as THREE from 'three';

// Dôme de ciel en dégradé 3 tons (zénith / mi-hauteur / horizon) avec un
// voile chaud du côté du soleil, + nuages dérivants.
export function buildSky(scene, radius = 470) {
  const uniforms = {
    topColor: { value: new THREE.Color(0x2e63b8) },
    midColor: { value: new THREE.Color(0x7fa8dd) },
    horizonColor: { value: new THREE.Color(0xdce6ee) },
    sunDir: { value: new THREE.Vector3(-90, 130, 50).normalize() },
    sunTint: { value: new THREE.Color(0xffe0b0) },
    starAmount: { value: 0 },
    astres: { value: 1 }, // 0 dans la couche de nuages : ni disque du soleil, ni lune
    dayAmount: { value: 1 },
    moonDir: { value: new THREE.Vector3(0.5, 0.4, -0.3).normalize() },
    // COUCHE NUAGEUSE (plafond projeté sur un plan, bruit fractal qui dérive
    // sur Date.now() : même ciel chez tous) — voile léger par beau temps,
    // plafond bas et bosselé du « gris lyonnais », de la pluie et de l'orage
    cloudCover: { value: 0.2 },
    cloudTime: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader: `
        varying vec3 vPos, vOeil;
        void main() {
          vPos = position;
          // direction VRAIE depuis l'œil : le dôme ne monte pas avec lui (Chamonix) ou reste 160 m dessous
          // (Lyon) — vu depuis son centre, le disque du soleil était à 3° du soleil 3D : deux soleils en vol
          vOeil = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
          // au fond de l'image, dessiné APRÈS la ville : ses sept couches de bruit ne sont
          // calculées que là où l'on voit le ciel (avant : tout l'écran, puis recouvert)
          gl_Position = (projectionMatrix * modelViewMatrix * vec4(position, 1.0)).xyww;
        }`,
      fragmentShader: `
        varying vec3 vPos, vOeil;
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunTint;
        uniform float starAmount, astres;
        uniform float dayAmount;
        uniform vec3 moonDir;
        uniform float cloudCover;
        uniform float cloudTime;
        // Bruit de GRADIENT à hachage sans sinus (11/12/2026) : l'ancien bruit
        // de VALEUR, octaves alignées sur la même grille et hachage
        // fract(sin(x)·43758), dessinait des CARRÉS flous dans la couche
        // (vue de dessous ou depuis l'avion : capture de Polo), pire sur
        // mobile où le sin perd sa précision. Octaves tournées (≈ 37°) : plus
        // aucune direction privilégiée.
        // Hachage ENTIER (22/12/2026, captures de Polo : cassures droites dans les nuages) :
        // en flottants, la même case vue de ses deux voisines ne donnait pas tout à fait
        // la même valeur sur la tablette (coordonnées de plusieurs milliers en fin de journée).
        vec2 h22(vec2 p) {
          uvec2 q = uvec2(ivec2(p)) * uvec2(1597334673u, 3812015801u);
          uint n = (q.x ^ q.y) * 1597334673u;
          n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
          return vec2(float(n & 65535u), float(n >> 16)) * (2.0 / 65535.0) - 1.0;
        }
        float gnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          float a = dot(h22(i), f);
          float b = dot(h22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
          float c = dot(h22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
          float d = dot(h22(i + 1.0), f - 1.0);
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }
        const mat2 ROT = mat2(1.6, -1.2, 1.2, 1.6);
        float fbm(vec2 p, int oct) {
          float a = 0.5, v = 0.0;
          for (int k = 0; k < 4; k++) {
            if (k >= oct) break;
            v += a * gnoise(p); p = ROT * p + vec2(1.7, 9.2); a *= 0.5;
          }
          return v;
        }
        // Bruit de hachage bon marché pour les étoiles
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        // une étoile ronde au milieu de certaines cases (elle remplissait la case : des carrés)
        float etoile(vec3 d, float k, float seuil) {
          vec3 p = d * k, c = floor(p); float n = hash(c);
          return step(seuil, n) * smoothstep(0.62, 0.12, length(p - c - 0.5)) * (0.35 + 0.65 * fract(n * 913.7));
        }
        void main() {
          vec3 dir = normalize(vPos), vrai = normalize(vOeil);
          float h = max(dir.y, 0.0);
          // Dégradé en deux temps : horizon -> mi-hauteur -> zénith
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.28, 0.85, h));
          // Voile chaud autour du soleil, surtout près de l'horizon
          float s = pow(max(dot(vrai, sunDir), 0.0), 6.0);
          col = mix(col, sunTint, s * 0.5 * (1.0 - smoothstep(0.0, 0.5, h)) + s * 0.15);
          // DISQUE du soleil : cœur brûlant + petite couronne, le jour
          float sunDot = dot(vrai, sunDir);
          float disc = smoothstep(0.99955, 0.99985, sunDot);
          float corona = pow(max(sunDot, 0.0), 900.0);
          col += (vec3(1.0, 0.92, 0.72) * disc * 1.6 + sunTint * corona * 0.8) * dayAmount * astres;
          // LUNE : disque pâle avec un « grignotage » qui suggère la phase
          float moonDot = dot(vrai, moonDir);
          float moon = smoothstep(0.99965, 0.99985, moonDot);
          float bite = smoothstep(0.99965, 0.99985, dot(vrai, normalize(moonDir + vec3(0.006, 0.004, 0.0))));
          col += vec3(0.86, 0.9, 0.98) * max(0.0, moon - bite * 0.55) * (1.0 - dayAmount) * astres;
          col += vec3(0.5, 0.55, 0.7) * pow(max(moonDot, 0.0), 700.0) * 0.3 * (1.0 - dayAmount) * astres;
          // Étoiles la nuit (seuil sur un bruit fixe : elles ne scintillent pas)
          if (starAmount > 0.01 && h > 0.05) {
            float voir = starAmount * smoothstep(0.05, 0.3, h);
            col += vec3(etoile(vrai, 220.0, 0.9955)) * voir;
            // VOIE LACTÉE : une écharpe laiteuse inclinée, à grumeaux doux et voies sombres
            // (27/12/2026 : son grain et ses étoiles étaient des facettes triangulaires)
            const vec3 axe = vec3(0.5484, 0.2493, 0.7982), tr = vec3(0.8241, 0.0, -0.5662), lg = cross(axe, tr);
            float bd = dot(vrai, axe);
            vec2 gu = vec2(atan(dot(vrai, tr), dot(vrai, lg)) * 3.0, bd * 7.0);
            float grum = fbm(gu * 1.6, 4), voie = fbm(gu * vec2(1.1, 2.3) + 7.3, 4);
            bd += grum * 0.12;
            float band = exp(-bd * bd * 18.0);
            float core = exp(-bd * bd * 60.0) * (0.85 + 1.1 * grum) * (1.0 - 0.75 * smoothstep(0.02, 0.3, voie));
            col += (vec3(0.5, 0.56, 0.72) * band * 0.13 + vec3(0.72, 0.76, 0.9) * core * 0.17) * voir;
            // sur-densité d'étoiles dans l'écharpe
            col += vec3(0.8) * etoile(vrai, 300.0, 0.982) * band * voir;
          }
          // COUCHE NUAGEUSE : plan à « altitude 1 », coordonnées dir.xz / dir.y
          if (dir.y > 0.02 && cloudCover > 0.01) {
            vec2 uv = dir.xz / (dir.y + 0.12) * 1.6 + vec2(cloudTime * 0.012, cloudTime * 0.004);
            // même répartition que l'ancien bruit (moyenne 0,47, écart 0,098) :
            // les seuils de couverture restent valables
            float n = 0.469 + 1.215 * (fbm(uv, 4) * 0.75 + fbm(uv * 2.7 + 3.1, 3) * 0.25);
            float cov = cloudCover;
            float dens = smoothstep(1.0 - cov - 0.08, 1.0 - cov + 0.22, n);
            // ventre des nuages : plus sombre où c'est épais (pommelé du ciel couvert)
            float thick = smoothstep(0.35, 0.9, n);
            vec3 lit = horizonColor * 1.04 + sunTint * 0.08 * pow(max(dot(dir, sunDir), 0.0), 3.0) * dayAmount;
            vec3 under = mix(topColor, horizonColor, 0.55) * (0.78 + 0.1 * dayAmount);
            vec3 cc = mix(lit, under, thick * (0.35 + 0.45 * cov));
            // estompe vers l'horizon (le plan s'y écrase en motif serré)
            float fade = smoothstep(0.02, 0.22, dir.y);
            col = mix(col, cc, dens * fade * (0.55 + 0.4 * cov));
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  dome.renderOrder = 1000; // dernier des opaques (les astres, nuages et montagnes, transparents, passent après)
  dome.userData.horsPanorama = true; // (ni dans la photo de la ville lointaine, ni dans la carte des ombres)
  dome.name = 'ciel';
  dome.userData.noShadow = true;
  scene.add(dome);

  // Nuages : cumulus peints (sommets éclairés, base plate et grise),
  // répartis sur toute la carte. Placement par seed fixe et dérive calée
  // sur Date.now() : le même ciel chez tous les joueurs, sans réseau.
  // Panneaux qui ne pivotent QU'AUTOUR DE LA VERTICALE (calculé dans le
  // shader) : en avion, quand on s'incline, les nuages restent posés sur
  // l'horizon au lieu de tourner avec la caméra comme des sprites.
  // Un InstancedMesh par texture : 4 draw calls pour 42 nuages.
  // CIEL DE CUMULUS À L'ÉCHELLE (21/12/2026) : sur la vraie ville, les nuages étaient de petites boules
  // blanches de 200 m posées à 300 m d'altitude au-dessus du centre — depuis Fourvière ou le jetpack, des
  // bibelots sous l'horizon. Vrais ordres de grandeur : base vers 1 000 m, 600 à 1 400 m de large, semés
  // sur ±9 km ; ils se tassent vers l'horizon comme un vrai ciel de traîne.
  const GRAND = radius > 3000 && radius < 20000;
  const R = GRAND ? radius * 1.25 : Math.max(700, radius * 0.8);
  const N_NUAGES = GRAND ? 64 : 42;
  const crand = mulberry(9157);
  const texs = [0, 1, 2, 3].map((k) => makeCloudTexture(mulberry(311 + k * 97), k));
  const cloudU = { uBright: { value: 1 }, uFade: { value: 1 }, uHaze: uniforms.horizonColor, uMid: uniforms.midColor, uSunTint: uniforms.sunTint, uSunDir: uniforms.sunDir, uFar: { value: GRAND ? R : R * 2.9 } };
  const plane = new THREE.PlaneGeometry(1, 1);
  const packs = texs.map((map) => {
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, ...cloudU },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */`
        uniform float uFar;
        uniform vec3 uSunDir;
        varying vec2 vUv;
        varying float vA;
        varying float vHaze;
        varying float vSun;
        void main() {
          vec3 c = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
          vec2 to = cameraPosition.xz - c.xz;
          vec2 rt = normalize(vec2(to.y, -to.x) + vec2(1e-5, 0.0));
          vec3 p = c + vec3(rt.x, 0.0, rt.y) * position.x * sx + vec3(0.0, position.y * sy, 0.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          vUv = uv;
          // Un panneau ne se regarde que de côté (11/12/2026, captures de
          // Polo) : vu d'en dessous ou d'au-dessus (avion au-dessus de la
          // couche, à l'échelle 1:1), il devenait une DALLE à bord net (la
          // base plate du cumulus) — il s'efface au-delà de ~25° de hauteur
          // apparente, et quand on le traverse.
          vec3 toC = c - cameraPosition;
          float dC = length(toC);
          float elev = abs(toC.y) / max(dC, 1.0);
          float side = 1.0 - smoothstep(0.42, 0.7, elev);
          float inside = smoothstep(0.35, 0.8, dC / max(sx, 1.0));
          // bord du semis : le nuage se fond avant de boucler de l'autre côté
          float edge = 1.0 - smoothstep(0.82, 1.0, length(to) / uFar);
          vA = instanceColor.r * side * inside * edge; // opacité propre au nuage
          // perspective aérienne : voilé par la brume avec la distance, davantage au ras de l'horizon
          vHaze = (1.0 - exp(-dC / (uFar * 0.75))) * (0.55 + 0.45 * (1.0 - smoothstep(0.02, 0.3, elev)));
          // côté du soleil : nuages éclairés de face d'un côté du ciel, à contre-jour de l'autre
          vSun = dot(normalize(vec3(-to.x, 0.0, -to.y) + vec3(1e-5, 0.0, 0.0)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + vec3(1e-5, 0.0, 0.0)));
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map;
        uniform float uBright;
        uniform float uFade;
        uniform vec3 uHaze, uMid, uSunTint;
        varying vec2 vUv;
        varying float vA;
        varying float vHaze;
        varying float vSun;
        void main() {
          vec4 t = texture2D(map, vUv);
          // r = part éclairée (1 sommets, 0 ventre). Lumière : blanc chaud teinté par le soleil quand il est
          // bas ; ombre : gris bleuté pris au ciel. À contre-jour le nuage s'assombrit, son liseré s'allume.
          float lum = t.r;
          vec3 lit = mix(vec3(1.0), uSunTint, 0.35) * 0.93;
          vec3 shade = mix(uMid, vec3(0.5, 0.53, 0.62), 0.6) * 0.5;
          float back = max(vSun, 0.0);
          lum = mix(lum, lum * 0.55 + t.g * 0.6, back * 0.7);
          vec3 col = mix(shade, lit, lum) * uBright;
          col = mix(col, uHaze, clamp(vHaze, 0.0, 0.92));
          gl_FragColor = vec4(col, t.a * vA * uFade * (1.0 - vHaze * 0.35));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const im = new THREE.InstancedMesh(plane, mat, Math.ceil(N_NUAGES / 4));
    im.count = 0;
    im.frustumCulled = false; // positions recalculées dans le shader
    im.renderOrder = -6;
    im.userData.noCull = true;
    im.userData.noShadow = true;
    im.name = 'nuages';
    scene.add(im);
    return im;
  });
  const clouds = [];
  const _c = new THREE.Color();
  for (let i = 0; i < N_NUAGES; i++) {
    const far = i % 3 === 0; // quelques nuages plus hauts et plus pâles
    const opacity = far ? 0.55 + crand() * 0.2 : 0.8 + crand() * 0.2;
    const sz = GRAND ? (far ? 900 : 560) + crand() * 780 : (far ? 260 : 170) + crand() * 220;
    const x0 = (crand() - 0.5) * 2 * R;
    const y = GRAND ? (far ? 1500 : 980) + crand() * 420 : (far ? 340 : 230) + crand() * 110;
    const z = (crand() - 0.5) * 2 * R;
    const speed = (2 + crand() * 2.5) * (GRAND ? 3 : 1);
    const im = packs[i % 4], k = im.count++;
    im.setColorAt(k, _c.setRGB(opacity, 0, 0));
    clouds.push({ im, k, x0, y, z, speed, sx: sz, sy: sz * (GRAND ? 0.5 : 0.42) });
  }
  const _m = new THREE.Matrix4();

  // daylight ∈ [0,1] : les nuages s'estompent et s'assombrissent la nuit.
  // pos : le dôme suit le joueur (horizontalement) pour que son disque
  // solaire coïncide toujours avec le soleil 3D, sans parallaxe.
  // overcast ∈ [0,1] : ciel couvert lyonnais — nuages gris, plus opaques
  function update(dt, daylight = 1, pos = null, overcast = 0, haut = 0, peints = 1, garni = 1) { // peints : 0 en vol, les nuages en volume prennent la place (nuagesVol.js) ; haut : 1 au-dessus des nuages (hauteCiel.js)
    // (en l'air le dôme monte avec l'œil : à 6 km on en sortait)
    if (pos) dome.position.set(pos.x, GRAND ? Math.max(0, (pos.y ?? 0) - 160) : 0, pos.z);
    const t = Date.now() / 1000;
    const span = GRAND ? 2 * R : 4 * R, half = span / 2;
    const cx = GRAND && pos ? pos.x : 0, cz = GRAND && pos ? pos.z : 0;
    const wrap = (v) => (((v + half) % span) + span) % span - half;
    for (const c of clouds) {
      // dérive d'ouest en est ; sur la vraie ville le semis (positions MONDE, les mêmes chez tous) est
      // replié autour du joueur : un nuage qui sort d'un côté rentre de l'autre, fondu au bord
      const x = cx + wrap(c.x0 + c.speed * t - cx);
      const z = GRAND ? cz + wrap(c.z - cz) : c.z;
      _m.makeScale(c.sx, c.sy, 1).setPosition(x, c.y, z);
      c.im.setMatrixAt(c.k, _m);
    }
    for (const im of packs) im.instanceMatrix.needsUpdate = true;
    uniforms.cloudTime.value = (Date.now() / 1000) % 86400;
    // voile léger par beau temps, plafond presque plein par temps gris
    uniforms.cloudCover.value = (0.06 + 0.26 * garni + 0.52 * overcast) * (1 - haut);
    // les cumulus peints s'effacent sous le plafond gris (couche du dôme)
    cloudU.uFade.value = (0.2 + 0.8 * daylight) * (1 - 0.8 * overcast) * peints; for (const im of packs) im.visible = peints > 0.01;
    cloudU.uBright.value = (0.28 + 0.72 * daylight) * (1 - 0.55 * overcast);
  }

  return { update, uniforms };
}

// Générateur pseudo-aléatoire local (seed fixe : le même ciel pour tous)
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cumulus (21/12/2026) : champ de densité = amas de bulles (gros lobes puis choux-fleurs), bords
// MORDUS par un bruit (plus de contour de boules parfaites), base plate fondue. Canaux : r = part éclairée
// par le haut (sommets clairs, ventre à l'ombre), g = liseré (bord mince : il s'allume à contre-jour),
// a = opacité. La couleur est composée dans le shader (soleil, ciel, brume).
function makeCloudTexture(rand, kind) {
  const W = 512, H = 256;
  const D = new Float32Array(W * H);
  const base = 186 + kind * 5;
  const blob = (cx, cy, r, k) => {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const q = 1 - ((x - cx) ** 2 + (y - cy) ** 2) / (r * r);
      if (q > 0) D[y * W + x] += q * q * k;
    }
  };
  const lobes = 5 + kind;
  const tops = [];
  for (let i = 0; i < lobes; i++) {
    const x = 90 + (i + 0.5 + (rand() - 0.5) * 0.7) * (332 / lobes);
    const mid = 1 - Math.abs(x - 256) / 215;
    const r = 34 + rand() * 26 + mid * 34;
    const y = base - r * (0.6 + rand() * 0.4) - mid * 46 * rand();
    blob(x, y, r, 1.2);
    tops.push([x, y, r]);
  }
  for (let i = 0; i < 70 + kind * 12; i++) {
    const [lx, ly, lr] = tops[Math.floor(rand() * tops.length)];
    const a = Math.PI + rand() * Math.PI, d = lr * (0.55 + rand() * 0.5);
    blob(lx + Math.cos(a) * d * 1.1, ly + Math.sin(a) * d * 0.9, 9 + rand() * 17, 0.7);
  }
  for (let i = 0; i < 16; i++) blob(70 + rand() * 372, base - 6 - rand() * 12, 16 + rand() * 22, 0.5); // socle
  // bruit de valeur à 3 octaves (graine du nuage)
  const G = 64, grid = new Float32Array(G * G);
  for (let i = 0; i < G * G; i++) grid[i] = rand();
  const vn = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const g2 = (a, b) => grid[((b % G + G) % G) * G + ((a % G + G) % G)];
    return (g2(xi, yi) * (1 - sx) + g2(xi + 1, yi) * sx) * (1 - sy) + (g2(xi, yi + 1) * (1 - sx) + g2(xi + 1, yi + 1) * sx) * sy;
  };
  const fb = (x, y) => vn(x / 46, y / 46) * 0.5 + vn(x / 19 + 9, y / 19) * 0.3 + vn(x / 8, y / 8 + 5) * 0.2;
  const A = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    let a = (D[i] - 0.06 - fb(x, y) * 0.5) / 0.75;
    a = Math.min(1, Math.max(0, a));
    a *= Math.min(1, Math.max(0, (base + 10 - y) / 22)); // base plate, fondue
    A[i] = a * a * (3 - 2 * a);
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : A[y * W + x]);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    // ombre propre : ce qu'il y a de nuage au-dessus du point (lumière du haut), adoucie
    const occ = (at(x, y - 7) + at(x - 5, y - 16) + at(x + 5, y - 16) + at(x, y - 30) + at(x - 9, y - 44) + at(x + 9, y - 44)) / 6;
    const ventre = Math.max(0, (y - base + 110) / 110);
    const lum = Math.min(1, Math.max(0, 1.04 - occ * 1.15 - ventre * 0.75 + (fb(x * 1.7, y * 1.7) - 0.5) * 0.2));
    const bord = Math.min(1, A[i] * 3) * (1 - A[i]) * 4 * (1 - occ);
    d[i * 4] = lum * 255; d[i * 4 + 1] = Math.min(1, Math.max(0, bord)) * 255; d[i * 4 + 2] = 255;
    d[i * 4 + 3] = A[i] * 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  // (pas de colorSpace sRGB : r et g sont des DONNÉES, la couleur est composée dans le shader)
  return tex;
}

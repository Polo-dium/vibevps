// MER DE NUAGES EN VOLUME (26/12/2026, Polo : « la couche nuageuse, c'est juste un plan il me semble » — oui). La couche
// a maintenant une épaisseur : pour chaque pixel, le regard TRAVERSE une dalle de 460 m où un champ de hauteurs
// (`champ`, une image répétée, cuite une fois par tranches) dit jusqu'où montent les moutons. Bosses qui se cachent les
// unes les autres, creux, trouées sur le sol, ombre portée vers le soleil. Moins cher que l'ancien plan, qui calculait
// soixante hachages par pixel : ici une douzaine de lectures d'image.
import * as THREE from 'three';

export const EPAISSEUR = 230; // demi-épaisseur de la couche (m)
const N = 256, TUILE = 9000;

/** champ de hauteurs 0..1 qui se répète : boules serrées les unes contre les autres (chou-fleur), à trois échelles */
export function* cuireChamp(n = N) {
  const h = (x, y, s) => { let q = Math.imul(x, 1597334673) ^ Math.imul(y, 3812015801 | 0) ^ Math.imul(s, 958282613); q = Math.imul(q ^ (q >>> 15), 2246822519 | 0); q ^= q >>> 13; return (q >>> 0) / 4294967296; };
  const boule = (u, v, c, s) => { // 1 au centre de la boule la plus proche, 0 entre elles
    const x = u * c, y = v * c, i = Math.floor(x), j = Math.floor(y); let d = 9;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const ci = (((i + a) % c) + c) % c, cj = (((j + b) % c) + c) % c, dx = i + a + h(ci, cj, s) - x, dy = j + b + h(ci, cj, s + 7) - y, r = 0.75 + 0.5 * h(ci, cj, s + 13); d = Math.min(d, (dx * dx + dy * dy) / r); }
    return Math.max(0, 1 - d);
  };
  const vague = (u, v, c, s) => { const x = u * c, y = v * c, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), p = (k, l) => h((i + k) % c, (j + l) % c, s); return (p(0, 0) * (1 - a) + p(1, 0) * a) * (1 - b) + (p(0, 1) * (1 - a) + p(1, 1) * a) * b; };
  const px = new Uint8Array(n * n * 4), brut = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = i / n, v = j / n, k = (j * n + i) * 4, w = vague(u, v, 3, 41) * 0.62 + vague(u, v, 7, 43) * 0.38;
      const a = Math.sqrt(boule(u, v, 7, 1)) * 0.5 + Math.sqrt(boule(u, v, 15, 2)) * 0.3 + boule(u, v, 33, 3) * 0.2;
      brut[j * n + i] = a * (0.45 + 0.8 * w); // moutons, plus hauts par régions
      px[k + 1] = 255 * (boule(u, v, 11, 5) * 0.6 + boule(u, v, 27, 6) * 0.4); // bourgeons (relus plus serré)
      px[k + 2] = 255 * w; px[k + 3] = 255;
    }
    if (j % 8 === 7) yield;
  }
  // étalé : chaque hauteur aussi fréquente que les autres (une couverture de 60 % couvre 60 % du ciel)
  const tri = Float32Array.from(brut).sort(); yield;
  for (let i = 0; i < brut.length; i++) { let a = 0, b = tri.length - 1; while (a < b) { const m = (a + b) >> 1; if (tri[m] < brut[i]) a = m + 1; else b = m; } px[i * 4] = (255 * a) / tri.length; }
  return px;
}

export function creerMer() {
  const vide = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); vide.needsUpdate = true;
  const U = { uR: { value: 62000 }, uDec: { value: new THREE.Vector2() }, uP: { value: new THREE.Vector3() }, uT: { value: 0 }, uA: { value: 0 }, uDans: { value: 0 }, uGris: { value: new THREE.Color(0.6, 0.64, 0.68) }, uC: { value: 1 }, uSoleil: { value: new THREE.Vector3(0, 1, 0) }, uLum: { value: new THREE.Color(1, 1, 1) }, uOmbre: { value: new THREE.Color(0.6, 0.66, 0.78) }, uLoin: { value: new THREE.Color(0.8, 0.85, 0.9) }, uCh: { value: vide }, uY: { value: 0 } };
  const m = new THREE.Mesh(new THREE.CircleGeometry(62000, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60, // (à 30 km la profondeur ne distingue plus 500 m : l'eau d'en bas passait devant)
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */`
      varying vec3 vW; uniform vec3 uP, uSoleil, uLum, uOmbre, uLoin; uniform vec3 uGris; uniform float uT, uA, uC, uY, uR, uDans; uniform vec2 uDec; uniform sampler2D uCh;
      const float E = ${EPAISSEUR.toFixed(1)};
      // sommet des nuages (0..1) à la verticale d'un point ; lod = flou selon la distance
      float som(vec2 p, float lod) { p += uDec + vec2(uT * 9.0, uT * 2.0); return textureLod(uCh, p / ${TUILE.toFixed(1)}, lod).r * 0.82 + textureLod(uCh, vec2(p.y, -p.x) / 2150.0 + 0.37, lod + 2.0).g * 0.18; }
      void main() {
        vec3 d = normalize(vW - uP); float loin = distance(vW, uP), haut = sign(uP.y - uY); // 1 : vu d'en haut
        // la dalle : on y entre par le disque, on en sort de l'autre côté (borné : en rasant, elle n'en finit pas)
        float L = min(2.0 * E / max(abs(d.y), 0.02), 7000.0), lod = clamp(log2(max(loin, 1.0) / 9000.0) + 0.6, 0.0, 6.0);
        float seuil = (1.0 - uC) * 0.95, bruit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        const int NP = 12; float pas = L / float(NP), a = 0.0, h = 0.0, hm = 0.0, ht = 0.0; vec3 q = vW;
        for (int i = 0; i < NP; i++) {
          vec3 p = vW + d * (float(i) + bruit) * pas; float s = som(p.xz, lod), y = (p.y - uY) / (2.0 * E) + 0.5; // y : 0 dessous, 1 dessus
          float corps = (s - seuil) / (1.0 - seuil), dens = clamp((0.16 + 0.84 * corps - y) * 5.0, 0.0, 1.0) * smoothstep(0.0, 0.14, corps + 0.05 * uC);
          float da = (1.0 - a) * (1.0 - exp(-dens * pas * 0.012)); a += da; hm += da * y; ht += da * s; q += (p - vW) * da; if (a > 0.97) break;
        }
        // très loin et en rasant : la nappe est pleine
        float plein = max(smoothstep(9000.0, 26000.0, loin), smoothstep(0.07, 0.025, abs(d.y))) * smoothstep(0.35, 0.7, uC), dedans = smoothstep(0.05, 0.4, uDans); // dans la couche : gris partout, plus de trouée au-dessus de soi
        plein = max(plein, dedans); a = max(a, plein * 0.98);
        if (a < 0.01) discard;
        hm /= max(a, 0.01); ht /= max(a, 0.01); if (plein > 0.0) { hm = mix(hm, 0.55 + 0.4 * (ht - 0.5), plein * 0.7); }
        // lumière : ce qui dépasse vers le soleil fait de l'ombre ; les creux s'assombrissent
        vec2 so = normalize(uSoleil.xz + 1e-4); float s1 = som(q.xz + so * 170.0, lod), s2 = som(q.xz + so * 520.0, lod), pente = (ht - s1) * 2.0 + (ht - s2) * 1.1;
        float l = clamp(0.44 + pente * (1.35 - 0.5 * uSoleil.y), 0.0, 1.0) * mix(0.15, 1.0, smoothstep(0.05, 0.9, hm)); if (haut < 0.0) l *= 0.35;
        vec3 c = mix(uOmbre * (0.55 + 0.45 * smoothstep(0.05, 0.6, hm)), uLum, l);
        c += uLum * 0.16 * pow(max(dot(d, uSoleil), 0.0), 6.0) * (1.0 - l); // liseré à contre-jour
        c = mix(c, uLoin, 1.0 - exp(-loin * loin / (2.0 * 21000.0 * 21000.0)));
        c = mix(c, uGris, dedans * 0.9);
        gl_FragColor = vec4(c, a * uA * (1.0 - smoothstep(uR * 0.84, uR * 0.99, length(vW.xz - uP.xz))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.name = 'mer-de-nuages'; m.visible = false; m.frustumCulled = false; m.renderOrder = 3; Object.assign(m.userData, { noCull: true, noTile: true, noShadow: true, noSeason: true });
  let four = null;
  return { mesh: m, U,
    /** une tranche de cuisson par image ; vrai quand le champ est prêt */
    cuire(renderer) {
      if (four === true) return true; four ??= cuireChamp(); const r = four.next(); if (!r.done) return false;
      const t = new THREE.DataTexture(r.value, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; renderer.initTexture(t); U.uCh.value = t; four = true; return true;
    },
    /** jusqu'où va la mer (m) : plus loin quand de vraies montagnes en sortent */
    rayon(r) { if (U.uR.value !== r) { U.uR.value = r; m.scale.set(r / 62000, 1, r / 62000); } },
    /** le disque se tient sur la face de la dalle par où entre le regard */
    poser(p, y) { U.uP.value.copy(p); U.uY.value = y; m.position.set(p.x, p.y > y ? Math.min(y + EPAISSEUR, p.y - 40) : Math.max(y - EPAISSEUR, p.y + 40), p.z); }, // (40 m : à 1,5 m de l'œil le plan proche de la caméra le coupait au-dessus de 14° — une bande grise en travers du ciel)
  };
}

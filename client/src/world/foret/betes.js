// LES BÊTES DU VAL : l'Oreille-de-lune (raie-lapin qui soigne) et le Veilleur (trois têtes, un seul pacte).
// Modèles du prototype V12 (PR #163), remis en forme depuis sa version compilée ; à relire si la source arrive.
import * as THREE from 'three';

const { sin, cos, PI } = Math, TAU = 2 * PI;
export function creerBetes(parent, { eclairer, halo }) {
  var boule = new THREE.SphereGeometry(1, 14, 10),
    pointe = new THREE.ConeGeometry(1, 1, 10),
    matieres = new Map();
  function groupe(i, e = 0, t = 0, n = 0) {
    let s = new THREE.Group();
    return (i.add(s), s.position.set(e, t, n), s);
  }
  function piece(i, e, t, n, s, r, o, a, l = boule, c = false) {
    let h = e + ":" + c;
    matieres.has(h) || matieres.set(h, c ? new THREE.MeshBasicMaterial({ color: e }) : eclairer(new THREE.MeshLambertMaterial({ color: e }), "bete"));
    let u = new THREE.Mesh(l, matieres.get(h));
    return (u.scale.set(r, o, a), u.position.set(t, n, s), i.add(u), u);
  }
  function fuseau(i, e, t, n, s = 1, r = 0, o = false) {
    let a = new THREE.CatmullRomCurve3(t.map((d) => new THREE.Vector3(...d))),
      l = 24,
      c = 10,
      h = new THREE.TubeGeometry(a, l, 1, c, false),
      u = h.attributes.position;
    for (let d = 0; d <= l; d++) {
      let p = a.getPointAt(d / l),
        g = (d / l) * (n.length - 1),
        _ = Math.min(n.length - 2, Math.floor(g)),
        m = (n[_] + (n[_ + 1] - n[_]) * (g - _)) * (d % 2 ? 1 - r : 1);
      for (let f = 0; f <= c; f++) {
        let T = d * (c + 1) + f;
        u.setXYZ(T, p.x + (u.getX(T) - p.x) * m, p.y + (u.getY(T) - p.y) * m, p.z + (u.getZ(T) - p.z) * m * s);
      }
    }
    return (h.computeVertexNormals(), piece(i, e, 0, 0, 0, 1, 1, 1, h, o));
  }
  var matPelage = eclairer(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), "pelage"),
    matEclat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    formes = new Map();
  function regrouper(i, e) {
    let t = i.children.slice();
    t.forEach((n, s) => {
      n.isGroup && !n.userData.oeil && regrouper(n, e + "." + s);
    });
    for (let [n, s] of [
      [false, matPelage],
      [true, matEclat],
    ]) {
      let r = t.filter((a) => a.isMesh && !a.userData.membrane && !a.material.transparent && !!a.material.isMeshBasicMaterial === n);
      if (r.length < 2) continue;
      let o = e + ":" + n;
      if (!formes.has(o)) {
        let a = [],
          l = [],
          c = [],
          h = [];
        for (let d of r) {
          d.updateMatrix();
          let p = d.geometry.clone().applyMatrix4(d.matrix),
            g = a.length / 3;
          (a.push(...p.attributes.position.array), c.push(...p.attributes.normal.array));
          for (let _ = 0; _ < p.attributes.position.count; _++) l.push(...d.material.color.toArray());
          if (p.index) for (let _ of p.index.array) h.push(_ + g);
          else for (let _ = 0; _ < p.attributes.position.count; _++) h.push(g + _);
          p.dispose();
        }
        let u = new THREE.BufferGeometry();
        for (let [d, p] of [
          ["position", a],
          ["normal", c],
          ["color", l],
        ])
          u.setAttribute(d, new THREE.Float32BufferAttribute(p, 3));
        (u.setIndex(h), formes.set(o, u));
      }
      (i.remove(...r), i.add(new THREE.Mesh(formes.get(o), s)));
    }
  }
  function creerOeil(i, e, t) {
    let n = i.douce,
      s = groupe(e, t * (n ? 0.267 : 0.236), n ? 0.055 : 0.04, n ? 0.413 : 0.381);
    ((s.userData.oeil = true),
      i.yeux.push(s),
      n
        ? (piece(s, 6553572, 0, 0, 0, 0.138, 0.169, 0.069, boule, true),
          piece(s, 1185330, 0, 0.006, 0.02, 0.128, 0.15, 0.079),
          piece(s, 16777215, -0.044, 0.063, 0.092, 0.044, 0.045, 0.02, boule, true),
          piece(s, 10092529, 0.05, -0.067, 0.09, 0.019, 0.019, 0.013, boule, true))
        : ((s.rotation.z = t * 0.33), piece(s, 16744991, 0, 0, 0, 0.135, 0.071, 0.062, boule, true), piece(s, 1445154, 0, 0, 0.056, 0.021, 0.066, 0.025)));
  }
  function mantille(i) {
    let { tete: e, corps: t, queue: n } = i,
      s = 0x235671,
      r = 0xb3e6dc,
      o = 0x83ffec;
    e.position.set(0, 0.61, 0.8);
    n.position.z = -0.87;
    fuseau(
      t,
      s,
      [
        [0, 0.03, -1],
        [0, 0.02, -0.64],
        [0, 0, -0.12],
        [0, 0.05, 0.38],
        [0, 0.34, 0.65],
        [0, 0.61, 0.78],
      ],
      [0.015, 0.32, 0.29, 0.39, 0.23, 0.19],
    );
    piece(t, r, 0, -0.09, 0.39, 0.304, 0.294, 0.36);
    piece(e, s, 0, 0, 0, 0.49, 0.43, 0.424);
    piece(e, r, 0, -0.126, 0.15, 0.424, 0.29, 0.299);
    piece(e, 0x293950, 0, -0.137, 0.448, 0.04, 0.025, 0.02);
    piece(e, o, 0, 0.223, 0.37, 0.042, 0.098, 0.03, new THREE.OctahedronGeometry(), true);
    for (let a of [-1, 1]) {
      creerOeil(i, e, a);
      let eye = i.yeux.at(-1);
      eye.position.set(a * 0.211, 0.012, 0.347);
      eye.rotation.y = a * 0.38;
      eye.scale.set(0.9, 0.89, 0.92);
      let l = groupe(e, a * 0.242, 0.206, -0.07);
      i.oreilles.push(l);
      fuseau(
        l,
        s,
        [
          [0, 0, 0],
          [a * 0.14, 0.26, -0.04],
          [a * 0.32, 0.56, -0.17],
          [a * 0.58, 0.86, -0.43],
        ],
        [0.092, 0.193, 0.147, 0.002],
        0.49,
      );
      fuseau(
        l,
        0xa693eb,
        [
          [0, 0, 0.05],
          [a * 0.14, 0.26, 0.057],
          [a * 0.32, 0.56, -0.095],
          [a * 0.55, 0.84, -0.4],
        ],
        [0.01, 0.14, 0.098, 0.002],
        0.32,
      );
      fuseau(
        l,
        o,
        [
          [a * 0.07, 0.15, 0.111],
          [a * 0.24, 0.44, 0.015],
          [a * 0.4, 0.66, -0.16],
          [a * 0.58, 0.86, -0.43],
        ],
        [0.019, 0.014, 0.009, 0.002],
        1,
        0,
        true,
      );
      for (let j = 0; j < 3; j++) piece(e, o, a * (0.235 + j * 0.06), -0.146 + j * 0.029, 0.392 - 0.05 * j, 0.019, 0.016, 0.018, boule, true);
      fuseau(
        e,
        o,
        [
          [a * 0.12, 0.34, 0],
          [a * 0.15, 0.54, -0.055],
          [a * 0.094, 0.68, -0.093],
          [a * 0.18, 0.825, -0.14],
        ],
        [0.034, 0.024, 0.016, 0.002],
        1,
        0,
        true,
      );
      fuseau(
        e,
        o,
        [
          [a * 0.137, 0.55, -0.055],
          [a * 0.233, 0.621, -0.09],
          [a * 0.26, 0.706, -0.12],
        ],
        [0.019, 0.012, 0.001],
        1,
        0,
        true,
      );
      let c = groupe(t, 0.268 * a, 0.035, 0.092);
      i.nageoires.push(c);
      let h = [],
        u = [],
        d = [];
      for (let _ = 0; _ <= 14; _++) {
        let m = _ / 14;
        for (let f = 0; f <= 8; f++) {
          let T = f / 8;
          if (
            (h.push(a * (1.34 * m + 0.12 * sin(T * PI) * sin(m * PI)), 0.55 * m * m - 0.17 * sin(PI * m) + 0.18 * sin(T * PI) * (1 - m), 0.5 - 1.42 * T * (1 - m) ** 1.5 - 0.96 * m),
            d.push(
              ...new THREE.Color(2376563)
                .lerp(new THREE.Color(5566684), m * 0.88)
                .lerp(new THREE.Color(11305692), T * 0.57)
                .toArray(),
            ),
            _ && f)
          ) {
            let b = _ * 9 + f;
            u.push(b - 10, b - 1, b, b - 10, b, b - 9);
          }
        }
      }
      let p = new THREE.BufferGeometry();
      (p.setIndex(u), p.setAttribute("position", new THREE.Float32BufferAttribute(h, 3)), p.setAttribute("color", new THREE.Float32BufferAttribute(d, 3)), p.computeVertexNormals());
      let g = new THREE.Mesh(p, matPelage);
      ((g.userData.membrane = true),
        c.add(g),
        fuseau(
          c,
          o,
          [
            [0, 0, 0.5],
            [a * 0.55, -0.07, 0.11],
            [a * 0.98, 0.155, -0.19],
            [a * 1.34, 0.55, -0.46],
          ],
          [0.05, 0.045, 0.031, 0.009],
          1,
          0,
          true,
        ));
      for (let _ = 0; _ < 7; _++) {
        let m = 0.2 + _ * 0.11;
        piece(c, o, a * 1.34 * m, 0.55 * m * m - 0.17 * sin(PI * m) - 0.062, 0.5 - 0.96 * m - 0.024, 0.04, 0.027, 0.025, boule, true);
      }
    }
    fuseau(
      n,
      s,
      [
        [0, 0, 0],
        [0, 0.17, -0.55],
        [0, 0.08, -1.23],
        [0, 0.36, -1.79],
      ],
      [0.104, 0.06, 0.035, 0.015],
    );
    for (let k of [-1, 1])
      fuseau(
        n,
        o,
        [
          [0, 0.08, -1.23],
          [k * 0.09, 0.26, -1.62],
          [k * 0.19, 0.61, -1.97],
          [k * 0.16, 0.71, -2.24],
        ],
        [0.018, 0.075, 0.042, 0.001],
        0.44,
        0,
        true,
      );
  }
  function tricorne(i) {
    let { corps: e, tete: t, queue: n } = i,
      s = 3220799,
      r = 5259616,
      o = 15516561,
      a = 2168879;
    (piece(e, s, 0, 0, 0, 0.67, 0.61, 1.31), piece(e, r, 0, 0.12, 0.58, 0.82, 0.67, 0.77));
    for (let l = 0; l < 6; l++) {
      let c = 0.22 - l * 0.113,
        h = 1.27 - 0.015 * l * l;
      for (let u of [-1, 1]) {
        let d = piece(e, l % 2 ? 6574710 : 4798047, u * (0.29 - l * 0.023), c, h, 0.362 - l * 0.028, 0.115, 0.086);
        ((d.rotation.z = u * 0.32), (d.rotation.y = u * 0.44));
      }
      piece(e, 13076818, 0, c - 0.06, h + 0.146, 0.045, 0.072, 0.022, new THREE.OctahedronGeometry());
    }
    for (let l = 0; l < 8; l++) piece(e, a, 0, 0.55 - 0.01 * l * l, 0.2 - l * 0.17, 0.35, 0.47, 0.29, pointe).rotation.x = -0.96;
    for (let l of [0, -1, 1]) {
      let c = l === 0,
        h = groupe(e, 0, 0.08, 0.55),
        u = c ? t : groupe(h, l * 1.22, 0.54, 0.42);
      (c && (h.add(t), t.position.set(0, 0.82, 0.87)), u.scale.setScalar(c ? 1.06 : 0.79));
      let d = u.position.toArray();
      fuseau(h, s, [[l * 0.34, -0.1, -0.28], [l * 0.69, 0.03, -0.05], [l * 1.12, c ? 0.56 : 0.19, 0.08], d], [0.39, 0.387, 0.28, 0.31], 1, 0.12);
      let p = groupe(u, 0, -0.33, 0.75);
      (i.cous.push({ cou: h, crane: u, langue: p, s: l }),
        piece(u, s, 0, 0.022, 0, 0.467, 0.477, 0.44),
        (piece(u, r, 0, -0.075, 0.353, 0.265, 0.255, 0.47).rotation.x = 0.38),
        piece(u, 1773600, 0, -0.191, 0.704, 0.237, 0.117, 0.172),
        piece(u, 2100507, 0, -0.31, 0.448, 0.243, 0.097, 0.33),
        piece(u, s, 0, -0.395, 0.432, 0.225, 0.082, 0.32));
      for (let g of [-1, 1]) {
        (creerOeil(i, u, g),
          (piece(u, a, g * 0.26, 0.192, 0.332, 0.233, 0.066, 0.094).rotation.z = g * 0.38),
          piece(u, 526355, g * 0.105, -0.161, 0.847, 0.045, 0.029, 0.019),
          (piece(u, o, g * 0.178, -0.352, 0.686, 0.054, 0.25, 0.052, pointe).rotation.x = PI),
          (piece(u, s, g * 0.462, 0.097, -0.02, 0.27, 0.078, 0.099).rotation.z = g * 0.28));
        let _ = c ? 0.93 : 0.72;
        fuseau(
          u,
          o,
          [
            [g * 0.215, 0.265, 0],
            [g * 0.49, 0.56, -0.11],
            [g * 0.57, _, -0.42],
            [g * 0.36, _ + 0.13, -0.66],
            [g * 0.22, _ + 0.055, -0.73],
          ],
          [0.167, 0.14, 0.104, 0.057, 0.003],
          1,
          0.18,
        );
        for (let m = 0; m < 4; m++) piece(u, r, g * (0.368 - 0.028 * m), -0.058 - m * 0.082, 0.118, 0.123, 0.234, 0.164, pointe).rotation.z = g * 2.7;
        fuseau(
          p,
          14558791,
          [
            [0, 0, 0],
            [0, -0.064, 0.19],
            [g * 0.099, -0.117, 0.52],
          ],
          [0.027, 0.018, 0.002],
          1,
          0,
          true,
        );
      }
      for (let g = -1; g <= 1; g++) piece(u, a, g * 0.063, -0.52, 0.32, 0.096, 0.46 - 0.09 * Math.abs(g), 0.105, pointe).rotation.x = PI + 0.29;
      for (let g = 0; g < 3; g++) piece(u, 13732946, 0, 0.365 - g * 0.111, 0.32 + g * 0.065, 0.08 - g * 0.014, 0.094, 0.035, new THREE.OctahedronGeometry());
    }
    fuseau(
      n,
      r,
      [
        [0, 0, 0],
        [0.12, 0.01, -0.5],
        [-0.36, 0.45, -1.17],
        [-0.2, 1.04, -1.48],
        [0.54, 1.36, -1.26],
      ],
      [0.25, 0.182, 0.118, 0.078, 0.005],
      1,
      0.14,
    );
  }
  /** une bête : douce = Oreille-de-lune, sinon Veilleur. Position et pose données par jeu.js (`poser`). */
  function creer(x, z, douce) {
    const racine = groupe(parent, x, 0, z), corps = groupe(racine, 0, 1.04, 0), tete = groupe(corps, 0, 0.39, 0.642), queue = groupe(corps, 0, 0.1, -0.82);
    const b = { racine, corps, tete, queue, pattes: [], yeux: [], oreilles: [], nageoires: [], cous: [], douce, x, z, y: 0, cap: 0, depart: [x, z], etat: 'veille', chrono: 0, phase: (Math.abs(x * 7.3 + z * 3.1) % 1) * TAU, lie: false, vitesse: 0 };
    racine.scale.setScalar(douce ? 0.83 : 1.13); if (douce) mantille(b); else tricorne(b);
    for (const c of [-1, 1]) for (const h of [-1, 1]) {
      const u = groupe(corps, c * (douce ? 0.195 : 0.44), 0, h * 0.57); b.pattes.push(u);
      if (douce) { fuseau(u, 0x235671, [[0, 0, 0], [0, -0.32, 0.08 * h], [0, -0.56, -0.08], [0, -0.85, 0.018]], [0.124, 0.092, 0.057, 0.032]); piece(u, 0xb3e6dc, 0, -0.846, 0.044, 0.058, 0.094, 0.084); } else {
        piece(u, 0x382942, 0, -0.24, 0, 0.229, 0.47, 0.27).rotation.x = -h * 0.3; piece(u, 0x614d59, 0, -0.687, 0.035, 0.136, 0.368, 0.151).rotation.x = 0.22; for (const d of [-1, 1]) piece(u, 0x181725, d * 0.082, -0.951, 0.111, 0.092, 0.143, 0.208);
      }
    }
    regrouper(racine, douce ? 'm' : 'v');
    const ombre = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.8).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x041419, map: halo, transparent: true, depthWrite: false, opacity: 0.82 })); ombre.position.y = 0.045; racine.add(ombre); b.ombre = ombre;
    racine.traverse((o) => { o.userData.noCull = true; if (o.isMesh && o !== ombre && !o.material.isMeshBasicMaterial) o.castShadow = true; });
    b.irisDe = (hex) => { for (const o of b.yeux) { const m = o.children[0]; m.material = m.material.clone(); m.material.color.setHex(hex); } };
    return b;
  }
  /** pose d'une image : t secondes, v vitesse (m/s) ; `selle` = quelqu'un la monte */
  function poser(b, t, dt, v, selle = false) {
    const { racine, corps, tete, queue, pattes, yeux, oreilles, douce } = b, joie = douce && b.etat === 'accueil', charge = b.etat === 'charge';
    // l'allure est LISSÉE : ni départ ni arrêt d'un coup, l'amplitude et la cadence suivent la vitesse
    b.allure = (b.allure ?? 0) + (Math.abs(v) - (b.allure ?? 0)) * Math.min(1, dt * 6); const A = b.allure, amp = Math.min(1, A / (douce ? 2.5 : 5)); b.phase += dt * (1.7 + amp * (douce ? 7 : 5) + A * 0.55); const k = b.phase, vol = !!b.enVol;
    racine.position.set(b.x, b.y, b.z); racine.rotation.y = b.cap;
    corps.position.y = douce ? 0.95 + 0.035 * amp * sin(2 * k) + 0.018 * (1 - amp) * sin(3 * t) + (joie ? 0.16 * Math.max(0, sin(7 * t)) : 0) : 1.04 + (vol ? 0.026 * sin(k) : 0.05 * amp * sin(2 * k) + 0.026 * (1 - amp) * sin(k));
    corps.rotation.x = (b.tangage ?? 0) + (vol ? 0 : (douce ? 0.05 : 0.045) * amp * sin(k + 0.6)); b.ombre.visible = !vol;
    if (douce) {
      tete.rotation.z = joie ? 0.25 * sin(t * 2.6) : 0.04 * sin(k); tete.rotation.x = (joie ? -0.19 : 0.02) + 0.05 * cos(k);
      oreilles.forEach((o, j) => { o.rotation.z = (j ? 1 : -1) * (-0.32 + 0.115 * sin(k + j) + (joie ? 0.14 * cos(t * 10 + j) : 0)); });
      b.nageoires.forEach((o, j) => { o.rotation.z = (j ? 1 : -1) * (0.18 + 0.34 * sin(t * (joie ? 6 : v ? 4.6 : 3.2))); });
    } else for (const { cou, crane, langue, s } of b.cous) {
      cou.rotation.x = (selle ? 0.6 : charge ? 0.34 : 0) + 0.07 * sin(2 * t + s * 2); cou.rotation.z = 0.078 * sin(2.6 * t + s);
      crane.rotation.y = -0.29 * s + 0.12 * sin(t * 2 + s); crane.rotation.x = (selle ? -0.32 : charge ? -0.28 : 0.18) + 0.067 * cos(k + s); langue.scale.setScalar(0.02 + 0.98 * Math.pow(Math.max(0, sin(t * 4 + s * 2)), 2));
    }
    queue.rotation.y = douce ? 0.33 * sin(t * (joie ? 3.5 : 1.9) + b.depart[0]) : 0.45 * sin(t * 5);
    yeux.forEach((o, i) => { o.scale.y = (t + b.depart[0] + 900 + Math.floor(i / 2) * 0.37) % 4 < 0.12 ? 0.09 : 1; });
    pattes.forEach((p, j) => { const g = amp * (douce ? 0.62 : 0.56) * sin(k + [0, 2.7, 0.45, 3.15][j]) + (douce ? 0.03 * (1 - amp) * sin(t * 2 + j) : 0); p.rotation.x += ((vol ? (j % 2 ? -0.7 : 0.8) : g) - p.rotation.x) * Math.min(1, dt * 22); });
  }
  // raies qui tournent au-dessus du torrent
  const raies = []; const voile = new THREE.BufferGeometry(); voile.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.54, 1.86, 0.18, -0.56, 0.74, -0.08, -0.42, 0, 0, 0.54, 0.74, -0.08, -0.42, 0, 0, -0.52], 3)); voile.computeVertexNormals();
  const matVoile = eclairer(new THREE.MeshLambertMaterial({ color: 0x395d72, side: THREE.DoubleSide }), 'bete');
  function volRaies(t, x0, z0, n = 6) {
    while (raies.length < n) { const g = groupe(parent), ailes = []; piece(g, 0x233349, 0, 0, 0, 0.24, 0.14, 0.86); piece(g, 0x336778, 0, 0, -0.94, 0.054, 0.051, 0.77); for (const s of [-1, 1]) { const a = new THREE.Mesh(voile, matVoile); a.scale.x = s; g.add(a); ailes.push(a); piece(g, 0xa0faff, 0.14 * s, 0.02, 0.57, 0.047, 0.045, 0.051, boule, true); } g.traverse((o) => { o.userData.noCull = true; }); raies.push({ g, ailes }); }
    raies.forEach(({ g, ailes }, i) => { const a = t * 0.22 + i * 1.19; g.position.set(x0 + sin(a) * 19, 11 + sin(t * 0.72 + i) * 2 + i * 0.9, z0 + cos(a) * 12); g.rotation.y = Math.atan2(19 * cos(a), -12 * sin(a)); ailes[0].rotation.z = 0.5 * sin(t * 3 + i); ailes[1].rotation.z = -ailes[0].rotation.z; });
  }
  return { creer, poser, volRaies, piece, groupe, fuseau, regrouper, boule, pointe };
}

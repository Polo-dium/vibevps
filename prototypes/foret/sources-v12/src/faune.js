// Modèles et animations des animaux. La logique de charge est dans joueur et mission.
var boule = new T.SphereGeometry(1, 14, 10);
var pointe = new T.ConeGeometry(1, 1, 10);
var matieres = new Map();
function groupe(parent, x = 0, y = 0, z = 0) {
  const o = new T.Group();
  parent.add(o);
  o.position.set(x, y, z);
  return o;
}
function piece(parent, col, x, y, z, a, b, c, forme = boule, lumiere = false) {
  const cle = col + ":" + lumiere;
  if (!matieres.has(cle))
    matieres.set(
      cle,
      lumiere
        ? new T.MeshBasicMaterial({
            color: col,
          })
        : new T.MeshStandardMaterial({
            color: col,
            roughness: 0.72,
          }),
    );
  const o = new T.Mesh(forme, matieres.get(cle));
  o.scale.set(a, b, c);
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
var faune = [];
// Chaque pièce courbe suit un axe souple dont le rayon varie de la racine à la pointe.
function fuseau(
  parent,
  col,
  points,
  rayons,
  aplati = 1,
  stries = 0,
  lum = false,
) {
  const axe = new T.CatmullRomCurve3(points.map((p) => new V(...p))),
    n = 24,
    m = 10;
  const forme = new T.TubeGeometry(axe, n, 1, m, false),
    pos = forme.attributes.position;
  for (let i = 0; i <= n; i++) {
    const centre = axe.getPointAt(i / n),
      u = (i / n) * (rayons.length - 1),
      k = Math.min(rayons.length - 2, Math.floor(u));
    const r =
      (rayons[k] + (rayons[k + 1] - rayons[k]) * (u - k)) *
      (i % 2 ? 1 - stries : 1);
    for (let j = 0; j <= m; j++) {
      const h = i * (m + 1) + j;
      pos.setXYZ(
        h,
        centre.x + (pos.getX(h) - centre.x) * r,
        centre.y + (pos.getY(h) - centre.y) * r,
        centre.z + (pos.getZ(h) - centre.z) * r * aplati,
      );
    }
  }
  forme.computeVertexNormals();
  return piece(parent, col, 0, 0, 0, 1, 1, 1, forme, lum);
}
// Regrouper les décors rigides de chaque articulation, sans figer les yeux ni la mâchoire.
var matPelage = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.72,
  side: T.DoubleSide,
});
var matEclat = new T.MeshBasicMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});
var formesAnimales = new Map();
function regrouper(noeud, cle) {
  const enfants = noeud.children.slice();
  enfants.forEach((f, i) => {
    if (f.isGroup && !f.userData.oeil) regrouper(f, cle + "." + i);
  });
  for (const [lum, mat] of [
    [false, matPelage],
    [true, matEclat],
  ]) {
    const bloc = enfants.filter(
      (f) =>
        f.isMesh &&
        !f.userData.membrane &&
        !f.material.transparent &&
        !!f.material.isMeshBasicMaterial === lum,
    );
    if (bloc.length < 2) continue;
    const id = cle + ":" + lum;
    if (!formesAnimales.has(id)) {
      const positions = [],
        couleurs = [],
        normales = [],
        indices = [];
      for (const f of bloc) {
        f.updateMatrix();
        const g = f.geometry.clone().applyMatrix4(f.matrix),
          debut = positions.length / 3;
        positions.push(...g.attributes.position.array);
        normales.push(...g.attributes.normal.array);
        for (let i = 0; i < g.attributes.position.count; i++)
          couleurs.push(...f.material.color.toArray());
        if (g.index) for (const e of g.index.array) indices.push(e + debut);
        else
          for (let j = 0; j < g.attributes.position.count; j++)
            indices.push(debut + j);
        g.dispose();
      }
      const g = new T.BufferGeometry();
      for (const [nom, valeurs] of [
        ["position", positions],
        ["normal", normales],
        ["color", couleurs],
      ])
        g.setAttribute(nom, new T.Float32BufferAttribute(valeurs, 3));
      g.setIndex(indices);
      formesAnimales.set(id, g);
    }
    noeud.remove(...bloc);
    noeud.add(new T.Mesh(formesAnimales.get(id), mat));
  }
}
function creerOeil(b, tete, s) {
  const gentil = b.douce;
  const o = groupe(
    tete,
    s * (gentil ? 0.267 : 0.236),
    gentil ? 0.055 : 0.04,
    gentil ? 0.413 : 0.381,
  );
  o.userData.oeil = true;
  b.yeux.push(o);
  if (gentil) {
    piece(o, 0x63ffe4, 0, 0, 0, 0.138, 0.169, 0.069, boule, true);
    piece(o, 0x121632, 0, 0.006, 0.02, 0.128, 0.15, 0.079);
    piece(o, 0xffffff, -0.044, 0.063, 0.092, 0.044, 0.045, 0.02, boule, true);
    piece(o, 0x99fff1, 0.05, -0.067, 0.09, 0.019, 0.019, 0.013, boule, true);
  } else {
    o.rotation.z = s * 0.33;
    piece(o, 0xff821f, 0, 0, 0, 0.135, 0.071, 0.062, boule, true);
    piece(o, 0x160d22, 0, 0, 0.056, 0.021, 0.066, 0.025);
  }
}
function mantille(animal) {
  let { tete: e, corps: valeur40, queue: n } = animal,
    s = 0x235671,
    r = 0xb3e6dc,
    o = 0x83ffec;
  e.position.set(0, 0.61, 0.8);
  n.position.z = -0.87;
  fuseau(
    valeur40,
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
  piece(valeur40, r, 0, -0.09, 0.39, 0.304, 0.294, 0.36);
  piece(e, s, 0, 0, 0, 0.49, 0.43, 0.424);
  piece(e, r, 0, -0.126, 0.15, 0.424, 0.29, 0.299);
  piece(e, 0x293950, 0, -0.137, 0.448, 0.04, 0.025, 0.02);
  piece(
    e,
    o,
    0,
    0.223,
    0.37,
    0.042,
    0.098,
    0.03,
    new T.OctahedronGeometry(),
    true,
  );
  for (let a of [-1, 1]) {
    creerOeil(animal, e, a);
    let eye = animal.yeux.at(-1);
    eye.position.set(a * 0.211, 0.012, 0.347);
    eye.rotation.y = a * 0.38;
    eye.scale.set(0.9, 0.89, 0.92);
    let l = groupe(e, a * 0.242, 0.206, -0.07);
    animal.oreilles.push(l);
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
    for (let j = 0; j < 3; j++)
      piece(
        e,
        o,
        a * (0.235 + j * 0.06),
        -0.146 + j * 0.029,
        0.392 - 0.05 * j,
        0.019,
        0.016,
        0.018,
        boule,
        true,
      );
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
    let c = groupe(valeur40, 0.268 * a, 0.035, 0.092);
    animal.nageoires.push(c);
    let h = [],
      u = [],
      d = [];
    for (let _ = 0; _ <= 14; _++) {
      let m = _ / 14;
      for (let f = 0; f <= 8; f++) {
        let T = f / 8;
        h.push(
          a * (1.34 * m + 0.12 * sin(T * PI) * sin(m * PI)),
          0.55 * m * m - 0.17 * sin(PI * m) + 0.18 * sin(T * PI) * (1 - m),
          0.5 - 1.42 * T * (1 - m) ** 1.5 - 0.96 * m,
        );
        d.push(
          ...new C(2376563)
            .lerp(new C(5566684), m * 0.88)
            .lerp(new C(11305692), T * 0.57)
            .toArray(),
        );
        if (_ && f) {
          let b = _ * 9 + f;
          u.push(b - 10, b - 1, b, b - 10, b, b - 9);
        }
      }
    }
    let p = new T.BufferGeometry();
    p.setIndex(u);
    p.setAttribute("position", new T.Float32BufferAttribute(h, 3));
    p.setAttribute("color", new T.Float32BufferAttribute(d, 3));
    p.computeVertexNormals();
    let g = new T.Mesh(p, matPelage);
    g.userData.membrane = true;
    c.add(g);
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
    );
    for (let _ = 0; _ < 7; _++) {
      let m = 0.2 + _ * 0.11;
      piece(
        c,
        o,
        a * 1.34 * m,
        0.55 * m * m - 0.17 * sin(PI * m) - 0.062,
        0.5 - 0.96 * m - 0.024,
        0.04,
        0.027,
        0.025,
        boule,
        true,
      );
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
function tricorne(b) {
  const { corps, tete, queue } = b,
    cuir = 0x31253f,
    ecaille = 0x504160,
    os = 0xecc391,
    criniere = 0x21182f;
  piece(corps, cuir, 0, 0, 0, 0.67, 0.61, 1.31);
  piece(corps, ecaille, 0, 0.12, 0.58, 0.82, 0.67, 0.77);
  // Plastron de grandes écailles imbriquées en chevrons.
  for (let i = 0; i < 6; i++) {
    const y = 0.22 - i * 0.113,
      z = 1.27 - 0.015 * i * i;
    for (const s of [-1, 1]) {
      const e = piece(
        corps,
        i % 2 ? 0x645276 : 0x49365f,
        s * (0.29 - i * 0.023),
        y,
        z,
        0.362 - i * 0.028,
        0.115,
        0.086,
      );
      e.rotation.z = s * 0.32;
      e.rotation.y = s * 0.44;
    }
    piece(
      corps,
      0xc78952,
      0,
      y - 0.06,
      z + 0.146,
      0.045,
      0.072,
      0.022,
      new T.OctahedronGeometry(),
    );
  }
  for (let j = 0; j < 8; j++)
    piece(
      corps,
      criniere,
      0,
      0.55 - 0.01 * j * j,
      0.2 - j * 0.17,
      0.35,
      0.47,
      0.29,
      pointe,
    ).rotation.x = -0.96;
  for (const s of [0, -1, 1]) {
    const centrale = s === 0;
    const cou = groupe(corps, 0, 0.08, 0.55);
    const crane = centrale ? tete : groupe(cou, s * 1.22, 0.54, 0.42);
    if (centrale) {
      cou.add(tete);
      tete.position.set(0, 0.82, 0.87);
    }
    crane.scale.setScalar(centrale ? 1.06 : 0.79);
    const arrivee = crane.position.toArray();
    fuseau(
      cou,
      cuir,
      [
        [s * 0.34, -0.1, -0.28],
        [s * 0.69, 0.03, -0.05],
        [s * 1.12, centrale ? 0.56 : 0.19, 0.08],
        arrivee,
      ],
      [0.39, 0.387, 0.28, 0.31],
      1,
      0.12,
    );
    const langue = groupe(crane, 0, -0.33, 0.75);
    b.cous.push({
      cou,
      crane,
      langue,
      s,
    });
    piece(crane, cuir, 0, 0.022, 0, 0.467, 0.477, 0.44);
    piece(crane, ecaille, 0, -0.075, 0.353, 0.265, 0.255, 0.47).rotation.x =
      0.38;
    piece(crane, 0x1b1020, 0, -0.191, 0.704, 0.237, 0.117, 0.172);
    piece(crane, 0x200d1b, 0, -0.31, 0.448, 0.243, 0.097, 0.33);
    piece(crane, cuir, 0, -0.395, 0.432, 0.225, 0.082, 0.32);
    for (const sens of [-1, 1]) {
      creerOeil(b, crane, sens);
      piece(
        crane,
        criniere,
        sens * 0.26,
        0.192,
        0.332,
        0.233,
        0.066,
        0.094,
      ).rotation.z = sens * 0.38;
      piece(crane, 0x080813, sens * 0.105, -0.161, 0.847, 0.045, 0.029, 0.019);
      piece(
        crane,
        os,
        sens * 0.178,
        -0.352,
        0.686,
        0.054,
        0.25,
        0.052,
        pointe,
      ).rotation.x = PI;
      piece(
        crane,
        cuir,
        sens * 0.462,
        0.097,
        -0.02,
        0.27,
        0.078,
        0.099,
      ).rotation.z = sens * 0.28;
      // Cornes annelées en lyre sur le front, les paires latérales se replient vers l'arrière.
      const k = centrale ? 0.93 : 0.72;
      fuseau(
        crane,
        os,
        [
          [sens * 0.215, 0.265, 0],
          [sens * 0.49, 0.56, -0.11],
          [sens * 0.57, k, -0.42],
          [sens * 0.36, k + 0.13, -0.66],
          [sens * 0.22, k + 0.055, -0.73],
        ],
        [0.167, 0.14, 0.104, 0.057, 0.003],
        1,
        0.18,
      );
      for (let i = 0; i < 4; i++)
        piece(
          crane,
          ecaille,
          sens * (0.368 - 0.028 * i),
          -0.058 - i * 0.082,
          0.118,
          0.123,
          0.234,
          0.164,
          pointe,
        ).rotation.z = sens * 2.7;
      fuseau(
        langue,
        0xde2647,
        [
          [0, 0, 0],
          [0, -0.064, 0.19],
          [sens * 0.099, -0.117, 0.52],
        ],
        [0.027, 0.018, 0.002],
        1,
        0,
        true,
      );
    }
    for (let j = -1; j <= 1; j++)
      piece(
        crane,
        criniere,
        j * 0.063,
        -0.52,
        0.32,
        0.096,
        0.46 - 0.09 * Math.abs(j),
        0.105,
        pointe,
      ).rotation.x = PI + 0.29;
    for (let j = 0; j < 3; j++)
      piece(
        crane,
        0xd18c52,
        0,
        0.365 - j * 0.111,
        0.32 + j * 0.065,
        0.08 - j * 0.014,
        0.094,
        0.035,
        new T.OctahedronGeometry(),
      );
  }
  fuseau(
    queue,
    ecaille,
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
function bete(departX, departZ, amicale) {
  for (
    let c = 0;
    c < 18 && murs.some(([h, u, d]) => hypot(h - departX, u - departZ) < d + 1);
    c++
  )
    departX += 1;
  let n = groupe(scene, departX, sol(departX, departZ), departZ),
    s = groupe(n, 0, 1.04, 0),
    r = groupe(s, 0, 0.39, 0.642),
    o = groupe(s, 0, 0.1, -0.82),
    a = {
      racine: n,
      corps: s,
      tete: r,
      queue: o,
      pattes: [],
      yeux: [],
      oreilles: [],
      nageoires: [],
      cous: [],
      douce: amicale,
      x: departX,
      z: departZ,
      depart: [departX, departZ],
      etat: "veille",
      chrono: 0,
      phase: hasard() * tour,
      lie: false,
    };
  n.scale.setScalar(amicale ? 0.83 : 1.13);
  if (amicale) {
    mantille(a);
  } else {
    tricorne(a);
  }
  for (let c of [-1, 1])
    for (let h of [-1, 1]) {
      let u = groupe(s, c * (amicale ? 0.195 : 0.44), 0, h * 0.57);
      a.pattes.push(u);
      if (amicale) {
        fuseau(
          u,
          0x235671,
          [
            [0, 0, 0],
            [0, -0.32, 0.08 * h],
            [0, -0.56, -0.08],
            [0, -0.85, 0.018],
          ],
          [0.124, 0.092, 0.057, 0.032],
        );
        piece(u, 0xb3e6dc, 0, -0.846, 0.044, 0.058, 0.094, 0.084);
      } else {
        piece(u, 3680578, 0, -0.24, 0, 0.229, 0.47, 0.27).rotation.x = -h * 0.3;
        piece(u, 6376793, 0, -0.687, 0.035, 0.136, 0.368, 0.151).rotation.x =
          0.22;
        for (let d of [-1, 1])
          piece(u, 1578789, d * 0.082, -0.951, 0.111, 0.092, 0.143, 0.208);
      }
    }
  regrouper(n, amicale ? "m" : "v");
  let l = new T.Mesh(
    new T.PlaneGeometry(2.6, 3.8).rotateX(-PI / 2),
    new T.MeshBasicMaterial({
      color: 267289,
      map: halo,
      transparent: true,
      depthWrite: false,
      opacity: 0.82,
    }),
  );
  return ((l.position.y = 0.045), n.add(l), faune.push(a), a);
}
var ami = bete(2.5, 91, true);
var premier = bete(-31, 68, false);
for (let [i, e] of [
  [-65, 38],
  [69, 43],
  [76, -83],
  [-49, -75],
  [28, -21],
]) {
  bete(i, e, true);
  bete(i + 15, e - 16, false);
}
function posture(animal, instant, dt, vitesse) {
  let {
      racine: s,
      corps: r,
      tete: o,
      queue: a,
      pattes: l,
      yeux: c,
      oreilles: h,
      douce: u,
    } = animal,
    d = u && animal.etat === "accueil",
    p = animal.etat === "charge",
    g = monture === animal;
  animal.phase += dt * (vitesse ? 8 + vitesse * 0.62 : 1.7);
  let _ = animal.phase;
  s.position.set(animal.x, Math.max(-0.12, sol(animal.x, animal.z)), animal.z);
  r.position.y = u
    ? 1.32 +
      0.108 * sin(3 * instant) +
      (d ? 0.11 * Math.max(0, sin(7 * instant)) : 0)
    : 1.04 + (vitesse ? 0.062 * Math.abs(sin(_)) : 0.026 * sin(_));
  if (u) {
    o.rotation.z = d ? 0.25 * sin(instant * 2.6) : 0.04 * sin(_);
    o.rotation.x = (d ? -0.19 : 0.02) + 0.05 * cos(_);
    h.forEach(
      (m, f) =>
        (m.rotation.z =
          (f ? 1 : -1) *
          (-0.32 +
            0.115 * sin(_ + f) +
            (d ? 0.14 * cos(instant * 10 + f) : 0))),
    );
    animal.nageoires.forEach(
      (m, f) =>
        (m.rotation.z =
          (f ? 1 : -1) * (0.18 + 0.34 * sin(instant * (d ? 6 : 3.2)))),
    );
  } else
    for (let { cou: m, crane: f, langue: T, s: b } of animal.cous) {
      m.rotation.x = (g ? 0.6 : p ? 0.34 : 0) + 0.07 * sin(2 * instant + b * 2);
      m.rotation.z = 0.078 * sin(2.6 * instant + b);
      f.rotation.y = -0.29 * b + 0.12 * sin(instant * 2 + b);
      f.rotation.x = (g ? -0.32 : p ? -0.28 : 0.18) + 0.067 * cos(_ + b);
      T.scale.setScalar(
        0.02 + 0.98 * Math.pow(Math.max(0, sin(instant * 4 + b * 2)), 2),
      );
    }
  a.rotation.y = u
    ? 0.33 * sin(instant * (d ? 3.5 : 1.9) + animal.depart[0])
    : 0.45 * sin(instant * 5);
  c.forEach(
    (m, f) =>
      (m.scale.y =
        (instant + animal.depart[0] + 300 + Math.floor(f / 2) * 0.37) % 4 < 0.12
          ? 0.09
          : 1),
  );
  l.forEach(
    (m, f) =>
      (m.rotation.x = u
        ? 0.47 + 0.135 * sin(_ + f)
        : vitesse
          ? sin(_) * (f === 1 || f === 2 ? -0.58 : 0.58)
          : 0),
  );
}
var raies = [];
var voile = new T.BufferGeometry();
voile.setAttribute(
  "position",
  new T.Float32BufferAttribute(
    [
      0, 0, 0.54, 1.86, 0.18, -0.56, 0.74, -0.08, -0.42, 0, 0, 0.54, 0.74,
      -0.08, -0.42, 0, 0, -0.52,
    ],
    3,
  ),
);
voile.computeVertexNormals();
for (let i = 0; i < 6; i++) {
  let e = groupe(scene),
    valeur44 = [];
  piece(e, 2306889, 0, 0, 0, 0.24, 0.14, 0.86);
  piece(e, 3368824, 0, 0, -0.94, 0.054, 0.051, 0.77);
  for (let n of [-1, 1]) {
    let s = piece(e, 3759474, 0, 0, 0, n, 1, 1, voile);
    s.material.side = T.DoubleSide;
    valeur44.push(s);
    piece(e, 10550015, 0.14 * n, 0.02, 0.57, 0.047, 0.045, 0.051, boule, true);
  }
  raies.push({
    g: e,
    ailes: valeur44,
  });
}
function vol(t) {
  raies.forEach(({ g, ailes }, i) => {
    const a = t * 0.22 + i * 1.19;
    g.position.set(
      sin(a) * 19,
      11 + sin(t * 0.72 + i) * 2 + i * 0.9,
      54 + cos(a) * 12,
    );
    g.rotation.y = Math.atan2(19 * cos(a), -12 * sin(a));
    ailes[0].rotation.z = 0.5 * sin(t * 3 + i);
    ailes[1].rotation.z = -ailes[0].rotation.z;
  });
}

// Grotte des Échos. Fleur, Pistil-Pop, araignées, gardien puis graine.
let caveVisit = false;
let failures = 0;
let seedTaken = false;
let awake = 0;
let sparked = false;
const veilRoots = groupe(scene, -38, ledgeY(-38), 69);
for (let j = -4; j <= 4; j++) {
  let a = j * 0.63;
  fuseau(
    veilRoots,
    0x345752,
    [
      [0, -0.8, a],
      [0.15, 1.8, a + 0.32],
      [0, 3.8, a - 0.25],
      [0, 6.6, a + 0.15],
    ],
    [0.17, 0.145, 0.09, 0.04],
  );
}
const brambles = groupe(scene, -32, 1.35, 69);
const lotus = groupe(scene, -34, 2.4, 69);
for (let k = -6; k <= 6; k++) {
  fuseau(
    brambles,
    0x423052,
    [
      [0, 0, k],
      [0.2, 2, k + 0.55],
      [0, 4, k - 0.4],
      [0, 6, k + 0.2],
    ],
    [0.32, 0.22, 0.15, 0.07],
  );
  piece(
    brambles,
    0xc189fd,
    0.24,
    1.7 + 0.45 * sin(k),
    k,
    0.09,
    0.18,
    0.09,
    new T.OctahedronGeometry(),
    true,
  );
  let p = groupe(lotus);
  p.rotation.y = k * 2.4;
  piece(
    p,
    k % 2 ? 0x54fcd3 : 0x88befc,
    0,
    -0.3,
    0.57,
    0.21,
    0.15,
    0.58,
    boule,
    true,
  ).rotation.x = -0.48;
}
piece(lotus, 0xffdb73, 0, 0.26, 0, 0.29, 0.47, 0.29, boule, true);
regrouper(brambles, "roots");
const shades = [
  [-12, 76],
  [-11, 69],
  [11, 61],
  [-42, 30],
  [48, 28],
].map(([coordX1, coordZ9]) => {
  let g = groupe(scene, coordX1, sol(coordX1, coordZ9) + 0.42, coordZ9),
    w = [];
  piece(g, 0x23152c, 0, 0.14, -0.38, 0.46, 0.39, 0.55);
  piece(g, 0x392136, 0, 0, 0.16, 0.33, 0.29, 0.34);
  for (let d of [-1, 1]) {
    for (let j = 0; j < 3; j++)
      piece(
        g,
        0xff9832,
        d * (0.07 + j * 0.075),
        0.06 + j * 0.04,
        0.48 - 0.04 * j,
        0.047,
        0.05,
        0.044,
        boule,
        true,
      );
    piece(
      g,
      0xe3cca5,
      d * 0.136,
      -0.17,
      0.411,
      0.052,
      0.15,
      0.058,
      pointe,
    ).rotation.x = PI;
    for (let j = 0; j < 4; j++) {
      let f = groupe(g, d * 0.19, 0, 0.19 - j * 0.16);
      w.push(f);
      let _dzLocal = 0.56 - 0.36 * j;
      fuseau(
        f,
        0x2d1a31,
        [
          [0, 0, 0],
          [d * 0.44, 0.33, _dzLocal * 0.6],
          [d * 0.63, 0.35, _dzLocal],
          [d * 0.87, -0.43, 1.35 * _dzLocal],
        ],
        [0.071, 0.063, 0.048, 0.009],
      );
    }
  }
  regrouper(g, "spider");
  return {
    g,
    w,
    x: coordX1,
    z: coordZ9,
    live: true,
    next: 0,
  };
});
let petals = 0;
let cycle = 0;
let readyAt = 0;
let swung = -2;
let glob = null;
let shot = null;
const bloom = groupe(scene, -12, sol(-12, 81), 81);
const maw = groupe(bloom, 0, 1.6, 0);
const jaws = [];
const vine = groupe(scene, -12, 1.3, 80);
for (let j = -3; j <= 3; j++)
  fuseau(
    vine,
    0x367142,
    [
      [j, 0, 0],
      [j + 0.3, 1, 0.1],
      [j - 0.1, 2.1, 0],
    ],
    [0.23, 0.14, 0.012],
  );
regrouper(vine, "thorn");
fuseau(
  bloom,
  0x4a923a,
  [
    [0, 0, 0],
    [0.25, 0.62, -0.2],
    [0, 1.6, 0],
  ],
  [0.29, 0.21, 0.23],
);
for (let d of [-1, 1]) {
  piece(bloom, 0x81b848, d * 0.69, 0.51, 0, 0.94, 0.18, 0.39).rotation.z =
    d * 0.52;
  let jaw = groupe(maw);
  jaws.push(jaw);
  piece(jaw, 0xcc3957, 0, d * 0.27, 0.26, 0.88, 0.37, 0.77);
  piece(jaw, 0x711441, 0, d * 0.055, 0.33, 0.77, 0.1, 0.75);
  for (let j = -2; j <= 2; j++)
    piece(
      jaw,
      0xffefb5,
      j * 0.26,
      -d * 0.074,
      1 - 0.063 * j * j,
      0.084,
      0.19,
      0.09,
      pointe,
    ).rotation.x = d > 0 ? PI : 0;
}
const sac = piece(maw, 0xc0ff43, 0, 0, 0.5, 0.36, 0.33, 0.36, boule, true);
const tool = groupe(vue, 0.22, -0.23, -0.52);
const gun = groupe(tool);
const club = groupe(tool);
if (!vue.parent) scene.add(vue);
piece(club, 0xa9683c, 0, 0.034, 0, 0.035, 0.28, 0.036).rotation.x = -0.48;
piece(club, 0x82cd56, 0.044, 0.19, -0.08, 0.08, 0.033, 0.036).rotation.z = 0.64;
piece(gun, 0x885230, 0, -0.04, 0, 0.045, 0.112, 0.05).rotation.x = -0.28;
piece(gun, 0x4bba70, 0, 0.049, -0.07, 0.083, 0.08, 0.174);
piece(gun, 0xc9ff38, 0, 0.09, 0.015, 0.065, 0.067, 0.067, boule, true);
for (let k = 0; k < 8; k++)
  piece(
    gun,
    k % 2 ? 0xff7454 : 0xffbb39,
    0.088 * sin((k * PI) / 4),
    0.065 + 0.088 * cos((k * PI) / 4),
    -0.196,
    0.039,
    0.08,
    0.032,
  ).rotation.z = (-k * PI) / 4;
piece(gun, 0x622048, 0, 0.065, -0.208, 0.058, 0.058, 0.064);
const acid = piece(scene, 0xbaff28, 0, 0, 0, 0.23, 0.23, 0.23, boule, true);
const pea = piece(scene, 0xd4ff47, 0, 0, 0, 0.119, 0.119, 0.119, boule, true);
acid.visible = pea.visible = gun.visible = false;
function nearBloom() {
  return hypot(x + 12, z - 81);
}
// Pétales 0 et 1 : frapper après le jet. 2 : cueillir. 3 : assembler. 4 : tirer.
function bloomAction() {
  if (carnet.open || invocation || enHauteur() || t < readyAt) return;
  readyAt = t + 0.36;
  swung = t;
  if (petals === 3) {
    petals = 4;
    dit("Pistil-Pop • Vise une araignée et tire !", 3);
    return;
  }
  if (petals < 3) {
    if (nearBloom() > 3.8) {
      dit("Approche-toi de la fleur aux crocs.", 1.3);
      return;
    }
    if (petals === 2) {
      petals = 3;
      dit("Fleur récupérée • Fixe-la au bâton.", 3);
      return;
    }
    if (cycle < 1.6) {
      dit("Attends qu’elle crache !", 1);
      return;
    }
    petals++;
    dit(
      petals === 2
        ? "La plante est étourdie. Cueille sa fleur."
        : "Encore un coup !",
      1.3,
    );
    return;
  }
  if (inDen() && !premier.lie) {
    charm();
    return;
  }
  let hit = null,
    best = 13;
  for (let b of shades) {
    let coordX10 = b.x - x,
      coordZ0 = b.z - z,
      d = hypot(coordX10, coordZ0);
    if (
      b.live &&
      d < best &&
      (d < 1.9 || -coordX10 * sin(angle) - coordZ0 * cos(angle) > 0.85 * d) &&
      underVault(b.x, b.z) === underVault(x, z)
    ) {
      hit = b;
      best = d;
    }
  }
  shot = {
    x: x,
    z: z,
    y: altitude + 1.53,
    b: hit,
    tx: x - 13 * sin(angle),
    tz: z - 13 * cos(angle),
    t: 0,
    d: Math.max(0.09, best / 32),
  };
}
el("bloom").onclick = bloomAction;
function spray(dt) {
  tool.position.x = Math.min(0.22, 0.235 * vue.aspect);
  club.visible = petals < 4;
  gun.visible = !club.visible;
  tool.rotation.x =
    (petals < 4 ? -1.35 : 0.31) *
    Math.max(0, sin(Math.min(1, (t - swung) / 0.31) * PI));
  let btn = el("bloom");
  btn.textContent =
    ["Bâton", "Bâton", "Cueillir", "Fabriquer", "Pistil-Pop"][petals] +
    (tactile ? "" : " [G]");
  vine.visible = petals < 3;
  bloom.visible = petals < 3;
  if (petals < 2 && nearBloom() < 8 && z > 79) {
    let prev = cycle;
    cycle = (cycle + dt) % 3.9;
    maw.rotation.y = Math.atan2(x + 12, z - 81);
    if (prev < 1.6 && cycle >= 1.6)
      glob = {
        x: x,
        z: z,
        y: altitude + 0.8,
        t: 0,
      };
  } else cycle = 0;
  maw.position.y =
    petals >= 2 ? 0.46 : cycle >= 1.6 ? 0.88 : 1.55 + 0.18 * sin(t * 3);
  jaws.forEach(
    (f, j) =>
      (f.rotation.x =
        (j ? -1 : 1) * (cycle >= 1.6 ? 0.08 : 0.18 + 0.45 * cycle)),
  );
  sac.scale.setScalar(0.23 + 0.25 * Math.min(cycle, 1.6));
  acid.visible = !!glob;
  if (glob) {
    let k = Math.min(1, (glob.t += dt * 1.55));
    acid.position.set(
      -12 + (glob.x + 12) * k,
      2.95 + (glob.y - 2.95) * k + 0.55 * sin(PI * k),
      81 + (glob.z - 81) * k,
    );
    if (k === 1) {
      if (hypot(x - glob.x, z - glob.z) < 1.36) {
        soin = t + 5;
        vie = Math.max(0, vie - 55);
        if (!vie) {
          retour();
          soin = t;
          if (petals < 2) petals = 0;
          cycle = 0;
          dit("Décale-toi dès que la boule verte part.", 4);
        } else dit("Acide ! Esquive sur le côté.", 1.3);
      }
      glob = null;
    }
  }
  pea.visible = !!shot;
  if (shot) {
    let b = shot.b,
      k = Math.min(1, (shot.t += dt / shot.d));
    pea.position.set(
      shot.x + ((b ? b.x : shot.tx) - shot.x) * k,
      shot.y + ((b ? b.g.position.y : shot.y) - shot.y) * k,
      shot.z + ((b ? b.z : shot.tz) - shot.z) * k,
    );
    if (k === 1) {
      if (b) b.live = b.g.visible = false;
      shot = null;
    }
  }
}
for (let eye of premier.yeux) {
  let m = eye.children[0];
  m.material = m.material.clone();
  m.material.color.setHex(0xff1717);
}
const hideParts = [];
premier.racine.traverse((m) => {
  if (m.isMesh && !m.parent.userData.oeil) hideParts.push(m);
});
function inDen() {
  return x < -14 && x > -36 && z > 63 && z < 72.5;
}
function charm() {
  if (carnet.open || invocation || enHauteur()) return false;
  if (inDen() && !premier.lie) {
    sparked = true;
    prochainFeu = t + 0.7;
    dit(
      "« Ton attaque ne me blesse pas. Pourquoi la lever contre moi ? »",
      2.5,
    );
    if (premier.etat === "face") changer(premier, "recul", 1.3);
    return true;
  }
  return false;
}
// Limiter le passage tant que la fleur, le pacte ou la graine manquent.
function protect(a) {
  if (x < -49 && a.x >= -49 && Math.abs(a.z - 69) < 5.2 && altitude < 7.7)
    a.x = -49.1;
  if (!seedTaken && Math.abs(a.z - 69) < 5 && a.x < -36.6 && a.x > -41.6)
    a.x = x < -39 ? -41.6 : -36.6;
  if (petals < 3 && a.x > -16 && a.x < -8 && a.z < 81.7 && a.z > 78) a.z = 81.7;
  if (!premier.lie && a.z > 62 && a.z < 77 && a.x < -20 && a.x > -37) a.x = -20;
}
// Retirer les obstacles et activer le soin de rivière après la collecte.
function grove(dt) {
  spray(dt);
  veilRoots.position.y = seedTaken
    ? Math.max(-6, veilRoots.position.y - 12 * dt)
    : ledgeY(-38);
  let inside = underVault(x, z) && x < -9 && z > 62 && z < 81;
  let dim = inside
    ? (1 - 0.92 * doux(29, 40, -x)) *
      doux(0, 10, 81 - z) *
      (premier.lie ? 0.14 : awake > 2 ? 0.38 : 0.73)
    : 0;
  rendu.domElement.style.filter = dim
    ? "brightness(" + (1 - dim).toFixed(2) + ")"
    : "";
  brambles.position.y = Math.max(
    -6,
    brambles.position.y - (premier.lie ? dt * 5 : 0),
  );
  lotus.rotation.y = t * 0.6;
  lotus.position.y = 2.4 + 0.12 * sin(t * 2);
  if (premier.lie && !seedTaken && hypot(x + 34, z - 69) < 2.3) {
    seedTaken = true;
    lotus.visible = false;
    vie = 100;
    dit("Graine de la Saône • Désormais, la rivière te soigne.", 5);
  }
  if (seedTaken && sol(x, z) < 0 && !enHauteur())
    vie = Math.min(100, vie + dt * 9);
  for (let b of shades) {
    if (!b.live) continue;
    let d = hypot(x - b.x, z - b.z),
      a =
        d < 7 &&
        petals === 4 &&
        (!inside || !inDen()) &&
        underVault(b.x, b.z) === inside &&
        !enHauteur() &&
        t >= repos &&
        !invocation;
    b.g.visible = d < 42;
    if (!b.g.visible) continue;
    if (a && d > 1.3) {
      b.x += ((x - b.x) * dt * 1.65) / d;
      b.z += ((z - b.z) * dt * 1.65) / d;
      separer(b, 0.18);
    }
    b.g.position.set(b.x, sol(b.x, b.z) + 0.45 + 0.03 * sin(t * 12), b.z);
    b.g.rotation.y = Math.atan2(x - b.x, z - b.z);
    b.w.forEach(
      (f, j) =>
        (f.rotation.y = 0.19 * sin(12 * t + j * PI + Math.floor(j / 4) * PI)),
    );
    if (a && d < 1.6 && t > b.next) {
      vie = Math.max(0, vie - 6);
      b.next = t + 3;
      dit("Araignée • Utilise le Pistil-Pop", 2);
      if (!vie) {
        retour();
        return;
      }
    }
  }
}
// Le premier Veilleur réagit au mouvement et aux coups. Le pacte se valide dans avance().
function wakeGuard(gardien, dt, enMouvement) {
  if (!inDen() || monture || t < repos) {
    awake = 0;
    sparked = false;
    gardien.racine.visible = false;
    gardien.x = -31;
    gardien.z = 68;
    changer(gardien, "veille");
    return;
  }
  gardien.racine.visible = true;
  awake += dt;
  hideParts.forEach((m) => (m.visible = awake > 2));
  gardien.yeux.forEach(
    (m, j) => (m.visible = awake > 0.35 + 0.58 * Math.floor(j / 2)),
  );
  let d = distance(gardien) || 0.01,
    coordX11 = (x - gardien.x) / d,
    coordZ1 = (z - gardien.z) / d,
    v = 0;
  gardien.racine.rotation.y = Math.atan2(coordX11, coordZ1);
  gardien.chrono -= dt;
  if (gardien.etat === "veille" && awake > 2 && gardien.chrono <= 0) {
    changer(gardien, "alerte", 2.7);
    dit(
      failures > 1
        ? "Lâche les commandes et baisse ton arme."
        : "« Tu es venu voler mon trésor ? »",
      2.65,
    );
  } else if (gardien.etat === "alerte" && gardien.chrono <= 0) {
    changer(gardien, "charge", 3);
    gardien.fuite = false;
  } else if (gardien.etat === "charge") {
    if (enMouvement) gardien.fuite = true;
    if (d > 4.5) v = Math.min(10, (d - 4.4) / dt);
    else if (gardien.fuite || sparked) {
      failures++;
      vie = Math.max(0, vie - 36);
      changer(gardien, "recul", 1.7);
      if (!vie) {
        retour();
        awake = 0;
        repos = t + 20;
      }
      dit(
        failures === 1
          ? "« J’entends tes pas. Peux-tu écouter les miens ? »"
          : "Reste immobile pendant la charge, puis invoque le pacte.",
        4,
      );
    } else {
      changer(gardien, "face", 10);
      dit("« Tu restes… Alors, que viens-tu chercher ? »", 8);
    }
  } else if (gardien.etat === "face" && (enMouvement || gardien.chrono <= 0))
    changer(gardien, "recul", 1.7);
  else if (gardien.etat === "recul") {
    sparked = false;
    gardien.x += (-31 - gardien.x) * dt * 3;
    gardien.z += (68 - gardien.z) * dt * 3;
    if (gardien.chrono <= 0) changer(gardien, "veille", 0.6);
  }
  gardien.x += coordX11 * v * dt;
  gardien.z += coordZ1 * v * dt;
  separer(gardien, 0.35);
  posture(gardien, t, dt, v);
}

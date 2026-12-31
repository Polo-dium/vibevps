// Jardins, bond, plongeon, raccourci, interactions du feu et du vent.
var balises = sites.map(([i, e]) => {
  let valeur46 = groupe(scene, i, sol(i, e) + 1.55, e);
  piece(
    valeur46,
    16766865,
    0,
    0,
    0,
    0.34,
    0.92,
    0.34,
    new T.OctahedronGeometry(),
    true,
  );
  for (let n = 0; n < 2; n++)
    piece(
      valeur46,
      9699037,
      0,
      0,
      0,
      1,
      1,
      1,
      new T.TorusGeometry(0.79, 0.023, 6, 40),
      true,
    ).rotation.y = (n * PI) / 2;
  return valeur46;
});
var magie = groupe(scene);
var anneaux = [];
for (let i = 0; i < 3; i++) {
  let e = piece(
    magie,
    8257519,
    0,
    0,
    0,
    1,
    1,
    1,
    new T.TorusGeometry(1, 0.018, 6, 64),
    true,
  );
  e.rotation.x = PI / 2;
  anneaux.push(e);
}
for (let i = 0; i < 24; i++) {
  let e = (tour * i) / 24;
  piece(
    magie,
    i % 2 ? 11141119 : 16770723,
    1.66 * sin(e),
    0.12,
    1.66 * cos(e),
    0.07,
    0.26,
    0.07,
    new T.OctahedronGeometry(),
    true,
  );
}
magie.visible = false;
var jardins = [
  [-13, 65, 11, "Le nid de cuivre"],
  [4, 58, 14, "La couronne"],
  [16, 76, 9, "La source du vent"],
];
var plumes = new Set();
var reliques = [];
var perchoir = -1;
var altitude = 0;
var verticale = 0;
var enVol = false;
var repos = 0;
var vagues = 0;
var prochainBond = 0;
for (let [i, e, valeur47] of jardins) {
  let n = groupe(scene, i, valeur47, e);
  for (let r = 0; r < 20; r++) {
    let o = r * 1.77,
      a = 3.63 - 0.77 * (r % 4);
    piece(
      n,
      r % 2 ? 6116962 : 5657702,
      a * cos(o),
      -1.09 - (r % 4),
      a * sin(o),
      1.2,
      1.35,
      1.32,
      pierre.geo,
    );
    let l = groupe(n, 3.8 * cos(o), 0, 3.8 * sin(o)),
      c = new T.Mesh(fougere.geo, fougere.mat);
    l.add(c);
    c.scale.set(1.3, 1.75, 1);
    c.rotation.set(-0.6, o, 0);
    c.position.y = 0.6;
    if (r % 2 === 0) {
      piece(l, 4686697, 0, -1.2, 0, 0.068, 2.4 + r * 0.22, 0.068, pointe);
    }
  }
  piece(
    n,
    4341331,
    0,
    -2.1,
    0,
    4.6,
    4.3,
    4.6,
    new T.ConeGeometry(1, 1, 11),
  ).rotation.z = PI;
  piece(
    n,
    4354903,
    0,
    -0.28,
    0,
    4.65,
    0.57,
    4.65,
    new T.CylinderGeometry(1, 0.95, 1, 16),
  );
  let s = groupe(n, 0, 1.9, 0);
  reliques.push(s);
  piece(s, 16768162, 0, 0, 0, 0.1, 1.2, 0.1, new T.OctahedronGeometry(), true);
  for (let r = 0; r < 9; r++) {
    let o = r * 0.18 - 0.55;
    for (let a of [-1, 1])
      piece(
        s,
        16766858,
        a * 0.19,
        o,
        0,
        0.115,
        0.39,
        0.066,
        boule,
        true,
      ).rotation.z = -a * 0.69;
  }
  for (let r = 0; r < 16; r++) {
    let o = cos(r * 2.4) * 4.3,
      a = sin(r * 2.4) * 4.3;
    piece(n, 2510661, o, -0.14, a, 0.85, 0.36, 0.78, pierre.geo);
    piece(
      n,
      6549456,
      o,
      -0.92,
      a,
      0.045,
      1.1 + 0.8 * cos(r),
      0.045,
      pointe,
      true,
    ).rotation.z = PI;
    if (r % 4 === 0) {
      piece(
        n,
        8978400,
        o,
        0.52,
        a,
        0.16,
        0.68,
        0.16,
        new T.OctahedronGeometry(),
        true,
      );
    }
  }
}
function jardin() {
  return jardins.findIndex(([a, b]) => hypot(a - x, b - z) < 4.56);
}
let dive = null;
// Déclencher uniquement à pied, au bout du ponton.
function canDive() {
  return (
    !monture && !enVol && !dive && altitude >= 7.9 && x <= -54 && deck(x, z)
  );
}
function diveStep(dt) {
  let plongeon = dive,
    duree = (plongeon.time += dt),
    immersion = Math.max(0, duree - 1.6);
  x =
    plongeon.x -
    5.3 * Math.min(duree, 1.6) -
    1.1 * (1 - Math.exp(-4 * immersion));
  z = plongeon.z + (69 - plongeon.z) * Math.min(duree / 1.6, 1);
  altitude = duree < 1.6 ? 8 + 3 * duree - 5 * duree * duree : -0.24;
  plongeon.eye =
    duree < 1.6
      ? altitude + 1.75 * (1 - doux(1.1, 1.6, duree))
      : -0.88 * Math.sin(Math.PI * Math.min(1, immersion / 0.94)) +
        1.51 * doux(0.64, 1.18, immersion);
  if (duree >= 1.6 && duree - dt < 1.6) impact.value.set(x, z, t);
  if (immersion >= 1.18) {
    dive = null;
    enVol = false;
    verticale = 0;
  }
}
function bond() {
  if (canDive() && !carnet.open) {
    dive = {
      time: 0,
      x: x,
      z: z,
      eye: 9.75,
    };
    enVol = true;
    return;
  }
  if (underVault(x, z)) {
    dit("La voûte est trop basse pour bondir.", 1.4);
    return;
  }
  !monture ||
    enVol ||
    t < prochainBond ||
    carnet.open ||
    ((enVol = true),
    (verticale = chaleur(x, z) ? 30 : 25),
    (prochainBond = t + 1.2));
}
function gravite(dt) {
  let indiceJardin = jardin(),
    solBas = deck(x, z) && altitude >= 7.8 ? 8 : Math.max(-0.24, sol(x, z));
  if (!enVol && altitude - solBas > 1.3 && perchoir < 0) {
    enVol = true;
    verticale = 0;
  }
  let hauteurAvant = altitude,
    support =
      indiceJardin >= 0 &&
      (enVol || perchoir === indiceJardin) &&
      hauteurAvant >= jardins[indiceJardin][2] - 0.01
        ? jardins[indiceJardin][2]
        : solBas;
  if (!enVol && perchoir >= 0 && perchoir !== indiceJardin) {
    enVol = true;
    perchoir = -1;
  }
  if (enVol) {
    verticale -= 19 * dt;
    altitude += verticale * dt;
    if (verticale <= 0 && altitude <= support) {
      altitude = support;
      verticale = 0;
      enVol = false;
      perchoir =
        indiceJardin >= 0 && support === jardins[indiceJardin][2]
          ? indiceJardin
          : -1;
      if (
        indiceJardin >= 0 &&
        support === jardins[indiceJardin][2] &&
        !plumes.has(indiceJardin)
      ) {
        plumes.add(indiceJardin);
        reliques[indiceJardin].visible = false;
        vie = 100;
        dit(
          plumes.size === 3
            ? "Trois plumes • Le vent accélère ta monture."
            : jardins[indiceJardin][3] + " • Plumes " + plumes.size + "/3",
          4,
        );
      }
    } else {
      if (altitude < solBas) {
        altitude = solBas;
      }
    }
  } else {
    altitude = support;
  }
  for (let r = 0; r < 3; r++) reliques[r].rotation.y = t;
}
function enHauteur() {
  return enVol || (!deck(x, z) && altitude > sol(x, z) + 3);
}
var passe = [
  [-100, 13],
  [-54, -60],
];
var failles = passe.map(([i, e]) => {
  let valeur50 = groupe(scene, i, sol(i, e) + 1.55, e);
  for (let r of [-1, 1])
    piece(
      valeur50,
      5588307,
      r * 1.35,
      -0.3,
      0,
      0.52,
      2.1,
      0.66,
      pierre.geo,
    ).rotation.z = r * 0.14;
  let n = new T.TorusGeometry(0.91, 0.047, 6, 36, PI * 0.88);
  return (
    piece(valeur50, 12617471, 0, 0, 0, 1, 1, 1, n, true),
    piece(valeur50, 7864302, 0, 0, 0, 1, 1, 1, n, true)
  );
});
var traverse = 0;
var passage = -1;
function alignement() {
  return cos(t * 2.1) < -0.78;
}
function franchir() {
  if (passage < 0 || enHauteur() || carnet.open || invocation) return;
  if (!alignement()) {
    dit("Les deux lunes doivent former un cercle.", 1.8);
    return;
  }
  const [a, b] = passe[1 - passage];
  x = a;
  z = b;
  altitude = sol(x, z);
  traverse = t + 3;
  passage = -1;
  dit("La faille des violettes • La vallée s’est repliée.", 3);
}
function raccourci() {
  passage = passe.findIndex(
    ([a, b]) => hypot(x - a, z - b) < 3.7 && t > traverse && !enHauteur(),
  );
  for (const f of failles) {
    f.rotation.z = t * 2.1;
    f.scale.setScalar(alignement() ? 1 : 1.04);
  }
}
// Le vent pousse les braises vers une case voisine. L'eau a priorité sur le feu.
var cendres = new Map();
var foyers = new Map();
var prairie = new Map();
var cleSol = (i, e) => Math.round(i / 3) + ":" + Math.round(e / 3);
function humide(a, b) {
  return (
    sol(a, b) <= 0.05 ||
    [
      [0, 38, 3],
      [6, 37, 2],
      [103, -54, 2.5],
      [110, -53, 2],
    ].some(([u, v, r]) => hypot(a - u, b - v) < r)
  );
}
var brins = new T.InstancedMesh(touffe.geo, touffe.mat, 17e3);
for (let i = -147; i <= 147; i += 3)
  for (let e = -147; e <= 147; e += 3) {
    if (hypot(i, e) > 149 || humide(i, e)) continue;
    let valeur52 = prairie.size * 2;
    prairie.set(cleSol(i, e), {
      a: i,
      b: e,
      j: valeur52,
    });
    for (let n = 0; n < 2; n++) {
      axe.position.set(i, sol(i, e) + 0.55, e);
      axe.rotation.set(0, i + e + (n * PI) / 2, 0);
      axe.scale.set(3.2, 1.45, 1);
      axe.updateMatrix();
      brins.setMatrixAt(valeur52 + n, axe.matrix);
      brins.setColorAt(valeur52 + n, new C(6526841));
    }
  }
brins.count = prairie.size * 2;
scene.add(brins);
var flammes = new T.InstancedMesh(
  new T.OctahedronGeometry(),
  new T.MeshBasicMaterial(),
  480,
);
flammes.frustumCulled = false;
scene.add(flammes);
var orange = new C(16737562);
var or = new C(16768857);
function peindre(caseSol, c) {
  for (let k = 0; k < 2; k++) brins.setColorAt(caseSol.j + k, new C(c));
  brins.instanceColor.needsUpdate = true;
}
function allumer(a, b, force = 6) {
  const cle = cleSol(a, b),
    p = prairie.get(cle);
  if (
    !p ||
    humide(a, b) ||
    cendres.has(cle) ||
    foyers.has(cle) ||
    foyers.size >= 80
  )
    return false;
  foyers.set(cle, {
    ...p,
    fin: t + 4.3,
    suivant: t + 0.83,
    force,
  });
  peindre(p, 0xb45020);
  return true;
}
var prochainFeu = 0;
function etincelle() {
  if (charm()) return;
  t < repos ||
    t < prochainFeu ||
    invocation ||
    enHauteur() ||
    carnet.open ||
    (allumer(x - 4.8 * sin(angle), z - 4.8 * cos(angle))
      ? ((prochainFeu = t + 3), dit("La brise emporte les braises.", 1.6))
      : dit("Vise une touffe sèche à cinq pas.", 1.6));
}
function vent() {
  return Math.floor(t / 12) % 4;
}
function chaleur(a, b) {
  return !humide(a, b) && foyers.has(cleSol(a, b));
}
function climat(dt) {
  const [u, v] = [
    [1, 0],
    [0, -1],
    [-1, 0],
    [0, 1],
  ][vent()];
  for (const [cle, fin] of cendres) {
    if (t >= fin) {
      peindre(prairie.get(cle), 0x639779);
      cendres.delete(cle);
    }
  }
  let n = 0;
  for (const [cle, f] of foyers) {
    const { a, b } = f;
    if (t >= f.fin || humide(a, b) || t < repos) {
      foyers.delete(cle);
      cendres.set(cle, t + 24);
      peindre(f, 0x251d21);
      continue;
    }
    if (t >= f.suivant && f.force > 0) {
      allumer(a + u * 3, b + v * 3, f.force - 1);
      f.suivant = t + 6;
    }
    for (let k = 0; k < 6; k++) {
      const h = 0.55 + 0.47 * sin(k * 7 + t * 8 + a);
      axe.position.set(a + cos(k) * 0.82, sol(a, b) + h, b + sin(k) * 0.82);
      axe.scale.set(0.32, h, 0.31);
      axe.rotation.set(0.38 * v, 0, -0.38 * u);
      axe.updateMatrix();
      flammes.setMatrixAt(n, axe.matrix);
      flammes.setColorAt(n++, k % 2 ? orange : or);
    }
  }
  flammes.count = n;
  flammes.instanceMatrix.needsUpdate = true;
  if (n) flammes.instanceColor.needsUpdate = true;
  if (!enHauteur() && chaleur(x, z)) {
    vie = Math.max(0, vie - 11 * dt);
    if (vie <= 0) {
      retour();
      apaiser();
      return;
    }
  }
}
function apaiser() {
  repos = t + 24;
  vagues = Math.min(3, vagues + 1);
  for (const b of faune) if (!b.lie && !b.douce) changer(b, "veille", 24);
  jouerRepos();
}

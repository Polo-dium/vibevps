// Simulation, objectifs, caméra, rayons de lumière et fougères.
// Une étape de simulation. Le pas est exprimé en secondes.
function avance(dt) {
  if (!caveVisit && x > -15 && x < -9 && z < 79 && z > 73) {
    caveVisit = true;
    dit("La grotte des Échos", 2);
  }
  t += dt;
  if (t > fin) {
    el("note").textContent = "";
  }
  angle += dt * 1.94 * (touche("arrowleft") - touche("arrowright"));
  let lateral = dx + touche("d") - touche("q", "a"),
    longitudinal = dz + touche("s", "arrowdown") - touche("z", "w", "arrowup");
  if (invocation || hypot(lateral, longitudinal) < 0.12) {
    lateral = longitudinal = 0;
  }
  let enMouvement = !!(lateral || longitudinal),
    pas =
      (dt *
        (monture
          ? plumes.size === 3
            ? 21
            : 17
          : touche("shift")
            ? 10
            : 5.7)) /
      Math.max(1, hypot(lateral, longitudinal)),
    directionX = lateral * cos(angle) + longitudinal * sin(angle),
    directionZ = longitudinal * cos(angle) - lateral * sin(angle),
    positionVisee = {
      x: x + directionX * pas,
      z: z + directionZ * pas,
    };
  if (enVol) {
    let h = (vent() * PI) / 2;
    positionVisee.x += dt * 1.1 * cos(h);
    positionVisee.z -= dt * 1.1 * sin(h);
  }
  if (
    underVault(positionVisee.x, positionVisee.z) ||
    !enHauteur() ||
    altitude < sol(positionVisee.x, positionVisee.z) + 3
  ) {
    separer(positionVisee, monture ? 0.79 : 0.3);
  }
  let limite = Math.max(1, hypot(positionVisee.x, positionVisee.z) / 149);
  if (dive) {
    diveStep(dt);
  } else {
    protect(positionVisee);
    x = positionVisee.x / limite;
    z = positionVisee.z / limite;
    gravite(dt);
  }
  grove(dt);
  raccourci();
  climat(dt);
  el("meteo").textContent =
    (repos > t
      ? "Répit • " + Math.ceil(repos - t) + " s"
      : "Vent vers " + ["l’est", "le nord", "l’ouest", "le sud"][vent()]) +
    (plumes.size ? "  ·  " + plumes.size + "/3 plumes" : "");
  el("saut").hidden = (!monture && !canDive()) || enVol;
  el("saut").textContent = canDive()
    ? tactile
      ? "Plonger"
      : "Plonger [espace]"
    : tactile
      ? "Bond"
      : "Bond [espace]";
  el("faille").hidden = passage < 0;
  el("faille").textContent = alignement() ? "✧ Accorder ✧" : "Accorder";
  el("faille").style.color = alignement() ? "#7affdf" : "#ddd";
  el("braise").hidden =
    enHauteur() || !!invocation || t < repos || t < prochainFeu;
  for (let h of faune)
    if (h !== monture) {
      rencontre(h, dt, enMouvement);
    }
  if (invocation) {
    let h = invocation,
      u = 1 - h.chrono / 2.4;
    magie.visible = true;
    magie.position.copy(h.racine.position);
    magie.rotation.y = t * 3;
    anneaux.forEach((d, p) => {
      d.position.y = ((u + p / 3) % 1) * 3.2;
      d.scale.setScalar(1.74 + 0.28 * sin(u * 9 + p));
    });
    if (h.chrono <= 0) {
      magie.visible = false;
      h.lie = true;
      for (let d of h.yeux) {
        let p = d.children[0];
        p.material = p.material.clone();
        p.material.color.setHex(6946783);
      }
      apaiser();
      appel = h;
      changer(h, "ami");
      invocation = null;
      dit(
        h === premier
          ? "« Je garde la dernière graine de la Saône. Va, je te la confie. »"
          : "Le pacte est scellé. Tu peux monter.",
        5,
      );
    }
  }
  cible =
    faune.find((h) => h.etat === "face" && distance(h) < 5) ||
    faune.find((h) => h.lie && distance(h) < 5);
  let libelle = invocation
    ? ""
    : monture
      ? "Descendre"
      : cible
        ? cible.lie
          ? "Monter"
          : cible === premier
            ? "Incanter"
            : "Parler"
        : appel
          ? "Rappeler"
          : "";
  action.hidden = !libelle || enHauteur();
  action.textContent = libelle + (tactile ? "" : "  [E]");
  if (monture) {
    let h = monture;
    h.x = x;
    h.z = z;
    h.racine.rotation.y = angle + PI;
    posture(h, t, dt, enMouvement);
    h.racine.position.y = altitude;
  }
  sites.forEach(([h, u, d], p) => {
    let g = balises[p];
    g.rotation.y = t;
    g.position.y = sol(h, u) + 1.55 + 0.25 * sin(t * 2 + p);
    if (!enHauteur() && !pris.has(p) && hypot(x - h, z - u) < 3) {
      pris.add(p);
      g.visible = false;
      dit(d + " • " + pris.size + "/3", 3);
    }
  });
  if (
    !enHauteur() &&
    !termine &&
    pris.size === 3 &&
    hypot(x - seuil[0], z - seuil[1]) < 5
  ) {
    termine = true;
    dit("Ta montre a reculé de sept minutes. La forêt garde ton secret.", 8);
  }
  el("sante").style.width = vie + "%";
  el("but").textContent =
    premier.lie && !seedTaken && underVault(x, z)
      ? "Rejoins la fleur dorée"
      : termine
        ? "Traversée accomplie"
        : pris.size === 3
          ? "Retrouve les lanternes du sud"
          : "Éclats  " + pris.size + " / 3";
  el("conseil").textContent =
    petals < 2 && nearBloom() < 8
      ? cycle >= 1.6
        ? "Frappe maintenant !"
        : "Esquive le jet vert • Frappe ensuite"
      : petals === 4 &&
          !inDen() &&
          shades.some((b) => b.live && hypot(b.x - x, b.z - z) < 7)
        ? "Araignée • Pistil-Pop"
        : t < 8
          ? tactile
            ? "Marche à gauche · Regarde à droite"
            : "ZQSD · Glisse pour regarder · Maj pour courir"
          : petale &&
              sites.some(
                ([h, u], d) => !pris.has(d) && hypot(x - h, z - u) < 20,
              )
            ? "Le pétale de Zéphyrin frémit…"
            : "";
}
var couleurFeu = new C();
var avant = performance.now();
function anime(millisecondes) {
  let dt = Math.max(0, Math.min(0.08, (millisecondes - avant) / 1e3));
  avant = millisecondes;
  if (carnet.open) return;
  avance(dt);
  temps.value = t;
  vol(t);
  let recul = monture ? 0.74 : 0,
    cameraX = x + sin(angle) * recul,
    cameraZ = z + cos(angle) * recul,
    hauteurCamera = altitude;
  if (dive && dive.eye < 0.09)
    rendu.domElement.style.filter = "brightness(.69) saturate(1.45) blur(1px)";
  vue.position.set(
    cameraX,
    dive
      ? dive.eye
      : Math.max(
          hauteurCamera + (monture ? 3.93 : 1.75),
          sol(cameraX, cameraZ) + 1.6,
        ),
    cameraZ,
  );
  vue.rotation.set(
    inclinaison -
      (dive
        ? 0.65 * doux(0.1, 1.25, dive.time) * (1 - doux(1.55, 2.38, dive.time))
        : 0) -
      0.36 *
        doux(50, 55, -x) *
        doux(6, 8, altitude) *
        (1 - doux(59, 64, -x)) *
        doux(0.4, 1, sin(angle)),
    angle,
    0,
    "YXZ",
  );
  fernWind(dt);
  ciel.position.copy(vue.position);
  essaim.position.set(0.56 * cos(t), sin(t * 1.4) * 0.36, 0.63 * sin(t));
  let o = 0;
  for (let [a, l, c, h, u] of lueurs)
    (a - x) ** 2 + (c - z) ** 2 > 4225 ||
      (axe.position.set(a, l, c),
      axe.quaternion.copy(vue.quaternion),
      axe.scale.setScalar(u * (1 + 0.1 * sin(t + a))),
      axe.updateMatrix(),
      brume.setMatrixAt(o, axe.matrix),
      brume.setColorAt(o++, couleurFeu.set(h)));
  brume.count = o;
  brume.instanceMatrix.needsUpdate = true;
  brume.instanceColor.needsUpdate = true;
  rendu.render(scene, vue);
}
for (const [coordX12, coordZ10, height, width] of [
  [-7, 86, 15, 4],
  [4, 78, 13, 3],
  [-11, 61, 17, 5],
  [11, 47, 15, 4],
  [-14, 21, 14, 4],
  [22, -15, 18, 6],
  [-35, -23, 14, 5],
  [5, -49, 17, 6],
]) {
  const ray = surface(
    new T.PlaneGeometry(width, height, 1, 1),
    `
 float x=st.x-.5;
 float edge=1.-smoothstep(.01,.49-.22*st.y,abs(x));
 float stripe=.2+.8*n(vec2(19.*st.x+.08*sin(.17*t),.4));
 float fade=smoothstep(0.,.16,st.y)*(1.-smoothstep(.45,1.,st.y));
 float proximity=smoothstep(1.,6.,distance(cameraPosition,v))*(1.-smoothstep(38.,72.,distance(cameraPosition,v)));
 gl_FragColor=vec4(vec3(.97,.73,.41),.16*stripe*edge*fade*proximity);
 `,
  );
  ray.position.set(coordX12, sol(coordX12, coordZ10) + height * 0.43, coordZ10);
  ray.rotation.z = -0.42;
  ray.material.transparent = true;
  ray.material.depthWrite = false;
}
const ferns = [];
const dust = [];
const cloud = new T.InstancedMesh(
  new T.PlaneGeometry(),
  new T.MeshBasicMaterial({
    map: halo,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    blending: T.AdditiveBlending,
  }),
  192,
);
cloud.count = 0;
cloud.frustumCulled = false;
scene.add(cloud);
const fernMat = new T.MeshBasicMaterial({
  side: T.DoubleSide,
  vertexColors: true,
});
function fernLeaf() {
  let geo = new T.BufferGeometry(),
    colors = [],
    ids = [];
  for (let j = 0; j < 23; j++) {
    let base = j * 12;
    for (let k = 0; k < 3; k++) {
      let c = new C(k === 0 ? 0x9feabc : j % 2 ? 0x269683 : 0x287a72).lerp(
        new C(0x71ffd2),
        (0.34 * j) / 23,
      );
      for (let h = 0; h < 4; h++)
        colors.push(
          ...c
            .clone()
            .multiplyScalar(h === 2 ? 1.64 : h === 1 ? 0.58 : 1)
            .toArray(),
        );
      ids.push(base, base + 1, base + 2, base, base + 2, base + 3);
      base += 4;
    }
  }
  geo.setAttribute(
    "position",
    new T.Float32BufferAttribute(new Float32Array(colors.length), 3),
  );
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(ids);
  return geo;
}
function curlFern(f, c) {
  let p = f.geo.attributes.position,
    coordX13 = 0,
    y = 0;
  for (let j = 0; j < 23; j++) {
    let u = j / 23,
      a = 0.68 - 1.95 * u + c * (0.48 + 7.6 * u * u),
      _dxLocal = cos(a) / 23,
      dy = sin(a) / 23,
      k = j * 12;
    p.setXYZ(k, coordX13, y, -0.007);
    p.setXYZ(k + 1, coordX13, y, 0.007);
    p.setXYZ(k + 2, coordX13 + _dxLocal, y + dy, 0.007);
    p.setXYZ(k + 3, coordX13 + _dxLocal, y + dy, -0.007);
    for (let sign of [-1, 1]) {
      let w =
        sign *
        (0.018 + 0.157 * Math.pow(sin(PI * (u + 0.015)), 0.64)) *
        (1 - 0.82 * c);
      k += 4;
      p.setXYZ(k, coordX13, y, 0);
      p.setXYZ(
        k + 1,
        coordX13 + 0.44 * _dxLocal,
        y + 0.44 * dy + 0.012,
        w * 0.57,
      );
      p.setXYZ(k + 2, coordX13 + 1.93 * _dxLocal, y + 1.93 * dy + 0.022, w);
      p.setXYZ(k + 3, coordX13 + 1.37 * _dxLocal, y + 1.37 * dy, w * 0.48);
    }
    coordX13 += _dxLocal;
    y += dy;
  }
  p.needsUpdate = true;
}
for (let [coordX14, coordZ11, h] of [
  [-4, 94, 5],
  [-63, 54, 13],
  [-69, 84, 17],
  [-79, 59, 12],
  [-82, 75, 10],
  [5, 92, 14],
  [-9, 87, 7],
  [12, 76, 19],
  [-6, 55, 12],
  [12, 32, 8],
  [-14, 9, 16],
  [15, 5, 20],
  [-96, 16, 15],
  [-94, 7, 8],
  [-59, -56, 12],
  [91, -42, 17],
  [-17, -98, 20],
]) {
  let g = groupe(scene, coordX14, sol(coordX14, coordZ11) - 0.35, coordZ11),
    geo = fernLeaf(),
    f = {
      x: coordX14,
      z: coordZ11,
      h,
      g,
      geo,
      c: 0,
      near: false,
    };
  ferns.push(f);
  curlFern(f, 0);
  fuseau(
    g,
    0x32564a,
    [
      [0, 0, 0],
      [0.28, h * 0.4, 0.14],
      [-0.16, h * 0.77, 0],
      [0, h, 0],
    ],
    [0.44, 0.24, 0.17, 0.13],
  );
  for (let j = 0; j < 9; j++) {
    let r = groupe(g, 0, h - j * 0.107, 0);
    r.rotation.y = j * 2.4;
    let leaf = new T.Mesh(geo, fernMat);
    leaf.frustumCulled = false;
    leaf.rotation.z = 0.23 - 0.126 * j;
    leaf.scale.setScalar((4 + h * 0.22) * (1 - 0.024 * j));
    r.add(leaf);
  }
}
function fernWind(dt) {
  for (let f of ferns) {
    let d = hypot(x - f.x, z - f.z);
    f.g.visible = d < 70;
    if (!f.near && d < 5.4) {
      f.near = true;
      for (let j = 0; j < 48; j++) {
        let a = j * 2.4,
          r = 1.5 + 3 * sin(j * 12.7) ** 2;
        if (dust.length >= 192) dust.shift();
        dust.push({
          x: f.x + r * sin(a),
          z: f.z + r * cos(a),
          y: f.g.position.y + f.h * (0.94 - (0.69 * (j % 12)) / 12),
          a,
          t: 0,
        });
      }
    }
    if (d > 7) f.near = false;
    let c = f.near
      ? Math.min(1, f.c + dt * 1.35)
      : Math.max(0, f.c - dt * 0.24);
    if (c !== f.c) {
      f.c = c;
      curlFern(f, c * c * (3 - 2 * c));
    }
  }
  let w = (vent() * PI) / 2,
    n = 0;
  for (let j = dust.length - 1; j >= 0; j--) {
    let b = dust[j];
    b.t += dt;
    if (b.t >= 6) {
      dust.splice(j, 1);
      continue;
    }
    b.x += dt * (1.1 * cos(w) + 0.28 * sin(b.t * 2 + b.a) + 0.06 * b.t);
    b.z -= dt * (1.1 * sin(w) + 0.28 * cos(b.t * 2 + b.a) + 0.085 * b.t);
    b.y += dt * (0.19 * b.t - 0.38 + 0.29 * sin(b.a + b.t));
    axe.position.set(b.x, b.y, b.z);
    axe.quaternion.copy(vue.quaternion);
    axe.scale.setScalar(
      (0.32 + 0.14 * sin(b.t * 4 + b.a)) * Math.min(1, 6 - b.t),
    );
    axe.updateMatrix();
    cloud.setMatrixAt(n, axe.matrix);
    cloud.setColorAt(n++, couleurFeu.set(j % 4 ? 0x81ffeb : 0xffdf8f));
  }
  cloud.count = n;
  cloud.instanceMatrix.needsUpdate = true;
  if (n) cloud.instanceColor.needsUpdate = true;
}
rendu.setAnimationLoop(anime);

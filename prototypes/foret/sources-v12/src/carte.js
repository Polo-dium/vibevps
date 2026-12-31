// Sol, lac, ponton, falaises, cascades, arbres, grotte et collisions.
function riviere(z) {
  return 6 + 7 * sin((z - 98) * 0.074) + 4 * sin((z - 98) * 0.126);
}
var sites = [
  [-109, 29, "Gorge des violettes"],
  [-18, -119, "Les dents du ciel"],
  [105, -51, "Chutes jumelles"],
];
var seuil = [-5, 106];
function ledgeY(coordX) {
  return 1.35 + 6.65 * doux(34, 49, -coordX);
}
function deck(coordX2, coordZ) {
  return (
    coordX2 <= -49 &&
    coordX2 >= -60 &&
    Math.abs(coordZ - 69) <= (60 + coordX2) * 0.34 + 0.16
  );
}
// Le sentier surélevé, le lit du lac et la vallée utilisent la même fonction pour les collisions et le dessin.
function sol(abscisse, profondeur) {
  if (abscisse < -34 && abscisse >= -49 && Math.abs(profondeur - 69) < 5.2)
    return ledgeY(abscisse);
  let lake =
    Math.hypot((abscisse + 64) / 16, (profondeur - 69) / 11) +
    0.038 * Math.sin(abscisse * 0.68 + profondeur * 0.54) +
    0.028 * Math.cos(profondeur * 1.52);
  if (lake < 1.38)
    return (
      -1.6 +
      doux(0.77, 1.18, lake) *
        (1.6 + Math.max(1.35, valHeight(abscisse, profondeur)))
    );
  let w = doux(
    0,
    6,
    Math.max(
      -41 - abscisse - 7 * (1 - doux(3, 8, Math.abs(profondeur - 69))),
      abscisse + 5,
      59 - profondeur,
      profondeur - 83,
    ),
  );
  return (1 - w) * 1.35 + w * valHeight(abscisse, profondeur);
}
function valHeight(abscisse, profondeur) {
  let distanceRiviere = Math.abs(abscisse - riviere(profondeur)),
    rayon = hypot(abscisse, profondeur),
    lit =
      1.1 +
      0.68 * sin(abscisse * 0.32 + profondeur * 0.13) +
      0.58 * cos(profondeur * 0.31 - abscisse * 0.21),
    relief =
      6 +
      3 * sin(abscisse * 0.056 + profondeur * 0.027) +
      3.6 * cos(profondeur * 0.073 - abscisse * 0.036) +
      1.55 * sin(abscisse * 0.149) * cos(profondeur * 0.115);
  return (
    -0.65 +
    doux(2.4, 6, distanceRiviere) * (0.92 + 0.26 * lit) +
    doux(7, 39, distanceRiviere) * relief +
    Math.max(0, rayon - 146) * 0.65
  );
}
function libre(abscisse, profondeur, rayon) {
  return (
    Math.hypot(abscisse + 63, profondeur - 69) > 19 + rayon &&
    (abscisse < -53 - rayon ||
      abscisse > -3 + rayon ||
      profondeur < 57 - rayon ||
      profondeur > 85 + rayon) &&
    hypot(abscisse, profondeur - 100) > rayon + 3 &&
    hypot(abscisse + 5, profondeur - 106) > rayon + 2 &&
    sites.every(([n, s]) => hypot(n - abscisse, s - profondeur) > rayon + 3) &&
    murs.every(([n, s, r]) => hypot(n - abscisse, s - profondeur) > r + rayon)
  );
}
function obstacle(x, z, r) {
  murs.push([x, z, r]);
  ombres.push([x, z, r * 2.4]);
}
function falaise(x, z, r, h, bloque = true) {
  if (bloque) obstacle(x, z, r * 0.9);
  const y = sol(x, z);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      u = x + r * 0.42 * cos(a),
      v = z + r * 0.42 * sin(a),
      k = h * (0.62 + hasard() * 0.44);
    pose(
      pierre,
      u,
      y + k * 0.37 - 1,
      v,
      r * 0.67,
      k * 0.69,
      r * 0.68,
      i % 2 ? 0x60585e : 0x575560,
    );
    pose(
      couronne,
      u,
      y + k * 0.99 - 1,
      v,
      r * 0.63,
      r * 0.29,
      r * 0.69,
      0x437151,
    );
  }
}
for (let i = 0; i < 75; i++) {
  let e = i * 2.4;
  falaise(
    191 * cos(e),
    191 * sin(e),
    13 + hasard() * 17,
    22 + hasard() * 64,
    false,
  );
}
for (let i of [
  [-25, 46, 9, 24],
  [-15, 42, 7, 18],
  [19, 41, 9, 22],
  [31, 51, 10, 36],
  [-120, 26, 8, 24],
  [-98, 33, 7, 16],
  [-26, -122, 5, 31],
  [-10, -120, 5, 26],
  [105, -63, 9, 20],
  [116, -60, 7, 18],
])
  falaise(...i);
for (let i = 0; i < 58; i++) {
  let e = hasard() * 260 - 130,
    valeur14 = hasard() * 260 - 130,
    n = 4 + hasard() * 6;
  if (
    Math.abs(e - riviere(valeur14)) > n + 6 &&
    libre(e, valeur14, n + 3) &&
    !(valeur14 > 20 && Math.abs(e) < 34)
  ) {
    falaise(e, valeur14, n, 7 + hasard() * 17);
  }
}
for (let i = 0; i <= 32; i++) {
  let e = (PI * i) / 32,
    valeur15 = 1 + 18 * cos(e),
    n = 3 + 17 * sin(e),
    s = 43 + sin(e * 4);
  pose(pierre, valeur15, n, s, 2.5, 2.2, 3, 6379875);
  pose(couronne, valeur15, n + 1.6, s, 2.2, 0.9, 2.8, 4620370);
  if (i % 3 === 0) {
    courbe(
      trait,
      [
        new V(valeur15, n + 1, s + 2),
        new V(valeur15 - 0.5, n - 2, s + 2),
        new V(valeur15 + 1, n - 6 * hasard() - 2, s + 2),
      ],
      0.11,
      2639669,
      4,
    );
  }
}
var impact = {
  value: new V(0, 0, -100),
};
var eau = surface(
  new T.PlaneGeometry(340, 340, 210, 210).rotateX(-PI / 2),
  `
 vec2 p=v.xz;
 float f=fb(p*vec2(.66,1.8)-vec2(.2,.8)*t);
 float b=n(p*vec2(2.,6.)+vec2(f*3.,t*1.6));
 vec3 eye=normalize(cameraPosition-v);
 vec3 N=normalize(vec3(.12*cos(p.x*2.+t)+.19*(b-.5),1.,.28*(f-.5)+.22*(b-.5)));
 vec3 R=reflect(-eye,N);
 float rim=pow(1.-clamp(dot(N,eye),0.,1.),3.);
 vec3 sky=mix(vec3(.03,.16,.19),vec3(.5,.8,.93),smoothstep(.05,.46,R.y+.33*f));
 vec3 c=mix(vec3(.007,.105,.13)+vec3(.02,.2,.17)*f,sky,.18+.78*rim);
 c+=vec3(1.,.82,.51)*(2.*pow(max(0.,dot(R,normalize(vec3(.9,.48,-.44)))),74.)+.35*smoothstep(.86,1.,b)*smoothstep(.55,.78,f));
 float age=t-hit.z;
 if(age>=0.&&age<3.){
 float r=distance(v.xz,hit.xy);
 float ring=abs(r-2.6*age+.07*b);
 c+=vec3(.55,.93,1.)*(1.-smoothstep(.025,.19,ring))*(1.-age/3.);
 c+=vec3(.68,.9,1.)*smoothstep(.25,.78,b)*(1.-smoothstep(.2,1.9,r))*exp(-age*3.);
 }
 gl_FragColor=vec4(mix(c,vec3(.13,.21,.23),smoothstep(35.,132.,distance(cameraPosition,v))),1.);
`,
);
eau.material.uniforms.hit = impact;
eau.material.fragmentShader = "uniform vec3 hit;" + eau.material.fragmentShader;
eau.material.vertexShader =
  "uniform float t;" +
  eau.material.vertexShader.replace(
    "gl_Position=",
    "v.y+=.047*sin(v.x*1.5+t*1.4)+.034*sin(v.z*1.82-t*1.8+v.x);gl_Position=",
  );
function chute(coordX3, coordZ2, h, w, west = false) {
  const y = Math.max(0, sol(coordX3, coordZ2)),
    g = new T.PlaneGeometry(1, 1, 44, 32),
    p = g.attributes.position;
  for (let j = 0; j < p.count; j++) {
    let u = g.attributes.uv.getX(j),
      d = 1 - g.attributes.uv.getY(j),
      a = u * 19 + coordX3;
    let lateral =
      (u - 0.5) * w * (0.91 + 0.19 * d * d) + 0.09 * Math.sin(13 * d + a);
    let depth = -3.6 + 3.65 * d + 0.34 * Math.sin(a) + 0.11 * Math.cos(3 * a);
    let high = h + 0.36 * Math.sin(a * 0.7) + 0.24 * Math.cos(a * 1.6);
    p.setXYZ(j, lateral, high - (high + 0.8) * d * d, depth);
  }
  let r = surface(
    g,
    `
 float d=1.-st.y;
 float u=st.x+.009*sin(d*21.-t*4.)+.012*(n(vec2(st.x*14.,d*7.-t*3.))-.5);
 float f=fb(vec2(u*42.,d*9.-t*4.2));
 float lane=n(vec2(u*16.,.26*t));
 float spray=smoothstep(.85,.99,d+.09*f);
 float edge=smoothstep(.0,.105,min(u,1.-u)+.05*(f-.5));
 float beam=1.-smoothstep(.02,.32,abs(u-.48+.06*sin(t)));
 vec3 c=mix(vec3(.025,.21,.29),vec3(.53,.94,1.),smoothstep(.21,.83,f+.17*lane));
 c+=vec3(1.,.78,.44)*(.43*beam*(1.-lane)+.55*smoothstep(.66,.86,f));
 c=mix(c,vec3(.89,1.,1.),spray*.87);
 gl_FragColor=vec4(c,edge*clamp(.19+.55*f+.32*lane+.3*spray-.2*beam,.1,.96));
 `,
  );
  r.position.set(coordX3, y, coordZ2);
  if (west) r.rotation.y = -Math.PI / 2;
  r.material.transparent = true;
  r.material.depthWrite = false;
  for (let j = 0; j < 20; j++) {
    let a = (hasard() - 0.5) * w,
      b = y + hasard() * 0.78,
      c = hasard();
    feu(
      coordX3 + (west ? -c : a),
      b,
      coordZ2 + (west ? a : c),
      0xadf6ff,
      1.7 + hasard() * 2.9,
    );
  }
  for (let j of [-1, 1]) {
    let a = j * w * 0.52;
    pose(
      pierre,
      coordX3 + (west ? 3.7 : a),
      y + h - 0.55,
      coordZ2 + (west ? a : -3.7),
      1.25,
      1.05,
      1.35,
      0x405862,
      new T.Quaternion(),
    );
  }
  let foam = surface(
    new T.PlaneGeometry(w * 1.65, 4.4).rotateX(-Math.PI / 2),
    `
 float radius=length((st-.5)*2.);
 float b=fb(v.xz*3.+t*.55);
 float f=.5+.5*cos(radius*26.-t*5.+b*7.);
 gl_FragColor=vec4(mix(vec3(.03,.36,.38),vec3(.84,1.,1.),b*f+.21), (1.-smoothstep(.27,1.,radius))*(.36+.55*f));
 `,
  );
  foam.position.set(coordX3, y + 0.105, coordZ2);
  foam.rotation.y = r.rotation.y;
  foam.material.transparent = true;
  foam.material.depthWrite = false;
}
falaise(1, 25, 10, 18);
chute(0, 38, 16, 6);
chute(6, 37, 13, 2.5);
chute(103, -54, 16, 4);
chute(110, -53, 13, 3);
var feuillage = texture(256, (i) => {
  for (let e = 0; e < 390; e++) {
    let valeur16 = tour * hasard(),
      n = 116 * Math.sqrt(hasard()),
      s = 128 + n * cos(valeur16),
      r = 128 + n * sin(valeur16) * 0.89;
    i.fillStyle = ["#7b9079", "#d0dca4", "#9bb380", "#e5edb6"][e % 4];
    i.beginPath();
    i.ellipse(s, r, 5 + hasard() * 8, 3 + hasard() * 3, valeur16, 0, tour);
    i.fill();
  }
});
var fronde = texture(256, (i) => {
  i.strokeStyle = "#efeeb9";
  i.lineWidth = 3;
  i.beginPath();
  i.moveTo(128, 256);
  i.lineTo(128, 0);
  i.stroke();
  for (let e = 0; e < 21; e++)
    for (let valeur17 of [-1, 1]) {
      let n = 248 - e * 11,
        s = valeur17 * (19 + 92 * sin((PI * (e + 5)) / 26));
      i.fillStyle = e % 2 ? "#b1ce8a" : "#e0eab8";
      i.beginPath();
      i.moveTo(128, n);
      i.quadraticCurveTo(128 + s * 0.43, n - 26, 128 + s, n - 45);
      i.quadraticCurveTo(128 + s * 0.51, n - 7, 128, n + 3);
      i.fill();
    }
});
var bouquet = modele(new T.PlaneGeometry(), feuillage);
var fougere = modele(new T.PlaneGeometry(), fronde);
for (let i of [bouquet, fougere]) {
  i.mat.side = T.DoubleSide;
  i.mat.alphaTest = 0.39;
}
var rot = (i, e, valeur18) =>
  new T.Quaternion().setFromEuler(new T.Euler(i, e, valeur18, "YXZ"));
function plante(x, z, r, c) {
  const y = sol(x, z);
  for (let j = 0; j < 6; j++) {
    const a = j * 2.4 + x,
      b = 0.45 + hasard() * 0.82,
      h = r * (0.62 + hasard() * 0.53);
    pose(
      fougere,
      x + sin(a) * sin(b) * h * 0.47,
      y + 0.47 * h * cos(b),
      z + cos(a) * sin(b) * h * 0.47,
      h * 0.62,
      h,
      1,
      c,
      rot(b, a, 0),
    );
  }
}
function champi(x, y, z, r, c) {
  tige(trait, new V(x, y - 0.05, z), new V(x, y + r, z), r * 0.09, 0xb5cddd);
  pose(ombrelle, x, y + r, z, r * 0.56, r * 0.38, r * 0.56, c);
  feu(x, y + r, z, c, r * 2.35);
}
function arbre(x, z, h, detail) {
  const y = sol(x, z),
    r = 0.064 * h,
    a = x * 0.4;
  obstacle(x, z, r * 1.12);
  const base = new V(x, y - 1.6, z),
    m = new V(x + r * sin(a), y + h * 0.46, z + r * cos(a)),
    sommet = new V(x - r, y + h * 0.89, z - r);
  courbe(bois, [base, m, sommet], r * 1.18, 0x514142, 5);
  for (let i = 0; i < 6; i++) {
    const b = i * 2.4 + a,
      u = cos(b),
      v = sin(b),
      p = x + r * u * 2.9,
      q = z + r * v * 2.9;
    if (detail) {
      courbe(
        bois,
        [
          new V(x, y + r * 2.7, z),
          new V(x + r * u * 1.25, y + 0.87, z + r * v * 1.25),
          new V(p, sol(p, q) - 0.5, q),
        ],
        r * 0.47,
        0x463537,
        5,
      );
      courbe(
        bois,
        [
          new V(x + r * u * 0.94, y - 1, z + r * v * 0.94),
          new V(m.x + 0.67 * r * u, m.y, m.z + 0.67 * r * v),
          sommet,
        ],
        r * 0.26,
        i % 2 ? 0x474137 : 0x544341,
        5,
      );
    }
    const fin = new V(
      x + h * 0.32 * u,
      y + h * (0.6 + 0.41 * hasard()),
      z + h * 0.32 * v,
    );
    courbe(
      bois,
      [m, new V(m.x + u * h * 0.19, m.y + h * 0.12, m.z + v * h * 0.19), fin],
      0.48 * r,
      0x382c36,
      3,
    );
    pose(
      couronne,
      fin.x,
      fin.y,
      fin.z,
      h * 0.225,
      h * 0.086,
      h * 0.22,
      i % 2 ? 0x205249 : 0x22423f,
    );
    for (let j = 0; j < (detail ? 12 : 3); j++) {
      const t = j * 2.4;
      pose(
        bouquet,
        fin.x + h * 0.185 * cos(t),
        fin.y + h * (hasard() - 0.5) * 0.11,
        fin.z + h * 0.18 * sin(t),
        h * 0.26,
        h * 0.23,
        1,
        j % 2 ? 0x42896e : 0x387656,
        rot(0.8 * hasard(), -t + 1.57, t * 0.21),
      );
    }
    if (detail && i % 2 === 0) {
      const l = fin.clone().lerp(m, 0.65);
      l.y -= h * (0.16 + 0.2 * hasard());
      courbe(trait, [m, l, fin], 0.086, 0x326046, 12);
      for (let j = 0; j < 10; j++) {
        const w = j * 0.47;
        pose(
          gemme,
          l.x + sin(j) * 0.16,
          l.y - w,
          l.z + 0.1 * cos(j),
          0.055,
          0.15,
          0.06,
          0x6ffbdc,
        );
      }
      feu(l.x, l.y, l.z, 0x52e6bf, 1.42);
    }
  }
  if (detail)
    for (let i = 0; i < 14; i++) {
      const b = i * 0.58 + x;
      pose(
        ombrelle,
        x + cos(b) * r,
        y + 1 + i * 0.36,
        z + r * sin(b),
        0.4,
        0.11,
        0.44,
        i % 4 ? 0x508d88 : 0x9fe5db,
      );
    }
}
for (let i of [
  [-16, 91, 35],
  [21, 88, 31],
  [-32, 84, 28],
  [23, 64, 29],
  [-6, 110, 34],
])
  arbre(...i, true);
{
  let saved = graine;
  for (let j = 0; j < 21; j++) {
    let a = j * 2.4,
      coordX4 = -64 + 20 * Math.cos(a),
      coordZ3 = 69 + 16 * Math.sin(a);
    if (coordX4 < -52 && Math.abs(coordZ3 - 69) > 5)
      arbre(coordX4, coordZ3, 10 + 6 * (1 + Math.sin(j * 3.4)), true);
  }
  graine = saved;
}
for (let i = 0; i < 610; i++) {
  let e = hasard() * 310 - 155,
    valeur22 = hasard() * 310 - 155;
  hypot(e, valeur22) > 163 ||
    Math.abs(e - riviere(valeur22)) < 6 ||
    !libre(e, valeur22, 5.6) ||
    (valeur22 > 28 && valeur22 < 105 && Math.abs(e) < 17) ||
    arbre(e, valeur22, 13 + hasard() * 23, i % 3 === 0);
}
for (let i = 0; i < 5600; i++) {
  let e = hasard() * 302 - 151,
    valeur23 = hasard() * 302 - 151,
    n = sol(e, valeur23);
  if (!(n < 0.08 || (e < -5 && e > -52 && valeur23 > 59 && valeur23 < 82)))
    if (i % 3 === 0)
      plante(e, valeur23, 0.58 + hasard() * 1.61, i % 2 ? 3638118 : 5019008);
    else if (i % 8 === 0)
      for (let s = 0; s < 4; s++)
        champi(
          e + sin(s) * 0.44,
          n - 0.12,
          valeur23 + 0.33 * cos(s),
          0.26 + hasard() * 0.73,
          i % 16 ? 5566703 : 13998591,
        );
    else
      pose(
        pierre,
        e,
        n - 0.16,
        valeur23,
        0.22 + hasard(),
        0.15 + 0.48 * hasard(),
        0.56,
        5399895,
      );
}
for (let i = 0; i < 850; i++) {
  let e = 100 - hasard() * 64,
    valeur24 = riviere(e) + (i % 2 ? 1 : -1) * (3.4 + hasard() * 7),
    n = sol(valeur24, e);
  n < -0.1 ||
    (i % 4 === 0
      ? plante(valeur24, e, 0.55 + hasard(), 4232558)
      : pose(
          pierre,
          valeur24,
          n - 0.12,
          e,
          0.2 + hasard() * 0.42,
          0.12 + hasard() * 0.26,
          0.48,
          5464164,
        ));
}
for (let i = 0; i < 36; i++) {
  let e = -2.6 + hasard() * 1.8,
    valeur25 = 96 + hasard() * 3;
  if (i % 9) {
    plante(e, valeur25, 1.35, 4229495);
  } else {
    champi(e, sol(e, valeur25), valeur25, 0.29 + hasard() * 0.45, 7274475);
  }
}
for (let i = 0; i < 95; i++) {
  let e = -109 + sin(i) * hasard() * 12,
    valeur26 = 29 + cos(i) * hasard() * 16;
  champi(e, sol(e, valeur26), valeur26, 0.36 + hasard(), 13203455);
}
for (let i = 0; i < 12; i++) {
  let e = i * 2.4,
    valeur27 = -5 + cos(e) * 3,
    n = 106 + sin(e) * 3,
    s = sol(valeur27, n) + 1.4 + sin(e * 3);
  pose(gemme, valeur27, s, n, 0.17, 0.48, 0.17, 16763764);
  feu(valeur27, s, n, 16752448, 2.4);
}
var herbes = texture(128, (i) => {
  for (let e = 0; e < 52; e++) {
    let valeur28 = hasard() * 128,
      n = hasard() * 93 + 20;
    i.fillStyle = ["#bdd889", "#94b670", "#536f4b"][e % 3];
    i.beginPath();
    i.moveTo(valeur28, 128);
    i.quadraticCurveTo(
      valeur28,
      128 - n * 0.65,
      valeur28 + sin(e) * 23,
      128 - n,
    );
    i.lineTo(valeur28 + 5, 128);
    i.fill();
  }
});
for (let i of [herbes, fronde, feuillage])
  i.wrapS = i.wrapT = T.ClampToEdgeWrapping;
var touffe = modele(new T.PlaneGeometry(), herbes);
touffe.mat.side = T.DoubleSide;
touffe.mat.alphaTest = 0.4;
for (let i = 0; i < 10500; i++) {
  let e =
      i < 2e3
        ? riviere(100 - i * 0.024) + (i % 2 ? 1 : -1) * (3.6 + hasard() * 11)
        : hasard() * 284 - 142,
    valeur29 = i < 2e3 ? 100 - i * 0.024 : hasard() * 284 - 142,
    n = sol(e, valeur29),
    s = 0.18 + hasard() * 0.52;
  if (n > 0.05) {
    pose(
      touffe,
      e,
      n + s * 0.39,
      valeur29,
      1.3 * s,
      s,
      1,
      i % 2 ? 6859138 : 5805687,
    );
  }
}
for (let [i, e, valeur30] of [
  [-8, 90, 1],
  [21, 88, -1],
  [-16, 73, 1],
  [23, 64, -1],
])
  for (let n = 0; n < 5; n++) {
    let s = i + valeur30 * (1 + n * 1.1),
      r = e - n * 0.4,
      o = 5 + hasard() * 6,
      a = new V(s, 14, r),
      l = new V(s + valeur30 * 2, o, r - 1),
      c = new V(i + valeur30 * 7, 16, r - 3);
    courbe(trait, [a, l, c], 0.092, 2374443, 16);
    for (let h = 0; h < 24; h++) {
      let u = o + 2.5 - h * 0.22,
        d = s + valeur30 * 2 + sin(h * 0.46) * 0.26;
      pose(
        fougere,
        d,
        u,
        r - 1,
        0.51,
        0.73,
        1,
        h % 3 ? 7059851 : 3570529,
        rot(0, h, PI),
      );
      if (h % 4 === 0) {
        feu(d, u, r - 1, 7405530, 0.52);
      }
    }
  }
var terre = new T.PlaneGeometry(410, 410, 410, 410).rotateX(-PI / 2);
var pos = terre.attributes.position;
var teintes = [];
var occlusion = new Float32Array(pos.count).fill(1);
for (let [i, e, valeur31] of ombres)
  for (let n = Math.floor(i - valeur31); n < i + valeur31; n++)
    for (let s = Math.floor(e - valeur31); s < e + valeur31; s++) {
      let r = (205 + s) * 411 + n + 205;
      occlusion[r] *= 0.27 + 0.73 * doux(0, valeur31, hypot(n - i, s - e));
    }
for (let i = 0; i < pos.count; i++) {
  let e = pos.getX(i),
    valeur32 = pos.getZ(i),
    n = sol(e, valeur32);
  pos.setY(i, n);
  let s = new C(4548932).lerp(new C(7956057), 1 - doux(0.05, 1.42, n));
  s.multiplyScalar(
    occlusion[i] *
      (0.9 + 0.38 * sin(e * 0.72) * cos(valeur32 * 0.34) + hasard() * 0.46),
  );
  teintes.push(...s.toArray());
}
terre.setAttribute("color", new T.Float32BufferAttribute(teintes, 3));
terre.computeVertexNormals();
var herbe = mousse.clone();
herbe.repeat.set(78, 78);
scene.add(
  new T.Mesh(
    terre,
    new T.MeshLambertMaterial({
      vertexColors: true,
      map: herbe,
    }),
  ),
);
function underVault(coordX5, coordZ4) {
  return coordX5 >= -50 && coordX5 <= -5 && coordZ4 >= 59 && coordZ4 <= 81;
}
{
  const stone = modele(new T.BoxGeometry(1, 1, 1), mousse),
    q = new T.Quaternion(),
    seed = graine;
  function block(coordX6, coordZ5, w, d, y, h) {
    pose(stone, coordX6, y, coordZ5, w, h, d, 0x243241, q);
  }
  function wall(coordX7, coordZ6, X, Z) {
    let count = Math.ceil(hypot(X - coordX7, Z - coordZ6) / 1.5);
    block(
      (coordX7 + X) / 2,
      (coordZ6 + Z) / 2,
      Math.abs(X - coordX7) + 4,
      Math.abs(Z - coordZ6) + 4,
      4,
      11,
    );
    for (let j = 0; j <= count; j++) {
      let a = coordX7 + ((X - coordX7) * j) / count,
        b = coordZ6 + ((Z - coordZ6) * j) / count;
      obstacle(a, b, 2.52);
      pose(
        pierre,
        a,
        4.7,
        b,
        3.15,
        8 + hasard() * 4,
        3.12,
        j % 2 ? 0x425265 : 0x354455,
      );
      pose(couronne, a, 10.6 + sin(j), b, 3.6, 3.8, 3.7, 0x354e45);
    }
  }
  wall(-38, 61, -7, 61);
  wall(-38, 61, -38, 64);
  wall(-38, 74, -38, 79);
  block(-38, 69, 4, 9, 9, 3);
  wall(-38, 64, -49, 64);
  wall(-38, 74, -49, 74);
  for (let j = 0; j < 12; j++) {
    let coordX8 = -38 - j,
      y = ledgeY(coordX8);
    block(coordX8, 69, 1.2, 12, y + 6.4, 3);
    for (let d of [-1, 1])
      pose(pierre, coordX8, y + 4, 69 + d * 5.2, 2.4, 6.8, 2.78, 0x354858, q);
    pose(pierre, coordX8, y + 7.6, 69, 3.8, 2.35, 6.4, 0x385350, q);
  }
  const pier = new T.BufferGeometry();
  pier.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        -48, 8, 65, -48, 8, 73, -60, 8, 69, -48, 3, 66, -48, 3, 72, -60, 7.4,
        69, -54, 5.7, 69,
      ],
      3,
    ),
  );
  pier.setIndex([
    0, 2, 1, 0, 3, 2, 3, 5, 2, 1, 2, 4, 4, 2, 5, 3, 4, 6, 6, 4, 5, 6, 5, 3, 0,
    1, 3, 3, 1, 4,
  ]);
  pier.computeVertexNormals();
  scene.add(
    new T.Mesh(
      pier,
      new T.MeshLambertMaterial({
        color: 0x778784,
        side: T.DoubleSide,
        flatShading: true,
      }),
    ),
  );
  for (let j = -2; j <= 2; j++)
    pose(pierre, -49, 1, 69 + j * 1.7, 2.3, 6.6, 2.1, 0x374855, q);
  chute(-53, 69, 15.4, 10, true);
  const pathLight = surface(
    new T.PlaneGeometry(19, 5, 38, 1).rotateX(-Math.PI / 2),
    `
 float u=st.y+.05*sin(st.x*8.+t);
 float rays=n(vec2(u*16.,.26*t));
 float shimmer=fb(v.xz*vec2(1.2,3.)+vec2(-t*1.3,t*.35));
 float a=(1.-smoothstep(.13,.51,abs(u-.5)))*(1.-smoothstep(.08,1.,st.x));
 gl_FragColor=vec4(mix(vec3(.18,.86,.97),vec3(1.,.82,.43),shimmer),a*(.21+.53*(1.-rays)+.22*shimmer));
 `,
  );
  pathLight.position.set(-44, 0, 69);
  const glowPos = pathLight.geometry.attributes.position;
  for (let j = 0; j < glowPos.count; j++)
    glowPos.setY(j, ledgeY(glowPos.getX(j) - 44) + 0.074);
  pathLight.material.transparent = true;
  pathLight.material.depthWrite = false;
  pathLight.material.blending = T.AdditiveBlending;
  for (let j = -2; j <= 2; j++)
    feu(-51.5, 10.6 - 0.32 * j * j, 69 + j, 0xffedb5, 5.2);
  for (let j of [-1, 1]) feu(-12 + j * 2, 3, 80, 0x70ffe9, 4.2);
  wall(-7, 61, -7, 79);
  wall(-38, 79, -17, 79);
  wall(-17, 79, -17, 75);
  wall(-17, 75, -24, 75);
  block(-22.5, 70, 35, 22, 10, 5);
  for (let coordX9 = -37; coordX9 <= -7; coordX9 += 4)
    for (let coordZ7 = 62; coordZ7 <= 79; coordZ7 += 4) {
      pose(
        pierre,
        coordX9,
        9,
        coordZ7,
        5,
        1.8 + hasard() * 1.25,
        4.7,
        0x303c50,
      );
      pose(pierre, coordX9, 12, coordZ7, 6, 3 + hasard() * 6, 5.4, 0x415564);
      pose(couronne, coordX9, 15, coordZ7, 4.7, 2.8, 4.2, 0x345349);
    }
  for (let [coordX0, coordZ8] of [
    [-3, 95],
    [-6, 90],
    [-9, 86],
    [-14, 82],
    [-10, 81],
    [-14, 77],
    [-10, 74],
    [-11, 66],
    [-16, 65],
    [-20, 71],
    [-25, 65],
    [-33, 75],
    [-35, 66],
  ]) {
    let col = coordX0 < -18 ? 0xce92ff : 0x66ffe2,
      y = sol(coordX0, coordZ8);
    for (let j = -1; j <= 1; j++) {
      let h = (j ? 0.48 : 1) * (coordZ8 > 84 ? 0.38 : 1.15);
      pose(
        gemme,
        coordX0 + j * 0.34,
        y + h * 0.45,
        coordZ8 + 0.25 * j,
        0.18,
        h * 0.66,
        0.2,
        col,
      );
    }
    feu(coordX0, y + 0.62, coordZ8, col, 2.5);
  }
  graine = seed;
}
for (let { geo: i, mat: e, items: valeur33 } of lots.values()) {
  let n = new Map();
  for (let s of valeur33) {
    let r = s[0].elements,
      o = Math.floor(r[12] / 56) + "," + Math.floor(r[14] / 56);
    n.has(o) || n.set(o, []);
    n.get(o).push(s);
  }
  for (let s of n.values()) {
    let r = new T.InstancedMesh(i, e, s.length);
    s.forEach(([o, a], l) => {
      r.setMatrixAt(l, o);
      r.setColorAt(l, a);
    });
    scene.add(r);
  }
}
lots.clear();
var brume = new T.InstancedMesh(
  new T.PlaneGeometry(),
  new T.MeshBasicMaterial({
    map: halo,
    opacity: 0.22,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  }),
  lueurs.length,
);
lueurs.forEach((i, e) => brume.setColorAt(e, new C(i[3])));
scene.add(brume);
brume.frustumCulled = false;
var pollen = new T.BufferGeometry();
var grains = [];
for (let i = 0; i < 2400; i++) {
  let e = hasard() * 250 - 125,
    valeur34 = hasard() * 250 - 125;
  grains.push(e, sol(e, valeur34) + hasard() * 6, valeur34);
}
pollen.setAttribute("position", new T.Float32BufferAttribute(grains, 3));
var essaim = new T.Points(
  pollen,
  new T.PointsMaterial({
    size: 0.24,
    color: 16770721,
    map: halo,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }),
);
scene.add(essaim);

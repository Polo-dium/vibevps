// Scène, éclairage, shaders du ciel et modèles partagés.
var el = (i) => document.getElementById(i);
var { sin: sin, cos: cos, hypot: hypot, PI: PI } = Math;
var tour = 2 * PI;
var graine = 19931021;
function hasard() {
  graine = (Math.imul(graine, 1664525) + 1013904223) >>> 0;
  return graine / 4294967296;
}
var scene = new T.Scene();
var vue = new T.PerspectiveCamera(69, 1, 0.08, 600);
var rendu;
try {
  rendu = new T.WebGLRenderer({
    antialias: true,
  });
} catch (i) {
  throw (
    (el("but").textContent =
      "Ouvre ce fichier dans un navigateur compatible WebGL 2."),
    i
  );
}
document.body.appendChild(rendu.domElement);
let detailV5 = true;
document.getElementById("qualite").onclick = function () {
  detailV5 = !detailV5;
  this.textContent = detailV5 ? "Rendu HD" : "Rendu fluide";
  taille();
};
function taille() {
  rendu.setPixelRatio(
    Math.min(
      detailV5 ? 2 : 1.5,
      devicePixelRatio,
      Math.sqrt((detailV5 ? 300e4 : 175e4) / (innerWidth * innerHeight)),
    ),
  );
  rendu.setSize(innerWidth, innerHeight);
  vue.aspect = innerWidth / innerHeight;
  vue.updateProjectionMatrix();
}
onresize = taille;
taille();
var V = T.Vector3;
var C = T.Color;
var haut = new V(0, 1, 0);
var axe = new T.Object3D();
var clamp = T.MathUtils.clamp;
var doux = (i, e, valeur) => T.MathUtils.smoothstep(valeur, i, e);
var temps = {
  value: 0,
};
scene.fog = new T.FogExp2(7838894, 0.0105);
scene.add(new T.HemisphereLight(14544895, 9598602, 1.42));
var soleil = new T.DirectionalLight(16772035, 2.13);
soleil.position.set(45, 50, -22);
scene.add(soleil);
var bruit = `
float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float n(vec2 p){
 vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fb(vec2 p){return .54*n(p)+.26*n(p*2.15)+.13*n(p*4.2)+.07*n(p*8.6);}
`;
function surface(geo, fragment) {
  const m = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: {
        t: temps,
      },
      vertexShader: `varying vec3 v;varying vec2 st;void main(){st=uv;v=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);}`,
      fragmentShader:
        `varying vec3 v;varying vec2 st;uniform float t;` +
        bruit +
        `void main(){` +
        fragment +
        `
 #include <colorspace_fragment>
 }`,
    }),
  );
  scene.add(m);
  return m;
}
var ciel = surface(
  new T.SphereGeometry(460, 48, 32),
  `
 vec3 d=normalize(v-cameraPosition);
 vec3 c=vec3(.00012,.00023,.00054);
 vec3 grid=d*161.;
 vec3 cell=floor(grid);
 float seed=hash(cell.xy+cell.z*vec2(23.3,18.7));
 vec3 dist=fract(grid)-.5;
 float point=dot(dist,dist);
 c+=mix(vec3(.54,.74,1.),vec3(1.,.82,.57),fract(seed*713.))*smoothstep(.963,1.,seed)*exp(-point*24.)*2.;
 c+=vec3(.032,.061,.084)*exp(-abs(d.y)*29.);
 vec3 axis=normalize(vec3(0.,.91,-1.));
 float front=dot(axis,d);
 c*=.64;
 if(front>.15){
 vec2 q=vec2(d.x,dot(d,cross(vec3(1,0,0),axis)))/front;
 q=mat2(.99,.14,-.14,.99)*q;
 float R=length(q);
 float A=atan(q.y,q.x+.00001);
 float edge=abs(R-.465);
 float fil=fb(vec2(115.*R,3.*sin(A-t*.055)+8.*R));
 vec3 amber=mix(vec3(1.,.34,.12),vec3(1.,.79,.52),fil);
 c=mix(vec3(.001,.002,.006),c,smoothstep(.462,.54,R));
 c+=amber*(.14*exp(-edge*16.)+1.6*exp(-edge*210.)+fil*exp(-abs(R-.505)*32.))*(.95-.4*cos(A));
 c=mix(vec3(0.),c,smoothstep(.372,.463,R)); float band=q.y+.08+.06*exp(-4.*q.x*q.x);
 float streak=fb(vec2(q.x*4.+t*.12,band*85.+.3*sin(q.x*10.)));
 float energy=(.34+streak*streak*2.)*(1.-smoothstep(.38,1.9,abs(q.x)));
 c+=energy*amber*(1.9*exp(-abs(band)*52.)+.071*exp(-abs(band)*25.));
 for(int j=0;j<3;j++){
 float phase=fract(.034*t+float(j)*.34);
 float h=1.25-.77*phase;
 float hand=j==1?-1.:1.;
 float side=j==2?-1.:1.;
 vec2 delta=vec2(q.x*hand-h, q.y-side*(.09+.44*(h-.48))-.04*float(j));
 delta.y-=side*delta.x*(.44+.25*delta.x);
 float pull=smoothstep(.22,1.,phase);
 float size=.035-.016*pull;
 vec2 body=delta/vec2(size*(1.+3.*pull),size);
 float rr=dot(body,body);
 float fade=smoothstep(.0,.13,phase)*(1.-smoothstep(.91,1.,phase));
 vec3 dust=mix(vec3(.25,.55,.88),vec3(1.,.43,.13),pull);
 if(rr<1.){
 float face=max(0.,dot(vec3(body,sqrt(1.-rr)),normalize(vec3(-1.,-.3,.38))));
 c=mix(c,dust*(.032+face*(.45+.7*n(body*6.))),fade);
 }
 c+=dust*fade*exp(-abs(delta.y)*180.-abs(delta.x)*9.)*smoothstep(.01,.08,delta.x);

 }
 }
  vec3 centre=normalize(vec3(.28,.55,-1.));
 vec3 u=normalize(cross(centre,vec3(0,1,0)));
 vec2 p=vec2(dot(d,u),dot(d,cross(u,centre)));
 p=mat2(.93,-.365,.365,.93)*p;
 float r=length(p)/.079;
 float b=length(p*vec2(1.,5.))/.079;
 if(dot(d,centre)>.8){
 c+=vec3(.36,.29,.2)*exp(-abs(r-1.)*7.);
 if(r<1.){
 float z=sqrt(1.-r*r);
 float y=p.y*94.+z*1.25+.32*fb(p*34.);
 float f=fb(vec2(p.x*7.,y*3.));
 vec3 bande=mix(vec3(.34,.21,.17),vec3(1.,.88,.69),smoothstep(.18,.73,f));
 bande=mix(bande,vec3(.38,.54,.67),smoothstep(.44,.8,fb(vec2(p.x*2.,y))));
 c=.086+(.18+.83*max(0.,dot(vec3(p/.079,z),normalize(vec3(-.72,.6,.35)))))*bande+vec3(.34,.57,.73)*pow(1.-z,3.);
 }
 if((r>1.||p.y<0.)&&b>1.24&&b<2.03){
 float dens=(.45+.4*n(vec2(122.*b,0.)))*smoothstep(1.24,1.47,b)*(1.-smoothstep(1.9,2.03,b));
 c=mix(c,vec3(.98,.83,.68),dens*smoothstep(.008,.025,abs(b-1.79)));
 }
 }
 float lune=length(d-normalize(vec3(-.64,.52,-1.)));
 c+=vec3(.9,.8,.7)*(1.-smoothstep(.024,.026,lune))*smoothstep(-.50,-.475,d.x);
 gl_FragColor=vec4(c,1.);
`,
);
ciel.material.depthWrite = false;
ciel.renderOrder = -5;
// Textures procédurales, réutilisées sur toutes les instances.
function texture(n, dessine) {
  const a = document.createElement("canvas");
  a.width = a.height = n;
  dessine(a.getContext("2d"), n);
  const m = new T.CanvasTexture(a);
  m.colorSpace = T.SRGBColorSpace;
  m.wrapS = m.wrapT = T.RepeatWrapping;
  return m;
}
var ecorce = texture(512, (i, e) => {
  i.fillStyle = "#b9b1a3";
  i.fillRect(0, 0, e, e);
  for (let valeur4 = 0; valeur4 < 2700; valeur4++) {
    let n = hasard() * e,
      s = hasard() * e - 95;
    i.beginPath();
    i.moveTo(n, s);
    i.quadraticCurveTo(
      n + hasard() * 12,
      s + 50,
      n + sin(n) * 6,
      s + hasard() * 190,
    );
    i.lineWidth = hasard() * 4;
    i.strokeStyle = valeur4 % 3 ? "#1a121331" : "#fff3ce52";
    i.stroke();
  }
});
var mousse = texture(512, (i, e) => {
  i.fillStyle = "#b8bfb3";
  i.fillRect(0, 0, e, e);
  for (let valeur5 = 0; valeur5 < 38e3; valeur5++) {
    let n = valeur5 < 2400 ? 9 : 2;
    i.fillStyle = valeur5 % 2 ? "#ffffff33" : "#1a252644";
    i.fillRect(hasard() * e, hasard() * e, n, n);
  }
});
var lots = new Map();
var murs = [];
var ombres = [];
function modele(geo, map = null, clair = false) {
  const mat = clair ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial();
  if (map) mat.map = map;
  const lot = {
    geo,
    mat,
    items: [],
  };
  lots.set(lot, lot);
  return lot;
}
var pierre = modele(new T.DodecahedronGeometry(1, 0), mousse);
var bois = modele(new T.CylinderGeometry(0.76, 1, 1, 9), ecorce);
var couronne = modele(new T.IcosahedronGeometry(1, 1), mousse);
var trait = modele(new T.CylinderGeometry(0.65, 1, 1, 5));
var gemme = modele(new T.OctahedronGeometry(), null, true);
var ombrelle = modele(
  new T.SphereGeometry(1, 10, 5, 0, tour, 0, PI / 2),
  null,
  true,
);
var peauChapeau = texture(128, (i, e) => {
  let valeur7 = i.createLinearGradient(0, 0, 0, e);
  valeur7.addColorStop(0, "#366691");
  valeur7.addColorStop(0.76, "#82d5d9");
  valeur7.addColorStop(1, "#e1ffff");
  i.fillStyle = valeur7;
  i.fillRect(0, 0, e, e);
  i.fillStyle = "#fffa";
  for (let n = 0; n < 46; n++) {
    i.beginPath();
    i.arc(64 + 62 * sin(n * 18), 95 + 30 * sin(n * 11), 1.2, 0, tour);
    i.fill();
  }
});
ombrelle.mat.map = peauChapeau;
function pose(l, x, y, z, a, b, c, col, q) {
  axe.position.set(x, y, z);
  axe.scale.set(a, b, c);
  if (q) axe.quaternion.copy(q);
  else axe.rotation.set(0, hasard() * tour, 0);
  axe.updateMatrix();
  l.items.push([axe.matrix.clone(), new C(col)]);
}
function tige(l, a, b, r, c) {
  const d = b.clone().sub(a);
  pose(
    l,
    (a.x + b.x) / 2,
    (a.y + b.y) / 2,
    (a.z + b.z) / 2,
    r,
    d.length() * 1.08,
    r,
    c,
    new T.Quaternion().setFromUnitVectors(haut, d.normalize()),
  );
}
function courbe(l, points, r, c, n = 8) {
  const ligne = new T.CatmullRomCurve3(points).getPoints(n);
  for (let j = 0; j < n; j++)
    tige(l, ligne[j], ligne[j + 1], r * (1 - (0.67 * j) / n), c);
}
var halo = texture(64, (i) => {
  let e = i.createRadialGradient(32, 32, 0, 32, 32, 32);
  e.addColorStop(0, "#fff");
  e.addColorStop(0.24, "#ffffff70");
  e.addColorStop(1, "#ffffff00");
  i.fillStyle = e;
  i.fillRect(0, 0, 64, 64);
});
var lueurs = [];
function feu(x, y, z, c, r) {
  lueurs.push([x, y, z, c, r]);
}

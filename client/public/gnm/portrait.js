// Portrait expérimental. Un seul maillage, une passe, aucune caméra ni capture micro.
const sommet = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in float zone;
layout(location=2) in vec3 bouche;
layout(location=3) in vec3 yeux;
layout(location=4) in vec3 sourire;
layout(location=5) in vec3 sourcil;
layout(location=6) in vec3 regard;
uniform vec4 pose;
uniform vec2 direction;
out vec3 p;
out vec3 couleur;
void main(){
  p = point * .00001 + .0003 * (pose.x*bouche + pose.y*yeux + pose.z*sourire +
      pose.w*sourcil + direction.x*regard);
  p -= vec3(0.,.039,.042);
  float c=cos(direction.y), s=sin(direction.y);
  p.xz=mat2(c,-s,s,c)*p.xz;
  gl_Position=vec4(p.x*7.6,p.y*7.6,-p.z*4.,1.);
  couleur=vec3(.88,.58,.41);
  if(zone>0.) couleur=vec3(.64,.27,.22);
  if(zone>2.) couleur=vec3(.19,.055,.04);
  if(zone>5.) couleur=vec3(.96,.95,.87);
  if(zone>7.) couleur=vec3(.11,.29,.26);
  if(zone>8.) couleur=vec3(.025);
  // Sourcils et barbe poivre et sel dans les coordonnées au repos.
  vec3 q=point*.00001;
  float x=abs(q.x);
  float arcade=.074+.006*cos((x-.034)*90.);
  if(q.z>.077 && x>.012 && x<.054 && abs(q.y-arcade)<.004)
    couleur=vec3(.18,.12,.09);
  if(zone==0. && q.z>.045 && q.y>-.073 &&
     (q.y<-.028+max(0.,x-.022)*1.25 || (x<.029 && q.y<-.003-x*.24 && q.y>-.021)))
    couleur=mix(vec3(.20,.17,.16),vec3(.42,.37,.31),fract(x*1200.));
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 p;
in vec3 couleur;
uniform bool pliny;
out vec4 pixel;
void main(){
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  float lum=.44+.56*max(0.,dot(n,normalize(vec3(-.6,.8,.65))));
  vec3 rgb=couleur*lum+vec3(.22,.13,.06)*pow(1.-abs(n.z),2.);
  if(pliny){
    float v=dot(couleur,vec3(.3,.55,.15))*lum;
    rgb=mix(vec3(.015,.05,.14),vec3(.36,1.,.96),v)
       + vec3(.12,.48,.75)*pow(1.-abs(n.z),2.);
    rgb*=.94+.06*sin(gl_FragCoord.y*1.6);
  }
  pixel=vec4(rgb,1.);
}`;

async function modele() {
  const reponse = await fetch(new URL('./tete.bin.gzdata', import.meta.url));
  if (!reponse.ok) throw Error('Modèle indisponible');
  const flux = reponse.body.pipeThrough(new DecompressionStream('gzip'));
  const octets = await new Response(flux).arrayBuffer();
  const [version, n, taille] = new Uint32Array(octets, 0, 3);
  if (version !== 4 || !n || n > 65535 || taille % 3 || octets.byteLength !== 12 + n*22 + taille*2)
    throw Error('Format de tête incorrect');
  return { octets, n, taille };
}

export async function portrait(nom, pliny = false) {
  const { octets, n, taille } = await modele();
  const boite = document.createElement('aside');
  boite.style.cssText = 'position:fixed;top:max(12px,env(safe-area-inset-top));right:12px;z-index:10001;width:clamp(112px,23vmin,200px);background:radial-gradient(ellipse at 42% 42%,#23405a,#080e1a);border:1px solid #ffffff38;border-radius:20px;overflow:hidden;color:white;font:600 13px system-ui;box-shadow:0 10px 32px #0005;pointer-events:none';
  const toile = document.createElement('canvas');
  toile.width = toile.height = 384;
  toile.style.cssText = 'width:100%;display:block';
  const titre = document.createElement('div');
  titre.textContent = nom;
  titre.style.cssText = 'padding:7px 12px;background:#060c18;letter-spacing:1px';
  const fermer = document.createElement('button');
  fermer.textContent = '×';
  fermer.setAttribute('aria-label', 'Masquer le visage');
  fermer.style.cssText = 'pointer-events:auto;position:absolute;right:0;top:0;width:36px;height:36px;color:white;background:#0006;border:0;border-radius:50%;font:22px system-ui;cursor:pointer';
  boite.append(toile, titre, fermer);
  const gl = toile.getContext('webgl2', { antialias:true });
  if (!gl) throw Error('WebGL 2 indisponible');
  const prog = gl.createProgram();
  for (const [type, texte] of [[gl.VERTEX_SHADER,sommet],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, texte);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(prog, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.enable(gl.DEPTH_TEST);
  const tampon = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon);
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(octets,12,n*22), gl.STATIC_DRAW);
  for (let i=0; i<7; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i===1 ? 1 : 3, [gl.SHORT,gl.UNSIGNED_BYTE][i] ?? gl.BYTE,
      false, 0, i===0 ? 0 : i===1 ? 6*n : (7+3*(i-2))*n);
  }
  const indices = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(octets,12+n*22),gl.STATIC_DRAW);
  const pose = gl.getUniformLocation(prog,'pose');
  const direction = gl.getUniformLocation(prog,'direction');
  gl.uniform1i(gl.getUniformLocation(prog,'pliny'),Number(pliny));
  let lecture = null, cadre = 0, avant = -100, bouche = 0, cible = 0, actif = false;
  const reduit = matchMedia('(prefers-reduced-motion: reduce)');
  function suivre(e) { cible = (e.clientX/innerWidth - .5)*1.5; }
  function dessiner(t) {
    cadre = requestAnimationFrame(dessiner);
    if (t-avant < 32) return;
    avant=t;
    const temps = t/1000;
    const fixe = reduit.matches;
    const niveau = lecture ? lecture() : 0;
    bouche += .52*(niveau-bouche);
    const clin = Math.max(0,1-Math.abs(temps%3.7-2)/.115);
    const tour = fixe ? 0 : .15*Math.sin(temps*.9)+cible*.22;
    gl.uniform4f(pose, fixe ? 0 : bouche, fixe ? 0 : clin,
      lecture ? .36 : .12, lecture && !fixe ? .55+.3*Math.sin(temps*3) : .08);
    gl.uniform2f(direction, fixe ? 0 : cible, tour);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, taille, gl.UNSIGNED_SHORT, 0);
  }
  function masquer() {
    actif=false;
    lecture=null;
    bouche=0;
    cancelAnimationFrame(cadre);
    window.removeEventListener('pointermove', suivre);
    boite.remove();
  }
  fermer.onclick=masquer;
  return {
    montrer() {
      if (actif) return;
      actif=true;
      document.body.append(boite);
      window.addEventListener('pointermove', suivre);
      cadre=requestAnimationFrame(dessiner);
    },
    parler(niveau) { lecture=niveau; },
    masquer,
  };
}

// Repli sans accès au signal (synthèse du navigateur) : cadence indicative.
export function rythme() {
  const t=performance.now()/1000;
  return .08+.47*Math.abs(Math.sin(t*15)*Math.cos(t*5));
}

// Énergie sur 25 ms de la seule voix. Aucun branchement sur la sortie audio.
export function enveloppe(tampon, horloge) {
  const pcm = tampon.getChannelData(0);
  const largeur = Math.ceil(tampon.sampleRate * .025);
  return () => {
    const debut = Math.max(0, Math.floor(horloge()*tampon.sampleRate));
    const fin = Math.min(debut+largeur, pcm.length);
    let somme = 0;
    for (let i=debut; i<fin; i++) somme += pcm[i]*pcm[i];
    return Math.min(.85, Math.sqrt(somme/largeur)*5);
  };
}

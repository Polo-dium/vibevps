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

// Nom versionné : les fichiers publics sont gardés un an par les navigateurs.
const MODELE = '/gnm/tete-v4.bin.gzdata';

async function modele() {
  const reponse = await fetch(MODELE);
  if (!reponse.ok) throw Error('Modèle indisponible');
  const flux = reponse.body.pipeThrough(new DecompressionStream('gzip'));
  const octets = await new Response(flux).arrayBuffer();
  const [version, n, taille] = new Uint32Array(octets, 0, 3);
  if (version !== 4 || !n || n > 65535 || taille % 3 || octets.byteLength !== 12 + n*22 + taille*2)
    throw Error('Format de tête incorrect');
  return { octets, n, taille };
}

// Approche exponentielle : même mouvement à 20, 60 ou 120 images par seconde.
export function lisser(valeur, cible, dt, duree) {
  return cible + (valeur - cible) * Math.exp(-dt / duree);
}

function programme(gl) {
  const prog = gl.createProgram();
  for (const [type, texte] of [[gl.VERTEX_SHADER,sommet],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, texte);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader) ?? 'Contexte perdu');
    gl.attachShader(prog, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog) ?? 'Contexte perdu');
  return prog;
}

// `surPerte` : le navigateur a repris le contexte (mémoire vidéo d'un téléphone).
// Le portrait s'efface tout seul ; l'appelant en recrée un au prochain dialogue.
export async function portrait(nom, { pliny = false, surPerte } = {}) {
  // Appareil incompatible : le dire AVANT de télécharger le modèle.
  if (!('DecompressionStream' in window)) throw Error('Décompression indisponible');
  const toile = document.createElement('canvas');
  // Taille affichée × densité : 384 points partout en dessinaient jusqu'à 10 fois trop.
  toile.width = toile.height = Math.min(384, Math.round(170 * Math.min(2, devicePixelRatio || 1)));
  toile.style.cssText = 'width:100%;display:block';
  const gl = toile.getContext('webgl2', { antialias:true, powerPreference:'default' });
  if (!gl) throw Error('WebGL 2 indisponible');
  const rendre = () => gl.getExtension('WEBGL_lose_context')?.loseContext();
  let prog, taille;
  try {
    const m = await modele();
    taille = m.taille;
    prog = programme(gl);
    gl.useProgram(prog);
    gl.enable(gl.DEPTH_TEST);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(m.octets,12,m.n*22), gl.STATIC_DRAW);
    for (let i=0; i<7; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i===1 ? 1 : 3, [gl.SHORT,gl.UNSIGNED_BYTE][i] ?? gl.BYTE,
        false, 0, i===0 ? 0 : i===1 ? 6*m.n : (7+3*(i-2))*m.n);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.octets,12+m.n*22), gl.STATIC_DRAW);
  } catch (e) { rendre(); throw e; }
  const uPose = gl.getUniformLocation(prog,'pose');
  const uDirection = gl.getUniformLocation(prog,'direction');
  gl.uniform1i(gl.getUniformLocation(prog,'pliny'),Number(pliny));

  // Posé au-dessus du panneau de dialogue qui l'accueille (`montrer(hote)`) :
  // en haut de l'écran il couvrait les messages et des boutons tactiles.
  const boite = document.createElement('aside');
  boite.className = 'portrait-gnm';
  boite.style.cssText = 'position:absolute;bottom:calc(100% + 6px);left:4px;width:clamp(84px,24vmin,170px);background:radial-gradient(ellipse at 42% 42%,#23405a,#080e1a);border:1px solid #ffffff38;border-radius:14px;overflow:hidden;color:white;box-shadow:0 10px 32px #0005;pointer-events:none';
  toile.setAttribute('role', 'img');
  toile.setAttribute('aria-label', `Visage de ${nom}`);
  const fermer = document.createElement('button');
  fermer.type = 'button';
  fermer.textContent = '×';
  fermer.setAttribute('aria-label', 'Masquer le visage');
  fermer.style.cssText = 'pointer-events:auto;position:absolute;right:0;top:0;width:36px;height:36px;min-width:0;margin:0;padding:0;color:white;background:#0006;border:0;border-radius:50%;font:22px system-ui;cursor:pointer';
  boite.append(toile, fermer);

  let lecture = null, cadre = 0, avant = 0, actif = false, mort = false;
  let bouche = 0, sourire = .12, sourcil = .08, yeux = 0, tete = 0, cible = 0;
  const reduit = matchMedia('(prefers-reduced-motion: reduce)');
  // La souris seulement : au doigt, le regard partait vers le joystick ou le
  // bouton touché. Sans souris il regarde le joueur.
  function suivre(e) { if (e.pointerType === 'mouse') cible = (e.clientX/innerWidth - .5)*1.5; }
  function dessiner(t) {
    cadre = requestAnimationFrame(dessiner);
    if (t-avant >= 32) image(t);
  }
  function image(t) {
    const dt = Math.min(.25, (t-avant)/1000);
    avant = t;
    const temps = t/1000;
    const fixe = reduit.matches;
    const niveau = lecture ? lecture() : 0;
    // La mâchoire s'ouvre plus vite qu'elle ne se ferme ; le reste du visage
    // glisse d'une expression à l'autre au lieu de sauter.
    bouche = lisser(bouche, niveau, dt, niveau > bouche ? .03 : .065);
    sourire = lisser(sourire, lecture ? .36 : .12, dt, .22);
    sourcil = lisser(sourcil, lecture && !fixe ? .45+.25*Math.sin(temps*2.1) : .08, dt, .2);
    // petits écarts du regard, puis retour sur l'interlocuteur
    const ecart = fixe || Math.sin(temps*.7+Math.sin(temps*.31)*2) < .82 ? 0 : .3*Math.sign(Math.sin(temps*1.7));
    yeux = lisser(yeux, fixe ? 0 : Math.max(-.75, Math.min(.75, cible+ecart)), dt, .05);
    tete = lisser(tete, fixe ? 0 : .07*Math.sin(temps*.9)+cible*.22, dt, .25);
    const clin = Math.max(0,1-Math.abs(temps%3.7-2)/.115);
    gl.uniform4f(uPose, fixe ? 0 : bouche, fixe ? 0 : clin, sourire, sourcil);
    gl.uniform2f(uDirection, yeux, tete);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, taille, gl.UNSIGNED_SHORT, 0);
  }
  function masquer() {
    actif = false;
    lecture = null;
    bouche = 0;
    cancelAnimationFrame(cadre);
    window.removeEventListener('pointermove', suivre);
    boite.remove();
  }
  fermer.onclick = masquer;
  toile.addEventListener('webglcontextlost', () => {
    if (mort) return;
    mort = true;
    masquer();
    surPerte?.();
  });
  return {
    montrer(hote = document.body) {
      if (mort) return;
      if (boite.parentNode !== hote) {
        hote.append(boite);
        image(performance.now()); // un canevas déplacé ou vide le resterait jusqu'à l'image suivante
      }
      if (actif) return;
      actif = true;
      avant = performance.now();
      window.addEventListener('pointermove', suivre);
      cadre = requestAnimationFrame(dessiner);
    },
    visible: () => actif,
    parler(niveau) { lecture = niveau; },
    masquer,
    // Rend le contexte et ses tampons au GPU.
    liberer() { mort = true; masquer(); rendre(); },
  };
}

// Repli sans accès au signal (synthèse du navigateur) : cadence indicative.
export function rythme() {
  const t=performance.now()/1000;
  return .08+.47*Math.abs(Math.sin(t*15)*Math.cos(t*5));
}

// Énergie sur 25 ms de la seule voix. Aucun branchement sur la sortie audio.
// L'ouverture est rapportée au niveau PROPRE de la réplique : avec un gain
// fixe, une voix forte gardait la bouche grande ouverte et une voix basse ne
// la bougeait presque pas.
export function enveloppe(tampon, horloge) {
  const pcm = tampon.getChannelData(0);
  const largeur = Math.ceil(tampon.sampleRate * .025);
  const energie = (debut) => {
    const fin = Math.min(debut+largeur, pcm.length);
    let somme = 0;
    for (let i=debut; i<fin; i++) somme += pcm[i]*pcm[i];
    return Math.sqrt(somme/largeur);
  };
  const niveaux = [];
  for (let i=0; i<pcm.length; i+=largeur) niveaux.push(energie(i));
  const pic = niveaux.reduce((a,b) => Math.max(a,b), 0);
  const parles = niveaux.filter(v => v > pic*.1).sort((a,b) => a-b);
  const fort = parles[Math.floor(parles.length*.92)] ?? 0;
  return () => {
    const t = horloge();
    if (!(t >= 0) || fort < .002) return 0;
    const r = energie(Math.floor(t*tampon.sampleRate)) / fort;
    return .85 * Math.min(1, Math.max(0, (r-.06)/.94));
  };
}

// Retard entre l'horloge audio et ce que l'on entend (casque Bluetooth : 0,2 s).
export function retardAudio(ac) {
  const r = ac.outputLatency || ac.baseLatency || 0;
  return r > 0 && r < 1 ? r : 0;
}

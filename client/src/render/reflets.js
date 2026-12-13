import * as THREE from 'three';

// Toutes les coordonnées sont en mètres dans le monde, y compris les
// sources situées en retrait du quai. Un ruban de deux triangles par feu.
export function ajouterFeu(ctx, x, y, z, largeur, r, g, b) {
  if (!ctx.waterMask || ctx.detail === 'bas') return;
  (ctx.feuxRives ??= []).push(x, y, z, largeur, r, g, b);
}

// Une pièce représentative par travée, seulement sur les murs tournés vers
// le fleuve. Même graine de couleur et même tirage d'occupation que facade.js.
// Les volets et la parallaxe de chaque vitre restent propres à la façade.
export function fenetresQuai(ctx, x, z, dx, dz, len, cx, cz, sol, h, u0, colonnes, etages, couleur) {
  if (!ctx.waterMask || ctx.detail === 'bas' || etages < 2 || len < 5) return;
  const sens = (cx - x) * dz - (cz - z) * dx > 0 ? -1 : 1;
  const nx = sens * dz / len, nz = -sens * dx / len;
  const mx = x + dx / 2, mz = z + dz / 2;
  const eau = ctx.waterMask.isWater;
  if (!eau(mx + nx * 25, mz + nz * 25) && !eau(mx + nx * 47, mz + nz * 47)) return;
  const octet = v => Math.round(v * 255);
  const graine = ((octet(couleur.r) + 7.31 * octet(couleur.g) + 53.17 * octet(couleur.b)) % 997) * 0.731;
  const f = Math.fround;
  const hasard = (i, j, a, b, c, d) => {
    const n = f(f(Math.sin(f(f(f(i * f(a)) + f(j * f(b))) + f(f(graine) * f(c))))) * f(d));
    return n - Math.floor(n);
  };
  for (let i = 0; i < colonnes; i += 2) {
    for (let j = 1; j < Math.min(etages, 7); j++) {
      const col = (u0 + i) % 97;
      if (hasard(col, j, 41.3, 7.71, 2.3, 43758.5453) >= 0.34) continue;
      const t = (i + 0.5) / colonnes;
      const froid = hasard(col, j, 5.17, 63.9, 0.91, 24634.6345) > 0.85;
      ajouterFeu(ctx, x + dx * t, sol + h * (j + 0.58) / etages, z + dz * t, 1.6,
        froid ? 0.13 : 0.32, 0.18, froid ? 0.34 : 0.075);
      break;
    }
  }
}

export function sourcesQuais(ctx, lampes) {
  const eau = ctx.waterMask.isWater;
  for (const [x, z, y = 0] of lampes) {
    if (eau(x, z) || eau(x + 24, z) || eau(x - 24, z) || eau(x, z + 24) || eau(x, z - 24))
      ajouterFeu(ctx, x, y + 4.5, z, 2.2, 1.65, 0.89, 0.32);
  }
  for (const [id, hauteur, rayon] of [['saint-jean', 22, 14], ['palais-justice', 12, 31], ['basilique', 32, 22]]) {
    const p = ctx.pois.find(o => o.id === id);
    if (!p) continue;
    const y = hauteur + Math.max(0, ctx.terrainHeight(p.x, p.z));
    for (let i = -2; i <= 2; i++)
      ajouterFeu(ctx, p.x, y, p.z + i * rayon / 2, 6, 0.64, 0.44, 0.23);
  }
  return new Float32Array(ctx.feuxRives ?? []);
}

// Projection sur l'eau : le miroir idéal coupe le segment œil/source
// à la fraction hauteurŒil / (hauteurŒil + hauteurSource). Élargir cette
// tache le long de la visée, puis la fragmenter dans le repère du courant.
const sommet = `
  attribute vec4 foyer;
  attribute vec2 intervalle;
  attribute vec3 energie;
  uniform float niveau, agitation, finesse;
  varying vec2 sol, bande;
  varying vec3 flux;
  void main() {
    vec2 axe = foyer.xz - cameraPosition.xz;
    float d = max(length(axe), 0.01);
    axe /= d;
    float oeil = max(cameraPosition.y - niveau, 0.1);
    float miroir = oeil / (oeil + max(foyer.y - niveau, 0.4));
    float t = mix(intervalle.x, intervalle.y, position.y + 0.5);
    float debut = max(0.025, miroir * (0.17 + 0.57 * agitation));
    float fin = mix(0.99, miroir, agitation * 0.56);
    float u = mix(debut, fin, t);
    float largeur = finesse * (foyer.w + d * 0.009) * (0.65 + 0.55 * u);
    sol = cameraPosition.xz + axe * (d * u) + vec2(-axe.y, axe.x) * position.x * 2.0 * largeur;
    bande = vec2(position.x * 2.0, t);
    // Les feux proches dominent. Seuls les grands monuments portent
    // jusqu’à la colline, sans reflet des quais du Rhône dans la Saône.
    float portee = foyer.w > 5.0 ? 850.0 : 440.0;
    flux = energie * min(2.4, 1.0 / finesse) * smoothstep(2.0, 10.0, d) * (1.0 - smoothstep(portee * 0.48, portee, d));
    gl_Position = projectionMatrix * viewMatrix * vec4(sol.x, niveau, sol.y, 1.0);
    if (d >= portee || d < 2.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;

const fragment = `
  uniform sampler2D rive, rides;
  uniform vec4 grille;
  uniform float temps, nuit;
  varying vec2 sol, bande;
  varying vec3 flux;
  void main() {
    float eau = smoothstep(0.03, 0.31, texture2D(rive, (sol + grille.x) / grille.y).r);
    vec2 a = texture2D(rides, sol * 0.045 - temps * vec2(0.004, 0.02)).xy * 2.0 - 1.0;
    vec2 b = texture2D(rides, sol * 0.13 - temps * vec2(-0.01, 0.055)).xy * 2.0 - 1.0;
    float travers = abs(bande.x + 0.33 * a.x + 0.23 * b.x);
    float coeur = exp(-12.0 * travers * travers);
    float halo = 1.0 - smoothstep(0.0, 0.98, abs(bande.x));
    float trait = smoothstep(-0.14, 0.29, a.y + 0.62 * b.y);
    float bout = smoothstep(0.0, 0.18, bande.y) * (1.0 - smoothstep(0.68, 1.0, bande.y));
    vec3 couleur = flux * nuit * eau * bout * halo * (0.023 + coeur * (0.035 + 0.52 * trait));
    gl_FragColor = vec4(couleur, 1.0);
  }`;

export function installerReflets(ctx, lampes, niveau, uniformes) {
  if (!ctx.waterMask || ctx.detail === 'bas') return;
  const valeurs = sourcesQuais(ctx, lampes);
  delete ctx.feuxRives;
  if (!valeurs.length) return;
  const plan = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(plan.index);
  geo.setAttribute('position', plan.attributes.position);
  // Source immuable et tampon compact. Les bornes sont dans le repère
  // du ruban original : les rides et le dégradé restent à leur place.
  const donnees = new THREE.InstancedInterleavedBuffer(valeurs.slice(), 7).setUsage(THREE.DynamicDrawUsage);
  const limites = new THREE.InstancedBufferAttribute(new Float32Array(donnees.count*2),2).setUsage(THREE.DynamicDrawUsage);
  for (let i=0;i<donnees.count;i++) limites.setXY(i,0,1);
  geo.setAttribute('intervalle',limites);
  geo.setAttribute('foyer', new THREE.InterleavedBufferAttribute(donnees, 4, 0));
  geo.setAttribute('energie', new THREE.InterleavedBufferAttribute(donnees, 3, 4));
  geo.instanceCount = donnees.count;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...uniformes, finesse: { value: 1 }, niveau: { value: niveau + 0.055 }, nuit: { value: 0 }, agitation: { value: 0 } },
    vertexShader: sommet, fragmentShader: fragment,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  mat.forceSinglePass = true;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'reflets-des-quais';
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.userData.noShadow = true;
  mesh.userData.noCull = true; // le plan unitaire est déplacé dans le shader
  mesh.userData.horsPanorama = true;
  ctx.scene.add(mesh);
  const direction = new THREE.Vector3(), precedente = new THREE.Vector3(), origine = new THREE.Vector3();
  const projection = new THREE.Matrix4();
  // Aire du trapèze projeté, en fraction de l’écran. Écrêter ses coins
  // au cadre évite de payer pour les lumières hors champ. Le compteur
  // GPU indépendant du banc vérifie l’estimation lors des revues.
  function surface(dx,dz,d,w,u0,u1,oeil) {
    const m=projection.elements;
    let x0=0,y0=0,xp=0,yp=0,aire=0;
    for (let j=0;j<4;j++) {
      const u=j<2 ? u0 : u1;
      const l=(w+d*0.009)*(0.65+0.55*u)*(j===0||j===3 ? -1 : 1)/d;
      const x=dx*u-dz*l,z=dz*u+dx*l;
      const inv=1/Math.max(0.01,m[3]*x-m[7]*oeil+m[11]*z);
      const X=Math.max(-1,Math.min(1,(m[0]*x-m[4]*oeil+m[8]*z)*inv));
      const Y=Math.max(-1,Math.min(1,(m[1]*x-m[5]*oeil+m[9]*z)*inv));
      if(!j){ x0=X;y0=Y; }
      else aire+=xp*Y-yp*X;
      xp=X;yp=Y;
    }
    return Math.abs(aire+xp*y0-yp*x0)/8;
  }
  let dernier = -Infinity;
  function selection(camera, agitation) {
    const p = camera.position, maintenant = performance.now();
    camera.getWorldDirection(direction);
    if (maintenant-dernier < 250 && origine.distanceToSquared(p)<9 && direction.dot(precedente)>0.98) return;
    dernier=maintenant;
    precedente.copy(direction);
    origine.copy(p);
    const niveauEau = mat.uniforms.niveau.value;
    const oeil = Math.max(p.y-niveauEau,0.1);
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const offres=[];
    const angle = Math.atan(camera.aspect*Math.tan(camera.fov*Math.PI/360));
    const seuil = Math.cos(angle+0.18)*Math.hypot(direction.x,direction.z);
    for(let i=0;i<valeurs.length;i+=7) {
      const dx=valeurs[i]-p.x,dz=valeurs[i+2]-p.z;
      const d=Math.hypot(dx,dz), largeur=valeurs[i+3];
      if(d<2 || d>=(largeur>5?850:440)) continue;
      if(dx*direction.x+dz*direction.z < d*seuil-largeur) continue;
      const miroir=oeil/(oeil+Math.max(valeurs[i+1]-niveauEau,0.4));
      const debut=Math.max(0.025,miroir*(0.17+0.57*agitation));
      const fin=0.99+(miroir-0.99)*agitation*0.56;
      // Chercher aussi les traînées dont le point idéal tombe sur la rive.
      // Le pied sous la caméra est le plus cher et disparaît sous le quai.
      // Varier la longueur selon la source sans déplacer son point miroir.
      const seuilSource=0.25+0.29*((i*0.61803398875)%1);
      const minimum=Math.max(oeil*1.72/d,miroir*seuilSource);
      let a=1,b=0;
      for(let j=0;j<=16;j++) {
        const t=j/16,u=debut+(fin-debut)*t;
        if(u<minimum || !ctx.waterMask.isWater(p.x+dx*u,p.z+dz*u)) continue;
        a=Math.min(a,t); b=t;
      }
      if(b<a) continue;
      a=Math.max(0,(minimum-debut)/(fin-debut),a-1/16);
      b=Math.min(1,b+1/16);
      if(b>a) {
        const cout=surface(dx,dz,d,largeur,debut+(fin-debut)*a,debut+(fin-debut)*b,oeil);
        offres.push({i,d,a,b,cout});
      }
    }
    offres.sort((a,b)=>a.d-b.d);
    geo.instanceCount=Math.min(offres.length,ctx.detail==='eleve'?900:400);
    let charge=0;
    for(let j=0;j<geo.instanceCount;j++) {
      const {i,a,b}=offres[j];
      donnees.array.set(valeurs.subarray(i,i+7),j*7);
      charge+=offres[j].cout;
      limites.setXY(j,a,b);
    }
    // Affiner les traits quand ils se recouvrent, plutôt que tronquer
    // tout le premier plan au même endroit. Compenser le flux au sommet.
    mat.uniforms.finesse.value=Math.min(1,0.84/Math.max(charge,0.001));
    for(const [attr,stride] of [[donnees,7],[limites,2]]) {
      attr.clearUpdateRanges();
      if(geo.instanceCount) { attr.addUpdateRange(0,geo.instanceCount*stride); attr.needsUpdate=true; }
    }
  }
  ctx.updatables.push(() => {
    const nuit = ctx.env?.night ?? 0;
    mesh.visible = nuit > 0.02 && ctx.palier?.() !== 'bas';
    mat.uniforms.nuit.value = nuit * nuit;
    mat.uniforms.agitation.value = Math.min(1, Math.max(ctx.env?.storm ?? 0, ctx.env?.vent ?? 0));
    if (mesh.visible && ctx.camera) selection(ctx.camera,mat.uniforms.agitation.value);
  });
  return mesh;
}

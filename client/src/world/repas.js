import * as THREE from 'three';
import { audio } from '../audio.js';
import { state } from '../state.js';
import { EN } from '../i18n.js';
import { EQ_ASSIS } from '../player/enginCodes.js';
import { REPAS } from '../../../shared/repas-textes.js';
import { MAX_VERRES, compteDuJour, demandeRouge, accepte, proposeRouge } from '../../../shared/repas-regles.js';

// LE REPAS CHEZ DÉDÉ (24/12/2026, demande de Polo) : on s'assied à une table libre du
// Bouchon des Gones ; Dédé va chercher la quenelle au passe-plat, l'apporte, reste
// causer un moment, ressert du rouge — jusqu'à « je crois que t'as assez bu ». On mange
// tout seul, une bouchée de temps en temps, une gorgée entre deux.
//  - répliques : shared/repas-textes.js (voix enregistrées, lot `repas`) ;
//  - règles pures (verres du jour, « un rouge » compris à la voix) : shared/repas-regles.js ;
//  - Dédé suit un SCÉNARIO écrit en générateur : chaque `yield` rend une fonction
//    (dt) → true quand l'étape est finie.
// Local : les autres voient le joueur assis (EQ_ASSIS), pas le service.
// Banc : ctx.repas.asseoir(i), .rouge(), .lever(), .etat, .avancer(s).

const ALLURE = 1.25;                     // m/s, un plat à la main
const PASSE = [10.1, 7.85], COIN = [11.5, 7.75], SORTIE = [11.5, 5.25];
const BOUCHEES = 8;
const LIQUIDES = { rouge: 0x5e0f1b, sirop: 0xd01f3c, eau: 0xc4dde4 };
const NOIR = new THREE.Color(0x2a2320);

const TOUR = (pts, n = 16) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
// couleurs cuites (la salle n'est pas éclairée : MeshBasicMaterial, comme elle)
function cuire(g0, teinte, k = 1) {
  const g = g0.index ? g0.toNonIndexed() : g0, n = g.attributes.normal, c = new THREE.Color(teinte), a = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const l = k * (0.62 + 0.38 * n.getY(i) + 0.08 * n.getX(i));
    a[i * 3] = c.r * l * 1.04; a[i * 3 + 1] = c.g * l; a[i * 3 + 2] = c.b * l * 0.92;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// dessus doré au four, taches brunes (les pieds restent couleur de pâte)
function gratiner(g, graine) {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
  for (let i = 0; i < p.count; i++) {
    const h = Math.max(0, n.getY(i)), b = 0.5 + 0.5 * Math.sin(p.getX(i) * 210 + graine * 1.7) * Math.sin(p.getZ(i) * 130 + p.getX(i) * 60 + graine * 0.6), k = h * h * (0.45 + 0.9 * b * b);
    c.setXYZ(i, c.getX(i) * (1 - 0.32 * k), c.getY(i) * (1 - 0.58 * k), c.getZ(i) * (1 - 0.8 * k));
  }
}
const MAT = () => { const m = new THREE.MeshBasicMaterial({ vertexColors: true }); m.defines = { NO_SNOW: '' }; return m; };

export function createRepas(ctx, { salle, places, patron, repos, gate, sol, dansSalle, mVerre }) {
  const mat = MAT(), verreMat = mVerre;
  const piece = (g, teinte, k) => new THREE.Mesh(cuire(g, teinte, k), mat);

  // --- objets : plat, quenelles, fourchette, verre, pot ------------------------
  const plat = new THREE.Group(), sauce = piece(new THREE.CylinderGeometry(0.092, 0.092, 0.004, 22).scale(1, 1, 1.5), 0xd98d4e);
  plat.add(piece(TOUR([[0, 0], [0.085, 0], [0.105, 0.03], [0.128, 0.034], [0.128, 0.04], [0.103, 0.038], [0.086, 0.012], [0, 0.012]], 24).scale(1, 1, 1.45), 0xf4efe4));
  sauce.position.y = 0.024; plat.add(sauce);
  const morceaux = []; // deux quenelles, quatre bouchées chacune
  for (let q = 0; q < 2; q++) for (let i = 0; i < BOUCHEES / 2; i++) {
    const n = BOUCHEES / 2, a = (i / n) * Math.PI, b = ((i + 1) / n) * Math.PI;
    const g = new THREE.SphereGeometry(0.03, 18, 7, 0, Math.PI * 2, a, b - a).rotateX(Math.PI / 2).scale(1, 0.92, 2.7);
    const m = piece(g, 0xe2b26c), t = piece(new THREE.CircleGeometry(0.03 * Math.sin(b), 12).scale(1, 0.92, 1).translate(0, 0, 0.081 * Math.cos(b)).rotateY(0), 0xf6e8c8);
    gratiner(m.geometry, q * 31 + i);
    if (i < n - 1) m.add(t);
    m.position.set(q ? 0.04 : -0.036, 0.04, 0); m.userData.z = 0.081 * Math.cos((a + b) / 2);
    plat.add(m); morceaux.push(m);
  }
  morceaux.sort((a, b) => b.userData.z - a.userData.z || a.position.x - b.position.x);
  const vapeur = Array.from({ length: 4 }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: nuage(), transparent: true, opacity: 0, depthWrite: false }));
    s.userData.t = i / 4; plat.add(s); return s;
  });
  const fourchette = new THREE.Group(); // pointe en −z, manche vers +z
  fourchette.add(piece(new THREE.BoxGeometry(0.009, 0.003, 0.12).translate(0, 0, 0.085), 0xc9ccd0), piece(new THREE.BoxGeometry(0.022, 0.003, 0.02).translate(0, 0, 0.015), 0xd6d9dc));
  for (const x of [-0.0095, -0.0032, 0.0032, 0.0095]) fourchette.add(piece(new THREE.BoxGeometry(0.0025, 0.0025, 0.045).translate(x, 0, -0.015), 0xd6d9dc));
  const bouchee = piece(new THREE.SphereGeometry(0.017, 9, 6).scale(1, 0.75, 1.1), 0xeccb8e); bouchee.position.set(0, 0.004, -0.024); fourchette.add(bouchee);
  const verre = new THREE.Group(), coupe = new THREE.Mesh(cuire(TOUR([[0, 0], [0.034, 0], [0.034, 0.003], [0.005, 0.01], [0.005, 0.065], [0.03, 0.085], [0.037, 0.115], [0.034, 0.155]], 18), 0xffffff), verreMat);
  // le vin épouse le ballon : profil recoupé à la hauteur du moment
  const BALLON = [[0.012, 0.069], [0.0265, 0.085], [0.0335, 0.113], [0.0325, 0.14]];
  const liquide = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: LIQUIDES.rouge, vertexColors: true }));
  let nVu = -1;
  function remplir(k) {
    liquide.visible = k > 0.01;
    if (Math.abs(k - nVu) < 0.012) return;
    nVu = k;
    const h = 0.069 + 0.064 * k, pts = [[0, 0.069]];
    for (let i = 0; i < BALLON.length; i++) {
      const [r1, y1] = BALLON[i], [r0, y0] = BALLON[i - 1] ?? [0, 0.069];
      if (y1 < h) { pts.push([r1, y1]); continue; }
      const t = (h - y0) / Math.max(1e-6, y1 - y0); pts.push([r0 + (r1 - r0) * t, h], [0, h]); break;
    }
    liquide.geometry.dispose(); const g = liquide.geometry = TOUR(pts, 16);
    // surface plus claire que la robe
    const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length / 3; i++) c.fill(g.attributes.position.getY(i) > h - 1e-5 ? 1.5 : 0.85, i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  verre.add(liquide, coupe); coupe.renderOrder = 2;
  const pot = new THREE.Group(), potVin = new THREE.Mesh(TOUR([[0, 0.032], [0.037, 0.032], [0.032, 0.13], [0.016, 0.185], [0, 0.186]], 14), new THREE.MeshBasicMaterial({ color: LIQUIDES.rouge }));
  const potVerre = new THREE.Mesh(cuire(TOUR([[0, 0], [0.043, 0], [0.043, 0.03], [0.037, 0.13], [0.019, 0.19], [0.019, 0.265], [0.024, 0.275]], 16), 0xffffff), verreMat); potVerre.renderOrder = 2;
  pot.add(potVin, potVerre);
  const filet = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0022, 1, 6).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: LIQUIDES.rouge }));
  const objets = [plat, fourchette, verre, pot, filet];
  for (const o of objets) { o.visible = false; o.traverse((m) => { m.userData.noShadow = true; m.userData.noCull = true; m.frustumCulled = false; }); salle.add(o); }

  // --- état ----------------------------------------------------------------------
  let place = null, assisA = 0, scenario = null, etape = null, commande = [], ou = 'comptoir', reste = 0, niveau = 0, geste = null, prochain = 0, propose = 0;
  let porte = null, son = null, duree = 0, dernier = {}, ivresse = 0, fini = false, sorti = 0, refus = 0, boit = 'rouge', chaud = 0;
  let jour = compteDuJour(lire(), new Date());
  const corps = () => patron.userData.avatar?.group ?? patron;
  const V = (u, y, w) => new THREE.Vector3(u, y, -w);
  const monde = (v) => salle.localToWorld(v.clone());
  function lire() { try { return JSON.parse(localStorage.getItem('lyon_rouge')); } catch { return null; } }
  function ecrire() { try { localStorage.setItem('lyon_rouge', JSON.stringify(jour)); } catch { /* stockage indisponible */ } }
  const mineur = () => { try { return !state.age16 && localStorage.getItem('lyon_age16') === '0'; } catch { return false; } };

  // --- la voix de Dédé -------------------------------------------------------------
  function dire(cle, rang = null) {
    if (ctx.causerie?.()) return; // une vraie conversation est ouverte : c'est elle qui parle
    const L = REPAS[cle];
    let i = rang ?? Math.floor(Math.random() * L.length);
    if (rang == null && L.length > 1 && i === dernier[cle]) i = (i + 1) % L.length;
    dernier[cle] = i;
    const [fr, en, mine] = L[i];
    taire(); duree = 1 + fr.length * 0.055;
    sousTitre(EN ? en : fr);
    const visage = ctx.visages?.patron?.().then((v) => { v.montrer(); v.exprimer(mine); return v; }).catch(() => null);
    const moi = son = { taire() { visage?.then((v) => { if (v && !ctx.causerie?.()) { v.parler(null); v.masquer(); } }); } };
    if (EN) return void audio.speak?.(en, { pitch: 0.6, rate: 1, lang: 'en' });
    audio.parole(`repas/${cle}_${i}`, ...situation()).then((s) => {
      if (!s) return;
      if (son !== moi) return s.couper();
      moi.situer = () => s.situer(...situation()); moi.couper = () => s.couper();
      duree = s.duree + 0.4;
      visage?.then((v) => { if (son === moi) v?.parler(s.signal); });
    });
  }
  function situation() {
    const p = ctx.camera.position, q = corps().getWorldPosition(new THREE.Vector3()), dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1, e = ctx.camera.matrixWorld.elements;
    return [Math.min(1, 2.6 / d), 0.7 * (dx * e[0] + dz * e[2]) / d];
  }
  function taire() { son?.taire(); son?.couper?.(); son = null; duree = 0; }

  // --- la barre : ce qu'il dit, ce qu'on peut demander ------------------------------
  let barre = null, dit = null, bRouge = null, bPlat = null;
  function ouvrirBarre() {
    if (!barre) {
      barre = document.createElement('div'); barre.id = 'repas';
      barre.innerHTML = '<div class="r-dit" data-noi18n></div><div class="r-choix"></div>';
      dit = barre.querySelector('.r-dit');
      const bouton = (texte, touche, f) => {
        const b = document.createElement('button');
        b.append(Object.assign(document.createElement('kbd'), { textContent: touche }), Object.assign(document.createElement('span'), { textContent: texte }));
        for (const e of ['touchstart', 'pointerdown', 'mousedown']) b.addEventListener(e, (x) => x.stopPropagation(), { passive: true });
        b.addEventListener('click', (e) => { e.stopPropagation(); f(); });
        barre.querySelector('.r-choix').append(b); return b;
      };
      bRouge = bouton('🍷 Un rouge, Dédé !', '1', rouge);
      bPlat = bouton('🍽️ Une autre quenelle', '2', encore);
      bouton('💬 Causer', 'E', causer);
      bouton('Se lever', '⬆', lever);
      document.body.append(barre);
    }
    bRouge.lastChild.textContent = mineur() ? '🥤 Un sirop, Dédé !' : '🍷 Un rouge, Dédé !';
    bPlat.hidden = true; barre.hidden = false; sousTitre('');
  }
  function sousTitre(t) { if (dit) { dit.textContent = t ? `Dédé — « ${t} »` : ''; } }
  window.addEventListener('keydown', (e) => {
    if (!place || state.overlayOpen || e.repeat || !['Digit1', 'Digit2'].includes(e.code)) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.code === 'Digit1') rouge(); else if (!bPlat.hidden) encore();
  }, true);

  // --- s'asseoir, se lever ------------------------------------------------------------
  const cote = (p) => ({ // tout ce qui dépend de la place, dans la salle
    assise: V(p.u + p.s * 0.76, 0, p.w), plat: V(p.u + p.s * 0.27, 0.752, p.w - 0.03), verre: V(p.u + p.s * 0.17, 0.752, p.w + 0.24), pot: V(p.u - p.s * 0.14, 0.752, p.w + 0.18),
    dede: [p.u + p.s * 0.1, p.w + 0.76], cause: [p.u - p.s * 0.62, p.w + 0.94], couloir: p.w > 3 ? 5.25 : 3.05,
  });
  function asseoir(p) {
    if (place || !p || ctx.isDriving?.()) return;
    place = p; p.c = cote(p); assisA = performance.now(); fini = false; propose = 0; refus = 0;
    ctx.rangerArme?.();
    const a = monde(p.c.assise), t = monde(p.c.plat), yaw = Math.atan2(a.x - t.x, a.z - t.z);
    ctx.rideFollow(() => ({ x: a.x, y: sol, z: a.z, eye: 1.17 }));
    ctx.setLook?.(yaw, -0.19);
    ctx.selfPose = p.pose = { yaw, x: a.x + Math.sin(yaw) * 0.1, z: a.z + Math.cos(yaw) * 0.1, y: sol, sit: true };
    state.engin = p.engin = { eq: EQ_ASSIS, vry: yaw };
    audio.chargerRepas(); audio.repas('chaise', 0.6);
    ouvrirBarre();
    if (reste <= 0) commande.push('plat');
    if (!scenario) scenario = service();
  }
  function lever() {
    if (!place) return;
    const p = place; place = null; geste = null; ctx.armsHold = null; fourchette.visible = false;
    ctx.rideFollow(null);
    if (ctx.selfPose === p.pose) ctx.selfPose = null;
    if (state.engin === p.engin) state.engin = null;
    const q = monde(V(p.u + p.s * 0.95, 0, p.w - 0.72));
    ctx.rideTick?.(q.x, sol + 0.05, q.z);
    audio.repas('chaise', 0.5);
    if (barre) barre.hidden = true;
    commande = []; sorti = 0;
    if (ou !== 'comptoir' || assisA < performance.now() - 6000) dire('depart');
  }
  ctx.abortRides?.push(() => { if (place) { const p = place; lever(); p.pose = null; } });

  // --- ce qu'on demande ------------------------------------------------------------------
  function rouge() {
    if (!place || commande.includes('vin')) return;
    propose = 0; commande.push('vin');
    if (!scenario) scenario = service();
  }
  function encore() { if (place && reste <= 0 && !commande.includes('plat')) { fini = false; bPlat.hidden = true; commande.push('plat'); if (!scenario) scenario = service(); } }
  function causer() {
    const q = corps().getWorldPosition(new THREE.Vector3()), p = ctx.playerPos();
    if (Math.hypot(q.x - p.x, q.z - p.z) < 3.2) { taire(); gate.action(); } else if (!commande.includes('venir')) { commande.push('venir'); if (!scenario) scenario = service(); }
  }
  // paroles échangées dans la causette (ui/talk.js) : « un rouge », « allez ! »
  ctx.surParole = (npc, texte) => { if (npc === 'patron' && place && (demandeRouge(texte) || (propose > 0 && accepte(texte)))) rouge(); };
  ctx.surReponse = (npc, texte) => { if (npc === 'patron' && place && proposeRouge(texte)) propose = 40; };
  ctx.sceneRepas = () => (place ? { verres: jour.n, max: MAX_VERRES, plat: reste > 0, sirop: mineur() } : undefined);

  // --- Dédé ------------------------------------------------------------------------------
  const attendre = (s) => { let t = s; return (dt) => (t -= dt) <= 0; };
  const tourner = (yaw, dt, k = 7) => { const g = corps(); const d = Math.atan2(Math.sin(yaw - g.rotation.y), Math.cos(yaw - g.rotation.y)); g.rotation.y += d * Math.min(1, dt * k); return Math.abs(d) < 0.12; };
  const vers = (u, w) => { const g = corps(); return Math.atan2(g.position.x - u, g.position.z + w); };
  function marcher(points) {
    const P = points.slice();
    return (dt) => {
      const g = corps();
      if (!P.length) { g.userData.allure = 0; return true; }
      const [u, w] = P[0], dx = u - g.position.x, dz = -w - g.position.z, d = Math.hypot(dx, dz), pas = ALLURE * dt;
      if (d <= pas) { g.position.x = u; g.position.z = -w; P.shift(); return false; }
      const droit = tourner(Math.atan2(-dx, -dz), dt);
      const k = droit ? 1 : 0.45;
      g.position.x += (dx / d) * pas * k; g.position.z += (dz / d) * pas * k;
      g.userData.allure = ALLURE * 2.6 * k;
      return false;
    };
  }
  const regarder = (f) => (dt) => tourner(f(), dt);
  const aller = (p) => [COIN, SORTIE, ...(p.c.couloir < 4 ? [[SORTIE[0], p.c.couloir]] : []), [p.c.dede[0], p.c.couloir], p.c.dede];
  const retour = (p) => [...aller(p)].reverse().slice(1).concat([repos]);
  // plat ou pot dans les mains : poignets dans le repère du corps (avatars.js tenirMains)
  function tenir(quoi) {
    porte = quoi;
    const g = corps();
    if (!quoi) { g.userData.mains = null; return; }
    if (quoi === plat) { g.add(plat); plat.position.set(0, 1.07, -0.43); plat.rotation.set(0, Math.PI / 2, 0); plat.visible = true; g.userData.mains = { r: [0.2, 1.04, -0.33, -0.5, 0.1, -0.85, 0.85, 0.1, -0.5], l: [-0.2, 1.04, -0.33, 0.5, 0.1, -0.85, -0.85, 0.1, -0.5] }; } else { g.add(pot); pot.position.set(0.24, 0.98, -0.32); pot.rotation.set(0, 0, 0); pot.visible = true; g.userData.mains = { r: [0.29, 1.08, -0.27] }; }
  }
  const joueur = () => (place ? vers(place.u + place.s * 0.76, place.w) : corps().rotation.y);
  function* verser(p) {
    const g = corps(), eau = !mineur() && jour.n >= MAX_VERRES;
    if (eau && refus++ === 0) { dire('assez', 0); yield attendre(3.4); return; }
    boit = eau ? 'eau' : mineur() ? 'sirop' : 'rouge';
    if (eau) dire('assez', 1); else if (boit === 'sirop') dire('sirop'); else dire('sert', jour.n >= MAX_VERRES - 1 ? 3 : jour.n === 0 ? Math.floor(Math.random() * 2) : 2);
    for (const m of [liquide, potVin, filet]) m.material.color.setHex(LIQUIDES[boit]);
    if (!verre.visible) { salle.add(verre); verre.position.copy(p.c.verre); verre.quaternion.identity(); verre.visible = true; niveau = 0; audio.repas('verre', 0.7); }
    yield regarder(() => vers(p.c.verre.x, -p.c.verre.z));
    // le pot vient au-dessus du verre, s'incline, verse, se redresse
    salle.attach(pot);
    const dep = pot.position.clone(), bord = p.c.verre.clone().setY(p.c.verre.y + 0.2), dirV = new THREE.Vector3().subVectors(bord, g.position).setY(0).normalize(), axe = new THREE.Vector3(dirV.z, 0, -dirV.x), haut = new THREE.Vector3(), q = new THREE.Quaternion(), n0 = niveau, main = new THREE.Vector3();
    let t = 0, verse = false;
    yield (dt) => {
      t += dt;
      const a = lisse(t / 0.8), coule = lisse((t - 0.7) / 0.5) * (1 - lisse((t - 3.1) / 0.4)), fin = lisse((t - 3.4) / 0.8);
      q.setFromAxisAngle(axe, coule * 1.75); haut.set(0, 1, 0).applyQuaternion(q);
      const cible = bord.clone().addScaledVector(haut, -0.275).add(new THREE.Vector3(0, 0.03, 0));
      pot.position.lerpVectors(dep, cible, a * (1 - fin)); if (fin > 0) pot.position.lerpVectors(p.c.pot, cible, 1 - fin);
      pot.quaternion.copy(q);
      g.updateWorldMatrix(true, false);
      main.copy(pot.position).addScaledVector(haut, 0.11); g.worldToLocal(salle.localToWorld(main));
      g.userData.mains = { r: [main.x + 0.03, main.y, main.z + 0.03] };
      const enTrain = coule > 0.85;
      if (enTrain && !verse) { verse = true; audio.repas('verse', 0.8); }
      filet.visible = enTrain;
      if (enTrain) { niveau = Math.min(1, n0 + (1 - n0) * Math.min(1, (t - 1.1) / 2)); filet.position.copy(bord).y += 0.03; filet.scale.y = Math.max(0.02, bord.y + 0.03 - (p.c.verre.y + 0.069 + 0.064 * niveau)); }
      return t > 4.3;
    };
    filet.visible = false; pot.quaternion.identity(); pot.position.copy(p.c.pot); audio.repas('verre', 0.5);
    g.userData.mains = null; porte = null; niveau = 1; prochain = Math.max(prochain, 1.5);
    if (boit === 'rouge') { jour.n++; ecrire(); ivresse = Math.min(MAX_VERRES, ivresse + 1); }
  }
  function* service() {
    let p = place;
    while (p) {
      const plat0 = commande.includes('plat');
      if (ou === 'comptoir') {
        if (plat0) {
          if (assisA > performance.now() - 5000) { yield regarder(joueur); dire('assis'); yield attendre(1.6); }
          yield marcher([PASSE]); yield regarder(() => vers(PASSE[0], PASSE[1] + 1));
          audio.repas('assiette', 0.35); yield attendre(0.9);
          servirChaud(); tenir(plat);
        } else {
          yield marcher([[8.3, 7.75]]);
          if (commande.includes('vin') && !pot.visible) tenir(pot);
        }
        yield marcher(aller(p)); ou = 'table';
        if (place !== p) { tenir(null); plat.visible = pot.visible = false; }
      }
      if (place === p && commande.includes('plat')) {
        if (porte !== plat) { // déjà à table : il retourne en cuisine
          if (plat.visible) { yield marcher([p.c.dede]); tenir(plat); }
          yield marcher(retour(p).slice(0, -1).concat([PASSE])); plat.visible = false; audio.repas('assiette', 0.35); yield attendre(0.8);
          servirChaud(); tenir(plat); yield marcher(aller(p));
        }
        commande = commande.filter((c) => c !== 'plat');
        if (place === p) {
          yield regarder(() => vers(p.c.plat.x, -p.c.plat.z));
          yield* poser(p); dire('apporte'); reste = BOUCHEES; prochain = 3.2;
          yield marcher([p.c.cause]); yield regarder(joueur);
        }
      }
      if (commande.includes('venir')) { commande = commande.filter((c) => c !== 'venir'); yield regarder(joueur); if (place === p) gate.action(); }
      // il reste causer : service à la demande, anecdotes, puis retour au zinc
      let t = 0, silence = 3.5, anecdotes = 0;
      while (place === p) {
        if (commande.includes('vin')) { commande = commande.filter((c) => c !== 'vin'); if (!pot.visible && !(jour.n >= MAX_VERRES && !mineur() && refus === 0)) { // le pot est au comptoir : il va le chercher
          yield marcher(retour(p).slice(0, -1).concat([PASSE])); yield regarder(() => vers(PASSE[0], PASSE[1] + 1)); audio.repas('verre', 0.4); yield attendre(0.5);
          for (const m of [liquide, potVin, filet]) m.material.color.setHex(mineur() ? LIQUIDES.sirop : jour.n >= MAX_VERRES ? LIQUIDES.eau : LIQUIDES.rouge);
          tenir(pot); yield marcher(aller(p)); if (place !== p) { tenir(null); pot.visible = false; break; }
        } else yield marcher([p.c.dede]);
        yield* verser(p); yield marcher([p.c.cause]); yield regarder(joueur); t = Math.min(t, 8); silence = 6; continue; }
        if (commande.includes('plat')) break;
        yield attendre(0.25); t += 0.25;
        tourner(joueur(), 0.25, 3);
        if (ctx.causerie?.()) { t = Math.min(t, 10); silence = 5; continue; }
        if ((silence -= 0.25) > 0 || duree > 0) continue;
        if (niveau < 0.06 && propose <= 0 && !mineur() && jour.n < MAX_VERRES) { dire('propose', pot.visible ? 2 : Math.floor(Math.random() * 2)); propose = 25; silence = 9; } else if (fini) { dire('fini'); fini = false; bPlat.hidden = false; silence = 8; t = Math.max(t, 20); } else if (anecdotes < 3) { dire('cause'); anecdotes++; silence = 8.5; } else if (t > 26) break;
      }
      if (place === p && commande.includes('plat')) continue;
      // retour au comptoir (avec le plat vide)
      if (plat.visible && reste <= 0) { yield marcher([p.c.dede]); yield regarder(() => vers(p.c.plat.x, -p.c.plat.z)); tenir(plat); audio.repas('assiette', 0.4); }
      yield marcher(retour(p)); ou = 'comptoir'; tenir(null);
      if (reste <= 0) plat.visible = false;
      yield (dt) => tourner(Math.PI, dt);
      while (place === p && !commande.length) { yield attendre(0.3); if (fini || (niveau < 0.06 && jour.n < MAX_VERRES && propose <= 0 && Math.random() < 0.012)) commande.push(fini ? 'venir2' : 'venir2'); }
      commande = commande.filter((c) => c !== 'venir2');
      if (place !== p) p = place;
    }
    scenario = null;
  }
  function servirChaud() { reste = 0; for (const m of morceaux) m.visible = true; chaud = 60; }
  function* poser(p) {
    salle.attach(plat); porte = null;
    const g = corps(), P0 = plat.position.clone(), Q0 = plat.quaternion.clone(), Q1 = new THREE.Quaternion(), m = new THREE.Vector3(), M = {};
    let t = 0;
    yield (dt) => {
      t += dt / 0.9;
      const k = lisse(t);
      plat.position.lerpVectors(P0, p.c.plat, k).y += 0.05 * Math.sin(Math.PI * Math.min(1, t)); plat.quaternion.slerpQuaternions(Q0, Q1, k);
      for (const [c, x] of [['r', 1], ['l', -1]]) { // les poignets suivent les deux bords du plat, puis lâchent
        g.worldToLocal(salle.localToWorld(m.copy(plat.position))); M[c] = [m.x + x * 0.2, m.y - 0.02, m.z + 0.1, -x * 0.5, 0.1, -0.85, x * 0.85, 0.1, -0.5];
      }
      g.userData.mains = M;
      return t >= 1;
    };
    g.userData.mains = null; plat.position.copy(p.c.plat); plat.quaternion.identity(); audio.repas('assiette', 0.7);
  }

  // --- on mange, on boit -----------------------------------------------------------------
  const cam = ctx.camera, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), HAUT = new THREE.Vector3(0, 1, 0), mainR = [0, 0, 0], axeR = [0, 1, 0];
  const devant = (x, y, z, o) => o.set(x, y, z).applyMatrix4(cam.matrixWorld);
  function bouche(dt) { // une bouchée : fourchette au plat, piqué, bouche, retour
    const G = geste, m = morceaux[BOUCHEES - reste];
    const t0 = G.t; G.t += dt / 2.7;
    const S = m ? plat.localToWorld(_b.set(m.position.x, 0.05, m.userData.z)).clone() : G.S; G.S = S;
    const repos0 = devant(0.24, -0.36, -0.42, new THREE.Vector3()), B = devant(0.015, -0.125, -0.2, new THREE.Vector3());
    const p = G.t < 0.28 ? repos0.lerp(S, lisse(G.t / 0.28)) : G.t < 0.4 ? S : G.t < 0.66 ? S.clone().lerp(B, lisse((G.t - 0.4) / 0.26)) : G.t < 0.74 ? B : B.lerp(devant(0.26, -0.4, -0.4, new THREE.Vector3()), lisse((G.t - 0.74) / 0.26));
    if (t0 < 0.33 && G.t >= 0.33 && m) { m.visible = false; reste--; bouchee.visible = true; audio.repas('couvert', 0.45); }
    if (t0 < 0.72 && G.t >= 0.72) bouchee.visible = false;
    // manche vers la main : bas à droite du regard ; piquée presque à la verticale, à plat vers la bouche
    const k = lisse((G.t - 0.34) / 0.24), haut = _a.set(0.62, 0.5 - 0.72 * k, 0.62 + 0.1 * k).normalize().applyQuaternion(cam.quaternion);
    fourchette.position.copy(p); _m.lookAt(haut, new THREE.Vector3(), HAUT); fourchette.quaternion.setFromRotationMatrix(_m);
    if (fourchette.parent !== ctx.scene) ctx.scene.add(fourchette);
    fourchette.visible = G.t < 0.98;
    haut.toArray(axeR); p.clone().addScaledVector(haut, 0.135).toArray(mainR);
    ctx.armsHold = { r: mainR, l: null, axe: axeR };
    if (G.t >= 1) { finGeste(); if (reste <= 0) fini = true; }
  }
  function gorgee(dt) {
    const G = geste, p = place, t0 = G.t; G.t += dt / 3;
    const T = monde(p.c.verre), B = devant(p.s > 0 ? 0.03 : -0.03, -0.17, -0.19, new THREE.Vector3()), k = lisse((G.t - 0.12) / 0.26) * (1 - lisse((G.t - 0.7) / 0.26)), boire = lisse((G.t - 0.38) / 0.1) * (1 - lisse((G.t - 0.6) / 0.1));
    if (verre.parent !== ctx.scene) ctx.scene.attach(verre);
    verre.position.lerpVectors(T, B, k);
    _q.setFromAxisAngle(_a.set(1, 0, 0).applyQuaternion(cam.quaternion), boire * 0.75); verre.quaternion.copy(_q);
    if (t0 < 0.45 && G.t >= 0.45) { audio.repas('gorgee', 0.6); G.n = niveau; }
    if (G.n != null) niveau = Math.max(0, G.n - 0.26 * lisse((G.t - 0.45) / 0.15));
    const haut = HAUT.clone().applyQuaternion(_q), M = verre.position.clone().addScaledVector(haut, 0.05);
    haut.toArray(axeR); M.toArray(mainR);
    ctx.armsHold = p.s > 0 ? { r: mainR, l: null, axe: axeR } : { l: mainR, r: null, axe: axeR };
    if (G.t >= 1) { salle.add(verre); verre.position.copy(p.c.verre); verre.quaternion.identity(); audio.repas('verre', 0.4); finGeste(); }
  }
  function finGeste() { geste = null; ctx.armsHold = null; fourchette.visible = false; prochain = 5 + Math.random() * 4; }

  function avancer(dt) {
    if (duree > 0 && (duree -= dt) <= 0) { taire(); sousTitre(''); }
    son?.situer?.();
    if (propose > 0) propose -= dt;
    if (bRouge) bRouge.classList.toggle('appel', propose > 0 && !commande.includes('vin'));
    if (scenario) {
      for (let i = 0; i < 4; i++) { // plusieurs étapes nulles peuvent se suivre
        if (!etape) { const r = scenario?.next(); if (!r || r.done) { scenario = null; break; } etape = r.value; }
        if (!etape(i ? 0 : dt)) break;
        etape = null;
      }
    }
    if (place) {
      const p = ctx.playerPos();
      gate.x = corps().getWorldPosition(_a).x; gate.z = _a.z;
      if (performance.now() - assisA > 1200 && !state.overlayOpen && ctx.moveIntent?.()) return lever();
      if (!dansSalle(p)) return lever();
      if (geste) { if (geste.quoi === 'mange') bouche(dt); else gorgee(dt); } else if (!state.weaponEquipped && (prochain -= dt) <= 0) {
        const soif = verre.visible && niveau > 0.06 && (reste <= 0 || (geste0 = (geste0 + 1) % 3) === 0);
        if (soif) geste = { quoi: 'boit', t: 0 }; else if (reste > 0 && porte !== plat) geste = { quoi: 'mange', t: 0 };
        else prochain = 1;
      }
    } else if (plat.visible || verre.visible || pot.visible) { // parti : la table est débarrassée
      if ((sorti += dt) > 14 && !scenario) { for (const o of objets) o.visible = false; reste = 0; niveau = 0; }
    }
    if (!scenario) { const [x, z] = gate.origine; gate.x = x; gate.z = z; }
    remplir(niveau);
    if (chaud > 0 && plat.visible) {
      chaud -= dt;
      for (const s of vapeur) { const t = (s.userData.t = (s.userData.t + dt * 0.35) % 1); s.position.set(0.03 * Math.sin(t * 5 + s.id), 0.06 + t * 0.22, 0.03 * Math.cos(t * 4 + s.id)); s.scale.setScalar(0.06 + t * 0.12); s.material.opacity = 0.16 * Math.sin(Math.PI * t) * Math.min(1, chaud / 15); }
    }
  }
  let geste0 = 0;
  ctx.updatables.push((dt) => {
    // un peu gai : l'image penche doucement, de moins en moins pendant trois minutes
    if (ivresse > 0) { ivresse = Math.max(0, ivresse - dt / 45); const t = performance.now() / 1000; state.tangage = (ctx.isDriving?.() ? 0 : 1) * 0.009 * ivresse * (Math.sin(t * 0.8) + 0.5 * Math.sin(t * 1.33 + 1)); } else if (state.tangage) state.tangage = 0;
    if (place || scenario || sorti < 16 || patron.userData.hum) avancerSiUtile(dt);
  });
  function avancerSiUtile(dt) {
    if (place || scenario || plat.visible || pot.visible || verre.visible || duree > 0) avancer(Math.min(dt, 0.1));
    const h = patron.userData.hum; // palier Bas : personnage sculpté, marche à la main
    if (h && !patron.userData.avatar) { const v = patron.userData.allure ?? 0; h.animate?.((patron.userData.phase = (patron.userData.phase ?? 0) + dt * v * 1.1), v);
      const deux = porte === plat, un = porte === pot; // bras à demi pliés sous le plat, tendu quand il verse
      if (deux || un) { const k = un && pot.parent === salle ? 1.05 : 0.42; h.armR.rotation.x = k; h.foreR.rotation.x = k > 1 ? 0.35 : 1.0; }
      if (deux) { h.armL.rotation.x = 0.42; h.foreL.rotation.x = 1.0; }
    }
  }

  // --- les chaises libres ------------------------------------------------------------------
  for (const p of places) {
    const q = monde(V(p.u + p.s * 0.86, 0, p.w));
    ctx.interactables.push({ x: q.x, z: q.z, y: sol + 0.62, r: 1.25, label: 'E — S’asseoir à table', when: () => !place && dansSalle(ctx.playerPos()), action: () => asseoir(p) });
  }
  return (ctx.repas = { asseoir: (i = 0) => asseoir(places[i]), lever, rouge, encore, causer, avancer: (s, pas = 1 / 30) => { for (let t = 0; t < s; t += pas) avancer(pas); }, remettre() { jour.n = 0; ecrire(); refus = 0; },
    get etat() { return { place: place && [place.u, place.w, place.s], ou, reste, niveau, verres: jour.n, porte: porte === plat ? 'plat' : porte === pot ? 'pot' : null, commande: [...commande], geste: geste?.quoi ?? null, verse: filet.visible, dit: dit?.textContent, dede: corps().position.toArray().map((v) => +v.toFixed(2)), scenario: !!scenario }; },
    objets: { plat, verre, pot, fourchette }, figer(quoi, t) { geste = { quoi, t }; } });
}

function lisse(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
let _nuage = null;
function nuage() { // bouffée ronde (un point sans texture sort en carré)
  if (_nuage) return _nuage;
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d'), r = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  r.addColorStop(0, 'rgba(255,250,240,0.9)'); r.addColorStop(0.5, 'rgba(255,250,240,0.35)'); r.addColorStop(1, 'rgba(255,250,240,0)');
  g.fillStyle = r; g.fillRect(0, 0, 48, 48);
  return (_nuage = new THREE.CanvasTexture(c));
}

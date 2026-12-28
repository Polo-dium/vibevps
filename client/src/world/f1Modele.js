// LES FORMULE 1 (27/12/2026, modèles de Polo → tools/voitures/f1.py) : l'azur et la rouge,
// posées sur le rig ordinaire de carModels.js comme la GT. La teinte choisit la voiture (elle
// passe déjà sur le réseau) ; roues, baquet et volant sont communs. Poste ouvert : on voit
// PILOTE et volant du dehors comme du dedans. Le pilote est un avatar du jeu (tools/pilotes),
// assis par `posture` et tenant le volant par `mains` (avatars.js) ; à bord on est LUI : même
// corps, mêmes gants, seule sa tête s'efface.
import * as THREE from 'three';
import { dessousAuto } from './dessousAuto.js';
import { detail } from '../render/detail.js';
import { chargerGlb } from '../render/glb.js';
import { buildAvatar } from './avatars.js';
import { boiteHyper } from '../player/boite.js';

export const F1_AZUR = 0x3f9fd8, F1_ROUGE = 0xd3141f, VMAX_F1 = 72; // m/s où la boîte est au bout
export const f1Nom = (hex) => ((hex >> 16) & 255) > (hex & 255) ? 'rouge' : 'azur';
export const PILOTE_F1 = { azur: 'pilote_azur', rouge: 'pilote_rouge' };
// essieux relevés sur les modèles (z, hauteur d'axe, rayon) ; roues cuites sur la rouge
const HUB = { azur: { av: [-1.3377, 0.3153, 0.3153], ar: [1.7309, 0.3229, 0.3183] }, rouge: { av: [-1.3752, 0.3415, 0.341], ar: [1.7148, 0.3359, 0.3359] } };
const R0 = { av: 0.341, ar: 0.3359 }, X_ROUE = 0.7;
const OEIL_F1 = { x: 0, y: 0.845, z: 0.09 }, VOLANT = [0, 0.545, -0.4], INCLINE = -0.36, BUTEE = 1.75;
// feu de pluie, sous l'aileron arrière [y, z]
const FEU = { azur: [0.385, 2.33], rouge: [0.36, 2.3] };
// le pilote : bassin au fond de la coque, dos couché, jambes dans le nez
const ECH = 0.93; // (gabarit de pilote : il doit tenir dans la coque)
const POSTURE = { bas: 0.62, recul: -0.33, dos: -0.86, tete: 0.02, pieds: { l: [-0.085, 0.24, -1.03], r: [0.085, 0.24, -1.03] }, genou: [0.1, 1, 0], pointe: [0, 0.35, -1] };

const promesses = {};
export function chargerF1(quoi, n = 2) { // (n : numéro du fichier, changé à chaque modèle refait — les navigateurs gardent l'ancien un an)
  return (promesses[quoi] ??= chargerGlb(`/voitures/f1-${n}-${quoi}.glb`).catch((e) => { console.warn('🏎️ Formule 1 non chargée :', e?.message); promesses[quoi] = null; return null; }));
}

// laque et carbone : PBR au palier Élevé ; ailleurs, vernis qui renvoie le ciel sur ce qui est peint
const mats = new Map();
function matiere(src, peint = 1) {
  const std = detail.high;
  if (mats.has(src)) return mats.get(src);
  const m = std ? src.clone() : new THREE.MeshLambertMaterial({ map: src.map, normalMap: src.normalMap });
  m.normalScale = new THREE.Vector2(0.55, 0.55);
  if (std) m.envMapIntensity = 0.95;
  m.defines = { ...(m.defines ?? {}), NO_SNOW: '' };
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `${std ? '' : `
      #ifdef USE_FOG
      { vec3 V = normalize( vViewPosition ), G = normalize( vNormal ), R = reflect( -V, G );
        float haut = dot( R, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ), f5 = pow( 1.0 - max( dot( V, G ), 0.0 ), 5.0 );
        float vif = ${peint.toFixed(1)} * smoothstep( 0.05, 0.3, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) );
        outgoingLight = mix( outgoingLight, fogColor * mix( 0.2, 1.0, smoothstep( -0.16, 0.26, haut ) ), ( 0.012 + 0.025 * vif ) + ( 0.1 + 0.2 * vif ) * f5 );
        #if NUM_DIR_LIGHTS > 0
        outgoingLight += directionalLights[ 0 ].color * pow( max( dot( normal, normalize( directionalLights[ 0 ].direction + V ) ), 0.0 ), 48.0 ) * 0.14 * vif;
        #endif
      }
      #endif`}
      if ( any( isnan( outgoingLight ) ) || any( isinf( outgoingLight ) ) ) outgoingLight = diffuseColor.rgb * 0.3;
      outgoingLight = clamp( outgoingLight, 0.0, 14.0 );
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `f1|${std}|${peint}`;
  mats.set(src, m);
  return m;
}
const NOIR = new THREE.MeshBasicMaterial({ color: 0x07080a, side: THREE.DoubleSide }); NOIR.defines = { NO_SNOW: '' };
const FOND = new THREE.CircleGeometry(1, 24).rotateY(Math.PI / 2);

// l'écran du volant : rapport, vitesse, tours, et la rampe de diodes au-dessus
function ecranVolant() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 176; const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map: t }); m.defines = { NO_SNOW: '' };
  const quad = (l, h, x, y, z, v0, v1) => { const q = new THREE.PlaneGeometry(l, h); q.translate(x, y, z); const u = q.attributes.uv; for (let i = 0; i < 4; i++) u.setY(i, v0 + (v1 - v0) * u.getY(i)); return new THREE.Mesh(q, m); };
  const gr = new THREE.Group(); // (canvas : diodes en haut sur 26 px, écran dessous sur 150)
  gr.add(quad(0.082, 0.0465, 0, 0.0525, 0.0238, 0, 150 / 176), quad(0.078, 0.0075, 0, 0.0842, 0.0264, 150 / 176, 1));
  let vu = '';
  return { gr, peindre(o) {
    const cle = `${o.kmh}|${Math.round(o.regime * 40)}|${o.rapport}`; if (cle === vu) return; vu = cle;
    g.fillStyle = '#08090b'; g.fillRect(0, 0, 256, 176);
    for (let i = 0; i < 12; i++) { const on = o.regime > 0.42 + i * 0.047; g.fillStyle = i < 5 ? (on ? '#35ff6a' : '#0c2a14') : i < 9 ? (on ? '#ff3328' : '#2c0c0a') : on ? '#7f8cff' : '#14163a'; g.beginPath(); g.arc(14 + i * 20.7, 13, 7.5, 0, 7); g.fill(); }
    g.fillStyle = '#b9c9bd'; g.fillRect(0, 26, 256, 150);
    g.fillStyle = '#14181a'; g.fillRect(12, 38, 232, 16); g.fillStyle = '#b9c9bd'; g.fillRect(14 + 228 * Math.min(1, o.regime), 40, 228 * (1 - Math.min(1, o.regime)), 12);
    g.fillStyle = '#101416'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '700 108px "Arial Narrow", Arial, sans-serif'; g.fillText(o.rapport, 128, 118);
    g.font = '700 46px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'left'; g.fillText(o.kmh, 12, 104); g.textAlign = 'right'; g.fillText((o.tr / 1000).toFixed(1), 246, 104);
    g.font = '600 18px Arial, sans-serif'; g.fillText('tr × 1000', 246, 140); g.textAlign = 'left'; g.fillText('km/h', 12, 140);
    t.needsUpdate = true;
  } };
}

// mains à « neuf heures et quart » : poignet derrière la poignée, pouce en haut, et ça tourne avec
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _f = new THREE.Vector3(), _s = new THREE.Vector3(), _r = new THREE.Quaternion(), _e = new THREE.Euler();
function mainsAuVolant(angle, out = { coude: [0.05, -1, 0.5] }) {
  _r.setFromEuler(_e.set(INCLINE, 0, angle, 'XYZ'));
  for (const [c, s] of [['l', -1], ['r', 1]]) {
    _p.set(s * 0.152, -0.02, 0.078).applyQuaternion(_r); _f.set(-s * 0.32, 0.1, -0.94).applyQuaternion(_r); _s.set(-s * 0.18, 1, 0.1).applyQuaternion(_r);
    out[c] = [(_p.x + VOLANT[0]) / ECH, (_p.y + VOLANT[1]) / ECH, (_p.z + VOLANT[2]) / ECH, _f.x, _f.y, _f.z, _s.x, _s.y, _s.z];
  }
  return out;
}
// à bord : ni casque, ni cou, ni haut du buste devant les yeux — les mêmes sommets, moins de triangles
const coupes = new Map();
function sansTete(mesh) {
  const src = mesh.geometry;
  if (!coupes.has(src)) {
    const P = src.attributes.position, I = src.index, g = new THREE.BufferGeometry(), ix = [], haut = new Uint8Array(P.count);
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    for (let i = 0; i < P.count; i++) haut[i] = P.getZ(i) > (Math.abs(P.getX(i)) < 21 ? 112 : 139) ? 1 : 0; // (repère des Rocketbox : cm, z en haut)
    for (let t = 0; t < I.count; t += 3) { const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2); if (!(haut[a] || haut[b] || haut[c])) ix.push(a, b, c); }
    // (miettes laissées par la coupe : on ne garde que les grands morceaux, sommets soudés)
    const de = new Int32Array(P.count).map((_, i) => i), tete = (i) => { while (de[i] !== i) i = de[i] = de[de[i]]; return i; }, unir = (a, b) => { de[tete(a)] = tete(b); };
    const vus = new Map(); for (const i of new Set(ix)) { const k = `${P.getX(i).toFixed(2)},${P.getY(i).toFixed(2)},${P.getZ(i).toFixed(2)}`; if (vus.has(k)) unir(i, vus.get(k)); else vus.set(k, i); }
    for (let t = 0; t < ix.length; t += 3) { unir(ix[t], ix[t + 1]); unir(ix[t], ix[t + 2]); }
    const n = new Map(); for (let t = 0; t < ix.length; t += 3) { const k = tete(ix[t]); n.set(k, (n.get(k) ?? 0) + 1); }
    g.setIndex(ix.filter((_, i) => n.get(tete(ix[i - i % 3])) > 60)); g.boundingSphere = src.boundingSphere; coupes.set(src, g);
  }
  return coupes.get(src);
}
/** pilote assis dans le repère de la caisse → { groupe, maj(dt, angle du volant), tete(visible) } ou null */
export async function piloteAssis(nom) {
  const a = await buildAvatar(PILOTE_F1[nom]).catch(() => null);
  if (!a) return null;
  const g = a.group, plein = a.mesh.geometry; g.scale.setScalar(ECH);
  // (à bord : ce qui est à moins de 34 cm de l'œil — épaules, haut des bras — s'efface net)
  const pres = { value: 0 };
  for (const m of [].concat(a.mesh.material)) {
    const f = m.onBeforeCompile, k = m.customProgramCacheKey?.bind(m);
    m.onBeforeCompile = (sh, r) => { f?.call(m, sh, r); sh.uniforms.uF1P = pres; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uF1P;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ( length( vViewPosition ) < uF1P ) discard;'); };
    m.customProgramCacheKey = () => `${k?.() ?? ''}|f1p`; m.needsUpdate = true;
  }
  g.userData.posture = POSTURE; g.userData.mains = mainsAuVolant(0); g.userData.garderLoin = true;
  let t = 0;
  return { groupe: g, a, maj(dt, angle) { t += dt; mainsAuVolant(angle, g.userData.mains); a.animate(t, 0); }, tete(on) { pres.value = on ? 0 : 0.34; a.mesh.geometry = on ? plein : sansTete({ geometry: plein }); } };
}

/** habille un rig de createCarRig('f1') */
export function habillerF1(rig) {
  const nom = f1Nom(rig.paint), H = HUB[nom], ec = ecranVolant();
  let dedans = false, pilote = null, volant = null, angle = 0, regime = 0, feu = null, t = 9;
  rig.oeil = OEIL_F1; rig.plongee = 0.17; // (on voit le volant)
  const b0 = rig.setBrake;
  rig.setBrake = (k) => { b0(k); if (feu) feu.material.color.setHex(k ? 0xff2418 : 0x3a0806); };
  rig.setPaint = () => {}; // (la livrée est dans l'image)
  rig.setInterieur = (on) => { dedans = on; pilote?.tete(!on); };
  rig.habillee = false;
  rig.glaces = () => false;
  // appelé à chaque image de conduite, dedans comme dehors (driveFx.js)
  rig.animer = (dt, v) => {
    const vF = v.speed ?? 0, gaz = Math.max(0, Math.min(1, Math.abs(Number(v.throttle) || 0))), b = boiteHyper(Math.abs(vF) / VMAX_F1, gaz);
    angle += (-(v.steer ?? 0) * BUTEE - angle) * (1 - Math.exp(-16 * dt)); regime += (b.regime - regime) * (1 - Math.exp(-14 * dt));
    if (volant) volant.rotation.z = angle;
    pilote?.maj(dt, angle);
    if ((t += dt) > 0.05) { t = 0; ec.peindre({ kmh: Math.round(Math.hypot(v.vx ?? 0, v.vz ?? 0) * 3.6), regime, tr: 4000 + regime * 14500, rapport: vF < -0.4 ? 'R' : Math.abs(vF) < 0.4 && gaz < 0.05 ? 'N' : String(b.rapport) }); }
  };
  /** le pilote monte (true) ou descend (false) */
  rig.pilote = (on) => {
    if (on && !pilote && !rig._pil) rig._pil = piloteAssis(nom).then((p) => { pilote = p; if (!p) return; p.groupe.visible = rig._aBord; p.tete(!dedans); rig.sway.add(p.groupe); });
    rig._aBord = on; if (pilote) pilote.groupe.visible = on;
  };
  rig.pret = Promise.all([chargerF1(nom), chargerF1('pieces', 3)]).then(([M, P]) => {
    if (!M?.caisse || !P?.volant) return false;
    rig.body.visible = false;
    const poser = (o, peint, parent) => { const m = o.clone(); m.material = matiere(o.material, peint); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
    poser(M.caisse, 1, rig.sway);
    const baquet = poser(P.baquet, 0, rig.sway); baquet.castShadow = false;
    const gv = new THREE.Group(); volant = new THREE.Group(); gv.position.set(...VOLANT); gv.rotation.x = INCLINE; gv.add(volant); rig.sway.add(gv);
    poser(P.volant, 0, volant).castShadow = false; volant.add(ec.gr);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.34, 10).rotateX(Math.PI / 2), NOIR); col.position.z = -0.2; gv.add(col);
    ec.peindre({ kmh: 0, regime: 0, tr: 0, rapport: 'N' });
    feu = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.03), new THREE.MeshBasicMaterial({ color: 0x3a0806 })); feu.position.set(0, ...FEU[nom]); rig.sway.add(feu);
    { const [ombre, plancher] = dessousAuto(rig.spec.L - 0.4, 1.35, 0.05); rig.group.add(ombre); plancher.scale.set(0.5, 1, 2.6); plancher.position.z = 0.35; rig.sway.add(plancher); }
    rig.wheels.forEach((w, i) => {
      const k = i < 2 ? 'av' : 'ar', [z, y, r] = H[k], s = i % 2 ? 1 : -1, src = P[i < 2 ? 'roueAv' : 'roueAr'];
      w.roll.children.forEach((c) => { c.visible = false; });
      const g = new THREE.Group(), f = new THREE.Mesh(FOND, NOIR);
      const m = poser(src, 0, g); m.position.x -= X_ROUE; f.scale.setScalar(r * 0.6); f.position.x = -0.03; g.add(f);
      if (s < 0) g.rotation.y = Math.PI;
      g.scale.setScalar(r / R0[k]); w.pivot.position.set(X_ROUE * s, y, z); w.roll.add(g);
    });
    rig.habillee = true;
    return M;
  });
  return rig;
}

/** version lointaine, d'un bloc ; `avecPilote` : la voiture d'un autre joueur. null sans fichier */
export async function f1Lointaine(hex, avecPilote = false) {
  const nom = f1Nom(hex), M = await chargerF1(`${nom}-loin`);
  if (!M) return null;
  const g = new THREE.Group(), m = M.caisse.clone(); m.material = matiere(M.caisse.material, 1); m.castShadow = true; g.add(m);
  if (avecPilote) piloteAssis(nom).then((p) => { if (p) { g.add(p.groupe); g.userData.maj = (dt) => p.maj(dt, 0); } });
  return g;
}

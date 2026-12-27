import { state } from '../state.js';
import { buildAvatar, avatarsEnabled, avatarFor } from './avatars.js';
import { mettreFoulard } from './soie.js';
import { mettreBijoux } from './bijoux.js';
import * as THREE from 'three';

// MANCHE DU PERSONNAGE : un morceau de la texture de SON avant-bras, pour
// que les bras de la vue subjective (arms.js) portent la même tenue que le
// corps que voient les autres (treillis, blouson…). Rend { tex, cuff } ou null.
function mancheDe(av) {
  let best = null, bestN = 0, bestUV = null;
  av.model.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry, uv = g.attributes.uv, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    const bi = o.skeleton?.bones.findIndex((b) => /R_Forearm$/i.test(b.name)) ?? -1;
    if (!uv || !si || !sw || bi < 0) return;
    const us = [], vs = []; let first = -1;
    for (let i = 0; i < uv.count; i++) {
      let w = 0;
      for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === bi) w += sw.getComponent(i, c);
      if (w > 0.7) { us.push(uv.getX(i)); vs.push(uv.getY(i)); if (first < 0) first = i; }
    }
    if (us.length > bestN) { bestN = us.length; best = o; bestUV = [us, vs, first]; }
  });
  if (!best || bestN < 6) return null;
  const mats = [].concat(best.material);
  let mat = mats[0];
  if (mats.length > 1 && best.geometry.index) { // le matériau du groupe qui contient ces sommets
    const idx = best.geometry.index.array, at = idx.indexOf(bestUV[2]);
    const gr = best.geometry.groups.find((q) => at >= q.start && at < q.start + q.count);
    mat = mats[gr?.materialIndex ?? 0] ?? mat;
  }
  const img = mat?.map?.image;
  if (!img?.width) return null;
  const q = (a, t) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(t * b.length))]; };
  const u0 = q(bestUV[0], 0.2), u1 = q(bestUV[0], 0.8), v0 = q(bestUV[1], 0.2), v1 = q(bestUV[1], 0.8);
  if (u1 - u0 < 0.01 || v1 - v0 < 0.01) return null;
  const W = img.width, H = img.height, fy = mat.map.flipY;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  try {
    x.drawImage(img, u0 * W, (fy ? 1 - v1 : v0) * H, (u1 - u0) * W, (v1 - v0) * H, 0, 0, 128, 128);
    const d = x.getImageData(0, 0, 128, 128).data; let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 64) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 64, tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping; tex.repeat.set(2, 2);
    return { tex, cuff: new THREE.Color(r / n / 255 * 0.55, g / n / 255 * 0.55, b / n / 255 * 0.55).convertSRGBToLinear() };
  } catch { return null; }
}

// TON PROPRE CORPS, à la première personne : le même personnage que celui
// que les autres voient (avatarFor(pseudo)). En baissant les yeux, on voit
// son torse et ses jambes marcher, courir, s'accroupir — et son ombre au
// sol. La tête et les bras de l'avatar sont escamotés (os à l'échelle ~0) :
// les bras visibles restent ceux de l'arme (player/arms.js), au premier plan.
// Au palier Bas, chargement uniquement sur demande pour la vue de dos.
export function createSelfBody(ctx, { controls, getName }) {
  let body = null;
  let lastX = 0, lastZ = 0, speed = 0;
  const firstBody = avatarsEnabled();
  const hidden = [];
  let loading = false, failed = false;
  function load() {
    if (loading || body || failed) return;
    loading = true;
    buildAvatar(avatarFor(getName())).then((av) => {
      for (const n of ['Bip01_Neck', 'Bip01_Head', 'Bip01_L_Clavicle', 'Bip01_R_Clavicle']) {
        const bone = av.bone(n);
        if (bone) hidden.push([bone, bone.scale.clone(), n]);
      }
      av.group.traverse((o) => { o.frustumCulled = false; });
      av.group.visible = false;
      ctx.scene.add(av.group);
      body = av;
      mettreFoulard(av, ctx.soiePortee ?? 0);
      mettreBijoux(av, ctx.bijouxPortes ?? 0);
      ctx.mancheJoueur = mancheDe(av);
      if (ctx.mancheJoueur) ctx.setSleeve?.(ctx.mancheJoueur.tex, ctx.mancheJoueur.cuff);
    }).catch(() => { failed = true; }).finally(() => { loading = false; });
  }
  if (firstBody) load();
  // la soie gagnée à l'atelier des canuts, au cou (ui/tissage.js)
  ctx.porterSoie = (rang) => { ctx.soiePortee = rang; if (body) mettreFoulard(body, rang); };
  // les bijoux de Séraphine (ui/cristaux.js) ; à la première personne, ceux des poignets sont sur les bras (arms.js)
  ctx.porterBijoux = (bj) => { ctx.bijouxPortes = bj; if (body) mettreBijoux(body, bj); ctx.setBijoux?.(bj); };

  // À appeler à chaque image, après controls.update
  function update(dt, follow = false) {
    if (!body) return;
    const g = body.group;
    const full = follow || !!ctx.selfPose?.full; // motoneige vue de dos : le pilote entier
    // (Boolean : three.js ne cache un objet que sur `false` exact — `undefined` laissait le
    // corps sans tête debout à côté de TOUTES les voitures)
    const show = Boolean((firstBody || full) && (!controls.vehicle || ctx.selfPose?.moto) && !controls.flying && !state.killcam &&
      !state.photoMode && (!state.driving || (ctx.selfPose?.moto && full)) && // (à moto, vue à bord : l'œil est dans le buste)
       !ctx.inPocketHidden && !ctx.hideSelfBody && !ctx.grimpe);
    if (g.visible !== show) g.visible = show;
    if (!show) return;
    // ski / snowboard (glisse.js) : corps tourné comme les skis, jambes
    // immobiles (genoux pliés), plus de foulée qui court sur place
    const pose = ctx.selfPose;
    const p = controls.position, yaw = pose?.yaw ?? controls.yaw;
    // un peu en retrait de l'œil : le torse ne mange pas l'image quand on
    // regarde ses pieds
    const ay = pose?.anchorYaw ?? yaw; // (snowboard : corps de biais, posé au milieu de la planche)
    // (skis : le corps suit les skis, pas le regard — retourné, on avait son
    // propre torse sans tête plein écran ; il revient sous l'œil à mesure
    // qu'on tourne la tête)
    const back = full || pose?.x != null ? 0 : 0.3 * (pose?.anchorYaw != null ? Math.max(0, Math.cos(controls.yaw - ay)) : 1);
    g.position.set((pose?.x ?? p.x) + Math.sin(ay) * back, pose?.y ?? p.y, (pose?.z ?? p.z) + Math.cos(ay) * back);
    g.rotation.order = pose?.ordre ?? 'YXZ'; // (wingsuit : à plat ventre, on se penche autour de la trajectoire)
    g.rotation.set(pose?.pitch ?? 0, yaw, pose?.roll ?? 0);
    g.userData.sit = !!pose?.sit; // assis sur la selle (clip `sit`)
    const v = dt > 0 ? Math.hypot(p.x - lastX, p.z - lastZ) / dt : 0;
    lastX = p.x; lastZ = p.z;
    speed += (Math.min(v, 12) - speed) * Math.min(1, dt * 10);
    g.userData.crouch = pose ? !!pose.crouch : controls.crouched;
    g.userData.posture = pose?.posture ?? null; // skis, parapente (avatars.js tenirPosture)
    g.userData.emote = pose?.emote ?? 0; // (world/emotes.js)
    g.userData.baseY = pose?.y ?? p.y;
    body.animate(0, pose ? 0 : (controls.onGround ? speed : 0) * 2.6);
    for (const [bone, scale, n] of hidden) {
      // (à bord de la motoneige : la tête reste cachée, les bras qui tiennent le guidon se voient)
      // (les clavicules sont filles du COU : pour montrer un bras, le cou reste, seule la tête s'efface)
      const bras = pose?.armL || pose?.armR;
      if (full || (bras && n === 'Bip01_Neck') || (pose?.armL && n === 'Bip01_L_Clavicle') || (pose?.armR && n === 'Bip01_R_Clavicle')) bone.scale.copy(scale);
      else bone.scale.setScalar(0.0001);
    }
    if (pose?.mains) {
      g.updateMatrixWorld(true);
      // [x, y, z] du poignet, puis (facultatif) sens des doigts et sens auriculaire → index
      for (const c of ['l', 'r']) {
        const m = pose.mains[c];
        if (!m) continue;
        body.reachArm(c, m[0], m[1], m[2]);
        if (m.length >= 9) body.orientHand?.(c, m[3], m[4], m[5], m[6], m[7], m[8]);
      }
    }
    if (pose?.mains?.jambes) { g.updateMatrixWorld(true); body.ecarter?.(pose.mains.jambes); }
    if (body.gripHand) {
      body.gripHand('l', pose?.mains?.l && !pose.mains.ouvertes ? 1 : 0);
      body.gripHand('r', pose?.mains?.r && !pose.mains.ouvertes ? 1 : 0);
    }
    pose?.apres?.(body); // (casque du pilote éjecté)
    // Le tri des avatars lit la matrice du modèle avant le rendu.
    body.model.updateWorldMatrix(true, false);
  }

  return { update, load, get ready() { return !!body; }, get failed() { return failed; } };
}

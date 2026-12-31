import { state } from '../state.js';
import { buildAvatar, avatarsEnabled } from './avatars.js';
import { suivreTenue, tenue } from '../tenues.js';
import { varianteDe, varier } from './variantes.js';
import { mettreFoulard } from './soie.js';
import { mettreBijoux } from './bijoux.js';

// TON PROPRE CORPS, à la première personne : le même personnage que celui
// que les autres voient (sa tenue : tenues.js). En baissant les yeux, on voit
// son torse et ses jambes marcher, courir, s'accroupir — et son ombre au
// sol. La tête et les bras de l'avatar sont escamotés (os à l'échelle ~0) :
// les bras visibles restent ceux de l'arme (player/arms.js), au premier plan.
// Au palier Bas, chargement uniquement sur demande pour la vue de dos.
export function createSelfBody(ctx, { controls, getName }) {
  let body = null;
  let lastX = 0, lastZ = 0, speed = 0;
  const firstBody = avatarsEnabled();
  const hidden = [];
  let loading = false, failed = false, again = false;
  function load(refaire = false) {
    if (loading || failed || (body && !refaire)) return;
    loading = true;
    const voulue = tenue().avatar;
    buildAvatar(voulue, { exact: true }).then(async (av) => {
      await varier(av, voulue, varianteDe(getName?.() ?? '', voulue), { joueur: true }).catch(() => {});
      if (voulue !== tenue().avatar) { again = true; return; } // changé pendant le chargement
      if (body) { ctx.scene.remove(body.group); hidden.length = 0; }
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
    }).catch(() => { failed = true; }).finally(() => { loading = false; if (again) { again = false; load(true); } });
  }
  suivreTenue(() => { if (body || loading) { if (loading) again = true; else load(true); } });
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
       !ctx.inPocketHidden && !ctx.hideSelfBody && !ctx.sansCorps && !ctx.grimpe);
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
    const joue = !pose && ctx.guitareEnMain?.corps(body, full, dt); // la guitare dans les bras (guitareTenue.js)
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
    if (body.gripHand && !joue) {
      body.gripHand('l', pose?.mains?.l && !pose.mains.ouvertes ? 1 : 0);
      body.gripHand('r', pose?.mains?.r && !pose.mains.ouvertes ? 1 : 0);
    }
    pose?.apres?.(body); // (casque du pilote éjecté)
    // Le tri des avatars lit la matrice du modèle avant le rendu.
    body.model.updateWorldMatrix(true, false);
  }

  return { update, load, get ready() { return !!body; }, get failed() { return failed; } };
}

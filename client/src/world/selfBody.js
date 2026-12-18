import { state } from '../state.js';
import { buildAvatar, avatarsEnabled, avatarFor } from './avatars.js';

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
        if (bone) hidden.push([bone, bone.scale.clone()]);
      }
      av.group.traverse((o) => { o.frustumCulled = false; });
      av.group.visible = false;
      ctx.scene.add(av.group);
      body = av;
    }).catch(() => { failed = true; }).finally(() => { loading = false; });
  }
  if (firstBody) load();

  // À appeler à chaque image, après controls.update
  function update(dt, follow = false) {
    if (!body) return;
    const g = body.group;
    const show = (firstBody || follow) && !controls.vehicle && !controls.flying && !state.killcam &&
      !state.photoMode && !state.driving && !ctx.inPocketHidden && !ctx.hideSelfBody;
    if (g.visible !== show) g.visible = show;
    if (!show) return;
    // ski / snowboard (glisse.js) : corps tourné comme les skis, jambes
    // immobiles (genoux pliés), plus de foulée qui court sur place
    const pose = ctx.selfPose;
    const p = controls.position, yaw = pose?.yaw ?? controls.yaw;
    // un peu en retrait de l'œil : le torse ne mange pas l'image quand on
    // regarde ses pieds
    const back = follow ? 0 : 0.3;
    const ay = pose?.anchorYaw ?? yaw; // (snowboard : corps de biais, posé au milieu de la planche)
    g.position.set(p.x + Math.sin(ay) * back, pose?.y ?? p.y, p.z + Math.cos(ay) * back);
    g.rotation.y = yaw;
    const v = dt > 0 ? Math.hypot(p.x - lastX, p.z - lastZ) / dt : 0;
    lastX = p.x; lastZ = p.z;
    speed += (Math.min(v, 12) - speed) * Math.min(1, dt * 10);
    g.userData.crouch = pose ? !!pose.crouch : controls.crouched;
    g.userData.baseY = p.y;
    body.animate(0, pose ? 0 : (controls.onGround ? speed : 0) * 2.6);
    for (const [bone, scale] of hidden) {
      if (follow) bone.scale.copy(scale);
      else bone.scale.setScalar(0.0001);
    }
    // Le tri des avatars lit la matrice du modèle avant le rendu.
    body.model.updateWorldMatrix(true, false);
  }

  return { update, load, get ready() { return !!body; }, get failed() { return failed; } };
}

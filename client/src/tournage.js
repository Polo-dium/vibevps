// MODE TOURNAGE (?tournage) : filme le jeu depuis l'appareil qui le fait tourner.
// La caméra suit un plan de tournage écrit ci-dessous, le canvas est enregistré
// par MediaRecorder (le HUD, en HTML, n'est donc pas dans l'image), et la vidéo
// est proposée au téléchargement à la fin. Chargé à la demande : rien dans le
// paquet principal.
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ease = (t) => t * t * (3 - 2 * t);
const EYE = 1.62;

// Plans : `d` durée filmée (s), `pose` temps d'installation avant de filmer
// (chargement du décor autour de la caméra), `vue(t)` avec t de 0 à 1.
// `phase` = heure du jour (0 = lever du soleil, 0,25 = midi, 0,75 = nuit).
const PLANS = [
  { nom: 'Fourvière au lever du soleil', d: 8, pose: 5, vue: (t) => ({
    pos: lerp3([-95, 6.5, -70], [-97, 17, -72], ease(t)), look: [-387, lerp(60, 72, t), -244], fov: lerp(58, 50, t), phase: lerp(0.0, 0.07, t) }) },
  { nom: 'Place Bellecour', d: 6, pose: 4, vue: (t) => {
    const a = lerp(0.59, 1.05, t), r = lerp(110, 96, t);
    return { pos: [Math.sin(a) * r, lerp(42, 34, t), Math.cos(a) * r], look: [0, 6, 0], fov: 60, phase: 0.2 };
  } },
  { nom: 'Cathédrale Saint-Jean', d: 5, pose: 4, vue: (t) => ({
    pos: lerp3([-238, 10, -202], [-226, 17, -194], t), look: [-176, lerp(20, 24, t), -162], fov: 65, phase: 0.23 }) },
  { nom: 'Quais du Rhône', d: 5, pose: 4, vue: (t) => ({
    pos: lerp3([262, 7, 14], [270, 5, -22], t), look: [300, 3, -120], fov: 60, phase: 0.41 }) },
  { nom: 'Concert au théâtre de Fourvière', d: 10, pose: 10, vue: (t) => {
    // demi-cercle côté gradins autour du centre du théâtre (-476, -99)
    const a = lerp(-0.5, 0.25, ease(t)), r = lerp(27, 21, t), fx = 0.837, fz = 0.547;
    return { pos: [-476 + (-fx * Math.cos(a) + fz * Math.sin(a)) * r, lerp(62, 57.5, t), -99 + (-fz * Math.cos(a) - fx * Math.sin(a)) * r],
      look: [-472, 54, -96.5], fov: lerp(66, 58, t), phase: 0.76 };
  } },
  // L'arène en dernier : les bots tirent sur le joueur, et une mort renvoie à Bellecour.
  { nom: 'Arène de Bellecour', d: 10, pose: 9, arene: true, vue: (t) => {
    const a = lerp(0.75, 1.5, t), r = lerp(50, 26, t);
    return { pos: [20000 + Math.sin(a) * r, lerp(17, 5, t), Math.cos(a) * r * 0.75], look: [20000, 2.5, 3], fov: 66, phase: 0.25 };
  } },
];

export function startTournage({ controls, camera, renderer, quality, freezer, hifi, killcam }) {
  const cam = { pos: [0, 30, 0], look: [0, 0, -100], fov: 60, yaw: 0, pitch: 0, joueur: null };
  let actif = false;

  const panneau = document.createElement('div');
  panneau.style.cssText = 'position:fixed;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);z-index:9999;'
    + 'background:rgba(10,14,24,.88);color:#fff;font:600 15px system-ui,sans-serif;padding:12px 16px;border-radius:12px;'
    + 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:92vw;text-align:center';
  const texte = document.createElement('span');
  const bouton = document.createElement('button');
  bouton.style.cssText = 'font:inherit;padding:10px 16px;border:0;border-radius:999px;background:#e0324b;color:#fff';
  panneau.append(texte, bouton);
  document.body.appendChild(panneau);
  const dire = (t) => { texte.textContent = t; };

  const pose = () => {
    if (!actif) return;
    camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(cam.pitch, cam.yaw, 0);
    if (Math.abs(camera.fov - cam.fov) > 1e-3) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    for (const enfant of camera.children) enfant.visible = false; // bras et arme hors champ
    camera.updateMatrixWorld(true);
  };
  const majFreezer = freezer.update.bind(freezer);
  freezer.update = () => { pose(); majFreezer(); }; // juste avant chaque rendu

  function viser(v) {
    Object.assign(cam, v);
    const dx = cam.look[0] - cam.pos[0], dy = cam.look[1] - cam.pos[1], dz = cam.look[2] - cam.pos[2];
    cam.yaw = Math.atan2(-dx, -dz);
    cam.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    // les contrôles regardent du même côté (tri des objets, pluie, son)
    controls.kick(cam.pitch - camera.rotation.x, cam.yaw - controls.yaw);
    if (v.phase != null) globalThis.__forcePhase = v.phase;
  }
  const image = () => new Promise((r) => requestAnimationFrame(r));
  async function tenir(secondes, vue) { // joue `vue(t)` en temps réel
    const t0 = performance.now();
    for (;;) {
      const t = Math.min(1, (performance.now() - t0) / (secondes * 1000));
      viser(vue(t));
      if (t >= 1) return;
      await image();
    }
  }

  function enregistreur() {
    const flux = renderer.domElement.captureStream(30);
    const type = ['video/mp4;codecs=avc1.640028', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
    if (!type) return null;
    const morceaux = [];
    const rec = new MediaRecorder(flux, { mimeType: type, videoBitsPerSecond: 16e6 });
    rec.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
    const fin = new Promise((r) => { rec.onstop = () => r(new Blob(morceaux, { type })); });
    return { rec, fin, ext: type.startsWith('video/mp4') ? 'mp4' : 'webm' };
  }

  async function tourner() {
    if (!enregistreur()) { dire('Ce navigateur ne sait pas enregistrer le canvas.'); return; }
    bouton.hidden = true;
    const prises = []; // une vidéo par plan : fichiers légers, faciles à envoyer et à monter
    // Palier Élevé le temps du tournage, sans que la garde de fluidité le redescende
    const avant = { fov: camera.fov, niveau: quality.level, manuel: localStorage.getItem('lyon_quality_manual') };
    localStorage.setItem('lyon_quality_manual', '1');
    quality.set('eleve');
    const kcStart = killcam.start;
    killcam.start = () => false; // pas de rejeu de mort : la caméra reste au plan
    controls.setRideFollow(() => { const p = cam.joueur ?? cam.pos; return { x: p[0], y: p[1] - EYE, z: p[2] }; });
    actif = true;
    let verrou = null;
    try { verrou = await navigator.wakeLock?.request('screen'); } catch { /* écran non verrouillable : tant pis */ }

    for (let i = 0; i < PLANS.length; i++) {
      const p = PLANS[i];
      dire(`Plan ${i + 1}/${PLANS.length} : ${p.nom} (installation)`);
      cam.joueur = null;
      viser(p.vue(0));
      if (p.arene) {
        await tenir(1.5, () => p.vue(0));
        if (hifi.enter('roue', 'Bellecour')) cam.joueur = [controls.position.x, controls.position.y + EYE, controls.position.z];
      }
      await tenir(p.pose, () => p.vue(0));
      dire(`● Plan ${i + 1}/${PLANS.length} : ${p.nom}`);
      const e = enregistreur();
      e.rec.start(1000);
      await tenir(p.d, p.vue);
      e.rec.stop();
      prises.push({ blob: await e.fin, ext: e.ext });
      if (p.arene && hifi.active) { cam.joueur = null; hifi.exit(); }
    }
    actif = false;
    controls.setRideFollow(null);
    killcam.start = kcStart;
    globalThis.__forcePhase = null;
    camera.fov = avant.fov; camera.updateProjectionMatrix();
    for (const enfant of camera.children) enfant.visible = true;
    quality.set(avant.niveau);
    if (avant.manuel == null) localStorage.removeItem('lyon_quality_manual'); else localStorage.setItem('lyon_quality_manual', avant.manuel);
    try { await verrou?.release(); } catch { /* déjà relâché */ }

    const liens = document.createElement('div');
    liens.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center;width:100%';
    prises.forEach((pr, i) => {
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(pr.blob);
      lien.download = `lyon-vibe-plan${i + 1}.${pr.ext}`;
      lien.textContent = `Plan ${i + 1} (${(pr.blob.size / 1e6).toFixed(0)} Mo)`;
      lien.style.cssText = 'padding:10px 14px;border-radius:999px;background:#e0324b;color:#fff;text-decoration:none';
      liens.appendChild(lien);
    });
    dire('Tournage terminé. Touche chaque plan pour l’enregistrer.');
    panneau.appendChild(liens);
    bouton.hidden = false;
    bouton.textContent = 'Refaire';
    bouton.onclick = () => { liens.remove(); tourner(); };
  }

  const duree = PLANS.reduce((s, p) => s + p.d + p.pose, 0);
  dire(`Mode tournage : ${PLANS.length} plans, environ ${Math.round(duree / 10) * 10} s. Téléphone en paysage, ne touche à rien pendant la prise.`);
  bouton.textContent = 'Lancer le tournage';
  bouton.onclick = tourner;
}

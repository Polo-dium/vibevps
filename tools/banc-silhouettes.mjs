// Exécuter avec Playwright et Vite lancé sur le client. Le banc n’entre
// jamais dans une partie et ne nécessite ni serveur de jeu ni carte OSM.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const sortie = process.argv[2] ?? 'banc-silhouettes';
fs.mkdirSync(sortie, { recursive: true });
const navigateur = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await navigateur.newPage({ viewport: { width: 960, height: 540 } });
  const erreurs = [];
  page.on('pageerror', e => erreurs.push(e.message));
  page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.goto((process.env.VITE_URL ?? 'http://localhost:5173') + '/src/player/weaponModels.js');
  const { images, mesures } = await page.evaluate(async racine => {
    const T = await import('/@id/three');
    const { buildWeaponModel, createWeapon, GRIPS, SIGHTS } = await import('/src/player/weapon.js');
    const { createArms } = await import('/src/player/arms.js');
    const { state } = await import('/src/state.js');
    const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    const scene = new T.Scene();
    scene.background = new T.Color(0x3b414b);
    const soleil = new T.DirectionalLight(0xfff0dc, 2.45);
    soleil.position.set(3, 5, 1);
    const bord = new T.DirectionalLight(0xd0e7ff, 2.2);
    bord.position.set(-2, 2, -3);
    scene.add(soleil, bord, new T.HemisphereLight(0xe4eeff, 0xb7a594, 2.25));
    const images = {}, mesures = {};
    function photo(nom, camera) {
      r.render(scene, camera);
      images[nom] = r.domElement.toDataURL(nom === 'presentoir' ? 'image/jpeg' : 'image/png', 0.94).split(',')[1];
    }
    const { buildAvatar } = await import('/src/world/avatars.js');
    const avatar = await buildAvatar('male_adult_01');
    r.setSize(960, 336);
    for (const id of ['ak', 'm4', 'm16', 'famas', 'mp5', 'pompe', 'kar98k', 'kar98ks', 'sniper']) {
      const objet = buildWeaponModel(id);
      const boite = new T.Box3().setFromObject(objet, true);
      const taille = boite.getSize(new T.Vector3());
      const centre = boite.getCenter(new T.Vector3());
      const rayon = Math.max(taille.z, taille.y / 0.35) * 0.545;
      const camera = new T.OrthographicCamera(-rayon, rayon, rayon * 0.35, -rayon * 0.35, 0.01, 10);
      camera.position.copy(centre).x -= 3;
      camera.lookAt(centre);
      scene.add(objet);
      photo(id, camera);
      mesures[id] = { triangles: r.info.render.triangles, appels: r.info.render.calls };
      scene.remove(objet);
      avatar.armR.add(objet);
      avatar.setArmed(true, 'fusil', GRIPS[id]);
      avatar.animateArmed(0.5, 0);
      avatar.group.updateMatrixWorld(true);
      avatar.group.traverse(o => {
        if (!o.matrixWorld.elements.every(Number.isFinite)) throw Error('Pose invalide ' + id);
      });
      avatar.armR.remove(objet);
    }
    // Vérifier également le véritable assemblage du présentoir de l'arène.
    const { buildFobs } = await import('/src/world/arenaFob.js');
    const { FOB } = await import('/@fs/' + racine + '/shared/arena-layout.js');
    const groupe = new T.Group();
    buildFobs({ updatables: [] }, groupe);
    const mur = new T.OrthographicCamera(-5.65, 5.65, 1.63, -1.63, 2.58, 3.28);
    mur.position.set(FOB.rack.x + 3, 1.48, 0);
    mur.lookAt(FOB.rack.x, 1.48, 0);
    scene.add(groupe);
    r.setSize(1582, 456);
    photo('presentoir', mur);
    scene.remove(groupe);
    r.setSize(960, 540);
    const camera = new T.PerspectiveCamera(70, 16 / 9, 0.1, 150);
    scene.add(camera);
    // Fond de studio avec un sol quadrillé et des volumes à plusieurs
    // profondeurs pour rendre les changements de caméra visibles.
    scene.background = new T.Color(0x9bb8d1);
    scene.fog = new T.Fog(0x9bb8d1, 5, 35);
    const sol = new T.GridHelper(60, 60, 0x526576, 0x768998);
    sol.position.y = -1.6;
    scene.add(sol);
    for (let i = -10; i <= 10; i++) {
      const h = 2.4 + 0.8 * Math.cos(3 * i);
      const volume = new T.Mesh(new T.BoxGeometry(1.7, h, 1.7),
        new T.MeshLambertMaterial({ color: [0x61798a, 0x88969c, 0xb9a893][(i + 10) % 3] }));
      volume.position.set(i * 1.85, h / 2 - 1.6, -12 - 2 * Math.cos(i * 2));
      scene.add(volume);
    }
    state.overlayOpen = false;
    state.pointerLocked = true;
    let zoom = null;
    // Les objets de décor transitoires des animations restent hors du studio.
    const effets = new T.Scene();
    const vue = createWeapon(camera, effets, [], {
      onAmmoChange() {}, onWeaponChange() {}, onScope(v) { zoom = v; },
    });
    const bras = createArms(camera);
    for (const id of ['ak', 'm4', 'm16', 'famas', 'mp5', 'kar98k', 'pompe', 'sniper', 'kar98ks']) {
      vue.give(id);
      vue.equip(id);
      // Échantillonner le mouvement de chaque sous-groupe mobile.
      if (id !== 'kar98ks') { // (toutes les armes à partition : recharges.js)
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          globalThis.__reloadT = t;
          vue.update(1 / 60, false);
          vue.holder.updateMatrixWorld(true);
          vue.holder.traverse(o => {
            if (!o.matrixWorld.elements.every(Number.isFinite)) throw Error('Animation invalide ' + id);
          });
        }
        delete globalThis.__reloadT;
      }
      for (const haut of [false, true]) {
        vue.setAds(haut);
        for (let i = 0; i < 80; i++) {
          vue.update(1 / 60, false);
          bras.update(1 / 60, 'weapon', false, vue.holder);
        }
        if (haut && SIGHTS?.[id]) {
          vue.holder.updateWorldMatrix(true, false);
          camera.updateMatrixWorld();
          const s = SIGHTS[id];
          const ecart = [0, 2].map(i => {
            const v = new T.Vector3(0, s[i + 1], -s[i]).applyMatrix4(vue.holder.matrixWorld).project(camera);
            return Math.hypot(v.x * 480, v.y * 270);
          });
          mesures[id].ecartPixels = Math.max(...ecart);
          if (!(mesures[id].ecartPixels < 1)) throw Error('Projection hors tolérance ' + id);
        }
        if (!['ak', 'm4', 'kar98ks'].includes(id)) continue;
        bras.setVisible(!zoom);
        photo(id + (haut ? '-epaule' : '-hanche'), camera);
      }
    }
    if (!zoom || vue.holder.visible) throw Error('Surcouche de la lunette absente');
    document.body.replaceChildren(r.domElement);
    document.body.style.margin = '0';
    const cadre = document.createElement('div');
    cadre.id = 'scope';
    cadre.innerHTML = '<div class="scope-h"></div><div class="scope-v"></div><span id="scope-zoom"></span>';
    cadre.lastElementChild.textContent = '×' + zoom;
    document.body.append(cadre);
    return { images, mesures };
  }, process.cwd().replaceAll('\\', '/'));
  await page.addStyleTag({ url: '/src/ui/styles.css' });
  await page.screenshot({path: path.join(sortie, 'kar98ks-epaule.png')});
  delete images['kar98ks-epaule'];
  if (erreurs.length) throw Error(erreurs.join('\n'));
  for (const [nom, pixels] of Object.entries(images))
    fs.writeFileSync(path.join(sortie, nom + (nom === 'presentoir' ? '.jpg' : '.png')), Buffer.from(pixels, 'base64'));
  fs.writeFileSync(path.join(sortie, 'stats.json'), JSON.stringify(mesures, null, 2) + '\n');
  console.table(mesures);
} finally {
  await navigateur.close();
}

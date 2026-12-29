// SOLEIL ET LUNE du ciel (sortis de main.js le 29/12/2026 : le vol à part, vol/scene.js, montre les mêmes)
import * as THREE from 'three';

function halo() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), d = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [t, a] of [[0, '255, 248, 220, 0.9'], [0.25, '255, 240, 190, 0.45'], [0.6, '255, 235, 170, 0.12'], [1, '255, 235, 170, 0']]) d.addColorStop(t, `rgba(${a})`);
  g.fillStyle = d; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
}
/** depthWrite false + renderOrder négatif : dessinés après le dôme (dernier des opaques, sky.js) mais AVANT le panorama des Alpes, qui se
 *  fond donc par-dessus — soleil et lune se lèvent DERRIÈRE les montagnes. */
export function creerAstres(scene) {
  // au FOND de l'image, comme le ciel : leur sphère, à quelques kilomètres, passait devant les sommets plus lointains
  const auFond = (m) => { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\ngl_Position.z = gl_Position.w * 0.999999;'); }; m.customProgramCacheKey = () => 'au-fond'; return m; };
  const boule = (r, n, color) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, n, n), auFond(new THREE.MeshBasicMaterial({ color, fog: false, depthWrite: false, transparent: true }))); m.renderOrder = -8; scene.add(m); return m; };
  const lueur = (o) => { const s = new THREE.Sprite(auFond(new THREE.SpriteMaterial({ map: halo(), transparent: true, depthWrite: false, fog: false, ...o }))); s.renderOrder = -7; scene.add(s); return s; };
  const soleil = boule(24, 20, 0xfff6d8), sHalo = lueur({}), lune = boule(16, 16, 0xf2f5ff), lHalo = lueur({ color: 0xbfd2ff, opacity: 0.42 });
  soleil.position.set(-360, 520, 200); sHalo.scale.set(220, 220, 1); sHalo.position.copy(soleil.position); lune.visible = lHalo.visible = false;
  return {
    soleil, sHalo, lune, lHalo,
    /** accrochés à l'ŒIL : leur direction est la même partout et coïncide avec le disque du dôme (sinon, deux soleils loin de Bellecour).
     *  `elev` = sinus de la phase ; `rayon` assez grand pour que levers et couchers aient lieu au-delà du monde jouable */
    placer(oeil, env, elev, rayon, cache = false) {
      const k = rayon / 620;
      soleil.position.copy(oeil).addScaledVector(env.sunDir, rayon); soleil.scale.setScalar(k); soleil.visible = elev > -0.12 && !cache;
      sHalo.position.copy(soleil.position); sHalo.scale.setScalar(220 * k);
      // (ciel couvert ou dans la couche : plus de disque à travers les nuages)
      const net = 1 - Math.min(1, Math.max(env.overcast ?? 0, env.storm ?? 0) * 1.25); soleil.material.opacity = net; if (net < 0.02) soleil.visible = false;
      sHalo.material.opacity = Math.max(0, Math.min(1, elev * 3 + 0.25)) * (0.25 + 0.75 * net); sHalo.visible = soleil.visible;
      lune.position.copy(oeil).addScaledVector(env.sunDir, -rayon); lune.scale.setScalar(k * 1.5); lune.visible = elev < 0.1 && !cache;
      lHalo.position.copy(lune.position); lHalo.scale.setScalar(120 * k); lHalo.material.opacity = THREE.MathUtils.clamp(-elev * 2 + 0.25, 0.18, 0.48); lHalo.visible = lune.visible;
    },
  };
}

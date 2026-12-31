import * as THREE from 'three';
import { fleurOuverte } from '../player/pistilPop.js';
import { aFleur } from '../../../shared/foret-quete.js';
// CE QUE FAIT LE PISTIL-POP EN VILLE (31/12/2026) : une graine lumineuse, et une fleur éclot là où elle tombe — mur, sol,
// voiture, ou sur quelqu'un (elle le suit). Aucun dégât, aucun délit : les passants rient, les zombies s'arrêtent pour
// éternuer (`userData.fleur` d'une cible : passersby.js, invasion.js). Les autres joueurs voient les mêmes fleurs : le
// message `shot` habituel + l'arme en main. Une fleur = une instance ; pétales = un nuage de points. 2 draw calls.
const N = 60, VIE = 26, NP = 150, V = 46, TEINTES = [0xff7d9c, 0xffb13d, 0xf6f0ff, 0xc58bff, 0xff6a4a, 0x8fd0ff];
const rebond = (t) => (t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2);
export function createPistil(ctx, { audio, surfaceAt, position }) {
  const geo = fleurOuverte(), mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const im = new THREE.InstancedMesh(geo, mat, N); im.name = 'pistil-fleurs'; im.frustumCulled = false; im.castShadow = false; im.count = 0; im.visible = false; im.userData.noCull = true;
  im.setColorAt(0, new THREE.Color(1, 1, 1)); im.instanceColor.setUsage(THREE.DynamicDrawUsage); ctx.scene.add(im);
  const pp = new Float32Array(NP * 3).fill(-9999), pc = new Float32Array(NP * 3), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const petale = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(16, 16, 13, 8, 0.7, 0, 7); g.fill(); return new THREE.CanvasTexture(c); })();
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ map: petale, size: 0.07, vertexColors: true, transparent: true, alphaTest: 0.4, depthWrite: false })); pts.name = 'pistil-petales'; pts.frustumCulled = false; pts.visible = false; pts.userData.noCull = true; ctx.scene.add(pts);
  const part = Array.from({ length: NP }, () => ({ t: 0 })); let ip = 0, vivants = 0;
  const graines = [], gGeo = new THREE.SphereGeometry(0.055, 10, 8), gMat = new THREE.MeshBasicMaterial({ color: 0xe4ff6a });
  const fleurs = []; let rang = 0;
  const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
  function petales(p, n, teinte) {
    _c.set(teinte);
    for (let i = 0; i < n; i++) {
      const k = ip++ % NP, a = Math.random() * 6.28, h = 0.6 + Math.random() * 1.6; if (part[k].t <= 0) vivants++;
      Object.assign(part[k], { t: 1.1 + Math.random() * 0.9, x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * h, vz: Math.sin(a) * h, vy: 1.2 + Math.random() * 1.8, f: Math.random() * 6 });
      pc[k * 3] = _c.r; pc[k * 3 + 1] = _c.g; pc[k * 3 + 2] = _c.b;
    }
    pg.attributes.color.needsUpdate = true; pts.visible = true;
  }
  function eclore(p, normale, objet) {
    const teinte = TEINTES[rang++ % TEINTES.length], d = position?.() ? p.distanceTo(position()) : 0, vol = Math.max(0, 1 - d / 45);
    if (vol > 0.03) audio.joue?.('foret-visqueux', { vol: 0.5 * vol, rate: 1.7 + Math.random() * 0.4 });
    petales(p, 12, teinte);
    if (!normale && !objet) return; // en l'air : rien que des pétales
    const f = { t: 0, teinte, tour: Math.random() * 6.28, k: 0.8 + Math.random() * 0.6, n: (normale ?? Y).clone().normalize(), p: p.clone(), o: null, vie: objet ? 9 : VIE };
    if (objet) { objet.updateWorldMatrix(true, false); f.o = objet; f.p = objet.worldToLocal(p.clone()); f.k *= 1.25; }
    if (fleurs.length >= N) fleurs.shift(); fleurs.push(f);
  }
  /** a → b (tableaux monde) ; objet = maillage touché, normale = celle du mur */
  function tirer(a, b, objet = null) {
    const de = new THREE.Vector3(...a), vers = new THREE.Vector3(...b), d = de.distanceTo(vers), o = new THREE.Mesh(gGeo, gMat); o.position.copy(de); ctx.scene.add(o);
    if (graines.length > 12) { const g = graines.shift(); ctx.scene.remove(g.o); }
    graines.push({ o, de, vers, t: 0, T: Math.max(0.04, d / V), objet });
  }
  function update(dt) {
    for (let i = graines.length - 1; i >= 0; i--) {
      const g = graines[i]; g.t += dt / g.T; g.o.position.lerpVectors(g.de, g.vers, Math.min(1, g.t)); g.o.position.y += Math.sin(Math.min(1, g.t) * Math.PI) * 0.12 * g.T * 4; g.o.scale.setScalar(1 + 0.25 * Math.sin(g.t * 40));
      if (g.t < 1) continue; ctx.scene.remove(g.o); graines.splice(i, 1);
      const s = g.objet ? null : surfaceAt?.(g.vers); eclore(g.vers, s?.normal ?? null, g.objet); g.objet?.userData.fleur?.();
    }
    if (fleurs.length || im.count) {
      let n = 0;
      for (let i = fleurs.length - 1; i >= 0; i--) { const f = fleurs[i]; f.t += dt; let vu = true; for (let o = f.o; o; o = o.parent) if (o !== f.o && o.visible === false) vu = false; if (f.t > f.vie || !vu || (f.o && !f.o.parent)) fleurs.splice(i, 1); }
      for (const f of fleurs) {
        if (f.o) { _v.copy(f.p); f.o.localToWorld(_v); _n.copy(Y); } else { _v.copy(f.p); _n.copy(f.n); }
        const k = f.k * rebond(Math.min(1, f.t / 0.38)) * Math.min(1, (f.vie - f.t) / 1.2);
        _q.setFromUnitVectors(Y, _n).multiply(_q2.setFromAxisAngle(Y, f.tour)); im.setMatrixAt(n, _m.compose(_v, _q, _s.setScalar(Math.max(0.001, k * 1.9)))); im.setColorAt(n++, _c.set(f.teinte));
      }
      im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
    }
    if (vivants > 0) {
      vivants = 0;
      for (let k = 0; k < NP; k++) { const q = part[k]; if (q.t <= 0) continue; q.t -= dt; if (q.t <= 0) { pp[k * 3 + 1] = -9999; continue; } vivants++; q.vy = Math.max(-0.7, q.vy - 5 * dt); q.vx *= 1 - 1.6 * dt; q.vz *= 1 - 1.6 * dt; q.f += dt * 5; q.x += (q.vx + 0.35 * Math.sin(q.f)) * dt; q.y += q.vy * dt; q.z += (q.vz + 0.35 * Math.cos(q.f)) * dt; pp[k * 3] = q.x; pp[k * 3 + 1] = q.y; pp[k * 3 + 2] = q.z; }
      pg.attributes.position.needsUpdate = true; pts.visible = vivants > 0;
    }
  }
  return { tirer, update, get fleurs() { return fleurs.length; }, gagne: () => { try { return aFleur(localStorage.getItem('lyon_foret')); } catch { return false; } } };
}

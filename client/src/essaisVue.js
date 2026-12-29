// La vue 3D de la page des essais (essais.js) : les hélicoptères, de dehors (on tourne autour) ou depuis une place.
import * as THREE from 'three';
import { creerHelicoPolice } from './world/helicoPolice.js';
import { creerTigre } from './world/tigre.js';

export function creerVue(boite) {
  const G = new THREE.WebGLRenderer({ antialias: true }), S = new THREE.Scene(), C = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 3000); G.setPixelRatio(Math.min(2, devicePixelRatio)); G.toneMapping = THREE.ACESFilmicToneMapping; boite.append(G.domElement);
  S.background = new THREE.Color(0x9fc3e6); const ciel = new THREE.HemisphereLight(0xcfe2ff, 0x766d60, 1.6), soleil = new THREE.DirectionalLight(0xfff2dd, 2.4); soleil.position.set(-40, 60, -20); S.add(ciel, soleil);
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshLambertMaterial({ color: 0x6f8a55 })); sol.rotation.x = -Math.PI / 2; const grille = new THREE.GridHelper(3000, 150, 0x51663d, 0x5d7447); S.add(sol, grille);
  const H = {}, bati = { police: creerHelicoPolice, tigre: creerTigre }; let v = null, a = 0.9, b = 0.25, T = performance.now(), charge = 0;
  const taille = () => { const w = boite.clientWidth, h = boite.clientHeight; if (w && h) { G.setSize(w, h, false); C.aspect = w / h; C.updateProjectionMatrix(); } }; new ResizeObserver(taille).observe(boite);
  let p0 = null; boite.addEventListener('pointerdown', (e) => { p0 = [e.clientX, e.clientY]; boite.setPointerCapture(e.pointerId); }); boite.addEventListener('pointermove', (e) => { if (!p0) return; const s = v?.oeil ? 1 : -1; a -= (e.clientX - p0[0]) * 0.006 * -s; b = Math.max(v?.oeil ? -1.4 : -0.1, Math.min(1.4, b - (e.clientY - p0[1]) * 0.005 * -s)); p0 = [e.clientX, e.clientY]; }); boite.addEventListener('pointerup', () => { p0 = null; });
  G.setAnimationLoop((t) => {
    const dt = Math.min(0.05, (t - T) / 1000); T = t; if (!v || !boite.offsetParent) return; const h = H[v.h], U = h.userData; U.passagers = v.passagers ?? 0; const vol = !!v.oeil; sol.position.y = vol ? -45 : 0; grille.position.y = sol.position.y + 0.03;
    U.animer(dt, { occupe: vol, rotor: vol ? 1 : 0, d: 3 }); if (vol) U.tableau?.(dt, { rotor: 1, cap: 0.4, tangage: 0.02, roulis: 0, vitesse: 34, alt: 45, gaz: 0.6, q: h.quaternion, p: h.position, vel: new THREE.Vector3(0, 0, -34), bombe: true });
    if (vol) { C.position.set(...v.oeil); C.rotation.set(b, a, 0, 'YXZ'); } else { C.position.set(Math.sin(a) * Math.cos(b) * v.o, 1.9 + Math.sin(b) * v.o, -Math.cos(a) * Math.cos(b) * v.o); C.lookAt(0, 1.9, 0); } G.render(S, C);
  });
  return {
    async montrer(n) { const k = ++charge, h = (H[n.h] ??= (() => { const x = bati[n.h](); S.add(x); x.visible = false; return x; })()); taille(); await h.userData.charger(); if (k !== charge) return; for (const x of Object.values(H)) { x.visible = x === h; x.userData.setPlace(null); } h.userData.setPlace(n.place ?? null); v = n; a = n.oeil ? n.cap : -0.9; b = n.oeil ? -0.08 : 0.16; },
    regler(k, x) { if (k === 'expo') G.toneMappingExposure = x; else if (k === 'soleil') soleil.intensity = x; else if (k === 'ciel') ciel.intensity = x; else if (k === 'chaleur') soleil.color.setRGB(1, 0.89 - 0.18 * Math.max(0, x) + 0.05 * Math.max(0, -x), 0.73 - 0.45 * Math.max(0, x) + 0.27 * Math.max(0, -x)); else if (k === 'sature') G.domElement.style.filter = `saturate(${x})`; },
  };
}

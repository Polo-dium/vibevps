import * as THREE from 'three';

// Effets du prototype de destruction : explosion (éclair, boule de feu,
// fumée, poussière), roquette et sa traînée, éclats d'impact. Sprites et
// points additifs recyclés, aucune lumière ajoutée (règle « perf mobile »).

function disque(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [k, col] of stops) gr.addColorStop(k, col);
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function creerEffets(scene) {
  const texFeu = disque([[0, 'rgba(255,250,220,1)'], [0.25, 'rgba(255,180,60,0.95)'], [0.6, 'rgba(200,60,10,0.5)'], [1, 'rgba(60,10,0,0)']]);
  const texFumee = disque([[0, 'rgba(255,255,255,0.75)'], [0.5, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]);
  const items = [];
  // réserve de sprites
  const pool = [];
  function sprite(additif) {
    let s = pool.find((p) => !p.visible && p.userData.add === additif);
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: additif ? texFeu : texFumee, transparent: true, depthWrite: false,
        blending: additif ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      s.userData.add = additif;
      scene.add(s);
      pool.push(s);
    }
    s.visible = true;
    return s;
  }
  // poussière et éclats : un nuage de points recyclé
  const N = 600;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), vie = new Float32Array(N), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) pos[i * 3 + 1] = -100; // rangés sous le sol
  const gp = new THREE.BufferGeometry();
  gp.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  gp.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(gp, new THREE.PointsMaterial({ size: 0.07, vertexColors: true, transparent: true, opacity: 0.95 }));
  pts.frustumCulled = false;
  scene.add(pts);
  let tete = 0;
  function eclats(p, n, v, teinte) {
    for (let k = 0; k < n; k++) {
      const i = tete++ % N;
      pos.set([p.x, p.y, p.z], i * 3);
      const a = Math.random() * Math.PI * 2, b = Math.random() * 0.9 + 0.1;
      const s = v * (0.3 + Math.random());
      vel.set([Math.cos(a) * s * (1 - b * 0.5), b * s, Math.sin(a) * s * (1 - b * 0.5)], i * 3);
      vie[i] = 1.2 + Math.random() * 1.2;
      const g = teinte * (0.7 + Math.random() * 0.3);
      col.set([g, g * 0.96, g * 0.9], i * 3);
    }
  }
  return {
    explosion(p, taille = 1) {
      const f = sprite(true);
      f.position.copy(p);
      items.push({ s: f, t: 0, d: 0.45, k: 'feu', taille: 4.5 * taille });
      for (let i = 0; i < 9; i++) {
        const s = sprite(false);
        s.position.copy(p).add(new THREE.Vector3((Math.random() - 0.5) * 1.5, Math.random() * 1.2, (Math.random() - 0.5) * 1.5).multiplyScalar(taille));
        s.material.color.setScalar(0.55 + Math.random() * 0.25);
        items.push({ s, t: -Math.random() * 0.15, d: 2.6 + Math.random() * 1.5, k: 'fumee', taille: (2.4 + Math.random() * 2) * taille, monte: 0.6 + Math.random() * 0.8 });
      }
      eclats(p, 160, 9 * taille, 0.62);
    },
    impact(p) {
      eclats(p, 14, 3.5, 0.7);
      const s = sprite(false);
      s.position.copy(p);
      s.material.color.setScalar(0.75);
      items.push({ s, t: 0, d: 0.9, k: 'fumee', taille: 0.9, monte: 0.3 });
    },
    // poussière qui tombe d'un morceau arraché
    poussiere(p) { eclats(p, 6, 1.2, 0.75); },
    // traînée de la roquette
    trainee(p) {
      const s = sprite(false);
      s.position.copy(p);
      s.material.color.setScalar(0.85);
      items.push({ s, t: 0, d: 1.1, k: 'fumee', taille: 0.7, monte: 0.15 });
    },
    update(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.t += dt;
        if (it.t < 0) { it.s.visible = false; continue; }
        it.s.visible = true;
        const k = it.t / it.d;
        if (k >= 1) { it.s.visible = false; items.splice(i, 1); continue; }
        if (it.k === 'feu') {
          it.s.scale.setScalar(it.taille * (0.4 + k * 0.9));
          it.s.material.opacity = 1 - k;
        } else {
          it.s.scale.setScalar(it.taille * (0.5 + k * 1.2));
          it.s.material.opacity = 0.7 * (1 - k) * Math.min(1, it.t * 8);
          it.s.position.y += it.monte * dt;
        }
      }
      for (let i = 0; i < N; i++) {
        if (vie[i] <= 0) continue;
        vie[i] -= dt;
        const o = i * 3;
        vel[o + 1] -= 9.8 * dt;
        pos[o] += vel[o] * dt; pos[o + 1] += vel[o + 1] * dt; pos[o + 2] += vel[o + 2] * dt;
        if (pos[o + 1] < 0.02) { pos[o + 1] = 0.02; vel[o] *= 0.5; vel[o + 2] *= 0.5; vel[o + 1] *= -0.2; }
        if (vie[i] <= 0) pos[o + 1] = -100;
      }
      gp.attributes.position.needsUpdate = true;
      gp.attributes.color.needsUpdate = true;
    },
  };
}

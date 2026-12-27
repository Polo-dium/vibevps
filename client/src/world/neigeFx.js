// POUDREUSE ET TRACES (18/12/2026) : ce que la glisse laisse derrière elle.
//   - GERBES de neige : un nuage de points (320, recyclés) animé dans le
//     shader — en dérapage et en virage appuyé (vitesse latérale), au
//     chasse-neige, et une bouffée à chaque réception de saut ou chute ;
//   - TRACES : deux sillons (skis) ou un large (planche) dessinés dans la
//     neige derrière soi, anneau de 900 tronçons posés sur le relief, élargis
//     quand ça dérape, coupés pendant les sauts.
// 2 draw calls, rien sur le réseau (chacun voit les siennes).
import * as THREE from 'three';

export function createNeigeFx(ctx, H) {
  const scene = ctx.scene;
  // ---------- gerbes
  const N = 320;
  const p0 = new Float32Array(N * 3), v0 = new Float32Array(N * 3), meta = new Float32Array(N * 3).fill(-99); // naissance, durée, taille
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p0, 3));
  g.setAttribute('aV', new THREE.BufferAttribute(v0, 3));
  g.setAttribute('aM', new THREE.BufferAttribute(meta, 3));
  const U = { uT: { value: 0 }, uPx: { value: 700 }, uLight: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec3 aV; attribute vec3 aM; uniform float uT, uPx; varying float vA;
      void main() {
        float age = uT - aM.x, k = clamp(age / aM.y, 0.0, 1.0);
        vec3 p = position + aV * age * (1.0 - 0.35 * k) + vec3(0.0, -4.2, 0.0) * age * age;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(uPx * aM.z * (0.35 + 1.2 * k) / max(0.3, -mv.z), 1.0, 220.0);
        vA = (age < 0.0 || k >= 1.0) ? 0.0 : (1.0 - k) * (1.0 - k) * smoothstep(0.0, 0.08, k);
        if (vA <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `
      uniform float uLight; varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.25, r) * vA * 0.55;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.93, 0.96, 1.0) * uLight, a);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false; pts.name = 'poudreuse'; pts.renderOrder = 4;
  pts.userData.noCull = true; // (culling.js le mesurait VIDE, à l'origine du monde : plus de gerbe à plus de 150 m du bourg)
  scene.add(pts);
  let head = 0, dirty = false;
  const puff = (x, y, z, vx, vy, vz, life, size) => {
    const i = head; head = (head + 1) % N;
    p0.set([x, y, z], i * 3); v0.set([vx, vy, vz], i * 3); meta.set([U.uT.value, life, size], i * 3);
    dirty = true;
  };
  const rnd = () => Math.random() - 0.5; // cosmétique, local : pas de graine

  // ---------- traces
  // (couleur et opacité PAR SOMMET : une trace de chenille a un fond sombre,
  // un bord à l'ombre et un bord éclairé — elle se lit « enfoncée »)
  const Q = 2400;
  const tp = new Float32Array(Q * 18), tc = new Float32Array(Q * 24);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3));
  tg.setAttribute('color', new THREE.BufferAttribute(tc, 4));
  tg.attributes.position.setUsage(THREE.DynamicDrawUsage); tg.attributes.color.setUsage(THREE.DynamicDrawUsage);
  const tm = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const SKI_C = [0.226, 0.3, 0.48, 0.4]; // (l'ancien 0x8395b8 à 40 %)
  const traces = new THREE.Mesh(tg, tm);
  traces.frustumCulled = false; traces.name = 'traces-ski'; traces.renderOrder = 2;
  traces.userData.noCull = true; // (idem : les traces disparaissaient loin du bourg)
  scene.add(traces);
  let qh = 0, tDirty = false, q0 = 0, qN = 0; // tronçons à renvoyer au GPU : [q0, q0 + qN[
  const quad = (a, b, c, d, col = SKI_C) => {
    if (!qN) q0 = qh; else if (qh < q0) { q0 = 0; qN = Q - 1; } // (l'anneau a bouclé : on renvoie tout)
    const o = qh * 18, oc = qh * 24;
    qN = Math.min(Q, Math.max(qN, qh - q0) + 1);
    qh = (qh + 1) % Q;
    let k = 0, kc = 0;
    for (const v of [a, b, c, a, c, d]) {
      tp[o + k++] = v[0]; tp[o + k++] = H(v[0], v[1]) + 0.045; tp[o + k++] = v[1];
      tc[oc + kc++] = col[0]; tc[oc + kc++] = col[1]; tc[oc + kc++] = col[2]; tc[oc + kc++] = col[3];
    }
    tDirty = true;
  };
  let prev = null, lastX = 0, lastZ = 0, wasAir = false, acc = 0, accR = 0, rib = false;

  ctx.updatables.push((dt) => {
    U.uT.value += dt;
    U.uPx.value = (ctx.renderer?.domElement?.height ?? window.innerHeight) * 0.9;
    U.uLight.value = 0.3 + 0.7 * (1 - (ctx.env?.night ?? 0));
    if (dirty) { g.attributes.position.needsUpdate = g.attributes.aV.needsUpdate = g.attributes.aM.needsUpdate = true; dirty = false; }
    if (tDirty) {
      const P = tg.attributes.position, C = tg.attributes.color;
      P.clearUpdateRanges(); C.clearUpdateRanges();
      P.addUpdateRange(q0 * 18, qN * 18); C.addUpdateRange(q0 * 24, qN * 24);
      P.needsUpdate = C.needsUpdate = true; tDirty = false; qN = 0;
    }
  });

  return {
    // une image de glisse : position des pieds, avant (fx, fz) unitaire, vitesse
    step(dt, s) {
      const rx = -s.fz, rz = s.fx; // droite
      const vf = s.vx * s.fx + s.vz * s.fz, vl = s.vx * rx + s.vz * rz, v = Math.hypot(s.vx, s.vz);
      if (s.air) { prev = null; wasAir = true; return; }
      if (wasAir) {
        // réception : bouffée en couronne
        wasAir = false;
        const n = Math.min(40, 10 + (s.impact ?? 6) * 3);
        for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 1.5 + Math.random() * 3.5; puff(s.x + Math.cos(a) * 0.4, s.y + 0.1, s.z + Math.sin(a) * 0.4, Math.cos(a) * r + s.vx * 0.35, 1.2 + Math.random() * 2.6, Math.sin(a) * r + s.vz * 0.35, 0.7 + Math.random() * 0.6, 0.5 + Math.random() * 0.5); }
      }
      // gerbe : la neige part du côté où les carres raclent
      const rate = Math.min(110, Math.max(0, Math.abs(vl) - 1.0) * 16 + (s.brake ? v * 2.5 : 0) + (s.crash ? v * 6 : 0) + Math.max(0, v - 12) * 0.6);
      acc += rate * dt;
      while (acc >= 1) {
        acc -= 1;
        const k = 0.35 + Math.random() * 0.45;
        puff(s.x + rnd() * 0.5 - s.fx * 0.4, s.y + 0.05, s.z + rnd() * 0.5 - s.fz * 0.4,
          rx * vl * k + s.fx * vf * 0.3 + rnd() * 1.2, 0.9 + Math.random() * 2.2 + Math.abs(vl) * 0.12, rz * vl * k + s.fz * vf * 0.3 + rnd() * 1.2,
          0.55 + Math.random() * 0.55, 0.3 + Math.random() * 0.4 + Math.min(0.5, Math.abs(vl) * 0.05));
      }
      // gerbe de la chenille (motoneige) : la neige part en arrière et en l'air
      if (s.roost > 0) {
        accR += s.roost * dt;
        while (accR >= 1) {
          accR -= 1;
          const b = 2.5 + Math.random() * 5.5;
          puff(s.x + rx * rnd() * 0.4, s.y + 0.1, s.z + rz * rnd() * 0.4,
            s.vx * 0.55 - s.fx * b + rx * rnd() * 2.2, 2.2 + Math.random() * 4.6, s.vz * 0.55 - s.fz * b + rz * rnd() * 2.2,
            0.7 + Math.random() * 0.7, 0.45 + Math.random() * 0.6);
        }
      }
      // traces : un tronçon tous les 0,6 m
      // déplacé d'un coup (point de départ, remontée) : la trace repart de là
      if (prev && Math.hypot(s.x - lastX, s.z - lastZ) > 6) prev = null;
      if (!prev) { lastX = s.x; lastZ = s.z; }
      if (prev && Math.hypot(s.x - lastX, s.z - lastZ) < (s.chenille ? 0.34 : 0.6)) return;
      const wide = 1 + Math.min(3, Math.abs(vl) * 0.3);
      // motoneige : fond de la chenille (crampons : un tronçon sur deux plus
      // sombre), bord à l'ombre, bord au soleil, et les deux skis devant
      rib = !rib;
      const strips = s.chenille ? [
        [0, 0.19 * wide, rib ? [0.16, 0.21, 0.36, 0.62] : [0.24, 0.3, 0.46, 0.44]],
        [-0.215 * wide, 0.035, [0.1, 0.14, 0.27, 0.6]],
        [0.215 * wide, 0.04, [1, 1, 1, 0.75]],
        // (les patins sont DEVANT : leur trace naît sous eux, pas derrière la machine — `s.patins` = leur avance sur la chenille)
        [-0.5, 0.075, [0.2, 0.26, 0.43, 0.5], s.patins], [0.5, 0.075, [0.2, 0.26, 0.43, 0.5], s.patins],
        [-0.415, 0.02, [1, 1, 1, 0.6], s.patins], [0.585, 0.02, [1, 1, 1, 0.6], s.patins],
      ] : s.board ? [[0, 0.15 * wide]] : [[-0.17, 0.05 * wide], [0.17, 0.05 * wide]];
      const cur = strips.map(([o, hw, , av = 0]) => { const x = s.x + s.fx * av, z = s.z + s.fz * av; return [[x + rx * (o - hw), z + rz * (o - hw)], [x + rx * (o + hw), z + rz * (o + hw)]]; });
      if (prev && prev.length === cur.length && v > 0.4) for (let i = 0; i < cur.length; i++) quad(prev[i][0], prev[i][1], cur[i][1], cur[i][0], strips[i][2]);
      prev = cur; lastX = s.x; lastZ = s.z;
    },
    stop() { prev = null; wasAir = false; },
  };
}

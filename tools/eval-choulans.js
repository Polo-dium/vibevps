// La Choulans : ce qui recouvre la chaussée le long de la course (échantillons tous les mètres, 7 en travers), et des vues.
//   …/banc-ciel.mjs --eval=tools/eval-choulans.js  (vraie ville) ; __vuesSeules : sans l'analyse
(async () => { window.__vuesSeules ??= /[?&]vues/.test(location.search);
  const g = window.__game, x = g.ctx, c = g.controls, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = []; window.__photos = {};
  const { choulans } = await import('/src/world/choulans.js'); const P = choulans.points, S = [];
  let D = 0; for (let i = 0; i + 1 < P.length; i++) { const [ax, az] = P[i], [bx, bz] = P[i + 1], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l; for (let s = 0; s < l; s += 1) for (const o of [-3, -2, -1, 0, 1, 2, 3]) S.push({ x: ax + ux * s - uz * o, z: az + uz * s + ux * o, d: D + s, o, L: [] }); D += l; }
  if (!window.__vuesSeules) {
    const G = new Map(), K = (a, b) => a * 100003 + b; for (const s of S) { const k = K(Math.floor(s.x / 4), Math.floor(s.z / 4)); let t = G.get(k); if (!t) G.set(k, t = []); t.push(s); }
    const v = [0, 1, 2].map(() => new g.camera.position.constructor()), vus = new Set();
    x.scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || !o.geometry?.attributes.position || vus.has(o)) return; vus.add(o);
      const nom = o.userData.tileOf?.name || o.name || o.parent?.name || o.material?.name || '?', q = o.geometry, p = q.attributes.position, I = q.index, n = (I ? I.count : p.count) / 3; if (!q.boundingSphere) q.computeBoundingSphere(); const b = q.boundingSphere.clone().applyMatrix4(o.matrixWorld); if (b.center.x + b.radius < -1470 || b.center.x - b.radius > -730 || b.center.z + b.radius < -50 || b.center.z - b.radius > 720) return;
      const m = o.material, deb = q.drawRange.start / 3 | 0, fin = Math.min(n, deb + (q.drawRange.count === Infinity ? n : q.drawRange.count / 3));
      for (let t = deb; t < fin; t++) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, I ? I.getX(t * 3 + k) : t * 3 + k).applyMatrix4(o.matrixWorld);
        const x0 = Math.min(v[0].x, v[1].x, v[2].x), x1 = Math.max(v[0].x, v[1].x, v[2].x), z0 = Math.min(v[0].z, v[1].z, v[2].z), z1 = Math.max(v[0].z, v[1].z, v[2].z); if (x1 < -1470 || x0 > -730 || z1 < -50 || z0 > 720 || (x1 - x0) * (z1 - z0) > 4e4) continue;
        const det = (v[1].z - v[2].z) * (v[0].x - v[2].x) + (v[2].x - v[1].x) * (v[0].z - v[2].z); if (Math.abs(det) < 1e-7) continue;
        for (let a = Math.floor(x0 / 4); a <= x1 / 4; a++) for (let e = Math.floor(z0 / 4); e <= z1 / 4; e++) for (const s of G.get(K(a, e)) ?? []) {
          const l1 = ((v[1].z - v[2].z) * (s.x - v[2].x) + (v[2].x - v[1].x) * (s.z - v[2].z)) / det, l2 = ((v[2].z - v[0].z) * (s.x - v[2].x) + (v[0].x - v[2].x) * (s.z - v[2].z)) / det; if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue;
          s.L.push([l1 * v[0].y + l2 * v[1].y + (1 - l1 - l2) * v[2].y, `${nom}#${(Array.isArray(m) ? m[0] : m).color?.getHexString?.() ?? ''}${(Array.isArray(m) ? m[0] : m).polygonOffset ? `po${(Array.isArray(m) ? m[0] : m).polygonOffsetFactor}` : ''}`]);
        }
      }
    });
    x.solY = -1e9; const R = {}; let vide = 0;
    for (const s of S) { const h = x.terrainHeight(s.x, s.z); s.L.sort((a, b) => b[0] - a[0]); const L = s.L.filter((l) => l[0] < h + 3.2 && l[0] > h - 1.5); if (!L.length) { vide++; continue; } const k = L[0][1]; (R[k] ??= []).push([s.d, s.o, L[0][0] - (L.find((l) => /chauss|route|asph/i.test(l[1]))?.[0] ?? h)]); }
    out.push(JSON.stringify(x.choulansRoute), String(x.erreursDecor ?? "")); x.solY = undefined; out.push(`échantillons ${S.length}, sans surface ${vide}, longueur ${D.toFixed(0)} m`);
    for (const [k, l] of Object.entries(R).sort((a, b) => b[1].length - a[1].length)) { const t = [...new Set(l.map((e) => Math.round(e[0] / 10) * 10))]; out.push(`${l.length} ${k} : +${(l.reduce((a, e) => a + e[2], 0) / l.length).toFixed(2)} m, max ${Math.max(...l.map((e) => e[2])).toFixed(2)} ; à ${t.slice(0, 26).join(' ')}${t.length > 26 ? '…' : ''}`); }
  }
  const photo = (nom) => new Promise((ok) => { const p = g.post, r = p.render; p.render = (...a) => { r.apply(p, a); p.render = r; window.__photos[nom] = g.renderer.domElement.toDataURL('image/jpeg', 0.88); ok(); }; });
  c.setFlying?.(false); for (const d of window.__vuesA ?? [200, 120, 200, 230, 300, 330, 420, 480, 520, 600, 640, 700, 760, 820, 900, 1000, 1200, 1400, 1600]) {
    let k = 0; for (let i = 0; i < S.length; i++) if (S[i].o === 0 && S[i].d <= d) k = i; const a = S[k], b = S[Math.min(S.length - 4, k + 70)]; x.solY = undefined; c.teleport(a.x, x.terrainHeight(a.x, a.z) + 0.6, a.z, 0); c.setLook(Math.atan2(a.x - b.x, a.z - b.z), 0.02); await att(1500); await photo(`c${d}`);
  }
  // le portique de départ (sur le pont), les chevrons peints, puis d'en haut
  const f = P[0], n = P[1], l = Math.hypot(n[0] - f[0], n[1] - f[1]), ux = (n[0] - f[0]) / l, uz = (n[1] - f[1]) / l; c.teleport(f[0] - ux * 17, x.terrainHeight(f[0] - ux * 17, f[1] - uz * 17) + 0.6, f[1] - uz * 17, 0); c.setLook(Math.atan2(-ux, -uz), 0.08); await att(1500); await photo('depart');
  c.setFlying?.(true); c.teleport(-1000, 130, 640, 0); c.setLook(0.35, -0.75); await att(1800); await photo('haut'); c.teleport(-1180, 120, 480, 0); c.setLook(-1.9, -0.7); await att(1500); await photo('haut2');
  return out.join('\n');
})()

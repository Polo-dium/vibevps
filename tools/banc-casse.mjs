#!/usr/bin/env node
// BANC DU DÉCOR QUI CASSE (world/casse.js) : une voiture lancée dans chaque sorte
// d'objet de la vraie ville, à pas fixe ; mesure (vitesse perdue, corps en mouvement,
// temps de calcul), photos à l'impact et après, puis remise en place.
//   --quoi=poste : les bancs d'Antonin-Poncet ; --ponts : une voiture traverse chaque pont routier d'un quai à l'autre
//   npm run dev, puis node tools/banc-casse.mjs [--palier=moyen] [--quoi=terrasse,banc,…] [--url=] [--out=]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = arg('out', '/tmp/casse');
fs.mkdirSync(OUT, { recursive: true });
const pw = await import('playwright').catch(() => import(path.join(execSync('npm root -g').toString().trim(), 'playwright', 'index.mjs')));
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 800, height: 450 } });
page.on('pageerror', (e) => console.log('ERREUR', e.message, (e.stack ?? '').split('\n')[1]));
page.on('console', (m) => { if (m.type() === 'error' && /shader|WebGL|THREE/i.test(m.text())) console.log('console', m.text().slice(0, 500)); });
await page.addInitScript(([p, nuit]) => {
  const t0 = Math.floor(Date.now() / 600000) * 600000 + (nuit ? 0.75 : 0.3) * 600000; let dec = 0;
  Date.now = () => t0 + dec;
  for (const [k, v] of [['lyon_quality', p], ['lyon_quality_manual', '1'], ['lyon_lang', 'fr'], ['lyon_tuto_done', '1']]) localStorage.setItem(k, v);
  const vrai = performance.now.bind(performance); window.__vrai = vrai;
  const raf = window.requestAnimationFrame.bind(window); let time = 60000;
  window.requestAnimationFrame = (cb) => {
    if (cb.name !== 'loop' || !window.__game?.hifi) return raf(cb);
    performance.now = () => time;
    window.bancStep = (ms = 50) => { dec += ms; cb(time += ms); };
    return 0;
  };
}, [arg('palier', 'moyen'), process.argv.includes('--nuit')]);
await page.goto(`${arg('url', 'http://localhost:5173')}/?debug&meteo=clair${arg('query', '') ? '&' + arg('query') : ''}`);
await page.fill('input[placeholder="Ton pseudo"]', `Casse${Date.now() % 1e6}`);
await page.click('#name-go', { noWaitAfter: true, timeout: 120000 });
await page.waitForFunction(() => window.bancStep && window.__game?.ctx?.casse, null, { timeout: 600000 });
await page.waitForTimeout(3000);
console.log(JSON.stringify(await page.evaluate(async () => {
  const g = window.__game, c = g.ctx, rendu = g.post.render;
  // photo prise de côté, caméra fixe (la vue de dos suit la voiture : on n'y voit rien voler)
  window.__tout = (on) => { g.post.render = on ? () => {
    const q = window.__vue, k = g.camera;
    if (q) { const [x, z, ux, uz, L] = q, y = c.terrainHeight(x, z), a = [k.position.clone(), k.quaternion.clone(), k.fov];
      k.position.set(x - uz * L + ux * 1.5, Math.max(y, c.terrainHeight(x - uz * L, z + ux * L)) + 2.1, z + ux * L + uz * 1.5); k.fov = 62; k.updateProjectionMatrix(); k.lookAt(x + ux * 4.5, y + 1, z + uz * 4.5); k.updateMatrixWorld();
      rendu(); k.position.copy(a[0]); k.quaternion.copy(a[1]); k.fov = a[2]; k.updateProjectionMatrix(); k.updateMatrixWorld(); } else rendu();
  } : () => {}; };
  window.__tout(false);
  g.state.pointerLocked = true;
  const n = {};
  for (const q of [...c.colliders.boxes, ...(c.decorLeger ?? [])]) if (q.casse) { const k = q.casse.sorte; n[k] ??= [0, 0]; n[k][0]++; if (q.casse.e?.parts?.length) n[k][1]++; }
  let petits = 0; for (const h of c.arbresCasse.haut) if (h <= 9) petits++;
  return { cassables: n, arbres: c.arbresCasse.haut.length, petits };
})));
if (process.argv.includes('--ponts')) console.log('ponts', JSON.stringify(await page.evaluate(async () => {
  const g = window.__game, c = g.ctx, M = await import('/src/world/carModels.js'), S = M.carSpec('berline'), R = [];
  for (const d of c.realBridges) for (const k of [-0.45, 0.45]) {
    if (g.controls.vehicle) c.stopDrive(g.controls.vehicle, { position: g.controls.position });
    const w = k * d.halfW, at = (u) => [d.cx + d.ax * u - d.az * w, d.cz + d.az * u + d.ax * w], s = k < 0 ? 1 : -1, ux = d.ax * s, uz = d.az * s, cap = Math.atan2(-ux, -uz);
    const u0 = -s * (d.L2 - 6), [x0, z0] = at(u0);
    g.controls.teleport(x0, c.terrainHeight(x0, z0) + 0.05, z0, cap); window.bancStep(33);
    const v = { heading: cap, speed: 0, thirdPerson: true, kind: 'berline', maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, halfL: S.L / 2, halfW: S.W / 2, eye: M.carEye('berline'), rig: M.takeSharedRig(c.scene, 'berline', 0x3366aa) };
    c.startDrive(v, { position: new (g.camera.position.constructor)(x0, 0, z0) }); window.bancStep(33);
    v.vx = ux * 14; v.vz = uz * 14; v.speed = 14; v.yawRate = 0; v.steer = 0; v.drifting = false; v.driftCharge = 0;
    let bas = 9, u = u0, n = 0;
    for (; n < 900 && s * u < d.L2 + 8; n++) { v.heading = cap; g.controls.setPedals(0.4, 0); window.bancStep(33); const p = g.controls.position; bas = Math.min(bas, p.y); u = (p.x - d.cx) * d.ax + (p.z - d.cz) * d.az; }
    R.push([d.n, k < 0 ? 'aller' : 'retour', s * u >= d.L2 + 6 ? 'passe' : `ARRÊT à ${Math.round(s * u)} / ${Math.round(d.L2)}`, +bas.toFixed(2)].join(' '));
  }
  if (g.controls.vehicle) c.stopDrive(g.controls.vehicle, { position: g.controls.position });
  return R;
}), null, 1));
const CAS = arg('quoi') === 'rien' ? [] : arg('quoi', 'terrasse,banc,panneau,incendie,feu,arbre,grand,corbeille,velo').split(',');
for (const quoi of CAS) {
  const r = await page.evaluate(async (quoi) => {
    const g = window.__game, c = g.ctx, M = await import('/src/world/carModels.js'), S = M.carSpec('berline');
    c.casse.toutRemettre();
    let cibles;
    if (quoi === 'terrasse') cibles = c.terraces.kept.map((s) => ({ x: s.x + s.nx * 1.5, z: s.z + s.nz * 1.5, dirs: [[-s.nz, s.nx], [s.nz, -s.nx]] }));
    else if (quoi === 'arbre' || quoi === 'grand') cibles = c.treeSpots.map((t, i) => ({ x: t[0], z: t[1], h: c.arbresCasse.haut[i], y: t[3] })).filter((t) => (quoi === 'arbre' ? t.h < 8.5 && t.h > 5 : t.h > 13) && t.y < 1 && Math.hypot(t.x, t.z) < 900);
    else if (quoi === 'poste') cibles = c.mobilierRue.benches.filter((b) => b.casse && Math.hypot(b[0] - 174, b[2] - 164) < 60).map((b) => ({ x: b[0], z: b[2] }));
    else cibles = [...c.colliders.boxes, ...c.decorLeger].filter((q) => q.casse?.sorte === quoi && Math.hypot(q.minX, q.minZ) < 1200).map((q) => ({ x: (q.minX + q.maxX) / 2, z: (q.minZ + q.maxZ) / 2 }));
    // une approche dégagée de 16 m (rien de solide sur le passage)
    const libre = (x, z) => !c.waterMask?.isWater(x, z) && !c.colliders.nearby(x, z, 1.4).some((q) => !q.casse && !q.poly && q.maxY > c.terrainHeight(x, z) + 0.4 && x > q.minX - 1.1 && x < q.maxX + 1.1 && z > q.minZ - 1.1 && z < q.maxZ + 1.1);
    let choix = null;
    for (const t of cibles) {
      for (const [ux, uz] of t.dirs ?? [...Array(16)].map((_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)])) {
        let ok = true;
        for (let s = -16; s <= 14 && ok; s += 1.5) ok = libre(t.x + ux * s, t.z + uz * s) && Math.abs(c.terrainHeight(t.x + ux * s, t.z + uz * s) - c.terrainHeight(t.x, t.z)) < 1.5;
        if (ok) { choix = { ...t, ux, uz }; break; }
      }
      if (choix) break;
    }
    if (!choix) return { quoi, cibles: cibles.length, sansApproche: true };
    { const c1 = (s) => libre(choix.x - choix.uz * s, choix.z + choix.ux * s); const d = quoi === 'grand' || quoi === 'arbre' ? 9 : 6; window.__vue = [choix.x, choix.z, choix.ux, choix.uz, [1, 0.6, -1, -0.6, 0.4].map((f) => f * d).find((s) => c1(s) && c1(s * 0.6)) ?? 3]; }
    const { x, z, ux, uz } = choix, x0 = x - ux * 14, z0 = z - uz * 14, cap = Math.atan2(-ux, -uz);
    if (g.controls.vehicle) c.stopDrive(g.controls.vehicle, { position: g.controls.position });
    g.controls.teleport(x0, c.terrainHeight(x0, z0) + 0.05, z0, cap);
    for (let i = 0; i < 20; i++) window.bancStep(); // terrasses peuplées, tri des instances
    await new Promise((ok) => setTimeout(ok, 1500));
    const v = { heading: cap, speed: 0, thirdPerson: true, kind: 'berline', maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, halfL: S.L / 2, halfW: S.W / 2, eye: M.carEye('berline'), rig: M.takeSharedRig(c.scene, 'berline', 0xb02020) };
    c.startDrive(v, { position: new (g.camera.position.constructor)(x0, 0, z0) });
    window.bancStep(33);
    const V = 17;
    v.vx = ux * V; v.vz = uz * V; v.speed = V; v.yawRate = 0; v.steer = 0; v.drifting = false; v.driftCharge = 0;
    g.controls.setPedals(0.5, 0);
    const J = window.__J = { avant: 0, apres: 0, max: 0, ms: 0, tombes: 0 };
    let n = 0;
    while (n++ < 60 && !c.casse.tombes.length && Math.hypot(v.vx, v.vz) > 4 && Math.hypot(g.controls.position.x - x0, g.controls.position.z - z0) < 17) { J.avant = Math.hypot(v.vx, v.vz); window.bancStep(33); }
    window.__suite = (k) => { for (let i = 0; i < k; i++) { window.bancStep(33); J.max = Math.max(J.max, c.casse.vifs.length); J.tombes = c.casse.tombes.length; } J.apres = Math.hypot(v.vx, v.vz); return { ...J, vifs: c.casse.vifs.length, chutes: c.casse.chutes.length }; };
    return { quoi, x: Math.round(x), z: Math.round(z), h: choix.h?.toFixed(1), touche: c.casse.tombes.length };
  }, quoi);
  console.log(JSON.stringify(r));
  if (r.sansApproche) continue;
  const photo = async (nom, k) => {
    const j = await page.evaluate((k) => { const j = window.__suite(k); window.__tout(true); window.bancStep(1); j.img = window.__game.renderer.domElement.toDataURL('image/jpeg', 0.88); window.__tout(false); return j; }, k);
    fs.writeFileSync(path.join(OUT, `${quoi}-${nom}.jpg`), Buffer.from(j.img.split(',')[1], 'base64')); delete j.img;
    console.log('  ', nom, JSON.stringify(j, (_, q) => (typeof q === 'number' ? +q.toFixed(1) : q)));
  };
  await photo('0', 1); await photo('1', 5); await photo('2', 9);
  await page.evaluate(() => { window.__game.controls.setPedals(0, 1); });
  await photo('3', 60);
}
// piétons : la voiture vise dix passants, l'un après l'autre ; distance la plus courte à la caisse
if (!process.argv.includes('--sans-passants')) console.log('passants', JSON.stringify(await page.evaluate(async () => {
  const g = window.__game, c = g.ctx, P = c.passersby.people, out = [];
  if (!g.controls.vehicle) {
    const M = await import('/src/world/carModels.js'), S = M.carSpec('berline');
    c.startDrive({ heading: 0, speed: 0, thirdPerson: true, kind: 'berline', maxSpeed: S.maxSpeed, acceleration: S.accel, grip: S.grip, driftGrip: S.driftGrip, turn: S.turn, halfL: S.L / 2, halfW: S.W / 2, eye: M.carEye('berline'), rig: M.takeSharedRig(c.scene, 'berline', 0xb02020) }, { position: g.controls.position.clone() });
  }
  const v = g.controls.vehicle;
  c.casse.toutRemettre();
  const T = c.pois.find((p) => /bellecour/i.test(p.id + p.name)) ?? c.pois[0];
  g.controls.teleport(T.x + 60, c.terrainHeight(T.x + 60, T.z), T.z);
  for (let i = 0; i < 160; i++) window.bancStep(50);
  for (let n = 0; n < 24 && out.length < 10; n++) {
    const p = P.filter((q) => q.h.group.visible && !(q.flee > 0) && !q.vise && Math.hypot(q.h.group.position.x - g.controls.position.x, q.h.group.position.z - g.controls.position.z) < 90)[0];
    if (!p) break;
    p.vise = true;
    const a = p.h.group.position, V = 14, libre = (x, z) => !c.waterMask?.isWater(x, z) && !c.colliders.nearby(x, z, 1.4).some((q) => !q.casse && !q.poly && q.maxY > c.terrainHeight(x, z) + 0.4 && x > q.minX - 1.1 && x < q.maxX + 1.1 && z > q.minZ - 1.1 && z < q.maxZ + 1.1);
    let dir = null;
    for (let i = 0; i < 24 && !dir; i++) { const k = (i + n) * Math.PI / 12, u = [Math.cos(k), Math.sin(k)]; let ok = true; for (let s = -13; s <= 5 && ok; s += 1.2) ok = libre(a.x + u[0] * s, a.z + u[1] * s); if (ok) dir = u; }
    if (!dir) continue;
    const [ux, uz] = dir;
    g.controls.teleport(a.x - ux * 13, c.terrainHeight(a.x - ux * 13, a.z - uz * 13), a.z - uz * 13);
    window.bancStep(33);
    v.heading = Math.atan2(-ux, -uz); v.vx = ux * V; v.vz = uz * V; v.speed = V; v.yawRate = 0; v.steer = 0; v.drifting = false; v.driftCharge = 0; v.rebond = null;
    g.controls.setPedals(0.6, 0);
    let min = 9, saut = 0;
    for (let i = 0; i < 40; i++) {
      window.bancStep(33);
      const q = g.controls.position, dx = a.x - q.x, dz = a.z - q.z, f = [-Math.sin(v.heading), -Math.cos(v.heading)];
      const l = Math.max(0, Math.abs(dx * f[0] + dz * f[1]) - v.halfL), t = Math.max(0, Math.abs(dx * -f[1] + dz * f[0]) - v.halfW);
      min = Math.min(min, Math.hypot(l, t)); saut = Math.max(saut, p.esq ? 1 : 0);
    }
    out.push([p.scene?.kind ?? (p.buddy ? 'duo' : 'marcheur'), +min.toFixed(2), saut, Math.round(Math.hypot(v.vx, v.vz))]);
  }
  return out;
})));
// coût : 28 corps en l'air, et remise en place exacte
console.log('coût et retour', JSON.stringify(await page.evaluate(async () => {
  const c = window.__game.ctx, K = c.casse, u = c.updatables;
  // le pire cas : tout ce qu'on peut casser d'un coup, mesuré sur 60 images
  const v = { heading: 0, vx: 0, vz: -16 }, g = window.__game, p = g.controls.position, cas = [];
  for (const b of c.colliders.nearby(p.x, p.z, 90)) if (b.casse && !b.casse.fait && b.casse.arbre == null && K.vifs.length < 28) K.casser(b, v, p);
  for (let i = 0; i < 60; i++) { const t = window.__vrai(); K.image(0.033); cas.push(window.__vrai() - t); }
  cas.sort((a, b) => a - b);
  const pire = { vifs: K.vifs.length, tombes: K.tombes.length, medianeMs: +cas[30].toFixed(2), maxMs: +cas[59].toFixed(2) };
  const avant = K.tombes.length; K.toutRemettre();
  const faits = [...c.colliders.boxes, ...c.decorLeger].filter((b) => b.casse?.fait).length;
  return { pire, avant, resteCasses: faits, colliders: c.colliders.boxes.length, u: u.length };
})));
await b.close();

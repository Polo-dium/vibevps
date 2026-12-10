// Essai de conduite en ville : on monte dans la berline la plus proche et on
// déroule un scénario de touches calé sur le TEMPS DE JEU (dt cumulé), donc
// identique quelle que soit la lenteur du rendu logiciel. Télémétrie + captures.
//   node drive.mjs <étiquette>
import fs from 'node:fs';
import { launch, openGame } from './common.mjs';

const label = process.argv[2] ?? 'run';
const auth = JSON.parse(fs.readFileSync('/home/claude/banc/auth.json', 'utf8'));
const OUT = '/home/claude/banc/out-car';
const { browser, context } = await launch();
const page = await openGame(context, auth);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
await page.waitForFunction(() => window.__game?.ctx?.trafficNet, null, { timeout: 600000, polling: 1000 });
await page.addStyleTag({ content: '#hud, .hud, #info, .touch-ui { visibility: hidden !important; }' });

// Scénario : [durée en s de jeu, touches]
const SCRIPT = [
  [0.6, []],
  [Number(process.env.ELAN ?? 2.6), ['KeyW']], // élan
  [0.55, ['KeyW', 'KeyD', 'Space']],     // frein à main + volant : la voiture part en travers
  [1.6, ['KeyW', 'KeyA']],               // contre-braquage aux gaz
  [1.2, ['KeyW']],                       // on lâche : elle se redresse
  [1.0, ['KeyS']],                       // gros freinage
  [1.5, ['KeyW', 'KeyA']],               // virage à gauche sans frein à main
  [0.4, []],
];
const E0 = 0.6 + Number(process.env.ELAN ?? 2.6);
const SHOTS = [E0 + 0.4, E0 + 1.1, E0 + 2.0]; // instants (s de jeu) des captures

const start = await page.evaluate(({ SCRIPT, PISTE }) => {
  const { ctx, controls, state } = window.__game;
  state.pointerLocked = true;
  state.tournage = true;
  const p = controls.position;
  // berline conduisible la plus proche avec 40 m de rue dégagée devant elle
  const free = (x, z) => !ctx.colliders.nearby(x, z, 2).some((b) => x > b.minX - 1.2 && x < b.maxX + 1.2 && z > b.minZ - 1.2 && z < b.maxZ + 1.2 && b.maxY - b.minY > 0.5 && !b.car);
  const spots = [...ctx.trafficNet.parkSpots].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  let spot = null;
  for (const s of spots.slice(0, 40)) {
    const fx = -Math.sin(s.ry), fz = -Math.cos(s.ry);
    let ok = true;
    for (let d = 4; d <= 40 && ok; d += 3) ok = free(s.x + fx * d, s.z + fz * d);
    if (ok) { spot = s; break; }
  }
  spot ??= spots[0];
  controls.teleport(spot.x + 1.6, spot.y ?? 0, spot.z, spot.ry);
  const gate = ctx.interactables.filter((g) => /Conduire/.test(g.label)).sort((a, b) => Math.hypot(a.x - spot.x, a.z - spot.z) - Math.hypot(b.x - spot.x, b.z - spot.z))[0];
  gate.action();
  // piste d'essai : le plus long tronçon droit d'une grande rue, dégagé
  // aire d'essai : le point le plus dégagé (aucun obstacle de hauteur
  // voiture) sur une grille de 8 m autour du départ, sol à peu près plat
  {
    let bestP = null;
    const y0 = (x, z) => ctx.terrainHeight?.(x, z) ?? 0;
    for (let gx = -480; gx <= 480; gx += 8) for (let gz = -480; gz <= 480; gz += 8) {
      const x = p.x + gx, z = p.z + gz;
      if (ctx.waterMask?.isWater(x, z)) continue;
      const yy = y0(x, z);
      let r = 60;
      for (const b of ctx.colliders.nearby(x, z, 60)) {
        if (b.maxY <= yy + 0.3 || b.minY >= yy + 1.8) continue;
        const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ);
        r = Math.min(r, Math.hypot(dx, dz));
      }
      if (r < 15 || (bestP && r <= bestP.r)) continue;
      if (Math.abs(y0(x + 20, z) - yy) + Math.abs(y0(x, z + 20) - yy) > 1.2) continue;
      bestP = { x, z, r };
    }
    window.__aire = bestP;
  }
  const B = ctx.bellecourRect, R = ctx.belleRot;
  if (window.__aire && PISTE !== 'rue') {
    // cap qui offre la plus longue ligne droite dégagée à travers l'aire
    const A = window.__aire;
    const yA = ctx.terrainHeight?.(A.x, A.z) ?? 0;
    const blockedAt = (x, z) => ctx.colliders.nearby(x, z, 2).some((b) => b.maxY > yA + 0.3 && b.minY < yA + 1.8 &&
      x > b.minX - 1.3 && x < b.maxX + 1.3 && z > b.minZ - 1.3 && z < b.maxZ + 1.3);
    let best = { len: 0, h: 0 };
    for (let k = 0; k < 16; k++) {
      const h = (k / 16) * Math.PI * 2, fx = -Math.sin(h), fz = -Math.cos(h);
      let back = 0, fwd = 0;
      while (back < 120 && !blockedAt(A.x - fx * back, A.z - fz * back)) back += 2;
      while (fwd < 120 && !blockedAt(A.x + fx * fwd, A.z + fz * fwd)) fwd += 2;
      if (back + fwd > best.len) best = { len: back + fwd, h, back: back - 3 };
    }
    const fx = -Math.sin(best.h), fz = -Math.cos(best.h);
    const sx = A.x - fx * best.back, sz = A.z - fz * best.back;
    controls.teleport(sx, ctx.terrainHeight?.(sx, sz) ?? 0, sz, best.h);
    controls.vehicle.heading = best.h;
    window.__piste = { aire: A, ligne: best };
  } else if (PISTE !== 'rue' && B && R) {
    // place Bellecour : grand espace dégagé, axe long de la place
    const cx = R.cx ?? (B.minX + B.maxX) / 2, cz = R.cz ?? (B.minZ + B.maxZ) / 2;
    const h = -R.yaw + Math.PI / 2;
    const fx = -Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
    const sx = cx - fx * 55 + rx * 16, sz = cz - fz * 55 + rz * 16;
    controls.teleport(sx, ctx.terrainHeight?.(sx, sz) ?? 0, sz, h);
    controls.vehicle.heading = h;
    window.__piste = { bellecour: true };
  }
  const segs = window.__piste ? [] : ctx.trafficNet.segs.filter((sg) => sg.w >= 9 && sg.len > 55)
    .filter((sg) => { for (let d = 0; d <= sg.len; d += 4) { const x = sg.a[0] + sg.ux * d, z = sg.a[1] + sg.uz * d; if (!free(x, z)) return false; } return true; })
    .sort((a, b) => b.len - a.len);
  const piste = segs[0];
  if (piste) {
    const h = Math.atan2(-piste.ux, -piste.uz);
    // départ sur l'axe de la rue (pas sur la voie de droite)
    const sx = piste.a[0] - piste.uz * piste.lane, sz = piste.a[1] + piste.ux * piste.lane;
    controls.teleport(sx, ctx.terrainHeight?.(sx, sz) ?? 0, sz, h);
    controls.vehicle.heading = h;
    window.__piste = { len: Math.round(piste.len), w: piste.w, x: piste.a[0], z: piste.a[1] };
  }
  // pilote : touches d'après le temps de jeu, télémétrie
  const W = (window.__drive = { t: 0, log: [], keys: new Set(), done: false });
  const set = (want) => {
    for (const k of [...W.keys]) if (!want.includes(k)) { window.dispatchEvent(new KeyboardEvent('keyup', { code: k })); W.keys.delete(k); }
    for (const k of want) if (!W.keys.has(k)) { window.dispatchEvent(new KeyboardEvent('keydown', { code: k })); W.keys.add(k); }
  };
  ctx.updatables.unshift((dt) => {
    if (W.done) return;
    W.t += dt;
    let acc = 0, cur = null;
    for (const [d, k] of SCRIPT) { acc += d; if (W.t < acc) { cur = k; break; } }
    if (!cur) { set([]); W.done = true; return; }
    set(cur);
    const v = controls.vehicle;
    W.log.push([+W.t.toFixed(2), +(v?.speed ?? 0).toFixed(1), Math.round(((v?.slip ?? 0) * 180) / Math.PI), v?.drifting ? 1 : 0, +controls.position.x.toFixed(1), +controls.position.z.toFixed(1), +controls.position.y.toFixed(2)]);
  });
  return { piste: window.__piste, spot: { x: spot.x, z: spot.z, ry: spot.ry, type: spot.type }, gate: gate.label, driving: state.driving, rig: Boolean(controls.vehicle?.rig) };
}, { SCRIPT, PISTE: process.env.PISTE ?? '' });
console.log('DÉPART', JSON.stringify(start));

for (const ts of SHOTS) {
  await page.waitForFunction((t) => window.__drive.t >= t, ts, { timeout: 900000, polling: 200 });
  await page.screenshot({ path: `${OUT}/drive-${label}-${ts}.png`, timeout: 180000 });
}
await page.waitForFunction(() => window.__drive.done, null, { timeout: 900000, polling: 500 });
const res = await page.evaluate(() => {
  const { ctx, controls } = window.__game;
  return { log: window.__drive.log, skids: ctx.scene.children.find((o) => o.isInstancedMesh && o.count > 0 && o.material?.color?.getHex?.() === 0x0c0c0d)?.count ?? 0, driving: Boolean(controls.vehicle) };
});
fs.writeFileSync(`${OUT}/drive-${label}.json`, JSON.stringify(res));
const L = res.log;
const every = Math.max(1, Math.floor(L.length / 30));
console.log('t(s) v(m/s) glisse(°) drift x z y');
for (let i = 0; i < L.length; i += every) console.log(L[i].join('  '));
console.log('traces de pneus posées :', res.skids, '| erreurs page :', errors.length ? errors.slice(0, 5) : 'aucune');
await browser.close();

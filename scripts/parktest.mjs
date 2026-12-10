// Prendre une voiture garée QUELCONQUE (parked.js), rouler 2 s, la reposer
import fs from 'node:fs';
import { launch, openGame } from './common.mjs';
const auth = JSON.parse(fs.readFileSync('/home/claude/banc/auth.json', 'utf8'));
const { browser, context } = await launch();
const page = await openGame(context, auth);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.waitForFunction(() => window.__game?.ctx?.parkedCars?.length, null, { timeout: 600000, polling: 1000 });
const r1 = await page.evaluate(async () => {
  const { ctx, controls, state } = window.__game;
  state.pointerLocked = true;
  const p = controls.position;
  const c = [...ctx.parkedCars].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[5];
  const right = [Math.cos(c.yaw), -Math.sin(c.yaw)];
  controls.teleport(c.x + right[0] * 2.2, c.y, c.z + right[1] * 2.2, c.yaw);
  await new Promise((r) => setTimeout(r, 4000));
  const gate = ctx.interactables.find((g) => /Prendre/.test(g.label ?? ''));
  const before = { label: gate?.label, onCar: gate && Math.hypot(gate.x - c.x, gate.z - c.z) < 0.01, collider: ctx.colliders.boxes.includes(c.box) };
  gate.action();
  const during = { driving: state.driving, rig: Boolean(controls.vehicle?.rig), type: controls.vehicle?.kind, colliderGone: !ctx.colliders.boxes.includes(c.box) };
  // on avance 2 s (temps réel)
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  await new Promise((r) => setTimeout(r, 6000));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
  await new Promise((r) => setTimeout(r, 3000));
  const moved = Math.hypot(controls.position.x - c.x, controls.position.z - c.z);
  gate.action(); // couper le moteur
  const after = { driving: state.driving, carMovedTo: [Math.round(c.x), Math.round(c.z)], moved: +moved.toFixed(1), newCollider: ctx.colliders.boxes.includes(c.box) };
  return { before, during, after };
});
console.log(JSON.stringify(r1, null, 1));
console.log('erreurs :', errors.length ? errors : 'aucune');
await browser.close();

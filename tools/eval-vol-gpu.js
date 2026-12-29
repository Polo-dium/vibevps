// Ce qui coûte à la carte graphique en vol (banc-vues.mjs --eval) : l'avion est figé en l'air, on cache un à un les morceaux de la scène et on compare
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [], Eu = g.camera.rotation.constructor, gl = g.renderer.getContext(), px = new Uint8Array(4);
  if (x.versChamonix) x.versChamonix.passe = 9; await x.alpes?.charger?.(); const V = globalThis.__volVue ?? { p: [2000, 1700, 500], cap: -2.4, tang: -0.02, v: 380 };
  x.versChamonix.arriver({ p: V.p, jet: true, v: V.v, g: 1, cap: V.cap, tp: V.tp ?? false, o: [0, 0, 0, 1] }); await att(400); const v = c.vehicle;
  const poser = () => { c.position.set(...V.p); v.speed = V.v; v.thirdPerson = V.tp ?? false; v.orientation?.setFromEuler(new Eu(V.tang, V.cap, 0, 'YXZ')); };
  for (let i = 0; i < 60; i++) { poser(); await att(150); if (i > 25 && !x.alpes?.stats().enCours) break; }
  const p = g.post, r0 = p.render; let args = null; p.render = (...a) => { args = a; r0.apply(p, a); }; for (let i = 0; i < 4; i++) { poser(); await att(120); } p.render = () => {}; // (la boucle ne dessine plus : on mesure à la main)
  const cible = () => { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, une = () => { const t = performance.now(); r0.apply(p, args); cible(); return performance.now() - t; };
  const med = (n) => { const L = []; for (let i = 0; i < n; i++) L.push(une()); L.sort((a, b) => a - b); return L[n >> 1]; }; med(3);
  const base = med(9), inf = () => { const i = g.renderer.info; const a = i.autoReset; i.autoReset = false; i.reset(); r0.apply(p, args); const o = [i.render.calls, (i.render.triangles / 1e6).toFixed(2)]; i.autoReset = a; return o; };
  out.push(`image entière ${base.toFixed(0)} ms, ${inf()}`);
  const L = []; const G = new Map(); for (const o of x.scene.children) if (o.visible && !o.isLight && !o.isCamera) { const n = (o.name || o.type).replace(/[\d-]+$/, ''); (G.get(n) ?? G.set(n, []).get(n)).push(o); }
  for (const [n, os] of G) { for (const o of os) o.visible = false; const t = med(3); for (const o of os) o.visible = true; L.push([n, base - t, os.length]); }
  for (const [n, a, b] of globalThis.__volCoupes?.(g) ?? []) { a(); const t = med(5); b(); L.push([`· ${n}`, base - t, 0]); }
  L.sort((a, b) => b[1] - a[1]); for (const [n, d, k] of L.slice(0, 22)) out.push(`  ${d.toFixed(0)} ms (${Math.round((100 * d) / base)} %) ${n}${k > 1 ? ` × ${k}` : ''}`); out.push(`  reprise ${med(5).toFixed(0)} ms`); p.render = r0; return out.join('\n');
})()

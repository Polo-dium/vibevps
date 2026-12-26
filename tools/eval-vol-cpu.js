// Coût du processeur en vol au-dessus de Lyon, avion en mouvement (tools/banc-bron.mjs --eval=…)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, att = (ms) => new Promise((r) => setTimeout(r, ms)), out = [];
  const S = x.interactables.find((i) => /Rafale/.test(i.label ?? '')); if (!S) return 'pas de Rafale';
  g.state.inventory.push('brevet-rc', 'brevet-avion'); c.setFlying?.(false); c.teleport(S.x - 4, 30.1, S.z - 4, 0); await att(400); S.action(); await att(2500);
  const v = c.vehicle; if (!v) return 'pas aux commandes';
  // rien n'est vraiment dessiné : on mesure le JavaScript et les appels, pas le rendu logiciel
  const gl = g.renderer.getContext(), muet = () => {}; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) gl[n] = muet;
  const md = gl.getExtension('WEBGL_multi_draw'); if (md) for (const n of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL', 'multiDrawElementsInstancedWEBGL', 'multiDrawArraysInstancedWEBGL']) md[n] = muet;
  const E = g.camera.rotation.constructor, img = () => new Promise((r) => requestAnimationFrame(r));
  for (const [y, nom] of [[900, 'bas'], [2700, 'moyen'], [7600, 'haut'], [14000, 'plafond']]) {
    const par = new Map(), fam = {}; let tm = 0; const N = 24; c.teleport(-3000, y, 1500, 0); v.orientation.setFromEuler(new E(0, -1.3, 0, 'YXZ')); v.throttle = 1; v.speed = 420; for (let i = 0; i < 6; i++) { await img(); }
    const pos = c.position.clone(); let k = 0, calls = 0, tri = 0; const r = g.renderer; r.info.autoReset = false;
    g.state.banc = { upd: par, coupes: {}, charge: 1, debut() { tm = performance.now(); }, marque(n) { const t = performance.now(); fam[n] = (fam[n] ?? 0) + t - tm; tm = t; }, fin() {} };
    let pire = 0; const avant = new Map();
    for (let i = 0; i < N; i++) { r.info.reset(); tm = performance.now(); await img(); k++; calls += r.info.render.calls; tri += r.info.render.triangles;
      c.position.set(pos.x + (i + 1) * 9, y, pos.z - (i + 1) * 3); for (const [f, t] of par) { const d = t - (avant.get(f) ?? 0); avant.set(f, t); const m = f.__pire ??= 0; if (d > m) f.__pire = d; } }
    g.state.banc = null; r.info.autoReset = true;
    const l = [...par].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([f, t]) => `${(t / N).toFixed(2)} (pire ${(f.__pire ?? 0).toFixed(1)}) #${x.updatables.indexOf(f)} ${String(f).replace(/\s+/g, ' ').slice(0, 110)}`);
    for (const f of par.keys()) f.__pire = 0;
    out.push(`== ${nom} ${y} m : ${Math.round(calls / N)} appels, ${(tri / N / 1e6).toFixed(2)} M ; ${Object.entries(fam).map(([n, t]) => `${n} ${(t / N).toFixed(1)}`).join(', ')}`, ...l);
  }
  return out.join('\n');
})()

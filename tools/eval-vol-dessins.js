// Qui est dessiné en vol, par famille (tools/banc-bron.mjs --eval=…)
(async () => {
  const g = window.__game, c = g.controls, x = g.ctx, out = [], att = (ms) => new Promise((r) => setTimeout(r, ms)), img = () => new Promise((r) => requestAnimationFrame(r));
  const gl = g.renderer.getContext(), muet = () => {}; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) gl[n] = muet;
  const md = gl.getExtension('WEBGL_multi_draw'); if (md) for (const n of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL', 'multiDrawElementsInstancedWEBGL', 'multiDrawArraysInstancedWEBGL']) md[n] = muet;
  const r = g.renderer, rb = r.renderBufferDirect.bind(r); let M = null;
  r.renderBufferDirect = (cam, sc, geo, mat, o, gr) => { if (M) { const t0 = r.info.render.triangles, c0 = r.info.render.calls; rb(cam, sc, geo, mat, o, gr); const p = o.parent, n = `${cam.isOrthographicCamera ? 'OMBRE ' : ''}${o.name || (o.userData.lot ? 'lot' : '') || (p?.name && p.type !== 'Scene' ? p.name + '/' : '') || o.type + ' ' + (geo.type === 'BufferGeometry' ? '' : geo.type) + ' ' + mat.type + (mat.name ?? '')}`.replace(/\d+/g, '#'); const e = M.get(n) ?? M.set(n, [0, 0]).get(n); e[0] += r.info.render.calls - c0; e[1] += r.info.render.triangles - t0; } else rb(cam, sc, geo, mat, o, gr); };
  c.setFlying?.(true); g.state.flying = true;
  for (const [y, tan] of [[900, -0.4], [2700, -0.7], [7600, -0.4]]) {
    for (let i = 0; i < 40; i++) { c.position.set(2000, y, 350); c.velocity?.set?.(0, 0, 0); c.setLook(0.9, tan); await img(); await att(50); }
    M = new Map(); for (let i = 0; i < 4; i++) await img(); const L = [...M].map(([n, [a, b]]) => [n, a / 4, b / 4]); M = null;
    out.push(`== ${y} m : ${Math.round(L.reduce((s, l) => s + l[1], 0))} appels, ${(L.reduce((s, l) => s + l[2], 0) / 1e6).toFixed(2)} M`, ...L.sort((a, b) => b[1] - a[1]).slice(0, 26).map(([n, a, b]) => `  ${a.toFixed(1)} · ${(b / 1000).toFixed(0)} k · ${n}`));
  }
  return out.join('\n');
})()

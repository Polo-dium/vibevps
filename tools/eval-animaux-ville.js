// Chats des trottoirs et chiens en laisse, à Lyon (banc-photos --eval=).
(async () => {
  const g = window.__game, ctx = g.ctx, A = (ctx.animaux ?? []).find((a) => a.region === 'ville'), V = (window.__vues = {}), out = {}, pause = (n) => new Promise((ok) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok()); f(); }); if (!A) return { erreurs: ctx.erreursDecor, regions: (ctx.animaux ?? []).map((a) => a.region) };
  let cliche = null; const render = g.post.render; let vite = true; g.post.render = function (...a) { if (vite && !cliche) return; const r = render.apply(this, a); if (cliche) { V[cliche] = g.renderer.domElement.toDataURL('image/jpeg', 0.86); cliche = null; } return r; };
  const D = Date.now, t0 = performance.now(); Date.now = () => D() + performance.now() - t0; const H = ctx.terrainHeight; let vise = null, P = null;
  g.controls.setRideFollow(() => P ?? { x: g.controls.position.x, y: g.controls.position.y, z: g.controls.position.z });
  const aller = (x, z) => { P = { x, y: H(x, z), z }; g.controls.teleport(x, P.y, z, 0); }, voir = (b, dist) => { const a = b.yaw + 2.4, x = b.x - Math.sin(a) * dist, z = b.z - Math.cos(a) * dist; P = { x, y: b.y - 0.55, z }; const y = Math.atan2(-(b.x - x), -(b.z - z)); g.controls.setLook(y, Math.atan2(b.y + 0.3 - (P.y + 1.62), dist)); };
  for (const [nom, x, z] of [['carnot', -270, 860], ['vieux', -330, -560]]) {
    aller(x, z); for (let k = 0; k < 70; k++) { await pause(1); if (A.chats.betes.length > 3 && A.pret) break; }
    out[nom] = { chats: A.chats.betes.length, chiens: A.chiens.length, vus: A.chiens.filter((b) => b.vu).length, gens: ctx.passersby?.people.filter((p) => p.h.group.visible).length, ms: +A.ms.toFixed(2) };
    const c = A.chats.betes[0]; if (c) { voir(c, 1.9); await pause(5); cliche = `${nom}-chat`; await pause(2); }
    const d = A.chiens.filter((b) => b.vu).sort((a, b) => a.d - b.d)[0]; if (d) { for (let k = 0; k < 6; k++) { voir(d, 3.4); await pause(1); } cliche = `${nom}-chien`; await pause(1); voir(d, 3.4); await pause(1); }
  }
  g.post.render = render; g.controls.setRideFollow(null); Date.now = D; return { out, erreurs: ctx.erreursDecor };
})()

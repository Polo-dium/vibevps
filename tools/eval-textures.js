(async () => {
  const g = window.__game, r = g.renderer, gl = r.getContext();
  await new Promise((s) => setTimeout(s, 6000));
  const out = { max: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), maxC: gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS), progs: [] };
  for (const p of r.info.programs ?? []) {
    const n = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS);
    let c = 0; const names = [];
    for (let i = 0; i < n; i++) {
      const u = gl.getActiveUniform(p.program, i);
      if (u && (u.type === gl.SAMPLER_2D || u.type === gl.SAMPLER_CUBE || u.type === gl.SAMPLER_2D_SHADOW || u.type === 0x8DC1 || u.type === gl.SAMPLER_3D)) { c += u.size; names.push(u.name + (u.size > 1 ? 'x' + u.size : '')); }
    }
    if (c >= 9) out.progs.push([c, p.name, p.cacheKey.slice(0, 0), names.join(' ')]);
  }
  out.progs.sort((a, b) => b[0] - a[0]);
  out.progs = out.progs.slice(0, 8);
  const t = g.ctx.terrainMesh;
  out.terrain = t ? { mat: t.material.type, enh: !!t.material.userData.enhanced } : null;
  return out;
})()

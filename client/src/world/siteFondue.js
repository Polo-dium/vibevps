// Garder une marge autour du chalet et devant sa porte. Les boîtes sont
// volontairement conservatrices, y compris pour les bâtiments concaves.
export function terrainLibre(ctx) {
  const { landAt, data, arbreProche } = ctx.montagne;
  const sp = ctx.villeSpawn, obstacles = [];
  function reserver(x, z, X, Z, marge) {
    const a = Math.min(x,X)-marge, b = Math.max(x,X)+marge;
    const c = Math.min(z,Z)-marge, d = Math.max(z,Z)+marge;
    if (a < sp.x+190 && b > sp.x-190 && c < sp.z+190 && d > sp.z-190)
      obstacles.push([a,b,c,d]);
  }
  for (const { p } of data.buildings ?? []) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (let i=0; i<p.length; i+=2) {
      a = Math.min(a,p[i]); b = Math.max(b,p[i]);
      c = Math.min(c,p[i+1]); d = Math.max(d,p[i+1]);
    }
    reserver(a,c,b,d,1);
  }
  for (const { p, w } of [...(data.roads ?? []), ...(data.rails ?? [])]) {
    for (let i=0; i+3<p.length; i+=2)
      reserver(p[i],p[i+1],p[i+2],p[i+3],(w ?? 5)/2);
  }
  for (const {x,z} of [...ctx.interactables, ...(ctx.motoneige?.spots ?? [])]) reserver(x,z,x,z,3);
  for (let r=16; r<=180; r+=4) {
    for (let i=0; i<r*2; i++) {
      const x = sp.x + r*Math.cos(i*Math.PI/r), z = sp.z + r*Math.sin(i*Math.PI/r);
      if (obstacles.some(([a,b,c,d]) => x+5>a && x-5<b && z+6>c && z-5<d)) continue;
      if (arbreProche?.(x,z,7)) continue;
      const sol = ctx.terrainHeight(x,z);
      let y = sol, libre = true;
      for (let u=-4; u<=4 && libre; u+=2) for (let v=-4; v<=6; v+=2) {
        const h = ctx.terrainHeight(x+u,z+v);
        if (!(landAt(x+u,z+v)?.water < .05) || Math.abs(h-sol) > .32) { libre=false; break; }
        y = Math.max(y,h);
      }
      if (libre && y-ctx.terrainHeight(x,z+3.6)<.28) return { x,y:y+.025,z };
    }
  }
  return null;
}


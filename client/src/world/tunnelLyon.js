// TUNNEL DE L'EST (19/12/2026, demande de Polo) : la sortie de Lyon vers la
// route des Alpes est un VRAI tunnel où l'on roule — plus d'arche ni de
// touche E. Tête de béton sur une grande rue qui file vers l'est, au bord de
// la carte, puis un tube droit de 3,6 km posé au niveau du sol (au-delà de la
// carte il n'y a que la campagne peinte : le tube long n'est dessiné que
// lorsqu'on regarde dans son axe, de dehors on ne voit que la tête et sa
// galerie de béton). Même gabarit et mêmes textures que les tunnels de la
// route (tunnelDecor.js).
// Dans le cadre `monde.html` (cadre.js) : dès qu'on y entre en voiture, la
// route des Alpes se charge dans une page cachée ; quand elle est prête, on y
// est reposé au même endroit du tube, à la même vitesse — aucun écran. Hors
// cadre (page ouverte directement) : au bout de 420 m, l'ancien changement de
// page derrière la vue du tunnel.
import * as THREE from 'three';
import { TUN_HW, TUN_MUR, TUN_CLE, TUN_PAS, tunnelDecor } from './tunnelDecor.js';
import { cadre } from '../cadre.js';
import { entrerTunnel } from './raccordAlpes.js';

const LONG = 3600, GAL = 48, RAMPE = 18, LEVE = 0.3;

export function buildTunnelLyon(ctx, { controls, state }) {
  const B = ctx.worldBound;
  if (!B || !ctx.colliders?.nearby) return null;
  const Hsol = ctx.terrainHeight;
  const H = (x, z) => { const s = ctx.solY; ctx.solY = -1e9; const h = Hsol?.(x, z) ?? 0; ctx.solY = s; return h; };
  // obstacle haut (mur, tronc, mobilier) au point donné
  const plein = (x, z) => ctx.colliders.nearby(x, z, 2).some((b) => b.maxY - b.minY > 1.2 &&
    x > b.minX - 0.6 && x < b.maxX + 0.6 && z > b.minZ - 0.6 && z < b.maxZ + 0.6);
  // SITE : une rue carrossable qui file vers l'est à moins de 130 m du bord de
  // la carte (au-delà il n'y a plus ni immeuble ni arbre), couloir dégagé —
  // rien dans le gabarit du tube, rien dans celui de la tête et de la galerie
  const cands = [];
  // (le bâti OSM s'arrête bien avant le bord du terrain : le « bord » est celui des rues)
  let XM = -Infinity;
  for (const r of ctx.streetRoads ?? []) for (let i = 0; i < r.p.length; i += 2) if (r.p[i] > XM) XM = r.p[i];
  for (const r of ctx.streetRoads ?? []) {
    if (r.t || r.m || r.b || r.ps || (r.w ?? 0) < 5.5) continue;
    const p = r.p;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.hypot(dx, dz);
      if (l < 8 || Math.abs(dx) / l < 0.8) continue;
      const x = p[i] + dx / 2, z = p[i + 1] + dz / 2;
      if (x < XM - 320 || Math.abs(z) > B - 200) continue;
      const ux = Math.abs(dx) / l, uz = (Math.sign(dx) || 1) * dz / l;
      const y = H(x, z);
      let obst = 0, tete = 0, relief = 0;
      for (let d = -4; d < 420; d += 3) {
        for (const o of [-4.6, -2, 0, 2, 4.6]) if (plein(x + ux * d + uz * o, z + uz * d - ux * o)) obst++;
        if (d < GAL + 2) for (const o of [-6.6, 6.6]) if (plein(x + ux * d + uz * o, z + uz * d - ux * o)) tete++;
        if (d < 3) for (const o of [-11, -8.5, 8.5, 11]) if (plein(x + ux * d + uz * o, z + uz * d - ux * o)) tete++;
        if (d > 0) relief = Math.max(relief, Math.abs(H(x + ux * d, z + uz * d) - y));
      }
      cands.push({ score: -obst * 40 - tete * 15 - relief * 60 - Math.abs(z) * 0.004 + (r.w ?? 0) * 2 + (x - XM) * 0.03, x, z, y, ux, uz, obst, tete, relief, w: r.w });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  const best = cands[0];
  ctx.tunnelEst = { cands: cands.slice(0, 6), n: cands.length, XM };
  if (!best || best.obst > 0 || best.tete > 3 || best.relief > 0.6) return null;
  const { x: x0, z: z0, y: y0, ux, uz } = best;
  const P = (d, o, h) => [x0 + ux * d + uz * o, y0 + h, z0 + uz * d - ux * o];
  const sol = (d) => LEVE * Math.min(1, Math.max(0, d / RAMPE));
  const { prof, perim, PT, mVoute, mSol, mBeton, mNoir } = tunnelDecor();

  // balayage droit d'un profil [latéral, hauteur] entre des abscisses
  const balayer = (ds, pr, uvs, hOf = () => 0) => {
    const pos = [], uv = [], idx = [];
    ds.forEach((d, r) => {
      pr.forEach(([o, hh], k) => {
        pos.push(...P(d, o, hh + hOf(d)));
        if (uvs) uv.push(d / TUN_PAS, uvs[k]);
        if (r && k) { const a = (r - 1) * pr.length + k - 1, b = a + 1, c = a + pr.length, e = c + 1; idx.push(a, c, b, b, c, e); }
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const G = new THREE.Group();
  G.name = 'tunnel-est';
  const uvV = perim.map((q) => q / PT), prSol = [[TUN_HW, 0.04], [-TUN_HW, 0.04]];
  // tronçon d'entrée (toujours dessiné, enfermé dans la galerie de béton)
  const pres = new THREE.Group(), loin = new THREE.Group();
  pres.add(new THREE.Mesh(balayer([0, GAL], prof, uvV), mVoute), new THREE.Mesh(balayer([0, RAMPE, GAL], prSol, [0, 1], sol), mSol));
  // le long tube : seulement quand l'œil est dans l'axe
  loin.add(new THREE.Mesh(balayer([GAL, LONG], prof, uvV), mVoute), new THREE.Mesh(balayer([GAL, LONG], prSol, [0, 1], sol), mSol));
  for (const m of [...pres.children, ...loin.children]) { m.frustumCulled = false; m.userData.noCull = true; m.userData.noTile = true; }
  const fond = (d) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2 * TUN_HW + 2, TUN_CLE + 2), mNoir);
    const [fx, fy, fz] = P(d, 0, TUN_CLE / 2);
    f.position.set(fx, fy, fz); f.rotation.y = Math.atan2(ux, uz);
    return f;
  };
  const bouchon = fond(GAL - 0.4); // vu de dehors : le tube finit dans le noir
  loin.add(fond(LONG));
  loin.visible = false;
  // tête de béton, bandeau, galerie extérieure fermée au bout
  {
    const sh = new THREE.Shape();
    const W = TUN_HW + 6.5, HT = 9.4;
    sh.moveTo(-W, -1.5); sh.lineTo(W, -1.5); sh.lineTo(W, HT - 2.2); sh.lineTo(TUN_HW + 2, HT); sh.lineTo(-TUN_HW - 2, HT); sh.lineTo(-W, HT - 2.2); sh.closePath();
    const trou = new THREE.Path();
    prof.forEach(([o, hh], k) => (k ? trou.lineTo(o, hh) : trou.moveTo(o, hh)));
    trou.closePath();
    sh.holes.push(trou);
    const tete = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false, curveSegments: 4 }), mBeton);
    tete.position.set(x0, y0, z0);
    tete.rotation.y = Math.atan2(ux, uz); // +z local vers l'intérieur
    tete.castShadow = true;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 232;
    const q = c.getContext('2d');
    q.fillStyle = '#1c4a8c'; q.fillRect(0, 0, 1024, 232);
    q.strokeStyle = '#fff'; q.lineWidth = 10; q.strokeRect(10, 10, 1004, 212);
    q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle';
    q.font = '800 88px system-ui, sans-serif'; q.fillText('TUNNEL DE L’EST', 512, 78);
    q.font = '700 54px system-ui, sans-serif'; q.fillText('▲ Route des Alpes · Mont Blanc', 512, 168);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const pan = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.9), new THREE.MeshBasicMaterial({ map: t }));
    pan.position.set(x0 - ux * 0.06, y0 + TUN_CLE + 1.45, z0 - uz * 0.06);
    pan.rotation.y = Math.atan2(-ux, -uz);
    const ext = prof.map(([o, hh], k) => [o * (1 + 0.7 / TUN_HW), k === 0 || k === prof.length - 1 ? -0.6 : hh + 0.8]);
    const gal = new THREE.Mesh(balayer([0, GAL], ext, null), mBeton);
    gal.castShadow = true;
    const cul = new THREE.Mesh(new THREE.PlaneGeometry(2 * TUN_HW + 1.6, TUN_CLE + 1.5), mBeton);
    const [cx, cy, cz] = P(GAL, 0, (TUN_CLE + 0.8) / 2 - 0.3);
    cul.position.set(cx, cy, cz); cul.rotation.y = Math.atan2(ux, uz);
    cul.position.sub(bouchon.position); cul.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), -bouchon.rotation.y); cul.rotation.y = 0;
    G.add(tete, pan, gal);
    bouchon.add(cul); // (monde) fond de la galerie : seulement vu de dehors

    for (const sg of [1, -1]) {
      const a = P(0, sg * TUN_HW, 0), b = P(0, sg * W, 0);
      ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.6, maxX: Math.max(a[0], b[0]) + 0.6, minZ: Math.min(a[2], b[2]) - 0.6, maxZ: Math.max(a[2], b[2]) + 0.6, minY: y0 - 1, maxY: y0 + HT, seg: [a[0], a[2], b[0], b[2]] });
    }
  }
  // marquage : comme sur la route des Alpes (rives continues, axe 4 m sur 12, calé sur les luminaires)
  {
    const pos = [];
    const bande = (d0, d1, o, w) => {
      const q = [P(d0, o - w / 2, 0.19 + sol(d0)), P(d0, o + w / 2, 0.19 + sol(d0)), P(d1, o + w / 2, 0.19 + sol(d1)), P(d1, o - w / 2, 0.19 + sol(d1))];
      for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...q[k]);
    };
    for (const o of [-3.25, 3.25]) { bande(0, RAMPE, o, 0.15); bande(RAMPE, LONG, o, 0.15); }
    for (let d = 0; d < LONG; d += TUN_PAS) bande(d, d + 4, 0, 0.13);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: new THREE.Color(0.93, 0.93, 0.9), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    m.frustumCulled = false; m.userData.noCull = true; m.userData.noTile = true;
    m.name = 'tunnel-est-marquage';
    loin.add(m);
  }
  G.add(pres, loin, bouchon);
  ctx.scene.add(G);
  // murs du tube (on n'en sort pas) et fond
  for (let d = 0; d < LONG; d += 12) {
    for (const sg of [1, -1]) {
      const a = P(d, sg * (TUN_HW - 0.12), 0), b = P(d + 12, sg * (TUN_HW - 0.12), 0);
      ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.3, maxX: Math.max(a[0], b[0]) + 0.3, minZ: Math.min(a[2], b[2]) - 0.3, maxZ: Math.max(a[2], b[2]) + 0.3, minY: y0 - 1, maxY: y0 + TUN_CLE, seg: [a[0], a[2], b[0], b[2]] });
    }
  }
  {
    const a = P(LONG, 7, 0), b = P(LONG, -7, 0);
    ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.5, maxX: Math.max(a[0], b[0]) + 0.5, minZ: Math.min(a[2], b[2]) - 0.5, maxZ: Math.max(a[2], b[2]) + 0.5, minY: y0 - 1, maxY: y0 + TUN_CLE, seg: [a[0], a[2], b[0], b[2]] });
  }
  // repère du tube : d le long de l'axe, o en travers (positif à droite en entrant)
  const rep = (x, z) => [(x - x0) * ux + (z - z0) * uz, (x - x0) * uz - (z - z0) * ux];
  const dedans = (x, z) => { const [d, o] = rep(x, z); return d > 0 && d < LONG + 1 && Math.abs(o) < TUN_HW + 0.3; };
  ctx.dansTunnel = dedans;
  ctx.terrainHeight = (x, z) => {
    const [d, o] = rep(x, z);
    if (d > 0 && d < LONG + 1 && Math.abs(o) < TUN_HW + 0.3 && (ctx.solY === undefined || ctx.solY < y0 + 9)) return y0 + 0.04 + sol(d);
    return Hsol(x, z);
  };
  ctx.pois?.push({ id: 'course-mont-blanc', nom: 'Tunnel de l’Est · route des Alpes, Mont Blanc', emoji: '🏁', x: x0, z: z0 });

  // ---------- visibilité du long tube, passage vers la route des Alpes
  const banlieue = ctx.scene.getObjectByName('banlieue-3d');
  const hT = Math.atan2(-ux, -uz); // cap d'une voiture qui s'enfonce dans le tube
  let demande = false, pret = false, passe = false, parti = false, dehorsT = 0;
  cadre.sur('pret', () => { pret = true; });
  ctx.updatables.push((dt) => {
    const cam = ctx.camera.position;
    const [dc, oc] = rep(cam.x, cam.z);
    const axe = dc > -220 && dc < LONG + 2 && Math.abs(oc) < TUN_HW - 0.2 && cam.y < y0 + TUN_MUR + 1.2 && cam.y > y0 - 1;
    loin.visible = axe;
    bouchon.visible = !axe;
    if (banlieue) banlieue.visible = !(axe && dc > 6);
    const p = controls.position, v = controls.vehicle;
    const [d, o] = rep(p.x, p.z);
    const dans = d > 0 && d < LONG && Math.abs(o) < TUN_HW;
    if (!dans) {
      if (demande && !passe && (dehorsT += dt) > 90) { demande = pret = false; dehorsT = 0; cadre.annuler(); }
      return;
    }
    dehorsT = 0;
    if (!state.driving || !v?.rig || !v.kind || v.bike || v.plane || v.remoteControl || passe || parti) return;
    const vF = (v.vx ?? 0) * ux + (v.vz ?? 0) * uz;
    if (cadre.enCadre) {
      if (!demande && d > 12 && vF > 1) {
        demande = true;
        try {
          sessionStorage.setItem('lyon_voyage', '1');
          sessionStorage.setItem('lyon_raccord_alpes', JSON.stringify({ ville: 'route', type: v.kind, teinte: v.rig.paint, date: Date.now() }));
        } catch { /* la route choisira sa voiture */ }
        const q = new URLSearchParams(location.search);
        q.set('ville', 'route'); q.delete('arrivee'); q.delete('cadre');
        cadre.precharger('?' + q.toString());
      }
      if (pret && d > 70 && vF > 2) {
        passe = true;
        cadre.passer({
          d, o, dh: v.heading - hT, vF, vL: (v.vx ?? 0) * uz - (v.vz ?? 0) * ux,
          type: v.kind, teinte: v.rig.paint, tp: v.thirdPerson !== false, date: Date.now(),
        });
        return;
      }
    }
    // hors cadre, ou la route n'est toujours pas prête au bout du tube : ancien changement de page
    if (d > (cadre.enCadre ? LONG - 260 : 420) && vF > 0) {
      parti = true; state.overlayOpen = true;
      entrerTunnel(v.kind);
    }
  });
  return { x: x0, z: z0, y: y0, ux, uz, tunnel: true, obst: best.obst, relief: best.relief };
}

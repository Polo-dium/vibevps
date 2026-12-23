// TUBE DROIT ET PASSAGE D'UN MONDE À L'AUTRE (cadre.js). Un tunnel routier
// droit au gabarit commun (tunnelDecor.js), posé à plat depuis un point dans
// une direction : tête de béton et galerie (facultatives), long tube dessiné
// seulement quand l'œil est dans son axe, murs en colliders, sol praticable.
// Sert à la sortie est de Lyon, au bout du tunnel des Chavants de la route
// des Alpes et à l'arrivée à Chamonix.
import * as THREE from 'three';
import { TUN_HW, TUN_MUR, TUN_CLE, TUN_PAS, tunnelDecor } from './tunnelDecor.js';
import { cadre } from '../cadre.js';
import { DEUX_ROUES, teinteDe } from './machine.js';

// o : { x0, z0, y0, ux, uz (sens où l'on s'enfonce), long, fantome (m dessinés au-delà), tete: { titre, sous } | null,
//       sens: 1 | -1 (sens de défilement des luminaires), phase (m), leve, surAxe(axe, d) }
export function tubeDroit(ctx, o) {
  const { x0, z0, y0, ux, uz } = o;
  const LONG = o.long ?? 3600, GAL = o.tete ? 48 : 0, RAMPE = 18, LEVE = o.tete ? (o.leve ?? 0.3) : 0;
  const sens = o.sens ?? 1, phase = o.phase ?? 0;
  // (au-delà de LONG, le tube n'est que dessiné : son fond reste trop loin pour qu'on le voie se rapprocher)
  const VIS = LONG + (o.fantome ?? 2600);
  const P = (d, t, h) => [x0 + ux * d + uz * t, y0 + h, z0 + uz * d - ux * t];
  const sol = (d) => LEVE * Math.min(1, Math.max(0, d / RAMPE));
  const { prof, perim, PT, mVoute, mSol, mBeton, mNoir } = tunnelDecor();
  const balayer = (ds, pr, uvs, hOf = () => 0) => {
    const pos = [], uv = [], idx = [];
    ds.forEach((d, r) => {
      pr.forEach(([t, hh], k) => {
        pos.push(...P(d, t, hh + hOf(d)));
        if (uvs) uv.push((sens * d + phase) / TUN_PAS, uvs[k]);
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
  G.name = o.nom ?? 'tunnel-droit';
  const uvV = perim.map((q) => q / PT), prSol = [[TUN_HW, 0.04], [-TUN_HW, 0.04]];
  const pres = new THREE.Group(), loin = new THREE.Group();
  if (GAL) pres.add(new THREE.Mesh(balayer([0, GAL], prof, uvV), mVoute), new THREE.Mesh(balayer([0, RAMPE, GAL], prSol, [0, 1], sol), mSol));
  loin.add(new THREE.Mesh(balayer([GAL, VIS], prof, uvV), mVoute), new THREE.Mesh(balayer([GAL, VIS], prSol, [0, 1], sol), mSol));
  const fond = (d) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(2 * TUN_HW + 2, TUN_CLE + 2), mNoir);
    const [fx, fy, fz] = P(d, 0, TUN_CLE / 2);
    f.position.set(fx, fy, fz); f.rotation.y = Math.atan2(ux, uz);
    return f;
  };
  const bouchon = new THREE.Group(); // vu de dehors : la galerie finit dans le noir
  loin.add(fond(VIS));
  loin.visible = false;
  // marquage : rives continues, axe 4 m sur 12 calé sur les luminaires
  {
    const pos = [];
    const bande = (d0, d1, t, w) => {
      const q = [P(d0, t - w / 2, 0.19 + sol(d0)), P(d0, t + w / 2, 0.19 + sol(d0)), P(d1, t + w / 2, 0.19 + sol(d1)), P(d1, t - w / 2, 0.19 + sol(d1))];
      for (const k of [0, 1, 2, 0, 2, 3]) pos.push(...q[k]);
    };
    for (const t of [-3.25, 3.25]) { if (LEVE) bande(0, RAMPE, t, 0.15); bande(LEVE ? RAMPE : 0, VIS, t, 0.15); }
    // (tiret là où (sens × d + phase) modulo 12 est dans [0 ; 4])
    const d1 = sens > 0 ? ((-phase % TUN_PAS) + TUN_PAS) % TUN_PAS : (((phase - 4) % TUN_PAS) + TUN_PAS) % TUN_PAS;
    for (let d = d1 - TUN_PAS; d < VIS; d += TUN_PAS) { const a = Math.max(0, d), b = Math.min(VIS, d + 4); if (b > a) bande(a, b, 0, 0.13); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: new THREE.Color(0.93, 0.93, 0.9), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    loin.add(m);
  }
  for (const grp of [pres, loin]) for (const m of grp.children) { m.frustumCulled = false; m.userData.noCull = true; m.userData.noTile = true; }
  if (o.tete) {
    bouchon.add(fond(GAL - 0.4));
    const sh = new THREE.Shape();
    const W = TUN_HW + 6.5, HT = 9.4;
    sh.moveTo(-W, -1.5); sh.lineTo(W, -1.5); sh.lineTo(W, HT - 2.2); sh.lineTo(TUN_HW + 2, HT); sh.lineTo(-TUN_HW - 2, HT); sh.lineTo(-W, HT - 2.2); sh.closePath();
    const trou = new THREE.Path();
    prof.forEach(([t, hh], k) => (k ? trou.lineTo(t, hh) : trou.moveTo(t, hh)));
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
    let corps = 88;
    do { q.font = `800 ${corps}px system-ui, sans-serif`; } while (q.measureText(o.tete.titre).width > 940 && (corps -= 4) > 44);
    q.fillText(o.tete.titre, 512, 78);
    q.font = '700 54px system-ui, sans-serif'; q.fillText(o.tete.sous ?? '', 512, 168);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const pan = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.9), new THREE.MeshBasicMaterial({ map: t }));
    pan.position.set(x0 - ux * 0.06, y0 + TUN_CLE + 1.45, z0 - uz * 0.06);
    pan.rotation.y = Math.atan2(-ux, -uz);
    const ext = prof.map(([tt, hh], k) => [tt * (1 + 0.7 / TUN_HW), k === 0 || k === prof.length - 1 ? -0.6 : hh + 0.8]);
    const gal = new THREE.Mesh(balayer([0, GAL], ext, null), mBeton);
    gal.castShadow = true;
    const cul = new THREE.Mesh(new THREE.PlaneGeometry(2 * TUN_HW + 1.6, TUN_CLE + 1.5), mBeton);
    const [cx, cy, cz] = P(GAL, 0, (TUN_CLE + 0.8) / 2 - 0.3);
    cul.position.set(cx, cy, cz); cul.rotation.y = Math.atan2(ux, uz);
    bouchon.add(cul); // fond de la galerie : seulement vu de dehors
    G.add(tete, pan, gal);
    for (const sg of [1, -1]) {
      const a = P(0, sg * TUN_HW, 0), b = P(0, sg * W, 0);
      ctx.colliders.push({ minX: Math.min(a[0], b[0]) - 0.6, maxX: Math.max(a[0], b[0]) + 0.6, minZ: Math.min(a[2], b[2]) - 0.6, maxZ: Math.max(a[2], b[2]) + 0.6, minY: y0 - 1, maxY: y0 + HT, seg: [a[0], a[2], b[0], b[2]] });
    }
  }
  // (mondes de montagne) le sol n'est pas dessiné dans le volume du tube
  ctx.montagne?.tube?.({ x: x0 + ux * (VIS / 2 + 1), z: z0 + uz * (VIS / 2 + 1), ux, uz, hl: VIS / 2 - 1, hw: TUN_HW + 0.5, y0: y0 - 0.6, y1: y0 + TUN_CLE + 0.9 });
  G.add(pres, loin, bouchon);
  ctx.scene.add(G);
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
  // repère du tube : d le long de l'axe, t en travers (positif à droite en s'enfonçant)
  const rep = (x, z) => [(x - x0) * ux + (z - z0) * uz, (x - x0) * uz - (z - z0) * ux];
  const dedans = (x, z) => { const [d, t] = rep(x, z); return d > 0 && d < LONG + 1 && Math.abs(t) < TUN_HW + 0.3; };
  const avant = ctx.dansTunnel, Hsol = ctx.terrainHeight;
  ctx.dansTunnel = (x, z) => dedans(x, z) || !!avant?.(x, z);
  ctx.terrainHeight = (x, z) => {
    const [d, t] = rep(x, z);
    if (d > 0 && d < LONG + 1 && Math.abs(t) < TUN_HW + 0.3 && (ctx.solY === undefined || ctx.solY < y0 + 9)) return y0 + 0.04 + sol(d);
    return Hsol(x, z);
  };
  ctx.updatables.push(() => {
    const cam = ctx.camera.position;
    const [dc, tc] = rep(cam.x, cam.z);
    const axe = dc > -220 && dc < LONG + 2 && Math.abs(tc) < TUN_HW - 0.2 && cam.y < y0 + TUN_MUR + 1.2 && cam.y > y0 - 1;
    loin.visible = axe;
    bouchon.visible = !axe;
    o.surAxe?.(axe, dc);
  });
  // ARRIVÉE d'un autre monde (cadre.js) : où reposer la voiture, en route vers
  // la tête (d décroît), à ~D m de celle-ci — même phase des luminaires
  // (sens × d + phase ≡ e.d modulo 12 m), même écart à l'axe, même vitesse.
  const arrivee = (e, D = 264) => {
    const av = Math.min(0.3, Math.max(0, (Date.now() - (e.date ?? Date.now())) / 1000));
    const vF = e.vF ?? 0, vL = e.vL ?? 0;
    const dMin = Math.max(30, Math.min(LONG - 60, D));
    const d = dMin + ((((sens * ((e.d ?? 0) - phase) - dMin) % TUN_PAS) + TUN_PAS) % TUN_PAS) - vF * av;
    const tx = -ux, tz = -uz, t = -Math.max(-(TUN_HW - 1.3), Math.min(TUN_HW - 1.3, e.o ?? 0));
    const [x, y, z] = P(d, t, 0.04 + sol(d));
    return { x, y, z, d, yaw: Math.atan2(-tx, -tz) + (e.dh ?? 0), vx: tx * vF + tz * vL, vz: tz * vF - tx * vL, vF };
  };
  return { rep, dedans, P, sol, LONG, GAL, x0, z0, y0, ux, uz, sens, phase, cap: Math.atan2(-ux, -uz), group: G, arrivee };
}

// PASSAGE : quand on s'enfonce en voiture ou à moto dans le tube, le monde `ville`
// (null : Lyon) se charge caché ; prêt, on y est reposé au même endroit du
// tube (`porte` dit au monde suivant par quel tunnel on arrive). `voiture()`
// rend la machine conduite ({ vx, vz, heading, kind, rig, thirdPerson }) ou
// null, `pos()` sa position. Tant que le monde suivant n'est pas prêt, le tube
// ne finit JAMAIS : avant le bout, la voiture est ramenée en arrière d'un
// nombre entier de luminaires (tout est identique tous les 12 m : rien ne se
// voit). `repli(voiture)` : ancien changement de page, hors cadre seulement.
export function passage(ctx, tube, { ville, porte, voiture, pos, repli, seuil = 12, apres = 70, horsCadre = 420 }) {
  const { rep, ux, uz, LONG, cap } = tube;
  let demande = false, pret = false, passe = false, parti = false, dehorsT = 0;
  const q = new URLSearchParams(location.search);
  if (ville) q.set('ville', ville); else q.delete('ville');
  q.delete('arrivee'); q.delete('cadre');
  const search = q.toString() ? `?${q}` : '';
  cadre.sur('pret', (m) => { pret = demande && (m.search ?? search) === search; });
  const etat = { tours: 0 };
  ctx.updatables.push((dt) => {
    const p = pos();
    if (!p) return;
    const [d, t] = rep(p.x, p.z);
    if (!(d > 0 && d < LONG && Math.abs(t) < TUN_HW)) {
      if (demande && !passe && (dehorsT += dt) > 90) { demande = pret = false; dehorsT = 0; cadre.annuler(); }
      return;
    }
    dehorsT = 0;
    const v = voiture();
    if (!v || passe || parti) return;
    const vF = (v.vx ?? 0) * ux + (v.vz ?? 0) * uz;
    if (cadre.enCadre) {
      if (!demande && d > seuil && vF > 1) {
        demande = true; pret = false;
        try {
          sessionStorage.setItem('lyon_voyage', '1');
          sessionStorage.setItem(DEUX_ROUES, v.moto ? '1' : '0');
          sessionStorage.setItem('lyon_raccord_alpes', JSON.stringify({ ville: ville ?? 'lyon', porte, type: v.kind, teinte: teinteDe(v), date: Date.now() }));
        } catch { /* le monde suivant choisira sa voiture */ }
        cadre.precharger(search);
      }
      if (demande && pret && d > apres && vF > 2) {
        passe = true;
        cadre.passer({
          porte, d: tube.sens * d + tube.phase, o: t, dh: v.heading - cap, vF, vL: (v.vx ?? 0) * uz - (v.vz ?? 0) * ux,
          type: v.kind, teinte: teinteDe(v), tp: v.thirdPerson !== false, date: Date.now(),
        });
        return;
      }
      // TUBE SANS FIN : le monde suivant n'est pas prêt, on recule d'un nombre
      // entier de luminaires bien avant de voir le fond
      const marge = Math.min(1500, LONG * 0.5);
      if (d > LONG - marge && vF > 0) {
        const recul = Math.floor(Math.min(1200, d - apres - 60) / TUN_PAS) * TUN_PAS;
        if (recul >= TUN_PAS) { ctx.teleportVehicle?.(p.x - ux * recul, p.y, p.z - uz * recul); etat.tours++; }
      }
      return;
    }
    if (d > horsCadre && vF > 0) { parti = true; repli?.(v); }
  });
  return etat;
}

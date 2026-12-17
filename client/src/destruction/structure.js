import * as THREE from 'three';
import { fracturerMur, typerLiens, sansAppuiPortee } from './fracture.js';

// STRUCTURES DESTRUCTIBLES (17/12/2026, prototype) — murs et bâtiments
// faits de PANNEAUX découpés à l'avance (fracture.js), simulés par Jolt
// (moteur de corps rigides, portage WebAssembly, licence MIT) chargé à la
// demande. Tant qu'on n'y touche pas, tout est statique : rien ne coûte.
//
// Rendu : UN BatchedMesh pour tous les morceaux (un seul appel de dessin
// sur les GPU qui ont WEBGL_multi_draw). Matériau : un atlas peint
// (bandes : intérieur du béton, peinture de chaque panneau).
//
// Appui : un morceau tient s'il touche le sol ou un morceau qui tient,
// y compris d'un panneau à l'autre (toit posé sur les murs, angles).

const DENSITE = 2400; // béton, kg/m³
const COUCHE_FIXE = 0, COUCHE_MOBILE = 1;

export async function chargerJolt() {
  const [{ default: init }, { default: url }] = await Promise.all([
    import('jolt-physics/wasm'),
    import('jolt-physics/jolt-physics.wasm.wasm?url'),
  ]);
  return init({ locateFile: () => url });
}

export function creerMonde(Jolt) {
  const st = new Jolt.JoltSettings();
  st.mMaxWorkerThreads = 0;
  const paires = new Jolt.ObjectLayerPairFilterTable(2);
  paires.EnableCollision(COUCHE_FIXE, COUCHE_MOBILE);
  paires.EnableCollision(COUCHE_MOBILE, COUCHE_MOBILE);
  const bpFixe = new Jolt.BroadPhaseLayer(0), bpMobile = new Jolt.BroadPhaseLayer(1);
  const bp = new Jolt.BroadPhaseLayerInterfaceTable(2, 2);
  bp.MapObjectToBroadPhaseLayer(COUCHE_FIXE, bpFixe);
  bp.MapObjectToBroadPhaseLayer(COUCHE_MOBILE, bpMobile);
  st.mObjectLayerPairFilter = paires;
  st.mBroadPhaseLayerInterface = bp;
  st.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(bp, 2, paires, 2);
  const jolt = new Jolt.JoltInterface(st);
  Jolt.destroy(st);
  const sys = jolt.GetPhysicsSystem();
  const bi = sys.GetBodyInterface();
  const v3 = new Jolt.Vec3(0, 0, 0), r3 = new Jolt.RVec3(0, 0, 0), q = new Jolt.Quat(0, 0, 0, 1);
  // boîte fixe (sol, obstacles)
  function boite(cx, cy, cz, hx, hy, hz) {
    const shape = new Jolt.BoxShape(new Jolt.Vec3(hx, hy, hz), 0.02, null);
    const cs = new Jolt.BodyCreationSettings(shape, new Jolt.RVec3(cx, cy, cz), new Jolt.Quat(0, 0, 0, 1), Jolt.EMotionType_Static, COUCHE_FIXE);
    cs.mFriction = 0.8;
    const b = bi.CreateBody(cs);
    Jolt.destroy(cs);
    bi.AddBody(b.GetID(), Jolt.EActivation_DontActivate);
    return b;
  }
  let reste = 0;
  const PAS = 1 / 60;
  return {
    Jolt, jolt, bi, v3, r3, q, boite,
    // pas fixe (1/60 s), 3 pas au plus par image
    step(dt) {
      reste = Math.min(reste + dt, PAS * 3);
      let n = 0;
      while (reste >= PAS) { jolt.Step(PAS, 1); reste -= PAS; n++; }
      return n;
    },
  };
}

// Prisme d'une cellule, centré sur son centroïde (repère du panneau).
// Faces avant / arrière : UV de la peinture du panneau (bande v0..v1 de
// l'atlas) ; flancs (cassures) : bande « intérieur du béton » (v < 0,18).
function prisme(cell, p, bi = [0.01, 0.17]) {
  const { poly, cx, cy } = cell;
  const t2 = p.t / 2, n = poly.length;
  const pos = [], uv = [], nor = [];
  const face = (P, U, N) => { for (const k of [0, 1, 2]) { pos.push(...P[k]); uv.push(...U[k]); nor.push(...N); } };
  const uF = (x) => ((x + p.w / 2) / p.w) * (p.repU ?? 1), vF = (y) => p.v0 + (p.v1 - p.v0) * (y / p.h);
  for (let i = 1; i < n - 1; i++) {
    const a = poly[0], b = poly[i], c = poly[i + 1];
    // avant (+z), sens direct
    face([[a[0] - cx, a[1] - cy, t2], [b[0] - cx, b[1] - cy, t2], [c[0] - cx, c[1] - cy, t2]],
      [[uF(a[0]), vF(a[1])], [uF(b[0]), vF(b[1])], [uF(c[0]), vF(c[1])]], [0, 0, 1]);
    // arrière (−z), sens inverse, peinture lue à l'endroit de derrière
    face([[a[0] - cx, a[1] - cy, -t2], [c[0] - cx, c[1] - cy, -t2], [b[0] - cx, b[1] - cy, -t2]],
      [[1 - uF(a[0]), vF(a[1])], [1 - uF(c[0]), vF(c[1])], [1 - uF(b[0]), vF(b[1])]], [0, 0, -1]);
  }
  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey);
    const N = [ey / L, -ex / L, 0];
    const u0 = s / 2.5, u1 = (s + L) / 2.5;
    s += L;
    // les flancs extérieurs (bord du panneau) gardent l'aspect du béton
    // coffré ; les cassures, le grain de l'intérieur — même bande ici
    const A0 = [a[0] - cx, a[1] - cy, -t2], A1 = [a[0] - cx, a[1] - cy, t2];
    const B0 = [b[0] - cx, b[1] - cy, -t2], B1 = [b[0] - cx, b[1] - cy, t2];
    const v0 = bi[0], v1 = bi[0] + (bi[1] - bi[0]) * Math.min(1, p.t / 0.6);
    face([A0, B0, B1], [[u0, v0], [u1, v0], [u1, v1]], N);
    face([A0, B1, A1], [[u0, v0], [u1, v1], [u0, v1]], N);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...Array(pos.length / 3).keys()]);
  return { g, pts: pos };
}

// panneaux : [{ w, h, t, taille, seed, matrice (Matrix4 : repère du
// panneau → monde), sol (le pied repose sur le sol), v0, v1 (bande de
// l'atlas), portee (solidité : pas de côté tolérés, 3 par défaut) }]
// opts.bandeInt : bande de l'atlas pour l'intérieur du béton (cassures)
export function creerStructure(monde, scene, panneaux, materiau, opts = {}) {
  const { Jolt, bi } = monde;
  const cells = []; // { p, cell, body, id, pos0, quat0, rayon, box }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
  let nVert = 0, nIdx = 0;
  const geos = [];
  for (const p of panneaux) {
    const f = fracturerMur({ w: p.w, h: p.h, taille: p.taille, seed: p.seed, bas: p.bas ?? 1.6 });
    p.matrice.decompose(_v, _q, _s);
    const qp = _q.clone();
    for (const cell of f.cellules) {
      const { g, pts } = prisme(cell, p, opts.bandeInt);
      geos.push(g);
      nVert += g.attributes.position.count; nIdx += g.index.count;
      const pos0 = new THREE.Vector3(cell.cx, cell.cy, 0).applyMatrix4(p.matrice);
      // boîte monde (appuis entre panneaux) et rayon
      const box = new THREE.Box3();
      let rayon = 0;
      for (let i = 0; i < pts.length; i += 3) {
        _v.set(pts[i] + cell.cx, pts[i + 1] + cell.cy, pts[i + 2]).applyMatrix4(p.matrice);
        box.expandByPoint(_v);
        rayon = Math.max(rayon, Math.hypot(pts[i], pts[i + 1], pts[i + 2]));
      }
      // forme de Jolt : enveloppe convexe des sommets du prisme
      const hs = new Jolt.ConvexHullShapeSettings();
      // (push_back recopie : un seul Vec3 temporaire, rien ne fuit dans le tas WASM)
      // Forme RÉTRÉCIE de 1,5 cm dans le plan du mur : des morceaux qui se
      // touchent pile se coinçaient les uns contre les autres au moment de
      // l'explosion (vitesse de 10 m/s tombée à 4 cm/s en 20 pas)
      for (let i = 0; i < pts.length; i += 3) {
        const L = Math.hypot(pts[i], pts[i + 1]), k = L > 0.03 ? 1 - 0.015 / L : 0.5;
        monde.v3.Set(pts[i] * k, pts[i + 1] * k, pts[i + 2]);
        hs.mPoints.push_back(monde.v3);
      }
      hs.mMaxConvexRadius = 0.01;
      hs.mDensity = DENSITE;
      const res = hs.Create();
      const shape = res.Get();
      Jolt.destroy(hs);
      monde.r3.Set(pos0.x, pos0.y, pos0.z);
      monde.q.Set(qp.x, qp.y, qp.z, qp.w);
      const cs = new Jolt.BodyCreationSettings(shape, monde.r3, monde.q, Jolt.EMotionType_Static, COUCHE_FIXE);
      cs.mAllowDynamicOrKinematic = true;
      cs.mFriction = 0.75;
      cs.mRestitution = 0.08;
      cs.mLinearDamping = 0.05;
      cs.mAngularDamping = 0.12;
      const body = bi.CreateBody(cs);
      Jolt.destroy(cs);
      bi.AddBody(body.GetID(), Jolt.EActivation_DontActivate);
      cells.push({ p, cell, body, pos0, quat0: qp.clone(), rayon, box, masse: cell.aire * p.t * DENSITE, sol: p.sol && cell.sol, voisins: [] });
    }
    // voisins dans le panneau
    const base = cells.length - f.cellules.length;
    f.cellules.forEach((c, i) => { for (const j of c.voisins) cells[base + i].voisins.push(base + j); });
  }
  // voisins d'un panneau à l'autre : boîtes qui se touchent (3 cm)
  for (let i = 0; i < cells.length; i++) {
    const a = cells[i];
    const ba = a.box.clone().expandByScalar(0.03);
    for (let j = i + 1; j < cells.length; j++) {
      const b = cells[j];
      if (a.p === b.p || !ba.intersectsBox(b.box)) continue;
      a.voisins.push(j); b.voisins.push(i);
    }
  }
  const mesh = new THREE.BatchedMesh(cells.length, nVert, nIdx, materiau);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // les morceaux volent : la sphère d'origine ne vaut plus
  mesh.name = 'structure-destructible';
  cells.forEach((c, i) => {
    const gid = mesh.addGeometry(geos[i]);
    c.id = mesh.addInstance(gid);
    mesh.setMatrixAt(c.id, _m.compose(c.pos0, c.quat0, _s.set(1, 1, 1)));
    geos[i].dispose();
  });
  scene.add(mesh);

  const enPlace = new Uint8Array(cells.length).fill(1);
  const libres = new Set(); // morceaux dynamiques
  let rembob = null; // reconstruction en cours
  // solidité : liens typés (posé dessus = gratuit, par le côté = un pas)
  const cellsAppui = cells.map((c) => ({ c: [c.pos0.x, c.pos0.y, c.pos0.z], voisins: c.voisins, sol: c.sol, portee: c.p.portee ?? 3 }));
  const liens = typerLiens(cellsAppui);

  function liberer(i, ix, iy, iz, ang) {
    const c = cells[i];
    if (!enPlace[i]) return;
    enPlace[i] = 0;
    libres.add(i);
    const id = c.body.GetID();
    bi.SetObjectLayer(id, COUCHE_MOBILE);
    bi.SetMotionType(id, Jolt.EMotionType_Dynamic, Jolt.EActivation_Activate);
    if (ix || iy || iz) {
      monde.v3.Set(ix * c.masse, iy * c.masse, iz * c.masse);
      bi.AddImpulse(id, monde.v3);
    }
    if (ang) {
      const h = Math.sin(i * 12.9898) * 43758.5453, r = h - Math.floor(h);
      monde.v3.Set((r - 0.5) * ang, (((r * 7.3) % 1) - 0.5) * ang, (((r * 3.1) % 1) - 0.5) * ang);
      bi.SetAngularVelocity(id, monde.v3);
    }
  }
  const caches = new Set(); // retirés sans gravats (rattrapage)
  // reconstruction en cours terminée d'un coup (une explosion arrive)
  function finirRembob() {
    if (!rembob) return;
    for (const it of rembob.items) {
      const c = cells[it.i];
      enPlace[it.i] = 1;
      mesh.setMatrixAt(c.id, _m.compose(c.pos0, c.quat0, _s.set(1, 1, 1)));
    }
    rembob = null;
  }
  function ecrouler() {
    const chute = sansAppuiPortee(cellsAppui, liens, enPlace);
    for (const i of chute) liberer(i, 0, -0.5, 0, 1.2);
    return chute.length;
  }
  const _c = new THREE.Vector3();
  function centreDe(i) {
    const c = cells[i];
    if (enPlace[i]) return _c.copy(c.pos0);
    const P = c.body.GetPosition();
    return _c.set(P.GetX(), P.GetY(), P.GetZ());
  }

  return {
    mesh,
    get n() { return cells.length; },
    get libres() { return libres.size; },
    // morceaux qui ne tiennent pas dans l'état de départ (doit valoir 0)
    instables() { return sansAppuiPortee(cellsAppui, liens, new Uint8Array(cells.length).fill(1)).length; },
    // explosion en p (monde) : rayon r (m), vitesse donnée aux morceaux
    // touchés (m/s au centre). Renvoie le nombre de morceaux arrachés.
    exploser(p, r, vitesse) {
      if (rembob) return 0;
      let n = 0;
      for (let i = 0; i < cells.length; i++) {
        const c = centreDe(i);
        const dx = c.x - p.x, dy = c.y - p.y, dz = c.z - p.z;
        const d = Math.hypot(dx, dy, dz);
        const portee = r + cells[i].rayon * 0.4;
        if (d > portee) continue;
        const k = vitesse * (1 - d / portee) / Math.max(d, 0.25);
        if (enPlace[i]) { liberer(i, dx * k, dy * k + vitesse * 0.25, dz * k, 6); n++; }
        else {
          monde.v3.Set(dx * k * cells[i].masse * 0.6, (dy * k + vitesse * 0.2) * cells[i].masse * 0.6, dz * k * cells[i].masse * 0.6);
          bi.AddImpulse(cells[i].body.GetID(), monde.v3);
        }
      }
      return n + ecrouler();
    },
    // balle : arrache le morceau touché (point d'impact p, direction d)
    balle(p, d) {
      if (rembob) return 0;
      let best = -1, bd = 0.45;
      for (let i = 0; i < cells.length; i++) {
        if (!enPlace[i]) continue;
        const dd = cells[i].pos0.distanceTo(p) - cells[i].rayon * 0.5;
        if (dd < bd) { bd = dd; best = i; }
      }
      if (best < 0) return 0;
      liberer(best, d.x * 3.5, d.y * 3.5 + 0.5, d.z * 3.5, 4);
      return 1 + ecrouler();
    },
    // ARÈNE (mode Démolition) : le SERVEUR décide des morceaux qui tombent
    // (shared/arena-demo.js, même numérotation) — f : arrachés par le
    // souffle en p (rayon R), c : effondrés faute d'appui
    tomber(f, c, p, R = 2) {
      finirRembob();
      for (const i of f) {
        const P = cells[i].pos0;
        const dx = P.x - p.x, dy = P.y - p.y, dz = P.z - p.z, d = Math.hypot(dx, dy, dz);
        const portee = R + cells[i].rayon * 0.4 + 0.5;
        const k = 12 * Math.max(0.25, 1 - d / portee) / Math.max(d, 0.25);
        liberer(i, dx * k, dy * k + 3, dz * k, 6);
      }
      for (const i of c) liberer(i, 0, -0.5, 0, 1.2);
      // les gravats déjà au sol tout près sont bousculés
      for (const i of libres) {
        if (f.includes(i) || c.includes(i)) continue;
        const P = cells[i].body.GetPosition();
        const dx = P.GetX() - p.x, dy = P.GetY() - p.y, dz = P.GetZ() - p.z, d = Math.hypot(dx, dy, dz);
        if (d > R + 1) continue;
        const k = 7 * (1 - d / (R + 1)) / Math.max(d, 0.3) * cells[i].masse * 0.6;
        monde.v3.Set(dx * k, (dy + 1) * k, dz * k);
        bi.AddImpulse(cells[i].body.GetID(), monde.v3);
      }
    },
    // rattrapage (joueur qui arrive en cours de manche) : retirés d'un coup,
    // sans gravats
    cacher(list) {
      finirRembob();
      for (const i of list) {
        if (!enPlace[i]) continue;
        enPlace[i] = 0;
        caches.add(i);
        mesh.setVisibleAt(cells[i].id, false);
        monde.r3.Set(cells[i].pos0.x, -80 - i * 0.01, cells[i].pos0.z);
        bi.SetPosition(cells[i].body.GetID(), monde.r3, Jolt.EActivation_DontActivate);
      }
    },
    // nouvelle manche : les morceaux cachés reviennent d'un coup, les
    // gravats se rembobinent
    toutRemettre() {
      for (const i of caches) {
        enPlace[i] = 1;
        mesh.setVisibleAt(cells[i].id, true);
        monde.r3.Set(cells[i].pos0.x, cells[i].pos0.y, cells[i].pos0.z);
        bi.SetPosition(cells[i].body.GetID(), monde.r3, Jolt.EActivation_DontActivate);
      }
      caches.clear();
      this.reconstruire();
    },
    enPlace: (i) => enPlace[i] === 1,
    // RECONSTRUIRE : chaque morceau revient à sa place en 1,6 s, du pied
    // vers le haut (« rembobinage »), puis redevient statique
    reconstruire() {
      if (!libres.size || rembob) return false;
      rembob = { t: 0, items: [] };
      for (const i of libres) {
        const c = cells[i];
        const P = c.body.GetPosition(), Q = c.body.GetRotation();
        rembob.items.push({ i, p: new THREE.Vector3(P.GetX(), P.GetY(), P.GetZ()), q: new THREE.Quaternion(Q.GetX(), Q.GetY(), Q.GetZ(), Q.GetW()),
          retard: 0.6 * (c.pos0.y - c.p.matrice.elements[13]) / Math.max(1, c.p.h) });
        const id = c.body.GetID();
        bi.SetMotionType(id, Jolt.EMotionType_Static, Jolt.EActivation_DontActivate);
        bi.SetObjectLayer(id, COUCHE_FIXE);
        monde.r3.Set(c.pos0.x, c.pos0.y, c.pos0.z);
        monde.q.Set(c.quat0.x, c.quat0.y, c.quat0.z, c.quat0.w);
        bi.SetPositionAndRotation(id, monde.r3, monde.q, Jolt.EActivation_DontActivate);
      }
      libres.clear();
      return true;
    },
    // après le pas de physique : recopie des poses des morceaux libres
    update(dt) {
      if (rembob) {
        rembob.t += dt;
        let fini = true;
        for (const it of rembob.items) {
          const c = cells[it.i];
          let k = Math.min(1, Math.max(0, (rembob.t - it.retard) / 1.0));
          if (k < 1) fini = false;
          k = k * k * (3 - 2 * k);
          _v.lerpVectors(it.p, c.pos0, k);
          _v.y += Math.sin(k * Math.PI) * 0.6; // petit bond en revenant
          _q.slerpQuaternions(it.q, c.quat0, k);
          mesh.setMatrixAt(c.id, _m.compose(_v, _q, _s.set(1, 1, 1)));
        }
        if (fini) { for (const it of rembob.items) enPlace[it.i] = 1; rembob = null; }
        return;
      }
      for (const i of libres) {
        const c = cells[i];
        const P = c.body.GetPosition(), Q = c.body.GetRotation();
        _v.set(P.GetX(), P.GetY(), P.GetZ());
        _q.set(Q.GetX(), Q.GetY(), Q.GetZ(), Q.GetW());
        mesh.setMatrixAt(c.id, _m.compose(_v, _q, _s.set(1, 1, 1)));
      }
    },
    __debug() {
      let max = 0, im = -1, vmax = 0;
      for (const i of libres) {
        const c = cells[i], P = c.body.GetPosition();
        const d = Math.hypot(P.GetX() - c.pos0.x, P.GetY() - c.pos0.y, P.GetZ() - c.pos0.z);
        const V = bi.GetLinearVelocity(c.body.GetID());
        vmax = Math.max(vmax, Math.hypot(V.GetX(), V.GetY(), V.GetZ()));
        if (d > max) { max = d; im = i; }
      }
      return { max: +max.toFixed(2), im, vmax: +vmax.toFixed(2) };
    },
    actifs() { let n = 0; for (const i of libres) if (bi.IsActive(cells[i].body.GetID())) n++; return n; },
  };
}

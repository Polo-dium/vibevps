import * as THREE from 'three';

// CONTENEURS QUI SE DÉFORMENT (17/12/2026, demande de Polo : « que ça les
// enfonce petit à petit avec les balles ou les grenades, et que le
// lance-roquette les fasse éclater en banane, comme un conteneur en métal :
// quelques morceaux qui partent, surtout les portes »).
//
// Pas de fracture ici : la tôle est PLASTIQUE. Chaque face est une plaque
// ondulée maillée finement dont on déplace les sommets :
//   - balle    : petite bosse vers l'intérieur (cumulée, plafonnée) ;
//   - grenade  : la tôle se creuse en s'éloignant du souffle ;
//   - roquette : trou déchiré à bords en pétales recourbés (« banane »),
//                les portes proches sont arrachées et volent (Jolt).
// Le bord de chaque plaque reste soudé au cadre (aucun déplacement au
// ras du cadre). Reconstruire = sommets, triangles et portes d'origine.

const L = 6.06, H = 2.59, W = 2.44; // conteneur 20 pieds
const PAS = 0.075; // maille de la tôle (m)

// tôle ondulée : profil trapézoïdal le long de u
function onde(u, periode, amp) {
  const t = ((u / periode) % 1 + 1) % 1;
  const k = t < 0.2 ? t / 0.2 : t < 0.5 ? 1 : t < 0.7 ? 1 - (t - 0.5) / 0.2 : 0;
  return (k - 0.5) * amp;
}

function plaque(w, h, ondeU, amp) {
  const g = new THREE.PlaneGeometry(w, h, Math.max(2, Math.round(w / PAS)), Math.max(2, Math.round(h / PAS)));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = ondeU ? p.getX(i) : p.getY(i);
    p.setZ(i, onde(u + 50, 0.28, amp));
  }
  g.computeVertexNormals();
  return g;
}

// atlas (arène) : { map, couleur } = l'atlas des conteneurs instanciés
// (world/arena.js : [flanc 0–0,5 | bout 0,5–0,75 | portes 0,75–1], dessus
// en 0,5–0,75 × 0,5–0,56) et la couleur d'instance — même peinture, même
// marquage, même éclairage (Lambert) que le conteneur qu'il remplace
export function creerConteneur(scene, monde, { x, z, yaw = 0, couleur = 0xb5402f, atlas = null }) {
  const groupe = new THREE.Group();
  groupe.position.set(x, 0, z);
  groupe.rotation.y = yaw;
  scene.add(groupe);
  const mat = atlas
    ? new THREE.MeshLambertMaterial({ map: atlas.map, color: atlas.couleur, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ color: couleur, roughness: 0.55, metalness: 0.45, side: THREE.DoubleSide });
  const matCadre = atlas
    ? new THREE.MeshLambertMaterial({ color: new THREE.Color(atlas.couleur).multiplyScalar(0.62) })
    : new THREE.MeshStandardMaterial({ color: new THREE.Color(couleur).multiplyScalar(0.55), roughness: 0.6, metalness: 0.5 });
  const plaques = [];
  // face : géométrie + matrice de pose dans le conteneur (+z local = dehors)
  function face(nom, w, h, ondeU, amp, pos, rotY, rotX = 0, porte = null) {
    const g = plaque(w, h, ondeU, amp);
    const m = new THREE.Mesh(g, mat);
    m.position.copy(pos);
    m.rotation.set(rotX, rotY, 0, 'YXZ');
    m.castShadow = m.receiveShadow = true;
    m.userData.conteneur = true;
    groupe.add(m);
    const orig = g.attributes.position.array.slice();
    const pl = { nom, mesh: m, g, w, h, orig, depl: new Float32Array(orig.length / 3), index0: g.index.array.slice(), porte, trou: false };
    m.userData.plaque = pl;
    plaques.push(pl);
    return pl;
  }
  const e = 0.03; // retrait des plaques dans le cadre
  face('flancG', L - 0.24, H - 0.2, true, 0.045, new THREE.Vector3(0, H / 2, W / 2 - e), 0);
  face('flancD', L - 0.24, H - 0.2, true, 0.045, new THREE.Vector3(0, H / 2, -W / 2 + e), Math.PI);
  face('toit', L - 0.24, W - 0.2, true, 0.02, new THREE.Vector3(0, H - e, 0), 0, -Math.PI / 2);
  face('fond', W - 0.24, H - 0.2, true, 0.045, new THREE.Vector3(-L / 2 + e, H / 2, 0), -Math.PI / 2);
  // portes : deux battants, pivots sur les montants
  const pw = (W - 0.24) / 2;
  const portes = [];
  for (const s of [1, -1]) {
    const pl = face('porte', pw, H - 0.24, false, 0.03, new THREE.Vector3(L / 2 - e, H / 2, s * pw / 2), Math.PI / 2, 0, {});
    // barres de fermeture (deux par battant), portées par le battant
    const barres = new THREE.Mesh(new THREE.BoxGeometry(0.035, H - 0.3, 0.035), matCadre);
    for (const bx of [-pw * 0.28, pw * 0.22]) {
      const b = barres.clone();
      b.position.set(bx, 0, 0.05);
      pl.mesh.add(b);
    }
    pl.porte.pos0 = pl.mesh.position.clone();
    pl.porte.q0 = pl.mesh.quaternion.clone();
    portes.push(pl);
  }
  // cadre (poteaux d'angle, longerons, traverses), plancher sombre
  const cad = [];
  const box = (sx, sy, sz, px, py, pz) => { const b = new THREE.BoxGeometry(sx, sy, sz); b.translate(px, py, pz); cad.push(b); };
  for (const cx of [-L / 2 + 0.08, L / 2 - 0.08]) for (const cz of [-W / 2 + 0.08, W / 2 - 0.08]) box(0.16, H, 0.16, cx, H / 2, cz);
  for (const cy of [0.08, H - 0.08]) for (const cz of [-W / 2 + 0.06, W / 2 - 0.06]) box(L, 0.16, 0.12, 0, cy, cz);
  for (const cy of [0.08, H - 0.08]) for (const cx of [-L / 2 + 0.06, L / 2 - 0.06]) box(0.12, 0.16, W, cx, cy, 0);
  box(L - 0.2, 0.05, W - 0.2, 0, 0.12, 0);
  // UV de l'atlas d'après la position de chaque sommet dans le conteneur
  // (mêmes sens que les faces de BoxGeometry : lettres lisibles du dehors)
  if (atlas) {
    const _w = new THREE.Vector3();
    for (const pl of plaques) {
      pl.mesh.updateMatrix();
      const o = pl.orig, uv = pl.g.attributes.uv;
      for (let i = 0, k = 0; i < o.length; i += 3, k++) {
        _w.set(o[i], o[i + 1], o[i + 2]).applyMatrix4(pl.mesh.matrix);
        const v = Math.min(1, Math.max(0, _w.y / H));
        if (pl.nom === 'flancG') uv.setXY(k, ((_w.x + L / 2) / L) * 0.5, v);
        else if (pl.nom === 'flancD') uv.setXY(k, ((L / 2 - _w.x) / L) * 0.5, v);
        else if (pl.nom === 'porte') uv.setXY(k, 0.75 + ((W / 2 - _w.z) / W) * 0.25, v);
        else if (pl.nom === 'fond') uv.setXY(k, 0.5 + ((_w.z + W / 2) / W) * 0.25, v);
        else uv.setXY(k, 0.5 + ((_w.x + L / 2) / L) * 0.25, 0.5 + ((_w.z + W / 2) / W) * 0.06);
      }
      uv.needsUpdate = true;
    }
  }
  const cadre = new THREE.Mesh(mergeBoxes(cad), matCadre);
  cadre.castShadow = cadre.receiveShadow = true;
  groupe.add(cadre);
  groupe.updateMatrixWorld(true);

  // ---------- déformations ----------
  const _p = new THREE.Vector3(), _d = new THREE.Vector3(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion();
  // facteur de soudure : 0 au ras du cadre, 1 à 22 cm
  const soudure = (pl, x, y) => {
    const b = Math.min(pl.w / 2 - Math.abs(x), pl.h / 2 - Math.abs(y));
    const t = Math.max(0, Math.min(1, b / 0.22));
    return t * t * (3 - 2 * t);
  };
  function finir(pl) {
    pl.g.attributes.position.needsUpdate = true;
    pl.g.computeVertexNormals();
    pl.g.computeBoundingSphere();
  }
  // enfonce `pl` autour de pLoc (repère de la plaque) : rayon r, profondeur
  // d le long de la direction locale dl (normalisée)
  function bosse(pl, pLoc, dl, r, d) {
    const a = pl.g.attributes.position.array, o = pl.orig;
    let touche = false;
    for (let i = 0, k = 0; i < a.length; i += 3, k++) {
      const dx = o[i] - pLoc.x, dy = o[i + 1] - pLoc.y;
      const q = (dx * dx + dy * dy) / (r * r);
      if (q >= 1) continue;
      const f = (1 - q) * (1 - q) * d * soudure(pl, o[i], o[i + 1]);
      if (f <= 0) continue;
      // plafond : une tôle ne s'enfonce pas indéfiniment
      const deja = pl.depl[k];
      const reste = Math.max(0, 0.55 - deja);
      const v = Math.min(f, reste);
      pl.depl[k] = deja + v;
      a[i] += dl.x * v; a[i + 1] += dl.y * v; a[i + 2] += dl.z * v;
      touche = true;
    }
    if (touche) finir(pl);
  }
  function versLocal(pl, pMonde, dMonde) {
    _inv.copy(pl.mesh.matrixWorld).invert();
    const pl0 = _p.copy(pMonde).applyMatrix4(_inv);
    pl.mesh.getWorldQuaternion(_q).invert();
    const dl = _d.copy(dMonde).applyQuaternion(_q).normalize();
    return [pl0.clone(), dl.clone()];
  }
  // trou déchiré en pétales (« banane ») centré sur pLoc
  function dechirer(pl, pLoc, dl, R) {
    const a = pl.g.attributes.position.array, o = pl.orig;
    const phi = (pLoc.x * 7.1 + pLoc.y * 3.3) % 6.283;
    const bord = (th) => R * 0.42 * (0.72 + 0.3 * Math.sin(5 * th + phi) + 0.12 * Math.sin(11 * th + phi * 2));
    const dans = new Uint8Array(a.length / 3);
    for (let i = 0, k = 0; i < a.length; i += 3, k++) {
      const dx = o[i] - pLoc.x, dy = o[i + 1] - pLoc.y;
      const d = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
      const rb = bord(th);
      if (d < rb) { dans[k] = 1; continue; }
      if (d > R) continue;
      const t = (d - rb) / (R - rb); // 0 au bord déchiré, 1 au loin
      const s = soudure(pl, o[i], o[i + 1]);
      const k1 = (1 - t) * (1 - t) * s;
      // pétale : enfoncé dans le sens du tir et retroussé vers l'extérieur
      // du trou (il s'enroule : plus près du bord, plus il tourne)
      const ux = dx / d, uy = dy / d;
      const enf = 0.55 * k1 + 0.25 * k1 * k1;
      const ouv = 0.32 * k1 * k1;
      a[i] += dl.x * enf + ux * ouv;
      a[i + 1] += dl.y * enf + uy * ouv;
      a[i + 2] += dl.z * enf;
      pl.depl[k] = Math.max(pl.depl[k], enf);
    }
    // triangles dont un sommet est dans le trou : retirés
    const idx = pl.g.index.array, garde = [];
    for (let t = 0; t < idx.length; t += 3) {
      if (dans[idx[t]] || dans[idx[t + 1]] || dans[idx[t + 2]]) continue;
      garde.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    pl.g.setIndex(garde);
    pl.trou = true;
    finir(pl);
  }

  // portes arrachées : corps Jolt dynamiques
  const volantes = [];
  function arracher(pl, depuis) {
    if (pl.porte.corps || !monde) return;
    const { Jolt, bi } = monde;
    pl.mesh.updateWorldMatrix(true, false);
    const pos = new THREE.Vector3(), q = new THREE.Quaternion();
    // repère de `scene` (le monde de Jolt) : l'arène est décalée de 20 km
    scene.updateWorldMatrix(true, false);
    const versScene = new THREE.Matrix4().copy(scene.matrixWorld).invert();
    new THREE.Matrix4().multiplyMatrices(versScene, pl.mesh.matrixWorld).decompose(pos, q, new THREE.Vector3());
    depuis = depuis.clone().applyMatrix4(versScene);
    const shape = new Jolt.BoxShape(new Jolt.Vec3(pl.w / 2, pl.h / 2, 0.04), 0.02, null);
    // sorti de 12 cm du conteneur (sa boîte de collision le recouvrait)
    pos.add(new THREE.Vector3(0, 0, 0.12).applyQuaternion(q));
    monde.r3.Set(pos.x, pos.y, pos.z);
    monde.q.Set(q.x, q.y, q.z, q.w);
    const cs = new Jolt.BodyCreationSettings(shape, monde.r3, monde.q, Jolt.EMotionType_Dynamic, 1);
    cs.mFriction = 0.6; cs.mRestitution = 0.25;
    const corps = bi.CreateBody(cs);
    Jolt.destroy(cs);
    bi.AddBody(corps.GetID(), Jolt.EActivation_Activate);
    const dir = pos.clone().sub(depuis).setY(0).normalize();
    monde.v3.Set(dir.x * 9, 5.5, dir.z * 9);
    bi.SetLinearVelocity(corps.GetID(), monde.v3);
    monde.v3.Set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    bi.SetAngularVelocity(corps.GetID(), monde.v3);
    // le battant quitte le conteneur : il vit dans la scène
    groupe.remove(pl.mesh);
    scene.add(pl.mesh);
    pl.porte.corps = corps;
    volantes.push(pl);
  }

  const plaquesTouchees = (p, r) => plaques.filter((pl) => {
    if (pl.porte?.corps) return false;
    pl.mesh.getWorldPosition(_p);
    return _p.distanceTo(p) < r + Math.max(pl.w, pl.h) / 2;
  });

  const api = {
    groupe,
    meshes: () => plaques.map((pl) => pl.mesh),
    // balle sur une plaque (point et direction monde)
    balle(pl, p, d) {
      const [pLoc, dl] = versLocal(pl, p, d);
      bosse(pl, pLoc, dl, 0.2, 0.028);
    },
    // souffle d'une explosion en p : les plaques se creusent en s'éloignant
    souffle(p, r, force) {
      for (const pl of plaquesTouchees(p, r)) {
        if (pl.porte && force > 0.8 && !pl.porte.corps) {
          pl.mesh.getWorldPosition(_p);
          if (_p.distanceTo(p) < r * 0.9) { arracher(pl, p); continue; }
        }
        // point le plus proche du souffle sur la plaque, direction souffle → plaque
        _inv.copy(pl.mesh.matrixWorld).invert();
        const loc = p.clone().applyMatrix4(_inv);
        const dist = Math.abs(loc.z);
        if (dist > r) continue;
        const k = 1 - dist / r;
        const dl = new THREE.Vector3(0, 0, loc.z > 0 ? -1 : 1);
        bosse(pl, new THREE.Vector3(loc.x, loc.y, 0), dl, r * (0.55 + 0.45 * k), 0.4 * force * k);
      }
    },
    // roquette qui frappe la plaque pl en p (direction d)
    roquette(pl, p, d) {
      if (pl.porte) arracher(pl, p.clone().addScaledVector(d, -1));
      else {
        const [pLoc, dl] = versLocal(pl, p, d);
        dechirer(pl, pLoc, dl, 1.35);
      }
      this.souffle(p, 2.4, 1);
    },
    update() {
      for (const pl of volantes) {
        const P = pl.porte.corps.GetPosition(), Q = pl.porte.corps.GetRotation();
        pl.mesh.position.set(P.GetX(), P.GetY(), P.GetZ());
        pl.mesh.quaternion.set(Q.GetX(), Q.GetY(), Q.GetZ(), Q.GetW());
      }
    },
    reconstruire() {
      for (const pl of plaques) {
        pl.g.attributes.position.array.set(pl.orig);
        pl.depl.fill(0);
        if (pl.trou) { pl.g.setIndex(Array.from(pl.index0)); pl.trou = false; }
        finir(pl);
      }
      for (const pl of volantes) {
        monde.bi.RemoveBody(pl.porte.corps.GetID());
        monde.bi.DestroyBody(pl.porte.corps.GetID());
        pl.porte.corps = null;
        scene.remove(pl.mesh);
        groupe.add(pl.mesh);
        pl.mesh.position.copy(pl.porte.pos0);
        pl.mesh.quaternion.copy(pl.porte.q0);
      }
      volantes.length = 0;
    },
  };
  for (const pl of plaques) pl.mesh.userData.cont = api;
  return api;
}

function mergeBoxes(geos) {
  // fusion simple (boîtes indexées, mêmes attributs)
  let nv = 0, ni = 0;
  for (const g of geos) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, ov * 3);
    nor.set(g.attributes.normal.array, ov * 3);
    const gi = g.index.array;
    for (let i = 0; i < gi.length; i++) idx[oi + i] = gi[i] + ov;
    ov += g.attributes.position.count; oi += gi.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

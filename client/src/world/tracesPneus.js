// TRACES DE PNEUS (24/12/2026, Polo : « des petites saccades noires au lieu de laisser
// une trace continue du pneu »). Avant : un rectangle posé à plat par image — jours entre
// deux rectangles, joints doublement noirs, bouts enterrés dès que le sol penche.
// Ici chaque roue tire un RUBAN : le bord d'un tronçon est exactement celui du
// précédent, chaque coin est posé sur le sol, la trace naît et meurt en fondu.
// UN maillage en anneau (un appel de dessin), effacé en ~40 s, local.
import * as THREE from 'three';

const N = 1800; // tronçons gardés, toutes roues confondues
const PAS = 0.28, SOUS_PAS = 0.75; // m : on n'écrit pas plus fin ; au-delà, le tronçon est redécoupé
const LEVE = 0.03; // au-dessus du sol

export function creerTraces(ctx, { roues = 4 } = {}) {
  const pos = new Float32Array(N * 12), info = new Float32Array(N * 12), dem = new Float32Array(N * 12); // [naissance, force, travers] ; demi-largeur (vecteur)
  const index = new Uint32Array(N * 6);
  for (let i = 0; i < N; i++) index.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6);
  for (let i = 0; i < N * 4; i++) info[i * 3] = -1e6;
  const geo = new THREE.BufferGeometry(), aP = new THREE.BufferAttribute(pos, 3), aI = new THREE.BufferAttribute(info, 3), aD = new THREE.BufferAttribute(dem, 3);
  geo.setAttribute('position', aP); geo.setAttribute('aTrace', aI); geo.setAttribute('aDemi', aD); geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.setDrawRange(0, 0);
  const U = { value: 0 }, uEcran = { value: new THREE.Vector2(1000, 600) };
  const mat = new THREE.MeshBasicMaterial({ color: 0x0b0b0c, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uMaintenant = U; sh.uniforms.uEcran = uEcran;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTrace, aDemi; uniform float uMaintenant; uniform vec2 uEcran; varying vec2 vTr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTr = vec2( aTrace.y * clamp( 1.0 - ( uMaintenant - aTrace.x - 20.0 ) / 20.0, 0.0, 1.0 ), aTrace.z );')
      // vue de loin et en rasant, la trace fait un dixième de pixel de haut : l'écran n'en
      // gardait que des pointillés. On l'épaissit EN TRAVERS du trait à
      // ~2,3 pixels (bords fondus compris) et on la pâlit d'autant.
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec3 tg = normalize( vec3( - aDemi.z, 0.0, aDemi.x ) ) * 0.5; mat4 pm = projectionMatrix * modelViewMatrix;
          vec4 m = pm * vec4( position - aDemi, 1.0 ), q = pm * vec4( position - aDemi + tg, 1.0 );
          if ( m.w > 1.5 && q.w > 1.5 && gl_Position.w > 1.5 ) {
            vec2 E = uEcran * 0.5, C = m.xy / m.w * E, S = normalize( q.xy / q.w * E - C + vec2( 1e-5 ) ), n = vec2( - S.y, S.x );
            float e = dot( gl_Position.xy / gl_Position.w * E - C, n ), T = 1.15; // épaisseur en travers du trait, en pixels
            if ( abs( e ) < T ) { gl_Position.xy += n * ( ( e < 0.0 ? - T : T ) - e ) / E * gl_Position.w; vTr.x *= pow( max( abs( e ) / T, 0.03 ), 0.38 ); }
          } }`);
    // bords fondus, deux bandes de gomme plus marquées
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTr;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        { float t = abs( vTr.y );
          gl_FragColor.a *= vTr.x * ( 1.0 - smoothstep( 0.72, 1.0, t ) ) * ( 0.74 + 0.26 * smoothstep( 0.1, 0.45, t ) );
          if ( gl_FragColor.a < 0.004 ) discard; }`);
  };
  mat.customProgramCacheKey = () => 'traces-pneus';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.onBeforeRender = (r) => { r.getDrawingBufferSize(uEcran.value); };
  mesh.name = 'traces-pneus'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.visible = false;
  Object.assign(mesh.userData, { noShadow: true, noCull: true, noTile: true });
  ctx.scene.add(mesh);

  const R = Array.from({ length: roues }, () => ({ pose: false, x: 0, y: 0, z: 0, g: [0, 0, 0], d: [0, 0, 0], k: 0 }));
  let tete = 0, plein = 0, maintenant = 0, derniere = -1e6;
  const sol = (x, z, y) => { const avant = ctx.solY; ctx.solY = y + 0.6; const h = ctx.terrainHeight?.(x, z) ?? y; ctx.solY = avant; return (Math.abs(h - y) < 0.8 ? h : y) + LEVE; };

  function troncon(r, g, d, k) {
    const i = tete * 12;
    pos.set(r.g, i); pos.set(r.d, i + 3); pos.set(g, i + 6); pos.set(d, i + 9);
    for (let c = 0; c < 3; c++) { dem[i + c] = (r.g[c] - r.d[c]) / 2; dem[i + 3 + c] = -dem[i + c]; dem[i + 6 + c] = (g[c] - d[c]) / 2; dem[i + 9 + c] = -dem[i + 6 + c]; }
    for (let c = 0; c < 4; c++) { info[i + c * 3] = maintenant; info[i + c * 3 + 1] = c < 2 ? r.k : k; info[i + c * 3 + 2] = c % 2 ? 1 : -1; }
    aP.addUpdateRange(i, 12); aI.addUpdateRange(i, 12); aD.addUpdateRange(i, 12); aP.needsUpdate = aI.needsUpdate = aD.needsUpdate = true;
    tete = (tete + 1) % N; plein = Math.min(N, plein + 1); geo.setDrawRange(0, plein * 6); mesh.visible = true; derniere = maintenant;
    r.g = g; r.d = d; r.k = k;
  }
  // bord de la trace : en travers du DÉPLACEMENT ; un pneu qui glisse de côté marque plus large
  function bord(x, y, z, ux, uz, demi) {
    const a = [x + uz * demi, 0, z - ux * demi], b = [x - uz * demi, 0, z + ux * demi];
    a[1] = sol(a[0], a[2], y); b[1] = sol(b[0], b[2], y);
    return [a, b];
  }
  return {
    mesh, get tete() { return tete; }, pos, info,
    pose: (i) => R[i].pose,
    /** la roue i est en (x, y, z), force 0..1, cap de la voiture */
    marquer(i, x, y, z, force, cap, demi = 0.11) {
      const r = R[i];
      if (!r.pose) { Object.assign(r, { pose: true, x, y, z, k: 0, neuf: true }); return; }
      const dx = x - r.x, dz = z - r.z, l = Math.hypot(dx, dz);
      if (l > 6) { r.pose = false; return; } // téléportation
      if (l < PAS) return;
      const ux = dx / l, uz = dz / l, travers = Math.abs(ux * Math.cos(cap) - uz * Math.sin(cap)), w = demi * (1 + 0.45 * travers);
      if (r.neuf) { [r.g, r.d] = bord(r.x, r.y, r.z, ux, uz, w); r.neuf = false; }
      const n = Math.max(1, Math.ceil(l / SOUS_PAS)), k0 = r.k;
      for (let j = 1; j <= n; j++) {
        const f = j / n, [g, d] = bord(r.x + dx * f, r.y + (y - r.y) * f, r.z + dz * f, ux, uz, w);
        troncon(r, g, d, k0 + (force - k0) * Math.min(1, f * 0.7 + 0.3));
      }
      r.x = x; r.y = y; r.z = z; r.ux = ux; r.uz = uz; r.w = w;
    },
    /** la roue ne marque plus : la trace finit en fondu */
    lever(i) {
      const r = R[i];
      if (!r.pose) return;
      if (!r.neuf && r.k > 0.02) { const [g, d] = bord(r.x + r.ux * 0.35, r.y, r.z + r.uz * 0.35, r.ux, r.uz, r.w); troncon(r, g, d, 0); }
      r.pose = false;
    },
    maj(dt) {
      maintenant += dt; U.value = maintenant;
      if (mesh.visible && maintenant - derniere > 41) { mesh.visible = false; plein = tete = 0; geo.setDrawRange(0, 0); }
    },
  };
}

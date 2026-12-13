// Le banc fige performance.now() pour le jeu. Les chronos prennent le temps
// réel du navigateur et forcent la fin de chaque image par lecture d'un pixel.
// Le compteur reprend la passe rouge additive sans profondeur de la revue #31.
export async function mesurerReflets(chrono) {
  const THREE = await import('/node_modules/.vite/deps/three.js');
  const g = window.__game,
    R = g.renderer,
    cam = g.camera;
  const m = g.ctx.scene.getObjectByName('reflets-des-quais'),
    mat = m.material;
  const geo = m.geometry,
    n = geo.instanceCount;
  const donnees = geo.attributes.foyer.data,
    limites = geo.attributes.intervalle;
  if (!window.sourcesBanc || !m.visible) throw Error('Reflets absents');
  const compact = donnees.array.slice(),
    bornes = limites.array.slice();
  const compter = () => {
    const bak = { fs: mat.fragmentShader, dt: mat.depthTest, parent: m.parent };
    const fond = R.getClearColor(new THREE.Color()),
      alpha = R.getClearAlpha(),
      prev = R.getRenderTarget();
    const W = 480,
      H = 270,
      rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType });
    try {
      mat.fragmentShader = 'void main(){gl_FragColor=vec4(1.,0.,0.,1.);}';
      mat.depthTest = false;
      mat.needsUpdate = true;
      const S = new THREE.Scene();
      S.add(m);
      R.setRenderTarget(rt);
      R.setClearColor(0, 0);
      R.clear();
      R.render(S, cam);
      const buf = new Float32Array(W * H * 4);
      R.readRenderTargetPixels(rt, 0, 0, W, H, buf);
      let sum = 0,
        max = 0;
      for (let i = 0; i < buf.length; i += 4) {
        sum += buf[i];
        max = Math.max(max, buf[i]);
      }
      return { instances: geo.instanceCount, fragmentsParPixel: sum / (W * H), max };
    } finally {
      R.setRenderTarget(prev);
      R.setClearColor(fond, alpha);
      rt.dispose();
      bak.parent.add(m);
      mat.fragmentShader = bak.fs;
      mat.depthTest = bak.dt;
      mat.needsUpdate = true;
    }
  };
  const apres = compter();
  apres.finesse = mat.uniforms.finesse.value;
  mat.uniforms.finesse.value = 1;
  donnees.array.set(window.sourcesBanc);
  geo.instanceCount = donnees.count;
  for (let i = 0; i < donnees.count; i++) limites.setXY(i, 0, 1);
  donnees.needsUpdate = limites.needsUpdate = true;
  const avant = compter();
  g.post.render();
  const photo = R.domElement.toDataURL('image/jpeg', 0.9).split(',')[1];
  donnees.array.set(compact);
  limites.array.set(bornes);
  donnees.needsUpdate = limites.needsUpdate = true;
  geo.instanceCount = n;
  mat.uniforms.finesse.value=apres.finesse;
  const passages = [];
  if (chrono) {
    const gl = R.getContext(),
      pixel = new Uint8Array(4);
    const image = () => {
      g.post.render();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    };
    const horloge = () => Performance.prototype.now.call(performance);
    image();
    for (const actif of [false, true, true, false, false, true]) {
      geo.instanceCount = actif ? n : 0;
      const t = horloge();
      let images = 0;
      do {
        image();
        images++;
      } while (horloge() - t < 10000);
      passages.push({ actif, images, ms: (horloge() - t) / images });
    }
  }
  return { photo, avant, apres, passages };
}

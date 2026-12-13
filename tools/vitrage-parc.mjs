// Même passe de comptage que pour les reflets : sans profondeur, une
// unité rouge par fragment de vitre. La cible flottante évite la saturation.
export async function compterVitrage() {
  const THREE = await import('/node_modules/.vite/deps/three.js');
  const g = window.__game,
    R = g.renderer,
    cam = g.camera;
  const vitre = g.ctx.scene.getObjectByName('Grandes serres')?.children.find((m) => m.userData.vitrageParc);
  if (!vitre) return 0;
  const W = 480,
    H = 270,
    rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType });
  const old = R.getRenderTarget(),
    fond = R.getClearColor(new THREE.Color()),
    alpha = R.getClearAlpha();
  const m = new THREE.ShaderMaterial({
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'void main(){gl_FragColor=vec4(1.,0.,0.,1.);}',
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
  });
  const S = new THREE.Scene();
  S.add(new THREE.Mesh(vitre.geometry, m));
  R.setRenderTarget(rt);
  R.setClearColor(0, 0);
  R.clear();
  R.render(S, cam);
  const buf = new Float32Array(W * H * 4);
  R.readRenderTargetPixels(rt, 0, 0, W, H, buf);
  R.setRenderTarget(old);
  R.setClearColor(fond, alpha);
  m.dispose();
  rt.dispose();
  let sum = 0;
  for (let i = 0; i < buf.length; i += 4) sum += buf[i];
  return sum / (W * H);
}

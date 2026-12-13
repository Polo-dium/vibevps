const THREE = await import('/node_modules/.vite/deps/three.js');
const g=window.__game, R=g.renderer, cam=g.camera;
const m=g.ctx.scene.getObjectByName('reflets-des-quais'); const mat=m.material;
const bak={fs:mat.fragmentShader, dt:mat.depthTest, parent:m.parent};
mat.fragmentShader='void main(){gl_FragColor=vec4(1.0,0.0,0.0,1.0);}'; mat.depthTest=false; mat.needsUpdate=true;
const W=480,H=270; const rt=new THREE.WebGLRenderTarget(W,H,{type:THREE.FloatType});
const S=new THREE.Scene(); S.add(m); m.visible=true; m.geometry.instanceCount=5855;
const prev=R.getRenderTarget(); R.setRenderTarget(rt); R.setClearColor(0,0); R.clear(); R.render(S,cam);
const buf=new Float32Array(W*H*4); R.readRenderTargetPixels(rt,0,0,W,H,buf); R.setRenderTarget(prev);
let sum=0,max=0,cov=0; for(let i=0;i<W*H;i++){const v=buf[i*4]; sum+=v; if(v>max)max=v; if(v>0)cov++;}
bak.parent.add(m); mat.fragmentShader=bak.fs; mat.depthTest=bak.dt; mat.needsUpdate=true;
return {fragmentsParPixel: +(sum/(W*H)).toFixed(2), max, couverture: +(cov/(W*H)).toFixed(3), cam:[Math.round(cam.position.x),Math.round(cam.position.y),Math.round(cam.position.z)]};

import * as T from 'three';

const V = T.Vector3;
const up = new V(0,1,0);

export function makeView(t) {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(78,1,.025,310);
  scene.background = new T.Color(0xbce0f4);
  scene.fog = new T.FogExp2(0xc9dce6,.012);
  scene.add(camera,new T.HemisphereLight(0xfffaff,0xaf907e,1.55));
  const sun = new T.DirectionalLight(0xffe6bc,2.1);
  sun.position.set(6,9,3);
  scene.add(sun);
  let seed = 919;
  const rand = () => (seed = seed*16807%2147483647)/2147483647;
  const road = !!t.index, w = t.width;
  const cube = new T.BoxGeometry(), crown = new T.DodecahedronGeometry(1,0);
  const batches = new Map(), dummy = new T.Object3D();
  function add(p,x,y,z,color,yaw=0,geo=cube) {
    if (!batches.has(geo)) batches.set(geo,[]);
    dummy.position.copy(p);
    dummy.rotation.set(0,yaw,0);
    dummy.scale.set(x,y,z);
    dummy.updateMatrix();
    batches.get(geo).push([dummy.matrix.clone(),new T.Color(color)]);
  }
  function at(s,x,y=0) {
    const {p,right} = t.frame(s);
    return p.addScaledVector(right,x).addScaledVector(up,y);
  }
  function yaw(s) {
    const {right} = t.frame(s);
    return Math.atan2(-right.z,right.x);
  }
  // Ruban continu, ornières, talus et rubalise. Les marches ont un nez
  // visible, les roues suivent leur enveloppe moyenne.
  const positions=[], colors=[];
  function quad(a,b,c,d,hex,shade) {
    const color = new T.Color(hex).multiplyScalar(shade);
    for (const v of [a,b,c,a,c,d]) {
      positions.push(v.x,v.y,v.z);
      colors.push(color.r,color.g,color.b);
    }
  }
  const verge = road ? 2 : 5;
  for (let s=-6;s<t.length+18;s+=.5) {
    // Limiter la remontée des talus à l'intérieur des épingles.
    const curve=Math.abs(t.turns[Math.max(0,Math.min(t.length,Math.floor(s)))]);
    const bank=road ? .12:Math.max(.15,1-curve*4);
    const dark = !road && s>65 && s<t.length-125;
    const light = Math.sin(s*.53)+.6*Math.cos(s*1.65)+.35*Math.sin(s*3.1);
    const shade = (.94+rand()*.1)*(dark ? .68+.23*light : 1);
    const ramp = t.jumps.some(([lip])=>s>=lip-6 && s<lip);
    const surface = road ? 0x555966 : ramp ? 0xd89551 : 0xb68255;
    const strip = (x,y,X,Y,color,light=shade) =>
      quad(at(s,x,y),at(s,X,Y),at(s+.5,X,Y),at(s+.5,x,y),color,light);
    strip(-.68,0,.68,0,surface);
    for (const side of [-1,1]) {
      const edge=side*w;
      strip(.68*side,0,1.04*side,-.025,road?surface:0x97633e);
      strip(1.04*side,-.025,edge,0,surface);
      strip(edge,0,side*(w+verge),bank,road?0xb7b2aa:0x678442);
      strip(side*(w+verge),bank,side*(w+verge+6),-5,0x597337);
      strip(edge,.49,edge,.60,Math.floor(s/2)%2 ? 0xff4426:0xfff5dc,1);
      if (s%4===0) add(at(s,edge,.39),.075,.85,.075,0x423930);
      if (road && s%6<3) strip(0,.01,.09,.01,0xfffaeb);
      if (!road && rand()<.28) add(at(s,side*(1.15+rand()),.025),.09,.05,.15,0x8e785e,rand()*3,crown);
    }
    if (t.stairs(s) || ramp) add(at(s,0,.015),2*w,.09,.46,t.stairs(s)?0xb3a38e:0x955526,yaw(s));
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  scene.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})));

  const trunks=[];
  // Écarter les arbres et façades des lacets voisins.
  const line = Array.from({length:t.length+1},(_,i)=>t.frame(i).p);
  const near = (p,r) => line.some(q=>Math.abs(p.y-q.y)<19 && (p.x-q.x)**2+(p.z-q.z)**2<r*r);
  for (let s=0;s<t.length+12;s+=road?10:2.5) {
    for (const side of [-1,1]) {
      const woods = s>60 && s<t.length-190;
      const p=at(s,side*(w+(road?6:woods?1+rand()*5:5+rand()*8)));
      if (near(p,w+(road?5.4:.7))) continue;
      if (road) {
        const h=10+Math.floor(rand()*5)*3, angle=yaw(s);
        add(p.clone().addScaledVector(up,h/2-2),7,h+4,10,[0xdca171,0xedd4a7,0xcd7962][Math.floor(rand()*3)],angle);
        add(p.clone().addScaledVector(up,h),7.4,.65,10.3,0x984632,angle);
        for (let j=2;j<h;j+=3) for (const dz of [-3,0,3]) {
          const win=new V(-side*3.53,j,dz).applyAxisAngle(up,angle).add(p);
          add(win, .12,1.65,1.15,0x375058,angle);
        }
      } else {
        trunks.push(p);
        const h=5+rand()*6;
        add(p.clone().addScaledVector(up,h/2-1),.4,h+2,.45,0x57412a,rand());
        for (let j=0;j<3;j++) {
          const leaf=p.clone().add(new V(rand()*4-2,h+j-2,rand()*4-2));
          add(leaf,2.6,2.5,2.9,[0x315e3b,0x53853c,0x91a844][j],rand()*5,crown);
        }
      }
    }
  }
  // Lisière dense et spectateurs derrière la rubalise du sprint.
  if (!road) for (let s=0;s<t.length+12;s+=1.5) {
    for (const side of [-1,1]) {
      const bush=at(s,side*(w+4+rand()*2),.65);
      if (!near(bush,w+2.25)) {
        add(bush,1.9,1+rand()*1.7,2.1,rand()<.5?0x47692d:0x688a35,rand(),crown);
      }
      if (s<t.length-100 || rand()<.32) continue;
      const x=side*(w+.7+rand()*.45);
      const h=1.48+rand()*.36;
      const angle=yaw(s);
      add(at(s,x,.57),.33,.93,.29,0x28344a,angle);
      add(at(s,x,h-.39),.52,.72,.35,[0xc43828,0x2479bd,0xf5c52a,0xe9e9de][Math.floor(rand()*4)],angle);
      add(at(s,x,h+.13),.18,.23,.18,rand()<.5?0x975935:0xf2ba88,angle,crown);
    }
  }
  for (const {s,x} of t.gates) {
    for (const side of [-1,1]) {
      const pole=x+side*w*.44;
      add(at(s,pole,.91),.075,1.82,.075,0x132b32);
      add(at(s,pole+side*.19,1.45),.38,.69,.07,0xc3ff27,yaw(s));
    }
  }
  for (const s of [3,t.length]) {
    for (const side of [-1,1]) add(at(s,side*w,2),.36,4,.45,0x133142,yaw(s));
    add(at(s,0,4),2*w+.36,.84,.48,0x133142,yaw(s));
    for (let i=-8;i<8;i++) for(let j=0;j<2;j++)
      add(at(s,(i+.5)*w/8,3.54+j*.16),w/8,.16,.51,(i+j)%2?0xffffff:0x101010,yaw(s));
  }
  const mat = new T.MeshLambertMaterial();
  for (const [shape,items] of batches) {
    const mesh=new T.InstancedMesh(shape,mat,items.length);
    items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
    scene.add(mesh);
  }

  const bars=new T.Group();
  camera.add(bars);
  function tube(a,b,r,color) {
    const dir=b.clone().sub(a);
    const part=new T.Mesh(new T.CylinderGeometry(r,r,dir.length(),10),new T.MeshStandardMaterial({color}));
    part.position.lerpVectors(a,b,.5);
    part.quaternion.setFromUnitVectors(up,dir.normalize());
    bars.add(part);
  }
  tube(new V(0,-.55,.12),new V(),.045,0xe7391d);
  tube(new V(0,0,.12),new V(),.035,0x242633);
  const wheel = new T.Mesh(new T.TorusGeometry(.35,.035,8,56),mat.clone());
  wheel.material.color.setHex(0x17181c);
  wheel.rotation.y=Math.PI/2;
  wheel.position.set(0,-.59,-.34);
  bars.add(wheel);
  for (const side of [-1,1]) {
    const grip=new V(side*.34,.04,.05);
    tube(new V(),new V(side*.14,.04,0),.017,0x272d37);
    tube(new V(side*.14,.04,0),grip,.016,0x262a30);
    tube(new V(side*.22,.04,.02),new V(side*.39,.04,.06),.022,0x11151e);
    tube(new V(side*.22,.04,0),new V(side*.33,.018,-.028),.008,0xb7b7b7);
    tube(new V(side*.05,-.08,0),new V(side*.05,-.59,-.34),.023,0xc88423);
    tube(new V(side*.55,-.26,.37),grip,.055,0x14648c);
    tube(new V(side*.375,.002,.11),grip,.058,0xffb923);
    for(let i=0;i<4;i++) tube(new V(side*(.295+i*.024),.075,.052),
      new V(side*(.295+i*.024),.037,.002),.014,0x212633);
    const wire=new T.CatmullRomCurve3([new V(side*.22,.04,0),new V(side*.12,.02,-.16),new V(-side*.04,-.24,-.19)]);
    bars.add(new T.Mesh(new T.TubeGeometry(wire,12,.004,5),wheel.material));
  }
  function draw(renderer,b) {
    const canvas=renderer.domElement;
    camera.aspect=canvas.clientWidth/canvas.clientHeight;
    camera.fov=Math.max(77,Math.min(104,77/camera.aspect))+b.v*.32;
    camera.updateProjectionMatrix();
    const {p,right}=t.frame(b.s);
    camera.position.copy(p).addScaledVector(right,b.x);
    const shake=t.stairs(b.s) ? .025*Math.sin(b.s*12):0;
    camera.position.y=b.y+1.53-b.shock*.15+shake;
    const target=at(b.s+4,b.x*.78);
    const pitch=(t.terrain(b.s+4)-t.terrain(b.s-2))/6;
    target.y=camera.position.y-.75+3.4*pitch+Math.min(.7,(target.y-b.y-pitch*4)*.48);
    camera.lookAt(target);
    camera.rotateZ(-.14*b.vx/4-.17*T.MathUtils.clamp(t.turns[Math.round(b.s)]*b.v,-1,1));
    bars.position.set(0,-.37+b.shock*.04,-.66);
    bars.rotation.y=-b.vx*.052-(b.whip||0)*.35;
    bars.rotation.z=(b.whip||0)*.48;
    renderer.render(scene,camera);
  }
  function dispose() {
    const resources=new Set();
    scene.traverse(o=>{
      if(o.isInstancedMesh) o.dispose();
      if(o.geometry) resources.add(o.geometry);
      if(o.material) resources.add(o.material);
    });
    resources.forEach(o=>o.dispose());
  }
  function clearance(b) {
    const p=at(b.s,b.x);
    let d2=Infinity;
    for (const tree of trunks) {
      if (Math.abs(tree.y-p.y)>4) continue;
      d2=Math.min(d2,(p.x-tree.x)**2+(p.z-tree.z)**2);
    }
    // Demi-guidon (39 cm) et demi-diagonale du tronc (30 cm).
    return Math.sqrt(d2)-.69;
  }
  return {draw,dispose,clearance};
}

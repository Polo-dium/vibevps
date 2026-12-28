import { clock, TIME_ID, DRIFT_ID, LIMIT_MS, scoreText } from '../../../shared/choulans.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Axe montant de lyon-osm.json (© contributeurs OpenStreetMap, ODbL).
// Coordonnées métriques, indépendantes de l'ordre des ways dans le fichier.
// Départ lancé au milieu du tablier, arrivée au carrefour de Trion.
export const choulans = {
  id: 'choulans', name: 'La Choulans',
  splits: [23, 52],
  points: [
    [-738,715], [-789.2,691.2], [-797.2,682.6], [-809.8,677.6], [-824.2,669],
    [-834.8,661.6], [-851.8,647.6], [-868.4,629.4], [-875.2,617.6], [-879,606],
    [-879.8,592.4], [-878.4,580.4], [-878.6,568], [-884,554], [-893.2,544.8],
    [-907,539.2], [-922,540], [-934,546.2], [-954,566.6], [-968.4,582],
    [-980.2,589.2], [-993,588.8], [-1002.8,581.6], [-1007.2,569.6], [-1000.4,494.4],
    [-999.2,481.6], [-998.8,466.4], [-1000,447], [-1006.4,427.8], [-1014.2,412],
    [-1023.2,394.2], [-1031.2,382.4], [-1040.6,374.6], [-1053,369.8], [-1067.2,368.6],
    [-1079.2,370.8], [-1091,376.8], [-1158.6,456], [-1166.2,466.8], [-1170.6,479.6],
    [-1170.8,492.8], [-1166.2,507.8], [-1155.8,536.4], [-1151.8,555.8], [-1149.2,579.6],
    [-1148.6,600.6], [-1149.6,612.6], [-1153.2,625.4], [-1161.4,638.2], [-1171.6,644.6],
    [-1189.2,646], [-1203,640.6], [-1215.4,631.2], [-1224,582], [-1228.4,551.4],
    [-1230.2,538.8], [-1233.2,517.4], [-1233.6,505.2], [-1231.6,474.8], [-1230.2,448.2],
    [-1227,406], [-1223.2,333], [-1219.2,316.4], [-1212.8,299.4], [-1214.6,286],
    [-1244.6,246.2], [-1252.2,234.4], [-1261.6,220.8], [-1286.4,187.8], [-1294.2,177.6],
    [-1315.8,149.2], [-1328.2,133], [-1339.2,119], [-1350.6,104.2], [-1399.4,41.4],
    [-1407.8,31.2], [-1445.6,-17.2], [-1452,-28.6], [-1457.4,-43.2]],
};

export function gatesFor(course, ground) {
  let distance = 0;
  const { points } = course;
  return points.map(([x,z],i) => {
    const [ax,az] = points[Math.max(0,i-1)];
    const [bx,bz] = points[Math.min(points.length-1,i+1)];
    const len = Math.hypot(bx-ax,bz-az);
    distance += Math.hypot(x-ax,z-az);
    return { x, z, y: ground(x,z), dx:(bx-ax)/len, dz:(bz-az)/len, distance };
  });
}

// Intersection du déplacement avec la porte orientée, même à grande vitesse.
// Le contrôle vertical écarte notamment les voies du tunnel sous la montée.
export function crossing(g,a,b) {
  const side = p => (p.x-g.x)*g.dx+(p.z-g.z)*g.dz;
  const u=side(a), v=side(b);
  if (u>=0 || v<0) return null;
  const f=-u/(v-u);
  const x=a.x+(b.x-a.x)*f-g.x, z=a.z+(b.z-a.z)*f-g.z;
  if (Math.abs(x*g.dz-z*g.dx)>7.5 || Math.abs(a.y+(b.y-a.y)*f-g.y)>5) return null;
  return a.time+(b.time-a.time)*f;
}

export function timerFor(gates) {
  let last=null, car=null, next=0, start=0, passed=0;
  function reset() { last=car=null; next=0; }
  function tick(vehicle,p,time) {
    const current={ x:p.x, y:p.y, z:p.z, time };
    const previous=last;
    const valid=vehicle && !vehicle.bike && !vehicle.moto && !vehicle.plane && !vehicle.remoteControl;
    const abort = next && (!valid || vehicle!==car || time-start>LIMIT_MS ||
      time-passed>30000 || Math.hypot(p.x-gates[next].x,p.z-gates[next].z)>180);
    if (!valid || car!==vehicle || !previous || abort) {
      reset();
      if (valid) { car=vehicle; last=current; }
      return abort ? 'abort' : null;
    }
    last=current;
    if (Math.hypot(current.x-previous.x,current.z-previous.z)>30) {
      const active=next>0;
      reset();
      return active ? 'abort' : null;
    }
    let event=null;
    while (next<gates.length) {
      const at=crossing(gates[next],previous,current);
      if (at===null) break;
      if (!next) start=at;
      passed=at;
      next++;
      event=next===1?'start':'pass';
    }
    if (next===gates.length) {
      reset();
      return 'finish';
    }
    return event;
  }
  return { tick, get next(){return next;}, elapsed:now=>now-start, split:()=>Math.round(passed-start) };
}

// Chaque mètre ne rapporte qu'une fois. L'angle et les enchaînements
// comptent plus que la vitesse. Les demi-tours ne paient pas.
export function driftRun() {
  let high=0, chain=0, idle=0, points=0, mult=1;
  function update(a,b,p,v,dt) {
    const length=b.distance-a.distance;
    const dx=(b.x-a.x)/length, dz=(b.z-a.z)/length;
    const x=p.x-a.x, z=p.z-a.z;
    const d=a.distance+Math.max(0,Math.min(length,x*dx+z*dz));
    const gain=Math.max(0,d-high);
    high=Math.max(high,d);
    const angle=Math.abs(v.slip ?? 0);
    const impact=(v.lastImpact ?? 0)>6;
    if (v.drifting && v.speed>4 && angle>0.14 && gain>0 &&
        Math.abs(x*dz-z*dx)<8 && !impact) {
      idle=0;
      chain+=gain;
      mult=Math.min(4,1+Math.floor(chain/28));
      points+=gain*Math.min(.87,angle)*14*mult;
    } else {
      idle+=dt;
      if (impact || idle>.95) { chain=0; mult=1; }
    }
  }
  return { update, get score(){return Math.round(points);}, get mult(){return mult;} };
}

export function installHillClimb(ctx, { vehicle, hidden, notify, audio, confetti, onScore }, course=choulans) {
  const gates=gatesFor(course,(x,z)=>ctx.terrainHeight(x,z));
  const first=gates[0], finish=gates.at(-1), timer=timerFor(gates);
  ctx.pois.push({id:course.id,nom:course.name+' · Départ',emoji:'🏁',x:first.x,z:first.z});
  (ctx.courses??={}).choulans={x:first.x,z:first.z,dx:first.dx,dz:first.dz}; // borne « Voiture » (departs.js)
  const key='lyon_hill_v1_'+course.id;
  let best=null, splits=[], delta='', until=0;
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if (saved?.ms>0 && Array.isArray(saved.splits)) best=saved;
  } catch { /* stockage facultatif */ }

  // (28/12/2026, Polo : « les drapeaux tout le long, ça fait trop arcade ») plus rien de planté sur la route :
  // un portique de course en treillis au départ et à l'arrivée, et trois chevrons peints au sol pour la suite du tracé.
  function portique(titre) {
    const group=new T.Group(), alu=[]; Object.assign(group.userData,{repereJeu:true,noCull:true}); group.visible=false;
    const tube=(a,b,r)=>{ const v=new T.Vector3().subVectors(b,a), g=new T.CylinderGeometry(r,r,v.length(),6,1); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize())); const m=a.clone().add(b).multiplyScalar(.5); g.translate(m.x,m.y,m.z); alu.push(g); };
    const P=(x,y,z)=>new T.Vector3(x,y,z), c=.17;
    for(const s of [-1,1]) { const X=s*6.3;
      for(const [a,b] of [[-c,-c],[c,-c],[-c,c],[c,c]]) tube(P(X+a,-.6,b),P(X+a,5.9,b),.024);
      for(let y=0,k=0;y<5.6;y+=.5,k++) { const f=k%2?1:-1; tube(P(X-c*f,y,-c),P(X+c*f,y+.5,-c),.012); tube(P(X-c*f,y,c),P(X+c*f,y+.5,c),.012); tube(P(X-c,y,-c*f),P(X-c,y+.5,c*f),.012); tube(P(X+c,y,-c*f),P(X+c,y+.5,c*f),.012); } }
    for(const y of [4.75,5.85]) for(const z of [-c,c]) tube(P(-6.3,y,z),P(6.3,y,z),.024);
    for(let x=-6.3,k=0;x<6.2;x+=.55,k++) { const f=k%2; for(const z of [-c,c]) tube(P(x,f?4.75:5.85,z),P(x+.55,f?5.85:4.75,z),.012); }
    const g=mergeGeometries(alu.map(a=>a.toNonIndexed())); group.add(new T.Mesh(g,new T.MeshLambertMaterial({color:0xaab0b5})));
    const canvas=document.createElement('canvas'); canvas.width=1024; canvas.height=112; const q=canvas.getContext('2d');
    q.fillStyle='#f3efe6'; q.fillRect(0,0,1024,112); q.fillStyle='#8d1f24'; q.fillRect(0,0,1024,8); q.fillRect(0,104,1024,8);
    q.fillStyle='#1d2730'; q.textAlign='center'; q.textBaseline='middle'; q.font='800 58px "Arial Narrow", system-ui, sans-serif'; q.fillText(titre,512,58);
    const map=new T.CanvasTexture(canvas); map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
    for(const s of [1,-1]) { const m=new T.Mesh(new T.PlaneGeometry(9.6,1.05),new T.MeshLambertMaterial({map})); m.position.set(0,5.3,s*(c+.05)); if(s<0) m.rotation.y=Math.PI; group.add(m); }
    ctx.scene.add(group); return group;
  }
  function chevronAuSol() {
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=128; const q=canvas.getContext('2d'); q.fillStyle='#f4f1e6'; q.beginPath(); for(const [x,y] of [[14,96],[64,30],[114,96],[114,122],[64,58],[14,122]]) q.lineTo(x,y); q.fill();
    q.globalCompositeOperation='destination-out'; for(let k=0;k<900;k++) { q.globalAlpha=.5; q.fillRect((k*37)%128,(k*61+(k>>3))%128,1.5,1.5); } // (peinture usée)
    const map=new T.CanvasTexture(canvas); map.colorSpace=T.SRGBColorSpace;
    const group=new T.Group(), m=new T.Mesh(new T.PlaneGeometry(2.3,2.6).rotateX(-Math.PI/2),new T.MeshLambertMaterial({map,transparent:true,opacity:.8,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));
    m.position.y=.1; group.add(m); Object.assign(group.userData,{repereJeu:true,noCull:true}); m.userData.noShadow=true; group.visible=false; ctx.scene.add(group); return group;
  }
  const _pente=new T.Matrix4(), _x=new T.Vector3(), _y=new T.Vector3(), _z=new T.Vector3();
  function place(group,g,couche=false) {
    group.visible=!!g;
    if (!g) return;
    const y=ctx.terrainHeight(g.x,g.z); group.position.set(g.x,y,g.z);
    if (!couche) { group.rotation.y=Math.atan2(-g.dx,-g.dz); return; }
    // couché sur la pente
    const h=(a,b)=>ctx.terrainHeight(g.x+g.dx*a-g.dz*b,g.z+g.dz*a+g.dx*b);
    _z.set(-g.dx,-(h(1.3,0)-h(-1.3,0))/2.6,-g.dz).normalize(); _x.set(-g.dz,(h(0,1)-h(0,-1))/2,g.dx).normalize(); _y.crossVectors(_z,_x).normalize(); _x.crossVectors(_y,_z);
    group.quaternion.setFromRotationMatrix(_pente.makeBasis(_x,_y,_z));
  }
  const startArch=portique('LA CHOULANS  —  DÉPART'), endArch=portique('LA CHOULANS  —  TRION');
  const guides=[chevronAuSol(),chevronAuSol(),chevronAuSol()];
  const hud=document.createElement('div');
  hud.style.cssText='position:fixed;top:10%;left:50%;transform:translateX(-50%);z-index:15;pointer-events:none;background:#102234ed;color:white;border-bottom:3px solid #ffae29;border-radius:8px;padding:8px 14px;text-align:center;font:700 14px system-ui;font-variant-numeric:tabular-nums;white-space:pre-line;width:max-content;max-width:92vw';
  hud.hidden=true;
  document.body.append(hud);
  const choice=document.createElement('button');
  choice.style.cssText=hud.style.cssText+';pointer-events:auto;cursor:pointer;touch-action:manipulation;min-height:48px;';
  choice.hidden=true;
  document.body.append(choice);
  let drift=false, run=null, activeCar=null;
  function select() {
    if (choice.hidden || timer.next) return;
    drift=!drift;
    choice.textContent=title();
  }
  function title() {
    return course.name+' · '+(drift?'DRIFT':'CHRONO')+'\nK ou toucher pour changer';
  }
  choice.onclick=select;
  window.addEventListener('keydown',e=>{
    if (!e.repeat && e.code==='KeyK' && !e.target?.matches?.('input,textarea,[contenteditable]')) select();
  });
  const missedGate=(g,p)=>(p.x-g.x)*g.dx+(p.z-g.z)*g.dz>1;
  let shown=-1, reel=null;
  
  ctx.updatables.push((dt)=>{
    const now=performance.now(), p=ctx.playerPos(), off=hidden();
    const near=Math.hypot(p.x-first.x,p.z-first.z);
    if (!timer.next && near>200 && shown===0 && !startArch.visible) return;
    const v=off?null:vehicle();
    const prev=timer.next;
    const event=timer.tick(v,p,now);
    const showChoice=!timer.next && v && !v.bike && !v.moto && !v.plane && !v.remoteControl &&
      near<130 && (p.x-first.x)*first.dx+(p.z-first.z)*first.dz<0;
    choice.hidden=!showChoice;
    if (showChoice && choice.textContent!==title()) choice.textContent=title();
    if (run && prev && event!=='abort') run.update(gates[prev-1],gates[prev],p,v,dt);
    if ((event==='abort' || event==='finish') && activeCar) {
      activeCar.hillDrift=false;
      activeCar=null;
    }
    const n=timer.next;
    ctx.choulansEnCours=n>0; // le trafic des rues transversales s'arrête (traffic.js)
    place(startArch,!off && near<180 ? first : null);
    if (shown!==n) {
      shown=n;
      place(endArch,n && n>=gates.length-6 ? finish : null);
      guides.forEach((m,i)=>place(m,n && n+i<gates.length-1 ? gates[n+i] : null,true));
      hud.hidden=!n;
    }
    if (event==='abort') { reel?.abort(); reel=null; }
    if (event==='abort' && !off) notify(course.name+' · Course abandonnée');
    if (event==='start') {
      splits=[]; until=0;
      activeCar=v;
      activeCar.hillDrift=drift;
      run=drift ? driftRun() : null;
      reel=ctx.clips?.highlights?.begin(course.name+(drift?' · Drift':' · Chrono'));
      audio?.reward?.();
    }
    if (!run && event==='pass' && course.splits.includes(n-1)) {
      const ms=timer.split(), ref=best?.splits[splits.length];
      splits.push(ms);
      delta='Inter '+splits.length+' · '+clock(ms)+(ref!=null?'   '+(ms>ref?'+':'')+((ms-ref)/1000).toFixed(2)+' s':'');
      until=now+3500;
    }
    if (event==='finish') {
      const ms=timer.split();
      if (run) {
        const score=run.score;
        const driftKey=key+'_drift';
        let record=false;
        try {
          record=score>Number(localStorage.getItem(driftKey) || 0);
          if (record) localStorage.setItem(driftKey,String(score));
        } catch { /* stockage facultatif */ }
        notify('🏁 '+course.name+' · Drift · '+scoreText(DRIFT_ID,score)+(record?' · Record personnel !':''));
        reel?.finish(scoreText(DRIFT_ID,score),record);
        onScore(DRIFT_ID,score);
        run=null;
      } else {
        const record=!best || ms<best.ms;
        if (record) {
          best={ms,splits};
          try { localStorage.setItem(key,JSON.stringify(best)); } catch {}
        }
        notify('🏁 '+course.name+' · '+clock(ms)+(record?' · Record personnel !':' · Record '+clock(best.ms)));
        reel?.finish(clock(ms),record);
        onScore(TIME_ID,LIMIT_MS-ms);
      }
      reel=null;
      confetti(35);
      audio?.reward?.();
    }
    if (!n) return;
    const g=gates[n], dist=Math.hypot(g.x-p.x,g.z-p.z);
    const ahead=gates[Math.min(n+2,gates.length-1)];
    const turn=g.dx*ahead.dz-g.dz*ahead.dx;
    if (reel && (v.lastImpact||0)<3 && v.speed>8 && !missedGate(g,p)) {
      const kmh=Math.round(3.6*Math.hypot(v.vx||0,v.vz||0));
      if (run && v.drifting && Math.abs(v.slip)>.2)
        reel.mark(80+run.mult*12+Math.abs(v.slip)*30,'Drift ×'+run.mult+' · '+kmh+' km/h');
      else if (event==='pass' && Math.abs(turn)>.3) reel.mark(kmh*.3+Math.abs(turn)*20,'Lacet · '+kmh+' km/h');
    }
    const arrow=turn>.33?'↱ Droite':turn<-.33?'↰ Gauche':'↑';
    const remaining=Math.round(finish.distance-g.distance+dist);
    const missed=missedGate(g,p);
    const line=missed ? '↶ Reviens avant la porte · '+Math.round(dist)+' m'
      : now<until ? delta : arrow+'   ·   '+remaining+' m avant Trion';
    const value=run ? 'Drift ×'+run.mult+' · '+scoreText(DRIFT_ID,run.score) : clock(Math.floor(timer.elapsed(now)));
    hud.textContent=course.name+'   '+value+'\n'+line;
  });
}

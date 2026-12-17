import { stepCar } from '../client/src/player/carPhysics.js';
import { scoreText, TIME_ID, DRIFT_ID, LIMIT_MS } from '../shared/choulans.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { driftRun, choulans, gatesFor, timerFor, crossing } from '../client/src/world/choulans.js';

const gates=gatesFor(choulans,()=>4);
const car={};
function offset(g,d,time=0) {
  return {x:g.x+d*g.dx, y:g.y, z:g.z+d*g.dz, time};
}
function pass(timer,vehicle,i,time) {
  timer.tick(vehicle,offset(gates[i],-1),time-50);
  return timer.tick(vehicle,offset(gates[i],1),time+50);
}

test('Pont Kitchener → Trion, même chrono à 30 et 120 Hz',()=>{
  const length=gates.at(-1).distance;
  assert.ok(length>1750 && length<1780);
  for(const hz of [30,120]) {
    const timer=timerFor(gates);
    let last=offset(gates[0],-5), time=0;
    const events=[];
    for(const g of [...gates,offset(gates.at(-1),5)]) {
      const dx=g.x-last.x, dz=g.z-last.z;
      const duration=Math.hypot(dx,dz)*50;
      const count=Math.ceil(duration*hz/1000);
      for(let i=1;i<=count;i++) {
        const f=i/count;
        const event=timer.tick(car,{x:last.x+dx*f,z:last.z+dz*f,y:4},time+duration*f);
        if(event) events.push(event);
      }
      time+=duration;
      last=g;
    }
    assert.equal(events[0],'start');
    assert.equal(events.at(-1),'finish');
    assert.equal(events.length,gates.length);
    assert.equal(timer.split(),Math.round(length*50));
    assert.equal(timer.next,0);
  }
});
test('Sens de montée, hauteur, bord de chaussée et interpolation',()=>{
  const g=gates[0], a=offset(g,-5,1000), b=offset(g,15,2000);
  assert.ok(Math.abs(crossing(g,a,b)-1250)<1e-8);
  assert.equal(crossing(g,b,a),null);
  for (const shift of [p=>({...p,y:-10}),p=>({...p,z:p.z+20})])
    assert.equal(crossing(g,shift(a),shift(b)),null);
});
test('Pas de départ à pied, en avion ni à vélo',()=>{
  for (const v of [null,{plane:true},{bike:true},{remoteControl:true}])
    assert.equal(pass(timerFor(gates),v,0,500),null);
});
test('Changement de véhicule, abandon, téléportation et délai',()=>{
  for (const [v,p,t] of [[{},gates[0],600],[null,gates[0],600],[car,gates[4],600],[car,gates[0],32000]]) {
    const timer=timerFor(gates);
    assert.equal(pass(timer,car,0,500),'start');
    assert.equal(timer.tick(v,p,t),'abort');
    assert.equal(timer.next,0);
  }
});

test('Deux classements : temps croissants et points décroissants',()=>{
  const fastest=Math.max(LIMIT_MS-90456,LIMIT_MS-88432);
  assert.equal(scoreText(TIME_ID,fastest),'1′28.432″');
  assert.equal(scoreText(DRIFT_ID,567),'567 pts');
  assert.equal(scoreText('snake',567),'567');
});

test('Les mètres parcourus à répétition et les chocs ne rapportent rien',()=>{
  const run=driftRun(), v={speed:16,slip:.5,drifting:true};
  const move=x=>run.update(gates[0],gates[1],offset(gates[0],x),v,.05);
  for(let i=1;i<=35;i++) move(i);
  const pts=run.score;
  assert.ok(pts>0 && run.mult===2);
  for(let i=10;i<=35;i++) move(i);
  assert.equal(run.score,pts);
  v.lastImpact=9;
  move(36);
  assert.equal(run.mult,1);
  assert.equal(run.score,pts);
  v.lastImpact=0;
  v.drifting=false;
  move(42);
  assert.equal(run.score,pts);
});

test('Drift assisté : glisse ralentie, changement de côté, puis reprise d’adhérence',()=>{
  for (const hz of [30,60,120]) {
    const v={heading:0,speed:30,hillDrift:true};
    const drive=(seconds,steer)=>{
      for(let i=0;i<hz*seconds;i++) stepCar(v,1/hz,{fwd:1,steer});
    };
    drive(1.5,.75);
    assert.ok(v.drifting && v.slip<-.25 && Math.hypot(v.vx,v.vz)<20);
    drive(1.5,-.75);
    assert.ok(v.drifting && v.slip>.25);
    drive(1.5,0);
    assert.ok(!v.drifting && Math.abs(v.slip)<.08);
  }
});

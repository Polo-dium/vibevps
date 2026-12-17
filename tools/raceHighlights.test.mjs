import {test} from 'node:test';
import assert from 'node:assert/strict';
import {raceHighlights,captureProfile} from '../client/src/raceHighlights.js';

function setup(t,enabled=true) {
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const cuts=[], builds=[];
  const h=raceHighlights({
    enabled:()=>enabled,toast:()=>{},changed:()=>{},
    cut:(start,end)=>{ cuts.push([start,end]); return ()=>{ builds.push(end); return new Blob(['video']); }; },
  });
  return { h,cuts,builds,at:x=>{now=x;h.tick(now);} };
}

test('Conserve le meilleur extrait même après expiration du tampon',t=>{
  const {h,cuts,at}=setup(t);
  const run=h.begin('Sarra');
  at(10000);run.mark(40,'virage');
  at(10600);run.mark(90,'whip');
  at(12000);run.mark(20,'virage');
  at(13200);
  assert.deepEqual(cuts,[[5800,12800]]);
  at(120000);
  const clip=run.finish('2 min',true);
  assert.equal(clip.label,'whip');
  assert.match(clip.text,/record/);
  assert.equal(cuts.length,1);
  assert.equal(h.active,false);
});

test('Coupe à la ligne et respecte le début de la course',t=>{
  const {h,cuts,at}=setup(t);
  at(8000);
  const run=h.begin('La Choulans');
  at(9000);run.mark(10,'drift');
  at(10000);run.finish('200 pts');
  assert.deepEqual(cuts,[[8000,10000]]);
});

test('Pas de clip après abandon, désactivation ou changement de course',t=>{
  const {h,at}=setup(t);
  const old=h.begin('Ancienne');
  const current=h.begin('Actuelle');
  old.abort();
  assert.ok(h.active);
  current.mark(5,'test');current.abort();at(9000);
  assert.equal(old.finish('test'),null);
  assert.equal(current.finish('test'),null);
  assert.equal(h.recent.length,0);
});

test('Trois vidéos de session au maximum et arrivée par défaut',t=>{
  const {h,at}=setup(t);
  for(let i=1;i<=5;i++) {
    const run=h.begin('Course '+i);
    at(i*12000);run.finish('test');
  }
  assert.equal(h.recent.length,3);
  assert.equal(h.recent.at(-1).title,'Course 3 · test');
  assert.equal(h.recent[0].label,'Franchissement de la ligne');
});

test('Mode inactif',t=>assert.equal(setup(t,false).h.begin('Sarra'),null));

test('Trois actions successives ne produisent qu’un MP4 à l’arrivée',t=>{
  const {h,at,builds}=setup(t);
  const run=h.begin('La Choulans');
  for (const i of [1,2,3]) {
    at(10000*i);
    run.mark(i,'Drift '+i);
    at(10000*i+3000);
    assert.equal(builds.length,0);
  }
  assert.equal(run.finish('300 pts').label,'Drift 3');
  assert.deepEqual(builds,[32200]);
});

test('Budget de pixels : bas, tactile moyen et qualité élevée',()=>{
  const pixels=p=>p.w*p.h*p.fps;
  const ref=960*540*30;
  assert.ok(pixels(captureProfile('bas',true))<ref*.3);
  assert.ok(pixels(captureProfile('moyen',true))<ref*.52);
  assert.equal(pixels(captureProfile('moyen',false)),ref);
  assert.equal(pixels(captureProfile('eleve',true)),ref);
  assert.equal(pixels(captureProfile('eleve',false)),1280*720*30);
});

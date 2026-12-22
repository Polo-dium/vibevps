import test from 'node:test';
import assert from 'node:assert/strict';
import { createGpsProgress, activityCategory, listActivities, mapSize } from '../client/src/ui/phoneGps.js';
const fake = () => { const m=new Map(); return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}; };
test('déblocage au dixième itinéraire distinct, pas avant', () => {
  const s=fake(), p=createGpsProgress(s,()=>1);
  assert.equal(p.setGlasses(true), false);
  for(let i=0;i<9;i++) assert.equal(p.record('p'+i),false);
  assert.equal(p.record('p0'),false); assert.equal(p.record(undefined),false);
  assert.equal(p.snapshot().count,9); assert.equal(p.record('p9'),true);
  assert.equal(p.record('p10'),false); assert.equal(p.setGlasses(true),true);
  assert.deepEqual(createGpsProgress(s,()=>1).snapshot(),{count:10,unlocked:true,glasses:true});
  assert.equal(p.setGlasses(false),false);
});
test('séparation des comptes et stockage indisponible', () => {
  let id=1; const p=createGpsProgress(fake(),()=>id); p.record('x');
  id=2; assert.equal(p.snapshot().count,0); id=1; assert.equal(p.snapshot().count,1);
  const bad=createGpsProgress({getItem(){throw Error()},setItem(){throw Error()}},()=>1);
  bad.record('x'); assert.equal(bad.snapshot().count,1);
});
test('activités publiques seulement', () => {
  assert.equal(activityCategory({id:'grand-prix'}),'Courses');
  assert.equal(activityCategory({id:'peche'}),'Loisirs');
  assert.equal(activityCategory({id:'cafe-1'}),'Sorties');
  assert.equal(activityCategory({id:'aeroport'}),'Mobilité');
  assert.equal(activityCategory({id:'jetpack:0,5'}),null);
  assert.equal(activityCategory({id:'secret-coco'}),null);
});
test('lieux du même nom : seulement le plus proche, triés par distance', () => {
  const pois=[{id:'velov-1',nom:'Station',x:900,z:0},{id:'velov-2',nom:'Station',x:50,z:0},{id:'roue',nom:'Roue',x:300,z:0},{id:'embarcadere',nom:'Pédalos',x:100,z:0},{id:'crypte',nom:'Crypte',x:1,z:0},{id:'sucre',nom:'Le Sucre',x:NaN,z:0}];
  const g=listActivities(pois,{x:0,z:0});
  assert.deepEqual([...g].map(([c,l])=>[c,l.map(q=>q.id)]),[['Loisirs',['embarcadere','roue']],['Mobilité',['velov-2']]]);
  assert.equal(listActivities(pois,null).size,2);
});
test('taille de la carte : plein écran d’abord, puis le dernier choix', () => {
  const s=fake(); assert.equal(mapSize(s).get(),false);
  mapSize(s).set(true); assert.equal(mapSize(s).get(),true); mapSize(s).set(false); assert.equal(mapSize(s).get(),false);
  const bad=mapSize({getItem(){throw Error()},setItem(){throw Error()}}); bad.set(true); assert.equal(bad.get(),false);
});

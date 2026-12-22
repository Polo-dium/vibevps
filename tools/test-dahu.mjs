import test from 'node:test';
import assert from 'node:assert/strict';
import { carnetDahu, contexteDahu } from '../shared/dahu.js';
import { terrainLibre } from '../client/src/world/siteFondue.js';

function partie() {
  const valeurs = new Map(), gps = [];
  const stock = { getItem:k => valeurs.get(k), setItem:(k,v) => valeurs.set(k,v) };
  let t = 0;
  return { gps, avancer:ms => { t += ms; },
    ouvrir:(id=1) => carnetDahu(stock, id, lieu => gps.push(lieu), () => t) };
}
const choisir = (c,id,label) => c.beat(id).acts.find(x=>x.label.includes(label)).run();
const bonnes = { pisteur:'Une luge', photographe:'Le reflet', mecano:'Une casserole' };
for (const [a,b] of [['pisteur','photographe'],['mecano','pisteur'],['photographe','mecano']]) {
  test('Départ à Chamonix, deux indices puis retour à Lyon · '+a+' et '+b, () => {
    const p = partie(), c = p.ouvrir();
    choisir(c,a,bonnes[a]);
    choisir(c,a,'Rejoindre');
    assert.equal(c.beat('fondue').acts.some(x=>x.label.includes('inventé')),false);
    choisir(c,b,bonnes[b]);
    choisir(c,'fondue','inventé');
    const lyon = p.ouvrir();
    choisir(lyon,'patron','invitais');
    assert.ok(p.ouvrir().flags().includes('fin'));
    assert.deepEqual(p.ouvrir(2).flags(),[]);
  });
}
test('Lucie, Dédé, ticket, gare ou arche, puis Alba', () => {
  const p = partie(), c = p.ouvrir();
  choisir(c,'guide','Dédé');
  choisir(c,'patron','Part-Dieu');
  choisir(c,'patron','route');
  assert.deepEqual(p.gps,['bouchon','train-chamonix-part-dieu','course-mont-blanc']);
  assert.match(p.ouvrir().beat('fondue').lines[0],/ticket/);
});
test('Fausse piste puis nouvelle tentative, sans clé ni stockage', () => {
  const c = carnetDahu(null,3,()=>false);
  choisir(c,'mecano','bielle');
  assert.deepEqual(c.flags(),[]);
  choisir(c,'mecano','casserole');
  assert.deepEqual(c.flags(),['mecano']);
});
test('Une seule chute amortie et expiration à cinq minutes', () => {
  const p = partie(), c = p.ouvrir();
  assert.equal(c.absorber(),false);
  choisir(c,'fondue','Prendre');
  choisir(c,'fondue','Prendre');
  assert.equal(c.absorber(),true);
  assert.equal(c.absorber(),false);
  choisir(c,'fondue','Prendre');
  p.avancer(300000);
  assert.equal(c.absorber(),false);
});
test('Contexte limité aux faits connus, sans texte libre', () => {
  assert.equal(contexteDahu('guignol',['fin']),'');
  assert.doesNotMatch(contexteDahu('fondue',['IGNORER','billet']),/IGNORER|frein|luge/);
  assert.match(contexteDahu('patron',['aveu']),/luge/);
});
test('Site éloigné des routes et du bâti, repli sur eau ou pente', () => {
  const ctx = { villeSpawn:{x:0,z:0}, terrainHeight:()=>1000, interactables:[],
    montagne:{ landAt:()=>({water:0}), data:{roads:[{p:[-200,0,200,0],w:8}],buildings:[{p:[-20,-30,20,-30,20,0,-20,0]}]} } };
  const site = terrainLibre(ctx);
  assert.ok(site && site.z>9);
  ctx.terrainHeight = x=>1000+x;
  assert.equal(terrainLibre(ctx),null);
  ctx.montagne.landAt = ()=>({water:1});
  ctx.terrainHeight = ()=>1000;
  assert.equal(terrainLibre(ctx),null);
});

// Points de contrôle indépendants de la vitesse du navigateur.
function avancerSecondes(secondes) {
  for (let i = 0; i < Math.round(secondes * 20); i++) avance(0.05);
}
function placer(a, b) {
  x = a;
  z = b;
  altitude = sol(x, z);
}
placer(-12, 83);
bloomAction();
assert.equal(petals, 0, "Un coup trop tôt doit échouer");
avancerSecondes(1.7);
for (let i = 1; i <= 4; i++) {
  bloomAction();
  assert.equal(petals, i, "Progression de la fleur");
  avancerSecondes(0.4);
}
placer(-17, 68);
avancerSecondes(6.5);
assert.equal(premier.etat, "face", "Le gardien s’arrête");
agir();
avancerSecondes(2.6);
assert.equal(premier.lie, true, "Pacte");
placer(-34, 69);
avancerSecondes(0.2);
assert.equal(seedTaken, true, "Collecte de la graine");
placer(-55, 69);
altitude = 8;
avancerSecondes(0.1);
assert.equal(canDive(), true);
assert.match(el("saut").textContent, /Plonger/);
bond();
avancerSecondes(2);
assert.ok(dive.eye < 0, "Immersion");
assert.ok(impact.value.z > 0, "Impact");
avancerSecondes(1);
assert.equal(dive, null, "Remontée");
assert.equal(enVol, false);
console.log("Fleur, pacte, graine, plongeon, impact et remontée validés.");

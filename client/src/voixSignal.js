// Ce qu'un visage suit pendant qu'un personnage parle (gnm/portrait.js,
// world/visage.js, world/cocoPng.js) : l'énergie de SA voix, jamais le micro ni la sortie.

// Repli sans accès au signal (synthèse du navigateur) : cadence indicative.
export function rythme() {
  const t=performance.now()/1000;
  return .08+.47*Math.abs(Math.sin(t*15)*Math.cos(t*5));
}

// Énergie sur 25 ms de la seule voix. Aucun branchement sur la sortie audio.
// L'ouverture est rapportée au niveau PROPRE de la réplique : avec un gain
// fixe, une voix forte gardait la bouche grande ouverte et une voix basse ne
// la bougeait presque pas.
export function enveloppe(tampon, horloge) {
  const pcm = tampon.getChannelData(0);
  const largeur = Math.ceil(tampon.sampleRate * .025);
  const energie = (debut) => {
    const fin = Math.min(debut+largeur, pcm.length);
    let somme = 0;
    for (let i=debut; i<fin; i++) somme += pcm[i]*pcm[i];
    return Math.sqrt(somme/largeur);
  };
  const niveaux = [];
  for (let i=0; i<pcm.length; i+=largeur) niveaux.push(energie(i));
  const pic = niveaux.reduce((a,b) => Math.max(a,b), 0);
  const parles = niveaux.filter(v => v > pic*.1).sort((a,b) => a-b);
  const fort = parles[Math.floor(parles.length*.92)] ?? 0;
  return () => {
    const t = horloge();
    if (!(t >= 0) || fort < .002) return 0;
    const r = energie(Math.floor(t*tampon.sampleRate)) / fort;
    return .85 * Math.min(1, Math.max(0, (r-.06)/.94));
  };
}

// Retard entre l'horloge audio et ce que l'on entend (casque Bluetooth : 0,2 s).
export function retardAudio(ac) {
  const r = ac.outputLatency || ac.baseLatency || 0;
  return r > 0 && r < 1 ? r : 0;
}

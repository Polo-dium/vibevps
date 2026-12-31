import './ui/entractes.css';
import './ui/styles.css';
import './ui/repas.css';
import * as THREE from 'three';
import { state, apiFetch } from './state.js';
import * as net from './net.js';
import { createBoiteNoire } from './boiteNoire.js';
import { creerCadence } from './render/cadence.js';
import { cadre } from './cadre.js';
import { buildCity } from './world/city.js';
import { makeParachuteModel } from './world/equipement.js';
import { buildRealCity } from './world/cityReal.js';
import { buildMontagne } from './world/montagne.js';
import { createSommets } from './world/sommets.js';
import { createGuidage } from './world/guidage.js';
import { createEscorte } from './world/escorte.js';
import { createMissiles } from './world/missiles.js';
import { createDegats } from './world/degats.js';
import { createSouffleRotor } from './world/souffleRotor.js';
import { createVoyage } from './world/voyage.js';
import { createParLesAirs } from './world/parLesAirs.js';
import { createOrDansLyon } from './world/orDansLyon.js';
import { createCouronne } from './world/couronne.js';
import { buildCielSeul } from './world/cielSeul.js';
import { createAlpes } from './world/alpes.js';
import { createVersChamonix } from './world/versChamonix.js';
import { createAutoroute } from './world/autoroute.js';
import { createPassage } from './world/autoroutePassage.js';
import { createChronoChamonix } from './world/chronoChamonix.js';
import { createHauteCiel } from './world/hauteCiel.js';
import { createEjection } from './world/ejection.js';
import { createCinema } from './world/cinema.js';
import { createBron } from './world/bron.js';
import { createVoyages } from './world/voyages.js';
import { indigo, meteoEnBas, cielDuMoment } from './world/hauteur.js';
import { completerEaux } from './world/eauxBord.js';
import { ColliderGrid } from './world/grid.js';
import { buildArcade } from './world/arcade.js';
import { boutonAbandon } from './world/departs.js';
import { createIdees } from './ui/idees.js';
import { createCocoVille } from './world/cocoVille.js';
import { buildRange } from './world/range.js';
import { buildLoot } from './world/loot.js';
import { buildRadioPickup } from './world/radioPickup.js';
import { buildWeaponQuest } from './world/weaponQuest.js';
import { createEquipage } from './world/equipage.js';
import { buildBannerPlane, buildAirport } from './world/aviation.js';
import { createMusicSource, TRACKS, gainForDistance } from './music.js';
import { createPoiMap } from './ui/map.js';
import { packMapGeo } from './ui/mapGeo.js';
import { createArgent } from './world/argent.js';
import { createCaps } from './world/caps.js';
import { createGuide } from './world/guide.js';
import { createPatrouille } from './world/patrouille.js';
import { createRondePolice } from './world/rondePolice.js';
import { createMissions, createTalkers } from './world/missions.js';
import { createGoneQuest } from './world/goneQuest.js';
import { createRdv } from './world/rdv.js';
import { createControls, IS_TOUCH, MOBILE, TACTILE } from './player/controls.js';
import { createWeapon, WEAPON_IDS, buildWeaponModel } from './player/weapon.js';
import { createPistil } from './world/pistil.js';
import { createArms } from './player/arms.js';
import { createRoueArmes } from './ui/roueArmes.js';
import { ouvrirCompte } from './ui/compte.js';
import { createTenues, mainsDeLaTenue, tenue } from './tenues.js';
import { createRemotePlayers } from './player/remotes.js';
import { createVoice } from './player/voice.js';
import { createTelephone } from './ui/telephone.js';
import { createTouchControls } from './ui/touch.js';
import { ARCADE, RANGE, spawnPoint } from './world/layout.js';
import { createNpcs } from './world/npcs.js';
import { createGarde } from './world/gardeRoyale.js';
import { createArtistes } from './world/artistes.js';
import { createJumeaux } from './world/jumeaux.js';
import { createQuenelle } from './world/quenelle.js';
import { installVtt } from './world/vtt.js';
import { installHillClimb } from './world/choulans.js';
import { createRace } from './world/race.js';
import { createAirRace } from './world/airrace.js';
import { createWeather, setMeteoImposee, rainAmount, snowAmount, snowCover, overcastAmount } from './world/weather.js';
import { buildVelovStations } from './world/velov.js';
import { buildMotos } from './world/motos.js';
import { buildHyper } from './world/hyperVille.js';
import { buildChars } from './world/chars.js';
import { createPetanque } from './world/petanque.js';
import { buildBouchon } from './world/bouchon.js';
import { buildRestoBouchon } from './world/restoBouchon.js';
import { buildBoutiques } from './world/boutiques.js';
import { createInstrument } from './ui/instrument.js';
import { createGuitareTenue } from './world/guitareTenue.js';
import { buildSaintPaulPlace } from './world/saintPaul.js';
import { buildMaisonSteFoy } from './world/maisonSteFoy.js';
import { buildAtelierCanut } from './world/canutAtelier.js';
import { createTissage } from './ui/tissage.js';
import { createCristaux } from './ui/cristaux.js';
import { createParkour } from './world/parkour.js';
import { createInvasion } from './world/invasion.js';
import { createFishing } from './world/fishing.js';
import { createPigeons } from './world/pigeons.js';
import { animauxLyon, animauxPays } from './world/animaux/regions.js';
import { createReflections } from './world/reflections.js';
import { applySeason } from './world/seasons.js';
import { bakeSmallDecor, rotatedCtx } from './world/utils.js';
import { createDistanceCuller, createHautVol } from './world/culling.js';
import { limiteGpu, definitionTenable } from './render/definition.js';
import { rapide, porteeSuivante, partDecor, PORTEE_MIN_VITE } from './render/allure.js';
import { createInterieurs } from './render/interieurs.js';
import { createRetros } from './render/retros.js';
import { createCasse } from './world/casse.js';
import { createHeurts } from './world/heurts.js';
import { updateInstanceLods, lodEntries, porteeAuSol, masquerVides, vol } from './render/instlod.js';
import { createFreezer } from './render/freeze.js';
import { createKoth } from './world/koth.js';
import { createHiFi } from './world/hifi.js';
import { createArenaMatch } from './world/arenaMatch.js';
import { createKillcam } from './world/killcam.js';
import { createChase, canFollow } from './player/chase.js';
import { createDaylight } from './render/daylight.js';
import { createSelfBody } from './world/selfBody.js';
import { createEmotes } from './world/emotes.js';
import { codeEmote } from '../../shared/emotes.js';
import { createBindings } from './ui/bindings.js';
import { createNades } from './world/nades.js';
import { createFrappe } from './world/frappe.js';
import { createDemolition } from './world/demolition.js';
import { createFacadeDegats } from './world/facadeDegats.js';
import { createFobUi } from './world/fobUi.js';
import { createZombies } from './world/zombies.js';
import { createZPots } from './world/zpots.js';
import { createZEgg } from './world/zegg.js';
import { createZBuild } from './world/zbuild.js';
import { createGamepad } from './player/gamepad.js';
import { avatarStats, setAvatarViewer, cullAvatars } from './world/avatars.js';
import { createBlobShadows } from './render/blobs.js';
import { batchCityTiles } from './render/tileBatches.js';
import { createCarres } from './render/carres.js';
import { createLotsVivants } from './render/lotsVivants.js';
import { chronoMark, suivreDemarrage } from './chrono.js';
import { createPrechauffeFond, compilerObjets, objetsProches } from './render/prechauffe.js';
import { tileBigMeshes, cullTiles, revealTiles } from './render/tiles.js';
import { createFarCity, FAR_FOG_VIEW } from './world/farCity.js';
import { buildGuignol } from './world/guignol.js';
import { createNeons } from './world/neons.js';
import { ordreOpaque } from './render/ordre.js';
import { createSkylife } from './world/skylife.js';
import { createFete } from './world/fete.js';
import { buildSky } from './world/sky.js';
import { audio } from './audio.js';
import { createAmbiance } from './ambiance.js';
import { createRadiosVille } from './world/radiosVille.js';
import { createSpray } from './tags/spray.js';
import { createTagEditor } from './tags/editor.js';
import { createGameShell } from './games/shell.js';
import { createUi } from './ui/hud.js';
import { createTalk } from './ui/talk.js';
import { createProgress } from './progress.js';
import { createCapture } from './capture.js';
import { createQuality, fogDensityFor } from './quality.js';
import { touchesXZ } from './player/colShape.js';
import { setWindowClock } from './render/facade.js';
import { createGore } from './render/gore.js';
import { createPost } from './render/post.js';
import { createEnvMap } from './render/envmap.js';
import { conseilQualite } from './ui/conseilQualite.js';
import { setAtmosphere, setFogCamera } from './render/atmosphere.js';
import { createCityShadows, setCityShadowCam } from './render/ombresVille.js';
const _fogCamPos = new THREE.Vector3();
import { enhanceScene } from './render/enhance.js';
import { detail } from './render/detail.js';
import { startMatieres } from './render/matieres.js';
import { buildGrass } from './world/grass.js';
import { createSousBois } from './world/sousbois.js';
import { createRayons } from './world/rayons.js';
import { chargerArbresLidar } from './world/arbresLidar.js';
import { chargerToits } from './world/toitsReels.js';
import { chargerImmeubles, marquerImmeubles } from './world/immeubles.js';
const _grassPos = new THREE.Vector3();
import { createLoadingScreen, nextPaint, yieldTask } from './ui/loading.js';
import { createTutorial } from './ui/tutorial.js';
import { creerCiel } from './ui/ciel.js';
import { createArrivee } from './ui/arrivee.js';
import { createReport } from './ui/report.js';
import { createPolice } from './world/police.js';
import { createRiposte } from './world/riposte.js';
import { createPoliceQuartier } from './world/policeQuartier.js';
import { createQuartiersWar } from './world/quartiersWar.js';
import { todayLine } from './world/calendar.js';
import { startI18n } from './i18n.js';
import { createClips } from './clips.js';
import { createDriveFx } from './world/driveFx.js';
import { creerConducteur } from './world/conducteur.js';
import { rescaleOsm } from '../../shared/osmScale.js';
import { MAP_SCALE, MAP_HSCALE } from '../../shared/quartiers.js';
import { initFov, setFovBordH, updateViewmodelFov } from './player/fov.js';
import { markSousSol } from './world/charite.js';
import { markCouverts } from './world/couverts.js';
import { VMAX_F1 } from './world/f1Modele.js';
import { VMAX_BOITE } from './player/boite.js';

// brume du départ (voir viewCap dans boot) : portée à l'arrivée au palier
// Élevé, vitesse maximale de la levée (m/s). `?brume=N` pour essayer.
const BRUME_DEPART = Number(new URLSearchParams(location.search).get('brume')) || 800;
const BRUME_VITESSE = 150;

async function boot() {
  chronoMark('script lancé'); // chrono du chargement sur l'appareil (chrono.js)
  startI18n(); // version anglaise : traduit le DOM à la volée (i18n.js)
  // STEAM DECK : clavier virtuel de Steam à chaque champ de texte (desktop/)
  window.lyonDesktop?.steamInfo?.().then((info) => {
    if (!info?.deck) return;
    document.addEventListener('focusin', (e) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || el.type === 'checkbox') return;
      const r = el.getBoundingClientRect();
      window.lyonDesktop.showKeyboard({ x: r.left * devicePixelRatio, y: r.top * devicePixelRatio, w: r.width * devicePixelRatio, h: r.height * devicePixelRatio });
    });
  }).catch(() => {});
  let ciel = creerCiel(); // la photo de Lyon vue du ciel : accueil, chargement, puis carte d'arrivée (ui/arrivee.js)
  const loading = createLoadingScreen();
  // Les deux ressources les plus lourdes partent ensemble pendant que le
  // joueur choisit son pseudo. L'OSM reste optionnel et ne bloque jamais.
  const worldStatePromise = apiFetch('/state').then(
    (data) => {
      loading.set('Les gones sont synchronisés…', 38);
      return { data };
    },
    (error) => ({ error })
  );
  // Carte du serveur d'abord. Si elle date d'avant le format actuel
  // (OSM_FORMAT : bâtiments à cours intérieures…), on prend la version à
  // jour publiée par la GitHub Action sur la branche osm-data — le jeu
  // n'attend plus que le VPS ait régénéré la sienne. Repli sur la carte
  // locale si GitHub ne répond pas dans les temps.
  const OSM_FORMAT = 3; // 3 = vrai relief (tools/relief.mjs)
  const OSM_GITHUB = 'https://raw.githubusercontent.com/Polo-dium/vibevps/osm-data/lyon-osm.json';
  // arbres réels (LiDAR 2023 de la Métropole, world/arbresLidar.js), en parallèle
  const lidarPromise = chargerArbresLidar();
  // vrais toits et hauteurs de façade (Métropole de Lyon, world/toitsReels.js)
  const toitsPromise = chargerToits(), immeublesPromise = chargerImmeubles(); // (étages, murs et années : world/immeubles.js)
  // vrais commerces : type et place, sans les noms (world/commerces.js) ; `?nocommerces` = l'ancien tirage
  const commercesPromise = /[?&]nocommerces\b/.test(location.search) ? null : fetch('/commerces-v1.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
  // AUTRES VILLES (18/12/2026) : ?ville=chamonix charge un monde de montagne
  // (tools/fetch-ville.mjs, branche villes-data) à la place de Lyon
  // ?ville=route : la course Lyon → Mont Blanc, monde GÉNÉRÉ (world/routeAlpesGen.js)
  const VILLE = ['chamonix', 'route', 'montsdor', 'ciel', 'foret'].includes(new URLSearchParams(location.search).get('ville')) ? new URLSearchParams(location.search).get('ville') : null;
  // positions envoyées par un joueur d'un autre monde, décalées (net.js) : on
  // ne voit que les joueurs du même monde
  // (la forêt se joue seul : chacun son val, personne ne voit celui des autres)
  const VILLE_OFFSET = VILLE === 'foret' ? 700000 + Math.floor(Math.random() * 900) * 2000 : VILLE === 'ciel' ? 600000 : VILLE === 'route' ? 120000 : VILLE === 'montsdor' ? 180000 : 60000;
  const villePromise = VILLE === 'foret' ? Promise.resolve({ ville: 'foret', relief: 1, nom: 'le val des Veilleurs' }) : VILLE === 'ciel' ? Promise.resolve({ ville: 'ciel', relief: 1, nom: 'Alpes' }) : VILLE === 'route'
    ? new Promise((resolve, reject) => {
        // (worker : ~1,2 s de calcul qui ne figent plus la page — ni celle qui
        // roule dans le tunnel pendant que celle-ci se charge cachée, cadre.js)
        if (new URLSearchParams(location.search).has('noworker')) { reject(new Error('noworker')); return; }
        const w = new Worker(new URL('./world/routeAlpesGen.worker.js', import.meta.url), { type: 'module' });
        w.onmessage = (e) => { w.terminate(); if (e.data?.ok) resolve(e.data.data); else reject(new Error(e.data?.erreur ?? 'worker')); };
        w.onerror = (e) => { w.terminate(); reject(new Error(e.message ?? 'worker')); };
        w.postMessage(0);
      }).catch(() => import('./world/routeAlpesGen.js').then((m) => m.genRouteData()))
      .catch((e) => { console.warn('[route]', e); return null; })
    : VILLE
    ? fetch(`/villes/${VILLE}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then(async (d) => d ?? fetch(`https://raw.githubusercontent.com/Polo-dium/vibevps/villes-data/${VILLE}.json`).then((r) => (r.ok ? r.json() : null)))
      .catch(() => null)
    : null;
  const osmPromise = VILLE ? Promise.resolve(null) : fetch('/lyon-osm.json')
    .then((res) => res.ok ? res.json() : null)
    .then(async (data) => {
      if (data && (data.version ?? 1) >= OSM_FORMAT) return data;
      try {
        const res = await fetch(OSM_GITHUB, { signal: AbortSignal.timeout(15000) });
        const fresh = res.ok ? await res.json() : null;
        if (fresh?.buildings?.length > 1000) return fresh;
      } catch { /* GitHub injoignable : carte locale */ }
      return data;
    })
    .then((data) => {
      // Ville à l'échelle réelle (10/12/2026) : une carte encore à l'ancienne
      // échelle (cache du navigateur, VPS pas encore régénéré) est remise à
      // l'échelle ici — les tags du serveur et les quartiers sont à MAP_SCALE
      if (data?.buildings) rescaleOsm(data, MAP_SCALE, MAP_HSCALE);
      // Tunnels routiers (Croix-Rousse, Fourvière, trémies) : jamais en
      // surface — ni chaussée, ni circulation, ni voitures garées (11/12/2026)
      // volumes ENTERRÉS (parking sous Antonin-Poncet) : jamais en surface
      if (data?.buildings) completerEaux(data);
      if (data?.buildings) markSousSol(data);
      // … sauf les voies COUVERTES par un bâtiment, au niveau du sol :
      // autoroute sous le centre d'échanges de Perrache, voies sous la halle
      // de la gare (couverts.js) — elles perdent `t`
      if (data?.buildings) console.info('🚧 Voies couvertes', JSON.stringify(markCouverts(data)));
      if (data?.roads) data.tunnelsRoute = data.roads.filter((r) => r.t && r.m); // (celui de Fourvière est bâti : tunnelFourviere.js)
      if (data?.roads) data.roads = data.roads.filter((r) => !r.t);
      chronoMark('carte reçue');
      loading.set(data ? 'La carte du Grand Lyon est arrivée…' : 'Plan B : Lyon procédural…', 62);
      return data;
    })
    .catch(() => null);

  const ui = createUi();
  // le val des Veilleurs : les nouvelles de Lyon n'y arrivent pas, sa neige non plus
  if (VILLE === 'foret') { if (!new URLSearchParams(location.search).get('meteo')) setMeteoImposee('clair'); const dire = ui.toast; ui.toast = (m, d) => (/Quenelle|quartiers|à Lyon|Graphismes|crew|patrouille|Radio/i.test(String(m)) ? undefined : dire(m, d)); document.body.classList.add('foret'); }
  chronoMark('pseudo demandé');
  await ui.ensureAuth();
  chronoMark('pseudo validé');
  state.hasJetpack = state.inventory.includes('jetpack');
  state.hasRcPlane = state.inventory.includes('rc-plane');
  state.hasRadio = state.inventory.includes('radio');

  // Déblocages persistants liés au compte. L'ajout local est immédiat pour
  // ne jamais interrompre un ramassage si le réseau met quelques secondes.
  function rememberInventoryItem(id) {
    if (state.inventory.includes(id)) return false;
    state.inventory.push(id);
    apiFetch('/me/inventory', {
      method: 'POST', body: JSON.stringify({ id }),
    }).then((res) => {
      for (const saved of res.inventory ?? []) {
        if (!state.inventory.includes(saved)) state.inventory.push(saved);
      }
    }).catch(() => ui.toast('⚠️ Objet gardé pour cette partie, mais la sauvegarde du compte a échoué.'));
    return true;
  }

  // Lien d'invitation (?ami=Pseudo) : si l'ami est en ligne, le serveur nous
  // renvoie sa position dans le message 'hello' et on atterrit à côté de lui
  const inviteFriend = new URLSearchParams(location.search).get('ami');

  // État partagé du monde
  loading.set(VILLE === 'foret' ? 'Quelque chose bouge entre les troncs…' : VILLE === 'montsdor' ? 'Les pilotes arrivent…' : VILLE ? 'Les autres skieurs arrivent…' : 'Chargement de Bellecour…', 68);
  let worldState;
  try {
    const result = await worldStatePromise;
    if (result.error) throw result.error;
    worldState = result.data;
  } catch (err) {
    loading.fail(`Impossible de joindre Lyon : ${err.message}`);
    return;
  }
  state.games = worldState.games;
  state.leaderboards = worldState.leaderboards;
  state.tags = worldState.tags;

  // --- Scène Three.js ---
  // Qualité graphique : 3 paliers (bas/moyen/élevé), auto-détectés puis
  // ajustables à la volée (touche O) — voir quality.js. Les ombres restent
  // le plus gros poste de coût sur un GPU intégré, bien plus que le nombre
  // de triangles de la ville (identique à tous les paliers).
  const quality = createQuality(MOBILE);
  const SHADOWS = quality.preset.shadows;
  detail.level = quality.level; // finesse du décor (render/detail.js)

  const renderer = new THREE.WebGLRenderer({
    antialias: !MOBILE && quality.level !== 'bas', powerPreference: 'high-performance',
  });
  // (relire le journal de chaque programme force le pilote à finir sa compilation sur-le-champ : à-coups au passage d'un monde à l'autre)
  renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('debug');
  function viewSize() {
    const vv = window.visualViewport;
    return {
      w: Math.round(vv?.width ?? window.innerWidth),
      h: Math.round(vv?.height ?? window.innerHeight),
    };
  }
  const v0 = viewSize();
  renderer.setSize(v0.w, v0.h);
  // Définition de base : celle du palier, plafonnée par un BUDGET de pixels.
  // Les écrans denses (Fold, tablettes, 4K) dépassaient 4 à 8 millions de
  // pixels par image pour une différence invisible à cette distance ; le
  // téléphone chauffait et bridait le GPU. Mobile : ~2,1 Mpx, PC : ~3,7 Mpx.
  const PIXEL_BUDGET = MOBILE ? 2.1e6 : 3.7e6;
  // Palier Bas sur PC (07/12/2026, Polo : 36-40 images/s, viser 50-60) : ces
  // machines (puces intégrées) sont limitées par le nombre de PIXELS à
  // ombrer, pas par la géométrie (arène en Bas : ~40 draw calls, 60 k
  // triangles). Budget ramené à ~1,5 Mpx : 1080p rendu en ~1620×910 puis
  // étiré par le navigateur — à peine plus doux, ~25 % de pixels en moins.
  const PIXEL_BUDGET_LOW = MOBILE ? 1.6e6 : 1.5e6;
  // ARÈNE AU PALIER ÉLEVÉ (17/12/2026, Polo : « plus sharp ») : le décor y
  // est minuscule (~150 appels) — la tablette rendait 2,1 Mpx étirés sur
  // un écran de 5,6 : flou. Budget × 1,6 dans l'arène (la résolution
  // dynamique redescend d'elle-même si la machine peine).
  let arenaDef = false;
  function basePixelRatio(preset = quality.preset) {
    const { w, h } = viewSize();
    let budget = preset.postfx === false && preset.shadows === false ? PIXEL_BUDGET_LOW : PIXEL_BUDGET;
    if (arenaDef && preset.postfx !== false) budget *= 1.6;
    const fit = Math.sqrt(budget / Math.max(1, w * h));
    return Math.max(0.75, Math.min(window.devicePixelRatio, preset.pixelRatio, fit));
  }
  // SORTIE : l'image, dessinée à la définition ci-dessus, est reconstruite à celle de l'écran
  // (render/agrandir.js, palier Élevé) au lieu d'être étirée par le navigateur. `?noagrandi` = l'ancien étirement.
  const SORTIE_BUDGET = MOBILE ? 3.7e6 : 8.3e6;
  let agrandi = !new URLSearchParams(location.search).has('noagrandi');
  let imageAvant = null; // (mesure de fluidité)
  function tailleSortie(pr) {
    if (!agrandi) return null;
    const { w, h } = viewSize(), r = Math.min(window.devicePixelRatio, Math.sqrt(SORTIE_BUDGET / Math.max(1, w * h)), pr * 2.2);
    return r > pr ? [Math.round(w * r), Math.round(h * r)] : null;
  }
  const ordreProche = (on) => renderer.setOpaqueSort(on ? ordreOpaque : null);
  ordreProche(!new URLSearchParams(location.search).has('ancienordre'));
  renderer.setPixelRatio(basePixelRatio());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = SHADOWS;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.querySelector('#app').appendChild(renderer.domElement);
  { // CARTE GRAPHIQUE PERDUE PUIS RENDUE (Android la tue quand l'onglet passe derrière une autre appli) : three renvoie géométries et textures,
    // toiles.js a gardé les images peintes ; restent les images CALCULÉES une seule fois par la carte graphique, à refaire (ciel des reflets,
    // ombres de ville, photo du lointain). Un voile couvre les premières images, le temps que tout reparte. Banc : banc-vues.mjs --perte.
    let voile = null; const lever = () => { voile?.remove(); voile = null; };
    renderer.domElement.addEventListener('webglcontextlost', () => { if (voile) return; voile = document.createElement('div'); voile.style.cssText = 'position:fixed;inset:0;z-index:55;display:grid;place-items:center;background:#0a0e16;color:#e8f1ff;font:600 18px/1.5 system-ui,sans-serif;text-align:center;pointer-events:none'; voile.textContent = 'Le jeu était en pause : je remets la ville en place…'; document.body.appendChild(voile); });
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      for (const f of [() => envMap.oublier(), () => ctx.cityShadows?.oublier(), () => farCity?.oublier(), () => window.dispatchEvent(new Event('lyon:gpu-rendu'))]) try { f(); } catch { /* (pendant le chargement : pas encore là) */ }
      let n = 0; const t0 = performance.now(), suivre = () => { if (++n > 12 || performance.now() - t0 > 15000) lever(); else requestAnimationFrame(suivre); }; requestAnimationFrame(suivre);
    });
  }

  const scene = new THREE.Scene();
  const skyColor = 0xdce6ee; // couleur de l'horizon (raccord avec le dôme)
  scene.background = new THREE.Color(skyColor);
  // Brume de distance : commence plus près pour la perspective atmosphérique
  scene.fog = new THREE.Fog(skyColor, 130, 540);

  // --- Cycle jour/nuit ---------------------------------------------------
  // Basé sur l'horloge (Date.now()) : tous les joueurs voient la même heure
  // sans aucune synchro serveur. Cycle exact de 10 min : 8 min de jour,
  // puis 2 min de nuit, transitions comprises.
  const DAY_CYCLE_MS = 10 * 60 * 1000;
  // CIEL DE JOUR (14/12/2026, banc photo) : le bleu roi d'avant (0x2e63b8 /
  // 0x7fa8dd) sortait saturé comme un ciel de dessin animé ; le ciel de Lyon,
  // même dégagé, est un bleu clair voilé par la brume de la vallée
  const ENV_DAY = {
    top: new THREE.Color(0x5a84bc), mid: new THREE.Color(0xa6c1e0),
    horizon: new THREE.Color(0xdce6ee), fog: new THREE.Color(0xdce6ee),
    hemiSky: new THREE.Color(0xaac8f0), hemiGround: new THREE.Color(0x766d60),
    sun: new THREE.Color(0xffe7bd),
  };
  const ENV_NIGHT = {
    top: new THREE.Color(0x0d1830), mid: new THREE.Color(0x1a2c50),
    horizon: new THREE.Color(0x34426a), fog: new THREE.Color(0x2c3a5c),
    hemiSky: new THREE.Color(0x7586bd), hemiGround: new THREE.Color(0x454a62),
    sun: new THREE.Color(0xb8c8f0),
  };
  const DUSK_TINT = new THREE.Color(0xff8a4d);
  // CIEL D'ORAGE (averse partagée, ou orage permanent de l'arène) : plafond
  // plombé, brume ardoise, et une trouée chaude au ras de l'horizon — la
  // lumière de fin d'averse. Uniquement des lerps de plus par frame.
  const ENV_STORM = {
    top: new THREE.Color(0x2c333d), mid: new THREE.Color(0x56606b),
    horizon: new THREE.Color(0xb4b3aa), fog: new THREE.Color(0x8a9199),
    hemiSky: new THREE.Color(0x9aa6b4), sun: new THREE.Color(0xffd9a8),
  };
  // CIEL COUVERT LYONNAIS (« gris », sans averse) : plafond gris perle,
  // lumière diffuse et douce, ombres légères — la photo de Polo au-dessus de
  // la fosse aux ours. Plus clair et plus neutre que le ciel d'orage.
  const ENV_GRIS = {
    top: new THREE.Color(0x8e959c), mid: new THREE.Color(0xb3b8bd),
    horizon: new THREE.Color(0xc8cacb), fog: new THREE.Color(0xb6babd),
    hemiSky: new THREE.Color(0xc4c9ce), sun: new THREE.Color(0xe9e7e1),
  };
  let overcast = 0;
  // NUIT NÉON de l'arène (voir updateEnvironment) : nuit bleu pétrole
  const ARENA_NIGHT = {
    top: new THREE.Color(0x03060c), mid: new THREE.Color(0x0a1724),
    horizon: new THREE.Color(0x173244), fog: new THREE.Color(0x10212d),
    hemiSky: new THREE.Color(0x6f9ccc), hemiGround: new THREE.Color(0x4a3e36),
    key: new THREE.Color(0x9fd2ff),
  };
  const _stormColor = new THREE.Color();
  let storm = 0;
  let lastBoltSlot = -1;
  const DAY_SHARE = 0.8;
  // phase 0..1 → position du soleil. La demi-orbite visible est parcourue
  // sur 80 % du temps, la demi-orbite sous l'horizon sur les 20 % restants.
  function envPhase() {
    if (globalThis.__forcePhase != null) return globalThis.__forcePhase; // (débogage)
    if (state.phaseImposee != null) return state.phaseImposee; // (une mission a son heure, world/fort/rempart.js)
    const raw = (Date.now() % DAY_CYCLE_MS) / DAY_CYCLE_MS;
    return raw < DAY_SHARE
      ? (raw / DAY_SHARE) * 0.5
      : 0.5 + ((raw - DAY_SHARE) / (1 - DAY_SHARE)) * 0.5;
  }
  const env = { daylight: 1, night: 0, dusk: 0, sunDir: new THREE.Vector3(0, 1, 0) };

  const camera = new THREE.PerspectiveCamera(
    MOBILE ? 82 : 75, v0.w / v0.h, 0.1, 1000
  );
  scene.add(camera); // nécessaire pour l'arme en vue subjective
  // champ de vision réglable (player/fov.js) : la voiture et l'avion gèrent
  // le leur, le réglage s'applique à la descente
  initFov(camera, MOBILE ? 82 : 75, { applicable: () => !state.driving });

  // Rendu ciné (palier Élevé) + reflets d'environnement (tous paliers :
  // seuls les matériaux PBR les lisent — armes, carrosseries, vitres)
  const post = createPost(renderer, scene, camera);
  if (VILLE && VILLE !== 'foret') post.setAO(false);
  post.setEnabled(quality.preset.postfx);
  const envMap = createEnvMap(renderer, scene);

  // Lumières : soleil directionnel + rebond hémisphérique, tous deux pilotés
  // par le cycle jour/nuit (plus de contraste quand il y a des ombres)
  const hemi = new THREE.HemisphereLight(0xaac8f0, 0x6e604c, SHADOWS ? 0.75 : 1.05);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe7bd, SHADOWS ? 2.0 : 1.7);
  const SUN_OFFSET = new THREE.Vector3(-90, 130, 50);
  sun.position.copy(SUN_OFFSET);
  scene.add(sun);
  scene.add(sun.target);
  const HEMI_MAX = SHADOWS ? 0.75 : 1.05;
  // Ciel de JOUR avec ombres : nettement plus d'ambiance qu'avant. Les
  // zones à l'ombre restaient à 1/8 de l'éclairement au soleil — un noir
  // d'encre. Vers 1/3, comme sous un vrai ciel (et dans les shooters
  // modernes) : l'ombre se lit, bleutée, sans boucher les détails.
  let HEMI_DAY = SHADOWS ? 1.1 : 1.05;
  let SUN_MAX = SHADOWS ? 2.0 : 1.7;
  const ARENA_SUN = SUN_MAX * 0.62; // l'arène garde son réglage (hors carte, pas d'ombres de ville)
  // REBOND du ciel et des façades d'en face : une directionnelle douce, SANS
  // ombre, à l'opposé du soleil et assez rasante. Les faces à contre-jour
  // (murs à l'ombre, revers des bancs, salle d'arcade) cessent de virer au
  // noir et gardent leur relief, comme sous la lumière indirecte d'un
  // moteur moderne. Coût : un produit scalaire par pixel, aucune passe.
  const fill = new THREE.DirectionalLight(0xa9bfe6, 0);
  scene.add(fill);
  scene.add(fill.target);
  let FILL_MAX = SHADOWS ? 0.62 : 0.35;
  // Toujours configurée (même si les ombres démarrent désactivées) pour que
  // la touche O puisse les rallumer plus tard sans réglage à moitié fait.
  sun.castShadow = SHADOWS;
  // Cadre d'ombre autour du joueur (la caméra d'ombre le suit, voir la
  // boucle) : taille de carte et demi-côté par palier (quality.js
  // shadowDist) ; en tactile, Élevé plafonné à 2 048 px et 100 m.
  const shadowCfg = (preset) => {
    const touchCap = MOBILE && preset.shadowMapSize > 2048;
    if (VILLE === 'foret') return { size: Math.min(2048, preset.shadowMapSize), d: Math.min(preset.shadowDist ?? 58, 54) }; // (sous les arbres, on ne voit pas une ombre à 100 m)
    return { size: touchCap ? 2048 : preset.shadowMapSize, d: touchCap ? 100 : preset.shadowDist ?? 58 };
  };
  let SHADOW_D = 58;
  const applyShadowFrame = (preset) => {
    const c = shadowCfg(preset);
    SHADOW_D = c.d;
    if (sun.shadow.mapSize.width !== c.size) {
      sun.shadow.mapSize.set(c.size, c.size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    const cam = sun.shadow.camera;
    cam.left = -SHADOW_D; cam.right = SHADOW_D; cam.top = SHADOW_D; cam.bottom = -SHADOW_D;
    // soleil reculé de 260 m : les tours (le Crayon) restent dans le cadre
    cam.near = 10;
    cam.far = 520;
    cam.updateProjectionMatrix();
    // décalage normal à l'échelle du texel (7 cm en Élevé PC, 10 cm tactile)
    sun.shadow.normalBias = 0.03 * Math.max(1, (2 * SHADOW_D / c.size) / 0.057);
  };
  applyShadowFrame(quality.preset);
  sun.shadow.bias = -0.0006;
  // normalBias (pas d'acné d'ombre sur les surfaces courbes) : applyShadowFrame

  // Applique un changement de palier en direct : résolution interne, ombres
  // on/off, et régénération de la shadow map si sa résolution a changé.
  // shadowsEnabled (contrairement à SHADOWS, figée au démarrage) suit l'état
  // courant : c'est elle que lit la boucle jour/nuit plus bas.
  let shadowsEnabled = SHADOWS;
  // ce avec quoi les shaders de la ville ont été compilés : un palier plus bas garde les mêmes (setLeger, ombres sorties du cadre)
  let ombresBaties = SHADOWS, cineBati = quality.preset.postfx, ombresVues = SHADOWS, ombresAvant = false;
  // Résolution dynamique : facteur appliqué PAR-DESSUS le palier qualité
  // (on repart de la définition que l'appareil tenait la dernière fois)
  const CLE_DEF = 'lyon_definition';
  // (par MONDE aussi, depuis le 30/12/2026 : le ciel des Alpes, léger, remontait la définition à 1 et Lyon repartait de là, à 29 images par seconde)
  const cleDef = () => quality.level + (VILLE ? `-${VILLE}` : '');
  const definitionApprise = () => { try { const v = JSON.parse(localStorage.getItem(CLE_DEF))?.[cleDef()]; return v >= 0.6 && v <= 1 ? v : 1; } catch { return 1; } };
  const retenirDefinition = () => { try { localStorage.setItem(CLE_DEF, JSON.stringify({ ...JSON.parse(localStorage.getItem(CLE_DEF) ?? '{}'), [cleDef()]: Math.round(renderScale * 100) / 100 })); } catch { /* privé */ } };
  let renderScale = MOBILE ? definitionApprise() : 1, bancEchelle = null; // (bancEchelle : mesure de fluidité)
  // Occlusion ambiante du rendu ciné (render/ao.js), rognée en premier
  let aoOn = (!VILLE || VILLE === 'foret') && !(MOBILE && renderScale < 0.85); // (montagne : coupée — sur la neige, sa profondeur dessinait des bandes horizontales)
  let aoCuts = 0;
  // l'appareil a déjà montré, dans ce monde, que l'image pleine était trop lourde : on ne refait pas tout l'apprentissage (une minute à 25 images par seconde)
  if (!aoOn && (!VILLE || VILLE === 'foret')) { post.setAO(false); if (post.echantillons > 2) post.regler({ samples: 2 }); }
  // MODE TOURNAGE seulement : image de taille FIXE (1920 × 1080…) pendant
  // les prises image par image, quel que soit l'écran (tournage.js)
  let tailleTournage = null;
  function appliquerTailleTournage() {
    const [w, h] = tailleTournage;
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    const { w: vw, h: vh } = viewSize(), k = Math.min(vw / w, vh / h); // aperçu à l'écran, sans déformation
    renderer.domElement.style.width = `${Math.round(w * k)}px`;
    renderer.domElement.style.height = `${Math.round(h * k)}px`;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    post.setSize(w, h);
  }
  function applyRenderScale() {
    if (tailleTournage) return appliquerTailleTournage();
    renderer.setPixelRatio(basePixelRatio() * renderScale);
    const { w, h } = viewSize();
    post.setSize(w, h, tailleSortie(renderer.getPixelRatio()));
  }
  // Portée de vue du palier + brume assortie. Sur la ville complète, c'est
  // ce réglage qui décide combien de quartiers partent au GPU : la brume est
  // calée pour que la coupure tombe là où tout est déjà gris (voir
  // fogDensityFor). N'a d'effet que sur la ville OSM (le monde procédural,
  // bien plus petit, garde sa brume linéaire d'origine).
  // Facteur adaptatif appliqué PAR-DESSUS la portée du palier, piloté par le
  // fps (voir la boucle principale) : une machine qui peine voit moins loin
  // au lieu de ramer, et retrouve sa distance dès qu'elle respire.
  let viewScale = 1;
  // BRUME DU DÉPART (17/12/2026, chargement) : au palier Élevé, la portée
  // de 2,4 km mettait presque toute la ville au GPU avant la première image
  // (7 s sur une Adreno 840). On arrive dans une brume matinale, portée
  // plafonnée à BRUME_DEPART ; la préchauffe en fond (render/prechauffe.js)
  // prépare le décor du plus proche au plus loin et la brume se lève à son
  // rythme — ce qui sort de la brume est déjà prêt. `?nobrume` = l'ancien
  // départ, portée complète d'emblée.
  let viewCap = null;
  const VOL_PORTEE = Number(new URLSearchParams(location.search).get('vol')) || 1000, SOL_PORTEE = Number(new URLSearchParams(location.search).get('sol')) || 1700; // (?vol= ?sol= : essais)
  let solK = MOBILE ? 0.8 : 1; // part de la portée gardée AU SOL au palier Élevé (render/allure.js) : elle ne bougeait jamais, bornée par SOL_PORTEE avant viewScale
  let volK = 1; // part de la portée gardée en avion : resserrée quand c'est le processeur qui peine, la ville légère prend la suite
  let farCity = null; // ville lointaine en rendu plat (Moyen / Bas), créée une fois le monde bâti
  function applyViewDistance(preset) {
    if (!ctx.worldBound) return; // monde procédural : rien à borner
    // montagne : on voit les sommets à 40 km, la brume est celle de l'air pur
    if (ctx.ville) {
      ctx.viewDistance = Math.max(preset.viewDistance, 2000);
      const density = fogDensityFor(VILLE === 'montsdor' ? 2400 : 60000); // (Monts d'Or : altitudes absolues, où la brume en hauteur est divisée par sept ; Lyon à 9 km se lit dans la brume, la plaine s'y fond)
      ctx.fogBaseDensity = density;
      if (scene.fog instanceof THREE.FogExp2) scene.fog.density = density;
      else scene.fog = new THREE.FogExp2(scene.fog?.color ?? skyColor, density);
      return;
    }
    let view = Math.min(preset.viewDistance * viewScale, ctx.worldBound * 2);
    if (viewCap && preset.viewDistance >= 1500) view = Math.min(view, viewCap);
    // VILLE LÉGÈRE (couronne.js, lyonLoin.js) : au-delà de la portée il y a de nouveau une ville, on peut
    // donc raccourcir la vraie — beaucoup en l'air (on la survole vite et on la voit tout entière)
    const loin = ctx.couronne?.lyon ? ctx.couronne : null;
    if (loin) view = Math.min(view, loin.enVol ? (preset.viewDistance >= 1500 ? VOL_PORTEE * volK : preset.viewDistance) : preset.viewDistance >= 1500 ? SOL_PORTEE * solK : Infinity);
    const court = preset.viewDistance >= 1500 && (loin || (ctx.couronne && !ctx.couronne.erreur)); // la ville légère est là ou arrive : inutile d'envoyer plus loin au départ
    if (court) view = Math.min(view, SOL_PORTEE);
    ctx.viewDistance = view;
    // portée où l'on va, au sol : sans la brume du départ (render/carres.js)
    ctx.porteeVisee = Math.min(preset.viewDistance * viewScale, ctx.worldBound * 2, court ? SOL_PORTEE : Infinity);
    // Rendu plat au-delà de la portée (paliers sans grande portée) : ce qui
    // est loin est net, la brume peut donc être celle d'une portée bien plus
    // longue (world/farCity.js)
    const farOn = !!farCity && preset.viewDistance < 1500 && !loin?.enVol && !new URLSearchParams(location.search).has('noloin');
    farCity?.setEnabled(farOn);
    farCity?.setReflectHigh(preset.viewDistance >= 1500 && !loin?.enVol && !new URLSearchParams(location.search).has('noreflet'));
    // Densité de RÉFÉRENCE du palier : la pluie la multiplie sans l'écraser
    // (voir world/weather.js), d'où le passage par ctx.
    const density = loin && !farOn ? 1 / (1 / fogDensityFor(preset.viewDistance >= 1500 ? preset.viewDistance * viewScale : FAR_FOG_VIEW) * (1 - loin.clair) + (1 / fogDensityFor(FAR_FOG_VIEW)) * loin.clair)
      : fogDensityFor(farOn ? Math.max(view, FAR_FOG_VIEW) : view);
    ctx.fogBaseDensity = density;
    if (scene.fog instanceof THREE.FogExp2) scene.fog.density = density;
    else scene.fog = new THREE.FogExp2(scene.fog?.color ?? skyColor, density);
  }

  quality.onChange((preset) => {
    renderScale = MOBILE ? definitionApprise() : 1; // changer de palier : celle que l'appareil tenait à ce palier
    aoOn = !VILLE || VILLE === 'foret';
    aoCuts = 0;
    post.setAO(aoOn);
    post.regler({ samples: preset.postfx ? 4 : 2 });
    viewScale = 1;   // …et la portée de vue
    ctx.partDecor = partDecor(quality.level === 'eleve' ? solK : 1, !!ctx.allureRapide);
    renderer.setPixelRatio(basePixelRatio(preset) * renderScale);
    cineBati ||= preset.postfx; post.setEnabled(cineBati); post.setLeger(!preset.postfx);
    post.setSize(viewSize().w, viewSize().h, tailleSortie(renderer.getPixelRatio()));
    ombresBaties ||= preset.shadows; renderer.shadowMap.enabled = sun.castShadow = ombresBaties;
    shadowsEnabled = preset.shadows;
    if (preset.shadows) applyShadowFrame(preset);
    applyViewDistance(preset);
  });

  // Soleil et lune visibles dans le ciel (même direction que la lumière)
  // depthWrite false + renderOrder négatif : les astres se dessinent après le
  // dôme mais AVANT le panorama des Alpes (renderOrder -5), qui se fond donc
  // par-dessus — soleil et lune se lèvent DERRIÈRE les montagnes.
  // (`transparent` : dessinés après le ciel, lui-même dernier des opaques — sky.js)
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(24, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xfff6d8, fog: false, depthWrite: false, transparent: true })
  );
  // au FOND de l'image, comme le ciel : leur sphère, à quelques kilomètres, passait devant les sommets plus lointains
  const auFond = (m) => { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>', '#include <logdepthbuf_vertex>\ngl_Position.z = gl_Position.w * 0.999999;'); }; m.customProgramCacheKey = () => 'astre-au-fond'; };
  auFond(sunMesh.material);
  sunMesh.renderOrder = -8;
  sunMesh.position.set(-360, 520, 200);
  scene.add(sunMesh);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeHaloTexture(),
    transparent: true,
    depthWrite: false,
    fog: false,
  }));
  auFond(halo.material);
  halo.renderOrder = -7;
  halo.scale.set(220, 220, 1);
  halo.position.copy(sunMesh.position);
  scene.add(halo);
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(16, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xf2f5ff, fog: false, depthWrite: false, transparent: true })
  );
  auFond(moonMesh.material);
  moonMesh.renderOrder = -8;
  moonMesh.visible = false;
  scene.add(moonMesh);
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeHaloTexture(), color: 0xbfd2ff,
    transparent: true, opacity: 0.42,
    depthWrite: false, fog: false,
  }));
  auFond(moonHalo.material);
  moonHalo.renderOrder = -7;
  moonHalo.visible = false;
  scene.add(moonHalo);

  // --- Construction du monde ---
  let radioHintShown = false; // indice « radio de bord », une fois par session
  let armeAuVolant = false, rangeeA = -1e9; // l’arme était en main en montant dans le véhicule ; instant où on l'a fait ranger
  const ctx = {
    scene,
    renderer, // rendus annexes (gros plan de l'écran du concert)
    camera, // passants : réapparition hors du champ de vision
    colliders: new ColliderGrid(),
    taggables: [],
    interactables: [],
    shootables: [],
    updatables: Object.assign([], { push(...f) { for (const q of f) q.nomBoite ??= `${(window.__etapes?.at(-1)?.[0] ?? '').replace(/…/g, '')} `; return Array.prototype.push.apply(this, f); } }), // animations du monde (eau, péniches, grande roue…) ; nées à telle étape (boiteNoire.js)
    pois: [], // points d'intérêt (remplis par le décor, révélés sur la carte M)
    env, // jour/nuit (lu par la météo, le marché de Noël…)
    toast: (m, ms) => ui.toast(m, ms),
    accroupi: () => controls.crouched, // (on approche les bêtes à couvert : world/animaux)
    worldBound: null,
    waterBands: null,
    env, // cycle jour/nuit lisible par le décor (halos de lampadaires…)
    notify: (msg, ms) => ui.toast(msg, ms), // événements du monde (silure, statue…)
    onRoi: null, // branché plus bas, une fois les PNJ créés
    abortRides: [], // les manèges (Grande Roue, ficelle…) s'y inscrivent
    playerPos: () => controls.position, // lu par le trafic (voitures)
    // arrivée d'un autre monde au volant (cadre.js) : reposé, gaz tenus
    teleportVehicle: (x, y, z) => controls.teleport(x, y, z),
    tenirGaz: (ms) => {
      controls.setPedals(1, 0);
      let t = 0;
      const fin = (e) => {
        if (e && e.type !== 'keydown' && !e.target?.closest?.('.car-pedals')) return;
        clearTimeout(t);
        for (const ev of ['touchstart', 'pointerdown', 'keydown']) window.removeEventListener(ev, fin, true);
        controls.setPedals(0, 0);
      };
      for (const ev of ['touchstart', 'pointerdown', 'keydown']) window.addEventListener(ev, fin, true);
      t = setTimeout(() => fin(null), ms);
    },
    isDriving: () => state.driving,
    // voiture conduite (trafic : distances, accrochages) — controls existe au moment de l'appel
    drivenCar: () => {
      const v = controls.vehicle;
      return v && !v.plane && !v.bike ? { x: controls.position.x, y: controls.position.y, z: controls.position.z, heading: v.heading, vx: v.vx ?? 0, vz: v.vz ?? 0, hl: v.halfL ?? 2.15, hw: v.halfW ?? 0.9, char: v.char } : null;
    },
    ordreProche,
    bumpVehicle: (nx, nz, depth, other) => controls.bumpVehicle(nx, nz, depth, other),
    hasInventoryItem: (id) => state.inventory.includes(id),
    // Écrasé par une voiture du trafic : dégâts validés côté serveur
    onRunOver: () => {
      if (ctx.courseVtt) return;
      net.send({ t: 'ouch', dmg: 15, by: 'un chauffard lyonnais' });
      navigator.vibrate?.(60);
    },
    // Jetpack ramassé à la Confluence : débloqué en permanence
    onJetpackPickup: () => {
      if (!state.hasJetpack) {
        state.hasJetpack = true;
        rememberInventoryItem('jetpack');
        ui.toast('🚀 Jetpack enfilé ! Appuie sur J pour décoller, Espace pour monter.');
        ui.spawnConfetti(20);
      } else {
        toggleJetpack();
      }
    },
    // La première utilisation du pupitre de l'aéroport range aussi l'avion
    // RC dans l'inventaire ; il pourra ensuite être déployé depuis le menu.
    onRcPlanePickup: () => {
      if (state.hasRcPlane) return;
      state.hasRcPlane = true;
      rememberInventoryItem('rc-plane');
      ui.toast('📡 Avion RC trouvé ! Il est maintenant disponible dans ton inventaire.');
      ui.spawnConfetti(20);
    },
    // École de pilotage (voir world/aviation.js) : les brevets sont des
    // objets d'inventaire persistants, comme le jetpack ou la radio.
    onBrevet: (type) => {
      const id = type === 'rc' ? 'brevet-rc' : 'brevet-avion';
      if (!rememberInventoryItem(id)) return;
      ui.spawnConfetti(24);
      ui.toast(type === 'rc'
        ? '🎓 Brevet d’aéromodélisme obtenu ! Les avions de l’aérodrome te sont ouverts.'
        : '🎓 Brevet de pilote obtenu ! Le Rafale t’attend sur le tarmac.');
    },
    // Conduite des décapotables (voir world/traffic.js)
    startDrive: (car, group) => {
      if (car.plane) car.groupe = group; // (habitacle dessiné à la loupe en altitude : player/fov.js)
      // Entrer dans un véhicule range toujours le jetpack. Sans cette remise
      // à zéro, son état de vol (son + particules, et anciennement ses
      // bonbonnes en vue subjective) pouvait rester actif dans un avion.
      if (controls.flying) {
        controls.setFlying(false);
        state.flying = false;
        jetpackGuns.setTrigger(false);
        audio.jetStop();
      }
      if (!car.remoteControl) {
        controls.teleport(group.position.x, group.position.y, group.position.z);
      }
      armeAuVolant = state.weaponEquipped || performance.now() - rangeeA < 400; // (rendue en descendant)
      if (state.weaponEquipped) weapon.toggle(false);
      if (state.tagMode) spray.setMode(false);
      // Radio de bord : la musique de l'enceinte joue aussi en vol et à vélo
      // (les voitures ont leur autoradio : world/radiosVille.js)
      if ((car.plane || car.bike) && state.hasRadio && !state.boombox && !radioHintShown) {
        radioHintShown = true;
        ui.toast('📻 Radio de bord : B (ou le bouton Radio du menu) pour l’allumer en roulant !');
      }
      car.onHorn = () => { audio.horn(); ctx.bruit?.(controls.position.x, controls.position.z, 70); };
      car.onCrash = (k = 6, o = {}) => {
        audio.crash({ k, ...o });
        driveFx.impact(k);
        navigator.vibrate?.(Math.min(80, 20 + k * 3));
      };
      controls.setVehicle(car);
      state.driving = true;
      if (!car.bike) { audio.engineStart(car.char ? 'char' : car.helico ? 'helico' : car.jet ? 'jet' : car.plane ? 'prop' : car.kind === 'f1' ? (car.v8 ? 'f1v8' : 'f1') : car.kind === 'hyper' || car.kind === 'gt' ? 'hyper' : 'car', car.reprise ?? null); audio.engineTon?.(car.moto ? 1.38 : car.kind === 'gt' ? 0.8 : 1); } // (GT : le même moteur, plus grave)
    },
    stopDrive: (car, group) => {
      controls.setVehicle(null);
      state.driving = false;
      if (armeAuVolant && !car.plane) weapon.toggle(true); armeAuVolant = false;
      audio.engineStop();
      if (!car.remoteControl) {
        // On descend côté conducteur ; avec une radiocommande, le joueur n'a
        // jamais quitté son emplacement au sol.
        const { cote = 2, avant = 0 } = car.sortie ?? {}, C = Math.cos(car.heading), S = Math.sin(car.heading);
        controls.teleport(
          group.position.x + C * cote - S * avant,
          group.position.y,
          group.position.z - S * cote - C * avant
        );
        // Saut d'un avion en plein vol : chute libre à 9,81 m/s² avec une
        // partie de l'élan de l'appareil — ESPACE ouvre le parachute.
        const groundHere = ctx.terrainHeight?.(group.position.x, group.position.z) ?? 0;
        if (car.plane && group.position.y > groundHere + 5) {
          const fwd = new THREE.Vector3(0, 0, -1);
          if (group.quaternion) fwd.applyQuaternion(group.quaternion);
          fwd.multiplyScalar((car.speed ?? 0) * 0.6);
          controls.startSkydive(fwd.x, Math.min(0, fwd.y), fwd.z);
          if (!ctx.ejection?.enCours) ui.toast('🪂 Chute libre ! ESPACE (ou SAUTER) pour ouvrir le parachute…');
        }
      }
    },
  };
  // Conversations libres avec les PNJ (Claude côté serveur) : ctx.talkTo
  const talk = createTalk(ctx);

  // Vrai Lyon (données OpenStreetMap) si le fichier a été généré sur le
  // serveur avec tools/fetch-osm.mjs, sinon ville procédurale.
  loading.set(VILLE === 'foret' ? 'La forêt te laisse entrer…' : VILLE === 'route' ? 'On sculpte les montagnes…' : VILLE === 'montsdor' ? 'On taille la pierre dorée…' : VILLE ? 'Le massif du Mont Blanc sort de la brume…' : 'Construction des quais et des rues…', 74);
  await nextPaint();
  const osmData = await osmPromise;
  const villeData = VILLE ? await villePromise : null;

  if (villeData?.relief) {
    ctx.detail = quality.level;
    ctx.camera = camera;
    ctx.buildPause = async (label, pct) => { (window.__etapes ??= []).push([label, Math.round(performance.now())]); loading.set(label, pct); await yieldTask(); };
    if (VILLE === 'foret') await (await import('./world/foret/index.js')).buildForet(ctx);
    else if (VILLE === 'ciel') buildCielSeul(ctx);
    else if (VILLE === 'montsdor') await (await import('./world/montsdor.js')).buildMontsDor(ctx, villeData);
    else await buildMontagne(ctx, villeData);
    if (villeData.course) {
      await ctx.buildPause('La course…', 94);
      const { buildCourse } = await import('./world/routeAlpes.js');
      try { buildCourse(ctx, villeData, { controls: { teleport: (...a) => controls.teleport(...a) }, notify: ui.toast, submitScore: (id, sc) => ctx.submitScore?.(id, sc), isTouch: IS_TOUCH }); } catch (e) { console.warn('[course]', e); }
    }
    ctx.buildPause = null;
    // l'horizon des Alpes est à ~45 km
    camera.far = VILLE === 'foret' ? 520 : 90000;
    camera.updateProjectionMatrix();
    net.setWorldOffset(VILLE_OFFSET);
    applyViewDistance(quality.preset);
    if (VILLE !== 'foret') ui.toast(VILLE === 'ciel' ? '🏔️ Au-dessus des Alpes — relief et photo : IGN ; Sentinel-2 cloudless par EOX, données Copernicus modifiées 2016-2017' : VILLE === 'montsdor'
      ? '🍇 Les Monts d’Or ! Course de côte de Limonest : E pour prendre ta machine, franchis la ligne, le chrono part. Relief IGN, cartes © OpenStreetMap'
      : villeData.course
      ? '🏁 Course Lyon → Mont Blanc ! Prends ta machine (E ; voiture ou moto au panneau), franchis la ligne : le chrono part. ↩ / Retour arrière = reprendre au départ.'
      : `🏔️ Bienvenue à ${villeData.nom} — relief : Terrarium (AWS), données © OpenStreetMap`, 9000);
  } else if (osmData?.buildings?.length > 50) {
    ctx.palier = () => quality.level;
    ctx.detail = quality.level; // finesse du bâti (corniches, matériaux)
    // la construction rend la main entre ses étapes (cityReal.js) : l'onglet
    // reste vivant sur les PC lents, la barre de chargement avance
    ctx.buildPause = async (label, pct) => {
      (window.__etapes ??= []).push([label, Math.round(performance.now())]); // banc-demarrage.mjs
      loading.set(label, pct);
      await yieldTask();
    };
    (window.__etapes ??= []).push(['début de la ville', Math.round(performance.now())]);
    ctx.arbresLidar = await lidarPromise;
    ctx.toitsReels = await toitsPromise;
    ctx.immeublesReels = marquerImmeubles(osmData.buildings, await immeublesPromise);
    ctx.commercesJson = await commercesPromise;
    await buildRealCity(ctx, osmData);
    ctx.arbresLidar = null; // copiés dans les instances : la mémoire est rendue
    ctx.toitsReels = ctx.commercesJson = null; if (ctx.commerces) ctx.commerces = { stats: ctx.commerces.stats };
    if (new URLSearchParams(location.search).has('debug')) window.__osm = osmData; // bancs : drapeaux posés sur les données
    // carte (touche M) : emprises, rues, parcs… rangés à plat une fois
    try { ctx.mapGeo = packMapGeo(osmData, ctx); } catch (e) { console.warn('[carte]', e); }
    ctx.buildPause = null;
    // camera.far reste large : le dôme de ciel, les Alpes et les collines
    // sont des décors lointains qu'il ne faut jamais tronquer. Ce qui borne
    // le coût, c'est la portée de vue (ci-dessous), pas le plan lointain.
    // (14/12/2026) 30 km : la campagne et la banlieue (banlieue.js) vont
    // jusqu'à l'horizon vu d'avion ; le plan proche reste à 0,1 m, la
    // précision de profondeur de la ville ne bouge pas
    camera.far = Math.max(1400, ctx.worldBound * 3, 30000);
    camera.updateProjectionMatrix();
    // Portée de vue + brume assortie, pilotées par le palier de qualité :
    // sur petite config on voit moins loin (et la brume le justifie), ce qui
    // divise le nombre de tuiles de ville dessinées. Sur « élevé », la portée
    // est assez grande pour que le rendu reste celui d'avant.
    applyViewDistance(quality.preset);
    ui.toast((osmData.hills
      ? 'Le GRAND Lyon chargé, de la Confluence à la Croix-Rousse — données © OpenStreetMap'
      : 'Vrai centre de Lyon chargé — données © OpenStreetMap') +
      (ctx.arbresLidarStats ? ' · arbres réels : LiDAR Métropole de Lyon — CRAIG' : '') +
      (ctx.toitsStats?.trouves ? ' · toits : Métropole de Lyon' + (ctx.toitsStats.couleurs ? ', couleurs IGN' : '') : '') +
      (ctx.immeublesReels ? ' · étages et années des immeubles : IGN' : '') +
      (ctx.couronne ? ' · pays autour : IGN' : ''));
    // nouveau monde : l'annoncer une fois par appareil
    try {
      if (!localStorage.getItem('lyon_vu_chamonix')) {
        localStorage.setItem('lyon_vu_chamonix', '1');
        setTimeout(() => ui.toast('🏔️ NOUVEAU : Chamonix, au pied du Mont Blanc ! Menu ☰ → Jouer → Chamonix (ou touche N)', 9000), 25000);
      }
      if (!localStorage.getItem('lyon_vu_course')) {
        localStorage.setItem('lyon_vu_course', '1');
        setTimeout(() => ui.toast('🏁 NOUVEAU : la course Lyon → Mont Blanc par la route des Alpes, chrono ! Départ sous l\'arche bleue à l\'est (carte M : 🏁), ou menu ☰ → Jouer', 9000), 40000);
      }
    } catch { /* stockage refusé */ }
  } else {
    buildCity(ctx);
  }

  // L'aviation : l'avion-banderole d'anniversaire au-dessus de la ville,
  // et l'aérodrome de l'Est avec ses coucous pilotables
  if (!ctx.ville) {
    buildBannerPlane(ctx);
    buildAirport(ctx);
  }

  // en montagne le ciel enveloppe l'horizon des Alpes (45 km)
  const sky = buildSky(scene, ctx.ville ? 70000 : ctx.worldBound ? ctx.worldBound * 1.7 : 470);
  ctx.updatables.push((dt) => sky.update(dt, env.daylight, ctx.playerPos(), Math.max(env.overcast ?? 0, env.storm ?? 0), ctx.auDessus ?? 0, ctx.cumulusPeints ?? 1, Math.min(1, cielDuMoment() / 0.33)));

  // Interpolation de toute l'ambiance (ciel, brume, lumières, soleil/lune)
  // selon la phase du cycle. Appelée à chaque frame : uniquement des lerps.
  const _envColor = new THREE.Color();
  const _lightDir = new THREE.Vector3(0, 1, 0), _csDirClos = new THREE.Vector3();
  const ARENA_KEY_DIR = new THREE.Vector3(-0.42, 0.86, -0.3).normalize();
  function updateEnvironment() {
    const phase = envPhase();
    setWindowClock(phase, performance.now() / 1000); // fenêtres allumées selon l'heure (render/facade.js)
    const ang = phase * Math.PI * 2; // 0 = aube, π/2 = midi
    const elev = Math.sin(ang);
    // (arène : jamais moins qu'un jour couvert — de nuit on n'y voyait rien,
    // même avec les projecteurs ; fenêtres et lampes y restent à demi allumées)
    const daylight = THREE.MathUtils.clamp(Math.max(elev * 2.4, ctx.inHiFi ? 0.75 : 0), 0, 1);
    const dusk = Math.max(0, 1 - Math.abs(elev) * 4); // pic aube/crépuscule
    env.daylight = daylight;
    env.night = 1 - daylight;
    env.dusk = dusk;
    state.night = env.night; // lu par les avatars distants (lueur nocturne)
    // Œil qui s'habitue au noir : exposition relevée la nuit (lisibilité
    // des rues et des silhouettes, le ciel reste sombre grâce à l'ACES).
    renderer.toneMappingExposure = 1.12 + 0.6 * env.night; // (31/12/2026, Polo : « la nuit est trop sombre, surtout à Bellecour » — 0,38 avant)
    // x positif = EST dans la projection OSM de Lyon. À l'aube (ang = 0),
    // le soleil apparaît donc côté Rhône/Alpes ; au crépuscule x devient
    // négatif, côté Saône/Fourvière. La lune, placée à l'opposé plus bas,
    // suit automatiquement le même lever est → coucher ouest pendant la nuit.
    env.sunDir.set(Math.cos(ang) * 0.9, elev, 0.42).normalize();

    // Ciel
    const u = sky.uniforms;
    u.topColor.value.copy(ENV_NIGHT.top).lerp(ENV_DAY.top, daylight);
    u.midColor.value.copy(ENV_NIGHT.mid).lerp(ENV_DAY.mid, daylight);
    u.horizonColor.value.copy(ENV_NIGHT.horizon).lerp(ENV_DAY.horizon, daylight)
      .lerp(DUSK_TINT, dusk * 0.35);
    u.sunTint.value.set(0xffe0b0).lerp(DUSK_TINT, dusk * 0.8);
    // Orage : le ciel se plombe en ~8 s quand l'averse arrive (et d'un coup
    // en changeant de lieu). La nuit, les teintes d'orage sont assombries.
    // ciel bas aussi sous la neige (plus clair qu'un orage)
    const stormTarget = Math.min(1, Math.max(rainAmount() * 1.25, snowAmount() * 0.7));
    storm = Math.abs(stormTarget - storm) > 0.5 ? stormTarget
      : storm + Math.sign(stormTarget - storm) * Math.min(Math.abs(stormTarget - storm), 0.002);
    // au-dessus des nuages (hauteCiel.js), le mauvais temps reste en bas
    const enBas = meteoEnBas(ctx.auDessus), brut = (ctx.cielBrut ??= { storm: 0, overcast: 0 }); brut.storm = storm; env.storm = storm * enBas;
    // Force du vent sur le fleuve, commune à tous les joueurs. Les rafales
    // suivent le couvert du jour, même entre deux averses.
    env.vent = overcast * (0.65 + 0.35 * Math.sin(Date.now() / 17000));
    const sk = env.storm * 0.9, sLum = 0.12 + 0.88 * daylight;
    if (sk > 0.001) {
      u.topColor.value.lerp(_stormColor.copy(ENV_STORM.top).multiplyScalar(sLum), sk);
      u.midColor.value.lerp(_stormColor.copy(ENV_STORM.mid).multiplyScalar(sLum), sk);
      u.horizonColor.value.lerp(_stormColor.copy(ENV_STORM.horizon).multiplyScalar(sLum), sk * 0.75);
    }
    // couvert du jour (lent : ~40 s pour se poser), sous le ciel d'orage
    {
      const t = overcastAmount();
      overcast += Math.sign(t - overcast) * Math.min(Math.abs(t - overcast), Math.abs(t - overcast) > 0.6 ? 1 : 0.0004);
      brut.overcast = overcast; env.overcast = overcast * enBas;
    }
    const ok = env.overcast * 0.85 * (1 - sk);
    if (ok > 0.001) {
      u.topColor.value.lerp(_stormColor.copy(ENV_GRIS.top).multiplyScalar(sLum), ok);
      u.midColor.value.lerp(_stormColor.copy(ENV_GRIS.mid).multiplyScalar(sLum), ok);
      u.horizonColor.value.lerp(_stormColor.copy(ENV_GRIS.horizon).multiplyScalar(sLum), ok * 0.8);
    }
    u.sunDir.value.copy(env.sunDir);
    u.starAmount.value = ctx.tournageSansEtoiles ? 0 : THREE.MathUtils.clamp(env.night * 1.3 - 0.3, 0, 1) * (1 - env.overcast * 0.9) * (1 - Math.min(1, daylight * 1.5)) * THREE.MathUtils.clamp((-0.02 - (env.sunDir?.y ?? -1)) / 0.12, 0, 1); // (rien tant que le soleil est levé ; au crépuscule, vu de très haut, des étoiles en plein bleu)
    // l'air se raréfie : le zénith fonce avec l'altitude
    { const h = ctx.ville && !ctx.alpes?.enVol ? 0 : indigo(camera.position.y); if (h > 0.001) { u.topColor.value.lerp(_stormColor.setRGB(0.012, 0.035, 0.13).multiplyScalar(0.2 + 0.8 * daylight), h); u.midColor.value.lerp(_stormColor.setRGB(0.07, 0.17, 0.42).multiplyScalar(0.15 + 0.85 * daylight), h * 0.75); } }
    ctx.cielTeinte = u.sunTint.value; ctx.cielHorizon = u.horizonColor.value;
    // Cœur HDR du soleil + lune du dôme : mêmes directions que les astres 3D
    // (la lune orbite exactement à l'opposé du soleil).
    u.dayAmount.value = daylight;
    u.moonDir.value.copy(env.sunDir).multiplyScalar(-1).normalize();

    // Brume + fond raccordés à l'horizon
    u.astres.value = 1;
    _envColor.copy(ENV_NIGHT.fog).lerp(ENV_DAY.fog, daylight).lerp(DUSK_TINT, dusk * 0.18);
    if (sk > 0.001) _envColor.lerp(_stormColor.copy(ENV_STORM.fog).multiplyScalar(sLum), sk * 0.8);
    if (ok > 0.001) _envColor.lerp(_stormColor.copy(ENV_GRIS.fog).multiplyScalar(sLum), ok);
    scene.fog.color.copy(_envColor);
    scene.background.copy(_envColor);

    // Lumières
    hemi.color.copy(ENV_NIGHT.hemiSky).lerp(ENV_DAY.hemiSky, daylight);
    hemi.groundColor.copy(ENV_NIGHT.hemiGround).lerp(ENV_DAY.hemiGround, daylight);
    // Plancher relevé : depuis que la brume est plus légère, les façades à
    // contre-jour (aube/crépuscule) n'étaient plus adoucies par la brume et
    // viraient au noir. Un peu plus de lumière du ciel les garde lisibles ;
    // Le jour, l'ambiance monte jusqu'à HEMI_DAY (voir plus haut).
    // La nuit, un rebond de ciel nettement plus fort : les façades et les
    // joueurs se détachent au lieu de se fondre dans un aplat bleu nuit.
    hemi.intensity = THREE.MathUtils.lerp(HEMI_MAX * 0.8 + 0.6, HEMI_DAY, daylight);
    // ÉCLAIRS d'orage : calés sur Date.now() (mêmes éclairs chez tous). Une
    // tranche de 14 s sur trois environ en porte un : deux pulsations
    // rapprochées qui blanchissent le ciel et la lumière ambiante, puis le
    // tonnerre un peu après. Seulement sous un vrai orage (arène, grosse averse).
    {
      const now = Date.now();
      const slot = Math.floor(now / 14000);
      const h = ((slot * 2654435761) >>> 8 & 1023) / 1023;
      let flash = 0;
      if (env.storm > 0.6 && h < 0.36) {
        const t = (now % 14000) / 1000 - (2 + h * 20); // instant de l'éclair dans la tranche
        if (t > 0 && t < 0.5) {
          flash = Math.max(Math.exp(-t * 16), t > 0.16 ? 0.75 * Math.exp(-(t - 0.16) * 12) : 0);
          if (lastBoltSlot !== slot) {
            lastBoltSlot = slot;
            setTimeout(() => audio.thunder(1 - h / 0.36), 500 + h * 3500); // éclair proche = tonnerre tôt et sec
          }
        }
      }
      env.flash = flash;
      if (flash > 0.01) {
        hemi.intensity += 2.4 * flash;
        _stormColor.setRGB(0.82, 0.88, 1);
        u.topColor.value.lerp(_stormColor, flash * 0.55);
        u.midColor.value.lerp(_stormColor, flash * 0.7);
        u.horizonColor.value.lerp(_stormColor, flash * 0.6);
        scene.fog.color.lerp(_stormColor, flash * 0.45);
        scene.background.copy(scene.fog.color);
      }
    }
    sun.intensity = SUN_MAX * daylight + 1.05 * env.night; // clair de lune la nuit
    sun.color.copy(ENV_DAY.sun).lerp(DUSK_TINT, dusk * 0.7)
      .lerp(ENV_NIGHT.sun, env.night);
    if (sk > 0.001) {
      // Soleil voilé : moins de lumière directe (ombres douces), ciel gris
      // qui éclaire davantage — le contraste vient de l'étalonnage
      hemi.color.lerp(_stormColor.copy(ENV_STORM.hemiSky).multiplyScalar(sLum), sk * 0.8);
      sun.intensity *= 1 - 0.55 * sk;
      sun.color.lerp(ENV_STORM.sun, sk * 0.5 * daylight);
    }
    if (ok > 0.001) {
      // couvert : soleil voilé (ombres pâles), ciel qui éclaire tout
      hemi.color.lerp(_stormColor.copy(ENV_GRIS.hemiSky).multiplyScalar(sLum), ok * 0.85);
      sun.intensity *= 1 - 0.62 * ok;
      sun.color.lerp(ENV_GRIS.sun, ok * 0.7 * daylight);
    }
    // ARÈNE : projecteurs de stade. La nuit sous l'orage, on n'y voyait plus
    // ni les conteneurs ni les adversaires — plancher de lumière (ciel froid
    // + direction), sans vraie lampe ajoutée ; le ciel, lui, reste nocturne.
    // NUIT NÉON (07/12/2026, demande de Polo : le rendu des shooters
    // « Unreal » de la référence) : quelle que soit l'heure en ville, l'arène
    // vit de nuit — ciel et brume bleu pétrole, lumière froide venue d'en
    // haut (les projecteurs de toit), rebond assez fort pour garder les
    // adversaires lisibles. Tubes, faisceaux, brume et braises :
    // world/arenaNeon.js. env.night/daylight NE changent PAS (ils pilotent la
    // ville, les invasions, les marchés…) : seules les couleurs sont forcées.
    if (ctx.inHiFi) {
      const f = env.flash ?? 0;
      u.topColor.value.copy(ARENA_NIGHT.top);
      u.midColor.value.copy(ARENA_NIGHT.mid);
      u.horizonColor.value.copy(ARENA_NIGHT.horizon);
      u.starAmount.value = 0;
      u.dayAmount.value = 0;
      scene.fog.color.copy(ARENA_NIGHT.fog);
      if (f > 0.01) {
        _stormColor.setRGB(0.62, 0.78, 1);
        u.topColor.value.lerp(_stormColor, f * 0.5);
        u.midColor.value.lerp(_stormColor, f * 0.6);
        scene.fog.color.lerp(_stormColor, f * 0.35);
      }
      scene.background.copy(scene.fog.color);
      hemi.color.copy(ARENA_NIGHT.hemiSky);
      hemi.groundColor.copy(ARENA_NIGHT.hemiGround);
      hemi.intensity = HEMI_DAY * 0.62 + 2.4 * f;
      sun.color.copy(ARENA_NIGHT.key);
      sun.intensity = ARENA_SUN;
      renderer.toneMappingExposure = 1.2;
      // (monde procédural : brume linéaire — resserrée de même)
      if (scene.fog.isFog) { scene.fog.near = 6; scene.fog.far = 170; }
    } else if (scene.fog.isFog && scene.fog.far === 170) {
      scene.fog.near = 130; scene.fog.far = 540;
    }
    // (NE PAS toucher à sun.castShadow en jeu : le nombre d'ombres fait partie de chaque shader. Coupé à la nuit tombée, il refaisait compiler
    // toute la ville d'un coup, 7 s d'image figée relevées sur la tablette, une fois par soir. La nuit, on ne redessine plus la carte d'ombre et
    // on sort sa projection du cadre : même image, mêmes shaders, rien à lire.)
    ombresVues = shadowsEnabled && (daylight > 0.04 || Boolean(ctx.inHiFi));
    fill.intensity = FILL_MAX * daylight + 0.22 * env.night;
    fill.color.copy(hemi.color).lerp(sun.color, 0.25);

    // La lumière vient du soleil le jour, de la lune la nuit. La lune suit
    // exactement l'orbite opposée au lieu d'utiliser une direction fixe.
    if (ctx.inHiFi) _lightDir.copy(ARENA_KEY_DIR); // projecteurs de toit (nord-ouest, haut)
    else if (elev >= 0.02) _lightDir.copy(env.sunDir);
    else _lightDir.copy(env.sunDir).multiplyScalar(-1);
    env.lightDir = _lightDir;
    // LIEU CLOS (fort du Mont Thou, world/fort) : ni soleil ni nuit, la lumière de la salle
    if (ctx.lieuClos?.k > 0.002) {
      const L = ctx.lieuClos, k = L.k;
      hemi.color.lerp(L.hemi, k); hemi.groundColor.lerp(_envColor.copy(L.hemi).multiply(L.sol), k); hemi.intensity += (L.i - hemi.intensity) * k;
      sun.intensity *= 1 - k; fill.intensity += (L.cleI - fill.intensity) * k; fill.color.lerp(L.cle, k);
      renderer.toneMappingExposure += (L.expo - renderer.toneMappingExposure) * k;
    }
    ctx.ambianceMonde?.({ hemi, sun, fill, lightDir: _lightDir, renderer, env, dome: u }); // (la forêt des Veilleurs a sa lumière à elle)
    envMap.update(u.topColor.value, u.horizonColor.value, _lightDir, ctx.inHiFi ? 0.15 : daylight);
    // Halo du soleil dans la brume, plus marqué au ras de l'horizon (aube,
    // crépuscule) où l'on regarde à travers le plus d'air
    setAtmosphere(env.sunDir, u.sunTint.value, ctx.inHiFi ? 0 : daylight * (0.75 + 0.5 * dusk));
    post.setNight(env.night);
    post.setStorm(env.storm);
    post.setArena(ctx.inHiFi ? 1 : 0);
    if (Boolean(ctx.inHiFi) !== arenaDef) { arenaDef = Boolean(ctx.inHiFi); applyRenderScale(); }

    // Astres visibles : orbite centrée sur Lyon et assez large pour que les
    // levers/couchers aient lieu AU-DELÀ des limites jouables. Avant, les
    // astres restaient à 620 m du joueur et pouvaient donc surgir au milieu
    // du Grand Lyon quand on se déplaçait sur la carte.
    const astroRadius = Math.max(900, (ctx.worldBound ?? 500) * 1.55);
    // L'éloignement ne doit pas réduire leur taille apparente : on compense
    // proportionnellement la taille des sphères et de leurs halos.
    const astroScale = astroRadius / 620;
    // Les astres sont accrochés au JOUEUR (pas à l'origine) : leur direction
    // apparente est la même partout sur la carte, et coïncide exactement
    // avec le disque du dôme de ciel (qui suit lui aussi le joueur) — sinon
    // la parallaxe faisait voir DEUX soleils loin de Bellecour.
    // (depuis la CAMÉRA : en avion ou vue de dos elle n'est pas au joueur)
    const eye = camera.position;
    sunMesh.position.copy(eye).addScaledVector(env.sunDir, astroRadius);
    sunMesh.scale.setScalar(astroScale);
    sunMesh.visible = elev > -0.12 && !ctx.inHiFi;
    halo.position.copy(sunMesh.position);
    halo.scale.setScalar(220 * astroScale);
    // (ciel couvert ou dans la couche : plus de disque à travers les nuages)
    const net = ctx.ambianceMonde ? 0 : 1 - Math.min(1, Math.max(env.overcast ?? 0, env.storm ?? 0) * 1.25);
    sunMesh.material.opacity = net; if (net < 0.02) sunMesh.visible = false;
    halo.material.opacity = Math.max(0, Math.min(1, elev * 3 + 0.25)) * (0.25 + 0.75 * net);
    halo.visible = sunMesh.visible;
    moonMesh.position.copy(eye).addScaledVector(env.sunDir, -astroRadius);
    moonMesh.scale.setScalar(astroScale * 1.5);
    moonMesh.visible = elev < 0.1 && !ctx.inHiFi && !ctx.ambianceMonde;
    moonHalo.position.copy(moonMesh.position);
    moonHalo.scale.setScalar(120 * astroScale);
    moonHalo.material.opacity = THREE.MathUtils.clamp(-elev * 2 + 0.25, 0.18, 0.48);
    moonHalo.visible = moonMesh.visible;
  }

  // --- Progression : XP, niveaux, succès ---
  const progress = createProgress({
    onXp: (xp, opts) => ui.setXp(xp, opts),
    onUnlock: (a) => ui.achievementUnlocked(a),
  });
  ui.bindProgress(progress);
  progress.refresh(); // restaure la barre d'XP et les succès déjà gagnés

  // --- Défis quotidiens : 3 objectifs (tag/duel/arcade) + série façon
  // Wordle. `applyDaily` réagit aux réponses serveur (POST /tags, /scores,
  // ou message ws 'daily' pour les kills PvP) — toujours la même forme
  // { status, justCompleted, streakBonus }.
  function applyDaily(result) {
    if (!result?.status) return;
    ui.setDaily(result.status);
    for (const type of result.justCompleted ?? []) {
      const c = result.status.challenges.find((x) => x.type === type);
      if (c) ui.toast(`✅ Défi accompli : ${c.icon} ${c.label}`);
    }
    if (result.streakBonus) {
      const n = result.status.streak;
      ui.toast(`🔥 Série de ${n} jour${n > 1 ? 's' : ''} ! +60 XP — reviens demain !`);
      ui.spawnConfetti(30);
      audio.reward();
      progress.refresh();
    } else if (result.justCompleted?.length) {
      audio.reward();
    }
  }
  apiFetch('/daily').then((s) => ui.setDaily(s)).catch(() => {});

  const shell = createGameShell({
    onToast: ui.toast,
    onXp: (xp, xpGain) => {
      ui.setXp(xp);
      audio.reward();
      if (xpGain) ui.toast(`+${xpGain} XP`);
      progress.refresh();
    },
    onDaily: applyDaily,
  });
  // Panneaux « idées » et « bugs » : façade de la salle, menu ☰ → Social (ui/idees.js)
  const idees = createIdees({ ctx, ui, net, audio, getInfo: () => { const p = ctx.playerPos?.(); return `${ctx.ville ?? 'lyon'} · ${p ? `${Math.round(p.x)}, ${Math.round(p.z)}` : '?'} · ${quality.level} · ${IS_TOUCH ? 'tactile' : 'clavier'}`; } });
  ctx.idees = idees;
  const arcade = buildArcade(ctx, {
    onPlayGame: (game) => shell.open(game),
    onOpenCreator: () => ui.openCreator(),
    onIdees: (kind) => idees.open(kind),
  });
  arcade.syncMachines(state.games);
  idees.surChange((liste) => { arcade.peindrePanneaux(liste); arcade.pionniers?.relire(); });

  // (monde hors de Lyon : ni stand de tir, ni pétanque, ni parkour de Bellecour)
  // (sauf le stand de tir de la montée du Mont Verdun : world/standVerdun.js)
  const stand = ctx.montsDor?.stand;
  if (stand) Object.assign(RANGE, stand.range);
  const range = ctx.ville && !stand ? { update() {} } : buildRange(RANGE.rot ? rotatedCtx(ctx, RANGE.rot.cx, RANGE.rot.cz, RANGE.rot.yaw, stand?.y ?? 0) : ctx, {
    onEquipWeapon: () => weapon.toggle(true),
    onSessionEnd: async ({ score, hits, shots, accuracy }) => {
      ui.setRange(null);
      ui.toast(`Stand de tir terminé : ${score} pts · ${hits}/${shots} touches · précision ${accuracy}%`);
      try {
        const res = await apiFetch('/scores', {
          method: 'POST',
          body: JSON.stringify({ gameId: 'shooting-range', score, accuracy }),
        });
        if (res.xp != null) {
          ui.setXp(res.xp);
          audio.reward();
        }
        applyDaily(res.daily);
        progress.refresh();
      } catch (err) {
        ui.toast('Score non enregistré : ' + err.message);
      }
    },
  });

  // --- Joueur, arme, distants, tags ---
  const controls = createControls(
    camera, renderer.domElement, ctx.colliders,
    // y = pieds du joueur : sous un pont au-dessus des voies on garde le sol
    // (passagesSup.js lit ctx.solY)
    (x, z, y) => {
      ctx.solY = y;
      const h = ctx.terrainHeight?.(x, z) ?? 0;
      ctx.solY = undefined;
      return h;
    }
  );
  if (ctx.waterGuard) controls.setWaterGuard(ctx.waterGuard); // parapet des quais (ville OSM)
  // monde hors de Lyon : départ au centre du bourg
  if (ctx.villeSpawn) controls.teleport(ctx.villeSpawn.x, ctx.villeSpawn.y, ctx.villeSpawn.z, ctx.villeSpawn.ry);
  // Chute libre après un saut d'avion : la voile est un visuel local (les
  // autres joueurs te voient simplement tomber), la mort est arbitrée par
  // le serveur via le canal « ouch » (cause 'chute' → dégâts plafonnés 100).
  controls.setSkydiveHooks({
    onParachute: () => {
      ui.toast('🪂 Voile ouverte ! Dirige-toi avec ZQSD (ou le joystick).');
      navigator.vibrate?.(25);
    },
    onFallDeath: () => {
      net.send({ t: 'ouch', dmg: 100, by: 'la gravité lyonnaise', cause: 'chute' });
      ui.damageFlash(true);
      audio.crash();
      navigator.vibrate?.([90, 40, 140]);
    },
  });
  // Voile de parachute : demi-coupole rayée + suspentes, posée au-dessus du
  // joueur tant que la voile est ouverte.
  const parachute = makeParachuteModel(); // même voile que celle des autres (equipement.js)
  scene.add(parachute);
  const tutorial = createTutorial({ isTouch: IS_TOUCH });
  // Hook de debug (derrière ?debug) : téléportation/inspection pour les tests
  if (new URLSearchParams(location.search).has('debug')) {
    window.__game = { controls, ctx, state, camera, ui, renderer, quality, post };
    // État de la résolution dynamique, lisible par les tests automatisés
    window.__game.perf = {
      get renderScale() { return renderScale; }, definition(k, ag = agrandi) { renderScale = k; agrandi = ag; applyRenderScale(); }, // (bancs)
      get fpsValue() { return fpsValue; },
      get dynCooldown() { return dynCooldown; },
    };
  }
  // Distance du premier mur ou du sol le long d'un rayon. Mutualisée entre
  // l'arme à pied et les mitrailleuses de bord.
  const solidAt = (x, y, z) => {
    if (y <= (ctx.terrainHeight?.(x, z) ?? 0)) return true;
    for (const b of ctx.colliders.nearby(x, z, 1)) {
      // boîte droite exprès (pas colShape.js) : la marche de rayon avance
      // par 1,5 m et traverserait un tronçon de 50 cm ; snapToWall recale
      // ensuite l'impact sur la vraie façade
      if (x > b.minX && x < b.maxX && y > b.minY && y < b.maxY &&
          z > b.minZ && z < b.maxZ) return true;
    }
    return false;
  };
  ctx.worldHit = (o, d, m) => worldHitDistance(o, d, m); // (marquage de l'arène)
  const worldHitDistance = (origin, dir, maxDist) => {
    // béton de la démolition : test exact sur les morceaux (la marche par
    // 1,5 m traverserait un mur de 50 cm deux fois sur trois)
    const extra = Math.min(ctx.rayExtra?.(origin, dir, maxDist) ?? Infinity, ctx.rayDebris?.(origin, dir, maxDist) ?? Infinity); // (+ gravats des façades)
    if (extra < Infinity) maxDist = Math.min(maxDist, extra);
    for (let d = 1; d < maxDist; d += 1.5) {
      if (!solidAt(origin.x + dir.x * d, origin.y + dir.y * d, origin.z + dir.z * d)) continue;
      // Affinage par dichotomie : l'impact tombe SUR la surface (à 2 cm),
      // plus jusqu'à 1,5 m dedans — les trous de balle en dépendent
      let lo = Math.max(0, d - 1.5), hi = d;
      for (let k = 0; k < 6; k++) {
        const mid = (lo + hi) / 2;
        if (solidAt(origin.x + dir.x * mid, origin.y + dir.y * mid, origin.z + dir.z * mid)) hi = mid;
        else lo = mid;
      }
      return lo;
    }
    return extra;
  };
  // Sur quoi une balle a-t-elle tapé ? → { normal, kind } ou null (rien de
  // solide à moins de 30 cm : en l'air, ou sur un personnage)
  const _sn = new THREE.Vector3();
  // VRAIS MURS : les boîtes de collision des immeubles sont alignées sur les
  // axes alors que les façades de Lyon sont en biais — l'impact tombait sur
  // la boîte, jusqu'à plusieurs dizaines de centimètres devant le mur
  // (« trous de balle qui flottent »). On recale donc le point sur le tracé
  // réel de la façade (ctx.wallFlat, index en grille de 8 m bâti au 1er tir).
  let wallGrid = null;
  const WG = 8;
  const snapToWall = (p) => {
    const W = ctx.wallFlat;
    if (!W) return false;
    if (!wallGrid) {
      wallGrid = new Map();
      for (let i = 0; i < W.length; i += 6) {
        const len = Math.hypot(W[i + 2] - W[i], W[i + 3] - W[i + 1]);
        const n = Math.max(1, Math.ceil(len / (WG / 2)));
        let last = null;
        for (let k = 0; k <= n; k++) {
          const key = Math.floor((W[i] + (W[i + 2] - W[i]) * k / n) / WG) * 4096 + Math.floor((W[i + 1] + (W[i + 3] - W[i + 1]) * k / n) / WG);
          if (key === last) continue;
          last = key;
          let l = wallGrid.get(key);
          if (!l) wallGrid.set(key, (l = []));
          l.push(i);
        }
      }
    }
    let best = 1.6 * 1.6, bx = 0, bz = 0, bi = -1;
    const cx = Math.floor(p.x / WG), cz = Math.floor(p.z / WG);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const l = wallGrid.get(gx * 4096 + gz);
        if (!l) continue;
        for (const i of l) {
          if (p.y < W[i + 4] - 0.2 || p.y > W[i + 5] + 0.2) continue;
          const ex = W[i + 2] - W[i], ez = W[i + 3] - W[i + 1];
          const t = Math.max(0, Math.min(1, ((p.x - W[i]) * ex + (p.z - W[i + 1]) * ez) / (ex * ex + ez * ez || 1)));
          const qx = W[i] + ex * t, qz = W[i + 1] + ez * t;
          const d2 = (p.x - qx) ** 2 + (p.z - qz) ** 2;
          if (d2 < best) { best = d2; bx = qx; bz = qz; bi = i; }
        }
      }
    }
    if (bi < 0) return false;
    // normale du mur, du côté de celui qui regarde
    const ex = W[bi + 2] - W[bi], ez = W[bi + 3] - W[bi + 1], len = Math.hypot(ex, ez) || 1;
    let nx = -ez / len, nz = ex / len;
    if ((camera.position.x - bx) * nx + (camera.position.z - bz) * nz < 0) { nx = -nx; nz = -nz; }
    p.x = bx; p.z = bz;
    _sn.set(nx, 0, nz);
    return true;
  };
  const surfaceAt = (p) => {
    let best = 0.3, kind = null, face = null, car = false;
    const g = ctx.terrainHeight?.(p.x, p.z) ?? 0;
    if (Math.abs(p.y - g) < best) { best = Math.abs(p.y - g); _sn.set(0, 1, 0); kind = 'sol'; }
    else if (snapToWall(p)) return { normal: _sn, kind: 'mur' };
    for (const b of ctx.colliders.nearby(p.x, p.z, 1)) {
      if (p.x < b.minX - 0.3 || p.x > b.maxX + 0.3 || p.y < b.minY - 0.3 || p.y > b.maxY + 0.3 ||
          p.z < b.minZ - 0.3 || p.z > b.maxZ + 0.3) continue;
      const faces = [
        [Math.abs(p.x - b.minX), -1, 0, 0], [Math.abs(p.x - b.maxX), 1, 0, 0],
        [Math.abs(p.y - b.maxY), 0, 1, 0], [Math.abs(p.y - b.minY), 0, -1, 0],
        [Math.abs(p.z - b.minZ), 0, 0, -1], [Math.abs(p.z - b.maxZ), 0, 0, 1],
      ];
      for (const [d, nx, ny, nz] of faces) {
        if (d < best) { best = d; _sn.set(nx, ny, nz); kind = b.metal ? 'metal' : 'mur'; face = b; car = !!b.car; }
      }
    }
    // voiture : boîte grossière autour d'une carrosserie tournée → pas de
    // trou (il flotterait à côté), juste les étincelles
    if (car) return null;
    // le trou se pose SUR la face de la boîte, pas là où la marche du rayon
    // s'est arrêtée
    if (face) {
      if (_sn.x) p.x = _sn.x < 0 ? face.minX : face.maxX;
      else if (_sn.y) p.y = _sn.y < 0 ? face.minY : face.maxY;
      else p.z = _sn.z < 0 ? face.minZ : face.maxZ;
    }
    return kind ? { normal: _sn, kind } : null;
  };
  // APPUI de l'arme : à l'épaule et à l'arrêt, y a-t-il de quoi la caler ?
  //  'ledge'  = un rebord devant soi, un peu sous l'œil (glissière, caisse,
  //             muret — debout ou accroupi selon sa hauteur)
  //  'wall-l' / 'wall-r' = un angle de mur contre l'épaule, la vue dégagée
  // Cherché 8 fois par seconde dans les boîtes de collision proches.
  let mountKind = null, mountAt = 0;
  function findMount() {
    const now = performance.now();
    if (now < mountAt) return mountKind;
    mountAt = now + 125;
    mountKind = null;
    if (!state.weaponEquipped || weapon.adsAmount < 0.5 || !controls.onGround || controls.speed() > 1.3 ||
        controls.vehicle || controls.flying) return null;
    const p = controls.position, ey = camera.position.y, yaw = controls.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const near = ctx.colliders.nearby(p.x, p.z, 1.6);
    const at = (x, z, test) => near.some((b) => touchesXZ(b, x, z) && test(b));
    const solidAtEye = (x, z) => at(x, z, (b) => b.minY < ey && b.maxY > ey);
    for (const d of [0.5, 0.8]) {
      const x = p.x + fx * d, z = p.z + fz * d;
      if (solidAtEye(x, z)) break;
      if (at(x, z, (b) => b.maxY > ey - 0.5 && b.maxY < ey - 0.07 && b.minY < b.maxY - 0.3)) { mountKind = 'ledge'; return mountKind; }
    }
    if (solidAtEye(p.x + fx * 0.9, p.z + fz * 0.9)) return null; // nez au mur : rien à viser
    for (const side of [-1, 1]) {
      const x = p.x + rx * side * 0.55 + fx * 0.2, z = p.z + rz * side * 0.55 + fz * 0.2;
      if (at(x, z, (b) => b.minY < ey - 0.3 && b.maxY > ey + 0.05)) { mountKind = side < 0 ? 'wall-l' : 'wall-r'; return mountKind; }
    }
    return null;
  }
  // SE PENCHER (07/12/2026) : à l'épaule, à l'arrêt, le nez contre un mur
  // mais un côté libre tout près → l'œil sort de ce côté (controls.setLean).
  // Le tir part de l'œil : se pencher, c'est vraiment tirer depuis l'angle.
  let peekAt = 0, peekSide = 0;
  function findPeek() {
    const now = performance.now();
    if (now < peekAt) return peekSide;
    peekAt = now + 120;
    peekSide = 0;
    if (!state.weaponEquipped || weapon.adsAmount < 0.6 || !controls.onGround || controls.speed() > 2 ||
        controls.vehicle || controls.flying) return 0;
    const p = controls.position, ey = camera.position.y, yaw = controls.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const near = ctx.colliders.nearby(p.x, p.z, 1.8);
    const solid = (x, z) => near.some((b) => b.minY < ey && b.maxY > ey && touchesXZ(b, x, z));
    if (!solid(p.x + fx * 0.75, p.z + fz * 0.75)) return 0; // rien devant les yeux
    const open = [-1, 1].filter((side) => !solid(p.x + rx * side * 0.6 + fx * 0.9, p.z + rz * side * 0.6 + fz * 0.9) &&
      !solid(p.x + rx * side * 0.5, p.z + rz * side * 0.5));
    if (open.length === 1) peekSide = open[0];
    return peekSide;
  }
  // AIDE À LA VISÉE « ROTATION » (tactile et manette seulement, façon CoD) :
  // quand on bouge ou qu'on vise et qu'un ennemi passe près du réticule, la
  // visée le suit un peu (jamais à la souris, jamais au fusil de précision).
  // La friction et l'aimantation des balles existent déjà (weapon.js).
  const _aaP = new THREE.Vector3(), _aaC = new THREE.Vector3(), _aaF = new THREE.Vector3();
  let aaTarget = null, aaScan = 0;
  function aimAssist(dt) {
    if (!(IS_TOUCH || state.gamepadActive) || !state.weaponEquipped || weapon.spec?.sniper || weapon.spec?.melee ||
        controls.vehicle || state.killcam || state.overlayOpen) { aaTarget = null; return; }
    const active = controls.isMoving() || performance.now() - (state.lookAt ?? 0) < 350 || weapon.adsAmount > 0.3;
    if (!active) return;
    camera.getWorldPosition(_aaC);
    camera.getWorldDirection(_aaF);
    aaScan -= dt;
    if (aaScan <= 0) {
      aaScan = 0.1;
      aaTarget = null;
      let best = weapon.adsAmount > 0.5 ? 0.13 : 0.09;
      for (const id of remotes.ids()) {
        if (ctx.inHiFi && !remotes.isFoe?.(id)) continue;
        const p = remotes.getPos(id);
        if (!p || p.y < -10) continue;
        _aaP.set(p.x, p.y + 1.15, p.z).sub(_aaC);
        const d = _aaP.length();
        if (d < 1 || d > 70) continue;
        const ang = Math.acos(Math.min(1, _aaP.dot(_aaF) / d));
        if (ang > best) continue;
        if (worldHitDistance(_aaC, _aaP.clone().normalize(), d) < d - 0.5) continue;
        best = ang; aaTarget = id;
      }
    }
    if (!aaTarget) return;
    const p = remotes.getPos(aaTarget);
    if (!p) { aaTarget = null; return; }
    _aaP.set(p.x, p.y + 1.15, p.z).sub(_aaC);
    const wantYaw = Math.atan2(-_aaP.x, -_aaP.z);
    const wantPitch = Math.atan2(_aaP.y, Math.hypot(_aaP.x, _aaP.z));
    let dy = wantYaw - controls.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    const dp = wantPitch - camera.rotation.x;
    const k = Math.min(1, dt * (weapon.adsAmount > 0.5 ? 5 : 2.6));
    controls.nudgeLook(dy * k, dp * k * 0.6);
  }
  // point rouge holographique (accessoire « optique », armurier de l'arène)
  const opticEl = document.createElement('div');
  opticEl.id = 'optic-dot';
  document.body.appendChild(opticEl);

  // chargé CACHÉ derrière le monde où l'on vole ou roule (cadre.js) : on rend la main entre les gros morceaux
  // (armes, mains sculptées : des blocs de 200 ms à 1 s, sentis en plein vol — 27/12/2026)
  const souffler = () => (cadre.enAttente ? yieldTask() : null);
  if (cadre.enAttente) await souffler();
  const weapon = createWeapon(camera, scene, ctx.shootables, {
    onGagDeath: () => net.send({ t: 'ouch', cause: 'curiosite', dmg: 100 }),
    interludeRandom: () => (tenue().sobre ? 0.5 : Math.random()), // (ni gag ni panne en poilu)
    interludeJam: () => !ctx.inHiFi && !state.driving, // pas de panne en match
    onAmmoChange: (ammo, reloading, spec, duo) => ui.setAmmo(ammo, reloading, state.weaponEquipped, spec, duo),
    onShot: (a, b, silenced) => {
      ctx.bruit?.(a[0], a[2], silenced ? 14 : 55); // les zombies entendent (world/invasion.js)
      net.send(silenced ? { t: 'shot', a, b, s: 1 } : { t: 'shot', a, b });
      // la détonation fait s'envoler les pigeons du coin
      ctx.scareBirds?.(a[0] ?? a.x, a[2] ?? a.z, 30);
    },
    onFleur: (a, b, objet) => ctx.pistil?.tirer(a, b, objet), // (Pistil-Pop : world/pistil.js)
    onRocketExplosion: (point) => ctx.onRocketExplosion?.(point),
    onRocketFired: (a, b) => ctx.onRocketFired?.(a, b), // (démolition : world/demolition.js)
    getGroundY: () => controls.position.y,
    onWeaponChange: (spec) => ui.toast(`${spec.emoji} ${spec.nom}`, 1500),
    // Les tirs s'arrêtent sur les murs et le sol (boîtes de collision) :
    // marche de rayon grossière, appelée une fois par coup tiré
    worldHit: worldHitDistance,
    // Recul : la visée monte à chaque coup (weapon.js dose, controls applique)
    onKick: (dp, dy) => controls.kick(dp, dy),
    surfaceAt,
    // Arène : la balle croise un fût explosif (test rayon / boîte exact : la
    // marche de rayon de `worldHit`, par pas de 1,5 m, passe à travers un
    // objet aussi mince) → le serveur décide s'il saute
    onBullet: (o, d, dist) => {
      state.tireA = performance.now(); // (un tir arrête l'emote, world/emotes.js)
      if (!ctx.inHiFi) return;
      // autres cibles de l'arène (Guignols cachés du mode zombies, zegg.js…)
      if (ctx.bulletHooks) for (const f of ctx.bulletHooks) f(o, d, dist);
      // néon frôlé : il grésille et s'éteint quelques secondes (arenaNeon.js)
      const np = ctx.neonHit?.(o, d, dist);
      if (np) {
        weapon.fx.spawnImpact(np);
        const dd = np.distanceTo(controls.position);
        audio.neonPop?.(Math.max(0.15, 1 - dd / 60));
      }
      if (!ctx.arenaFuts) return;
      for (const b of ctx.arenaFuts.boxes) {
        let t0 = 0, t1 = dist + 0.3, ok = true;
        for (const [p, v, lo, hi] of [[o.x, d.x, b.minX, b.maxX], [o.y, d.y, b.minY, b.maxY], [o.z, d.z, b.minZ, b.maxZ]]) {
          if (Math.abs(v) < 1e-6) { if (p < lo || p > hi) { ok = false; break; } continue; }
          let a = (lo - p) / v, c = (hi - p) / v;
          if (a > c) [a, c] = [c, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, c);
          if (t0 > t1) { ok = false; break; }
        }
        if (ok && ctx.arenaFuts.live(b.fut)) { net.send({ t: 'fut', i: b.fut }); return; }
      }
    },
    // Lunette du fusil de précision : overlay + réticule masqué en visée
    onScope: (zoom) => {
      ui.setScope(zoom);
      ui.showCrosshair(zoom == null);
    },
  });
  // Les armes déjà ramassées lors d'une précédente session reviennent dans
  // l'inventaire sans être automatiquement sorties au démarrage.
  for (const item of state.inventory) {
    if (item.startsWith('weapon:')) weapon.give(item.slice(7), { equip: false });
  }
  ctx.pistil = createPistil(ctx, { audio, surfaceAt, position: () => controls.position }); ctx.updatables.push((dt) => ctx.pistil.update(dt));
  if (ctx.pistil.gagne()) {
    weapon.give('pistil', { equip: false });
    try { if (VILLE !== 'foret' && !localStorage.getItem('lyon_pistil_vu')) { localStorage.setItem('lyon_pistil_vu', '1'); setTimeout(() => ui.toast('🌸 Tu as gardé le Pistil-Pop de la forêt : il est dans la roue des armes', 7000), 9000); } } catch { /* navigation privée */ }
  }
  weapon.restaurer(); // ses deux armes de la dernière fois (player/paire.js)
  // roue des armes : appui long sur le bouton d'armes, 2 maintenu, Y maintenu (ui/roueArmes.js)
  const roueArmes = createRoueArmes({ weapon, libre: () => !state.overlayOpen && !state.chatOpen && !state.photoMode && !state.sansArme && !controls.flying && !(controls.vehicle && !state.weaponEquipped) });
  if (window.__game) { // hooks de debug (?debug)
    window.__game.lodEntries = lodEntries; // empreinte du monde (bancs)
    window.__game.weapon = weapon;
    window.__game.net = net;
    Object.assign(window.__game, { state, fovBord: setFovBordH });
  }
  let lastHit = { id: null, headshot: false, at: 0 }; // pour le son d'élimination
  const gore = createGore(scene, { groundAt: (x, z) => ctx.terrainHeight?.(x, z) ?? 0 });
  ctx.updatables.push((dt) => gore.update(dt));
  let equipage = null; // places à bord des hélicoptères (world/equipage.js)
  const remotes = createRemotePlayers(scene, ctx.shootables, {
    gore,
    sol: (x, z) => ctx.terrainHeight?.(x, z) ?? 0,
    getNuit: () => env?.night ?? 0, monde: () => ctx,
    getListenerPos: () => controls.position, // enceintes des autres joueurs
    neigeSous: (p) => ctx.neigeSous?.(p) ?? 0,
    getListenerYaw: () => controls.yaw, // pas des autres : gauche / droite, devant / derrière
    onHitRemote: (id, hit, headshot) => {
      lastHit = { id, headshot, at: performance.now() };
      ctx.lastHit = lastHit;
      audio.hitmarker(headshot);
      ui.hitmarker(headshot);
      navigator.vibrate?.(headshot ? 30 : 18);
      if (equipage?.ensemble(id)) return; // (même hélicoptère : on ne se blesse pas entre soi)
      // Les mitrailleuses de bord ne dépendent jamais de l'arme rangée du
      // personnage. Le Rafale frappe un peu plus fort que le coucou.
      let dmg = hit?.jetpack ? 9
        : hit?.obus ? 100
        : hit?.aircraft ? (hit.jet ? 32 : 25)
          : weapon.damageAt(hit?.distance ?? 0); // (les dégâts baissent avec la distance)
      // Tir à la tête : ×1,5, borné au plafond serveur des armes légères
      // (55) — le fusil de précision (100) n'en a pas besoin.
      if (headshot && dmg < 55) dmg = Math.min(55, Math.round(dmg * 1.5));
      // Kar98k : une balle dans la tête suffit (deux au corps)
      if (headshot && weapon.headKill && !hit?.aircraft && !hit?.jetpack) dmg = 100;
      // m: 1 = coup de lame (le bouclier n'en arrête que 60 %, mais toutes les balles)
      const melee = weapon.spec?.melee && !hit?.aircraft && !hit?.jetpack;
      // roquette ou obus au but : l'appareil visé ne l'encaisse pas comme une balle (server/src/coques.js)
      const lourd = hit?.roquette || hit?.obus || (weapon.spec?.rocket && !hit?.aircraft && !hit?.jetpack);
      net.send(melee ? { t: 'hit', target: id, dmg, m: 1 } : lourd ? { t: 'hit', target: id, dmg, r: 1 } : { t: 'hit', target: id, dmg });
    },
  });
  ctx.netSend = (m) => net.send(m); ctx.autresJoueurs = () => remotes.ids().map((id) => remotes.getPos(id)).filter(Boolean);
  ctx.autresAvions = remotes.avions; // radar du Rafale
  if (window.__game) window.__game.remotes = remotes; // hook de debug
  const planeRaycaster = new THREE.Raycaster();
  ctx.onPlaneVolley = (origins, direction, aircraft) => {
    if (state.overlayOpen || state.photoMode || state.sanctuary) return;
    const range = aircraft.helico ? 700 : aircraft.jet ? 900 : 400;
    const hitObjects = new Set();
    let relayEnd = null;
    for (const origin of origins) {
      planeRaycaster.set(origin, direction);
      planeRaycaster.far = range;
      const wallD = worldHitDistance(origin, direction, range);
      const hits = planeRaycaster.intersectObjects(ctx.shootables, false);
      let end;
      if (hits.length && hits[0].distance <= wallD) {
        const hit = hits[0];
        end = hit.point.clone();
        hit.aircraft = true;
        hit.jet = Boolean(aircraft.jet || aircraft.helico);
        if (!hitObjects.has(hit.object)) {
          hitObjects.add(hit.object);
          hit.object.userData.onHit?.(hit);
        }
        weapon.fx.spawnImpact(end);
      } else if (wallD <= range) {
        end = planeRaycaster.ray.at(wallD, new THREE.Vector3());
        weapon.fx.spawnImpact(end);
      } else {
        end = planeRaycaster.ray.at(range, new THREE.Vector3());
      }
      weapon.fx.spawnTracer(origin.toArray(), end.toArray(), true);
      relayEnd ??= end;
    }
    if (origins[0] && relayEnd) {
      net.send({ t: 'shot', a: origins[0].toArray(), b: relayEnd.toArray(), aircraft: 1 });
    }
    audio.gunshot();
    navigator.vibrate?.(8);
  };
  // Avions partagés : quand je prends/repose un avion de l'aérodrome, les
  // autres joueurs doivent le voir disparaître/réapparaître au bon endroit
  // et pouvoir le prendre à leur tour (voir world/aviation.js).
  equipage = createEquipage(ctx, { net, remotes, controls, state, audio, camera, touch: IS_TOUCH, moi: () => myNetId });
  if (window.__game) window.__game.equipage = equipage;
  ctx.onPlaneTake = (id) => net.send({ t: 'planeTake', id });
  ctx.onPlanePark = (id, x, z, ry) => net.send({ t: 'planePark', id, x, z, ry });
  // Explosion spécifique des bombes : onde de choc au sol, colonne chaude
  // puis large chapeau de fumée. Les géométries sont partagées et seules les
  // matières (qui doivent pâlir indépendamment) sont propres à chaque nuage.
  const bombClouds = [];
  const bombStemGeo = new THREE.CylinderGeometry(1, 1.35, 1, 12);
  const bombPuffGeo = new THREE.SphereGeometry(1, 10, 7);
  const bombRingGeo = new THREE.RingGeometry(1, 1.12, 40);
  const bombSmokeHot = new THREE.Color(0xd95724);
  const bombSmokeCold = new THREE.Color(0x292d31);
  function removeBombCloud(cloud) {
    scene.remove(cloud.group);
    for (const mat of cloud.materials) mat.dispose();
  }
  function spawnBombMushroom(point, {
    scale = 1, duration = 6.2, baseBurst = true,
  } = {}) {
    if (baseBurst) weapon.fx.spawnExplosion(point);
    const p = Array.isArray(point) ? new THREE.Vector3(...point) : point;
    if (bombClouds.length >= 4) removeBombCloud(bombClouds.shift());

    const smokeMat = new THREE.MeshLambertMaterial({
      color: bombSmokeHot, transparent: true, opacity: 0.9,
      depthWrite: false, side: THREE.DoubleSide,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xffb126, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff5b2d, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide,
    });
    const group = new THREE.Group();
    group.position.copy(p);
    group.scale.setScalar(scale);
    const stem = new THREE.Mesh(bombStemGeo, smokeMat);
    group.add(stem);
    const cap = new THREE.Group();
    const puffLayout = [
      [0, 0, 0, 5.2], [-4.2, -0.2, 0, 3.8], [4.2, 0.1, 0, 4.1],
      [0, 0.5, -3.4, 3.7], [0.5, 0.2, 3.6, 3.9],
      [-2.7, 1.2, -2.5, 3.5], [3.0, 1.0, 2.3, 3.6],
    ];
    for (const [x, y, z, s] of puffLayout) {
      const puff = new THREE.Mesh(bombPuffGeo, smokeMat);
      puff.position.set(x, y, z);
      puff.scale.set(s * 1.25, s * 0.72, s);
      cap.add(puff);
    }
    group.add(cap);
    const glow = new THREE.Mesh(bombPuffGeo, glowMat);
    glow.scale.set(5, 3.5, 5);
    glow.position.y = 2.2;
    group.add(glow);
    const ring = new THREE.Mesh(bombRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;
    group.add(ring);
    // Pas de PointLight : en ajouter/retirer une recompilait TOUS les
    // shaders de la scène (gel à chaque roquette de bazooka). La boule de
    // feu additive (glow) fait l'éclair.
    scene.add(group);
    bombClouds.push({
      group, stem, cap, glow, ring,
      smokeMat, glowMat, ringMat,
      materials: [smokeMat, glowMat, ringMat], age: 0, duration,
    });
  }
  ctx.updatables.push((dt) => {
    for (let i = bombClouds.length - 1; i >= 0; i--) {
      const c = bombClouds[i];
      c.age += dt;
      const t = Math.min(1, c.age / c.duration);
      const rise = 1 - Math.pow(1 - Math.min(1, t * 1.9), 3);
      const stemH = 2 + rise * 22;
      c.stem.scale.set(1.3 + rise * 2.5, stemH, 1.3 + rise * 2.5);
      c.stem.position.y = stemH / 2;
      c.cap.position.y = 8 + rise * 18;
      c.cap.scale.setScalar(0.5 + rise * 1.25 + t * 0.4);
      c.cap.rotation.y += dt * 0.16;
      c.ring.scale.setScalar(2 + Math.min(1, t * 4) * 48);
      c.glow.scale.setScalar(5 + Math.min(1, t * 6) * 8);
      c.smokeMat.color.copy(bombSmokeHot).lerp(bombSmokeCold, Math.min(1, t * 2.1));
      c.smokeMat.opacity = Math.max(0, 0.92 * (1 - Math.pow(t, 2.4)));
      c.glowMat.opacity = Math.max(0, 0.9 * (1 - t * 5));
      c.ringMat.opacity = Math.max(0, 0.72 * (1 - t * 3.2));
      if (t >= 1) {
        removeBombCloud(c);
        bombClouds.splice(i, 1);
      }
    }
  });
  ctx.onPlaneBomb = (point) => {
    spawnBombMushroom(point);
    navigator.vibrate?.([70, 30, 120]);
    net.send({ t: 'bomb', p: point.toArray() });
  };
  // Le bazooka reprend exactement la silhouette de l'explosion du jet,
  // mais à environ un cinquième de sa taille et sur une durée plus courte.
  ctx.onRocketExplosion = (point) => {
    ctx.bruit?.(point.x, point.z, 80);
    spawnBombMushroom(point, { scale: 0.22, duration: 2.8, baseBurst: false });
  };
  const spray = createSpray(scene, camera, ctx.taggables, {
    shootables: ctx.shootables,
    onToast: ui.toast,
    interdit: (x, y, z) => ctx.tagInterdit?.(x, y, z), // salle d'arcade et mur des pionniers
    onModeChange: (on, paintColor) => {
      if (on && state.weaponEquipped) weapon.toggle(false);
      ui.setTagMode(on ? paintColor : null);
    },
    onSaved: (res) => {
      tutorial.tagSaved();
      if (res.xp != null) {
        ui.setXp(res.xp);
        audio.reward();
      }
      progress.refresh();
      applyDaily(res.daily);
      ctx.quartiers?.onTagSaved(res);
    },
  });
  if (!ctx.ville) spray.loadExisting(state.tags);
  else globalThis.__villeHorsLyon = true;
  const tagEditor = createTagEditor({ onToast: ui.toast });
  if (cadre.enAttente) await yieldTask();
  const npcs = createNpcs(ctx, {
    getPlayerPos: () => controls.position,
    onNpcHit: () => {
      audio.hitmarker();
      ui.hitmarker();
      navigator.vibrate?.(14);
    },
  });

  // La garde royale, au pied de Louis XIV (world/gardeRoyale.js) ; ses coups d'épée sont bornés par le serveur
  createGuitareTenue(ctx, { remotes, camera });
  createInstrument(ctx, { net, remotes, camera, notify: ui.toast }); // piano du luthier, guitare partout
  addEventListener('lyon:sansguitare', () => ui.toast('🎸 Il te faut d’abord une guitare : le luthier « Aux Six Cordes » en offre, tout près de Bellecour.', 6000));
  createTenues(ctx, { notify: ui.toast, reward: () => audio.reward() });
  window.addEventListener('lyon:compte', () => ouvrirCompte(ui.toast));
  const garde = createGarde(ctx, {
    onVictoire: () => ctx.tenues.gagner('garde_royal'),
    onHit: () => { audio.hitmarker(); ui.hitmarker(); navigator.vibrate?.(14); },
    onCoup: () => net.send({ t: 'ouch', dmg: 12, by: 'la Garde Royale' }),
  });

  // Armes à ramasser sur la map, du marteau au bazooka (voir world/loot.js)
  if (cadre.enAttente) await yieldTask();
  const loot = buildLoot(ctx, {
    onPickup: (id) => {
      audio.reward();
      rememberInventoryItem(`weapon:${id}`);
      weapon.give(id); // équipe (toast via onWeaponChange) ou recharge
    },
  });

  // La radio portable est désormais un vrai objet à trouver devant la salle
  // d'arcade. Elle rejoint l'inventaire persistant comme les autres objets.
  const radioPickup = buildRadioPickup(ctx, {
    hasItem: (id) => state.inventory.includes(id),
    onPickup: () => {
      state.hasRadio = true;
      rememberInventoryItem('radio');
      audio.reward();
      ui.toast('📻 Radio récupérée ! Elle est dans ton inventaire — touche B pour l’utiliser.');
      ui.spawnConfetti(20);
    },
  });

  // Momo l'armurier, au pied de la Grande Roue : quête persistante qui
  // s'appuie sur les armes déjà enregistrées dans l'inventaire du compte.
  // Encart de quête partagé : mission d'un PNJ d'abord, sinon l'arsenal
  let weaponQuestHud = null, missionQuestHud = null, goneQuestHud = null, lieuQuestHud = null;
  const showQuest = () => ui.setQuest(lieuQuestHud ?? missionQuestHud ?? goneQuestHud ?? weaponQuestHud);
  ctx.setGoneQuest = (q) => { goneQuestHud = q; showQuest(); };
  ctx.setLieuQuest = (q) => { lieuQuestHud = q; showQuest(); }; // histoire du lieu où l'on se trouve (fort)
  ctx.setMissionQuest = (q) => { missionQuestHud = q; showQuest(); };
  buildWeaponQuest(ctx, {
    getStatus: () => state.arsenalQuest,
    hasItem: (id) => state.inventory.includes(id),
    getItemTarget: (id) => id === 'radio'
      ? radioPickup.target(controls.position)
      : loot.nearest(id, controls.position),
    startQuest: async () => {
      const res = await apiFetch('/quests/arsenal', {
        method: 'POST', body: JSON.stringify({ action: 'start' }),
      });
      state.arsenalQuest = res.status;
      return res;
    },
    completeQuest: async () => {
      const res = await apiFetch('/quests/arsenal', {
        method: 'POST', body: JSON.stringify({ action: 'complete' }),
      });
      state.arsenalQuest = res.status;
      if (res.xp != null) ui.setXp(res.xp);
      progress.refresh();
      return res;
    },
    onProgress: (quest) => { weaponQuestHud = quest; showQuest(); },
    onReward: (res) => {
      if (!res.xpGain) return;
      ui.spawnConfetti(36);
      ui.toast(`⭐ Quête terminée : +${res.xpGain} XP`);
      audio.reward();
    },
  });

  // Carte des points d'intérêt (M) : se remplit en explorant
  // PNJ causeurs de plein air + missions confiées par les PNJ (Claude
  // choisit un lieu réel). L'encart de quête montre la mission en priorité.
  createTalkers(ctx);
  createMissions(ctx, {
    ui, audio,
    onXp: (xp) => { ui.setXp(xp); progress.refresh(); },
  });
  // Quête « Le Gone de trop » (bouquiniste → deux murs peints → Guignol →
  // Café des Gones), étapes validées par le serveur
  createGoneQuest(ctx, { onXp: (xp) => { ui.setXp(xp); progress.refresh(); } });

  // Rendez-vous posés sur la carte, vus par tous les joueurs
  const rdv = createRdv(ctx, { send: (m) => net.send(m), notify: ui.toast, myName: () => state.auth?.name });
  net.on('rdv', (msg) => rdv.receive(msg, remotes.colorOf(msg.id)));

  ctx.ouvrirCarte = () => poiMap.toggle();
  const poiMap = createPoiMap(ctx, {
    getPlayer: () => ({ x: controls.position.x, z: controls.position.z, yaw: controls.yaw }),
    getOthers: () => remotes.list(),
    onToast: ui.toast,
    onPing: (x, z, o) => rdv.mine(x, z, o),
  });
  const guideVue = new THREE.Vector3();
  const joueurGuide = () => {
      const p = controls.position, v = controls.vehicle;
      // en vol (jetpack, avion, parachute) : le guidage passe au cap direct
      const vol = controls.flying || controls.skydiving || controls.parachuteOpen || !!(v?.plane && !v.remoteControl);
      const d = vol ? camera.getWorldDirection(guideVue) : null;
      return { x: p.x, z: p.z, yaw: controls.yaw, vol, avion: !!v?.plane, pieds: p.y, regard: d ? Math.atan2(-d.x, -d.z) : controls.yaw };
  };
  createGuide(ctx, { getPlayer: joueurGuide, notify: ui.toast });
  ctx.caps = createCaps(ctx, { camera, getPlayer: joueurGuide }); // Lyon, Chamonix et la destination sur la boussole
  // Lyon ↔ Chamonix : gares, viser le Mont Blanc, jumelles (world/voyage.js)
  ctx.voyages = createVoyages(ctx, {
    controls, depart: spawnPoint(ctx.map?.k ?? 1),
    jetpackOff: () => {
      if (state.driving) { controls.setVehicle(null); state.driving = false; audio.engineStop(); }
      if (controls.flying) { controls.setFlying(false); state.flying = false; jetpackGuns.setTrigger(false); audio.jetStop(); }
    },
  });
  try { createVoyage(ctx, { camera, controls, weapon, notify: ui.toast, isTouch: IS_TOUCH }); } catch (e) { console.warn('[voyage]', e); }
  // Lyon ↔ Monts d'Or en volant : même endroit de la vraie carte, sans écran (world/parLesAirs.js)
  try { ctx.couronne = createCouronne(ctx, { renderer, scene, camera, controls, cible: () => post.sceneTarget?.() ?? null, qualite: () => quality.level }); } catch (e) { console.warn('[couronne]', e); }
  try { ctx.alpes = createAlpes(ctx, { renderer, scene, camera, controls, qualite: () => quality.level, cible: () => post?.sceneTarget?.() ?? null }); } catch (e) { console.warn('[alpes]', e); }
  createEjection(ctx, { scene, camera, controls, audio, ui }); // siège éjectable du Rafale
  createCinema(ctx, { controls, ui, corps: () => selfBody.load(), audio }); // caméra cinéma (F9)
  if (ctx.couronne || ctx.alpes) try { ctx.hauteCiel = createHauteCiel(ctx, { scene, camera, renderer }); } catch (e) { console.warn('[haute altitude]', e); }
  if (ctx.couronne) try { ctx.bron = createBron(ctx, { renderer, scene, camera, cible: () => post.sceneTarget?.() ?? null, qualite: () => quality.level }); } catch (e) { console.warn('[bron]', e); }
  try { ctx.carteContinue = createOrDansLyon(ctx, { renderer, scene, camera, controls, cible: () => post.sceneTarget?.() ?? null }); } catch (e) { console.warn('[carte continue]', e); }
  try { ctx.parLesAirs = createParLesAirs(ctx, { controls, jetpack: () => demarrerJetpack() }); } catch (e) { console.warn('[airs]', e); }
  if (ctx.alpes) try { ctx.versChamonix = createVersChamonix(ctx, { controls, camera }); } catch (e) { console.warn('[vers Chamonix]', e); }
  // la vraie autoroute de Lyon à Chamonix, roulable (world/autoroute.js)
  if (ctx.alpes) try { ctx.autoroute = createAutoroute(ctx, { renderer, scene, camera, controls, qualite: () => quality.level }); if (ctx.autoroute) { ctx.autoroute.passage = createPassage(ctx, { controls }); ctx.chronoChamonix = createChronoChamonix(ctx, { controls, submitScore: (id, sc) => ctx.submitScore?.(id, sc) }); } } catch (e) { console.warn('[autoroute]', e); }
  if (!VILLE) animauxPays(ctx); // vaches et moutons du pays autour de Lyon et des bords de l'autoroute
  // guidage laser : posé aux jumelles, suivi par la bombe du Rafale d'un allié (world/guidage.js)
  if (!VILLE) try { createGuidage(ctx, { camera, controls, net, notify: ui.toast, audio, isTouch: IS_TOUCH, getMyId: () => myNetId }); } catch (e) { console.warn('[guidage]', e); }
  // missiles guidés, alerte et leurres du Rafale et du Tigre (world/missiles.js)
  try { createMissiles(ctx, { scene, camera, renderer, controls, net, audio, ui, remotes, isTouch: IS_TOUCH, getMyId: () => myNetId }); } catch (e) { console.warn('[missiles]', e); }
  // appareils touchés : volumes de tir, fumée, feu, épaves, jauge du pilote (world/degats.js)
  try { createDegats(ctx, { scene, camera, controls, net, audio, ui, remotes, isTouch: IS_TOUCH, getMyId: () => myNetId }); } catch (e) { console.warn('[dégâts]', e); }
  try { createSouffleRotor(ctx, { scene, camera, controls, remotes }); } catch (e) { console.warn('[souffle]', e); } // herbe couchée et poussière sous les hélicoptères
  // rejoindre un joueur en vol et le suivre en patrouille (world/escorte.js)
  try { createEscorte(ctx, { controls, net, ui, audio, remotes, isTouch: IS_TOUCH }); } catch (e) { console.warn('[escorte]', e); }
  // cristaux de Chamonix : fours, carnet, bijoux portés (à Lyon : on les porte, c'est tout)
  try {
    const carnet = createCristaux(ctx, { apiFetch, camera, setXp: (xp) => { ui.setXp(xp); progress.refresh(); }, confetti: (n) => ui.spawnConfetti(n), fanfare: () => audio.reward() });
    addEventListener('lyon:cristaux', () => carnet.ouvrir());
    net.on('bijou', (msg) => { if (msg.p !== state.auth?.name) ui.toast(`💎 ${msg.p} a fini une pièce rare chez Séraphine : ${msg.nom} !`, 6000); });
  } catch (e) { console.warn('[cristaux]', e); }
  try { createSommets(ctx, { controls, notify: ui.toast, audio, confetti: (n) => ui.spawnConfetti(n) }); } catch (e) { console.warn('[sommets]', e); }

  // La Quenelle dorée : chasse au trésor toutes les 5 min, calée sur
  // l'horloge partagée (voir world/quenelle.js) — le serveur arbitre.
  const quenelle = createQuenelle(ctx, {
    send: net.send,
    notify: ui.toast,
    onWin: (msg) => {
      ui.toast(`🥇 LA QUENELLE DORÉE EST À TOI, GONE ! +${msg.xp ?? 150} XP`);
      ui.spawnConfetti(40);
      audio.reward();
      progress.refresh();
    },
  });
  net.on('quenelle', (msg) => quenelle.applyServerMsg({
    ...msg, mine: msg.by != null && msg.by === state.auth?.name,
  }));

  // Chasse au silure : les tirs sur le monstre partent au serveur avec les
  // dégâts de l'arme en main (bornés côté serveur), la mort est diffusée.
  ctx.onSilureHit = () => {
    net.send({ t: 'silure', dmg: weapon.damage });
    audio.hitmarker();
    ui.hitmarker();
  };
  net.on('silure', (msg) => {
    ctx.silure?.applyServerMsg(msg);
    if (msg.dead && msg.by === state.auth?.name) {
      ui.toast(`🎣 LE SILURE EST À TOI, GONE ! +${msg.xp ?? 120} XP`);
      ui.spawnConfetti(35);
      audio.reward();
      progress.refresh();
    }
  });

  // Grand Prix de Lyon : course chrono à checkpoints (voir world/race.js).
  // Le score envoyé décroît avec le temps (36000 − dixièmes de seconde) :
  // le classement MAX(score) garde donc le MEILLEUR temps.
  if (!ctx.ville) createRace(ctx, {
    setBanner: ui.setBanner,
    notify: ui.toast,
    audio,
    onFinish: async ({ ms, timeText, record }) => {
      ui.toast(`🏁 ARRIVÉE ! ${timeText}${record ? ' — record personnel de la session !' : ''}`);
      ui.spawnConfetti(30);
      audio.reward();
      try {
        const res = await apiFetch('/scores', {
          method: 'POST',
          body: JSON.stringify({ gameId: 'grand-prix', score: Math.max(1, 36000 - Math.round(ms / 100)) }),
        });
        if (res.xp != null) ui.setXp(res.xp);
        applyDaily(res.daily);
        progress.refresh();
      } catch (err) {
        ui.toast('Chrono non enregistré : ' + err.message);
      }
    },
  });

  if (ctx.osmScale === 1) installHillClimb(ctx, {
    vehicle: () => controls.vehicle,
    hidden: () => state.tournage || state.killcam || state.photoMode,
    notify: ui.toast, audio, confetti: ui.spawnConfetti,
    onScore: async (gameId, score) => {
      try {
        const res = await apiFetch('/scores', {
          method: 'POST', body: JSON.stringify({ gameId, score }),
        });
        state.leaderboards[gameId] = res.leaderboard;
        if (ui.leaderboardsOpen()) ui.renderLeaderboards();
        if (res.xp != null) ui.setXp(res.xp);
        applyDaily(res.daily);
        progress.refresh();
      } catch {
        ui.toast('La Choulans · Résultat non envoyé au classement en ligne.');
      }
    },
  });

  // Grand Prix du CIEL : même mécanique de score que la course au sol, mais
  // en avion — le chrono part en traversant le portique doré de l'aérodrome.
  if (!ctx.ville) createAirRace(ctx, {
    setBanner: ui.setBanner,
    notify: ui.toast,
    audio,
    inPlane: () => Boolean(controls.vehicle?.plane && !controls.vehicle.remoteControl),
    onFinish: async ({ ms, timeText, record }) => {
      ui.toast(`✈️ ARRIVÉE ! ${timeText}${record ? ' — record personnel de la session !' : ''}`);
      ui.spawnConfetti(30);
      audio.reward();
      try {
        const res = await apiFetch('/scores', {
          method: 'POST',
          body: JSON.stringify({ gameId: 'grand-prix-ciel', score: Math.max(1, 36000 - Math.round(ms / 100)) }),
        });
        if (res.xp != null) ui.setXp(res.xp);
        applyDaily(res.daily);
        progress.refresh();
      } catch (err) {
        ui.toast('Chrono non enregistré : ' + err.message);
      }
    },
  });

  // Ambiance : averses partagées (Date.now), mouettes/traînées/fumées, et
  // la Fête des Lumières une nuit sur trois.
  createWeather(ctx, { audio, camera, renderer, palier: () => quality.level,
    habitacle: () => { const v = controls.vehicle; return v && !v.thirdPerson && !v.moto && !v.bike && !v.remoteControl && !ctx.cameraLibre ? (v.plane ? 2.4 : 1.7) : 0; } }); // (à bord : ni pluie ni neige entre l'œil et la vitre)
  createSkylife(ctx);
  createFete(ctx, { notify: ui.toast });

  // Vélo'v, pétanque et bouchon : la vie lyonnaise au sol
  if (!ctx.ville) { buildVelovStations(ctx); buildMotos(ctx); buildHyper(ctx); buildChars(ctx); }
  // courses de VTT dans la vraie ville (vtt.js) : le jetpack se coupe en montant
  if (!ctx.ville) installVtt(ctx, {
    controls, notify: ui.toast, confetti: ui.spawnConfetti, isTouch: IS_TOUCH,
    submitScore: (id, sc) => ctx.submitScore?.(id, sc),
    couperVol: () => { if (controls.flying) { controls.setFlying(false); state.flying = false; jetpackGuns.setTrigger(false); audio.jetStop(); } },
  });
  if (!ctx.ville) createPetanque(ctx, {
    camera,
    notify: ui.toast,
    audio,
    onScore: async (cm) => {
      try {
        const res = await apiFetch('/scores', {
          method: 'POST',
          body: JSON.stringify({ gameId: 'petanque', score: Math.max(1, 2000 - cm) }),
        });
        if (res.xp != null) ui.setXp(res.xp);
        applyDaily(res.daily);
        progress.refresh();
      } catch { /* pas de réseau : la partie reste un plaisir local */ }
    },
  });
  if (!ctx.ville) {
    const o = { notify: ui.toast, speak: (t, v) => audio.speak(t, v) };
    ctx.resto = buildRestoBouchon(ctx, o); // au bas du Chemin Neuf
    if (ctx.boutiques) buildBoutiques(ctx, { notify: (m, ms) => ui.toast(m, ms) }); // friperie, Wagdo, coutellerie, luthier
    if (!ctx.resto) buildBouchon(ctx, o);
    try { ctx.saintPaulPlace = buildSaintPaulPlace(ctx, o); } catch (e) { console.warn('Saint-Paul :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); } // la gare et la maison de 1516
    try { ctx.maisonFoy = buildMaisonSteFoy(ctx); } catch (e) { console.warn('Sainte-Foy :', e); (ctx.erreursDecor ??= []).push(String(e?.stack ?? e)); } // la maison de la Grande Rue et son jardin
    try { // rue Dumenge ; puis le jeu du métier (ui/tissage.js)
      ctx.canut = buildAtelierCanut(ctx, o);
      createTissage(ctx, { apiFetch, notify: ui.toast, setXp: (xp) => { ui.setXp(xp); progress.refresh(); } });
    } catch (e) { console.warn('atelier des canuts :', e); }
  }

  // Pigeons des places, reflets dorés sur l'eau la nuit, et la SAISON
  // réelle appliquée d'un passage sur tous les verts de la ville.
  createPigeons(ctx);
  if (!ctx.ville && osmData?.roads) animauxLyon(ctx, osmData); // chats, chiens en laisse, renards (world/animaux)
  createReflections(ctx);
  {
    const saison = applySeason(ctx);
    // petit décor de la place Bellecour fusionné (≈ 100 draw calls → 2)
    if (ctx.belleGroup && !new URLSearchParams(location.search).has('nobake')) {
      for (const m of bakeSmallDecor(ctx.belleGroup)) scene.add(m);
    }
    if (saison !== 'ete') {
      const mots = { automne: '🍂 L’automne roussit Lyon', hiver: '❄️ L’hiver givre Lyon (il neige au lieu de pleuvoir)', printemps: '🌸 Le printemps verdit Lyon' };
      ui.toast(`${mots[saison]} — la ville suit les vraies saisons.`);
    }
  }

  // Relief + rugosité dérivés des textures du décor (pavés, crépi, vitres
  // qui reflètent le ciel) — voir render/enhance.js. Palier Élevé seulement :
  // sur tablette, ces 3 textures de plus par pixel coûtaient trop cher.
  if (quality.level === 'eleve' && VILLE !== 'foret') /* (la forêt garde ses matières simples : même rendu, pixels bien moins chers) */ enhanceScene(scene, renderer.capabilities.getMaxAnisotropy());

  loading.set('Les derniers pavés…', 97);
  (window.__etapes ??= []).push(['Herbe et tuiles', Math.round(performance.now())]);
  await yieldTask();
  // Maillages fusionnés à l'échelle de la ville (pavés, trottoirs, murs des
  // jardins, sol…) redistribués en tuiles : seuls ceux du champ de vision
  // partent au GPU — voir render/tiles.js
  // Herbe de près (world/grass.js) : relève les pelouses-maillages AVANT le
  // découpage en tuiles
  {
    const lawnMeshes = [], skipMeshes = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      if (o.name === 'pelouse-bellecour' || o.name === 'places-pelouses' || o.name === 'pelouse-foy') lawnMeshes.push(o);
      else if (o.name === 'allee-bellecour' || o.name === 'allee-foy') skipMeshes.push(o);
    });
    const grass = buildGrass(ctx, scene, { detail: quality.level, lawnMeshes, skipMeshes });
    if (grass) {
      ctx.updatables.push(() => grass.update(camera.getWorldPosition(_grassPos)));
      if (window.__game) window.__game.grass = grass;
    }
    // sous-bois des forêts et des balmes (world/sousbois.js)
    const sb = createSousBois(ctx, { detail: quality.level });
    if (sb) {
      const _sbPos = new THREE.Vector3();
      ctx.updatables.push(() => sb.update(camera.getWorldPosition(_sbPos)));
    }
    // rayons de soleil dans la brume, à travers les arbres (world/rayons.js)
    const ray = VILLE ? null : createRayons(ctx, { detail: quality.level, env, tint: sky.uniforms.sunTint.value });
    if (ray) {
      const _rayPos = new THREE.Vector3();
      ctx.updatables.push(() => ray.update(camera.getWorldPosition(_rayPos)));
    }
  }
  (window.__etapes ??= []).push(['Découpage en tuiles', Math.round(performance.now())]);
  await yieldTask();
  {
    const r = new URLSearchParams(location.search).has('notiles') ? { split: 0 } // (comparaison de perf)
      : tileBigMeshes(scene, { lists: [ctx.taggables, ctx.shootables], garder: (o) => o === ctx.terrainMesh || new URLSearchParams(location.search).has('sanscarres') });
    if (r.split) console.log(`Tuiles : ${r.split} maillages de ville découpés en ${r.made} tuiles.`);
  }
  (window.__etapes ??= []).push(['Après les tuiles', Math.round(performance.now())]);
  await yieldTask();

  // Matières de près (asphalte, trottoirs…) : chargées en fond, après l'entrée
  setTimeout(() => startMatieres(renderer), 2500);

  // Le monde est bâti : on recense le petit décor pour ne dessiner que
  // celui à portée de vue. C'est de LOIN le premier poste de draw calls
  // (~700 sur ~950 mesurés au centre-ville) — voir world/culling.js.
  const culler = createDistanceCuller(scene, () => controls.position, () => ctx.partDecor);
  const interieurs = createInterieurs(ctx, { scene, camera }); // sous une voûte, la ville cachée ne part plus au GPU
  if (window.__game) window.__game.interieurs = interieurs;
  const retros = createRetros(ctx, { renderer, scene, controls, palier: () => quality.level }); // rétroviseurs de l'hypersportive
  if (window.__game) window.__game.retros = retros;
  // (tous ces masquages par distance sont aussi dans ctx.cullers : appliqués
  // une fois AVANT le rendu de préchauffage, qui sinon dessinait — et
  // envoyait au GPU — tout le petit décor et toutes les tuiles du champ)
  const cullers = (ctx.cullers ??= []);
  const hautVol = ctx.ville ? null : createHautVol(scene, () => controls.position); // (monuments, ponts, poches : tout ce que le tri ci-dessus laisse)
  const cullDecor = (dt) => { culler.update(dt, ctx.viewDistance); hautVol?.update(dt, ctx.viewDistance ?? 1000); };
  ctx.updatables.push(cullDecor);
  cullers.push(cullDecor);
  // tuiles des grands maillages : masquées au-delà de la portée de vue
  let tileTimer = 0;
  const cullGrandes = (dt) => {
    if ((tileTimer -= dt) > 0) return;
    tileTimer = ctx.couronne?.enVol ? 0.15 : 0.5; // (en avion : 100 m toutes les demi-secondes)
    cullTiles(controls.position, porteeAuSol(ctx.viewDistance ?? 99999) || -1e9);
  };
  ctx.updatables.push(cullGrandes);
  cullers.push(cullGrandes);
  // arbres, stores, enseignes… : seules les instances à portée partent au GPU
  const cullInst = (dt) => updateInstanceLods(dt, controls.position);
  ctx.updatables.push(cullInst);
  cullers.push(cullInst);
  ctx.refairePortee = () => applyViewDistance(quality.preset); // (world/couronne.js : ville légère prête, décollage, atterrissage)
  if (window.__game) window.__game.culler = culler; // hook de debug (?debug)
  // Ville lointaine : photo à 360° de ce qui est au-delà de la portée de vue
  if (ctx.worldBound) {
    farCity = createFarCity(ctx, { renderer, scene, revealTiles });
    applyViewDistance(quality.preset);
    if (window.__game) window.__game.farCity = farCity;
  }
  // Ombres de ville (render/ombresVille.js) : ombres du soleil sur toute la
  // carte, à tous les paliers — vrai Lyon seulement (pas Chamonix ni la route)
  let cityShadows = null;
  if (ctx.worldBound && !ctx.ville) {
    cityShadows = createCityShadows(ctx, {
      renderer, scene,
      // cases de 1,7 m ; 3,4 m sur téléphone au palier Bas (mémoire : 16 Mo au lieu de 64)
      size: quality.level === 'bas' && MOBILE ? 2048 : 4096,
      reach: Math.min(quality.preset.viewDistance, 1500) + 120,
      sweepRows: quality.level === 'bas' ? 2 : quality.level === 'moyen' ? 4 : 8,
      reveal: [() => ctx.revealBuildingTiles?.(0, 1), () => revealTiles()],
      liberer: (m) => ctx.carres?.loin(m) ?? false, lent: () => cadre.enAttente || vol.h > 0,
      trees: () => ctx.arbresOmbre, // houppiers feuillus (cityReal.js)
    });
    ctx.cityShadows = cityShadows;
    // palier Bas : avec des ombres, le soleil peut reprendre le contraste des
    // autres paliers (sans ombres il était adouci pour ne pas tout brûler)
    if (cityShadows && !SHADOWS) { SUN_MAX = 2.0; FILL_MAX = 0.62; HEMI_DAY = 1.1; }
  }
  // dans le cadre de la vraie carte d'ombre (keep 0), elle seule décide : plus nette et plus juste de près
  const NO_AO_VILLE = new URLSearchParams(location.search).has('nocielville'); // A/B de la lumière du ciel
  const _csDir = new THREE.Vector3(), _csNear = { x: 0, z: 0, r: 0, keep: 0 };
  // Décor immobile : matrices figées, recalculées seulement si l'objet bouge
  const freezer = new URLSearchParams(location.search).has('nofreeze')
    ? { update() {}, count: 0 } // comparaison de perf (debug)
    : createFreezer(scene);
  console.info(`🧊 Matrices figées : ${freezer.count} objets`);
  if (window.__game) window.__game.freezer = freezer;

  // Score générique : les mini-jeux locaux poussent leur meilleur résultat
  // sur une borne (MAX(score) = record).
  const submitScore = ctx.submitScore = async (gameId, score) => {
    try {
      const res = await apiFetch('/scores', {
        method: 'POST', body: JSON.stringify({ gameId, score: Math.max(1, Math.round(score)) }),
      });
      if (res.xp != null) ui.setXp(res.xp);
      applyDaily(res.daily);
      progress.refresh();
    } catch { /* hors ligne : le plaisir reste local */ }
  };

  // Parkour des toits : jambes seulement, chrono comme les autres courses
  if (!ctx.ville) createParkour(ctx, {
    setBanner: ui.setBanner,
    notify: ui.toast,
    audio,
    blocked: () => Boolean(controls.flying || controls.vehicle),
    onFinish: ({ ms, timeText, record }) => {
      ui.toast(`🏃 ARRIVÉE ! ${timeText}${record ? ' — record personnel de la session !' : ''}`);
      ui.spawnConfetti(30);
      audio.reward();
      submitScore('parkour', 36000 - Math.round(ms / 100));
    },
  });

  // Invasion des gones zombies, une nuit sur trois
  ctx.gagnerXp = (xp) => { ui.setXp(xp); progress.refresh(); };
  ctx.morsure = (dmg = 8, by = 'un marcheur') => { net.send({ t: 'ouch', dmg, by }); ui.damageFlash(); navigator.vibrate?.(35); }; // (missions)
  createInvasion(ctx, {
    notify: ui.toast,
    setBanner: ui.setBanner,
    audio,
    gore,
    getDamage: () => weapon.damage,
    estAccroupi: () => controls.crouched,
    impact: (p) => weapon.fx.spawnImpact(p),
    onAttack: (dmg = 8) => {
      if (ctx.drivenCar?.()) return; // portières verrouillées
      net.send({ t: 'ouch', dmg, by: 'un gone zombie' });
      ui.damageFlash();
      navigator.vibrate?.(35);
    },
    onEnd: (kills) => submitScore('invasion', kills),
    onBoss: () => weapon.give('bazooka'), // le Grand Gnafron lâche son bazooka
  });

  // Lieux en haute fidélité : la zone du Roi de la colline sert de porte
  // d'entrée. `ctx.teleport` est le seul crochet dont hifi.js a besoin.
  ctx.teleport = (x, y, z, ry) => controls.teleport(x, y, z, ry);
  ctx.vitesseMonde = controls.vitesse; // (m/s, monde)
  const hifi = createHiFi(ctx, { notify: ui.toast });
  if (window.__game) window.__game.hifi = hifi; // hook de debug (?debug)
  // Matchs de l'arène : bots, modes, équipes — arbitrés par le serveur
  const arenaMatch = createArenaMatch(ctx, {
    ui, net, remotes, weapon, controls, audio, getMyId: () => myNetId,
  });
  if (window.__game) { window.__game.arenaMatch = arenaMatch; window.__game.myId = () => myNetId; }
  // Killcam : rejeu des 2 s avant / 1 s après la mort (arène)
  // Grenades et fumigènes de l'arène (A / W sur un clavier français)
  const nades = createNades(ctx, { net, camera, controls, fx: weapon.fx, audio, ui });
  ctx.setNadeKit = (k) => nades.setKit(k); // équipement choisi dans la classe (arenaMatch.js)
  ctx.throwNade = (k) => nades.throwNade(k);
  ctx.boom = nades.boom;
  ctx.frappe = createFrappe(ctx, { net, audio, controls, camera, getMyId: () => myNetId }); // 25 d'affilée : les Monts d'Or
  // Postes avancés (console, classe, Kar98k doré, mortier, échelles) et mode zombies
  createFobUi(ctx, { net, ui, controls, match: arenaMatch, remotes, audio, getMyId: () => myNetId });
  createZombies(ctx, { net, ui, controls, match: arenaMatch, weapon, audio, remotes, getMyId: () => myNetId });
  createZPots(ctx, { net, ui, controls, match: arenaMatch, weapon, audio, remotes, getMyId: () => myNetId });
  createZEgg(ctx, { net, ui, controls, match: arenaMatch, audio, getMyId: () => myNetId });
  // Mode Démolition : béton en morceaux (Jolt chargé à la demande), conteneurs en tôle
  const demolition = createDemolition(ctx, { net, audio, getMyId: () => myNetId });
  // cratères des explosions sur les façades de l'arène (après createDemolition : enveloppe ctx.onRocketFired)
  ctx.facadeDegats = createFacadeDegats(ctx, { net, audio });
  ctx.demolition = demolition; // (bandeau de l'arène : béton restant des QG)
  if (window.__game) window.__game.demolition = demolition;
  // succès des zombies (vague 10, Réveil du Roi) : scores posés par le serveur en fin de partie
  let zInter = false;
  net.on('arena', (m) => {
    const inter = m.mode === 'zombie' && m.st === 'inter';
    if (inter && !zInter) setTimeout(() => progress.refresh(), 800);
    zInter = inter;
  });
  net.on('aevt', (m) => { if (m.k === 'zking' && m.st === 2) setTimeout(() => progress.refresh(), 800); });
  createZBuild(ctx, { net, ui, controls, match: arenaMatch, weapon, nades, audio, getMyId: () => myNetId });
  window.addEventListener('keydown', (e) => {
    if (e.repeat || state.overlayOpen || e.target?.tagName === 'INPUT') return;
    if (e.code === 'KeyQ') nades.throwNade('f');
    else if (e.code === 'KeyZ' && !e.ctrlKey && !e.metaKey) nades.throwNade('s');
  });
  // Commandes : touches reconfigurables (menu N) et manette
  const bindings = createBindings({ toast: ui.toast });
  // l'aide de la salle d'arcade (world/geek.js) nomme les touches du joueur et ouvre les vrais menus
  ctx.nomTouche = (code) => bindings.label(bindings.keyOf(code));
  ctx.ouvrirCommandes = (page = 'settings') => (IS_TOUCH && !state.gamepadActive ? dispatchEvent(new CustomEvent('lyon:menu', { detail: page })) : bindings.toggle(true));
  const gamepad = createGamepad({ controls, weapon, bindings });
  ctx.openBindings = () => bindings.toggle(true);
  const killcam = createKillcam(ctx, { camera, remotes, controls, net, fx: weapon.fx, getName: () => state.auth?.name ?? '' });
  // KILLCAM FINALE de l'arène (fin de manche sur une élimination) : rejoue
  // la dernière élimination depuis l'épaule du tueur, sans réapparition
  ctx.finalKillcam = (by, name) => killcam.start(by, name, () => {});
  ctx.stopKillcam = () => killcam.stop();
  // Ton propre corps (même personnage que chez les autres), vu en baissant les yeux
  const selfBody = createSelfBody(ctx, { controls, getName: () => state.auth?.name ?? '' });
  ctx.selfBodyLoad = () => selfBody.load(); // motoneige vue de dos au palier Bas (corps chargé à la demande)
  const chase = createChase(ctx, camera);
  const adaptLight = createDaylight(ctx);
  const naturalLight = !new URLSearchParams(location.search).has('classicLight');
  let walkView = false;
  // MODE TOURNAGE seulement (tournage.js) : plan à pied en vue de dos, et
  // lumière adaptative du jeu gardée pendant la prise. Jamais posés hors ?tournage.
  let tournageDos = false, tournageLumiere = false;
  function toggleWalkView() {
    if (ctx.inHiFi) return ui.toast('Arène · vue subjective uniquement');
    if (controls.vehicle) return ui.toast('Vue à pied · descends du véhicule');
    walkView = !walkView;
    if (walkView) selfBody.load();
    ui.toast(!walkView ? '📷 Première personne' : state.weaponEquipped || state.tagMode
      ? '📷 Vue de dos dès que tu ranges ton équipement'
      : selfBody.ready ? '📷 Troisième personne' : '📷 Vue de dos · chargement du personnage');
  }
  // Avatars : cadence d'animation selon la distance ; hors palier Élevé ils
  // ne portent pas d'ombre → ombres de contact rondes (render/blobs.js)
  setAvatarViewer(() => controls.position);
  const blobs = quality.level === 'eleve' ? null
    : createBlobShadows(scene, { groups: avatarStats.groups, getViewer: () => controls.position });
  ctx.stopKillcam = () => killcam.stop();
  if (window.__game) window.__game.killcam = killcam;
  // MODE TOURNAGE (?tournage) : plans de caméra écrits + enregistrement du canvas (tournage.js)
  if (new URLSearchParams(location.search).has('labo')) import('./labo.js').then((m) => m.startLabo({ ctx, controls }));
  // La cabine qui sonne et la porte de service (world/cocoVille.js) : Lyon seulement
  if (!VILLE) try { createCocoVille(ctx, { net, ui, controls, camera, audio, remotes, renderer }); } catch (e) { console.error('[coco en ville]', e); }
  // « DÉPENDANCE : coco.png » (?coco, ?coco=solo, ?coco=CODE) : mini-jeu à
  // deux dans un local à part (world/cocoPng.js), chargé seulement ici
  if (new URLSearchParams(location.search).has('coco')) {
    import('./world/cocoPng.js').then((m) => m.startCoco(ctx, { net, ui, controls, camera, audio, remotes, renderer }))
      .catch((e) => { console.error('[coco]', e); ui.toast('🥥 coco.png introuvable. Le jeu continue quand même, c’est vexant pour elle.'); });
  }
  if (new URLSearchParams(location.search).has('tournage')) {
    import('./tournage.js').then((m) => m.startTournage({
      controls, camera, renderer, quality, freezer, hifi, killcam, weapon, remotes, net, ctx, scene, selfBody,
      vueDeDos: (on) => { tournageDos = on; if (on) selfBody.load(); },
      lumiereDuJeu: (on) => { tournageLumiere = on; },
      post,
      tailleFixe: (w, h) => { tailleTournage = w ? [w, h] : null; if (w) appliquerTailleTournage(); else onResize(); },
      // définition figée pendant la prise (un changement de taille en cours d'enregistrement abîme la vidéo)
      figerDefinition: (k) => { state.tournage = k != null; if (k != null) { renderScale = k; applyRenderScale(); } },
    }));
  }
  // MESURE DE FLUIDITÉ (menu ☰ → Réglages, menu Commandes, ?banc=perfs) : bancPerfs.js
  ctx.mesurerFluidite = (auto = false) => import('./bancPerfs.js').then((m) => m.ouvrirBancPerfs({
    controls, renderer, quality, ctx, scene, post, state, gpuName, auto, notify: ui.toast,
    reglage: {
      definition: (k) => { bancEchelle ??= renderScale; renderScale = k != null ? bancEchelle * k : bancEchelle; if (k == null) bancEchelle = null; applyRenderScale(); },
      // comparer les façons d'agrandir (null = remettre les réglages du joueur)
      image: (k, ag) => { imageAvant ??= [renderScale, agrandi]; const [a, b] = k == null ? imageAvant : [k, ag]; if (k == null) imageAvant = null; renderScale = a; agrandi = b; applyRenderScale(); },
      figer: (on) => { state.definitionFigee = on; return `définition ×${renderScale.toFixed(1)}, portée ${Math.round(ctx.viewDistance ?? 0)} m, occlusion ${aoOn && post.enabled ? 'oui' : 'non'}, clips ${clips.auto ? 'oui' : 'non'}`; },
    },
  }));
  // BOÎTE NOIRE : enregistre toute seule, engins compris (boiteNoire.js)
  const boite = ctx.boite = createBoiteNoire({ ctx, controls, renderer, quality, state, gpu: () => gpuName, definition: () => renderScale, monde: ({ chamonix: 'Chamonix', ciel: 'les Alpes', route: 'route des Alpes', montsdor: 'Monts d’Or', foret: 'forêt des Veilleurs' })[VILLE] ?? 'Lyon', enAttente: () => cadre.enAttente && (cadre.pause || !cadre.entre), suivante: () => cadre.suivante }); cadre.avantPasser = boite.ranger;
  ctx.clipsActifs = () => clips.auto;
  window.addEventListener('lyon:perfs', () => ctx.mesurerFluidite());
  if (/^perfs/.test(new URLSearchParams(location.search).get('banc') ?? '')) setTimeout(() => ctx.mesurerFluidite(), 8000);
  // BANC DES LOTS (?banc=lots) : lots du palier Moyen activés / désactivés
  // en alternance sur l'appareil, temps d'image médian / p95 / p99 (bancLots.js)
  if (/^lots/.test(new URLSearchParams(location.search).get('banc') ?? '')) { // tolère « lots. » (ponctuation collée au lien)
    import('./bancLots.js').then((m) => m.startBancLots({
      controls, camera, renderer, quality, freezer, ctx, scene, gpuName: (() => {
        try {
          const gl = renderer.getContext();
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).replace(/^ANGLE \(|\)$/g, '').slice(0, 60);
        } catch { return '?'; }
      })(),
      // définition, portée de vue et palier figés pendant la mesure
      figer: (on) => { state.tournage = on; },
      countCalls: (on) => { state.benchCalls = on; },
    }));
  }
  // Entrée de l'arène : sa borne, dans la salle d'arcade (world/departs.js) —
  // plus d'anneau au pied de Louis XIV (23/12/2026, demande de Polo)
  ctx.entrerArene = () => { if (!hifi.active) hifi.enter('arcade', 'Bellecour'); };
  if (!ctx.ville) boutonAbandon(ctx);

  // Roi de la colline : la zone dorée tirée au sort toutes les 10 min
  if (!ctx.ville) createKoth(ctx, {
    setBanner: ui.setBanner,
    notify: ui.toast,
    onScore: (s) => submitScore('koth', s),
    onLeaveHiFi: () => hifi.exit(),
    isInHiFi: () => Boolean(hifi.active),
  });

  // Guignol : spectacle toutes les 4 min + le bâton à gagner
  buildGuignol(ctx, {
    notify: ui.toast,
    speak: (t, o) => audio.speak(t, o),
    hasBaton: () => state.inventory.includes('weapon:baton'),
    onBaton: () => {
      weapon.give('baton');
      rememberInventoryItem('weapon:baton');
      ui.toast('🏏 Le bâton de Guignol est à toi ! Une tavelle de théâtre, mais elle cogne pour de vrai.');
      ui.spawnConfetti(18);
    },
  });

  // Enseignes de quartier qui s'allument la nuit
  createNeons(ctx);

  // Ambiance sonore : vent dans les arbres, trafic qui passe, rumeur, clapot, oiseaux, cloches (ambiance.js)
  {
    createCasse(ctx, { controls, audio, bas: quality.level === 'bas' }); // décor qui casse en voiture
    createHeurts(ctx, { controls, audio, bas: quality.level === 'bas' }); // voitures qu'on tape, qu'un obus fait sauter
    const ambiance = createAmbiance(ctx, { controls, env, state, ville: VILLE });
    ctx.ambiance = ambiance;
    ctx.updatables.push((dt) => ambiance.update(dt));
    // Radios de Vibe Lyon : autoradio, voitures des PNJ, terrasses, Le Sucre
    ctx.radios = createRadiosVille(ctx, { controls, state, env, ville: VILLE, parle: () => talk.isOpen() });
    ctx.updatables.push((dt) => ctx.radios.update(dt));
    try { createJumeaux(ctx, { controls }); } catch (e) { console.warn('Jumeaux :', e); } // Rodolphe et Solène, qui t'emmènent quelque part
    try { createArtistes(ctx, { parle: () => talk.isOpen() }); } catch (e) { console.warn('Artistes de rue :', e); } // musiciens, statue vivante
    window.addEventListener('lyon:radios', () => ui.toast(ctx.radios.basculerRue() ? '🎶 Musique de la ville : allumée.' : '🎶 Musique de la ville : coupée.'));
  }

  // Concours de pêche au bord de la Saône
  createFishing(ctx, {
    notify: ui.toast,
    audio,
    isTouch: IS_TOUCH,
    onCatch: (fish) => {
      if (fish.cm > 100) ui.spawnConfetti(24);
      submitScore('peche', fish.cm);
    },
  });

  // La Grande Roue (et tout futur manège) déplace le joueur via ce hook
  ctx.rideTick = (x, y, z) => controls.teleport(x, y, z);
  ctx.rideFollow = (fn) => controls.setRideFollow(fn);
  ctx.setLook = (y, p) => controls.setLook(y, p);
  ctx.requinquer = () => net.send({ t: 'miam' }); // (un repas du Wagdo)
  ctx.prendreArme = (id) => weapon.give(id); // (coutellerie, armurerie)
  ctx.armeEnMain = () => weapon.id;
  ctx.lames = { confier: (id) => weapon.confier(id), rendre: (o) => weapon.rendre(o), inspecter: () => weapon.inspecter(), get miennes() { return weapon.ownedIds; } }; // (sertissage.js)
  ctx.porterPierres = (st) => weapon.setPierres(st);
  ctx.lookYaw = () => controls.yaw; // ski, parapente (glisse.js)
  ctx.lookPitch = () => controls.pitch; // caméra qui tourne autour (wingsuit.js)
  ctx.turnLook = (d) => controls.setLook(controls.yaw + d); // le regard suit ce qui nous porte (pédalo)
  ctx.moveIntent = () => controls.moveIntent();
  ctx.moveAxes = () => (state.overlayOpen ? { fwd: 0, strafe: 0 } : controls.moveAxes());
  ctx.jumpHeld = () => !state.overlayOpen && controls.jumpHeld(); // saut chargé à ski (glisse.js)
  ctx.degainer = () => { if (!state.weaponEquipped) weapon.toggle(true); };
  ctx.kick = (p, y) => controls.kick(p, y);
  ctx.traceur = (a, b) => weapon.fx.spawnTracer(a, b, true); // (canon de l'adversaire d'exercice)
  ctx.rangerArme = () => { if (state.weaponEquipped) { rangeeA = performance.now(); weapon.toggle(false); } }; // pédalo, manèges calmes
  if (window.__game) Object.assign(window.__game, { weapon, npcs }); // bancs (?debug)

  // Tirer sur le Roi : la foudre (city.js), la clameur, puis la garde royale et ses épées.
  ctx.onRoi = () => {
    garde?.alerter(24);
    npcs.shout('VIVE LE ROI !');
    navigator.vibrate?.([90, 60, 140]); // le tonnerre gronde (son dans city.js)
    ui.toast('⚡ La foudre royale ! La garde a tiré l’épée, cours gone !');
    setTimeout(() => ctx.patrouille?.repondre(), 1700); // l'éclair passé, deux Rafale à fond (world/patrouille.js)
  };

  if (!VILLE) createPatrouille(ctx, { camera, notify: ui.toast });
  if (!VILLE && ctx.airport?.bron) try { createRondePolice(ctx, { camera, notify: ui.toast }); } catch (e) { console.warn('Hélicoptère de police :', e); }

  // Capture d'écran stylée : touche C (desktop) ou bouton 📸 (tactile)
  const capture = createCapture({ renderer, scene, camera, onToast: ui.toast });

  // Avant-bras en vue subjective. En jetpack, ils portent aussi les deux
  // mitraillettes dont les bouches servent d'origine réelle aux traceurs.
  mainsDeLaTenue(); // les bras du personnage (player/mains.js) arrivent en fond
  if (cadre.enAttente) await souffler();
  const arms = createArms(camera);
  if (cadre.enAttente) await souffler();
  ctx.setBijoux = (bj) => arms.setBijoux(bj); // bracelet et montre de cristal aux poignets
  ctx.flipOff = () => { if (!tenue().sobre) arms.flipOff(); };

  const jetpackRaycaster = new THREE.Raycaster();
  const jetpackDirection = new THREE.Vector3();
  let jetpackTrigger = false;
  let jetpackCooldown = 0;

  function fireJetpackVolley() {
    const origins = arms.getJetpackMuzzles();
    if (!origins.length) return;
    camera.getWorldDirection(jetpackDirection).normalize();
    const range = 120;
    const hitObjects = new Set();
    let relayEnd = null;

    // Le tir part de l'ŒIL vers le réticule (une seule cible), et les deux
    // traceurs convergent des bouches vers ce point — avant, chaque canon
    // tirait parallèle au regard depuis sa bouche, 30 cm sous l'œil : les
    // balles tombaient sous le réticule (Polo : « ça tire vers le bas »).
    const eye = camera.getWorldPosition(new THREE.Vector3());
    jetpackRaycaster.set(eye, jetpackDirection);
    jetpackRaycaster.far = range;
    const wallD = worldHitDistance(eye, jetpackDirection, range);
    const hits = jetpackRaycaster.intersectObjects(ctx.shootables, false);
    let end;
    let impact = true;
    if (hits.length && hits[0].distance <= wallD) {
      const hit = hits[0];
      hit.jetpack = true;
      end = hit.point.clone();
      if (!hitObjects.has(hit.object)) {
        hitObjects.add(hit.object);
        hit.object.userData.onHit?.(hit);
      }
    } else if (wallD <= range) {
      end = jetpackRaycaster.ray.at(wallD, new THREE.Vector3());
    } else {
      end = jetpackRaycaster.ray.at(range, new THREE.Vector3());
      impact = false;
    }
    if (impact) weapon.fx.spawnImpact(end);
    for (const origin of origins) weapon.fx.spawnTracer(origin.toArray(), end.toArray(), true);
    relayEnd = end;

    if (relayEnd) {
      net.send({ t: 'shot', a: origins[0].toArray(), b: relayEnd.toArray(), jetpack: 1 });
    }
    arms.pulseJetpackGuns();
    audio.gunshot();
    navigator.vibrate?.(8);
  }

  const jetpackGuns = {
    setTrigger(on) {
      jetpackTrigger = Boolean(on);
      if (jetpackTrigger && state.weaponEquipped) weapon.toggle(false);
    },
    update(dt) {
      jetpackCooldown -= dt;
      if (!controls.flying || controls.vehicle) {
        jetpackTrigger = false;
        return;
      }
      const inputOk = IS_TOUCH || state.pointerLocked;
      const canShoot = inputOk && jetpackTrigger && jetpackCooldown <= 0 &&
        !state.overlayOpen && !state.tagMode && !state.sanctuary && !state.photoMode;
      if (!canShoot) return;
      jetpackCooldown = 0.08;
      fireJetpackVolley();
    },
  };

  {
    window.addEventListener('mousedown', (e) => {
      if (!IS_TOUCH && e.button === 0 && controls.flying && !controls.vehicle) jetpackGuns.setTrigger(true);
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) jetpackGuns.setTrigger(false);
    });
  }

  // --- Enceinte portable (touche B) : boucles procédurales WebAudio, zéro
  // asset et coût quasi nul. Les autres joueurs l'entendent (champ `mus`
  // optionnel dans l'état réseau, joué en positionnel par remotes.js).
  const boombox = createMusicSource();
  const boomModel = buildBoomboxModel();
  boomModel.visible = false;
  camera.add(boomModel);
  const BOOM_HELD_POS = boomModel.position.clone();
  const BOOM_HELD_ROT = boomModel.rotation.clone();
  // L'enceinte vit dans TROIS états : tenue (enfant de la caméra), posée au
  // sol (dans la scène, volume qui décroît avec la distance, récupérée
  // automatiquement à +100 m) ou dans le panier du Vélo'v.
  let boomMode = 'held'; // 'held' | 'placed' | 'basket'
  function setBoomMode(mode) {
    if (boomMode === mode) return;
    if (mode === 'held') {
      camera.add(boomModel);
      boomModel.position.copy(BOOM_HELD_POS);
      boomModel.rotation.copy(BOOM_HELD_ROT);
      boombox.setVolume(state.boombox ? 0.3 : 0);
    } else {
      scene.add(boomModel); // placé/panier : coordonnées MONDE, mises à jour au loop
    }
    boomMode = mode;
  }
  function toggleBoomboxPlacement() {
    if (!state.boombox) {
      ui.toast('📻 Allume d’abord l’enceinte (B ou le bouton Radio).');
      return;
    }
    if (boomMode === 'placed') {
      setBoomMode('held');
      ui.toast('📻 Enceinte reprise en main.');
      return;
    }
    const p = controls.position;
    const gx = p.x - Math.sin(controls.yaw) * 1.3;
    const gz = p.z - Math.cos(controls.yaw) * 1.3;
    setBoomMode('placed');
    boomModel.position.set(gx, Math.max(0, ctx.terrainHeight?.(gx, gz) ?? 0) + 0.16, gz);
    boomModel.rotation.set(0, controls.yaw + Math.PI, 0);
    ui.toast('🔊 Enceinte posée — touche-la pour changer de piste ; à plus de 100 m, elle te revient.');
  }
  // B / 📻 : appui bref = station (ou piste) suivante ; maintenu 0,45 s = couper ou
  // remettre la radio de la voiture (24/12/2026, demande de Polo), couper l'enceinte
  let radioAppui = 0, radioLong = false;
  function radioTouche(bas) {
    clearTimeout(radioAppui);
    if (bas) {
      radioLong = false;
      radioAppui = setTimeout(() => {
        radioLong = true;
        if (state.boombox) { state.boombox = TRACKS.length; cycleBoombox(); } else ctx.radios?.basculer();
      }, 450);
    } else if (radioAppui && !radioLong && (state.boombox || !ctx.radios?.suivante())) cycleBoombox();
    if (!bas) radioAppui = 0;
  }
  function cycleBoombox({ tracksOnly = false } = {}) {
    if (!state.hasRadio) {
      ui.toast('🔒 Radio verrouillée : récupère-la devant la salle d’arcade pour la mission de Momo !');
      return;
    }
    do {
      state.boombox = tracksOnly
        ? (state.boombox % TRACKS.length) + 1
        : (state.boombox + 1) % (TRACKS.length + 1);
    } while (TRACKS[state.boombox - 1]?.absent);
    if (state.boombox === 0) {
      boombox.stop();
      boomModel.visible = false;
      setBoomMode('held');
      ui.toast('📻 Enceinte coupée.');
    } else {
      if (state.weaponEquipped) weapon.toggle(false);
      if (state.tagMode) spray.setMode(false);
      boombox.setVolume(0.3);
      boombox.start(state.boombox);
      boomModel.visible = true;
      ui.toast(`📻 Enceinte : ${TRACKS[state.boombox - 1].nom} — B ou touche l’enceinte pour changer !`);
      navigator.vibrate?.(12);
    }
  }

  // La façade de l'enceinte est un vrai contrôle dans le monde 3D : clic ou
  // toucher dessus passe à la piste suivante sans jamais couper la radio.
  const radioRaycaster = new THREE.Raycaster();
  const radioPointer = new THREE.Vector2();
  function isRadioAt(clientX, clientY) {
    if (!state.boombox || !boomModel.visible || state.overlayOpen) return false;
    const rect = renderer.domElement.getBoundingClientRect();
    radioPointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    camera.updateWorldMatrix(true, true);
    radioRaycaster.setFromCamera(radioPointer, camera);
    return radioRaycaster.intersectObject(boomModel, true).length > 0;
  }
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !isRadioAt(e.clientX, e.clientY)) return;
    e.preventDefault();
    e.stopPropagation();
    cycleBoombox({ tracksOnly: true });
  }, { capture: true });
  // `touchstart` est un événement séparé de `pointerdown` sur certains
  // navigateurs : on l'arrête pour que le même geste ne déplace pas la vue.
  renderer.domElement.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    if (!t || !isRadioAt(t.clientX, t.clientY)) return;
    e.preventDefault();
    e.stopPropagation();
  }, { capture: true, passive: false });

  // --- Emotes (3 / 4 / 5, bouton 😜, croix de la manette) : world/emotes.js
  const emotes = createEmotes(ctx, { controls, weapon, selfBody, ui });
  ctx.emotes = emotes;

  // --- Jetpack : touche J (une fois ramassé à la Confluence) range/ressort
  // le jetpack ET décolle/atterrit en un geste. Le sac et ses bonbonnes ne
  // sont jamais dessinés devant la caméra ; seuls les bras/manettes/canons
  // visibles dans arms.js constituent la vue subjective.
  // Particules de propulsion mutualisées, son de réacteur modulé.
  const jetGeo = new THREE.SphereGeometry(0.12, 5, 5);
  const jetMat = new THREE.MeshBasicMaterial({
    color: 0xffb347, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const jetParticles = []; // { mesh, vel, life, maxLife }
  function toggleJetpack() {
    if (VILLE === 'foret') { ui.toast('🌳 Ici, on marche, on nage ou on monte un Veilleur.'); return; }
    if (!state.hasJetpack) {
      ui.toast('🚀 Va chercher le jetpack à la pointe de la Confluence !');
      return;
    }
    if (state.driving) return;
    const on = !controls.flying;
    if (on && state.weaponEquipped) weapon.toggle(false);
    if (on && state.tagMode) spray.setMode(false);
    controls.setFlying(on);
    state.flying = on;
    if (!on) jetpackGuns.setTrigger(false);
    if (on) { audio.jetStart(); ui.toast('🚀 Jetpack sorti, décollage ! Espace pour monter, J pour ranger.'); }
    else { audio.jetStop(); ui.toast('🎒 Jetpack rangé.'); }
  }

  // arrivée d'un autre monde, déjà en vol (world/parLesAirs.js) : l'inventaire peut ne pas être encore lu
  function demarrerJetpack() {
    if (state.driving || controls.flying) return;
    state.hasJetpack = true; controls.setFlying(true); state.flying = true; audio.jetStart();
  }

  function toggleRcPlane() {
    if (!state.hasRcPlane) {
      ui.toast('📡 Trouve le petit avion et son pupitre sur le tarmac de l’aéroport !');
      return;
    }
    const rc = ctx.rcPlaneController;
    if (!rc) return;
    if (rc.active) {
      rc.stop();
      ui.toast('📡 Avion RC rangé dans l’inventaire.');
      return;
    }
    if (state.driving || controls.flying) {
      ui.toast('Range d’abord ton véhicule ou ton jetpack.');
      return;
    }
    if (state.weaponEquipped) weapon.toggle(false);
    const p = controls.position;
    const heading = controls.yaw;
    rc.startAt(
      p.x - Math.sin(heading) * 2.2,
      p.z - Math.cos(heading) * 2.2,
      heading
    );
  }
  function spawnJetParticles() {
    const p = controls.position;
    for (let i = 0; i < 2; i++) {
      if (jetParticles.length > 60) break;
      const m = new THREE.Mesh(jetGeo, jetMat);
      m.position.set(p.x + (Math.random() - 0.5) * 0.5, p.y + 0.2, p.z + (Math.random() - 0.5) * 0.5);
      scene.add(m);
      jetParticles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.5, -3 - Math.random() * 3, (Math.random() - 0.5) * 1.5),
        life: 0.35, maxLife: 0.35,
      });
    }
  }
  function updateJetParticles(dt) {
    for (let i = jetParticles.length - 1; i >= 0; i--) {
      const s = jetParticles[i];
      s.life -= dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.scale.setScalar(Math.max(0.01, s.life / s.maxLife));
      if (s.life <= 0) { scene.remove(s.mesh); jetParticles.splice(i, 1); }
    }
  }

  // Active les drapeaux castShadow/receiveShadow sur tout le monde statique
  // déjà construit — TOUJOURS (même si les ombres démarrent désactivées),
  // sinon la touche O ne pourrait jamais les rallumer plus tard : c'est
  // renderer.shadowMap.enabled qui pilote le coût réel, pas ces drapeaux.
  let tinyNoShadow = 0;
  scene.traverse((o) => {
    if (o.isMesh && !o.userData.noShadow) {
      // Le TOUT PETIT décor (moins de 45 cm de rayon : bornes, pots, poignées,
      // petites caisses…) ne porte pas d'ombre : invisible dans la carte
      // d'ombre, mais chaque pièce y coûtait un draw call de plus.
      let petit = false;
      if (!o.isInstancedMesh && !o.isSkinnedMesh && o.geometry) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const sc = Math.max(o.scale.x, o.scale.y, o.scale.z);
        petit = (o.geometry.boundingSphere?.radius ?? 9) * sc < 0.45;
      }
      o.castShadow = !petit;
      o.receiveShadow = true;
      if (petit) tinyNoShadow++;
    }
  });
  if (new URLSearchParams(location.search).has('debug')) console.log(`Ombres : ${tinyNoShadow} petites pièces sans ombre portée.`);

  // Peinture à main levée : clic maintenu en mode bombe
  window.addEventListener('mousedown', (e) => {
    if (e.button === 0 && state.tagMode) spray.setPaint(true);
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) spray.setPaint(false);
  });
  window.addEventListener('wheel', (e) => {
    if (state.tagMode && !state.overlayOpen) {
      spray.cycleColor(e.deltaY > 0 ? 1 : -1);
    } else if (!state.overlayOpen && state.weaponEquipped && (weapon.spec?.sniper || weapon.spec?.scope) && weapon.aiming) {
      // Molette dans la lunette : bascule le grossissement
      const z = weapon.toggleScopeZoom();
      ui.toast(`🔭 Lunette ×${z}`);
    } else if (!state.overlayOpen && !state.photoMode && !state.buildPlan && !state.driving && state.pointerLocked && !ctx.voyage?.jumellesOn) {
      // Molette : arme suivante / précédente (comme 1 et 2)
      weapon.wheelSwitch(e.deltaY > 0 ? 1 : -1);
    }
  });

  // --- PvP ---
  let myNetId = null;
  net.on('hello', (msg) => {
    myNetId = msg.id;
    ui.setHp(100);
    // Lien d'invitation honoré : l'ami demandé est en ligne, on atterrit
    // juste à côté de lui (petit décalage aléatoire pour ne pas se superposer)
    if (msg.friend) {
      const [fx, fy, fz] = msg.friend.p;
      const a = Math.random() * Math.PI * 2;
      controls.teleport(fx + Math.cos(a) * 2.6, fy, fz + Math.sin(a) * 2.6);
      ui.toast(`👋 Tu as atterri à côté de ${msg.friend.name} !`);
    } else if (inviteFriend) {
      ui.toast(`${inviteFriend} n'est pas encore en ville — tu le rejoindras dès qu'il arrive.`);
    }
    // État courant des avions de l'aérodrome (pris/reposés par d'autres
    // joueurs avant mon arrivée) : on l'applique tel quel.
    for (const p of msg.planes ?? []) {
      const reg = ctx.planes?.[p.id];
      if (!reg) continue;
      if (p.heldBy) reg.applyRemoteTake();
      else if (p.x != null) reg.applyRemotePark(p.x, p.z, p.ry);
    }
  });
  net.on('planeTake', (msg) => ctx.planes?.[msg.id]?.applyRemoteTake());
  net.on('planePark', (msg) => ctx.planes?.[msg.id]?.applyRemotePark(msg.x, msg.z, msg.ry));
  net.on('friendArrived', (msg) => {
    ui.toast(`🎉 ${msg.name} vient d'arriver grâce à ton invitation !`);
    ui.spawnConfetti(20);
    audio.reward();
  });
  net.on('daily', applyDaily);
  // Notification quand un gone se connecte ou s'en va (le nom vient de pjoin)
  const onlineNames = new Map(); // id -> name
  net.on('pjoin', (msg) => {
    if (msg.bot) return; // bot de l'arène : ni annonce ni liste des connectés
    if (!msg.name || onlineNames.has(msg.id)) return;
    onlineNames.set(msg.id, msg.name);
    ui.toast(`👋 ${msg.name} vient de se connecter !`);
    audio.hitmarker();
  });
  net.on('pleave', (msg) => {
    const name = onlineNames.get(msg.id);
    onlineNames.delete(msg.id);
    if (name) ui.toast(`💨 ${name} a quitté la ville.`);
  });
  // Balle arrêtée par un bouclier : « tang » métallique là où il est, et
  // marqueur gris pour le tireur (sa balle n'a rien fait)
  net.on('blk', (msg) => {
    const at = msg.id === myNetId ? null : remotes.getPos(msg.id);
    const d = at ? Math.hypot(at.x - controls.position.x, at.z - controls.position.z) : 0;
    if (d < 60) audio.shieldBlock?.(Math.max(0.15, 1 - d / 60));
    if (msg.by === myNetId) ui.blocked?.();
  });
  net.on('shot', (msg) => {
    if (msg.melee) return; // coup de couteau d'un bot : pas de traceur
    if (msg.o) { ctx.obusDesAutres?.(msg.a, msg.b); return; } // obus de char
    if (killcam.active) return; // pendant le rejeu, seuls les tirs d'alors s'affichent
    if (!msg.aircraft && msg.a && remotes.weaponIdOf(msg.id) === 'pistil') { ctx.pistil?.tirer(msg.a, msg.b); return; } // une fleur, pas une balle
    weapon.fx.spawnTracer(msg.a, msg.b, Boolean(msg.aircraft));
    weapon.fx.spawnImpact(msg.b);
    if (ctx.nuitDesAutres && msg.a && !msg.aircraft && !ctx.tirDansLeVide && Math.hypot(msg.a[0] - controls.position.x, msg.a[2] - controls.position.z) < 160) { ctx.tirDansLeVide = true; ui.toast('Là-bas, quelqu’un tire sur quelque chose que tu ne vois plus.', 7000); } // (libéré des zombies : invasion.js)
    if (msg.a && !msg.aircraft) ctx.bruit?.(msg.a[0], msg.a[2], msg.s ? 14 : 45);
    // On ENTEND les tirs des autres (avec la voix de leur arme), atténués
    // par la distance — au plus un son toutes les 70 ms
    const now = performance.now();
    if (!msg.aircraft && msg.a && now - lastFarShot > 70) {
      const d = Math.hypot(msg.a[0] - controls.position.x, msg.a[2] - controls.position.z);
      if (d < 120) {
        lastFarShot = now;
        const vol = Math.max(0.04, Math.pow(1 - d / 120, 1.6) * 0.85);
        const wid = remotes.weaponIdOf(msg.id);
        if (!audio.shotOf(wid, vol)) audio.shotOf('generic', vol);
      }
    }
  });
  let lastFarShot = 0;
  net.on('explosion', (msg) => {
    spawnBombMushroom(msg.p);
    navigator.vibrate?.([60, 25, 90]);
  });
  // --- Duel western : E près d'un joueur (sans borne à portée) le défie ---
  // Le duel ne démarre que si le défi est RÉCIPROQUE (validé serveur).
  let duelAt = 0;
  let duelTimer = null;
  function tryInteract() {
    if (nearestInteractable) return nearestInteractable.action();
    const foe = remotes.nearest?.(controls.position, 4);
    if (foe) {
      net.send({ t: 'duel', target: foe.id });
      ui.toast(`⚔️ Défi lancé à ${foe.name} — s'il fait E sur toi, le duel commence !`);
    }
  }
  net.on('duel-ask', (msg) => {
    ui.toast(`⚔️ ${msg.name} te défie en duel ! Approche-toi de lui et fais E pour accepter.`);
    navigator.vibrate?.(30);
  });
  net.on('duel-start', (msg) => {
    const B = ctx.bellecourRect ?? { minX: -60, maxX: 60, minZ: -40, maxZ: 56 };
    const dcx = (B.minX + B.maxX) / 2, dcz = (B.minZ + B.maxZ) / 2 + 14 * (ctx.map?.k ?? 1);
    duelAt = msg.at;
    state.duelLockUntil = msg.at; // détentes gelées jusqu'au « DÉGAINE ! »
    const mine = msg.a === myNetId ? 'a' : msg.b === myNetId ? 'b' : null;
    if (mine) {
      const side = mine === 'a' ? -1 : 1;
      const gy = Math.max(0, ctx.terrainHeight?.(dcx + side * 11, dcz) ?? 0);
      controls.teleport(dcx + side * 11, gy, dcz, side > 0 ? Math.PI / 2 : -Math.PI / 2);
      if (!state.weaponEquipped) weapon.toggle(true);
    } else {
      ui.toast(`⚔️ DUEL à Bellecour : ${msg.an} contre ${msg.bn} — venez voir ça !`);
    }
    clearInterval(duelTimer);
    duelTimer = setInterval(() => {
      const left = duelAt - Date.now();
      if (left <= 0) {
        ui.setBanner('🔫 DÉGAINE !!');
        audio.announce?.('Dégaine !');
        setTimeout(() => ui.setBanner(null), 1200);
        clearInterval(duelTimer);
      } else {
        ui.setBanner(`⚔️ DUEL — ${Math.ceil(left / 1000)}…`);
      }
    }, 150);
  });
  net.on('duel-end', (msg) => {
    clearInterval(duelTimer);
    ui.setBanner(null);
    state.duelLockUntil = 0;
    if (msg.winner === myNetId) {
      ui.killBanner('🤠 DUEL GAGNÉ');
      ui.spawnConfetti(30);
      audio.reward();
    } else if (msg.loser === myNetId) {
      ui.toast(`🤠 ${msg.winnerName} a dégainé plus vite. La revanche t'attend (+30 XP pour lui).`);
    } else {
      ui.toast(`🤠 ${msg.winnerName} a remporté son duel contre ${msg.loserName} !`);
    }
  });

  net.on('hp', (msg) => {
    if (msg.id === myNetId) {
      ui.setHp(msg.hp);
      if (!msg.regen) {
        ui.damageFlash();
        // D'où vient le tir : arc rouge + direction cardinale
        const from = msg.by != null ? remotes.getPos(msg.by) : null;
        if (from) ui.contact(from.x - controls.position.x, from.z - controls.position.z, camera.rotation.y);
        navigator.vibrate?.(45);
      }
    }
  });
  // Série de kills → annonce vocale + bannière
  let killTimes = [];
  const STREAK_LABELS = ['K.O. !', 'DOUBLE KILL !', 'TRIPLE KILL !', 'QUADRA KILL !', 'MONSTER KILL !!'];
  const STREAK_VOICE = ['K.O.', 'Double kill', 'Triple kill', 'Quadra kill', 'Monster kill'];

  net.on('death', (msg) => {
    if (msg.id === myNetId) {
      weapon.cancelReload();
      // Mort dans l'arène : le serveur donne le point de réapparition (champ
      // optionnel `sp`) ; sinon retour en ville, comme toujours
      if (!msg.sp && hifi.active) hifi.exit();
      const sp = msg.sp
        ? { x: msg.sp.p[0], y: msg.sp.p[1], z: msg.sp.p[2], ry: msg.sp.ry }
        : ctx.repriseMission?.() ?? ctx.villeSpawn ?? ctx.pointDepart ?? spawnPoint(ctx.map?.k ?? 1);
      const riposte = ctx.riposte?.mort(msg.byName) ?? ctx.fort?.rouge?.mort(msg.byName); // (avant : la bagarre sait encore qui frappait)
      for (const abort of ctx.abortRides) abort();
      // Mort au volant : on coupe le moteur, la voiture reste sur place
      if (state.driving) {
        controls.setVehicle(null);
        state.driving = false;
        audio.engineStop();
      }
      // Mort en vol : on coupe le jetpack (mais on le garde en poche)
      if (controls.flying) {
        controls.setFlying(false);
        state.flying = false;
        jetpackGuns.setTrigger(false);
        audio.jetStop();
      }
      garde?.vengee(); // la garde a eu sa vengeance
      ui.damageFlash(true);
      navigator.vibrate?.([80, 40, 120]);
      const respawn = () => {
        controls.teleport(sp.x, sp.y, sp.z, sp.ry);
        ui.setHp(100);
      };
      // Dans l'arène, tué par quelqu'un : killcam d'abord (3 s, bouclier
      // d'apparition côté serveur), réapparition ensuite
      if (ctx.frappe?.impactee()) respawn(); // emporté par la frappe : on la regarde, pas de rejeu
      else if (!(msg.sp && msg.by && killcam.start(msg.by, msg.byName, respawn))) {
        respawn();
        ui.deathScreen(msg.byName, msg.cause, riposte);
      }
    } else if (msg.by === myNetId) {
      const now = Date.now();
      killTimes = killTimes.filter((t) => now - t < 9000);
      killTimes.push(now);
      const idx = Math.min(killTimes.length, STREAK_LABELS.length) - 1;
      // son d'élimination — différent si le coup fatal était à la tête
      audio.kill(lastHit.id === msg.id && lastHit.headshot && performance.now() - lastHit.at < 600);
      ui.hitmarker(lastHit.id === msg.id && lastHit.headshot, true); // croix rouge : élimination confirmée
      // (contre les zombies : ni bandeau ni annonce à chaque mort-vivant)
      if (arenaMatch.snap?.mode !== 'zombie' || !hifi.active) {
        ui.killBanner(STREAK_LABELS[idx]);
        audio.announce(STREAK_VOICE[idx]);
      }
      if (!hifi.active) ui.toast(`🎯 Tu as abattu ${msg.victimName} ! +${msg.xp ?? 50} XP (${msg.kills} kill${msg.kills > 1 ? 's' : ''} cette session)`);
      progress.refresh();
    } else if (!hifi.active) {
      ui.toast(`☠ ${msg.byName} a abattu ${msg.victimName}`);
    }
  });

  // --- Chat de proximité ---
  ui.onChatSend((text) => net.send({ t: 'chat', text }));
  net.on('chat', (msg) => ui.addChatLine(msg.name, msg.text));

  // --- MODÉRATION : signalements (U), messages du serveur, descente de police ---
  const report = createReport({ ui, spray, remotes, controls });
  const police = createPolice(ctx, { scene, controls, remotes, ui, spray, getMyId: () => myNetId });
  // Voiture conduite : roues, suspension, traces, fumée, crissement, score de drift
  const driveFx = createDriveFx(ctx, controls, ui);
  creerConducteur(ctx, { controls, tenue, pseudo: () => state.auth?.name ?? '' }); // (ton personnage au volant, vu de dehors)
  ctx.report = report;
  ctx.police = police;
  // Clips des dernières secondes (F8, menu ☰ → 🎬) : clips.js
  const clips = createClips({ renderer, ui, quality, isTouch: MOBILE });
  ctx.clips = clips;
  const quartiers = createQuartiersWar(ctx, { net, ui, controls });
  ctx.quartiers = quartiers;
  try { ctx.policeQuartier = createPoliceQuartier(ctx, { net, remotes, controls, quartiers, getMyId: () => myNetId, tracer: (a, b) => weapon.fx.spawnTracer(a, b) }); } catch (e) { console.warn('[police de quartier]', e); }
  ctx.combat = { controls, weapon, net, ui }; // (la garde du fort : world/fort/alerte.js)
  // tirer sur les passants réveille la ville (world/riposte.js)
  try { createRiposte(ctx, { controls, weapon, net, ui }); } catch (e) { console.warn('[riposte]', e); }
  // « Aujourd'hui à Lyon » : fêtes du jour et météo, une fois à l'arrivée
  setTimeout(() => { const l = todayLine(ctx); if (l) ui.toast(l); }, 9000);
  net.on('modo', (msg) => ui.toast(String(msg.text ?? '')));
  net.on('police', (msg) => police.start(msg));

  // --- Chat vocal de proximité (WebRTC) ---
  const voice = createVoice({
    getMyId: () => myNetId,
    getMyPos: () => controls.position,
    getRemotePos: (id) => remotes.getPos(id),
    onToast: ui.toast,
    onState: (on) => ui.setMicState?.(on),
  });

  if (window.__game) window.__game.voice = voice;
  // le téléphone pliable : carte, GPS, crew et appels (ui/telephone.js)
  ctx.monId = () => myNetId;
  createTelephone(ctx, {
    camera, controls, carte: poiMap, voice, getPos: (id) => remotes.getPos(id), colorOf: (id) => remotes.colorOf(id), toast: ui.toast, isTouch: IS_TOUCH,
    occupe: () => !!(ctx.inHiFi || ctx.dansCoco || state.mainsPrises || (state.boombox && boomMode === 'held') || ctx.motoneige?.enSelle || ctx.glisse?.batons || walkView || emotes.vue),
    raccourcis: [{ emoji: '💶', nom: 'Banque', run: () => ctx.argent?.ouvrir() }, { emoji: '📷', nom: 'Photo', run: () => capture.toggleMode(true) }, { emoji: '🏴', nom: 'Quartiers', run: () => ctx.quartiers?.open() }, ...(VILLE ? [] : [{ emoji: '🪂', nom: 'Où tomber ?', run: () => ctx.arrivee?.ouvrir() }]), { emoji: '🏆', nom: 'Classements', run: () => ui.toggleLeaderboards() }, { emoji: '💡', nom: 'Idées et bugs', run: () => idees.open('idee') }],
  });

  createArgent(ctx, { weapon, camera, notify: ui.toast, confetti: ui.spawnConfetti }); // argent, armurerie, patrouilles payées (world/argent.js)

  // --- Réseau ---
  // Les autres joueurs doivent voir l'arme qu'on tient : petit entier
  // (voir WEAPON_IDS dans weapon.js), 0 = rien en main.
  if (cadre.enAttente) { net.retenir(); audio.silence(true); }
  net.connect(() => {
    const s = controls.netState();
    if (state.weaponEquipped) {
      const idx = WEAPON_IDS.indexOf(weapon.id);
      if (idx >= 0) s.wpn = idx + 1;
    }
    return s;
  }, inviteFriend ? { ami: inviteFriend } : {});
  net.on('game', (msg) => {
    state.games.push(msg.game);
    state.leaderboards[msg.game.id] = [];
    arcade.syncMachines(state.games);
    ui.toast(`Nouvelle borne dans la salle : ${msg.game.title} (par ${msg.game.creator}) !`);
  });
  // sa propre borne (fabriquée en fond par le serveur) : prête, ou ratée
  net.on('gameDone', (msg) => { ui.toast(`✅ Ta borne « ${msg.title} » est prête ! Elle t'attend dans la salle d'arcade.`, 9000); audio.powerUp?.(); });
  net.on('gameErr', (msg) => ui.toast(`❌ Borne « ${msg.title} » : ${msg.error}`, 12000));
  net.on('leaderboard', (msg) => {
    state.leaderboards[msg.gameId] = msg.rows;
    if (ui.leaderboardsOpen()) ui.renderLeaderboards();
  });
  net.on('error', (msg) => {
    // Compte suspendu : écran d'explication (motif et date, DSA art. 17)
    if (msg.banned) {
      const d = document.createElement('div');
      d.className = 'overlay';
      d.innerHTML = '<div class="panel" style="width:440px"><h2>⛔ ACCÈS SUSPENDU</h2><p class="sub"></p><p class="sub">Tu penses que c’est une erreur ? Écris à la modération du jeu.</p></div>';
      d.querySelector('.sub').textContent = msg.error;
      document.body.appendChild(d);
      state.overlayOpen = true;
      document.exitPointerLock?.();
      return;
    }
    // Token rejeté par le serveur (base réinitialisée ?) : on repart de zéro.
    localStorage.removeItem('vibevps_auth');
    ui.toast(msg.error + ' Recharge la page pour choisir un pseudo.');
  });

  // --- Touches d'action ---
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Digit3') emotes.roue.relacher();
    if (e.code === 'KeyB') radioTouche(false);
  });
  let nearestInteractable = null;
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (idees.isOpen()) idees.close();
      else if (report.isOpen()) report.close();
      if (clips.isOpen()) clips.close();
      if (quartiers.isOpen()) quartiers.close();
      if (talk.isOpen()) talk.close();
      else if (shell.isOpen()) shell.close();
      else if (tagEditor.isOpen()) tagEditor.close();
      else ui.closeTopOverlay();
      return;
    }
    if (e.code === 'KeyL' && ui.leaderboardsOpen()) {
      ui.toggleLeaderboards(false);
      return;
    }
    if (state.overlayOpen) return;

    // Entrée : ouvrir le chat de proximité
    if (e.code === 'Enter') { ui.openChat(); return; }
    if (e.code === 'KeyE') tryInteract();
    // C : ouvre le mode photo (zoom à la molette), C à nouveau déclenche
    if (e.code === 'KeyC') {
      if (capture.modeOn) capture.take();
      else capture.toggleMode(true);
    }
    if (e.code === 'KeyJ') toggleJetpack();
    if (e.code === 'KeyK' && (controls.vehicle?.jet || controls.vehicle?.helico)) controls.dropPlaneBomb();
    if (e.code === 'F9') { e.preventDefault(); if (!e.repeat) ctx.cinema?.basculer(); }
    if (e.code === 'KeyH' && ctx.cinema?.on) ctx.cinema.suivant();
    else if (e.code === 'KeyH' && controls.vehicle?.plane) {
      const camMode = controls.togglePlaneCamera();
      const camLabels = {
        sol: '📷 Vue du pilote au sol',
        poursuite: '📷 Caméra poursuite',
        fpv: '📷 Caméra embarquée',
        cockpit: '📷 Caméra embarquée',
      };
      if (camMode) ui.toast(camLabels[camMode] ?? `📷 ${camMode}`);
    } else if (e.code === 'KeyH' && controls.vehicle) {
      // voiture : poursuite ↔ intérieur (le regard suit la glisse)
      const m = controls.toggleCarCamera();
      if (m) ui.toast(m === 'poursuite' ? '📷 Caméra poursuite' : '📷 Vue intérieure — le regard suit le drift');
    } else if (e.code === 'KeyH' && !e.repeat && !state.chatOpen && !e.ctrlKey && !e.metaKey && !ctx.inHiFi) {
      // (dans l'arène, H = marquer un ennemi : arenaMatch.js)
      toggleWalkView();
    }
    if (e.code === 'KeyB' && !e.repeat) {
      if (e.shiftKey) toggleBoomboxPlacement(); // Maj+B : poser/reprendre
      else radioTouche(true);
    }
    if (e.code === 'Digit3' && !e.repeat) emotes.roue.ouvrir(); // maintenu + souris, ou un chiffre
    if (e.code === 'Digit4' && !e.repeat) emotes.repeter();
    if (e.code === 'Digit5' && !e.repeat) emotes.jouer(codeEmote('doigt'));
    if (e.code === 'KeyF') spray.toggleMode();
    if (e.code === 'KeyG') spray.stampTag();
    if (e.code === 'KeyT') tagEditor.open();
    if (e.code === 'KeyL') ui.toggleLeaderboards();
    if (e.code === 'KeyP') ui.toggleAdmin();
    if (e.code === 'KeyU') report.open();
    if (e.code === 'F8') { e.preventDefault(); clips.isOpen() ? clips.close() : clips.open(); }
    if (e.code === 'KeyV') voice.toggleMic();
    if (e.code === 'KeyO') {
      quality.cycle();
      conseilQualite(quality.label);
    }
    if (e.code === 'KeyX' && state.isAdmin) {
      spray.deleteAimedTag().then((res) => {
        ui.toast(res.ok ? '🗑 Tag supprimé.' : res.error);
      });
    }
  });

  // --- Contrôles tactiles (mobile) ---
  if (TACTILE) { // (écran tactile, même si une souris est branchée : player/entree.js)
    createTouchControls({
      controls, weapon, spray, tagEditor, ui, voice, capture, emotes,
      throwNade: (k) => ctx.throwNade?.(k),
      toggleWalkView, cinema: () => ctx.cinema?.basculer(),
      inArena: () => Boolean(ctx.inHiFi),
      jetpack: () => toggleJetpack(),
      jetpackGuns,
      rcPlane: () => toggleRcPlane(),
      interact: () => tryInteract(),
      map: () => poiMap.toggle(), telephone: () => ctx.telephone?.basculer(),
      radio: () => { if (state.boombox || !ctx.radios?.suivante()) cycleBoombox(); },
      radioAuto: (bas) => radioTouche(bas),
      radiosRue: () => ctx.radios,
      placeBoombox: () => toggleBoomboxPlacement(),
      admin: () => ui.toggleAdmin(),
      report: () => ctx.report?.open(),
      idees: () => idees.open('idee'),
      quartiers: () => ctx.quartiers?.open(),
      crewInfo: () => ctx.quartiers?.crewInfo?.(),
      clip: () => ctx.clips?.open(),
      enquete: () => ctx.goneQuest?.montrer(),
      invite: () => ui.invite(),
      quality,
    });
    // Le prompt « ▶ JOUER » est lui-même tactile : plus besoin de viser le bouton E.
    ui.onPromptTap(() => nearestInteractable?.action());

    // Bloque le zoom pincé, le double-tap zoom et le geste Safari
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('gesturechange', (e) => e.preventDefault());
    document.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) e.preventDefault(); // pincement
    }, { passive: false });
    let lastTap = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTap < 300) e.preventDefault(); // double-tap
      lastTap = now;
    }, { passive: false });

    // Plein écran au premier appui (et sur le bouton dédié)
    const goFullscreen = () => {
      const D = cadre.doc(), el = D.documentElement; // (dans le cadre monde.html : c'est lui qui passe en plein écran)
      const fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (fn && !D.fullscreenElement) fn.call(el).catch(() => {});
      if (screen.orientation?.lock) screen.orientation.lock('landscape').catch(() => {});
    };
    window.addEventListener('touchend', goFullscreen, { once: true });
  }

  function onResize() {
    if (tailleTournage) return appliquerTailleTournage();
    const { w, h } = viewSize();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // pliage/dépliage (Fold), rotation : le budget de pixels se recalcule
    renderer.setPixelRatio(basePixelRatio() * renderScale);
    renderer.setSize(w, h);
    post.setSize(w, h, tailleSortie(renderer.getPixelRatio()));
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 250));
  window.visualViewport?.addEventListener('resize', onResize);
  // CARRÉ NOIR AU DÉMARRAGE (24/12/2026, capture de Polo) : la fenêtre avait changé de taille
  // (écran partagé, Fold déplié) pendant la construction de la ville, avant ces écouteurs —
  // l'image gardait la moitié de l'écran jusqu'au plein écran. On se recale en arrivant,
  // puis deux fois par seconde si la taille ne correspond plus.
  onResize();
  setInterval(() => {
    if (tailleTournage || document.hidden) return;
    const { w, h } = viewSize(), c = renderer.domElement.style;
    if (w > 1 && h > 1 && (Math.abs(parseFloat(c.width) - w) > 1 || Math.abs(parseFloat(c.height) - h) > 1)) onResize();
  }, 500);

  // --- Boucle principale ---
  const clock = new THREE.Clock();
  let fpsAccum = 0, fpsFrames = 0, fpsValue = 60, slowTicks = 0;
  let dynCooldown = 16; // laisse le démarrage se stabiliser avant d'ajuster
  let infoTimer = 0;

  function findNearestInteractable() {
    const p = controls.position;
    let best = null, bestDist = Infinity, basse = null;
    pres.length = 0;
    for (const it of ctx.interactables) {
      // (options : `y0`/`y1` = étage où l'objet est à portée, `when()` = actif ?)
      if ((it.y0 != null && p.y < it.y0) || (it.y1 != null && p.y > it.y1) || (it.when && !it.when())) continue;
      const d = Math.hypot(it.x - p.x, it.z - p.z);
      // `basse` : invite de fond (pêcher), seulement si rien d'autre n'est à portée
      if (it.basse) { if (d < it.r) basse = it; continue; }
      if (d < it.r + 2.5 && pres.length < 12) pres.push(it);
      if (d < it.r && d < bestDist) {
        best = it;
        bestDist = d;
      }
    }
    return best ?? basse;
  }
  // Où dessiner le rond d'une interaction (hud.js setPrompt) : sur l'objet
  // (`it.y` = hauteur du point ; sinon à hauteur de main au-dessus des pieds).
  // null = derrière soi, ou l'objet, c'est là où l'on est (véhicule…).
  const pres = [], _vise = new THREE.Vector3(), _regard = new THREE.Vector3();
  function viser(it) {
    const pieds = controls.position.y;
    _vise.set(it.x, it.y != null && Math.abs(it.y - pieds) < 6 ? it.y : pieds + 1.05, it.z).sub(camera.position);
    const d = _vise.length();
    if (Math.hypot(_vise.x, _vise.z) < 0.7) return null;
    camera.getWorldDirection(_regard);
    const cos = _vise.dot(_regard) / d;
    if (cos < 0.3) return { hors: true };
    _vise.add(camera.position).project(camera);
    const x = (_vise.x * 0.5 + 0.5) * window.innerWidth, y = (0.5 - _vise.y * 0.5) * window.innerHeight;
    // « regardé » : à moins de ~7° du centre, éteint au-delà de ~22°
    return { x: Math.max(24, Math.min(window.innerWidth - 130, x)), y: Math.max(40, Math.min(window.innerHeight - 60, y)), k: 1 - THREE.MathUtils.smoothstep(Math.acos(Math.min(1, cos)), 0.12, 0.38) };
  }
  function montrerInteractions(it) {
    const ou = it ? viser(it) : null;
    const autres = state.overlayOpen || controls.vehicle ? [] : pres.filter((o) => o !== it).map(viser).filter((q) => q && !q.hors).slice(0, 4);
    ui.setPrompt(it && !ou?.hors ? it.label : null, controls.vehicle ? null : ou, autres, !!it?.basse);
  }

  let stepTimer = 0;
  let wetToastAt = 0;

  let dropsAmt = 0; // gouttes sur l'objectif (voir la boucle)
  // ONDE DE CHOC (post.js, rendu ciné) : explosion visible à l'écran et
  // assez proche → l'image ondule autour d'elle (nades.js blast)
  const _shk = new THREE.Vector3();
  ctx.shockAt = (x, y, z) => {
    _shk.set(x, y, z);
    const d = _shk.distanceTo(camera.position);
    if (d > 45) return;
    _shk.project(camera);
    if (_shk.z > 1 || Math.abs(_shk.x) > 1.3 || Math.abs(_shk.y) > 1.3) return;
    post.shock(_shk.x * 0.5 + 0.5, _shk.y * 0.5 + 0.5, 1 - d / 45);
  };
  batchCityTiles(ctx, renderer, quality);
  let carresHaut = false; const porteeCarres = () => ((carresHaut = !!ctx.couronne?.enVol && controls.position.y > (carresHaut ? 700 : 950)) ? ctx.viewDistance : ctx.porteeVisee) ?? 2400; // (haut dans le ciel, la vraie ville n'est dessinée que de près)
  // un seul envoi par matériau au lieu d'un par carré (hors palier Moyen, qui a ses lots à lui)
  if (!VILLE && ctx.worldBound) try { ctx.lotsVivants = createLotsVivants(ctx, { scene, renderer, position: () => controls.position, portee: porteeCarres, actif: () => !ctx.inHiFi }); } catch (e) { console.warn('[lots vivants]', e); }
  // la ville par carrés : ce qui est loin quitte la mémoire (render/carres.js) — après les lots du palier Moyen
  try {
    ctx.carres = createCarres(ctx, {
      scene, renderer, lots: ctx.lotsVivants, position: () => controls.position, portee: porteeCarres,
      photo: (m) => (m ? !!ctx.buildingTileMeshes?.has(m) || m.userData.tileOf === ctx.terrainMesh : quality.preset.viewDistance < 1500),
    });
  } catch (e) { console.warn('[carrés]', e); }
  let shadowFrame = false, shadowTick = 0;
  const _shR = new THREE.Vector3(), _shU = new THREE.Vector3(), _shC = new THREE.Vector3();
  // Temps PROCESSEUR d'une frame (JS + envoi des commandes au GPU), lissé :
  // affiché à côté des fps. 30 fps avec peu de ms = plafond du navigateur
  // (mode économie d'énergie) ou carte graphique saturée, pas le jeu.
  let cpuMs = 0;
  // Diagnostic (toucher le texte en haut à gauche) : compteurs du rendu
  // cumulés sur TOUTE l'image (ombres + scène + post-traitement)
  let diagText = '', diagPeak = 0, diagCalls = 0, diagTris = 0, diagFrames = 0;
  const gpuName = (() => {
    try {
      const gl = renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const raw = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      return raw.replace(/^ANGLE \(|\)$/g, '').split(',').slice(0, 2).join(' ').slice(0, 44);
    } catch { return '?'; }
  })();
  let prechauffeFond = null, loopStart = 0, finChute = 0, vuesCachees = 0, dessinees = 0, tourPrechauffe = 0;
  // PAGE CACHÉE : un lot à la fois pour la carte graphique, que le monde visible occupe déjà (render/cadence.js). Arrivée par le ciel :
  // la ville se prépare depuis son centre, mais l'œil est là où l'avion sera (versChamonix.js)
  const cadence = cadre.enAttente ? creerCadence(renderer) : null, parLeCiel = /[?&]arrivee=alpes/.test(location.search), CENTRE = new THREE.Vector3();
  if (cadence && window.__game) window.__game.cadence = cadence;
  let dernierShader = '', pireShader = null;
  cadre.etape = () => (cadre.pause ? 'prête' : loopStart ? `${cityShadows?.ready === false ? 'carte des hauteurs' : 'premières images'} (${cadence?.lots ?? 0} envois, pire ${cadence?.pire ?? 0} ms${prechauffeFond ? `, préchauffe ${Math.round(prechauffeFond.stats.mo)} Mo` : ''})` : dernierShader && window.__etapes?.at(-1)?.[0] === 'Préparation des shaders' ? `Préparation des shaders ${dernierShader}` : null); // (boîte noire du monde visible)
  // brume du départ (voir viewCap) : la portée suit la préchauffe en fond
  // (part des octets déjà passés, du plus proche au plus loin), sans jamais
  // monter plus vite que BRUME_VITESSE — elle ne redescend jamais
  let brumeLast = 0;
  function leverBrume() {
    const now = performance.now();
    const dts = brumeLast ? Math.min(0.25, (now - brumeLast) / 1000) : 0;
    brumeLast = now;
    const full = quality.preset.viewDistance, pf = prechauffeFond;
    const fin = () => {
      viewCap = null;
      applyViewDistance(quality.preset);
      if (window.__brume) window.__brume.levee = Math.round(now - loopStart);
    };
    // tournage, autre palier : tout de suite ; sans préchauffe ou au bout de
    // 45 s (arène, onglet en fond…) : on lève quand même
    if (state.tournage || full < 1500) return fin();
    const cible = !pf || pf.fini || now - loopStart > 45000 ? full : BRUME_DEPART + (full - BRUME_DEPART) * pf.avancement;
    const nv = Math.min(cible, viewCap + BRUME_VITESSE * dts);
    if (nv >= full - 1) fin();
    else if (nv > viewCap + 10) { viewCap = nv; applyViewDistance(quality.preset); }
  }
  // neige sous les pieds : 0 non, 1 fine (ville), 2 croûte de montagne (audio.footstep)
  const neigeSous = ctx.neigeSous = (p) => {
    if (ctx.inHiFi || ctx.sousVoute || ctx.sousBouchon || ctx.inPocket?.(p.x, p.z) || ctx.dansTunnel?.(p.x, p.z)) return 0;
    const M = ctx.montagne;
    if (M?.neigeAt && Math.abs(p.y - (M.H?.(p.x, p.z) ?? p.y)) < 1.2 && M.neigeAt(p.x, p.z) > 0.4 && (M.landAt?.(p.x, p.z)?.water ?? 0) < 0.4) return 2;
    return !M || VILLE === 'montsdor' ? (snowCover() > 0.3 && !ctx.refuges?.some((r) => r.dedans?.(p.x, p.z)) ? 1 : 0) : 0;
  };
  let mainsAvant = false, shadowVol = 0;
  const _oeilP = new THREE.Vector3(), _oeilQ = new THREE.Quaternion(), _portes = []; let _oeilF = null; // (caméra libre)
  function loop() {
    requestAnimationFrame(loop);
    if (cadre.pause) return; // monde prêt, caché derrière un autre (cadre.js)
    if (!loopStart) loopStart = performance.now();
    const frameStart = performance.now();
    renderer.info.autoReset = !ui.diagOn && !state.benchCalls;
    if (ui.diagOn) renderer.info.reset();
    const dt = Math.min(clock.getDelta(), 0.05);
    const banc = state.banc ?? boite; // mesure de fluidité (bancPerfs.js), sinon la boîte noire (boiteNoire.js)
    banc?.marque();

    gamepad.update(dt);
    controls.update(dt);
    // Les outils tenus en main ne peuvent pas réapparaître via un raccourci
    // pendant le vol : les mains restent exclusivement sur les manettes.
    // (de même dans un véhicule, quelle que soit la façon dont l'arme a été sortie)
    if ((controls.flying || state.driving) && state.weaponEquipped) weapon.toggle(false);
    if ((controls.flying || state.driving) && state.tagMode) spray.setMode(false);
    // wingsuit, parapente, chute, parachute : les deux mains sont prises, ni arme ni bombe (et les boutons s'effacent)
    const prises = state.mainsPrises = !!(ctx.wingsuit?.vole || ctx.glisse?.etat?.mode === 'vol' || (controls.skydiving && !controls.onGround) || ctx.ejection?.enCours);
    if (prises && state.weaponEquipped) weapon.toggle(false);
    // assis dans un train ou une cabine : on peut jouer avec son couteau (jeuCouteau.js), rien d'autre
    state.trajetCalme = Boolean(ctx.terRide || ctx.trainVoyage || (ctx.remontees?.ride?.l && ctx.hideSelfBody));
    state.sansArme = prises || ctx.sansArmes || ctx.nage?.actif || ctx.auTapis || Boolean(ctx.hideSelfBody && !state.trajetCalme) || Boolean(ctx.motoneige?.enSelle && !state.weaponEquipped) || (state.boombox && boomMode === 'held');
    roueArmes.update();
    if (prises && state.tagMode) spray.setMode(false);
    if (prises !== mainsAvant) { mainsAvant = prises; document.body.classList.toggle('mains-prises', prises); document.body.classList.toggle('voile-saut', prises && !ctx.wingsuit?.vole && ctx.glisse?.etat?.mode !== 'vol'); }
    // Une radio allumée est réellement tenue : aucun raccourci ne peut faire
    // apparaître une arme ou une bombe de peinture dans la seconde main.
    if (state.boombox && boomMode === 'held' && !controls.flying && !controls.vehicle) {
      if (state.weaponEquipped) weapon.toggle(false);
      if (state.tagMode) spray.setMode(false);
    }
    weapon.update(dt, controls.isMoving(), {
      moving: controls.speed() > 2.5, air: !controls.onGround, crouched: controls.crouched,
      // pleine course droit devant (à reculons ou en crabe on reste sous ce seuil)
      sprint: controls.speed() > 5.7 * (state.moveScale ?? 1) && controls.onGround && !controls.crouched && !controls.sliding,
      tac: controls.tacSprint, mount: findMount(),
    });
    controls.setLean(findPeek());
    // GOUTTES SUR L'OBJECTIF (rendu ciné, post.js) : sous la pluie elles
    // s'accumulent lentement ; le sprint les chasse ; à l'abri ou en voiture
    // elles sèchent
    {
      const p = controls.position;
      const dry = state.driving || ctx.tombeNeige || (ctx.inPocket?.(p.x, p.z) ?? false) || !!ctx.sousVoute;
      const rain = dry ? 0 : ctx.inHiFi ? 0.7 : Math.max(0, Math.min(1, (env.storm ?? 0) * 1.3)); // (arène : léger, une impression)
      const sprinting = controls.speed() > 5.7 * (state.moveScale ?? 1) && controls.onGround;
      const goal = sprinting ? rain * 0.15 : rain;
      dropsAmt += (goal - dropsAmt) * Math.min(1, dt * (goal < dropsAmt ? (sprinting ? 2.5 : 0.5) : 0.12));
      post.setDrops(dropsAmt);
    }
    aimAssist(dt);
    opticEl.classList.toggle('on', Boolean(state.weaponEquipped && weapon.optic && weapon.enJoue > 0.8 && !weapon.aiming));
    ui.setMounted(weapon.mounted);
    ui.setSpread(state.weaponEquipped ? weapon.spread * window.innerHeight * 0.5 : 0);
    // Bras en vue subjective : masqués au volant/aux commandes (caméra
    // externe ou poste de pilotage), sinon la pose suit ce qui est en main.
    // Exception : la vue « pilote au sol » de l'avion RC montre les mains
    // sur la radiocommande — on pilote depuis le corps du joueur.
    const rcSolView = Boolean(controls.vehicle?.remoteControl &&
      (controls.vehicle.camMode ?? 'sol') === 'sol');
    // (à bord du Rafale, c'est le corps du pilote qui tient les commandes : world/piloteBord.js)
    arms.setVisible(!(ctx.armsHold?.corps && controls.vehicle?.plane) && (!controls.vehicle || rcSolView || ((controls.vehicle.moto || controls.vehicle.plane) && ctx.armsHold)) && (!ctx.hideSelfBody || (state.trajetCalme && state.weaponEquipped)) && !(ctx.motoneige?.enSelle && !state.weaponEquipped && !ctx.armsHold) && !ctx.wingsuit?.vole && !ctx.glisse?.batons && !ctx.foretMains && !ctx.nageMains && !ctx.telephone?.en3d && !ctx.miroir && !(ctx.vtt?.etat && !ctx.armsHold)); // pédalo : on voit ses jambes, pas ses mains
    // Pas de réticule en vue « pilote au sol » (rien à viser) ni dans la
    // lunette du sniper (elle a son propre point fin de 3 px).
    ui.showCrosshair(!rcSolView && !weapon.aiming && !weapon.sightsUp); // (visée aux organes : pas de réticule)
    // La voile suit le joueur tant qu'elle est ouverte.
    parachute.visible = controls.parachuteOpen;
    if (parachute.visible) {
      const pp = controls.position;
      parachute.position.set(pp.x, pp.y + 5.2, pp.z);
      parachute.rotation.y = controls.yaw;
    }
    const armMode = rcSolView ? 'radiocommande'
      : controls.flying ? 'jetpack'
        : state.weaponEquipped && !(ctx.armsHold && controls.vehicle?.plane) ? 'weapon' // (Rafale : les mains sur les commandes)
          : (state.boombox && boomMode === 'held') ? 'boombox' : 'idle';
    // bras lisibles la nuit et dans l'arène (lumière d'appoint, arms.js)
    arms.setFill(ctx.inHiFi ? 0.2 : VILLE === 'foret' ? 0.3 + 3 * (ctx.foret?.U.aura.value.w ?? 0) : 0.04 + 0.18 * env.night);
    // (en avion, les prises sont posées par aviation.js, plus bas dans l'image : lues ici, elles avaient une image de
    //  retard — 3 m à 700 km/h, et les mains disparaissaient en vol)
    ctx.guitareEnMain?.vue(walkView && selfBody.ready, dt);
    const mainsTard = !!controls.vehicle?.plane && !rcSolView;
    if (!mainsTard) { arms.setHold(ctx.armsHold); arms.update(dt, armMode, controls.isMoving(), weapon.holder); }
    jetpackGuns.update(dt);
    // Enceinte : posée au sol, dans le panier du Vélo'v, ou tenue en main
    // (jamais flottante devant la caméra en jetpack/avion). Posée, son
    // volume décroît avec la distance et elle revient toute seule à +100 m.
    if (state.boombox) {
      const p2 = controls.position;
      if (boomMode === 'placed') {
        const d = Math.hypot(boomModel.position.x - p2.x, boomModel.position.z - p2.z);
        boombox.setVolume(gainForDistance(d, 0.3, 46));
        if (d > 100) {
          setBoomMode('held');
          ui.toast('📻 Trop loin de ton enceinte : elle est revenue dans ton inventaire.');
        }
      } else if (controls.vehicle?.bike && ctx.activeBike) {
        // Panier du Vélo'v : l'enceinte voyage devant le guidon
        if (boomMode !== 'basket') setBoomMode('basket');
        ctx.activeBike.updateMatrixWorld(true);
        boomModel.position.copy(ctx.activeBike.localToWorld(new THREE.Vector3(0, 1.08, -0.82)));
        boomModel.rotation.set(0, (controls.vehicle.heading ?? 0) + Math.PI, 0);
      } else if (boomMode === 'basket') {
        setBoomMode('held');
      }
    }
    boomModel.visible = Boolean(state.boombox &&
      (boomMode !== 'held' || (!controls.flying && !controls.vehicle)));
    banc?.marque('joueur et arme');
    spray.update(dt);
    remotes.update();
    police.update(dt);
    try { ctx.policeQuartier?.update(dt); } catch (e) { ctx.policeQuartier = null; console.warn('[police de quartier]', e); }
    try { ctx.riposte?.update(dt); } catch (e) { console.warn('[riposte]', e?.stack ?? e); try { ctx.riposte.calmer(); } catch { /* rien */ } ctx.riposte = null; }
    quartiers.update(dt);
    voice.update();
    range.update(dt);
    npcs.update(dt);
    garde?.update(dt);
    banc?.marque('autres joueurs et PNJ');
    if (banc?.upd) {
      for (const u of ctx.updatables) { const t = performance.now(); u(dt); banc.upd.set(u, (banc.upd.get(u) ?? 0) + performance.now() - t); }
    } else if (banc.animer) banc.animer(dt);
    else for (const u of ctx.updatables) u(dt); // (la mesure de fluidité, hors de son tour : elle plantait la boucle depuis l'arrivée de la boîte noire)
    equipage.apres(dt); // passagers des hélicoptères, une fois les appareils posés
    if (mainsTard) { arms.setHold(ctx.armsHold); arms.update(dt, armMode, controls.isMoving(), weapon.holder); }
    banc?.marque('animations du monde');

    // L'arme range la bombe (et inversement)
    if (state.weaponEquipped && state.tagMode) spray.setMode(false);

    // Moteur de la décapotable : la hauteur suit la vitesse
    if (state.driving && controls.vehicle?.bike) audio.roueLibre(Math.abs(controls.vehicle.speed ?? 0), (controls.vehicle.throttle ?? 0) > 0.05, dt); // (un vélo n'a pas de moteur)
    else if (state.driving) {
      const engineTopSpeed = controls.vehicle?.char ? 20 : controls.vehicle?.helico ? 82 : controls.vehicle?.jet ? 386 : controls.vehicle?.plane ? 68 : controls.vehicle?.moto ? 50 : controls.vehicle?.kind === 'f1' ? VMAX_F1 : controls.vehicle?.kind === 'hyper' || controls.vehicle?.kind === 'gt' ? VMAX_BOITE : 38;
      audio.engineUpdate(
        Math.min(1, Math.abs(controls.vehicle?.speed ?? 0) / engineTopSpeed),
        controls.vehicle?.throttle
      );
    }

    // Jetpack : poussée sonore + gerbe de particules sous les pieds
    if (controls.flying) {
      audio.jetThrust(controls.flyThrust);
      if (controls.flyThrust) spawnJetParticles();
    }
    updateJetParticles(dt);

    // Tombé dans le fleuve : petit message (la vraie nage viendra plus tard)
    if (controls.position.y < -1.2 && !ctx.nage && !state.driving && infoTimer <= 0 && !wetToastAt &&
        !ctx.inPocket?.(controls.position.x, controls.position.z)) {
      wetToastAt = Date.now();
      ui.toast('🌊 Glagla ! Rejoins un escalier de quai pour remonter.');
    } else if (controls.position.y > -0.5 && wetToastAt && Date.now() - wetToastAt > 8000) {
      wetToastAt = 0;
    }

    // Bruits de pas : cadence et volume selon la vitesse réelle
    const speed = controls.speed();
    if (controls.onGround && speed > 1.2 && !state.driving) {
      stepTimer -= dt;
      if (stepTimer <= 0) {
        audio.footstep(Math.min(1, speed / 10) * (ctx.inHiFi && state.perkBits & 1 ? 0.35 : 1), neigeSous(controls.position)); // (pied léger)
        stepTimer = Math.max(0.27, Math.min(0.7, 3.3 / speed));
      }
    } else {
      stepTimer = Math.min(stepTimer, 0.12);
    }

    // Ambiance jour/nuit + lumière qui suit le joueur (zone d'ombres de 190 m)
    updateEnvironment();
    adaptLight(dt, camera.position, env, renderer, sun, hemi, fill,
      naturalLight && (!state.tournage || tournageLumiere) && !ctx.inPocketHidden);
    // Carte d'ombre recalculée une frame sur deux (la passe d'ombre redessine
    // tout le décor proche : ~moitié du coût de la frame à pied). La lumière
    // ne suit le joueur QUE ces frames-là, sinon les ombres tressauteraient ;
    // à grande vitesse (avion, voiture) on garde toutes les frames.
    shadowFrame = !shadowFrame;
    // (18/12/2026, Polo : « en jetpack je descends sous 30 i/s ») : en
    // hauteur (plus de 35 m au-dessus du sol), les ombres d'en bas bougent à
    // peine à l'écran : carte refaite une image sur 4 (la lumière ne suit le
    // joueur que ces images-là, l'ombre reste juste entre deux)
    shadowTick = (shadowTick + 1) % 4;
    const highUp = camera.position.y - Math.max(0, ctx.terrainHeight?.(camera.position.x, camera.position.z) ?? 0) > 35;
    // (27/12/2026) avion ou hélicoptère décollé, au ras des toits : une image sur 3 — 24 à 29 ms de calcul relevées sur la tablette
    const vole = controls.vehicle?.plane && !controls.vehicle.remoteControl && !controls.onGround && camera.position.y - Math.max(0, ctx.terrainHeight?.(camera.position.x, camera.position.z) ?? 0) > 11;
    if (++shadowVol > 2) shadowVol = 0;
    // au volant, à bonne allure : une image sur deux là aussi (~5 ms par image rendues) ; l'ombre de la voiture elle-même,
    // qui sautillerait d'une image à l'autre, est une ombre de contact posée sous elle (driveFx.js)
    const auto = controls.vehicle && !controls.vehicle.plane, vAuto = auto ? Math.hypot(controls.vehicle.vx ?? 0, controls.vehicle.vz ?? 0) : 0;
    const allure = !globalThis.__sansAllure && rapide(ctx.allureRapide, vAuto, !!auto); // (banc : A/B dans la même page)
    if (allure !== !!ctx.allureRapide) { ctx.allureRapide = allure; ctx.partDecor = quality.level === 'eleve' || allure ? partDecor(quality.level === 'eleve' ? solK : 1, allure) : 1; }
    // forêt (31/12/2026, 40 i/s sur la tablette de Polo) : soleil fixe, décor immobile, et redessiner l'ombre coûte la moitié d'une image → une sur quatre, même au galop
    const shadowNow = VILLE === 'foret' ? shadowTick === 0 : allure && controls.vehicle.rig ? shadowFrame : highUp ? shadowTick === 0 : vole ? shadowVol === 0 : shadowFrame || speed > 12 || !!controls.vehicle || state.flying;
    renderer.shadowMap.autoUpdate = false;
    if (!ombresVues) sun.shadow.matrix.set(0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 1); // (hors du cadre : getShadow rend « au soleil »)
    if ((shadowNow || !ombresAvant) && ombresVues && !banc?.coupes.ombres) {
      renderer.shadowMap.needsUpdate = true;
      // centre CALÉ SUR LA GRILLE DES TEXELS dans le repère de la lumière :
      // en marchant, les bords d'ombre ne grésillent plus (le cadre avance
      // par texels entiers au lieu de glisser sous les murs)
      const tex = (2 * SHADOW_D) / sun.shadow.mapSize.width;
      _shU.set(0, 1, 0);
      if (Math.abs(env.lightDir.y) > 0.98) _shU.set(0, 0, 1);
      _shR.crossVectors(_shU, env.lightDir).normalize();
      _shU.crossVectors(env.lightDir, _shR).normalize();
      const p = controls.position;
      const a = Math.round(p.dot(_shR) / tex) * tex - p.dot(_shR);
      const b = Math.round(p.dot(_shU) / tex) * tex - p.dot(_shU);
      _shC.copy(p).addScaledVector(_shR, a).addScaledVector(_shU, b);
      sun.position.copy(_shC).addScaledVector(env.lightDir, 260);
      sun.target.position.copy(_shC);
    }
    if (cityShadows) {
      _csDir.copy(sun.position).sub(sun.target.position).normalize();
      _csNear.x = sun.target.position.x; _csNear.z = sun.target.position.z;
      _csNear.r = ombresVues ? SHADOW_D : 0; ombresAvant = ombresVues;
      // lumière du ciel : rues encaissées, cours et pieds de murs moins éclairés (plus doux la nuit : les lampadaires font le reste)
      cityShadows.update(_csDir, ctx.inHiFi ? 0 : 1, controls.position, _csNear, ctx.inHiFi || NO_AO_VILLE ? 0 : 0.5 - 0.22 * env.night);
    }
    // Rebond : à l'opposé du soleil (ou de la lune), presque à l'horizontale
    fill.position.set(-env.lightDir.x, 0.35, -env.lightDir.z).normalize()
      .multiplyScalar(100).add(controls.position);
    if (ctx.lieuClos?.k > 0.002) fill.position.sub(controls.position).lerp(_csDirClos.copy(ctx.lieuClos.dir).multiplyScalar(100), ctx.lieuClos.k).add(controls.position);
    fill.target.position.copy(controls.position);

    // AU VOLANT (voiture, Vélo'v) : aucune invite tant que l'on roule — le
    // « Couper le moteur et sortir » n'apparaît qu'à l'arrêt, petit, sur le
    // côté (body.car-drive, styles.css), au lieu de barrer l'écran en route
    const rideV = controls.vehicle && !controls.vehicle.plane ? controls.vehicle : null;
    document.body.classList.toggle('car-drive', Boolean(rideV));
    const rolling = rideV && Math.hypot(rideV.vx ?? 0, rideV.vz ?? 0) > 1.5;
    nearestInteractable = state.overlayOpen || rolling ? null : findNearestInteractable();
    montrerInteractions(nearestInteractable);
    ui.setRange(state.rangeSession);

    fpsAccum += dt;
    fpsFrames += 1;
    if (fpsAccum >= 0.5) {
      fpsValue = Math.round(fpsFrames / fpsAccum);
      fpsAccum = 0;
      fpsFrames = 0;
      // GARDE DE FLUIDITÉ : moins de 26 images/s pendant ~8 s d'affilée (hors
      // chargement) → on descend d'un palier tout seul, sauf si le joueur a
      // choisi le sien. Mémorisé : la prochaine visite se bâtit directement
      // au bon palier (matériaux et décor allégés compris).
      if (!document.hidden && performance.now() > 25000 && fpsValue < 26) slowTicks += 1;
      else slowTicks = Math.max(0, slowTicks - 2);
      // au palier Élevé, on raccourcit D'ABORD la portée (la ville légère prend la suite)
      if (quality.level === 'eleve' && ctx.couronne?.lyon && !ctx.couronne.enVol && !ctx.inHiFi && !document.hidden && !state.tournage && !state.definitionFigee && !viewCap) {
        const k = globalThis.__sansAllure ? 1 : globalThis.__solK ?? porteeSuivante(solK, { cpuMs, fps: fpsValue, vite: ctx.allureRapide });
        if (Math.abs(k - solK) > 0.005) { solK = k; ctx.partDecor = partDecor(solK, ctx.allureRapide); applyViewDistance(quality.preset); }
        if (solK > PORTEE_MIN_VITE + 0.1) slowTicks = Math.min(slowTicks, 6);
      }
      if (slowTicks >= 16 && quality.level !== 'bas' && !quality.manual && !state.tournage && !state.definitionFigee) {
        slowTicks = 0;
        quality.set(quality.lower()); // (mêmes shaders : rien à recompiler, voir ombresBaties et post.setLeger)
        ui.toast(`🖥️ Ça ramait : graphismes passés en ${quality.label} (touche O pour choisir toi-même).`);
      }
      // Résolution dynamique : si ça rame, on baisse la définition interne
      // par petits crans (jusqu'à 0,6×) ; quand ça respire, on remonte
      // doucement. Invisible sur une machine à l'aise, salvateur ailleurs.
      if (ctx.couronne?.enVol && controls.vehicle?.plane && !document.hidden) { const k = cpuMs > 14 && fpsValue < 50 ? Math.max(0.58, volK - 0.14) : cpuMs < 8.5 ? Math.min(1, volK + 0.07) : volK; if (Math.abs(k - volK) > 0.01) { volK = k; applyViewDistance(quality.preset); } }
      dynCooldown -= 1;
      if (dynCooldown <= 0 && !document.hidden && !state.tournage && !state.definitionFigee) {
        // Palier Bas : on vise 55-60 (seuil de baisse à 50) et la définition
        // peut descendre jusqu'à 0,5× ; sur PC, les crans s'enchaînent plus
        // vite (l'à-coup de réallocation ne se voit pas comme sur tablette).
        const low = quality.level === 'bas';
        const slowFps = low ? 50 : 45;
        const minScale = low ? 0.5 : 0.6;
        if (fpsValue < slowFps && aoOn && post.enabled) {
          // L'occlusion ambiante part la première (coût purement en pixels).
          // Après deux coupures, elle reste éteinte : pas de va-et-vient.
          aoOn = false;
          aoCuts += 1;
          post.setAO(false);
          dynCooldown = 4;
        } else if (fpsValue < slowFps && MOBILE && post.enabled && post.echantillons > 2) {
          // écran dense : ×2 au lieu de ×4 ne se voit pas, et soulage la mémoire de la puce
          post.regler({ samples: 2 });
          dynCooldown = 4;
        } else if (fpsValue < slowFps && !low && renderScale > minScale && limiteGpu(fpsValue, cpuMs)) {
          // C'EST LA CARTE GRAPHIQUE (22/12/2026, relevé de la tablette : 41 et
          // 29 i/s, « par le nombre de pixels ») : la définition qui tiendrait
          // ~52 i/s est prise TOUT DE SUITE — les crans de 0,1 toutes les 10 s
          // laissaient ramer près d'une minute — et retenue pour la prochaine fois.
          renderScale = definitionTenable(renderScale, fpsValue, minScale);
          applyRenderScale();
          retenirDefinition();
          dynCooldown = 8;
        } else if (fpsValue < slowFps) {
          // On rogne d'abord la PORTÉE DE VUE : c'est elle qui commande le
          // nombre de draw calls (~700 des ~950 mesurés au centre-ville
          // viennent du petit décor lointain). La définition d'image ne baisse
          // qu'ensuite, quand il n'y a plus de portée à gagner — une image
          // nette dans une ville plus brumeuse vaut mieux que l'inverse.
          const floor = quality.preset.viewFloor ?? 0.45;
          // (dans l'arène la portée ne change rien : décor minuscule, brume
          // fixe — on passe directement à la définition)
          if (viewScale > floor && !ctx.inHiFi) {
            viewScale = Math.max(floor, viewScale - 0.12);
            applyViewDistance(quality.preset);
            dynCooldown = 4;
          } else if (renderScale > minScale) {
            renderScale = Math.max(minScale, renderScale - 0.1);
            applyRenderScale();
            // Changer la définition réalloue canvas + tampons du composeur
            // (un à-coup visible sur tablette) : jamais plus d'une fois
            // toutes les ~10 s (~3 s sur PC au palier Bas).
            dynCooldown = low && !MOBILE ? 6 : 20;
          }
        } else if (fpsValue > 56) {
          // On rend d'abord la netteté, puis la distance de vue
          if (renderScale < 1) {
            // Remontée par crans plus larges et plus rares (même raison)
            renderScale = Math.min(1, renderScale + (MOBILE ? 0.06 : 0.1));
            applyRenderScale();
            retenirDefinition();
            dynCooldown = 30;
          } else if (viewScale < 1) {
            viewScale = Math.min(1, viewScale + 0.06);
            applyViewDistance(quality.preset);
            dynCooldown = 6;
          } else if (!aoOn && aoCuts < 2 && post.enabled && (!VILLE || VILLE === 'foret')) {
            aoOn = true;
            post.setAO(true);
            dynCooldown = 30;
          }
        }
      }
    }
    infoTimer -= dt;
    if (infoTimer <= 0) {
      infoTimer = 0.25;
      if (ui.diagOn) {
        const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
        const shown = `${avatarStats.drawn}/${avatarStats.models.length}`;
        const calls = Math.round(diagCalls / Math.max(1, diagFrames));
        const tris = diagTris / Math.max(1, diagFrames);
        diagCalls = diagTris = diagFrames = 0;
        diagText =
          `DESSINS ${calls} · TRIANGLES ${tris > 1e6 ? (tris / 1e6).toFixed(2) + ' M' : Math.round(tris / 1000) + ' k'}\n` +
          `AVATARS dessinés ${shown} · animés ${Math.round(avatarStats.animated * 4 / Math.max(1, fpsValue))}/image · PIC ${Math.round(diagPeak)} ms\n` +
          `IMAGE ${sz.x}×${sz.y} · PALIER ${quality.level.toUpperCase()} · OMBRES ${shadowsEnabled ? 'OUI' : 'NON'}\n` +
          `MÉMOIRE ${renderer.info.memory.geometries} géom. · ${renderer.info.memory.textures} textures\n` +
          `GPU ${gpuName}\nPour savoir ce qui coûte : ☰ → Réglages → 📊 Fluidité`;
        avatarStats.animated = 0;
        diagPeak = 0;
      }
      ui.setInfo({ fps: fpsValue, players: remotes.count(), pos: controls.position, cpu: Math.round(cpuMs), diag: diagText });
    }

    if (walkView && selfBody.failed) {
      walkView = false;
      ui.toast('Personnage indisponible · retour à la première personne');
    }
    emotes.update();
    const follow = chase.begin(dt, ((walkView || emotes.vue) && selfBody.ready &&
      canFollow(ctx, state, controls, state.boombox && boomMode === 'held')) || (tournageDos && selfBody.ready), speed);
    if (follow) arms.setVisible(false);
    selfBody.update(dt, follow || !!ctx.cinema?.on);
    blobs?.update();
    killcam.update(); // après controls/remotes : rejoue la scène si besoin
    ui.setCompass(camera.rotation.y, ctx.caps?.liste());
    if (!VILLE) tutorial.update(controls.position, ARCADE);
    banc?.marque('lumière et interface');
    freezer.update(); // après toutes les animations de la frame, avant le rendu
    // CAMÉRA LIBRE (éjection, caméra cinéma) : l'œil du joueur est emprunté le temps du rendu, puis remis
    const libre = ctx.cameraLibre && !state.killcam && !state.photoMode ? ctx.cameraLibre : null;
    if (libre) { _portes.length = 0; for (const c of camera.children) if (c.visible && !c.isLight) { c.visible = false; _portes.push(c); } _oeilP.copy(camera.position); _oeilQ.copy(camera.quaternion); _oeilF = [camera.fov, camera.near, camera.zoom]; libre(camera, dt); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
    // avatars hors champ ou trop loin : pas envoyés au GPU (marge plus large
    // au palier Élevé, où ils portent une ombre qui peut entrer dans l'image)
    camera.updateMatrixWorld();
    cullAvatars(camera, 130, quality.level === 'eleve' ? 5 : 1.6);
    // préchauffe en fond (render/prechauffe.js) : une tranche invisible par
    // image tant que tout le décor n'est pas passé une fois au GPU — 2 s
    // après l'arrivée, pas dans l'arène ni en tournage
    if (cityShadows?.ready !== false && performance.now() - loopStart > 1500 && !state.tournage && !document.hidden && !ctx.inHiFi) ctx.carres?.update(); // (l'arène est à 20 km : la ville y reste prête)
    masquerVides(scene, dt);
    if (ctx.arrivee?.enChute) finChute = performance.now();
    if (prechauffeFond && !prechauffeFond.fini && !ctx.arrivee?.enChute && (!finChute || performance.now() - finChute > 1500) && !ctx.inHiFi && !state.tournage && !state.definitionFigee && performance.now() - loopStart > (ctx.arrivee?.enChoix ? 300 : 2000)) {
      if (!cadre.enAttente || cadre.entre) { if (ctx.arrivee?.enChoix || fpsValue >= 40 || ++tourPrechauffe % 3 === 0) prechauffeFond.step(controls.position, !!ctx.arrivee?.enChoix); } /* (l'image peine : un tour sur trois) */ else if (prechauffeFond.stats.mo < 150 && cadence.libre()) { if (!parLeCiel) prechauffeFond.viser(controls.position, 450); prechauffeFond.step(parLeCiel ? CENTRE : controls.position, false, true); cadence.pose(); } // (carte d'arrivée ouverte : on ne voit pas la ville, on se dépêche)
    }
    if (viewCap) leverBrume();
    // CACHÉE DERRIÈRE UN VOL (30/12/2026) : ces images-là, personne ne les voit et la carte graphique est celle du monde visible — une sur huit suffit
    // (et seulement quand elle a fini le lot d'avant ; au sol, quand ce qui entoure l'arrivée est passé par petites tranches)
    const cachee = cadre.enAttente && !cadre.entre, dessine = !cachee || (vuesCachees++ % 8 === 0 && (parLeCiel || !prechauffeFond || prechauffeFond.prochePret || prechauffeFond.stats.mo >= 150 || performance.now() - loopStart > 40000) && cadence.libre());
    if (dessine) ctx.floorMirror?.render(); // flaques-miroirs de l'arène (render/mirror.js)
    if (!state.tournage && dessine) retros.render(); // (avant la brume : l'œil y est reposé juste après)
    if (dessine) ctx.nuages?.rendre(quality.level, dt); // (world/nuagesVol.js)
    setFogCamera(camera.getWorldPosition(_fogCamPos)); // brume en hauteur (atmosphere.js)
    setCityShadowCam(_fogCamPos);
    updateViewmodelFov(); // l'arme garde sa taille quel que soit le champ
    banc?.marque('tri du décor');
    interieurs.avant();
    try {
      for (let i = (banc?.charge ?? 1) - 1; i > 0; i--) { const o = renderer.shadowMap.needsUpdate; post.render(); renderer.shadowMap.needsUpdate = o; } // (rendus répétés de la mesure)
      if (dessine && !ctx.arrivee?.couvre()) post.render();
    } finally {
      interieurs.apres();
      chase.end(); // les entrées entre deux images repartent des yeux
      if (libre) { libre.fin?.(); for (const c of _portes) c.visible = true; camera.position.copy(_oeilP); camera.quaternion.copy(_oeilQ); [camera.fov, camera.near, camera.zoom] = _oeilF; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }
    }
    if (cachee && dessine) { dessinees++; cadence.pose(); }
    banc?.marque('envoi du rendu');
    ctx.chronoChamonix?.apresRendu(renderer.domElement); // (photo d'un beau passage)
    clips.capture(); // image tout juste rendue → encodeur (clips.js)
    if (ui.diagOn) {
      // (moyenne sur la fenêtre d'affichage : la carte d'ombre n'est
      // redessinée qu'une image sur deux, une seule image ne dit rien)
      diagCalls += renderer.info.render.calls;
      diagTris += renderer.info.render.triangles;
      diagFrames++;
      diagPeak = Math.max(diagPeak, performance.now() - frameStart);
    }
    cpuMs += (performance.now() - frameStart - cpuMs) * 0.05;
  }
  loading.set('Préparation des couleurs (shaders)…', 98);
  (window.__etapes ??= []).push(['Préparation des shaders', Math.round(performance.now())]);
  await yieldTask();
  // Préchauffage : un rendu hors boucle avec TOUS les modèles d'armes
  // devant la caméra compile d'avance leurs shaders PBR (et ceux du décor,
  // via le vrai chemin de rendu — composeur compris). Sans ça, la première
  // arme ramassée ou le premier joueur armé croisé gelait l'image.
  {
    const warm = new THREE.Group();
    for (const id of VILLE === 'ciel' || VILLE === 'foret' ? [] : WEAPON_IDS) { // (la page du ciel n'est qu'un passage en avion)
      if (cadre.enAttente) await souffler();
      const m = buildWeaponModel(id);
      m.traverse((o) => { o.frustumCulled = false; });
      warm.add(m);
    }
    warm.position.copy(camera.position);
    scene.add(warm);
    const feuillesArmes = (g, out) => g.traverse((m) => { if ((m.isMesh || m.isPoints || m.isLine || m.isSprite) && m.material) out.push(m); });
    // PRÉCHAUFFE (17/12/2026, chrono du téléphone de Polo : le rendu de
    // TOUTE la ville prenait 11 à 17 s) : au chargement, seulement ce qui
    // est à portée du joueur ; le reste se prépare en jouant, par tranches
    // invisibles (render/prechauffe.js). `?prechauffe=complet` = l'ancien
    // préchauffage de tout le décor d'un bloc (comparaison).
    const complet = new URLSearchParams(location.search).get('prechauffe') === 'complet';
    const shown = [], unculled = [];
    if (complet) {
      // TOUT le décor, même masqué (portée de vue, objets cachés) et hors
      // champ : sinon ses shaders — et leurs variantes d'ombre — se
      // compilaient en plein jeu, à la première apparition
      scene.traverse((o) => {
        if (!o.visible) { shown.push(o); o.visible = true; }
        if (o.frustumCulled) { unculled.push(o); o.frustumCulled = false; }
      });
    }
    // brume du départ (voir viewCap) puis portées de vue appliquées : le
    // rendu de préchauffage ne doit dessiner que ce que la 1re image verra
    if (!complet && quality.preset.viewDistance >= 1500 && ctx.worldBound && !new URLSearchParams(location.search).has('nobrume')) {
      viewCap = BRUME_DEPART;
      applyViewDistance(quality.preset);
      window.__brume = { depart: BRUME_DEPART };
    }
    if (!complet) for (const f of ctx.cullers ?? []) { try { f(1); } catch { /* masquage au 1er tour de boucle */ } }
    try {
      // compileAsync (KHR_parallel_shader_compile) : le pilote compile en
      // parallèle sans geler l'onglet — sur une puce graphique intégrée, la
      // compilation synchrone faisait un dernier bloc de plusieurs secondes
      if (complet) {
        // (dans la cible du vrai rendu : au palier Élevé, la cible HDR)
        const prev = renderer.getRenderTarget();
        renderer.setRenderTarget(post.sceneTarget?.() ?? null);
        const p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera);
        renderer.setRenderTarget(prev);
        await p;
      } else {
        const proches = objetsProches(scene, camera.position, Math.max(250, ctx.viewDistance ?? 600));
        feuillesArmes(warm, proches);
        await compilerObjets(renderer, proches, camera, scene, 30000, post.sceneTarget?.() ?? null, cadre.enAttente ? yieldTask : null, (i, n, ms, nom) => { if (ms > (pireShader?.ms ?? 0)) pireShader = { ms, nom }; dernierShader = `${i}/${n}, dernier ${nom} ${Math.round(ms)} ms, pire ${pireShader.nom} ${Math.round(pireShader.ms)} ms`; });
      }
      (window.__etapes ??= []).push(['Rendu de préchauffage', Math.round(performance.now())]);
      await yieldTask();
      // passe réelle : compile aussi les variantes d'ombre et le composeur
      // (culling normal hors `complet` : seul ce qu'on voit part au GPU).
      // Sans ombres ni rendu ciné (palier Bas) elle n'apporte rien et coûtait
      // un bloc de ~5 s en rendu logiciel (toute la ville dessinée d'un coup)
      // Page cachée : jamais d'un bloc (~7 s de carte graphique pendant lesquelles le monde visible était figé), voir `cadence`.
      if (!cadre.enAttente && (quality.preset.shadows || quality.preset.postfx)) {
        // ce que le rendu de préchauffage ajoute (chrono.js : où passent ses secondes)
        const i0 = renderer.info, p0 = i0.programs.length, g0 = i0.memory.geometries, x0 = i0.memory.textures;
        post.render();
        window.__warmStats = { programmes: i0.programs.length - p0, geometries: i0.memory.geometries - g0, textures: i0.memory.textures - x0, appels: i0.render.calls, triangles: i0.render.triangles };
      }
    } catch { /* le premier vrai rendu s'en chargera */ }
    for (const o of shown) o.visible = false;
    for (const o of unculled) o.frustumCulled = true;
    if (!complet) {
      prechauffeFond = createPrechauffeFond({ renderer, scene, camera, cible: () => post.sceneTarget?.() ?? null, loin: (o) => ctx.carres?.loin(o) ?? false });
      if (window.__game) window.__game.prechauffe = prechauffeFond;
      window.__prechauffe = prechauffeFond.stats; // chrono.js
    }
    scene.remove(warm);
  }
  if (renderScale < 1) applyRenderScale();
  if (VILLE === 'ciel' || VILLE === 'foret') { const a = scene.getObjectByName('salle-arcade'); if (a) a.visible = false; } // (à Bellecour, 100 km derrière l'horizon)
  (window.__etapes ??= []).push(['Première image', Math.round(performance.now())]);
  loop();
  if (cadre.enAttente) {
    // CHARGÉ CACHÉ (cadre.js) : quelques images pour compiler ce qu'on verra,
    // puis on prévient le cadre et la boucle s'arrête jusqu'à l'échange
    let vues = 0;
    const attendre = () => {
      if (++vues < 45 || ((dessinees < 4 || ctx.attendrePret?.() || cityShadows?.ready === false) && vues < 9000 && performance.now() - loopStart < 150000)) { requestAnimationFrame(attendre); return; }
      cadre.pause = true;
      cadre.pret();
      // on a encore des minutes de vol : le reste de la ville part à la carte graphique d'ici là, une petite tranche dix fois par seconde
      // (il partait après l'échange, sous les yeux du joueur : +375 shaders, +2 576 géométries, deux images de 0,7 s). Pas derrière un gros monde (mémoire).
      if (/[?&]arrivee=alpes/.test(location.search)) (function suite() { if (cadre.entre || prechauffeFond?.fini !== false || prechauffeFond.stats.mo > 150) return; if (!cadence.libre()) { setTimeout(suite, 40); return; } /* (le reste après l'échange, quand l'autre page a rendu sa mémoire) */ try { prechauffeFond.step(CENTRE, false, true); cadence.pose(); } catch (e) { console.warn('[préchauffe cachée]', e); return; } setTimeout(suite, 40); })();
    };
    requestAnimationFrame(attendre);
    cadre.sur('entrer', (m) => {
      cadre.entre = true; boite.entrer(); finChute = performance.now(); // (la préchauffe laisse passer l'arrivée)
      cadre.pause = false;
      clock.getDelta();
      // (cette page est désormais LE monde visible : un rechargement ne doit pas repartir cachée)
      try { const q = new URLSearchParams(location.search); q.set('cadre', '1'); history.replaceState(null, '', `${location.pathname}?${q}${location.hash}`); } catch { /* rien */ }
      try { ctx.entreeCadre?.(m.etat ?? {}); } catch (e) { console.warn('[cadre]', e); }
      audio.silence(false);
      // l'échange se fait une fois la première image posée
      requestAnimationFrame(() => requestAnimationFrame(() => { cadre.affiche(); setTimeout(() => net.liberer(), 700); }));
    });
  }
  // page quittée (monde.html) : elle rend tout, tout de suite — retirée telle quelle, le navigateur gardait ses 1,5 Go
  cadre.sur('mourir', () => {
    cadre.pause = true; const essai = (f) => { try { f(); } catch { /* la page part avec */ } };
    essai(() => net.fermer()); essai(() => audio.fermer()); essai(() => renderer.forceContextLoss());
    essai(() => scene.traverse((o) => { const g = o.geometry; if (g) { for (const a of [...Object.values(g.attributes ?? {}), g.index]) if (a) { a.array = null; if (a.data) a.data.array = null; } } if (o.instanceMatrix) o.instanceMatrix.array = null; if (o.instanceColor) o.instanceColor.array = null; for (const m of [o.material].flat()) for (const k in m ?? {}) if (m[k]?.isTexture) essai(() => { m[k].image?.close?.(); m[k].source.data = null; }); }));
    essai(() => scene.clear()); for (const k of Object.keys(ctx)) essai(() => { ctx[k] = null; }); window.__game = window.__osm = null;
  });
  suivreDemarrage({ renderer, quality, gpuName, montrer: new URLSearchParams(location.search).has('chrono') });
  loading.done();
  // MONTS D'OR : la salle d'arcade, Momo et le castelet de Bellecour tomberaient en pleine forêt (et leurs
  // invites avec) — le reste du monde garde ses bornes à Lyon
  if (VILLE === 'montsdor' || VILLE === 'foret') {
    const ici = (o) => Math.hypot(o.x, o.z) < (VILLE === 'foret' ? 1200 : 150), vider = (L) => { for (let i = L.length - 1; i >= 0; i--) if (ici(L[i])) L.splice(i, 1); };
    vider(ctx.interactables);
    for (const id of ['arcade', 'armurier', 'guignol']) { const i = ctx.pois.findIndex((q) => q.id === id); if (i >= 0) ctx.pois.splice(i, 1); }
    for (let i = ctx.pois.length - 1; i >= 0; i--) if (/^jetpack/.test(ctx.pois[i].id)) ctx.pois.splice(i, 1);
    for (const o of scene.children) if (o.isGroup && (o.position.x || o.position.z) && ici(o.position)) o.visible = false;
  }
  // OÙ TOMBER ? (28/12/2026) : la carte vue du ciel, on choisit son point, on y est jeté
  if (!VILLE) {
    ctx.arrivee = createArrivee(ctx, { controls, camera, scene, depart: spawnPoint(ctx.map?.k ?? 1), voyages: ctx.voyages, trouves: () => poiMap.found, premier: ciel, renderer, prechauffe: () => prechauffeFond, lointain: () => farCity });
    if (window.__game) window.__game.arrivee = ctx.arrivee;
    if (ciel) { ciel = null; try { await ctx.arrivee.ouvrir(); } catch (e) { console.warn('Carte d’arrivée :', e); document.getElementById('ciel')?.remove(); document.getElementById('arrivee')?.remove(); document.body.classList.remove('au-ciel'); ctx.cameraLibre = null; state.overlayOpen = false; } }
  }
  if (!VILLE) tutorial.start(); // (« Prends tes marques à Bellecour » : à Lyon seulement)

  if (!VILLE) ui.toast(`Bienvenue à Lyon ! La salle d’arcade est ${ctx.belleRot ? 'dans le pavillon de pierre, au sud-est de la place Bellecour' : 'au nord de Bellecour'}.`);
  // Signale le palier auto-détecté seulement s'il a réduit la qualité (rien
  // à dire pour une machine costaud qui tourne déjà en Élevé par défaut).
  if (quality.level !== 'eleve') {
    setTimeout(() => {
      ui.toast(`🖥️ Graphismes réglés sur ${quality.label} pour rester fluide — touche O pour changer.`);
    }, 4000);
  }
}

boot().catch((err) => {
  console.error(err);
  // WebGL indisponible (PC sans pilote graphique, accélération coupée) : le
  // dire clairement plutôt que d'accuser le serveur
  const gl = /WebGL|context/i.test(err?.message ?? '');
  document.body.innerHTML =
    `<div style="color:#ff6b81; font-family:monospace; padding:40px; line-height:1.6">
       Erreur au démarrage : ${err.message}<br>
       ${gl ? 'Ton navigateur n’a pas pu ouvrir la 3D (WebGL). Active l’« accélération matérielle » dans ses paramètres (Chrome : Paramètres → Système), mets à jour le pilote graphique, ou essaie un autre navigateur.'
            : 'Le serveur est-il lancé ?'}
     </div>`;
});

// Halo lumineux autour du soleil (dégradé radial)
function makeHaloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255, 248, 220, 0.9)');
  grad.addColorStop(0.25, 'rgba(255, 240, 190, 0.45)');
  grad.addColorStop(0.6, 'rgba(255, 235, 170, 0.12)');
  grad.addColorStop(1, 'rgba(255, 235, 170, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

// Enceinte portable tenue d'une main sur le bord gauche de la vue.
function buildBoomboxModel() {
  const g = new THREE.Group();
  const dark = new THREE.MeshLambertMaterial({ color: 0x23262d });
  const rim = new THREE.MeshLambertMaterial({ color: 0x697381 });
  const cone = new THREE.MeshLambertMaterial({ color: 0x343b46 });
  const cap = new THREE.MeshLambertMaterial({ color: 0x11151b });
  const accent = new THREE.MeshLambertMaterial({ color: 0xff3df0, emissive: 0x3b082f });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.23, 0.14), dark);
  g.add(body);
  for (const dx of [-0.105, 0.105]) {
    const speakerRim = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 16), rim);
    speakerRim.rotation.x = Math.PI / 2;
    speakerRim.position.set(dx, -0.015, 0.078);
    g.add(speakerRim);
    const speakerCone = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.062, 0.014, 16), cone);
    speakerCone.rotation.x = Math.PI / 2;
    speakerCone.position.set(dx, -0.015, 0.091);
    g.add(speakerCone);
    const dustCap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 12), cap);
    dustCap.rotation.x = Math.PI / 2;
    dustCap.position.set(dx, -0.015, 0.103);
    g.add(dustCap);
  }
  const display = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.012), accent);
  display.position.set(0, 0.075, 0.079);
  g.add(display);
  // Poignée semi-circulaire : la main gauche attrape son montant droit.
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.014, 6, 16, Math.PI), rim);
  handle.position.y = 0.125;
  g.add(handle);
  // Volume invisible mais raycastable, un peu plus large que la façade pour
  // rendre le toucher confortable sur téléphone.
  const hitArea = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.34, 0.22),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitArea.userData.radioControl = true;
  g.add(hitArea);
  // Haut-parleurs face à la caméra (+z), radio déportée vers l'extérieur.
  g.position.set(-0.5, -0.26, -0.76);
  g.rotation.set(-0.05, -0.05, -0.08);
  return g;
}

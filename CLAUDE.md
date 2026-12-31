# CLAUDE.md — VibeVPS / Lyon Arcade

Jeu 3D multijoueur dans le navigateur : un Lyon low-poly (Bellecour, Fourvière,
le Crayon, Rhône/Saône) avec salle d'arcade, tir PvP/PNJ, graffiti et
progression. Tout le code, les commentaires et l'UI sont **en français**.
Vision et feuille de route (document unique) : `docs/VISION-VIBE-LYON.md`.

## Déploiement — IMPORTANT

- **La branche de production est `claude/3d-arcade-map-vps-5v3opg`.**
  Le VPS exécute un cron qui vérifie **toutes les minutes** si cette branche a
  bougé, puis met à jour tout seul (pull + build + restart).
- Pour livrer : développer sur ta branche de travail, puis **fusionner dans
  `claude/3d-arcade-map-vps-5v3opg`** et pousser. Ne jamais compter sur un
  simple push de branche de travail pour déployer.
- Un « go » de Polo vaut feu vert pour fusionner dans la branche de
  production et pousser (précisé le 10/11/2026) — pas besoin de redemander.
- `client/dist/` est gitignoré : le build de prod se fait sur le VPS.
  Le serveur sert `client/dist` s'il existe (voir `server/src/index.js`).
- Les migrations SQLite s'appliquent au démarrage du serveur
  (`server/src/db.js`, `ALTER TABLE` dans des try/catch).

## Commandes

```bash
npm install        # racine + workspaces client/serveur
npm run dev        # serveur (3000, API+WS) + client Vite (5173) en parallèle
npm run build      # compile le client dans client/dist
npm start          # serveur de prod (sert client/dist)
```

## Échelle de la carte — IMPORTANT (10/12/2026, demande de Polo)

- La ville est à l'ÉCHELLE RÉELLE (1 unité = 1 m, hauteurs réelles) :
  `MAP_SCALE` / `MAP_HSCALE` = 1 dans `shared/quartiers.js`. Le fichier
  lyon-osm.json reste GÉNÉRÉ à 0,5 / 0,6 (réglages éprouvés de
  fetch-osm.mjs) et porte `scale` / `hScale` ; `shared/osmScale.js`
  `rescaleOsm` le remet à l'échelle au chargement (client), au démarrage et
  à chaque mise à jour (serveur, osmUpdate.js) — `tools/rescale-osm.mjs` fait
  pareil sur un fichier. Migration unique des tags en base (db.js, table
  `meta`, `map_scale`) : x, z × 2, y × 5/3, quartier recalculé.
- Client : `world/mapScale.js` — `MAP.k` (sol) et `MAP.kh` (hauteurs) par
  rapport aux anciens réglages (0,5 / 0,6), posés par `buildRealCity`. Toute
  grandeur DE CARTE réglée à l'époque (emprise, distance entre lieux,
  tolérance de détection, gabarit de place, position codée en dur près de
  Bellecour) se multiplie par `MAP.k` / `MAP.kh` ; les OBJETS RÉELS
  (voitures, gens, arbres, mobilier, armes) ne changent jamais de taille.
  `road.w` reste une CLASSE (3 / 4,5 / 5,5 / 7 / 8) : largeur physique =
  `roadWidthOf(w)` (× `MAP.road` = 1,5 à 1:1), puis ajustée aux façades
  (roadfit.js). `scaledSpot(o)` : repère codé en dur mis à l'échelle une
  fois. Monuments dessinés pour l'ancienne carte : `new Kit(…, { k, kh })`
  (monuments.js, repère réduit puis agrandi) ou `scaledCtx(ctx, x, y, z, k,
  kh)` (utils.js : maillages, colliders, interactions, POI, playerPos —
  basilique). Théâtre ×1,5, rues de quartier stationnées et circulées à 1:1.
  Bancs : `dump.mjs` (positions des POI à comparer entre échelles),
  `scale-shots.mjs` (captures + compteurs), `bridges.mjs`.

## Architecture

- `client/` — Three.js 0.172 + Vite, **zéro asset externe** : géométrie en
  primitives, textures en canvas procédural, audio 100 % WebAudio + synthèse
  vocale. Ça doit rester ainsi (poids ~180 kB gzip).
  EXCEPTION validée par Polo (28/10/2026) : la chanteuse du concert peut
  être un modèle .glb (image → 3D, brief Grok dans le Drive
  `CallMeIt_rushs/Chanteuse_3D/`), chargé à l'approche du théâtre. Les
  musiques et clips de l'album sont aussi des fichiers (`public/music`,
  `public/clips`). EXCEPTION validée par Polo (30/10/2026) : avatars
  réalistes Microsoft Rocketbox (MIT) dans `public/avatars` (~650 Ko
  chacun + `anim_f`/`anim_m` partagés), préparés par `tools/rocketbox/`.
  RÈGLE ASSOUPLIE (14/12/2026, Polo) : textures « photo » autorisées
  (CC0 / maison) si le chargement reste rapide — l'objectif est l'effet
  « waouh » en se déplaçant. MATIÈRES DE PRÈS : `render/matieres.js`
  `withMatiere(mat, nom, { size, bump, mix, far })` pose
  `public/matieres/<nom>_c.webp` (couleur, 1024 px) + `_n.webp` (normales,
  512 px) en
  coordonnées MONDE xz sur un matériau de SOL, chaîné après son
  `userData.shaderPatch` (chaussée mouillée…) ; la couleur est divisée par
  sa moyenne (elle module sans teinter), relief des granulats, fondu au-delà
  de `far` (60 m), anti-répétition (2e relevé tourné de 37°, mêlé par une
  tache lue très floue dans l'image). Shaders compilés au départ avec des
  textures d'1 pixel : `startMatieres(renderer)` (main.js, 2,5 s après
  l'entrée) charge les images une à une et les fait apparaître en fondu,
  sans recompiler. Paliers Moyen et Élevé ; `?nomatieres` coupe. Posées
  sur : chaussée (`asphalte`, 3 m), trottoirs (`trottoir`, 2,5 m), sol
  (`sol`, 3,5 m : stabilisé — les pelouses de greens.js repeignent par-dessus).
  Pelouses et dallages aussi (14/12/2026) : `herbe` (pelouses de
  Bellecour — bandes fusionnées en 2 maillages nommés `pelouse-bellecour`,
  hors bakeSmallDecor — des places, et du terrain), `sousbois`, grain de
  pierre `trottoir` à chroma 0 sur les dallages des places (`stone()` de
  squares.js : un `material.clone()` PERD le patch, le reposer) et de
  l'esplanade de Fourvière, `sol` sur le stabilisé de Bellecour, ses allées
  et le gravier des places. COUCHES : `layers: [{ name, w, … }]` mêle
  plusieurs matières sur un matériau, `w` = expression GLSL du poids lue
  après color_fragment — `LAND_W` (carte d'occupation de greens.js, qui
  publie `landW` : x pelouse, y sous-bois, z stabilisé) et `MAT_GREEN`
  (verdeur de la couleur de sommet : prairies et jardins hors carte) ; la
  base prend le reste. Le terrain = sol + herbe + sousbois.
  MURS (`wall: true`) : projection sur le plan de chaque face (le long du
  mur × hauteur ; dessus et dessous des corniches comme un sol), bloc couleur
  posé juste avant `alphamap_fragment` (APRÈS facade.js, qui réécrit
  diffuseColor), `mask` = expression GLSL qui dose tout. Façades OSM :
  `enduit` (yellow_plaster, chroma 0,1, 55 m) hors vitres classiques (cellule
  u 0,27–0,73 / v 0,28–0,88) et hors verre moderne (`facadeGlass`) ; la
  lumière des fenêtres (émissif) n'est pas touchée. Monuments : `pierre`
  (sandstone_cracks, chroma 0, 70 m) sur `stone`, `paving` et `muse` de
  `makeMaterials` (monuments.js) — l'appareil dessiné garde ses joints.
  `swapMap(mat, nom, { color })` : pour un matériau dont les UV sont DÉJÀ en
  mètres, la photo REMPLACE sa texture peinte au chargement (+ normalMap,
  une recompilation) — murs des jardins des collines en `moellons`
  (medieval_blocks_02). Au palier Élevé, enhance.js remplace le matériau par
  une copie PBR : `mat.userData.enhanced` la désigne, swapMap la met à jour
  aussi (roughnessMap cuite sur l'ancienne image retirée). `normalOnly` : garder
  la texture peinte et ne prendre que le relief — troncs des platanes
  (`ecorce` = bark_platanus : c'est l'écorce brune du pied, la photo en
  couleur rendait les platanes bruns ; les plaques gris-vert peintes restent).
  Images = SCANS POLY HAVEN CC0 1K (asphalt_02, asphalt_pit_lane,
  gravelly_sand, forrest_ground_01, brown_mud_leaves_01, yellow_plaster,
  sandstone_cracks, medieval_blocks_02, bark_platanus ; `public/matieres/SOURCES.md`,
  ~3,4 Mo en tout en WebP), récupérés
  sur dl.polyhaven.org (hôte autorisé ; ambientCG redirige vers un hôte
  bloqué). `chroma` (0 à 1) = part de la teinte de l'image gardée (sol :
  0,3). Repli maison : `tools/matieres/gen.py` (graine fixe, même nom).
  `banc-photos.mjs --query=nomatieres` pour le A/B.
  HERBE DE PRÈS (14/12/2026) : `world/grass.js` `buildGrass` (main.js, juste
  AVANT tileBigMeshes : il relève en coordonnées monde les triangles des
  pelouses-maillages `pelouse-bellecour` / `places-pelouses`, et ceux des
  allées posées par-dessus, `allee-bellecour`, à exclure) — touffes de 6
  brins en TRIANGLES pleins (pas d'alphaTest : aucun surcoût de
  remplissage), double face mais normale NON retournée (`normal = vNormal`,
  sinon brins noirs), normales mi-ciel mi-face (fondues dans le gazon), pied
  sombre / pointe paille. UN InstancedMesh autour de la caméra (Élevé 22 m,
  pas 0,30 m ; Moyen 14 m, pas 0,36 ; rien en Bas ; `?noherbe`), replacé
  tous les 2,5 m ; décision, matrice et teinte calculées UNE fois par case
  (cache) puis recopiées : un pas coûte ~2 ms (10 ms sans cache, Élevé).
  Parcs : carte de greens.js (`ctx.greenLand`, pelouse pure), hors allées
  (`ctx.greenPaths`), rues (`ctx.greenOnRoad`), tram, eau, colliders de plus
  de 25 cm ; hauteur = maillage exact (`ctx.greenHeight`), teinte
  `ctx.greenLawnHex`. Bord du champ : les brins rapetissent (vertex shader),
  vent en rafales sur la pointe. Masquée à plus de 12 m du sol, dans l'arène
  et les poches. Banc : `banc-photos.mjs` relève `herbe` (touffes, ms d'un
  pas) dans stats.json, lieux `prairie` et `herbecarnot`.
  - `src/world/` — ville procédurale (`city.js`), vrai Lyon OSM optionnel
    (`cityReal.js`, activé si `client/public/lyon-osm.json` existe, généré par
    `tools/fetch-osm.mjs`), ciel (`sky.js`), PNJ (`npcs.js`).
  - VRAI RELIEF : `tools/relief.mjs` (appelé par fetch-osm, ou seul sur un
    JSON existant) lit les tuiles d'altitude Terrarium (AWS Open Data,
    décodeur PNG maison) → `data.relief` (grille Uint16 base64, hauteurs
    déjà × H_SCALE, ville plate ramenée à 0). Côté client `makeReliefFn` le
    remplace aux ellipsoïdes `data.hills` (repli), les collines descendent
    en pente continue vers l'eau (`waterDistanceFn`), les rues sont
    redécoupées tous les 6 m sur les pentes, les balmes se boisent
    (`buildGreenery`, rand dédié). JSON `version: 3` = relief.
  - Place Bellecour (ville OSM) : le gabarit `BELLECOUR_REAL` est RESSERRÉ au
    chargement sur le bord des vraies rues qui l'entourent (lancer de rayons
    dans le repère tourné, `cityReal.js`), pivot et angle inchangés
    (`ctx.belleRot.cx/cz` = pivot, ≠ centre du rectangle) — ne jamais
    supposer que le centre du rectangle est le pivot.
    `bakeSmallDecor(groupe)` (utils.js, appelé dans main.js après les
    saisons) fusionne le petit décor de la place (Lambert uni sans texture,
    sans nom ni userData) en 2 maillages : 92 draw calls → 2. Une pièce que
    le jeu doit retrouver ensuite doit donc porter un `name` ou un
    `userData`. Pelouse tondue en bandes et parterres à la française
    (`noSeason` : le gazon ne roussit pas). Globes de lampadaires : 80
    triangles à moins de 70 m, 20 au-delà (`?debug&nobake` pour comparer).
    Stand de tir et clos de pétanque suivent l'angle de la place :
    `rotatedCtx(ctx, cx, cz, yaw)` (utils.js) pivote maillages, colliders
    (murs longs découpés en cellules de ~1 m), interactions et POI d'un
    constructeur écrit en coordonnées droites (`RANGE.rot`).
    `petanque.js` : mène en tête-à-tête contre Dédé (3 boules chacun, le
    joueur lance le cochonnet, l'équipe qui n'a pas le point rejoue, chocs
    entre boules, premier à 13) ; Dédé choisit sa force en simulant le lancer.
  - Impacts de balles : `snapToWall` (main.js) recale le point sur le vrai
    tracé des façades (`ctx.wallFlat`, tous les murs OSM à plat) — les
    boîtes de collision sont droites, les murs en biais. Pas de trou sur les
    voitures (colliders `car: true`).
  - Carrefours (`buildOsmRoads`) : `onOtherRoad` écarte bordures, caniveaux,
    pointillés et zébras posés sur la chaussée d'une autre rue ; rotule
    d'asphalte à chaque nœud partagé. Lucarnes/cheminées : 230 m à pied
    (450 m au-dessus de 30 m), sans ombre portée.
  - `src/world/pentes.js` (vrai relief) : escaliers de pierre drapés sur la
    pente pour chaque `highway=steps` OSM (`data.steps` : p, w, n, inc ;
    repli : voies piétonnes à plus de 18 %), jardin en terrasses et balcon-
    panorama de la montée de la Grande-Côte (`planGrandeCote`, emprise
    réservée avant les bâtiments). Les rubans de rue prennent la hauteur du
    sol à CHAQUE coin (`drape` dans `buildOsmRoads`, plus de murs de
    soutènement génériques), rotules pavées aux coudes. Marches et terrasses deviennent le
    sol (`ctx.terrainHeight`, index spatial), `ctx.pentesCovers` écarte les
    arbres.
  - `src/world/jardins.js` (vrai relief) : jardins clos des collines
    (Saint-Just, Fourvière, Croix-Rousse…). Grille d'occupation à 2 m
    (bâti + rues), `ctx.gardenAt` mémoïsé ; clôtures le long des rues côté
    jardin (mur de pierre dorée, muret + haie, haie ; portails), arbustes
    et cyprès instanciés (plafonds, cœur de ville d'abord), sol des
    jardins repeint en pelouses sur `ctx.terrainMesh`. `buildGreenery`
    plante les arbres plus serré dans les jardins. `seasons.js` respecte
    `material.userData.noSeason` aussi pour les couleurs d'instance.
  - `src/render/` — rendu « ciné » au palier Élevé (`post.js` : bloom HDR,
    étalonnage, MSAA), reflets d'environnement procéduraux (`envmap.js`),
    matériaux PBR et profils extrudés (`materials.js`), passe matière sur le
    décor (`enhance.js` : normal/rugosité dérivées des textures + texture de
    détail en coordonnées monde, palier Élevé). `detail.js` : finesse du
    décor (persos PBR, houppiers, corniches) réservée au palier Élevé.
    MSAA : SEULE la scène est rendue en ×4, dans la cible de `ScenePass`
    (post.js : couleur + profondeur, lue directement par l'AO, copiée quand
    l'AO est coupée) ; les tampons du composeur sont simples, sans MSAA ni
    profondeur — avant, chaque passe plein écran écrivait puis résolvait 4
    échantillons (ticket #16). Une passe qui a besoin de la profondeur la
    prend sur `ScenePass.target`.
    `ao.js` : occlusion ambiante écran à demi-résolution (rendu ciné,
    coupée en premier par la résolution dynamique). `atmosphere.js` : halo
    du soleil dans la brume (patch global des chunks fog, tous paliers).
    `landmarkFog(mesh, k)` : perspective aérienne des grands repères (Crayon,
    basilique, tour métallique, monuments) — profondeur de brume × k, jamais
    masqués par la portée de vue. Portée adaptative bornée par
    `preset.viewFloor` (quality.js). Alpes (`buildAlps`) : trois plans de
    crêtes fractales dans une texture de DONNÉES (neige, versant, plan),
    couleurs calculées dans le shader depuis la couleur de la brume
    (jour : roche bleutée et neige ; nuit : silhouette au clair de lune).
    `buildOsmBuildings` saute les empreintes de moins de 1,6 m de large
    (ou 3 m posées sur une rue) : murs/auvents tagués building dans OSM.
    Bord de l'eau : seul le vrai masque d'eau compte (±4 m) — l'ancienne
    bande de 14 m autour du tracé rasait la 1re rangée des quais.
    Arbres : jamais sur une chaussée (`makeRoadTest(roads, marge)`),
    alignements décalés perpendiculairement à la rue.
    `sculpt.js` : modelage organique par champs de distance (union douce
    de volumes → maillage « surface nets » au chargement, mis en cache et
    partagé) — à utiliser pour tout personnage/statue/créature au lieu
    d'empiler des primitives.
  - `src/render/facade.js` : patch de shader des murs OSM — chaque fenêtre
    de la cellule répétée se décline (vitres en retrait par parallaxe,
    persiennes, voilages, balcons filants ; rez-de-chaussée v ∈ [0;1[ à
    bossages avec portes cochères et fenêtres à barreaux ; u < 0 = mur
    aveugle). Les étages se comptent depuis le trottoir (yBase), pas depuis
    la jupe enterrée.
    hasard tiré de floor(uv) + teinte de l'immeuble. `enhance.js` reprend
    `material.userData.shaderPatch` au palier Élevé.
  - `src/render/road.js` : chaussée et pavés qui se mouillent après l'averse
    partagée (`rainAmount`), flaques le long des caniveaux (miroirs au palier
    Élevé, reflets rasants assombris = façades d'en face). RONDS DE PLUIE
    dans les flaques (`roadRipple` : une goutte par cellule de ~45 cm en
    coordonnées MONDE `vRoadW`, anneau + normale inclinée), tant qu'il pleut
    (`roadTime` / `roadRain` mis à jour par `tickRoadWetness`). `roadWetness()`
    → impacts.js : balle sur un sol mouillé = GERBE D'EAU (gouttes claires
    dans la réserve d'étincelles + bruine) au lieu des étincelles.
    PAVÉS EN RELIEF (13/12/2026, demande de Polo) : `render/paves.js` —
    même principe que les tuiles canal : forme ANALYTIQUE (rangs de 15 cm,
    pierres de ~20 cm à joints irréguliers, dessus plat à chanfrein arrondi,
    chaque pierre un peu penchée, joints de sable), image de la chaussée
    CUITE depuis la même forme (`makePavesTexture`, 512 px pour 2,4 m), patch
    `pavesReliefPatch(full)` enchaîné APRÈS celui de la chaussée mouillée
    (la flaque aplatit la normale). Élevé : marche du rayon (6 à 16 pas + 4
    de dichotomie) ; Moyen : UN décalage borné + normale du relief (~4
    évaluations) ; Bas : image seule. Relief sous ~3 cm par pixel. Hachage
    SANS sinus (`pvHash`, miroir JS en f32). Mesuré en rendu logiciel, vue
    rasante sur un quai pavé : Moyen dans le bruit, Élevé +4 à 5 %.
    `?noparallaxe` coupe ; `material.userData.sansRelief` = patch sans relief
    (banc A/B à chaud).
  - `src/world/pigeons.js` : pigeons sculptés en InstancedMesh (corps + 2
    ailes = 3 draw calls), deux volées recyclées vers les coins proches du
    joueur (places, terrasses), envol si on approche (`ctx.scareBirds`).
  - `src/world/squares.js` : grandes places dallées à leur vraie position GPS
    (`lyonXZ(lat, lon)` = même projection que `tools/fetch-osm.mjs`),
    fontaines (Bartholdi aux Terreaux, Jacobins, Saint-Jean), tour
    métallique de Fourvière. `streetsigns.js` : plaques de rue émaillées
    pour les grandes rues reconnues à leur tracé réel (jamais de faux nom).
    `parked.js` : voitures garées en créneau (InstancedMesh par quartier).
  - `src/world/monuments.js` : cathédrale Saint-Jean, Saint-Nizier, Hôtel de
    Ville, Opéra (voûte rouge la nuit), Palais de Justice (24 colonnes),
    dôme de l'Hôtel-Dieu. Empreinte OSM
    repérée par un point GPS, marquée `b.monument` (sautée par
    `buildOsmBuildings` APRÈS ses rand()), profil rebâti dans un repère
    orienté sur les murs (`Kit` : géométrie fusionnée par matériau,
    colliders en cellules). La place Saint-Jean se recale devant la façade
    (`ctx.placeOverrides`).
  - `src/world/passerelles.js` : passerelles piétonnes de la Saône (Palais de
    Justice haubanée, Saint-Georges et Saint-Vincent suspendues), absentes
    des rues OSM. Traversée au plus court mesurée sur `ctx.waterMask` autour
    d'un point GPS, tablier bombé praticable, escaliers sur les quais.
    Réutilise le `Kit` exporté par `monuments.js`.
  - `src/world/funicular.js` : la ficelle Saint-Jean → Fourvière (ville OSM)
    à travers le parc du Rosaire, deux cabines contrepoids calées sur
    `Date.now()` (même horaire chez tous), embarquement par E à quai ; à
    bord, `ctx.rideFollow(fn)` → `controls.setRideFollow` : les contrôles
    lisent la cabine à l'instant du rendu (ni physique ni lissage). Le
    couloir (`ctx.ficelle`) est réservé avant la plantation des arbres.
  - `src/world/bridge.js` : ponts de pierre de la ville OSM (arches
    surbaissées, piles à becs, balustres instanciés au palier Élevé,
    dos d'âne `hump`, lampadaires versés dans `buildLamps` via
    `ctx.bridgeLamps`). `realBridges.js` les pose sur les VRAIS
    franchissements : `data.bridges` (ways bridge=* exportées par
    `tools/fetch-osm.mjs` : kind road|foot, n = nom, s = structure) + rues
    qui coupent l'eau (anciens JSON). Le tablier devient `ctx.terrainHeight`,
    `ctx.onBridge` masque le ruban de rue sur l'eau ; plus de ponts
    génériques à z fixes. Les passerelles OSM (kind foot) passent par
    `passerelles.js` (style d'après le nom ou la structure).
  - `src/world/berges.js` : péniches amarrées du quai Augagneur (rive gauche
    du Rhône), alignées sur le vrai bord de l'eau (polygones OSM, pas le
    masque à 4 m), 3 modèles en InstancedMesh, passerelles et bollards,
    guirlandes en points additifs allumées la nuit.
    Bas-ports de la rive gauche (`buildBasPorts`) : promenade basse au ras
    de l'eau (piste + pelouse + platanes) posée sur les premiers mètres du
    lit, praticable via `ctx.terrainHeight` / `ctx.basPortAt`.
  - Eau (`render/water.js`) : rides dans le sens du courant, écume au pied
    des quais et sillages des piles (`setShoreMap`, texture de distance à
    la rive cuite par `bakeShoreMap`, piles dans `ctx.bridgePiers`).
    FLEUVE CALME (16/12/2026, banc photo : « une mer agitée à taches
    sombres ») : rides ÉTIRÉES dans le sens du courant (lecture anisotrope,
    2,3 × plus longues en z) et deux fois moins hautes ; chaque couche
    s'efface selon l'EMPREINTE DU PIXEL au sol (`wFp`, dérivées de
    `vWaterPos`) — au loin et en rasant le motif se repliait en plaques à
    bords nets (aliasing), il devient un miroir où se lisent les façades
    d'en face ; CIEL REFLÉTÉ ANALYTIQUE (couleur de la brume à l'horizon,
    teintée de vert d'eau, vers un zénith plus profond, Fresnel de Schlick),
    la carte d'environnement ne compte plus que pour 30 % (son horizon net
    faisait basculer chaque ride ciel / sol) ; passage ciel → quais en
    dégradé (smoothstep −0,04 → 0,3, jamais tout à fait sombre) ; reflet de
    la photo de la ville sur une plage plus large (rdir.y < 0,24, dès 18 m)
    mais seulement AU-DESSUS de l'horizon de la photo (`rq.y`). `NO_SNOW` :
    la neige au sol (atmosphere.js) blanchissait le fleuve.
  - Ciel (`sky.js`) : 42 cumulus peints, seed fixe et dérive sur
    `Date.now()` (même ciel pour tous) ; panneaux instanciés qui ne pivotent
    qu'autour de la verticale (shader) : ils restent sur l'horizon quand
    l'avion s'incline (4 draw calls).
  - PERF (portées d'affichage) : `render/instlod.js` `lodInstances(im,
    { minD, maxD })` range en tête les instances à portée et réduit
    `im.count` (arbres 3D < 150 m / imposteurs au-delà, stores, enseignes,
    édicules, balustres de ponts, mâts de lampadaires) — ne jamais masquer
    une instance par une échelle zéro, le GPU la traite quand même.
    `culling.js` : petit décor masqué selon sa taille apparente
    (100·r m, plus tôt s'il a beaucoup de pièces, plancher 150 m), objets
    ajoutés après le démarrage repris toutes les 2 s. Lucarnes/cheminées
    des tuiles : 450 m. Tuiles de bâtiments de 200 m. Les grands ensembles
    (place Bellecour…) sont parcourus élément par élément.
    `render/freeze.js` : matrices figées pour tout ce qui existe au
    démarrage (scène comprise, caméra et ce qu'elle porte exclues),
    recalculées seulement si position/rotation/échelle changent (contrôle
    avant chaque rendu) — `getWorldPosition` juste après un déplacement
    peut donc retarder d'une frame. Carte d'ombre recalculée une frame sur
    deux (la lumière ne suit le joueur que ces frames-là), toutes les frames
    en véhicule ou au-delà de 12 m/s. `?debug&nofreeze` pour comparer.
  - Quais de Saône : `bouquinistes.js` (boîtes vertes du quai de la Pêcherie,
    ouvertes le jour). Rues : `cyclistes.js` (Vélo'v recyclés autour du
    joueur, comme `passersby.js`). Devantures en volume : `buildShopVolumes`
    (stores bannes rayés, enseignes en drapeau lumineuses la nuit ; côté
    fragment, la couleur d'instance est sous `USE_COLOR`).
  - `marches.js` : marchés du quai Saint-Antoine et du boulevard de la
    Croix-Rousse (étals instanciés, remballés la nuit). `traboules.js` :
    traboules VISITABLES (longue traboule/Tour Rose, cour des Voraces) bâties
    dans des POCHES hors carte sous le sol (`makePocket` : `ctx.pockets`,
    `ctx.terrainHeight` y renvoie le plancher, `ctx.inPocket`) ; portes aux
    vraies adresses, sortie par déclencheur au bout du couloir. `cafes.js` :
    salle de bouchon partagée (poche) ouverte depuis 5 devantures café.
  - `src/world/terraces.js` : terrasses de café devant les devantures
    « café »/« bouchon » (mobilier instancié par quartier, clients assis
    recyclés autour du joueur — `buildHuman({ seated: true })` ajoute des
    genoux). `roofs.js` : lucarnes et souches de cheminée en volume
    (InstancedMesh par tuile de ville).
    TUILES CANAL EN RELIEF (13/12/2026, demande de Polo) : parallaxe à
    occlusion dans un relief ANALYTIQUE (`TUILE_GLSL`, roofs.js : couverts
    arrondis tous les 40 cm, rangs de 32 cm à ressaut) — aucune lecture de
    texture, 8 à 32 pas selon l'incidence + 5 de dichotomie, normale
    analytique. Actif seulement sous ~5 cm par pixel, au-delà l'image de
    l'atlas, CUITE depuis la même forme (`tuileShade`) : les deux doivent
    rester identiques. Paliers Moyen et Élevé (`TUILE_RELIEF`), `?noparallaxe`
    pour comparer. Mesuré en rendu logiciel : +9 % debout sur un toit, rien
    depuis la rue. Le dessus plat des toits de tuiles est aussi en tuiles
    (rangs parallèles au plus long côté), plus en gravier teinté.
  - `src/world/avatars.js` : avatars Rocketbox (passants, Lucie, Marcel,
    Kévin) — `buildAvatar(nom)` a l'interface de `buildHuman` (group,
    hitMeshes, animate(phase, vitesse×2,6), clearTint, shirtMat) + talk(on) ;
    clips idle/walk/talk/sit par AnimationMixer (1 image sur 3 au-delà de 40 m),
    `{ seated: true }` = assis à table (terrasses, habitués des cafés) ;
    `swapForAvatar(ctx, objet, nom, opts)` remplace un PNJ sculpté déjà posé
    (marchands, patron du bouchon et convives, patronne) ; hors Élevé les noms
    sont ramenés à 3 femmes + 3 hommes (`pickName`) pour limiter le poids,
    modèles tournés de π (regard -z), Lambert hors palier Élevé, 3 draw
    calls chacun. Chargés en fond (6 au palier Moyen, 12 en Élevé, aucun
    en Bas) ; les passants sculptés sont échangés quand ils sont loin.
    Joueurs distants et bots de l'arène aussi (`remotes.js` `swapIn`,
    distribution `AVATAR_CAST` d'après le pseudo) : `setArmed` + `animateArmed`
    ramènent les bras en position de tir après l'animation (`aimBone`, sans
    hypothèse sur le repère des os), l'arme se pose sur le support `armR`
    recalé sur la main droite.
    Clips supplémentaires (captures Rocketbox, `tools/rocketbox`) : `run`
    (au-delà de 2,7 m/s) et `crouch` (`group.userData.crouch`). Mort : le
    corps bascule sur place 2,6 s (`fall` dans remotes.js, messages `death` /
    `akill`). `world/selfBody.js` : son propre corps à la 1re personne (même
    avatar `avatarFor(pseudo)`, tête et bras escamotés), aussi utilisé comme
    corps dans la killcam.
    Joueurs et bots : militaires en treillis (`PLAYER_CAST`, ramenés à
    `military_male_02` hors Élevé). `upgradeInPlace(ctx, human, nom, opts)` :
    remplace un humain sculpté par un avatar SANS changer de groupe ni
    d'objet (PNJ de `npcs.js`, Momo, toits-terrasses, cyclistes, habitués) —
    à préférer pour tout nouveau PNJ. Restent sculptés exprès : zombies de
    l'invasion, public du concert (bras animés os par os, perf).
    Équipes : losange au-dessus de la tête + brassard aux deux bras
    (`setBand`, anneau posé sur l'os du bras) — plus aucune lueur sur le corps.
    FLASH DE TOUCHE ET LISERÉ (07/12/2026) : chaque avatar a un patch de
    shader d'instance (`|avfx`, uniforms `uHitFx` / `uRimFx`, termes émissifs
    après `emissivemap_fragment`) : `setHitFx(k)` = éclair BLANC à chaque
    `hp` reçu (remotes.js `r.hitFx`, retombe en ~0,15 s, rien sur un soin ;
    les humains sculptés gardent la teinte rouge), `setRim(hex, k)` = liseré
    de silhouette, posé par `setTeam` sur les ADVERSAIRES (équipe relative 0,
    `RIM_FOE`, `RIM_K` 0,8) et repris au `swapIn`. Le liseré s'ÉLARGIT avec
    la distance (fxr³ → fxr^1,6 entre 12 et 45 m) et compense la brume
    `FogExp2` (× 1/brume, plafond × 1,8) : un adversaire à 40 m reste lisible
    dans la brume et le halo des néons (ticket #16).
    Arène : couleurs RELATIVES (rouge = ennemi, bleu = allié, tout le monde
    rouge en mêlée), tir ami autorisé — un coéquipier tué coûte 1 élimination,
    1 point et la « quenelle du karma » (−50 PV, `aevt` `tk`).
  - `src/world/human.js` (humains sculptés, repli et autres PNJ, UN SkinnedMesh par humain = 1 draw
    call : pièces fusionnées, os = anciens pivots armL/armR/foreL/legL/kneeL…,
    géométrie partagée, couleurs par sommet ; une arme se fixe sur l'os armR ;
    variantes `fem`, `veste`, `jupe`, `barbe`, coiffures court/casquette/
    long/chignon/chauve, carrure ±6 % — déduites des couleurs si absentes,
    figées pour les avatars des joueurs ; la TÊTE est sculptée sur sa propre
    grille fine `headCell` — 1,7 cm, 1,35 cm au palier Élevé — et fusionnée au
    tronc) et `src/world/statue.js` (Louis XIV,
    Saint-Exupéry et le Petit Prince).
  - Théâtre gallo-romain de Fourvière (ville OSM) : `theatre.js` (gradins
    praticables — `ctx.terrainHeight` réécrit dans l'emprise,
    `ctx.terrainMeshHeight` garde le maillage du sol sous la pierre),
    `concert.js` (concert permanent : PLAYLIST de tout l'album en boucle,
    titre + position de lecture déduits de `Date.now()` (`concertState` :
    track, next, t, playing), son spatial chargé à l'approche, écran géant en
    gros plan : la chanteuse est déplacée le temps du rendu dans une petite
    scène à part `closeScene` (même transformation que le théâtre, projecteurs
    propres) — jamais un 2e rendu de toute la ville ; faisceaux additifs
    dessinés le soir seulement), `singer.js`
    (la chanteuse des clips : modèle .glb riggé + os de mâchoire ajouté au
    chargement pour chanter, repli sculpté), `album.js` (titres, paroles par
    section). Ajouter un morceau : MP3 dans `client/public/music/` + une
    entrée dans `album.js`. Clip remplacé sur le VPS sans git :
    `node tools/fetch-clip.mjs <lien Drive> <nom>` → `server/data/clips/`
    (servi en priorité, `Cache-Control: no-cache`). Hors palier Élevé, la
    texture du clip n'est envoyée au GPU que 12 fois/s et la chanteuse ne
    porte pas d'ombre. Le HUD affiche les ms processeur par frame.
  - `src/world/roadfit.js` : rues ajustées aux façades (lancer de rayons
    sur les empreintes OSM, au chargement, ~0,2 s) : `road.rw` = largeur de
    chaussée rendue, `road.sw[i]` = trottoirs [gauche, droite] par tronçon
    jusqu'aux façades proches (≤ 4,5 m ; pavés de mur à mur). `road.w`
    reste la CLASSE (seuils) ; tout décalage latéral passe par
    `roadHalf(road)`. Le tracé n'est pas déplacé (réseau connecté).
  - Circulation (`traffic.js`) : en ville OSM, `buildTraffic(..., data.roads)`
    fait rouler une flotte recyclée autour du joueur sur le VRAI réseau
    (rues ≥ 7 m, voie de droite, sens uniques OSM `road.o` = ±1 exportés
    par fetch-osm (deux voies dans le même sens), relief et tabliers de pont via
    `ctx.terrainHeight`), berlines/décapotables conduisibles garées au bord
    des rues de 5,5 m ; les avenues de berge inventées ne servent plus qu'à
    la ville procédurale. Parapet des quais : `ctx.waterGuard` →
    `controls.setWaterGuard` empêche de descendre à pied dans le lit.
    VOIES (10/12/2026) : la chaussée libre est ce qui reste entre les files
    de stationnement (`parkingSides` / `PARK_W` exportés par parked.js) ; un
    double sens = la voie de sa moitié, trop étroit (< 3,2 m) = pas de
    trafic ; parked.js ne gare plus sur la chaussée d'une AUTRE rue
    (`onOtherRoad`). Mesuré : points de voie qui traversent une voiture garée
    14,8 % → 0,02 %. Le trafic garde ses distances (`followSpeed` : voiture
    de devant, même tronçon ou suivant via `net.outs`), freine et klaxonne
    derrière la voiture du joueur, et s'accroche avec elle (`bumpPlayer` →
    `ctx.bumpVehicle` → `controls.bumpVehicle`, 2 cercles par voiture).
    Restent ~5 % de points de voie qui frôlent un collider haut : coins de
    façade coupés aux carrefours et boîtes AABB des murs en biais.
  - VOITURES (10/12/2026, demande de Polo) : `world/carModels.js` = atelier
    commun, ZÉRO fichier (citadine, berline, coupé, cabriolet) —
    profil extrudé à arêtes arrondies avec passages de roue en arc, bocal
    vitré, pavillon, montants, boucliers, calandre, optiques, plaques. Avant
    en -z (comme le cap). Attribut `carFx` par pièce (0 garniture, 1
    carrosserie, 2 phare, 3 feu, 4 vitre, 5 chrome) : `makeCarMaterial` ne
    teinte QUE la carrosserie par la couleur d'instance, allume phares/feux
    (`carLights`, nuit ; `lights: 'off'` pour les garées, `'own'` pour la
    voiture conduite), reflets par pièce au palier Élevé. Finesses :
    `carGeometry(type, 1)` ~700 triangles (trafic, garées < 110 m),
    `carGeometry(type, 2)` ~200 (garées 110–230 m) ; parked.js = UN
    InstancedMesh par modèle et finesse pour toute la ville (`lodInstances`),
    8 draw calls au plus. `createCarRig(type, teinte)` = voiture « en
    pièces » (caisse sur pivot de suspension, roues sur pivots, feux stop,
    vraie vitre transparente du cabriolet, HABITACLE : tapis, planche de
    bord, compteurs allumés la nuit, volant, sièges, contre-portes — posé
    SUR la caisse pleine, dont le dessus est à belt + 7 cm à cause du
    biseau) : voiture conduite (UNE seule, `takeSharedRig`), décapotables.
    Joueurs distants : cabriolet de l'atelier. TOUTES les voitures garées se
    conduisent : parked.js `driveAnyParked` = UNE interaction posée 4×/s
    sur la voiture garée la plus proche (index à 20 m) ; au volant
    l'instance est rangée sous le sol dans ses deux finesses (copie de
    référence de lodInstances + re-tri forcé), reposée là où l'on descend.
    Phares : trafic roulant oui, voitures garées (parked.js et berlines du
    trafic, maillages `|p`) non.
    Banc : rendre les 5 modèles dans une page vide du serveur Vite.
    COQUE LISSÉE (13/12/2026, demande de Polo : silhouettes modernes comme
    les modèles Quaternius CC0) : la caisse n'est plus un profil extrudé mais
    un LOFT de sections (`lowerShell` / `shellRing`) — bas de caisse rentré,
    flanc bombé jusqu'à l'épaule, dessus galbé hors habitacle, coins arrondis
    en plan (`PLAN_R`) et en élévation, passages de roue en arcs dans le bas
    des sections (+ caisson sombre), joints de portière = bandes de la peau.
    Bocal lofté rentré vers le haut (`greenhouseShell` : vitres, arêtes et
    pavillon peints, montants B/C). Optiques qui tournent dans le coin
    (`slab` : boîte en finesse 0, panneau 2 triangles sinon). Vus de
    l'intérieur : montants (`beam`) et ciel de toit, cachés dehors derrière
    les vitres. V2 (13/12/2026, « encore primitif ») : nez et poupe en
    QUART DE SUPER-ELLIPSE en plan (`NOSE` / `TAIL` : la face avant est un
    arc, plus un mur plat), optiques = BANDES DE LA PEAU (segment épaule →
    arrondi, `kLight` : phares qui tournent dans le coin, calandre noire au
    centre et fond de calandre = face avant, bandeau de feux sur toute la
    poupe), lèvre / diffuseur sombres, flanc rentré vers le bas de caisse,
    montant B laqué noir, vitres moins noires, roues de la voiture conduite
    tournées (`LatheGeometry` : flancs bombés) avec cuvette sombre et 5
    doubles branches. V3 : optiques en DEUX segments (verre sombre
    `kLens` en bas, feu de jour `kLight` en haut — un trait de LED la nuit),
    bas de caisse / lèvre / diffuseur sombres aussi en finesse 1 (point de
    pied ajouté à l'anneau allégé), bossage de capot par modèle (`S.crown`,
    coupé 0,055), sortie d'échappement. Triangles : ~6,6 k (conduite et
    décapotables), 1 040 (finesse 1, avant 750), 284 (finesse 2, avant 316).
    Mesuré à Bellecour (Moyen) : 188 voitures dessinées, ~100 k triangles.
    V4 (13/12/2026, « habitacles courts, arrière pas assez développé ») :
    HABITACLE AVANCÉ ET ALLONGÉ — pare-brise reculé de 18 à 26 cm vers
    l'avant (`cowl` / `wsBase` : citadine −1,0, berline −0,98, coupé −0,62,
    cabriolet −0,72), pavillon plus long, coffre plus plein (`deckZ`) ; l'œil
    suit (`carEye` = wsBase + 1,3). POUPE : petit becquet de malle (le dessus
    relève avant de plonger), feux plus grands qui tournent sur l'aile,
    ligne d'ouverture de malle (`topSeams`), catadioptres, becquet de pavillon
    + 3e feu stop sur la citadine. Montant A intérieur aminci (3 cm : il
    passe à ~20 cm de l'œil). Triangles : finesse 1 ~1 070. `SPECS`, `carEye`, roues et collisions
    inchangés. L'habitacle reste SOUS le bocal (planche de bord sous le
    pare-brise, dossiers sous le pavillon : `ceil`).
    V5 (13/12/2026, « poursuis l'amélioration des voitures ») : DEUX MODÈLES
    DE PLUS dans `SPECS` — `suv` (SUV compact : garde au sol haute, `clad` =
    premier segment de la section monté à 15 cm et peint en plastique noir,
    ce qui borde aussi les passages de roue ; `rails` = barres de toit sur
    pieds) et `utilitaire` (fourgonnette : `van` = cote au-delà de laquelle
    les vitres latérales deviennent des panneaux peints et où se pose le
    montant B ; `doors` = joints de portière imposés, porte coulissante ;
    arrière presque vertical). Dans les rues : `MIX` de parked.js (~3 SUV et
    1 utilitaire sur 14) et `FLEET` du trafic ; collider des voitures garées à
    la hauteur du pavillon (`S.roof[2]`, l'utilitaire fait 1,88 m). +4 draw
    calls au plus côté garées (2 modèles × 2 finesses). REFLET DU CIEL SUR LES
    VITRES hors Élevé (`CAR_PBR` absent) : terme émissif sur `carFx` 4 —
    plus clair face au ciel (normale · haut de la vue) et en incidence rasante,
    éteint la nuit (`uCarNight` = `carLights` global) ; les vitres n'étaient que
    des trous noirs au Moyen.
    V6 (13/12/2026) : VERNIS hors Élevé (`makeCarMaterial`, sous `#ifndef
    CAR_PBR`) — reflet de la couleur de la brume dans le rayon réfléchi, coupé
    net à l'horizon (ligne claire / sombre des flancs bombés), Fresnel ; bas
    des flancs assombri (la chaussée se reflète) ; petit éclat du soleil
    (`directionalLights[0]`, ^64) sur tôle, chromes et vitres. Les voitures
    sortaient en plastique mat. `?novernis` coupe (`carVarnish`). Roues de
    finesse 1 : cuvette sombre + moyeu sur la face extérieure (roues de gauche
    tournées d'un demi-tour dans `carGeometry`), pneu à 12 pans. Essuie-glaces
    au pied du pare-brise (finesses 0 et 1). HABITACLE : deux cadrans cerclés
    de chrome (rétroéclairés la nuit) à aiguilles rouges, écran central,
    aérateurs, volant à moyeu et trois branches, rétroviseur intérieur.
    UTILITAIRE : cloison de cabine derrière les sièges (petite vitre) et
    garnissage des flancs (`vanCargo`) — on voyait la rue à travers les
    panneaux pleins ; montant B reculé derrière la tête (`van` 0,5). Banc :
    `window.seat(type, yaw)` de la page cmp (vue du conducteur entourée de
    murs de couleur : tout ce qui passe à travers la caisse se voit).
    V7 (15/12/2026, « les voitures doivent rejoindre le niveau de la carte ») :
    TROIS FINESSES pour les voitures garées (parked.js) — finesse 0 = la
    voiture complète SANS habitacle (`NOINT` : vitres opaques) à moins de
    `CLOSE` 20 m (jantes à branches, poignées, plaques, joints ; ~6 500
    triangles), finesse 1 jusqu'à 110 m, 2 jusqu'à 230 m ; pas de finesse 0
    au palier Bas. Finesse 1 : JANTE À 5 BRANCHES découpée dans un disque
    (`ShapeGeometry` à 5 trous, cuvette sombre derrière, flanc de pneu en
    anneau, pneu à 16 pans) — c'était un disque gris à moyeu. RÉTROVISEURS en
    goutte (ellipsoïde peint + miroir sombre vers l'arrière + pied noir
    jusqu'à la portière ; boîte au loin) — la boîte flottait au-dessus de
    l'aile. OMBRE SOUS LA CAISSE : aplat noir sous le plancher, dans
    l'empreinte (toutes finesses, 2 triangles). Shader : OCCLUSION du bas de
    caisse (`vCarY` = hauteur dans le repère de la voiture, carrosserie et
    garnitures × 0,56 au ras du sol → 1 à 62 cm) ; vernis plus présent hors
    Élevé (reflet de base 0,045, bas des flancs assombri dès l'incidence
    normale) + reflet large du soleil au demi-vecteur (^32). Pneu de la
    finesse complète à 20 pans. Mesuré (Moyen, lieux `incendie`, `cochere`) :
    +0,14 à +0,16 M triangles, +0 à +10 draw calls. Banc :
    `client/banc-voitures.html` (rue neutre éclairée comme le jeu, `?palier`,
    `?lod`) + `node tools/banc-voitures.mjs --lod=0|1|2 --vues=0..4
    --voitures=i,j` (0/1 trois-quarts avant / arrière, 2 profil, 3 rangée,
    4 roue).
    V8 (15/12/2026, « carrosseries plus proches des voitures de la rue ») :
    ENCADREMENT DES VITRES dans le bocal (`greenhouseShell`, finesses 0 et 1)
    — joint noir au pied des vitres latérales, cadre noir sous la gouttière,
    coin noir au pied du montant A (`z0 + 0,13`) et joint devant le montant C ;
    la vitre ne colle plus à la tôle comme une décalcomanie. NEZ ET POUPE
    moins arrondis en plan (`NOSE` bx 0,56 / AZ 0,34, `TAIL` bx 0,5 / AZ 0,28 :
    à 0,8 la face ne gardait que 20 % de la largeur, effet savonnette).
    Rétroviseurs en pavé arrondi (`RoundedBoxGeometry` des addons de three,
    0,22 × 0,12 × 0,085). PAS de modèle de marque (Porsche & co.) : formes
    génériques inventées seulement.
    V9 (15/12/2026) : FACE AVANT PEINTE — le fond de la face (`capMesh` du
    1er anneau) était noir sur toute la largeur depuis que le nez est moins
    arrondi (un masque) ; il est peint, et `bodyParts` y pose une calandre
    centrale à cadre chromé, des phares qui prolongent ceux des coins (verre
    + trait de LED) et une prise d'air basse derrière la plaque ; les coins
    des bandes d'optiques à moins de 3 cm du bout sont peints. PROPORTIONS :
    roues plus grandes (+2 cm de rayon par modèle), voie élargie (`wheelSlots`
    W/2 − 0,135, au ras des ailes), passages plus serrés (`ra` = r + 0,065) —
    des petites roues rentrées sous de grandes arches faisaient « jouet ».
    Banc : vue 5 = face avant.
    V10 (15/12/2026) : TRAFIC DE PRÈS en finesse complète — traffic.js
    `nearPools` : par modèle qui roule, une réserve de `NEAR_CAP` 4 places en
    `carGeometry(type, 0)` ; `setCar` y range une voiture à moins de
    `NEAR_D` 22 m (relâchée à 26 m, échange avec la dernière place : `count`
    = places prises) et range son instance allégée sous le sol. Pas au
    palier Bas. `ctx.trafficNear` / `ctx.trafficMoving` (bancs). NOUVEAU
    MODÈLE `sport` (« la sportive ») : sportive à moteur central au dessin
    INVENTÉ — nez très bas, habitacle avancé, pavillon court (1,24 m depuis le 18/12), capot
    moteur long et plat, poupe haute, becquet ; 1 sur 19 dans `MIX`
    (parked.js : le tirage des modèles garés a changé), 1 sur 11 dans `FLEET`.
    V11 (15/12/2026, retour de Polo sur la sportive : « le cylindre des
    passages de roue traverse tout le capot ») : AILES GALBÉES — `C.fender(z)`
    (shellOf) relève le bord du dessus de la section au-dessus des roues :
    assez pour passer l'arche (haut de l'arche + 5 cm) + un galbe voulu en
    cloche autour de chaque roue (`S.fender`, 0,02 par défaut, coupé 0,03,
    sportive 0,075), plafonné à 14 cm ; l'épaule suit (× 0,7), le milieu du
    capot reste bas (point ajouté à 0,68 / 0,55 de la demi-largeur). La
    contrainte « jamais d'inversion » de `shellRing` ne vaut plus que jusqu'au
    haut de l'aile. Avant : l'arche de la sportive dépassait le capot et
    chaque section était forcée à plat à sa hauteur. Sportive : capot 0,66,
    nez 0,47. Banc : vue 6 = capot vu d'en haut.
    V12 (15/12/2026, Polo : « moins massives, lignes plus fluides, les phares
    font autocollant ») : BLOCS OPTIQUES DANS LE SHADER — carFx 6 (phare) /
    7 (feu) : la couleur de sommet porte le GABARIT du bloc (r = bas, g = haut
    en y voiture, b = abscisse du projecteur extérieur le long de la bande,
    s = |x| + profondeur depuis le bout), la fraction de carFx = H / 10
    (`lampFx`). Phare : boîtier sombre, deux paraboles chromées à lentille,
    trait de LED en haut ; feu : glace rouge sombre, deux lames à LED, feu de
    recul ; reflet de glace (comme les vitres). Valeurs PAR SOMMET (le style de
    `gridMesh` peut rendre une fonction de la section) : sinon les traits
    faisaient des escaliers. Toute la bande épaule → dessus (`lampBand`),
    jusqu'à 6 mm du nez ; plus de pavés phares sur la face, calandre large
    (gw = 0,9 fw), prises d'air noires sous les phares (k = 1), lèvre et
    diffuseur au centre seulement. SECTION : bas de caisse rentré de 8,5 cm,
    arête de caractère à l'épaule (pli de 2 cm), flanc haut couché vers le
    vitrage (`topSeg`, 11 points en finesse complète). Au-dessus d'une arche
    le profil est COUPÉ à la hauteur de l'arche (`shellRing(C, z, ybCut)`),
    plus tassé (zone sombre au-dessus des roues) ; normales lissées sans les
    faces planes d'une section (jambes d'arche : bandes verticales). Horizon
    du vernis adouci (smoothstep −0,09 → 0,11 : dents de scie le long de
    l'arête). Sections tous les 12 cm en finesse complète. PROPORTIONS :
    nez, capot, ligne de caisse et pavillon abaissés (berline pavillon 1,46,
    citadine 1,48, coupé 1,34, SUV 1,62 ; capots −6 à −8 cm), bord d'attaque
    du capot plus net (`NOSE_RV` 0,045). Triangles : finesse 0 ~9 k (+13 %),
    1 ~2,1 k (+6 %), 2 inchangée. Banc : vues 7 / 8 = coins avant / arrière
    de près, `?nuit` (feux allumés), `window.camAt(i, [x, y, z], [x, y, z])`
    (repère de la voiture), `window.siege(i)` (vue du conducteur). Le banc
    photo au palier Moyen plante dans cette machine (aussi sur l'ancien code,
    mémoire) : passer par le banc des voitures ou le palier Bas.
    V13 (16/12/2026) : JANTES PAR MODÈLE — `RIM_STYLE` [dessin, teinte,
    étrier] : citadine `turbine` (12 aubes vrillées), berline `dix`, coupé et
    sportive `y` (branches en Y, étrier rouge), SUV `six`, utilitaire `acier`
    (tôle à ouïes, gros cache-moyeu), cabriolet `cinq`. `rimShape` trace le
    voile à la main en segments (cercle à 24 côtés, arcs des trous au pas de
    0,2 rad : un arc complet à faible subdivision tombait en losange). Finesse
    complète : voile EXTRUDÉ de 2,6 cm (flancs des branches visibles), fût
    sombre, DISQUE + ÉTRIER de frein visibles entre les branches, rebord usiné
    clair, cache-moyeu, 5 écrous. PNEU : l'ancien profil tourné était À
    L'ENVERS (faces vers l'intérieur : on voyait le fond noir à travers) —
    flancs et bande de roulement en trois tours dans le bon sens, flancs gris
    anthracite. carFx 8 (`FX.PNEU`) = garniture sans l'occlusion du bas de
    caisse (le pneu sortait noir d'encre). Finesse 1 : même dessin découpé à
    plat. Triangles : finesse 0 ~11 k (+2 k), 1 ~2,2 k (+0,1 k), 2 inchangée.
    V14 (16/12/2026) : HABITACLE DESSINÉ DERRIÈRE LES VITRES des voitures
    sans habitacle modelé (finesses 0 et 1 de `carGeometry` : garées, trafic ;
    la voiture conduite garde le sien) — aucune géométrie : la vitre porte le
    gabarit dans sa couleur de sommet (r = 2 + dessus de caisse, g = z de
    l'œil du conducteur, b = z de la banquette ou 50 sans places arrière,
    fraction de carFx 4 = pavillon / 10 ; `VIT` dans `greenhouseShell`), le
    vertex shader passe la direction du regard dans le repère de la voiture
    (`vCarV`, transposée de modelView × instanceMatrix) et le fragment lance
    le rayon dans une scène de boîtes (`carBox` / `carHit`) : dossiers,
    appuie-têtes, assises, banquette et ses appuie-têtes, planche de bord,
    volant (anneau), tapis, ciel de toit ; rien touché = la rue de l'autre
    côté (couleur de brume × 0,42). Couleur en émissif, sombre la nuit,
    effacée en incidence rasante (le reflet de la glace reprend). Banc :
    `banc-voitures.html?lod=0g` = voiture GARÉE de près (finesse 0
    instanciée ; `?lod=0` reste la voiture conduite).
    V15 (16/12/2026) : REFLET DE LA RUE dans le vernis hors Élevé — entre
    l'horizon et le ciel, le rayon réfléchi (passé en repère MONDE :
    `vec4(refV, 0) * viewMatrix`) rencontre une ligne de toits (hauteur selon
    l'azimut, `carN1`) et des façades sombres à fenêtres claires, effacées
    quand une fenêtre tient sous le pixel ou sur un galbe (fwidth × 5 : le
    motif s'y froissait). Reflet plus fort sur les teintes sombres (× 1,7 →
    × 0,75 selon la luminance). SALISSURE : `vCarDirt` par voiture (hachage
    de la teinte d'instance, fixe même en roulant ; parked.js nuance chaque
    voiture de ±4 % pour varier), voile brun-gris en traînées horizontales
    (`carN2`) sur le bas de caisse (carrosserie, garnitures × 0,6), sous
    74 cm, qui éteint le vernis (rugosité 0,85 au palier Élevé). DÉTAILS
    (finesse 0) : répétiteurs de clignotant orange derrière l'arche avant,
    trappe à carburant derrière l'arche arrière droite. Bruits SANS sinus
    (`carH1`). Reste : flancs arrière un peu froissés côté ombre (normales
    des sections autour de l'aile élargie).
    V16 (16/12/2026) : NORMALES DE LA SURFACE pour la caisse (`shellNormals`,
    passées à `gridMesh(rings, style, normals)`) — dérivées du profil NON
    coupé (`shellHalf`) le long de z (±2,5 cm) et le long de la section
    (`prm` de `shellRing` = segment et position de chaque point, y compris
    les points écrasés par la coupe au-dessus des arches). La moyenne des
    triangles d'une grille irrégulière faisait des plis verticaux dans le
    reflet des flancs arrière. Cassures du gabarit adoucies : évasement en
    plan en (1 − d²)², aile en maxima lissés (`smax`), rentrée de l'épaule
    près des bouts en smoothstep. Trappe à carburant = son seul JOUR (4 traits
    collés à la tôle) : le panneau plat ressortait en carré d'une autre teinte.
    Triangles inchangés. Reste : léger escalier du reflet de l'horizon le
    long des arches (sections tous les 12 cm).
    V17 (16/12/2026) : FACE AVANT — calandre et prise d'air basse en panneaux
    à coins arrondis (`roundPanel`) dont le motif est DESSINÉ PAR LE SHADER
    (carFx 9 `FX.GRILLE`, `grilleFx(demi-hauteur)` ; couleur de sommet = motif,
    demi-largeur signée — négative = cadre noir laqué, ≥ 5 = sans cadre —, y du
    centre) : lames, nid d'abeille, barrettes ou maille par modèle
    (`GRILLE_STYLE`), arête haute claire et fond noir (relief), fond assombri
    près du cadre, cadre arrondi chromé ou laqué, barre chromée en travers sur
    les calandres chromées, motif moyenné quand la maille tient sous le pixel ;
    arêtes et cadre prennent le reflet des chromes (`cGrS`). Les prises d'air
    des coins (bande k = 1 de la peau) ont le même motif. AUCUN écusson : un
    ovale chromé rappelait un logo connu. Antibrouillards prévus dans le
    shader (motif + 10) mais non posés (ils tombaient derrière la plaque).
    Barre chromée isolée du nez retirée. Finesse 2 : panneaux plats
    inchangés. Triangles : ±15.
    TRAFIC QUI ROULE (16/12/2026, Polo : « les jantes restent fixes ») :
    variante `carGeometry(type, lod, true)` — attribut `carWheel` par sommet
    (centre de sa roue + 1 arrière / 2 avant ; caisse : pivot à hauteur
    d'essieu + 0) ; `makeCarMaterial({ roll: true })` (define `CAR_ROLL`) fait
    dans le vertex shader (`carRollM`, position ET normale) : rotation des
    roues autour de leur essieu, braquage des roues avant, tangage et roulis
    de la CAISSE seule (les roues restent au sol). Attribut d'instance
    `carRoll` [rotation, braquage, tangage, roulis] par InstancedMesh
    (`rollGeo` de traffic.js : nouvelle BufferGeometry qui PARTAGE les tampons
    du cache + son attribut d'instance), recopié avec la place dans
    `nearRelease`. `dynamics` (traffic.js) : rotation = distance / rayon,
    braquage = atan(empattement × lacet / v), tangage d'après l'accélération
    (cabre / plonge, ±0,035 rad), roulis d'après v × lacet (±0,045), lissés.
    Les voitures garées gardent la géométrie et le matériau sans roues
    tournantes. CONDUITE : `pickNext` choisit la rue d'avance (le virage se
    prépare) et, dans cette rue, la file la plus proche (sens uniques à deux
    files : elles sautaient de biais de 5,6 m à chaque nœud) ; virages en
    COURBE DE BÉZIER entre les deux voies (`corner`, mis en cache sur le
    tronçon : rayon de raccord ≤ 7 m et ≤ 45 % de chaque tronçon, coin = 
    intersection des lignes de voie), cap = tangente ; décalage de file sans
    virage rattrapé en S (`shift`, ≥ 10 m) ; `turnCap` : vitesse de virage
    (≈ 3,2 m/s² latéraux) avec freinage anticipé. Mesuré (banc photo, Bas,
    voitures à moins de 135 m) : glissement latéral ≤ 0,1 × l'avance (24 ×
    avant), lacet ≤ 0,53 rad/s, vitesse médiane en virage 4,5 m/s contre 8,4
    en ligne droite. Banc : `banc-voitures.html?roulant=rot,braq,tang,roul`
    (+ `window.setRoll`) ; trajectoires : `--eval` de banc-photos qui relève
    `ctx.trafficMoving` sur 50 s.
  - CONDUITE (10/12/2026) : `player/carPhysics.js` `stepCar` — vitesse
    VECTORIELLE (`v.vx`, `v.vz`) distincte du cap : l'adhérence ronge la
    vitesse latérale (forte : la voiture suit son nez ; faible au FREIN À
    MAIN = Espace, ou en « power slide » plein gaz + plein braquage tenus
    0,55 s au-delà de 62 % de la vitesse max) ; le volant vise un lacet, un
    couple de rappel aligne le nez sur la trajectoire (contre-braquer tient
    l'angle, lâcher redresse) ; en glisse les gaz rendent de l'élan, angle
    plafonné ~70°. Réglages par modèle (`SPECS` : maxSpeed, accel, grip,
    driftGrip, turn). Vélo'v : même module, Espace = frein, pas de glisse.
    Klaxon = K, H = caméra poursuite ↔ INTÉRIEURE (comme les avions ;
    bouton CAM en tactile ; SAUT maintenu = frein à main, touché bref =
    klaxon). Vue intérieure `carSeatCam` : œil du conducteur (`carEye`),
    la tête suit la voiture et son roulis et REGARDE DANS LA GLISSE
    (cap − glisse × 0,85 en drift), se replace seule quand la glisse
    retombe ; souris = tête (`lookYaw`), recentrée 1,2 s après. Collisions (10/12/2026, v2) : `moveCar` (controls.js) = 3 CERCLES
    le long de la caisse (indépendants du cap), pas ≤ 35 cm, contre la VRAIE
    forme de l'obstacle quand le collider la porte : `seg` [ax, az, bx, bz]
    (tronçons de façade, cityReal.js — la boîte droite d'un mur en biais
    dépasse d'un mètre devant lui) ou `obb` [cx, cz, cap, demi-long., demi-larg.]
    (voitures garées, parked.js / traffic.js) ; sinon la boîte. `impactCar`
    (rebond, frottement, rotation si décentré). En voiture, la résolution
    VERTICALE ignore les boîtes de plus de 60 cm au-dessus des roues (un mur
    frôlé n'est plus un « sol » → toit). Tout nouveau collider de mur en
    biais ou de véhicule tourné doit porter `seg` / `obb`.
    VUE INTÉRIEURE v2 : pavillons relevés et reculés (pare-brise plus grand :
    `roof` citadine [0, 1.45, 1.53], berline [0.08, 1.08, 1.52], coupé
    [0.36, 1.02, 1.38] depuis la V4 des carrosseries), œil à 24 cm au moins sous le pavillon (`carEyeOf`),
    champ +6° et plan proche à 3 cm en vue intérieure (`SEAT_NEAR`, remis à
    la valeur d'origine en poursuite et à la sortie). INVITE DE SORTIE : aucune
    invite en roulant (> 1,5 m/s, boucle de main.js) ; à l'arrêt elle est
    petite, à droite (`body.car-drive #prompt`). TACTILE : `.car-pedals`
    (touch.js) GAZ / FREIN (arrière à l'arrêt) / DRIFT (frein à main) /
    klaxon → `controls.setPedals(gaz, frein)` ; au volant le joystick ne
    donne QUE la direction (la manette garde son stick complet) ; les autres
    boutons d'action sont masqués (`#touch-ui.car-mode`). Aide affichée :
    `DRIVE_HELP` (carModels.js, tactile ou clavier). V3 (10/12/2026) :
    réticule masqué au volant (`body.car-drive`) ; PARAPET DES QUAIS aussi
    en voiture (`moveCar` : avant / milieu / arrière testés contre
    `waterGuard`, choc vers le côté sec) — avant, la voiture tombait dans le
    lit ; réglage « nerveux » de `stepCar` (accélération ×1,22 à courbe
    cubique, volant 13/s, lacet 14/s, braquage ×1,18, pivot dès 3,5 m/s,
    freins 44 m/s²) ; zombies de l'invasion (`invasion.js`) : pas de
    morsure en voiture, fauchés au-delà de 3 m/s (repère de la caisse,
    `ctx.drivenCar()` donne aussi vx, vz, hl, hw), Garde Royale idem.
    Ponts coupés en plusieurs ways OSM : `chainWays` (realBridges.js)
    raboute les ways de même nature et même nom bout à bout (Kitchener-
    Marchand n'avait plus que ses trottoirs, bâtis en passerelles) ;
    `fitToWater` recale chaque bout de tablier sur le MASQUE d'eau (il
    finissait 10 m avant le quai) ; garde-corps des ponts = `seg` réels, et
    aucun garde-corps posé sur la chaussée d'un autre tablier (Université).
    Banc : `bridges.mjs` (obstacles sur l'axe de chaque tablier). Caméra de poursuite `chaseCam`
    : tournée vers la trajectoire en glisse (cap − glisse : glisse > 0 =
    la voiture part à DROITE de son nez), recul et champ avec la
    vitesse, secousse au choc, rabattue devant un mur. Décapotable / vélo :
    le regard suit le cap. `world/driveFx.js` : roues qui tournent et
    braquent, suspension (tangage / roulis), traces de pneus (UN
    InstancedMesh en anneau de 600), fumée (UN nuage de points),
    `audio.skid`, score de drift (×1 à ×5, record `lyon_drift_best`, un
    choc > 7 m/s fait tout perdre). Moteur : boîte à 6 rapports simulée dans
    `audio.engineUpdate` (le régime retombe au passage du rapport).
    Banc : essais Node scriptés de `stepCar` (entrée, tenue, sortie de glisse).
  - INVASION DES GONES ZOMBIES V2 (14/12/2026, ville, `world/invasion.js`) :
    une nuit sur trois, côté client seul (morsures par `ouch`, plafond 25).
    VAGUES toutes les 75 s de nuit (temps de jeu) : 5 + 2 par vague à la fois
    (réserve fixe : Élevé 16, Moyen 12, Bas 8 corps recyclés, aucune création
    pendant la nuit), plus rapides et plus solides ; COUREURS dès la 2e, GROS
    BOUCHONS (160 PV, morsure 16) dès la 3e ; tête = ×2, gerbes et flaques de
    `render/gore.js`. Avatars Rocketbox en peau de zombie (`setZombie`, pose par
    `animateArmed`, vitesse × 2,6) hors palier Bas. Sortie sur les TROTTOIRS
    (`ctx.streetRoads`, posé par cityReal.js), hors du champ si possible.
    CHAMP DE FLUX : grille de 2 m sur ±72 m autour du joueur, cases bloquées
    mises en cache (`colliders.nearby` + `touchesXZ`, boîtes de 0,9 à 1,6 m
    au-dessus du sol, toits `poly` ignorés), parcours en largeur refait quand
    le joueur change de case ou toutes les 0,8 s ; chaque zombie descend la
    pente (diagonales sans couper les coins), droit sur le joueur à moins de
    6 m, sondes de glissement le long des murs. Sans progrès depuis 8 s :
    recyclé ailleurs. LE GRAND GNAFRON (une fois par nuit, dès la 4e vague,
    case à part `boss`) : ×2,1, 1 100 PV (+150 par vague au-delà de la 4e),
    morsure 24, liseré orange, barre `#inv-boss` ; encaisse le pare-chocs
    (dégâts selon la vitesse, voiture repoussée, pas de vol plané) ; largué
    vivant, il ressort ; abattu → `onBoss` (main.js : `weapon.give('bazooka')`).
    Banc : `globalThis.__invasion = true` force la nuit d'invasion,
    `__invasionT = 230` saute à la vague 4 (une nuit dure ~5 min 50 : vagues
    1 à 5).
  - `src/world/missions.js` : PNJ causeurs de plein air (`createTalkers` :
    Lucie la guide à Fourvière, Guignol au castelet, Marcel à la ficelle,
    Kévin supporter de l'OL à Bellecour — posés à la 1re frame près de leur
    POI) et MISSIONS : bouton 📜 du dialogue → `POST /api/npc/quest` (Claude
    choisit un POI réel parmi ~10 envoyés + invente l'objet ; repli modèle
    sans IA), balise dorée + repère carte (`ctx.mapMarks`), ramassage à 9 m,
    retour au PNJ (remise à l'ouverture du dialogue) → `/npc/quest/done`
    (+80 XP, délai mini 20 s côté serveur). Encart de quête : la mission
    passe avant la quête de l'arsenal (`ctx.setMissionQuest`).
    Passants (`passersby.js`) : bulles de petites phrases (jour/nuit/pluie) ;
    trottoirs calculés à la 1re frame (les fontaines des places existent
    alors), tout obstacle de plus de 35 cm les coupe.
  - `src/world/hifi.js` + `arena.js` : ARÈNE DE BELLECOUR (carte fermée bâtie
    à x = 20000, entrée par la zone du Roi de la colline, sortie par le
    portail doré). Dépôt de conteneurs autour de Louis XIV (UN InstancedMesh
    + colliders, disposition symétrique par demi-tour, `makeRand`), décor
    fixe cuit (`flattenColored`), immeubles avec les façades de la ville
    (`facadeShaderPatch`, mêmes conventions d'UV) + toits Mansart cuits :
    ~10 draw calls. Orage permanent dans l'arène : `setRainFloor` (weather.js,
    plancher LOCAL de `rainAmount`) + `setRoadWetness` (road.js).
  - MATCHS DE L'ARÈNE : `shared/arena-layout.js` = plan de l'arène (données
    pures : conteneurs, obstacles, bases, `arenaBoxes()`), lu par le client
    (décor + collisions) ET le serveur. `server/src/arena.js` : matchs
    autoritatifs dès qu'un joueur est à x ≈ 20000 — modes `ffa`, `tdm`,
    `ctf`, `zone`, `course`, `sniper`, `couteau` (manche chronométrée + score limite, 12 s
    d'entracte, enchaînement `rotation` ou `meme`), 1 à 10 bots, 4
    difficultés (`DIFFS`). Les bots sont simulés au tick de ws.js (A* sur
    grille 1 m, ligne de tir par boîtes) et diffusés comme des JOUEURS
    (`pjoin` avec `bot: 1`, `states`, `shot`) : le client leur tire dessus
    par le `hit` habituel. Un joueur qui entre remplace un bot ; équipes
    redistribuées à chaque manche. Messages : `arena` (état, 1/s),
    `arenaTop`, `arenaSpawn`, `akill`, `aevt`, `arenaCfg` (client → serveur) ;
    `death` porte `sp` (réapparition dans l'arène) et `xp` optionnels.
    Scores : `arena_<mode>` dans la table scores. Client :
    `world/arenaMatch.js` (bandeau, fil des éliminations, tableau Tab,
    drapeaux, console de match, tableau des meilleurs au-dessus du portail,
    `weapon.setLoadout` pour snipers/couteaux, `remotes.setTeam`). Entrée
    permanente : portail doré au pied de Louis XIV (POI `roi`).
  - GRENADES ET SÉRIES (arène) : `shared/arena-nade.js` = physique de la
    grenade (`stepNade`, rebonds sur `arenaBoxes()`), jouée par le serveur
    (qui décide de l'explosion et des dégâts, arrêtés par les obstacles, tir
    ami compris) ET par chaque client (affichage) — la trajectoire ne passe
    pas sur le réseau. 2 grenades + 1 fumigène par vie, pas en modes snipers
    / couteaux. Le fumigène coupe la ligne de vue des bots (`smokeBlocks`).
    Messages : `nade` (client → serveur : `k`, `d` ; serveur → clients :
    `id`, `p`, `v`), `boom` (`k` f/s/q, `in` = délai pour la frappe),
    `nadeInv` (dotation + armure). Séries d'éliminations d'un joueur
    (`onStreak`) : 3 = drone-pigeon (noms ennemis révélés 12 s, côté client),
    5 = frappe de quenelles (6 impacts annoncés par un cercle rouge), 7 =
    armure de canut (100 points, `absorb`). Client : `world/nades.js`
    (touches physiques KeyQ / KeyZ, boutons 💣 💨, clics de sticks).
    Les bots lancent aussi (à partir de « normal », 1 grenade par vie) :
    `aimNade` simule 7 inclinaisons et garde celle qui tombe le plus près.
    Mode `zone` (zone à tenir) : cercle de 7 m qui bouge toutes les 45 s,
    1 point par seconde à l'équipe la plus nombreuse dedans (`tickZone`,
    champ `z` de l'instantané `arena`). Escalade : en l'air contre un rebord
    à moins de 1,3 m au-dessus des pieds, `controls.js` donne un second élan
    (on grimpe sur un conteneur en sautant contre lui).
    Rosettes de soin (`MEDS` dans arena-layout.js) : +50 PV au premier
    blessé qui passe dessus, retour 25 s après (`tickMeds`, champ `m` de
    l'instantané `arena`, `aevt` `med`, message `hp` avec `regen`) ; les bots
    sous 45 PV vont en chercher une (sauf en facile). Bases peintes au sol en
    modes par équipes (bleu = la sienne). Lumière : dans l'arène
    (`ctx.inHiFi`), `daylight` ne descend jamais sous 0,75 (env.night ≤ 0,25,
    ce qui pilote la ville, les invasions…) MAIS les couleurs sont forcées en
    NUIT NÉON (07/12/2026, demande de Polo : viser le rendu d'un shooter
    Unreal vu sur X) : `ARENA_NIGHT` + `ARENA_KEY_DIR` dans `updateEnvironment`
    (ciel/brume bleu pétrole, clé froide venue d'en haut, astres masqués),
    brume `ARENA_FOG` (FogExp2 0,0105, posée par weather.js), `post.setArena`
    (bloom large seuil 0,82, étalonnage sarcelle/ambre). Décor lumineux :
    `world/arenaNeon.js` (`dressArenaNeon`, appelé à la fin de
    `buildBellecourArena` avec les façades `runs`) — tubes cyan en couleurs
    HDR (bandeaux de rez-de-chaussée, corniches, mitoyens, arêtes hautes des
    piles de conteneurs, dessous des passerelles), halos additifs (lueur sans
    bloom), faisceaux ANALYTIQUES (projecteurs de toit + mâts au sodium :
    le cône n'est qu'une enveloppe en faces arrière, la lumière = gaussienne
    de la plus courte distance rayon de vue ↔ axe, rapportée au rayon local
    — l'ancien shader de facettes laissait des traits et virait à l'aplat
    blanc dans l'axe ; TOUJOURS clamper avant un `pow`, un NaN dans la cible
    HDR noircit tout l'écran via le bloom ; absents au palier Bas), bancs de brume
    instanciés, braises/poussières en Points animés dans le shader : ~6 draw
    calls. Palier Bas : ni brume ni la moitié des braises ; hors Élevé les
    additifs sont × 1,4 (pas de bloom).
    Passerelles et escaliers (`WALKS`, `STAIRS` dans arena-layout.js) :
    dalles minces à hauteur de toit de conteneur + marches de 53 cm
    (≤ `STEP_UP`), dans `arenaBoxes()` — la grille des bots ignore les boîtes
    dont le bas est au-dessus de 1,4 m. Radar (`drawRadar`, arenaMatch.js) :
    canvas redessiné 8×/s, alliés toujours, ennemis 2,5 s après un tir
    (tireur déduit de l'origine du message `shot`) ou sous drone-pigeon.
    Explosion de grenade : `blast` dans nades.js (éclair, boule de feu, onde
    au sol, fumée, trace de brûlé — sprites additifs, aucun éclairage).
    Caisse du Gros Caillou (`CRATE`, `tickCrate`, champ `c`, `aevt`
    `crate`) : au pied de la statue 25 s après le début de la manche puis
    50 s après chaque ramassage ; le joueur qui passe dessus reçoit le
    minigun jusqu'à sa mort (`special` dans arenaMatch.js → `setLoadout`,
    ses autres armes restent). Pas en snipers / couteaux, pas pour les bots.
  - FÛTS EXPLOSIFS (`FUTS`, `FUT` dans arena-layout.js) : 10 fûts rouges
    « Beaujolais nouveau ». Une balle de joueur (`onBullet` de weapon.js →
    test rayon / boîte EXACT dans main.js, la marche de rayon de `worldHit`
    passe à travers un objet si mince → message `fut` `{ i }`) ou le
    souffle d'une explosion voisine (`futQueue`, 0,2 s) les fait sauter :
    `blowFut` (serveur) → `boom` `k: 'b'`, dégâts de zone crédités au tireur
    (arme 102 🛢️), fût neuf 30 s après. État : champ `x` de l'instantané
    `arena` → `ctx.arenaFuts` (arena.js : 2 InstancedMesh intacts / carcasses,
    `count` réduit ; la carcasse garde la boîte de collision). Les bots
    « difficile » et plus tirent dans le fût à côté de leur cible (`futNear`).
    Mode `course` (course à l'armement, `GUN_LADDER`) : l'arme suit le
    nombre d'éliminations (client : `applyLoadout`, bots : `botWeapon`),
    gagnant = première élimination au couteau ; `imposed(mode)` = modes sans
    grenades ni caisse. Lames des bots : `isBlade` (couteau, dagues).
    Décor : enseignes néon (atlas `makeNeonAtlas`, quads additifs fusionnés,
    1 draw call, fond sombre cuit) et flaques de lumière au sol sous mâts,
    lampadaires et néons (`pools`, disques additifs fusionnés, 1 draw call).
    Dans l'arène `env.night` ≤ 0,25 : multiplier par 4 pour doser un effet.
    NÉONS CASSABLES (07/12/2026, arenaNeon.js) : les tubes (`segs`) sont
    testés contre chaque balle (`ctx.neonHit(o, d, dist)` appelé par
    `onBullet` de main.js, distance segment ↔ segment < 20 cm) → point de
    casse (`uBreak`, 8 au plus, horloge `U.uTime`) : cœurs (`coreMat`, patch
    `neonBreak`) et halos (`additiveMaterial(…, breakable)`) grésillent,
    s'éteignent ~6 s sur 1,5 m puis repartent en clignotant ; étincelles +
    `audio.neonPop`. Local, rien sur le réseau. VAPEUR DES GRILLES : 8 bouches
    d'égout placées loin des obstacles (`arenaBoxes`), grilles cuites en 1
    maillage, volutes en UN nuage de points animé dans le shader (7 ou 14
    par bouche selon le palier).
    FLAQUES-MIROIRS (13/12/2026, d'après une vidéo de référence de Polo, un
    stand de tir Unreal au béton détrempé) : `render/mirror.js`
    `createFloorMirror` — le sol de l'arène (plan y = 0,045) est rendu une 2e
    fois par une caméra symétrique (méthode du Reflector de three, SANS plan
    de coupe oblique : il bascule le plan du fond et laissait passer la ville
    à 20 km, 480 appels), portée 450 m, dans une petite cible en demi-
    flottants (½ de l'image en Élevé, ⅓ en Moyen, refaite 1 image sur 3 en
    Moyen ; rien en Bas), bras/arme masqués, pas de passe d'ombre. Le patch
    `mirror.patch` (chaîné APRÈS `roadShaderPatch`, qui fournit roadPuddle /
    roadRipple / roadRipDir) relit la cible en projection : net dans les
    flaques (textureLod 0 : en rasant, le mip choisi floutait tout), flou
    (mip 3,5) sur l'enrobé mouillé, déformé par les ronds de pluie, borné à
    0,9 (la lampe au sodium faisait flamber le bloom), Fresnel ; l'eau
    assombrit le sol dessous. Appelé dans la boucle de main.js juste avant
    `post.render()`. RIEN ne doit être sous le sol de l'arène vu d'en bas :
    la dalle de pierre n'a plus de face du dessous. `roadShaderPatch(gutter,
    flood)` : flaques plus nombreuses (dalle 0,24, gravier 0,1). Mesuré en
    rendu logiciel : reflet = ~175 appels / 280 k triangles (autant que la
    vue). `mirrorGain` (uniform) pour le banc.
  - MANIEMENT « MW » (30/11/2026, demande de Polo : viser MW 2019) —
    `HANDLING` (weapon.js) porte aussi `adsT` (temps de mise à l'épaule),
    `so` (course → tir), `mob` (vitesse arme en main), `rh` / `drift` (recul
    latéral À MOTIF : 3 premières balles fortes, puis dérive fixe par arme ;
    un quart de hasard seulement), `fall` (perte de dégâts avec la distance,
    `weapon.damageAt(d)`). À l'épaule la dispersion tombe à 7 %. POSE DE
    COURSE : `sprintT` monte en pleine course sans tirer (`moveState.sprint`,
    main.js) et bloque le tir tant qu'elle n'est pas redescendue sous 0,12.
    Rechargement tactique (chargeur non vide) : ×0,8 (`reloadTotal`).
    `state.moveScale` = mobilité × visée × 0,86 en tirant ; `state.viewRoll`
    = roulis de caméra au tir (lu par controls.js). controls.js : ×0,8 à
    reculons, ×0,85 en crabe, 30 % de contrôle en l'air. Dégâts : 4 à 5
    balles au corps (AK 30, M4 25, M16 28, FAMAS 21, MP5 22), bots 14 à 25.
    Serveur : `HIT_MIN_INTERVAL_MS` 45 (à 75 le FAMAS perdait des balles),
    régénération +20 PV/s après 5 s. HUD : croix de touche à 4 traits
    (`ui.hitmarker(tête, élimination)`), points sous le réticule
    (`ui.scorePop`, arenaMatch.js — cosmétique), bords rouges sous 60 PV
    (`#lowhp`). Flash de bouche : texture peinte (`flashTex`). Arène :
    marquages peints au sol (`marquages`, 1 texture sur la dalle), atlas des
    conteneurs assombri de 30 % et teintes × 1,4 (marquage blanc lisible).
    SPRINT TACTIQUE (01/12/2026, AUTOMATIQUE depuis le 07/12/2026) : pleine
    course droit devant au sol pendant 0,2 s (`TAC_ARM`, `fwdHeld`) → ×1,28
    pendant 3,5 s au plus, la réserve se refait à moitié vitesse et
    redevient PLEINE à chaque saut et glissade (`tac`, `tacCharge` dans
    controls.js) ; coupé par `state.tacBlock` (tir, visée, rechargement),
    l'accroupi, la glissade, et repart seul ensuite. GLISSADE ANNULABLE :
    nouvel appui sur glissade / accroupi (bouton BAS en tactile) → debout,
    l'accroupi ne reprend qu'au relâchement de Maj (`noCrouchUntilRelease`) ;
    tirer et viser ne l'annulent pas. EN L'AIR : les touches suivent le cap
    du décollage (`airYaw`), tourner la caméra ne dévie plus le saut. Pose `tacT` (weapon.js) : arme à la verticale
    dans la seule main droite (`holder.userData.oneHand` → arms.js escamote
    la gauche), champ élargi de 6 %, retour au tir en `so` × 1,5 ; le tir
    attend `gunDown` (max de `sprintT` et `tacT`) < 0,12.
    RECHARGEMENT EN VISANT : la visée n'est plus coupée par le rechargement
    (bascule de l'arme réduite de 65 % à l'épaule).
    APPUI : `findMount` (main.js, 8×/s) cherche, à l'épaule et à l'arrêt, un
    rebord devant soi de 7 à 50 cm sous l'œil (`ledge`) ou un angle de mur
    contre l'épaule (`wall-l` / `wall-r`) dans `ctx.colliders` → `mountT` :
    recul −60 %, dispersion −50 %, inertie −80 %, étiquette « APPUYÉ »
    (`ui.setMounted`). Automatique, se défait dès qu'on bouge.
    PATINE DES ARMES (01/12/2026) : `kit().bake()` cuit des COULEURS DE
    SOMMETS — nuance par pièce, faces du dessous assombries, chanfreins des
    pièces profilées (`prof`) éclaircis par plaques (usure) — et rend chaque
    matériau par sa variante `patina()` (clone `vertexColors`, l'original
    reste pour les maillages sans attribut de couleur). materials.js : les
    métaux portent une carte de teinte linéaire (`metalMaps().tint`, moyenne
    0,45, rayures à 1) et leur couleur est remontée par `worn()` ; bois en
    512 px à cernes fins. Pas de `roughnessMap` sur le polymère (taches).
    FORMES ARRONDIES (01/12/2026) : `kit().prof` extrude à SECTION ARRONDIE
    (`profileGeo` : `thick` = part d'épaisseur arrondie, `inset` = retrait du
    flanc, normales lissées par `toCreasedNormals`) — bois et polymère ovales
    (jusqu'à 42 % de l'épaisseur), acier aux arêtes adoucies ; dosage par
    `opts.round` (0 = arêtes vives). La SILHOUETTE ne change pas (contour +
    `bevel`) : `SIGHTS` et `GRIPS` restent valables. `kit().box` s'adoucit à
    partir de 8 mm (sauf matériau `userData.sharp` : organes de visée).
    `patina()` éteint aussi les reflets en incidence rasante (`gunGraze`) :
    à l'épaule l'œil rase le dessus de l'arme, qui virait au miroir blanc.
    Banc d'essai : rendre `buildWeaponModel(id)` de profil dans une page
    vide du serveur Vite (import dynamique de `/src/player/weaponModels.js`).
    AK et M4 REDESSINÉS (01/12/2026) : AKM à couvercle de culasse bombé
    (`prof` avec `thick` / `inset` imposés), garde-main à renflement, bloc de
    prise de gaz, frein en sifflet, chargeur nervuré ; M4A1 à carcasses haute
    et basse, commandes côté gauche, bague delta, garde-main rond à
    couvre-rails, tour de guidon en A (sous l'axe du point rouge). Mires et
    prises inchangées. `SIGHTS.ak[4]` = 0,42 : l'œil est DERRIÈRE le
    couvercle ; à 0,30 il le surplombait et n'en voyait qu'une plaque.
  - ARSENAL DE L'ARÈNE ET CLASSES : `mp5`, `m16`, `m4`, `famas`, `kar98k`,
    `epee`, `dagues`, `lance` (lance et bouclier) ajoutés en FIN de
    `WEAPON_IDS` (codes 10 à 17 ; grenade et quenelle du fil des
    éliminations passées à 100/101). Modèles détaillés dans
    `weaponModels2.js` (même atelier `kit()` que l'AK : profils extrudés,
    fusion par matériau). Sons : `audio.shotOf(id)` (claquement / corps /
    queue par arme, verrou du Kar98k), `swingOf(id)`, `bladeHit()`.
    Gestes dans la pose de `weapon.js` : taille de l'épée, estocs alternés
    des dagues (`swingSide`), coup de lance, verrou (`boltT`), bascule de
    l'arme au rechargement.
    Prises des mains (`GRIPS` dans weapon.js) relevées sur chaque modèle :
    poignée pistolet à droite, garde-main / poignée avant du M4 / fût du
    Kar98k / énarme du bouclier à gauche — à recaler si un modèle change.
    MAIN SCULPTÉE (07/12/2026) : `handGeometry(côté, pose)` dans arms.js —
    paume, jointures, phalanges et pouce en volumes `sculpt.js` fondus (UNE
    géométrie en cache par côté et pose `grip` / `bird` / `fist`, couleurs
    de sommets : gant, coque, peau, ongle). Le geste se fait main NUE, PAUME
    vers l'œil (pouce replié visible, roulis `_froll` de 180°), avant-bras
    en biais depuis le bas à gauche
    (`updateFinger`). Lumière d'appoint des bras : `ARM_FILL` (terme émissif
    tourné vers l'œil, seuls les matériaux des bras, `withFill`) piloté par
    `arms.setFill` dans main.js (arène 0,2 ; ville 0,04 + 0,18 × nuit).
    Mains (`buildArm` dans arms.js) : doigts à 3 phalanges enroulés,
    index droit tendu vers la détente, pouce en 2 phalanges, manchette de
    gant, manche aplatie à plis — toutes les pièces fusionnées par matériau
    (`add` + `mergeGeometries`), ne plus ajouter de Mesh isolé au bras.
    Doigt d'honneur : deux éliminations d'affilée sur le même adversaire,
    ou deux en moins de 45 s (`lastVictim`, `victimAt` dans arenaMatch.js,
    message `akill`) → `ctx.flipOff()` →
    `arms.flipOff()` (bras gauche à part, `buildArm(-1, { finger: true })`).
    Vu par TOUS sans message réseau : remotes.js suit `lastVictimOf` sur les
    `akill` et appelle `human.flipOff()` (avatars.js `poseFlip` : bras gauche
    levé par `aimBone` + poing au majeur tendu rapporté sur la main).
    1re personne : voir MAIN SCULPTÉE ci-dessus, deux coups de poignet secs.
    Tirs des autres : `net.on('shot')` (main.js) joue `audio.shotOf(arme,
    vol)` atténué par la distance (120 m, 1 son / 70 ms au plus), l'arme
    venant de `remotes.weaponIdOf(id)`. Bots : arme AFFICHÉE variée
    (`BOT_GUNS` : AK, MP5, M16, M4, FAMAS selon `seed`), dégâts inchangés.
    Bruit de pluie RETIRÉ (demande de Polo, 13/11/2026) : `audio.rain` ne
    fait plus que couper le son — ne pas le rétablir.
    VISÉE ALIGNÉE : `SIGHTS` (weapon.js) = [u, v] de la hausse et du guidon
    par arme ; à l'épaule, l'arme pique de l'angle qui met les deux à la
    même hauteur et descend pour que la ligne passe par l'œil. Une hausse
    doit laisser VOIR le guidon (œilleton en anneau, pas de bloc plein) ;
    tout nouveau modèle à visée ouverte doit avoir son entrée `SIGHTS`.
    `SIGHTS[id]` = [u, v hausse, u, v guidon, distance RÉELLE œil → hausse].
    En visée, le porte-arme (mains comprises) est agrandi de `ADS_SCALE` = 2
    autour de l'œil : même image qu'une arme réelle joue posée, mais rien
    sous le plan proche (0,1 m). La ligne passe 2 mm au-dessus de la pointe
    du guidon et par le haut du cran / le centre de l'œilleton. Organes de
    visée en noir MAT (`SIGHT`, `APERTURE`, aides `aperture()` et `ears()`
    dans weaponModels2.js) ; un anneau doit FAIRE FACE à l'œil (pas de
    rotation y). Réticule masqué quand `weapon.sightsUp`. Contrôle chiffré :
    projeter hausse et guidon à l'écran (doivent tomber au centre). Optiques (point rouge du M4) : tube CREUX
    (`CylinderGeometry` ouvert, matériau `TUBE` double face), lentille
    `LENS` quasi transparente, point `DOT` — jamais de cylindre plein.
    POSES DES AVATARS ARMÉS (`poseArmed`, avatars.js) par famille, choisie
    dans remotes.js. FUSIL (02/12/2026, demande de Polo) : l'arme est posée
    d'abord, crosse au creux de l'épaule droite, puis chaque bras va chercher
    sa prise par cinématique inverse (`reach`, deux os + pôle du coude) —
    poing droit sur la poignée pistolet, main gauche sous le garde-main,
    d'après les `GRIPS` de l'arme (exportés par weapon.js, passés à
    `setArmed(on, famille, prises)`). Banc d'essai : mannequin `net.inject`
    photographié de côté, de face et de trois quarts. Familles : `fusil`, `double` (akimbo, dagues : une arme par main,
    support au milieu des mains), `melee` (épée, couteau, marteau, bâton),
    `lance` (bouclier remonté devant le bras gauche). Réglage : mannequin
    immobile par `net.inject` (?debug) — `pjoin` puis `states` répétés.
    Kar98k : `kar98k` (sans lunette, 5 cartouches d'un coup) et `kar98ks`
    (code 18, lunette ×2,5 / ×6 via `spec.scope`, rechargement balle par
    balle `roundReload`, interrompu par le tir) — 55 dégâts au corps,
    `headKill` = 100 à la tête (main.js) ; plafond serveur des gros calibres
    ramené à 0,9 s. `spec.dual` (dagues) centre le porte-arme comme l'akimbo.
    BOUCLIER (lance, code 17) : de face (±65°), il ARRÊTE les balles
    (joueurs dans ws.js, bots dans `damageHuman` d'arena.js, test commun
    `arena.shieldBlocks`) ; un coup de lame (`hit` avec `m: 1`, couteau des
    bots) passe à 40 %. Balle arrêtée → message `blk` (id, by) : « tang »
    `audio.shieldBlock` + écu gris `ui.blocked()` pour le tireur.
    ARMES BLANCHES (`player/melee.js`) : `pivotize` range chaque lame dans
    un PIVOT posé sur le poing (R, et L pour la 2e dague ; lance seule, le
    bouclier reste) ; prises `on: 'R'|'L'` (arms.js accroche la main au
    pivot, IK épaule → poing pendant le geste : l'avant-bras ne tourne pas
    avec la lame) ou `cam: true` (main libre en garde sur la caméra : épée,
    couteau). `ATTACKS[id]` = armé + frappe ; coups rapprochés (< 0,75 s) =
    enchaînement qui croise, sinon ouverture au hasard ; dagues alternées
    (gauche en miroir). Le porte-arme ne fait plus qu'un petit avancé.
    Portées : épée 4,9, dagues 3,7, lance 6,3, couteau 3,8, marteau 4,4,
    bâton 4,2. ?debug : `__meleeT` fige le geste, `__meleeHands`/`__meleeAtk`.
    Traînée de lame : ruban additif pointe → 40 % de la lame (pointe =
    sommet le plus loin du poing, `pivot.userData.tip`), 0,12 s, repère
    caméra (`__trailLife` en ?debug). Coup au but : petit `onKick`.
    VIE DE L'ARME (weapon.js) : inertie (lacet/tangage en retard sur la
    tête, ~0 à l'épaule), sortie d'arme du bas de l'écran (`drawT`, 0,22 s
    sans tir au changement), tassement à l'atterrissage (`landT`).
    Rechargement : voir « RECHARGEMENTS, UNE IDENTITÉ PAR ARME » en fin de
    document (`player/recharges.js`). Pièces mobiles cuites à part par `kit()` :
    `magOn()` / `magOff()` = chargeur (`userData.mag`), `levOn()` / `levOff()` =
    levier d'armement (`userData.levier`).
    CANON QUI CHAUFFE (07/12/2026) : `player/barrelHeat.js` — `barrelT`
    (weapon.js) monte à chaque tir (+0,018 à +0,1 selon la cadence), retombe
    de 0,1/s ; au-delà de 0,38 un manchon additif rougit la bouche (position
    relevée sur le modèle : `muzzleOf`, sommets les plus en avant), et quand
    on lâche la détente des volutes montent (UN nuage de 32 points en
    ShaderMaterial). Pas sur armes blanches, akimbo, bazooka, ni silencieux.
    `globalThis.__barrelT = 0.9` impose la chauffe (banc d'essai).
    FLASH DU TIR AU SOL : `groundFlash` (weapon.js) — disque additif chaud
    1,1 m devant, 0,07 s, plus grand pour pompe et fusils de précision, pas
    au silencieux ni en l'air (1 maillage réutilisé).
    REFLET SUR L'OR : `goldSheen` (weapon.js) ajoute au camo `or` (métal) un
    éclat émissif qui balaie l'arme toutes les ~5 s (`GOLD_T`, coordonnées
    du modèle, patch `gunGraze` d'origine conservé).
    CHANGEMENT D'ARME (07/12/2026, demande de Polo) : dans l'arène (classe
    imposée, `ownedBackup`), 1 = arme 1, 2 = arme 2 (re-2 = retour à la 1) ;
    en ville 1 = sortir/ranger, 2 = suivante. MOLETTE = arme suivante /
    précédente (`weapon.wheelSwitch`, 170 ms entre deux crans), appelée par
    le `wheel` de main.js SAUF bombe de peinture, mode photo, construction
    (`state.buildPlan`, posé par zbuild.js), voiture, et lunette ÉPAULÉE
    (là elle change le grossissement). Une molette assignée dans le menu
    Commandes garde la priorité (bindings.js l'intercepte en capture).
    INSPECTION (touche I) : `inspectT` / `inspW` dans la pose de weapon.js —
    flanc puis dessus en 2,8 s, coupée par tir, visée, rechargement, course.
    Montre tactique au poignet gauche (cadran `DIAL`). Multi-éliminations
    (arenaMatch.js, < 4 s) : doublé de gone, triplé lyonnais, quadruplette,
    mâchon complet (bandeau + annonce). Banc d'essai : `state.pointerLocked =
    true` pour tirer en headless (`gamepadActive` réécrit les détentes).
    DÉPLACEMENT (controls.js, 13/11/2026) : course 6,5 m/s (−35 %), saut
    8 m/s, gravité 17 (≈ 1,9 m), ACCEL 12 — « 10 m/s était injouable ».
    CLASSE (arenaMatch.js) : 2 armes parmi
    `CLASS_WEAPONS`, menu touche K / bouton CLASSE, `localStorage
    lyon_class` ; `classPick` (menu) ne devient `classActive` (en main)
    qu'à la mort, au début d'une manche ou en entrant. Molette assignable :
    codes `WheelUp` / `WheelDown` dans bindings.js.
  - « COD » (07/12/2026, demande de Polo, tout validé d'un « go ») :
    MODES `confirme` (élimination confirmée : la victime lâche une quenelle,
    ramassée à 1,5 m = +1 pour l'équipe / refusée par la sienne, `tickTags`,
    champ `q`), `domination` (points A/B/C `DOM_POINTS`, rayon `DOM_R`,
    capture ~5 s, contesté = gelé, 1 pt / 1,5 s par point tenu, `tickDom`,
    champ `dom`), `gunfight` (2 c. 2, sans réapparition, arme tirée au sort
    dans `GF_POOL` pour tous, premier à 6 sous-manches de 75 s au plus puis
    PV restants ; morts envoyés au perchoir `PERCH` en spectateurs, `out`,
    `state.arenaOut` ; champ `gf`). Tableau : Points (`pts`), séries, ⚑/🥖.
    KIT DU JOUEUR (`lyon_kit`, menu de classe touche K) : atout (`pied` léger
    = pas silencieux ; `fantome` = invisible au drone, au radar, au marquage ;
    `mains` rapides = rechargement ×0,7, épaule ×0,75), létal `f` grenade /
    `x` semtex (colle : `n.stick` → `n.stuck` dans `stepNade`), tactique
    `s` fumigène / `l` flash (`flashBang` : message `flash { s }` aux
    humains, `stunUntil` des bots), 3 paliers de séries (`STREAKS` :
    3 drone|rosette, 5 frappe|drone2, 7 armure|minigun). Envoyé au serveur
    par `akit` (appliqué à la mort / début de manche / entrée). Bits d'atout
    diffusés dans `states` (`pk`, après `cr`) ; `ln` = penché −10..10.
    ARMURERIE : `ATTACHMENTS` / `CAMOS` (weapon.js), débloqués par
    éliminations PAR ARME (`lyon_wk`, `ATT_UNLOCK` / `CAMO_UNLOCK` dans
    arenaMatch.js) : optique (point rouge HUD `#optic-dot`, zoom ×1,15),
    poignée (recul ×0,72), chargeur (×1,5, rechargement ×1,12), silencieux
    (un tube porté par le porte-arme à `FLASH_HOME`, tir discret `s: 1`
    absent du radar adverse) ; camos kaki → gnafron → néon → « Gone d'or »
    (la teinte REMPLACE la couleur des matériaux, patine conservée).
    `effSpec(id)` = spec + accessoires + atout.
    SON : pas des autres joueurs spatialisés (`audio.stepAt`, panoramique +
    étouffé derrière, métal sur les conteneurs) dans remotes.js
    (`getListenerYaw`), muets accroupi ou en pied léger.
    MARQUAGE (touche H / bouton 📍) : `ping` → `apin` aux coéquipiers
    (ennemi visé ou point du sol), marqueurs projetés `#arena-pings`.
    PENCHÉ automatique (`findPeek` : à l'épaule, immobile, mur devant et un
    côté libre → `controls.setLean`, caméra décalée de 38 cm + roulis).
    PLONGEON : glissade/accroupi en l'air en pleine vitesse → élan puis
    glissade ×1,25 à l'atterrissage. AIDE À LA VISÉE tactile / manette
    seulement (`aimAssist` dans main.js : rotation douce vers l'ennemi visible
    le plus proche du réticule, plus forte à l'épaule ; jamais à la souris).
    FIN DE MANCHE : killcam finale (`fk` : dernière élimination < 1,6 s avant
    la fin → `ctx.finalKillcam`), « action de la manche » (`potg` : plus
    d'éliminations en 5 s), MVP et ta ligne dans `.arena-awards`.
  - POSTES DE COMBAT AVANCÉS (07/12/2026, demande de Polo) : un par camp,
    adossé à la façade derrière sa base (`FOB` dans arena-layout.js, décrit
    pour l'OUEST ; l'est = demi-tour `fobXZ(team, x, z)`), collisions dans
    `arenaBoxes()` (bots compris). Décor `world/arenaFob.js` (`buildFobs`,
    appelé par `buildBellecourArena`) : bastions HESCO texturés, filet de
    camouflage (alphaTest), plancher à 11 cm (il couvre les flaques de néon
    du trottoir, posées à 8 cm), MUR D'ARMES = vrais modèles `RACK_IDS`
    fusionnés par matériau (`bakeByMaterial`, matériaux clonés + émissif,
    absents au palier Bas), sacs de sable en UN InstancedMesh, tour de guet
    (plate-forme à 8 m, garde-corps ouvert sur l'échelle), Kar98k doré qui
    tourne sur son chevalet, mortier (tube qui recule : `ctx.arenaFob.fire`).
    Le reste uni est cuit (`flattenColored`). Jeu : `world/fobUi.js` —
    interactions (`ctx.interactables` accepte désormais `y0`/`y1` = étage et
    `when()`), table = console de match, établi = classe/armurier
    (`match.openClass('smith')`), mur = classe, Kar98k doré en haut de la
    tour (`match.giveSpecial('goldkar')` : `kar98ks` jusqu'à la mort, pas en
    snipers/couteaux/course/gunfight ; il RESTE sur son chevalet ; une fois
    pris dans la session — `sessionStorage lyon_goldkar` — tout `kar98ks` en
    main est en or, imposé dans `applyKit` : l'ancien `setKit` de
    `applyLoadout` sautait au début de manche → Kar98k « normal » en main).
    MUR D'ARMES (07/12/2026) : le panneau regarde +x, sa gauche est côté z1 :
    les armes sont rangées de z1 vers z0 comme les étiquettes (elles étaient
    inversées). L'OR : toute arme compte ses éliminations (`lyon_wk`) ; sous
    chaque arme, `rackBoard` (fond peint une fois, étiquettes repeintes par
    `ctx.arenaFob.rackProgress(match.goldInfo)`) affiche « OR : encore N
    élim. » (`CAMO_UNLOCK.or`). Une fois atteint, on la RÉCUPÈRE au mur :
    `rackAim` (fobUi.js, rayon caméra → plan du panneau) donne l'arme visée,
    E → `match.claimGold(id)` (`lyon_gold`, camo `or` posé dans `lyon_kit` ;
    le camo or du menu reste verrouillé tant qu'il n'est pas récupéré).
    7 points d'interaction (un par colonne) ; table et établi s'effacent
    quand on vise le mur. ALERTE INTRUS (fobUi.js, 4×/s) : un ennemi dans
    l'enceinte d'un poste (zombies : n'importe quel zombie) → ses néons virent
    au rouge et battent, deux gyrophares s'allument (`ctx.arenaFob.setAlarm`,
    `handles.alarm` dans arenaFob.js) ; toast pour son propre poste (10 s).
    CONTRATS DU JOUR (07/12/2026) : `world/contracts.js` — 3 contrats tirés
    au sort par jour UTC (mêmes pour tous, aucun réseau) : toujours « N élim.
    au <arme> », + 2 parmi tête, +45 m, saut/glissade, lame, grenade/fût,
    doublé, vengeance. Suivis côté client (`lyon_contrats`), encart sous le
    radar (`#arena-contracts`, caché en zombies) et en tête du menu de
    classe ; un contrat rempli = +`GOLD_BONUS` (10) élim. vers l'or de son
    arme (sinon l'arme principale) via `addKills` (arenaMatch.js, qui gère
    aussi les seuils franchis). À ne pas confondre avec les « Défis du jour »
    du serveur (`daily.js` : tag, PvP, arcade, XP et série). MORTIER : carte de tir
    (canvas, alliés + ennemis repérés `match.isRevealed`), message `mortar`
    `{ i: camp, p: [x, z] }` → serveur `fireMortar` (à 3,4 m du tube, son
    camp seulement sauf mêlée/zombies, ≥ 12 m, rechargement 25 s / 15 s
    contre les zombies, champ `mo` de l'instantané) → 3 × `boom` `k: 'm'`
    (cercle rouge + sifflement `audio.whistle`, nades.js), `aevt` `mortar`.
    ÉCHELLES : `controls.setLadders([{ x0, x1, z0, z1, y0, y1, nx, nz }])`
    — face à l'échelle, avancer = monter, reculer (ou avancer dos à elle) =
    descendre, saut = la lâcher ; au dernier barreau la marche automatique
    pose sur la plate-forme.
  - MODE ZOMBIES (07/12/2026) : `zombie` (hors de l'enchaînement
    automatique `ROTATION`), coopératif — humains équipe 0, bots équipe 1
    nommés « 🧟 … » (recréés au changement de nature, `b.zombie`), réserve
    fixe de corps (6 + 2 par joueur, 10 max) recyclés par vagues
    (`startWave` : quota 4 + 3n…, PV 70 + 40 par vague, coureurs dès la 3e).
    `tickZombie` : porte (`ZDOORS`, façades) → barricade (`ZBAR`, arrache
    une planche / 1,5 s, `aevt` `plank`) → entrée → chasse (ligne droite si
    `walkable`, sinon A*), griffes à 1,45 m (jusqu'au toit d'un conteneur),
    `shot` `melee: 1, z: 1`, arme 105. Vivant tombé = `out` au perchoir
    jusqu'à la vague suivante ; tous tombés → fin de partie (score =
    vague, `arena_zombie`). Points : touche +10, élimination +60, vague
    nettoyée, réparation +10 (200 max par vague) ; × 2 sous Double gratin.
    Bonus au sol (`dropPow`, 7,5 %, 3 max, champ `zp`) : max, insta, x2,
    bouchon (tous à terre), charpentier. Caisse mystère `ZBOX` (950 pts,
    message `zbox` → `aevt` `zbox` `w` → `match.giveSpecial(w)`). Campeurs
    à plus de 3,2 m pendant 12 s : PIGEONS ZOMBIES (12 PV / 1,7 s, arme
    103). Pas de dégâts entre vivants (tir, grenades, mortier). Instantané :
    `zw { n, left, p, x2, in }`, `zd` (planches par porte), `zp`. Client
    `world/zombies.js` : portes et barricades (planches = UN InstancedMesh,
    arrachées rangées sous le sol), E maintenu = reclouer, bonus flottants,
    caisse au rayon bleu, bandeau de vague (chiffre rouge `.zwave-n`),
    sons (`audio.zombieGroan`, `plank`, `powerUp`, `zWave`). ALLURE :
    `remotes.setZombie(id)` → avatars.js `setZombie` (patch du shader des
    matériaux de l'instance piloté par uniform : peau vert-de-gris, crasse
    et sang en bruit lissé `zn3` sur la position objet ; yeux luisants ;
    `poseZombie` : bras tendus des marcheurs, griffes basses qui battent des
    coureurs, dos voûté, tête penchée ; `zombieSwipe` au coup de griffe ;
    marche ralentie ×0,72) ; les zombies portent des avatars CIVILS
    (`avatarFor('🧟 …')`), teinte verdâtre pour l'humain sculpté (Bas).
  - CONSTRUCTIONS DES ZOMBIES (07/12/2026, demande de Polo) : règles
    communes dans `shared/arena-build.js` (`BUILDS` coûts/limites,
    `canPlace`, `scafBoxes`, `scafLadder`, `MONKEY`, `TRAP`, `CLAY`).
    MATÉRIAUX 🪵 par joueur (`p.mat`, colonne 11 des lignes `b`) : +1 par
    zombie, +4 (+ vague / 2) par vague tenue. Message `zbuild { k, x, z, r }`
    → serveur (à 8 m, matériaux, `canPlace`) → `round.builds`, instantané
    `zb` [id, k, x, z, r, étages, état trappe 0 armée / 1 ouverte / 2 réarme].
    ÉCHAFAUDAGE `echaf` (10) : colonne de 2,4 m, étages calés sur les
    conteneurs (2,64 / 5,23 / 7,82 m, 3 au plus en reposant dessus), échelle
    face `r` ; les ZOMBIES Y MONTENT (`scafUnder`, états `climb` / `top` /
    `down`, y diffusé dans `states`) et un zombie au sol ne griffe pas
    quelqu'un perché dessus ; pas de pigeons sur un échafaudage. TRAPPE
    `trappe` (12) : s'ouvre sous les zombies (état `fall`, ils s'enfoncent
    puis meurent, arme 108), réarmée 15 s. CLAYMORE `clay` (6, `r` = cap) :
    cône de 70° sur 4,5 m, saute (arme 109). SINGE À CYMBALES : un tous les
    15 zombies (`p.nm`, colonne 12, 2 au plus, `aevt` `singe`), lancé comme
    une grenade `k` (fusée 10 s, `NADE.fuse.k`) ; tant qu'il joue
    `round.lure` attire TOUS les zombies (ils descendent même des
    échafaudages), puis explosion 7,5 m / 600 (arme 107). Client
    `world/zbuild.js` : X (ou 🔨) fait défiler échafaudage → trappe →
    claymore → rien, fantôme vert/rouge, clic ou E pour poser (la touche E
    est captée), molette = côté de l'échelle ; décor par objet (géométrie
    fusionnée en couleurs de sommets), colliders ajoutés/retirés de
    `ctx.colliders`, échelles = `ctx.staticLadders` (tours, fobUi.js) +
    échafaudages ; Y (ou 🐒) = singe (`nades.throwKind('k')`, modèle au fez
    dans nades.js, `audio.cymbal`). En zombies : ni doigt d'honneur, ni
    bandeau « double kill », points affichés = ceux du serveur.
  - ZOMBIES V2 (13/12/2026, demande de Polo : « défouraillage pur, de plus
    en plus durs et nombreux, avec des boss ») : jusqu'à `ZBODIES_MAX` 18
    corps (9 + 3 par humain). TYPES (`ZKIND`, code dans l'instantané `zk`
    [id, code], les marcheurs n'y sont pas) : 1 coureur, 2 GROS BOUCHON
    (vague 4+, 4,5 × PV, charge ×3,4 vers un vivant à 4-11 m, `aevt`
    `zcharge`, étourdi s'il percute un mur ; serviette à carreaux au cou),
    3 CRACHEUR (vague 6+, crache à 13 m en ligne de vue : `boom` `k: 'a'`
    { from, in, dur, r } → flaque d'acide 7 PV / 0,5 s au sol, `tickAcid`,
    garde ses distances), 4 KAMIKAZE au fût de Beaujolais (vague 5+,
    rapide et fragile, saute au contact ou quand on le tire : `zBlast` →
    `boom` `k: 'z'`, blesse aussi les zombies autour, crédité au tireur),
    9 BOSS « le Grand Gnafron » toutes les `BOSS_EVERY` 5 vagues (×2,5,
    PV selon vague, joueurs et difficulté, `zbo` [id, pv, max] → barre
    `#zboss-bar`) : poing au sol (`boom` `k: 'm'` avec `r` : le client
    joue `slam`, onde + poussière, pas de boule de feu), bouteilles sur le
    vivant le plus loin (3 × `k: 'q'` avec `r`), renforts à 66 % et 33 %,
    rage sous 30 %, ignore les barricades et les trappes ; mort = +400
    points pour tous, matériaux, bonus `max` garanti. Les frappes
    annoncées par un cercle (`round.zhits`) passent par `zBlast(…, quiet)` :
    le client joue l'impact à l'échéance du cercle, jamais deux explosions.
    Client (zombies.js) : `remotes.setSize(id, [x, y, z])` (taille par
    type), accessoires portés par le groupe (fût et mèche, bave verte, nez
    rouge et aura du boss), liseré orange du boss (`setRim`).
    Banc serveur : `node --test tools/test-zombies.mjs` (partie simulée
    jusqu'à la vague 10, deux boss abattus). Bancs en jeu :
    `ZOMBIE_START_WAVE=N` (vague de départ) et `ZOMBIE_GOD=1` (humains
    immortels) dans l'environnement du serveur — jamais en prod.
    Mesuré (Moyen, 12 corps, vague 10) : ~190 draw calls, ~0,31 M triangles.
    HORDE (13/12/2026, « augmenter le nombre de zombies en même temps ») :
    réserve de 20 + 5 corps par joueur, 40 au plus (`ZBODIES_MAX`) ; quota
    de vague + 2 par vague au-delà de la 4e, cadence d'apparition ÷ √joueurs
    (280 ms au plus vite). `arena.states(far)` : un corps couché sous le sol
    n'est renvoyé qu'au tour lent de ws.js (2 s). Client `world/horde.js` :
    seuls les `hordeBudget()` zombies les plus proches de la caméra (Élevé
    14, Moyen 8, Bas 4 ; le boss toujours ; classement 4×/s, marge de 3 m)
    gardent leur corps complet ; les autres → `remotes.setCrowd(id, true)`
    (modèle masqué via `group.userData.crowd` lu par `cullAvatars`, plus
    d'animation ni de ragdoll) et sont dessinés par UNE FOULE INSTANCIÉE :
    3 InstancedMesh (3 silhouettes `buildHumanCoarse` de human.js, ~1 300
    triangles contre ~7 000), démarche calculée dans le vertex shader à
    partir de `skinIndex` (rotations autour de x aux pivots du squelette :
    hanches, épaules, coudes, tronc), attribut `aAnim` (phase, amplitude,
    éclair de touche, course). Le groupe reste : position, accessoires du
    type, cibles de tir (pose figée), ombre de contact. Chute à la renverse
    sans ragdoll. Mesuré (Moyen, 25 zombies) : `remotes.update` 3,6 → 0,9
    ms ; tous en foule : 0,1 ms ; Bas : ~58 draw calls pour toute la scène.
    `globalThis.__hordeBudget` impose le budget (banc). VOLUMES DE TIR DES
    AVATARS (avatars.js) : boîte et sphère FIXES prises au repos à la
    construction, élargies de 0,5 m — three.js les calculait au premier tir
    dans la pose du moment (souvent pendant un ragdoll) et ne les refaisait
    jamais : la moitié des zombies recyclés (et des bots) laissaient passer
    les balles (banc : 13 / 25 touchables → 25 / 25).
  - ÉCONOMIE ET RELÈVE DES ZOMBIES (14/12/2026) : `ZWALL`, `ZPOTS`,
    `ZPERK_BIT`, `ZDOWN` dans arena-layout.js (lus par le serveur et le
    client). ARMES AU MUR (8 panneaux, MP5 500, M16 900, pompe 1 200,
    Kar98k à lunette 1 500) : `zbuy { k: 'w', i }` à 2,4 m → `aevt` `zbuy`
    { w, refill, cost } → `match.giveSpecial(w)` (arme jusqu'à la mort) ;
    la racheter (`part.zwpn`, aussi posé par la caisse mystère) = munitions à
    moitié prix (`weapon.give`). POTS (`zbuy { k: 'p', i }`, perdus en tombant,
    colonne 13 des lignes `b` = bits) : Brouilly (dégâts ÷ 2, serveur), Beaujolais
    (rechargement × 0,6) et Mâcon (cadence × 0,77) appliqués par
    `weapon.setZPerks`, Saint-Joseph (relève × 2 ; seul, relève automatique en
    6 s, une fois). À TERRE : à zéro, `goDown` (s'il reste un coéquipier debout
    ou un Saint-Joseph seul) — `p.down { until, prog, self }`, `e.downed`
    (pas de régénération, ws.js), ignoré des zombies et de leurs dégâts
    (`gone(p)` partout à la place de `p.out`), `aevt` `zdown` / `zup`,
    instantané `zdn` [id, ms restantes, relève 0-100] ; `zrevive { id }` ~4×/s
    à 1,9 m (3,5 s, +100 pts) ; vidé au bout de 25 s = vraie mort
    (`tickDown`). Fin de partie : tous éliminés ou à terre, sauf un Saint-Joseph
    en attente. Client `world/zpots.js` : panneaux (bois, cadre néon, vraie
    arme fusionnée par `bakeByMaterial` d'arenaFob.js), comptoirs à pot
    lyonnais géant (Lathe), étiquettes en UN atlas, ~8 draw calls, montrés en
    mode zombies seulement ; HUD `#zperks`, `#zdown` (rampe : `state.zDown` →
    controls.js, ×0,35, ni saut ni glissade, œil plus bas ; on peut tirer),
    `#zrevive`, marqueurs 🆘. Banc serveur : 3 tests dans
    tools/test-zombies.mjs ; en jeu `ZOMBIE_PTS=N` (points de départ).
  - FOUR ET SOIRÉES (14/12/2026) : FOUR DE LA MÈRE BRAZIER (`ZFOUR`, à côté
    du socle de Louis XIV, 5 000 pts) — `zbuy { k: 'f' }` gratine l'arme EN
    MAIN (`e.wpn`, code = rang dans `WEAPON_IDS` + 1, 0 = rien) : `part.zpap`
    (perdu à la mort), colonne 14 des lignes `b` = bits `1 << code`, `aevt`
    `zfour` ; dégâts ×2 sur les zombies comptés par le SERVEUR (`hitBot`),
    chargeur ×1,5 et camo `gratine` (hors menu, `menu: false`) côté client
    (`weapon.setZUpgrades(ids)`). Décor : four à pain de briques, gueule et
    braises dans le matériau lumineux des pots (`uGlowK` : il flamboie quand il
    gratine). Le four et les comptoirs ont des colliders (joueur seulement,
    posés en mode zombies). SOIRÉE DU JOUR (`ZMODS`, `zmodOf(now)` : une par
    jour UTC, la même pour tous, `round.zmod`, champ `zm` de l'instantané,
    annoncée à la 1re vague) : classique, brouillard (brume d'arène × 2,6
    via `ctx.arenaFogMul` lu par weather.js, points × 1,25), beaujolais
    (kamikazes dès la vague 2, jusqu'à 9), traboules (cadence ÷ 2, PV × 0,7,
    quota × 1,3), gnafron (boss toutes les 3 vagues, `bossEvery()`),
    quenelles (bonus ×2). Banc : `ZOMBIE_MOD=<clé>` impose une soirée ;
    tools/test-zombies.mjs fige `classique` sauf pour son 4e test.
  - QUÊTE CACHÉE « LE RÉVEIL DU ROI » (14/12/2026, mode zombies) : `ZEGG`
    (arena-layout.js) — 3 petits Guignols posés en haut des piles de
    conteneurs (une balle chacun : `ctx.bulletHooks`, appelés par `onBullet`
    de main.js, test rayon / sphère → `zegg { i }`, refusé à plus de 90 m du
    tireur), puis veille au pied de Louis XIV (rayon 7,5 m, au sol ou sur les
    marches ; `zking` ~4×/s, cumulée, elle retombe sans personne, gelée entre
    deux vagues) : le début lâche la garde du Roi (+10 zombies), au bout de
    30 s la horde tombe (sauf le boss), +2 000 pts, ÉPÉE gratinée pour tous
    (`zpap` code 15, `giveSpecial('epee')`), score `zroi`. Instantané `ze`
    [bits, étape 0/1/2, veille %]. Indice au fil à la vague 2, le Guignol
    ricane à moins de 25 m. Client `world/zegg.js` (Guignols en couleurs de
    sommets, anneau + colonne de lumière, HUD `#zking`).
  - BILAN DES ZOMBIES (14/12/2026) : `round.win` d'une partie de zombies =
    { zw, dur, roi, mod, st: [[id, élim., points gagnés, relèves, boss, à
    terre]] } (`p.zst`, compté par `zpts` / `zUp` / `goDown` / mort du boss) ;
    client `zombieSummary` (arenaMatch.js) : titre selon la vague (`ZTITLES`,
    Bouchon raté → Légende des traboules), soirée, durée tenue, cartes
    personnelles, meilleurs de la partie à plusieurs. Records PERSONNELS dans
    le navigateur (`lyon_zrec` : vague, élim., points, relèves, boss, parties,
    réveils du Roi) — badge RECORD + toast ; le classement des vagues reste
    `arena_zombie`. La killcam est coupée à la fin de partie
    (`ctx.stopKillcam`), sinon elle mangeait l'entracte de 12 s. Succès
    `zw10` (10 vagues) et `zroi` (progress.js, ACH_ZW10 / ACH_ZROI).
  - MORT : RAGDOLL des avatars (`ragdollStart/Step/Stop` dans avatars.js) —
    15 points reliés par des tiges (Verlet, gravité, sol, frottement), tronc
    contreventé ; le groupe est tourné/déplacé pour suivre le tronc, chaque
    os de membre est pointé le long de sa tige (`aimWorld`). Piloté par
    `fall(id, by)` de remotes.js pendant 2,6 s (les humains sculptés gardent
    la bascule) et par killcam.js pour son propre corps. Pas de collision
    avec les murs. `render/gore.js` : gerbes de
    sang (Points recyclés) à chaque touche, flaque sous le corps (2 draw
    calls ; `localStorage lyon_gore = '0'` coupe). CASQUE QUI SAUTE :
    `world/helmetPop.js` — élimination d'un tir à la tête (`hs` dans le
    `akill` d'arenaMatch.js, côté tireur seulement) : casque kaki éjecté
    dans le sens du tir, rebonds, 6 s au sol, 4 au plus.
    SIGNATURE DANS LA KILLCAM (killcam.js) : au coup fatal, le dernier TAG
    posé en ville par le tueur (`state.tags` + messages `tag`, comparés sur
    le pseudo sans emoji) est tamponné en bas à droite (`.kc-tag.stamp`) ;
    bots et joueurs sans tag : pseudo bombé à la volée (`sprayName`, canvas,
    couleur tirée du pseudo). `globalThis.__kcHold` fige le rejeu. `audio.scream(vol,
    variante)` : cri synthétisé (dents de scie + 3 formants), 5 variantes.
  - DÉTENTES (`weapon.js`) : sources `mouse0/mouse2` + `ext` (manette,
    tactile) recombinées à chaque `update`. Arme normale : clic gauche /
    gâchette droite = tir, clic droit / gâchette gauche = visée ; fusil de
    précision (souris, manette) : visée = lunette, tir = clic gauche ;
    double pistolets : chaque main son pistolet. Glissade : action
    `AltLeft` (bindings.js), boutons de souris assignables (`Mouse1/3/4`).
  - Ombres : les maillages de moins de 45 cm de rayon ne portent pas
    d'ombre (traversée de main.js).
  - PALIER BAS (07/12/2026, PC à 36-40 images/s) : budget de pixels réduit
    (`PIXEL_BUDGET_LOW` ~1,5 Mpx PC), résolution dynamique qui vise 50 au lieu
    de 45, descend jusqu'à 0,5× par crans de ~3 s sur PC, et saute l'étape
    « portée de vue » dans l'arène (inutile : décor minuscule). Mesuré en Bas
    (headless) : arène ~40 draw calls / 60 k triangles, Bellecour OSM ~440 /
    1 M — ces machines sont limitées par les pixels, pas la géométrie.
  - PALIER AUTOMATIQUE (`quality.js`) : puce intégrée (Intel UHD/HD/Iris,
    rendu logiciel — `weakGpu`) → Moyen d'office sur PC. Garde de fluidité
    (main.js) : moins de 26 images/s pendant ~8 s → un palier plus bas, sauf
    palier choisi à la main (`lyon_quality_manual`, posé par `cycle()`).
  - MANIEMENT : `weapon.js` `HANDLING` (dispersion, recul, zoom de visée par
    arme) — visée à l'épaule (clic droit / bouton VISER), dispersion qui
    grossit en rafale / en courant / en l'air et se resserre accroupi ou à
    l'épaule (`weapon.spread` → réticule `ui.setSpread`), recul appliqué à
    la visée par `controls.kick`. Accroupi : Maj / bouton BAS
    (`controls.crouched`, champ réseau optionnel `cr`, dernier champ de
    `states`), en pleine course = glissade. `world/killcam.js` : rejeu des
    2 s avant / 1 s après la mort dans l'arène, depuis l'épaule du tueur,
    à partir des 7 s de positions et de tirs gardées côté client (rien de
    demandé au serveur) ; à appeler après `remotes.update`.
  - DIAGNOSTIC : toucher/cliquer le texte en haut à gauche déplie les
    compteurs du rendu (draw calls et triangles cumulés sur toute l'image,
    avatars dessinés/total, taille d'image, palier, GPU) — à demander en
    capture avant toute optimisation. Mesures de référence (palier Moyen,
    ville OSM, Bellecour) : ~520 draw calls, ~2 M triangles ; arène avec 10
    bots : ~145 draw calls, ~160 k triangles.
  - PERF avatars : `cullAvatars(camera)` (avatars.js, appelé avant chaque
    rendu) masque le MODÈLE des avatars hors champ ou à plus de 130 m — leurs
    maillages ont `frustumCulled = false`, sans ce tri ils partaient tous au
    GPU. Hors Élevé : pas d'ombre portée (ombres de contact rondes,
    `render/blobs.js`), textures réduites à 256 px. Animation 1 image sur 3
    au-delà de 30 m, 1 sur 8 au-delà de 70 m ou hors champ.
    Tout InstancedMesh qui couvre la ville avec `frustumCulled = false` DOIT
    passer par `lodInstances` (les arbustes et cyprès des jardins ne
    l'avaient pas : 280 k triangles dessinés partout, arène comprise).
    `render/tiles.js` `tileBigMeshes(scene)` (appelé juste avant le premier
    rendu) redistribue en tuiles de 520 m les maillages fusionnés à l'échelle
    de la ville (pavés, trottoirs, sol, murs/haies des jardins, escaliers :
    13 maillages → 345 tuiles) ; `cullTiles` masque celles hors portée de
    vue. Mesuré au palier Moyen à Bellecour : 877 → 761 draw calls, 2,57 →
    1,58 M triangles (`?debug&notiles` pour comparer). L'original quitte la
    scène mais reste référencé (`userData.tiles`) — un nouveau maillage de
    ville n'a rien à faire de spécial. Le diagnostic MOYENNE ses compteurs
    (la carte d'ombre n'est rendue qu'une image sur deux).
  - `render/impacts.js` : impacts de balles en 3 draw calls (étincelles et
    poussière en Points, trous en InstancedMesh recyclé). `surfaceAt` (main.js)
    donne la normale et la matière (`metal` sur les colliders des
    conteneurs) ; `worldHitDistance` affine l'impact par dichotomie.
    Éclairs : calés sur `Date.now()` dans `updateEnvironment` (`env.flash`),
    sous orage seulement. Éclaboussures de pluie : Points dans weather.js.
  - COMMANDES : `ui/bindings.js` — touches reconfigurables SANS toucher aux
    lectures de touches du jeu : un écouteur en capture traduit la touche
    choisie vers le code d'origine de l'action et réémet l'événement
    (`press(code, down)`) ; menu « Commandes » (touche N, Start à la
    manette), `localStorage lyon_keys`. `player/gamepad.js` : manette lue à
    chaque image (sticks → `controls.setTouchMove` / `addLook`, gâchettes →
    `weapon.setTrigger` / `setAds`, boutons → `bindings.press`),
    `state.gamepadActive` débloque les entrées sans capture de souris.
    MENU ☰ TACTILE (13/12/2026, retour de Polo : « on ne peut pas descendre
    dans Actions », « je ne voyais pas comment rejoindre un clan ») : 4 onglets
    JOUER (Explorer / Armes / Tag & bombe / Musique), SOCIAL (carte du crew en
    tête — pulse tant qu'on n'en a pas, ouvre la Guerre des quartiers —, puis
    Parler / Compétition / Sécurité), SAC (inventaire), RÉGLAGES (qualité,
    disposition, plein écran, administration). Le menu rouvre sur la dernière
    page vue. Ses boutons répondent au CLIC (`tap`) et portent `touch-action:
    pan-y` : avec touchstart + preventDefault, un doigt posé sur un bouton ne
    faisait plus défiler la page (les deux dernières actions étaient hors
    d'atteinte). La carte de mission du tutoriel est masquée quand le menu ou
    un panneau est ouvert (elle couvrait les onglets). Banc :
    `bench/menu.mjs 915x412` (téléphone tactile émulé, glisser sur un bouton).
    Tactile : éditeur de disposition des boutons dans `ui/touch.js` (menu ☰
    → Réglages → Modifier ; glisser, taille ± ; centre en fraction d'écran
    par emplacement, `localStorage lyon_touch_layout`).
  - Orage (`env.storm`, main.js) : sous l'averse, ciel/brume/lumières virent
    vers `ENV_STORM`, `post.setStorm` refroidit l'étalonnage. Look caméra
    (grain, aberration chromatique, barillet) dans la passe d'étalonnage de
    `post.js` — aucune passe ajoutée. GOUTTES SUR L'OBJECTIF (07/12/2026,
    palier Élevé, même passe) : `dropLayer` (deux grilles de gouttes qui
    naissent, glissent, sèchent ; l'image est lue à travers = réfraction),
    `post.setDrops` piloté dans la boucle de main.js (`dropsAmt` : arène ou
    orage, s'accumule lentement, chassé au sprint, sec en voiture/traboule).
    ONDE DE CHOC (même passe, Élevé) : `post.shock(u, v, k)` ← `ctx.shockAt
    (x, y, z)` (main.js : projection écran, < 45 m) ← `blast` de nades.js
    (grenades, mortier, fûts) — anneau qui s'élargit en 0,55 s.
    HUD « tactique » : bloc en fin de
    `ui/styles.css` ; `ui.setCompass(yaw)`, `ui.contact(dx, dz, yaw)`
    (direction du tireur, champ `by` du message `hp`).
  - CARREFOURS ET TEMPS GRIS (10/12/2026, d'après une photo de Polo prise
    au-dessus de la fosse aux ours) : `world/carrefours.js`
    (`buildCarrefours`, ville OSM complète) — nœuds du réseau où au moins 3
    branches de rues ≥ 5,5 m se croisent VRAIMENT (|cos| < 0,8 entre deux
    branches) : feux tricolores sur chaque branche (corps instanciés,
    optiques en ShaderMaterial, phase = `instanceColor.r`, cycle de 40 s
    calé sur `Date.now()` : même feu chez tous, aucun réseau), potelets le
    long des bordures, panneaux directionnels verts vers les grands lieux
    (atlas canvas, ≥ 160 m entre deux), mâts d'éclairage de 22 m aux
    grands carrefours. 7 maillages en tout, `lodInstances` partout.
    `ctx.carrefours` = compteurs, `ctx.feuxSpots` (bancs d'essai).
    Météo `gris` (weather.js, « gris lyonnais ») : couvert SANS pluie,
    `overcastAmount()` → `env.overcast` (main.js, palette `ENV_GRIS`, soleil
    adouci, nuages grisés par `sky.update(…, overcast)`), chaussée humide
    (`dampFloor()` → road.js). HIVER : platanes dépouillés
    (`bareCrownGeometry` de trees.js) dans `buildGreenery` et au bas-port
    (berges.js), imposteurs lointains en branches nues.
  - CIEL, BRUME DE VALLÉE ET HORIZON (10/12/2026, suite de la photo de
    Polo) : `sky.js` — COUCHE NUAGEUSE dans le dôme (plan projeté dir.xz /
    dir.y, fbm 4 octaves × 2, dérive sur `Date.now()`), `cloudCover` = 0,32
    par beau temps (voile léger) → 0,84 en gris / pluie, teintée depuis les
    couleurs du ciel ; les cumulus peints s'effacent sous le plafond
    (`sky.update(…, overcast)`). `atmosphere.js` : BRUME DE VALLÉE globale
    (fog_vertex) — profondeur de brume × 0,5 vers 120 m d'altitude
    (`cameraPosition.y + vFogDir.y`), le sol plat garde la sienne ;
    `landmarkFog` descend à × 0,16 en hauteur. `world/skyline.js` : collines
    (relief + bâti moyen, mailles de ~45 m, ~13 k triangles, 1 draw call)
    dessinées SEULEMENT au-delà de la portée de vue (`discard` sous 0,92 ×
    `ctx.viewDistance`), brume raccordée à la portée puis allégée en
    altitude — Fourvière et la Croix-Rousse restent lisibles au palier Moyen.
    Ponts (`bridge.js` → `ctx.bridgeMarks`, fusionnés en UN maillage dans
    realBridges.js) : ligne d'axe continue, 2 voies de 3,3 m par sens au
    plus en pointillés, couloir bus/vélos fermé par une ligne continue sur
    les ponts larges, lignes de rive. Troncs : écorce de platane tachetée
    (`planeBarkTexture`, trees.js) ; platane d'hiver en 3 ordres de branches,
    couleurs de sommets, pointes sur un dôme. `ctx.treeSpots` (bancs).
  - HORIZON RÉEL (10/12/2026, demande de Polo) : `tools/horizon.mjs` lance
    2048 rayons depuis Bellecour sur les tuiles Terrarium (zoom 11 jusqu'à
    30 km, zoom 9 jusqu'à 260 km, courbure + réfraction k = 0,13) et garde,
    par azimut et par couche de distance (4-12, 12-35, 35-95, 95-260 km),
    l'angle apparent, l'altitude et la distance du point le plus haut →
    `client/public/horizon.json` (RGBA8 base64, versionné ; contrôle : Mont
    Blanc plein est à ~158 km, sinon échec). Calculé par la GitHub Action
    `horizon.yml` (branche `horizon-data`), cette session n'ayant pas accès
    à AWS. Client `world/horizon.js` : UN cylindre qui suit l'œil, shader
    qui empile les couches, couleur d'après l'altitude du pixel (plaine,
    bois, roche, neige sous/au-dessus de la limite de la saison, forêts
    sombres sous 1 900 m), faces tournées vers Lyon éclairées quand le
    soleil est à l'ouest (couchant rosé), brume selon la VRAIE distance et
    la météo (`uVis` 70 → 9 km au gris), air plus pur en altitude, plaine
    (< 300 m) noyée pour se raccorder au blanc de la limite de carte,
    correction de hauteur d'œil (Fourvière). Plans lointains rehaussés
    (`EXAG` 2,2 ; `?alpes=N` pour essayer). Remplace `buildAlps` (gardé en
    repli si horizon.json manque). PLUIE / NEIGE ANCRÉES DANS LE MONDE
    (weather.js) : particules en coordonnées monde + vent, seul l'affichage
    est replié (modulo) dans la boîte autour de l'œil — parallaxe juste.
  - TRAM ET MOBILIER (10/12/2026, demande de Polo) : tools/fetch-osm.mjs
    exporte `trams` (ways railway=tram : p, b pont, t tunnel), `tramStops`
    [x, z, nom] et `busStops` [x, z, abri 0/1, nom] (rescaleOsm les met à
    l'échelle). `world/tram.js` `buildTram` : plateforme (gazon hors
    chaussée, béton sur la rue, tablier béton au-dessus de l'eau sans pont —
    `railProfile` tend la voie d'une berge à l'autre), rails à gorge
    (ornière sombre + champignon clair, `noTile`), ligne aérienne (fils en
    UN LineSegments, poteaux à console instanciés tous les ~32 m, côté libre
    de la voie), quais à bande podotactile jaune aux vrais arrêts ;
    `chainTracks` raboute les ways en lignes, rames Citadis de 4 caisses
    (cabines aux deux bouts, pantographe) dont l'horaire (accélération,
    arrêt 14 s par station, demi-tour au terminus) est calé sur `Date.now()`
    — 4 draw calls pour toutes les rames, vitres allumées la nuit, le piéton
    est repoussé hors de la caisse. `makeTramTest` → `ctx.onTram` : aucune
    voiture garée sur la plateforme (parked.js). `world/abribus.js`
    `buildAbribusMorris` : abribus TCL (vitres, banc, caisson à affiche
    lyonnaise inventée, atlas canvas, une affiche par instance via la
    couleur d'instance, éclairé la nuit) aux arrêts de bus (shelter=yes + un
    sur trois) et sur les quais de tram (`ctx.shelterSpots`), colonnes
    Morris près d'un carrefour à feux sur ~5 au centre. Lampadaires
    (city.js) : sur chaussée mouillée, la flaque de lumière s'étire en
    traînée vers l'œil (vertex shader, `roadWetness()`).
  - VILLE LOINTAINE EN RENDU PLAT + REFLETS (10/12/2026, demande de Polo) :
    `world/farCity.js` `createFarCity` (main.js, après le culler) — paliers
    Moyen / Bas (portée < 1 500 m) : photo à 360° de ce qui est au-delà de
    0,8 × portée (CubeCamera de three, plan proche = coupure), 4 faces
    horizontales (±Y restent transparentes), chaque face en 4 PASSAGES (sol
    + monuments + ¼ des tuiles d'immeubles, puis ¼ par passage SANS effacer
    la profondeur : ~375 draw calls par image au lieu de ~1 050), sans ciel,
    astres, nuages, horizon (renderOrder ≤ −4), ni décor instancié, points,
    traits, sprites, avatars ; fond transparent (`scene.background` coupé le
    temps du rendu), pas de passe d'ombre. Affichée sur une sphère de 2,6 km
    (renderOrder −4, BackSide, relue depuis SON point de prise), refaite à
    100 m / 40 s avec fondu de 0,6 s entre deux cubes. La brume de ces
    paliers devient celle d'une portée de `FAR_FOG_VIEW` (2 000 m) ; skyline
    masquée (`ctx.farCityOn`). Crochets : `revealTiles(keep)` (tiles.js,
    seul le sol `tileOf === ctx.terrainMesh`), `ctx.revealBuildingTiles(part,
    parts)` / `ctx.buildingTileMeshes` (cityReal.js). `?noloin` pour
    comparer ; `farCity.stats` (pire passage). MUR INVISIBLE : à pied (y < 60,
    hors arène) le joueur reste à 40 m du bord de la carte. REFLETS DES
    FLEUVES : le même cube, relu dans le rayon réfléchi (`setWaterReflection`,
    render/water.js), sur l'eau éloignée et en rasant seulement, flou de 3
    relevés ; au palier Élevé le cube n'est pris qu'à moins de ~350 m de
    l'eau, plan proche à 40 m, sans sphère (`setReflectHigh`, `?noreflet`).
    COUPURE (13/12/2026) : les tuiles de sol et de rues (520 m, masquées
    bien après les immeubles) recouvraient la photo — depuis Fourvière, la
    Presqu'île n'était qu'une plaine brumeuse sans immeubles. Les matériaux
    des maillages découpés par tiles.js reçoivent `FAR_CUT` : au-delà du
    plan proche de la photo affichée (profondeur de face = max(|dx|, |dz|)
    depuis le point de prise), `discard` dans le morceau de brume
    (`setFarCut`, render/atmosphere.js) ; coupure levée pendant la prise et à
    plus de 150 m du point de prise (téléportation). Jamais ailleurs : un
    discard dans tous les matériaux priverait les GPU mobiles du rejet
    précoce des pixels cachés. La prairie de campagne (`buildCountryside`)
    porte aussi `FAR_CUT`. Position de la caméra passée par l'uniforme
    partagé `fogCutCam` : three.js ne met PAS à jour `cameraPosition` pour
    les matériaux Lambert sans envMap (WebGLRenderer.setProgram) — attention
    à tout patch de shader qui la lit (la brume de vallée de fog_vertex la
    lit : sur les Lambert elle vaut 0). LUMIÈRES : les passages 2 à 4 de la
    photo gardent les lumières allumées (elles étaient masquées avec le
    reste : les 3/4 des immeubles lointains sortaient noirs). Brume de la
    ville lointaine : `FAR_FOG_VIEW` = 8 000 m depuis le 14/12 (4 000 avant, 2 000 à l'origine : tout était
    laiteux au-delà de ~1,3 km, la Part-Dieu à peine lisible de Fourvière).
    Pendant un fondu entre deux photos, la coupure suit la NOUVELLE (B).
    FILS AÉRIENS (tram, caténaire) : `wireMaterial` (tram.js) — une ligne
    fait 1 px à toute distance, la ville était zébrée de traits noirs vue
    de Fourvière ; le fil s'efface entre 90 et 200 m.
    TOURNAGE : plan « Les Alpes au couchant » (esplanade de Fourvière,
    zoom jusqu'à 9° de champ) ; les plans écrits sur l'ancienne carte sont
    remis à l'échelle (`echelle`, sauf l'arène).
  - RETOURS DU 11/12/2026 (captures de Polo) : NUAGES — la couche du dôme
    (sky.js) est un bruit de GRADIENT à hachage sans sinus, octaves tournées
    (l'ancien bruit de valeur + `fract(sin)` dessinait des carrés flous,
    surtout sur mobile) ; les cumulus peints s'effacent vus de plus de ~25°
    au-dessus / au-dessous (dalles à bord net depuis l'avion). BRUME — loi en
    d³ en ville (`fogShape`, render/atmosphere.js : 0 = arène, loi d²
    d'origine ; `setFogShape` posé par weather.js), `fogDensityFor` = 1,5 /
    portée, brume du jour ×1,35 / gris ×1,2. MURS INVISIBLES —
    `player/colShape.js` (`closestOn`, `touchesXZ`) : la marche, l'appui, le
    penché et la caméra de poursuite testent la VRAIE forme (`seg`, `obb`,
    `poly`) ; clôtures des jardins avec `seg` ; plateforme de toit d'un
    immeuble en biais / en L (remplissage < 90 %) avec `poly` (ne sert qu'à
    se poser, jamais un mur). Les tirs gardent la boîte (marche de rayon par
    1,5 m). DRIFT — `stepCar` : sortie seulement après ~0,3 s d'angle quasi
    nul (×4 tant que gaz + volant : bascule gauche ↔ droite sans reprendre
    l'adhérence), gaz = glisse tenue (×0,85), pied levé = refermée (×1,7),
    relance dans les 0,6 s ; volant/lacet hors glisse adoucis. Banc :
    script Node (entrée au frein à main, bascule, slalom clavier). CARTE —
    noms des lieux placés sans chevauchement (sinon masqués jusqu'au zoom).
  - BANC PHOTO DE LA VRAIE VILLE (11/12/2026) : `git fetch origin osm-data
    && git show FETCH_HEAD:lyon-osm.json > client/public/lyon-osm.json`
    (branche publiée par l'action osm-data.yml), `npm run dev`, puis
    `node tools/banc-photos.mjs [--palier=eleve] [--heures=jour,nuit]
    [--lieux=…]` : lieux fixes (POI du jeu + décalage), HUD masqué, heure
    imposée par `page.clock`, compteurs d'une image complète dans
    `stats.json`. SwiftShader en headless : ~70 s de chargement, ~15 s par
    lieu. C'est ce banc qui a montré l'écran noir du palier Élevé (brume en
    d³ sans borne → NaN) : le passer avant tout changement de rendu.
    OMBRES (11/12/2026) : cadre par palier (`shadowDist` dans quality.js,
    `applyShadowFrame` dans main.js) — Élevé PC 150 m dans 4 096 px (7 cm
    par texel, comme avant), tactile 100 m dans 2 048 ; Moyen inchangé
    (58 m). Mesuré à Carnot : passe d'ombre 140 → 161 draw calls, triangles
    inchangés (les tuiles de 200 m y entraient déjà). Centre du cadre calé
    sur la grille des texels dans le repère de la lumière (plus de
    grésillement des bords d'ombre en marchant), soleil reculé à 260 m.
  - PLACES HABILLÉES (11/12/2026, banc photo : Carnot était un aplat gris
    de 200 m) : `squares.js` `planPlacesLyon` (appelé AVANT les arbres) trouve
    l'ÎLOT LIBRE réel autour du point GPS (grille de 1 m : bâti + rues
    carrossables + tram, remplissage borné, repère = orientation des rues
    voisines, étendue = centiles 2-98 %) → `ctx.placePlans[nom]` (`toWorld(u,
    v)`, `has`, `edgeDist`, `A`, `B`). Styles (`STYLE`) : `jardin` (Carnot :
    stabilisé, 4 pelouses bordées autour d'une croisée d'allées, promenade
    plantée en double rangée, bosquets dans les pelouses, bancs), `arbres`
    (Sathonay), `buren` (Terreaux : 69 jets au ras du dallage, UN
    InstancedMesh animé à moins de 220 m), défaut dallage. Platanes des
    places via `ctx.extraTreeSpots` (ajoutés en DERNIER dans buildGreenery :
    aucun rand() décalé). `markPlaceMonuments` (avant buildOsmBuildings) :
    le monument de la République est un « bâtiment » OSM de 17 m → marqué
    `b.monument`, rebâti en statue à sa vraie place. Marché de Noël (noel.js)
    : chalets le long des allées en croix (`plan.lawns`). `floorY` : le sol
    des places est relevé dans les creux du maillage de terrain (sommets à
    ~13 m : il perçait le dallage en pente). Graines multiples (centre + 8
    points du rectangle), plus grande composante gardée ; îlot rejeté (retour
    au rectangle GPS) s'il remplit moins de 45 % de son cadre — République et
    Célestins tombaient sur un réseau de rues piétonnes. CONTOURS À LA MAIN
    (`HAND_RECT`) : République et Célestins prennent leur rectangle tel quel
    (`regionOf(…, { rect: true })` : cases libres du rectangle, pas de
    remplissage) — points GPS corrigés (Célestins : Wikipédia ; République :
    ~100 m plus au sud qu'avant). République : grand bassin rectangulaire
    (34 × 9 m, 24 jets, collider bas), mail le long du GRAND côté. Les
    fontaines se posent sur `floorY`. Jacobins : point = la fontaine
    (coordonnées publiées), les bandes de calepinage s'arrêtent au cercle
    extérieur de la rosace (`localStrip(…, skip)`). Styles ajoutés :
    `mail` (alignements sur grilles de fonte + bancs), `rosace` (anneaux et
    rayons de granit autour de la fontaine, seulement si elle est DANS
    l'îlot), `square` (pelouse centrale bordée) ; dallages `dalle` / `mail`
    / `rosace` : CALEPINAGE (bandes de granit un ton sous le dallage tous
    les 7 m, `localStrip` découpé aux tronçons dans l'îlot, matériau `band`).
    FENÊTRES LA NUIT (11/12/2026, render/facade.js) : `facadeWinLight` par
    fenêtre — allumée selon l'heure de la nuit (`setWindowClock(envPhase)`
    depuis main.js, objet uniforme partagé `facadeWin` : ~55 % à la tombée
    du jour → ~12 % au cœur de la nuit → lève-tôt avant l'aube), teinte de
    l'ampoule (chaude / blanc chaud / LED froide / télé qui papillote),
    puissance propre, pièce vue dans la vitre en retrait (plafond éclairé,
    bas sombre, croisée), voilage tamisé, filet de lumière entre les lames
    des persiennes fermées. `totalEmissiveRadiance = emissive ×
    facadeWinLight` : la texture `makeFacadeEmissive` (Math.random, pas la
    même chez tous) n'est plus lue.
    FAÇADES À CONTOUR DÉTAILLÉ (cityReal.js) : un contour de plus de 16
    sommets (Palais Saint-Pierre : 163, un par pilastre) avait tous ses
    tronçons < 4,4 m en mur aveugle ; ils prennent une grille de fenêtres
    CONTINUE (u = 8192 + projection sur l'axe du mur / FLOOR_M — à 4096, la
    projection négative à l'ouest tombait dans la plage MODERNE ]2000 ; 4000[ :
    verre bleu rue Saint-Jean, corrigé le 14/12/2026) ; retours de
    pilastre < 1,8 m toujours aveugles.
  - VISUEL DU 14/12/2026 (banc photo, palier Moyen) : CIEL DE JOUR moins
    saturé (`ENV_DAY` top 0x5a84bc / mid 0xa6c1e0, main.js — le bleu roi
    faisait dessin animé). PLATANES D'HIVER (v3, 14/12/2026 — retour de Polo :
    « la moitié des feuilles et rien en haut ») : `bareCrownGeometry`
    (trees.js) = charpentières sur DEUX étages (2 basses presque à plat, 4
    depuis la fourche), pointes posées sur un OVOÏDE (centre +0,6, rayons 2,2
    / 2,3) ; menu bois en cartes : bouquets dressés le long des branches +
    un fouillis à chaque pointe, tangent à l'ovoïde. Cartes doublées dos à
    dos, matériau FrontSide (un dos de carte ne sort plus noir). Atlas
    768 × 256 en trois bandes à gouttières (bois plein | bouquet | fouillis)
    : plus de colonne opaque au bord des cartes. MIPMAPS TRAMÉES
    (`coverageMips`, exportée) : chaque niveau = moyenne EXACTE de l'alpha
    du niveau 0, puis tout-ou-rien au hasard selon la densité — de loin la
    ramure devient un voile piqué ; une mip ordinaire la faisait s'évaporer,
    une couverture « conservée » la figeait en pâtés (ombrelles d'acacia).
    Tronc d'hiver `bareTrunkGeometry` (sans les amorces de charpentières du
    tronc d'été, qui sortaient en moignons). Imposteur d'hiver redessiné au
    même gabarit (instance ×1,4 / ×1,17), teinte LINÉAIRE brun-violet
    (0,09 / 0,075 / 0,07 : à 0,32 la colline de Fourvière semblait en fleurs).
    PERSISTANTS EN CÈDRES (14/12/2026) : `everCrownGeometry` /
    `everFoliageMaterial` (trees.js) — six étages de plateaux de rameaux
    (texture d'aiguilles `needleTexture`, deux nappes par rayon), matériau
    BLANC teinté par la couleur d'instance (l'ancienne double teinte faisait
    des boules noires), cône à facettes au seul palier Bas ; imposteur en
    pagode (`makeConiferBillboardTexture`, instance ×1,45 / ×1,25). Banc :
    page vide du serveur Vite (allée de 25 platanes + cèdres, vues loin /
    près / dessous). PLACE SAINT-JEAN : son rectangle recalé (`placeOverrides`)
    passe AU-DESSUS des rues pavées qui la traversent (+8,5 cm, polygonOffset
    −4, pierre beige 0xd2c8b8) avec une bordure de granit de 50 cm
    (`places-recalees`, `places-bordures`) — il n'apparaissait qu'entre les
    rubans de rue, en tache blanche à dents de scie. Bord des îlots des places
    (`regionGeometry`) en carrés marchants (pans à 45°, plus d'escalier d'un
    mètre). JARDINS DES COLLINES : murs en MOELLONS de pierre dorée
    (`rubbleTexture`, l'appareil réglé teint en ocre se lisait comme des
    planches) et portails en fer forgé ajouré (`grilleTexture`, alphaTest — une
    plaque noire pleine avant). Persistants des collines 0x52703f (taches
    presque noires au palier Moyen). TERREAUX : îlot et rectangle GPS en
    granit gris (`places-granit`, 0xb4b1ab) quadrillé de bandes sombres qui
    passent entre les jets de Buren (`localStrip(…, alongU)` pour les bandes
    dans l'autre sens) — c'était un dallage blanc uni. BUREAUX MODERNES
    (render/facade.js) : reflet du ciel qui monte du bas vers le haut de la
    vitre et varie d'une vitre à l'autre, dormant autour des baies du bardage.
  - BANLIEUE ET BRUME EN HAUTEUR (14/12/2026, « effet waouh » : d'avion ou
    du belvédère, Lyon finissait dans un mur blanc). `world/banlieue.js` :
    `banlieuePatch(mat, ctx, { cut })` peint DANS LE SHADER, en coordonnées
    monde, le tissu de l'agglomération sur le disque de campagne
    (`buildCountryside`, nommé `campagne`, rayon 30 km) et les collines-cônes :
    quartiers de 650 m orientés au hasard, îlots et rues, pavillons à toits
    de tuiles, barres, zones d'activité, plus dense à l'est, champs / haies /
    bois au-delà, lampadaires la nuit (sol éteint × 0,4) ; tout se moyenne
    quand un pixel couvre plus qu'un lot (fwidth) — aucun triangle, aucune
    texture. `banlieueTerrain(mat, ctx)` : même tissu sur le bord du terrain
    de la ville HORS de l'emprise des bâtiments OSM (attribut `aBan`, posé par
    buildTerrainMesh), effacé à moins de ~250 m de l'œil. FAR_CUT du disque
    limité au carré du terrain (`cut` = bound + 120) : au-delà, la photo de
    la ville lointaine n'a rien, le vrai sol se dessine. `camera.far` = 30 km
    (le plan proche reste à 0,1 m). BRUME EN HAUTEUR (atmosphere.js,
    fog_vertex) : densité moyenne de la couche traversée, exp(−h / 110 m),
    plancher 0,08, min avec l'ancienne brume de vallée — rien ne change à
    hauteur d'homme, ×0,6 depuis Fourvière, ×0,27 d'avion à 500 m ; œil
    passé par l'uniforme partagé `fogCam` (`setFogCamera`, main.js juste
    avant `post.render`) — cameraPosition vaut 0 sur les Lambert. Miroir JS :
    `heightFogFactor`, `groundFogAt`. `FAR_FOG_VIEW` 4 000 → 8 000 (Moyen /
    Bas). Horizon (horizon.js) : la plaine (< 330 m) n'est plus dessinée là
    où le disque de campagne est devant (`uGround`, `uGroundE`), et sa brume
    suit celle du sol au bout du disque (`uEdge`) — fini le bandeau blanc
    sous l'horizon. FLEUVES AU-DELÀ DE LA CARTE : `RIVERS` (banlieue.js,
    points GPS approchés : Saône vers Trévoux, Rhône amont vers Jons, aval
    vers Vienne), uniforme `uRiv` (28 points, demi-largeur 0 = coupure),
    distance signée par pixel (`bnRiver`, méandres par sinus), eau sombre +
    ripisylve. Banc : lieux `panorama` (balustrade de Fourvière), `avion`
    (500 m, vers l'est) et `avionsud` (le Rhône vers Pierre-Bénite) ;
    `--masquer=nom` rend invisible un objet nommé (diagnostic).
    BANLIEUE EN VOLUME (14/12/2026, raccord ville 3D ↔ ville peinte vu
    d'avion) : `world/banlieue3d.js` `buildBanlieue3D` (cityReal.js, juste
    après buildCountryside) — miroir JS en float32 (`Math.fround`) du hachage
    et du bruit du shader (`bnH`, `bnN`, `bnF`, `lotAt`) : les barres (typ 1)
    et les halles (typ 2) PEINTES de la bande de 80 à 2 600 m hors de
    l'emprise OSM sortent en boîtes posées exactement sur leur toit peint
    (pas de 18 m, contrôle rue + centre du lot), UN InstancedMesh
    `banlieue-3d` sans fond, façades dans le shader (enduits variés, rez-de-
    chaussée sombre, grille de fenêtres moyennée de loin, quelques fenêtres
    allumées la nuit). Jamais dans la zone praticable (`bound + 20` : de près
    les boîtes faisaient carton), ni près des fleuves (`riverSD`, miroir de
    `bnRiver`), ni hors urbain. Sol : `ctx.terrainHeight` dans le carré du
    terrain, sinon prairie + cônes de collines (`ctx.countryHills`, relevés
    dans le même ordre de rand()). Banlieue : anneau DENSE à l'est jusqu'à
    ~6 km (`dense`, plus de barres), fleuves plus larges au départ (Saône
    100 → 85 m, Rhône aval 195 → 160 m) pour raccorder le vrai lit, eau
    vec3(0,22 ; 0,30 ; 0,32), nuit × 0,3 (lampadaires moyennés × 0,05).
    CÈDRES : tronc brun sombre par couleur d'instance (`trunkEver`,
    `trunkMat.userData.noSeason`) — ils gardaient l'écorce de platane.
    Banc : lieux `banlieue` (vue plongeante sur la bande 3D) et `bordest`
    (au sol, au bord est de la carte).
  - ANTONIN-PONCET ET SOUS-SOLS (14/12/2026, captures de Polo) :
    `world/charite.js`. `markSousSol` (main.js, juste après rescaleOsm,
    AVANT roadfit) : les parkings ENTERRÉS d'Antonin-Poncet et de Bellecour
    sont des `building` OSM (21 m et 20 m de haut) — repérés par le centre de
    leurs sommets (`SOUS_SOL`), marqués `sousSol` + `monument` (sautés APRÈS
    leurs rand()) ; roadfit, regionOf (squares.js), skyline, jardins et deux
    grilles de cityReal.js ignorent `sousSol`. tools/fetch-osm.mjs n'exporte
    plus les volumes enterrés (`isUnderground` : layer < 0,
    location/parking=underground) ni les quais de métro. `buildCharite`
    (cityReal.js, après markPlaceMonuments, AVANT buildOsmBuildings) :
    clocher de la Charité (1665, 45 m) en pierre, repère en mètres réels —
    bossages, pilastres, baies, beffroi, horloge à quatre cadrans, dôme à
    l'impériale (`domeImperial` : LatheGeometry à 4 côtés tournée de 45°),
    lanterne ; POI `charite` 🔔 ; il devient le monument (`propre`) de la
    place Antonin-Poncet (style `jardin`, sans statue de la République).
    regionOf : la place Bellecour (`bellecourRect` tourné) est toujours
    occupée pour les autres places. QUAIS DE MÉTRO (rail.js) : un quai dont le
    centre est à plus de 15 m de toute voie hors tunnel est sauté
    (`quaisMetro`, 18 sur la carte) — Bellecour avait un quai + marquise sur
    poteaux au milieu de la place. Banc : lieux `poncet` (point du banc des
    lots), `poncethaut`, `poncetsol` ; `--eval=fichier.js` évalue une
    expression dans la page (monde prêt) ; `--query=a=b` garde la valeur.
  - LA VILLE AU RAS DU SOL (14/12/2026, idée validée par Polo) :
    LANTERNES DES RUELLES — `world/lanternes.js` `buildLanternes` (cityReal.js,
    après buildLamps) : les rues de classe < 5,5 (piétonnes, Vieux Lyon,
    pentes, Mercière…) n'avaient aucun lampadaire et restaient noires la
    nuit. Lanternes à console sur les FAÇADES (distance brute aux façades
    mesurée par roadfit.js : `road.fd[i] = [gauche, droite]`, Infinity =
    aucune), quinconce tous les 19 m, à 4,3 m ; fer (UN InstancedMesh),
    vitres grises le jour / ambre la nuit, flaque ambrée sur les pavés, halo
    sur le mur, halo de la vitre en Points — 5 draw calls, ~4 000 lanternes
    (`MAX`), `lodInstances` 140 à 260 m, rien dans l'arène. PLATANES DES QUAIS
    (cityReal.js, avant buildGreenery) : sur la VRAIE berge
    (`ctx.quayContours`), à 2,4 m du parapet, tous les 10 m, hors chaussée /
    tram / bas-ports / obstacles, via `ctx.extraTreeSpots` (aucun rand()
    décalé ; échelle par hachage entier) — ~2 500 arbres, quai
    Saint-Antoine n'en avait aucun. Mesuré (Moyen) : +0,1 M triangles sur un
    quai, draw calls inchangés. Banc : lieux `stjean`, `stjean2`, `antoine`.
    VITRINES — `world/vitrines.js` : atlas des devantures 1024 × 1024 (8
    commerces en cases de 512 × 256, ~80 px/m, proportions du quad de
    ~6,4 × 3 m ; avant 192 × 128 étirés) : pilastres, bandeau à lettres
    dorées, vitrine dont l'INTÉRIEUR est peint sans reflet selon `kind`
    (`PAINT` : pain, boîtes, presse, livres, salle, fleurs, café, mode), porte
    vitrée à imposte, soubassement. `vitrinePatch` (map_fragment +
    emissivemap_fragment, Lambert ET copie PBR d'enhance.js via
    `userData.shaderPatch`) : dans le rectangle `VIT`, l'intérieur est relu
    DÉCALÉ comme à 0,9 m derrière la vitre (déplacement sur le plan → ΔUV par
    les dérivées écran de la position vue et des UV ; seulement à moins de
    ~45 m), hors du fond = embrasure assombrie, reflet de la couleur de la
    brume selon l'incidence + deux traits de lumière (le jour). Nuit :
    carte émissive relue au même décalage. Aucun draw call de plus. Banc :
    lieux `vitrine`, `vitrine2` (boulangerie rue Saint-Jean, en biais).
    PIED DES MURS (15/12/2026) : `buildOsmBuildings` pose le rez-de-chaussée
    de CHAQUE mur sur le sol le plus bas de ses deux extrémités (`wBase`,
    borné entre `yLow` et `yBase` : on ne fait que descendre) — étages,
    vitrines, stores, plaques de rue, murs peints et fenêtres des quais en
    partent. Avant, tout partait du sol au centre de l'emprise : en pente,
    8 % des façades flottaient sur une marche de béton de 0,5 à 4 m (banc :
    7 800 murs → 62). Sol au PIED des collines (1,4 à 8 m : rue Saint-Jean,
    Saint-Paul) : socle urbain entier dans `buildTerrainMesh`, il sortait en
    pelouse vert-de-gris. Rues pavées (< 5,5) : pavés jusqu'à la façade la
    PLUS en retrait du tronçon, bouts compris (roadfit.js, `LM` / `RM`), et
    plus la médiane. `inVieuxLyon` : bande de 130 × K m (elle était restée
    à l'échelle de l'ancienne carte : rue Saint-Jean en façades de la
    Presqu'île et en bureaux de verre bleu) ; une année ≥ 1955 n'y rend plus
    un immeuble moderne. PALAIS DE JUSTICE : corps en pierre de taille
    (`palaisFacades`, monuments.js, en mètres réels) — rez-de-chaussée à
    refends percé d'arcades, étage noble à chambranles et corniches,
    second étage, attique, pilastres, avant-corps de la rue Saint-Jean à
    colonnes, grande porte de chêne, deux allégories en niche, fronton ;
    terrasse de plomb. `Kit.box('facade', …)` pose une dalle sur le dessus
    (la texture à fenêtres couvrait les toits). Lieux `palaisarr`,
    `palaisdiag`, `vitrinehaut`.
    ZONES PIÉTONNES (15/12/2026) : fetch-osm exporte `plazas` [{ p }]
    (way fermée highway=pedestrian|footway + area=yes, area:highway,
    relations highway=pedestrian) — avant, une zone piétonne fermée partait en
    RUE (ruban de pavés tout autour, milieu en terre nue). buildOsmRoads les
    pave d'un bord à l'autre dans le maillage `pavés` (triangulées, redécoupées
    sous 5 m, hors Bellecour / théâtre / ponts / eau), sauf au-delà de
    2 500 m² (esplanades modernes). SOL URBAIN DALLÉ : `dallageSol`
    (buildTerrainMesh) — là où la couleur de sommet du terrain est neutre et
    claire (sol de ville : ni pelouse, ni pré, ni lit de fleuve), dalles de
    granit en coordonnées monde (rangs de 55 cm, dalles de 80 cm, joints,
    fondu de loin), écrites à map_fragment : pelouses de greens.js et
    banlieue peinte passent par-dessus. Aucun triangle de plus. Les données
    de l'action osm-data partent aussi en prod (le serveur relit la branche
    toutes les 6 h) : ne la relancer que pour un client prêt à les lire.
    MOBILIER DES RUES (15/12/2026) : `world/mobilier.js` `buildMobilier`
    (ville OSM, juste après buildLamps, qui ne pose plus son vieux mobilier
    en `full`) — chaque lampadaire de rue ou de quai porte sa rue (`spot.f` :
    sens u, côté façade / terre n, `quai`, posé par lampSpotsOsm). Bancs à
    lattes sur flasques de fonte, dos à la façade (quais : face à l'eau),
    un lampadaire sur trois en rue, deux sur trois sur les quais ; corbeilles
    « Vigipirate » (cerceau, sac vert) un sur deux au bord du trottoir ; rien
    sur une chaussée, dans un bâtiment ni dans l'eau. Couleurs de sommets, UN
    InstancedMesh chacun (`bancs` 150 m, `corbeilles` 110 m, lodInstances),
    `ctx.mobilierRue` (compteurs + listes, bancs d'essai). Avant : boîte de
    bois tournée au hasard et cylindre vert à un décalage x / z fixe, souvent
    sur la chaussée, dessinés dans toute la ville. CANDÉLABRES (buildLamps,
    city.js, les deux villes) : fût de fonte tourné (`lampPoleGeometry`) et
    lanterne à quatre pans sous chapeau (`lanternGlassGeometry`), vitres
    grises le jour / ambre la nuit ; cylindre à 6 pans au-delà de 120 m
    (`polesFar`). Lieux `banc`, `bancquai`, `bancrue`.
    COLLISIONS ET S'ASSEOIR (15/12/2026, demande de Polo) : bancs = collider
    à la hauteur de l'assise (0,5 m < `STEP_UP` : on bute, on peut monter
    debout dessus) avec leur vraie forme tournée (`obb`), corbeilles = boîte
    de 1 m. `sitOnBenches` (mobilier.js) : UNE interaction posée 4×/s sur le
    banc le plus proche (< 1,9 m) — « E — S'asseoir » : `ctx.rideFollow`
    renvoie la place (moitié du banc côté joueur) avec `eye: 1,15` (controls.js
    lit `p.eye` pour l'œil des trajets), regard face à la rue / à l'eau
    (`ctx.setLook`), libre ensuite ; E ou un déplacement (`ctx.moveIntent`,
    clavier, joystick, manette) relève devant le banc. Rien sur le réseau.
    Banc : lieu `assis` (champ `js` d'un lieu = code joué une fois la caméra
    posée). GRILLES D'ARBRES : `buildTreeGrates` (après buildGreenery) —
    grille de fonte carrée à fentes concentriques (canvas) au pied des arbres
    à moins de 5 m du bord d'une rue ≥ 5,5 ou des platanes des quais
    (`ctx.quaiTreeSpots`), hors pelouses / sous-bois / stabilisé (carte de
    greens.js), places habillées et collines ; tournée sur la rue la plus
    proche ; UN InstancedMesh à plat, 90 m (`ctx.grillesArbres`, ~2 500).
    PLAQUES ET ARCEAUX (15/12/2026) : `world/regards.js` `buildRegards`
    (appelé à la fin de buildOsmRoads, remplace les disques gris unis) —
    tampons ronds (chaussée, tous les ~44 m, axe ou milieu d'une voie),
    AVALOIRS au fil d'eau (tous les ~24 m, un côté puis l'autre, barreaux en
    travers), regards carrés au milieu des trottoirs ≥ 2,2 m (~37 m) ; UN
    atlas canvas à graine fixe, 3 InstancedMesh couchés sur la pente locale
    (`plaque` : surplus de drape du tronçon `segLift` + dérivées de `yAt`),
    `lodInstances` 85 / 110 m, `ctx.plaquesRue`, positions par `plaqueHash`
    (aucun rand()). ARCEAUX À VÉLOS (mobilier.js) : 1 lampadaire de rue sur
    4, trois « U » perpendiculaires à la bordure (`obb` chacun), vélos garés
    sur ~3 arceaux sur 8 (cadre teinté par couleur d'instance, `obb`) ;
    `arceaux-velos` 100 m, `velos-gares` 90 m. Ni grilles d'arbres ni
    arceaux sur la place Bellecour (`inBelle`). Attention : bancs, corbeilles
    et arceaux évitent les colliders déjà posés, dont certains dépendent du
    palier — leur liste varie un peu d'un palier à l'autre (banc : relever
    les positions au palier du banc). PALAIS DE JUSTICE : fenêtres à
    croisée (matériau `vitre` de monuments.js, `vitreTexture` : reflet du
    ciel, voilages ; `normUV` ramène les UV d'une baie à 0..1), arcades du
    rez-de-chaussée en archivolte saillante + fenêtre cintrée à imposte en
    éventail + grille de fer, imposte en demi-lune sur la grande porte.
    Lumière du sol (`hemiGround` du jour 0x766d60) moins orangée : les
    dessous de corniches et de balcons sortaient en ocre vif.
    Lieux `arceaux`, `avaloir`, `tampon`.
    BALCONS FILANTS EN VOLUME (15/12/2026, « effet waouh » vu de la rue) :
    `world/balcons.js` `buildBalcons` (cityReal.js, juste après
    buildOsmBuildings ; `?nobalcons` coupe) — les balcons des 2e et 5e étages
    n'étaient que peints. Dalle de pierre en saillie de 64 cm (dessous
    assombri), garde-corps de fer forgé AJOURÉ dessiné dans le shader
    (barreaux tous les 12 cm, lisses, frise d'anneaux ; `discard`, matériau
    d'ombre `customDepthMaterial` au même motif), main courante, retours.
    Au-delà de ~35 m les barreaux ne s'amincissent plus : bandeau plein
    teinté du mur (`balFar`), pas de moiré. MÊME TIRAGE que la peinture : le
    shader des façades tire `filant` d'un hachage ENTIER de la teinte (hbF /
    hbF2, exacts en flottants) que `balconSeeds` refait en JS ; il efface sa
    peinture sous `facadeBal.value` = 130 m (fondu jusqu'à × 1,25) —
    uniforme posé par `facadeShaderPatchCity` (murs de la ville seulement,
    l'arène garde `facadeShaderPatch`, peinture toujours). Murs : contour
    extérieur seulement (pas les cours), ni modernes ni parcs, mitoyens
    écartés (un autre mur parallèle à < 40 cm sur la moitié de la longueur,
    `ctx.wallFlat`). ~148 000 tronçons de ≤ 12 m stockés à plat (7 Float32 +
    teinte en octets, ~5 Mo), rangés par cases de 64 m et recopiés autour du
    joueur (169 m, 9 000 au plus, tous les 6 m) — PAS lodInstances, qui
    parcourrait toute la ville. Vidé en avion (> 70 m du sol) et dans
    l'arène. `ctx.balconsStats`. Mesuré (Moyen, lieu `balcons`) : +1 draw
    call, +0,09 M triangles. Le premier stockage (matrices complètes) faisait
    planter le banc Élevé en mémoire.
    CORNICHES ET CORDONS EN VOLUME (15/12/2026) : même module (balcons.js,
    `buildCorniches`, `?nobalcons` coupe aussi) — profil MOULURÉ tiré le long
    de chaque mur extérieur classique (> 6 m) : corniche au sommet (talon,
    denticules, larmier en saillie de 50 cm, doucine ; prolongée de 50 cm à
    chaque bout pour fermer les angles) et cordon au-dessus du rez-de-
    chaussée (13 cm). Denticules (tous les 16 cm) et modillons (60 cm) dans
    le shader, moyennés au loin ; ombre portée. Enregistrements
    `ctx.corniches` (11 valeurs, dernier = 0 corniche / 1 cordon) posés par
    buildOsmBuildings à côté des balcons. Le placement de près est commun :
    `nearInstancer` (cases de 64 m, recopie autour du joueur) ; mitoyens
    écartés par `partyTest`. Corniches 190 m (11 000 au plus), cordons
    140 m. ~160 000 tronçons chacun. Mesuré (Moyen, lieu `corniche`,
    regard levé) : balcons + corniches + cordons = +0,29 M triangles, +1 à
    +2 draw calls. Au palier Élevé la corniche simple de roofs.js reste
    dessous, noyée dans la moulure. Lieu `corniche`.
    JARDINIÈRES ET DESCENTES D'EAU (15/12/2026) : `world/fenetres.js`
    `buildFenetres` (cityReal.js, juste après buildBalcons ; `?nofenetres`
    coupe) — murs relevés dans `ctx.murDecor` (15 valeurs : bouts, pied,
    haut, vTop, normale, sol aux deux bouts, u0 des contours détaillés ou −1,
    teinte). Jardinières à l'appui (v = 0,28) des fenêtres d'étage, mêmes
    travées que la peinture (n = round(len / 3), ou cellules entières des
    contours détaillés), jamais aux étages des balcons filants
    (`balconSeeds`) : ~30 % des immeubles « fleuris » (hachage entier de la
    teinte) → 36 % de leurs fenêtres, ailleurs 2,5 %. Bac (terre cuite, bois
    peint, plastique blanc, zinc) + nappe de feuillage qui déborde et
    RETOMBE en traînes sur le devant (vu d'en bas, c'est ce qu'on voit),
    fleurs = points d'une grille 3D dans le shader, moyennés au loin ;
    palette et densité selon `currentSeason()` (hiver : cyclamens, bruyères,
    1 bac sur 5 sans fleurs). Graine d'instance SANS sinus (`jarH` sur la
    position arrondie) : `fract(sin(grand nombre))` donnait la même graine à
    toutes les jardinières en rendu logiciel. Descente d'eau au début de
    ~60 % des murs (+ au bout des façades de plus de 16 m) : cuvette sous la
    corniche, zinc (ou teinte de la façade) à colliers tous les 2 m, dauphin
    de fonte coudé au pied ; pièces ancrées en mètres en haut / en bas
    (`aPipe.x`), le tube s'étire (8e valeur de `nearInstancer` = échelle
    verticale, `stride: 8`). ~210 000 jardinières et 71 000 descentes
    stockées, 65 m / 2 500 et 90 m / 1 500 au plus. Mesuré (Moyen, rue
    Saint-Jean, lieu `vitrine`) : 358 jardinières + 260 descentes ≈ 45 k
    triangles, +1 à 2 draw calls (le banc varie de ±0,08 M d'un passage à
    l'autre : comparer avec `--query=nofenetres`). Banc : lieux
    `jardiniere`, `jardiniere2` ; `stats.json` relève `fenetres`.
    Les descentes évitent les devantures (`ctx.shopFronts`, ±w/2 + 45 cm).
    ENSEIGNES EN DRAPEAU (15/12/2026) : `world/enseignes.js`
    `buildEnseignes` (appelé par `buildShopVolumes`) — potence de fer
    (platine, barre, jambe de force, crochets, volute), CROIX VERTE des
    pharmacies (quadrillage de diodes, pulse la nuit), CAROTTE rouge des
    tabacs (« TABAC » vertical), plaque ronde à pictogramme pour les autres
    (baguette et épi, livre, cochon du bouchon, fleur, tasse, ciseaux) :
    UN atlas canvas de 8 cases (rang dans `SHOPS`), lu dans le bon sens des
    deux côtés, allumé la nuit (couleur au carré : la lueur garde sa teinte).
    Posée vers un bout de la devanture. La CASE DE L'ATLAS est dans la couleur
    d'instance (`instanceColor.r × 8`, `vColor` remis à 1 dans le shader) :
    `lodInstances` ne déplace QUE les matrices et `instanceColor` quand il
    trie — un attribut d'instance à part reste dans l'ancien ordre (les
    enseignes se mélangeaient). Portées : plaques 250 m, croix et carottes
    500 m, potences 120 m ; coût dans le bruit du banc. MURS MITOYENS :
    stores, enseignes et pas de porte ne se posent plus sur un mur collé à un
    voisin (`notOnPartyWall`, `partyTest` de balcons.js sur les bouts EXACTS
    du mur, `wall` porté par `shopVolumes` / `shopFronts` — avec des bouts
    recalculés le test reconnaissait le mur lui-même : 89 % écartés) ; 77
    écartés. Lieux `croix`, `carotte`, `plaque` (choisis hors bâtiment : un
    point de banc DANS une emprise voit à travers les murs, et les balcons de
    l'immeuble y flottent en l'air).
    PORTES COCHÈRES EN VOLUME (15/12/2026) : `world/portes.js`
    `buildPortes` (appelé par buildFenetres, mêmes murs `ctx.murDecor`, hors
    devantures et mitoyens) — la porte reste peinte par render/facade.js
    (vantaux en retrait, imposte en éventail) ; autour, la pierre sort du
    mur : jambages, impostes, archivolte, clé de voûte (repère de la travée,
    déformés comme la peinture), seuil de granit et deux CHASSE-ROUES
    (bornes coniques) modelés en MÈTRES (`aPorte.x` 1 / 2 : on défait
    l'étirement de la travée dans le vertex shader, normales pré-étirées après
    `beginnormal_vertex`, même correction dans le `customDepthMaterial`).
    Tirage des portes : hachage ENTIER dans facade.js (`hd`, travée `wc.x`
    mod 97 + teinte sur 8 bits) refait par `isDoorCell` — l'ancien `hw` en
    `sin()` n'était pas reproductible ; jamais deux portes voisines sur un
    même mur (`hdp` : la travée précédente). ~79 000 portes stockées, 90 m /
    1 200 au plus, ~230 triangles chacune ; rue Saint-Jean ~230 affichées.
    LUMIÈRE DES VITRINES LA NUIT : `buildVitrinesNuit` (portes.js, cityReal.js
    juste après le filtre des mitoyens) — quad additif au sol devant chaque
    devanture (dégradé de la vitrine vers la rue, teinte selon le commerce),
    `lodInstances` 160 m, invisible de jour et dans l'arène. Mesuré (Moyen) :
    +0,04 à +0,07 M triangles, draw calls inchangés. Lieu `cochere` (le lieu
    `porte` est celui du parc de la Tête d'Or).
    PAS DE PORTE DES COMMERCES (15/12/2026) : `world/devantures.js`
    `buildDevantures` (cityReal.js, juste après buildMobilier, même
    `onRoad` ; `?nodevant` coupe) — chaque devanture relevée par
    buildOsmBuildings (`ctx.shopFronts` : milieu, normale vers la rue,
    largeur, `kind` de SHOPS) sort ses objets sur le trottoir : ardoise sur
    chevalet (menu du bouchon / café, pains de la boulangerie — craie peinte
    dans un canvas, 2 textures), gradin de seaux du fleuriste, présentoir à
    journaux du tabac-presse, table de livres d'occasion, bacs d'arbustes
    taillés devant les autres (une devanture sur trois). Rien sur une
    chaussée, dans l'eau ni sur un obstacle déjà posé (bancs, terrasses…),
    passage de 1,2 m gardé devant ; collider `obb` chacun. Couleurs de
    sommets, 7 InstancedMesh, `lodInstances` 80 m, `ctx.devantures`
    (compteurs + listes) ; ~4 400 objets. Choix par hachage de l'index :
    aucun rand(). Lieux `ardoise`, `fleuriste`, `presse`, `livres`,
    `boulange`. BANC ÉLEVÉ : dans cette machine (8 Go, rendu logiciel), le
    palier Élevé plante parfois aux lieux denses de la Presqu'île (`tampon`,
    `ardoise`, `fleuriste`), y compris sur un commit plus ancien qui passait
    le matin — passer par `balcons` ou relancer le serveur avant.
    Banc photo : `page.clock` fige l'horloge, les matières de près
    (startMatieres, 2,5 s + fondu) ne s'affichent pas sur ces captures.
    SIGNALISATION ET BORNES (15/12/2026) : `world/signalisation.js`
    `buildSignalisation` (cityReal.js, juste après buildDevantures, même
    `onRoad`) — SENS INTERDIT des deux côtés à la sortie de chaque rue à
    sens unique (`road.o`) qui débouche sur un carrefour (nœud à 3 branches
    et plus), face au carrefour ; panneau bleu SENS UNIQUE à droite à
    l'entrée ; pas sur les autoroutes ni les arcs de giratoire (corde
    < 85 % de la longueur). POTEAUX D'INCENDIE rouges (~170 m) et BOÎTES AUX
    LETTRES jaunes sur pied, sans logo (~420 m) au bord du trottoir des rues
    ≥ 5,5, à l'abscisse curviligne, côté tiré par hachage entier. Panneaux :
    UN atlas canvas (faces + blanc teinté par couleur de sommet pour mât et
    dos) ; colliders pour tout (mât de 12 cm). 4 InstancedMesh,
    `lodInstances` 90 à 160 m, `ctx.signalisation` (compteurs + listes) :
    ~1 190 sens interdits, 730 sens uniques, 960 poteaux, 600 boîtes.
    `inBelle` exporté par mobilier.js. Lieux `interdit`, `sensunique`,
    `incendie`, `boite`.
  - MÉMOIRE (17/12/2026, onglet tué sur la tablette de Polo en tournage) :
    `tools/banc-demarrage.mjs` relève aussi le tas JS après ramasse-miettes,
    les téléchargements, la mémoire GPU RÉELLE (bufferData / texStorage
    interceptés, par maillage) et, avec `--tas`, les objets encore vivants
    par lieu d'allocation ; `--eval=fichier.js` évalue un script (monde prêt).
    PIÈGE V8 : une fonction de construction qui crée la moindre fermeture
    gardée en vie (mise à jour par image, `ctx.xxx = (…) =>`) garde TOUT son
    contexte — les tableaux d'accumulation (`tiles` de buildOsmBuildings, ballast
    de rail.js, rubans de buildOsmRoads, grilles de passagesSup / carrefours,
    graphe de tranchees.js) restaient en mémoire toute la partie : VIDER
    (`length = 0`, `clear()`) tout accumulateur une fois copié dans un tampon.
    `ctx.__partyTest` supprimé en fin de buildRealCity. GÉOMÉTRIE COMPACTE :
    `render/compact.js` `soupGeometry` (tuiles d'immeubles) et `tiles.js`
    (toutes les tuiles de ville) — deux triangles consécutifs qui partagent
    deux sommets identiques (tous attributs) = 4 sommets + index ; normales
    (Int16) et couleurs dans [0 ; 1] (Uint16) normalisées. Mesuré : tas JS
    Moyen 801 → 424 Mo, Bas 706 → 351 Mo ; tampons GPU Moyen 643 → 477 Mo
    (les lots de tileBatches mettent toute la ville au GPU : 291 Mo), Élevé
    657 → 530 Mo (+ ~400 Mo de textures et cibles). Image identique (banc
    photo à la même heure : 0,002 % de pixels), tags inchangés (220 / 220
    murs). Reste : 644 000 boîtes de collision (~110 Mo, dont 552 000
    tronçons de mur). `tools/test-compact.mjs`. Le banc photo varie avec
    l'heure RÉELLE (neige du jour, Roi de la colline) : comparer deux
    versions lancées l'une juste après l'autre.
  - CHARGEMENT (17/12/2026, Polo : « une minute, on se dit que c'est pété ») :
    CHRONO SUR L'APPAREIL — `client/src/chrono.js` : chaque chargement relève
    ses étapes (`window.__etapes` + repères `script lancé`, `carte reçue`,
    `pseudo demandé` / `validé`), la première image et le moment où le jeu
    devient fluide (10 images de suite sous 70 ms), suivis 15 s / 30 images ;
    rapport rangé dans `localStorage lyon_chrono` (5 derniers), affiché par
    `?chrono`, menu ☰ → Réglages → ⏱️ Temps de chargement, menu Commandes (N)
    → ⏱️ Chargement (Copier). Rien n'est envoyé. C'est LUI qui dit où passe le
    temps sur un vrai téléphone : le banc de la machine de dev (rendu
    logiciel) passe ~60 s sur la PREMIÈRE IMAGE (SwiftShader compile ses
    pipelines au premier dessin, temps natif hors appels WebGL) — artefact du
    rendu logiciel, pas du jeu. PRÉCHAUFFE DE LA VILLE LOINTAINE (farCity.js) :
    la photo rend dans une cible (sortie linéaire, sans ton) = une 2e variante
    de shader par matériau (~75 programmes), compilées avant sur les premières
    images de jeu ; désormais `prechauffer()` les compile en fond
    (`renderer.compile(objet, caméra, scène)` avec la cible posée le temps de
    l'appel, attente non bloquante par `program.isReady()`) AVANT la première
    photo — seulement ce que la photo dessine (visible + tuiles révélées, hors
    plan proche ; au Moyen les LOTS `userData.lot` et pas leurs sources
    `enLot`). `farCity.pret`, `farCity.stats.programmes` (bancs). MICRO-
    OPTIMISATIONS du même jour (monde identique, empreinte vérifiée) : disques
    précalculés de l'occupation des jardins, index par bandes de z de `inRing`
    (greens.js), `edgeDist` (passerelles.js) avec boîtes en cache, grille de
    64 m des tabliers dans le `terrainHeight` des ponts, clés numériques du
    champ urbain, remappage en Int32Array (tiles.js). banc-demarrage.mjs :
    attend la PREMIÈRE IMAGE, temps WebGL BLOQUANT par étape et famille
    (compilation, état des programmes, dessin…), `--propres=N` (temps propre
    par fonction), `--fonction=loop --profondeur=3`. Empreinte du monde :
    `window.__game.lodEntries()` donne les copies de référence de lodInstances
    (somme stable quelle que soit la position du joueur).
    PRÉCHAUFFE PROGRESSIVE (17/12/2026, 1er chrono du téléphone de Polo,
    Adreno 840 : construction 45-50 s, « rendu de préchauffage » 11-17 s,
    shaders 8 s à froid) : `render/prechauffe.js`. Au chargement, seuls les
    objets à portée (`objetsProches`, portée de vue) sont compilés
    (`compilerObjets`) puis UN rendu normal (culling normal) envoie au GPU ce
    qu'on voit. Le reste se prépare EN JOUANT (`createPrechauffeFond`, appelé
    dans la boucle avant `ctx.floorMirror?.render`, 2 s après l'arrivée, ni
    arène ni tournage) : compilation en paquets de 4 ms, puis TRANCHES — enfants
    de la scène du plus proche au plus loin, tout le reste masqué (lumières et
    caméra gardées : les variantes dépendent des lumières), rendus dans UN
    pixel (ciseau 1 × 1) de la cible du vrai rendu (`post.sceneTarget()` :
    la cible HDR au palier Élevé, l'écran sinon), ombres comprises (la carte
    d'ombre est redessinée par l'image normale) ; budget d'octets ajusté pour
    ~6 ms par image. `?prechauffe=complet` = l'ancien préchauffage de tout
    le décor d'un bloc. COMPILATION DANS LA BONNE CIBLE : au palier Élevé la
    scène est rendue dans la cible HDR (sortie linéaire, sans ton) — l'ancien
    `compileAsync(scene, camera)` compilait les variantes de l'ÉCRAN, jamais
    utilisées, et le rendu de préchauffage recompilait tout en synchrone. Le
    chrono affiche « décor préparé en fond ». Sur la machine de dev (rendu
    logiciel, sans `KHR_parallel_shader_compile`), le temps se déplace sans
    baisser : seul le téléphone tranche. Mesuré (Bas) : 141 tranches, 404 Mo,
    1,8 s de JS étalées.
    2e chrono de Polo (Élevé) : jeu fluide 73 → 39 s, construction 45 →
    21 s (le premier relevé tombait sans doute sur un téléphone chaud),
    préchauffage 17 → 6,9 s. WORKER (17/12/2026) : la grille d'occupation
    des jardins (`world/occupation.js`, fonction PURE sans three.js, paquet
    de tableaux à plat `packOccupation`) part dans `occupation.worker.js` dès
    que les rues sont ajustées aux façades (`lancerOccupation`, cityReal.js) —
    bâtiments, rues et largeurs ne bougent plus ensuite — et `buildJardins`
    attend sa promesse (`ctx.occupationPromise`, `ctx.occupationStats`) ;
    repli sur le fil principal sans worker ou avec `?noworker`. Résultat
    IDENTIQUE (`tools/test-occupation.mjs` : ancienne fonction recopiée,
    données inventées + vraie carte) ; un point de rue qui retombe sur les
    mêmes colonnes et rangées que le précédent n'est plus retamponné. Pour un
    autre calcul en worker : entrées figées au moment du lancement, module
    sans three.js ni DOM, test d'identité. Le chrono note aussi ce que le
    rendu de préchauffage ajoute (shaders, géométries, textures, appels :
    `window.__warmStats`), la pire tranche de la préchauffe en fond et les 5
    pires images des 15 premières secondes.
    3e chrono (Élevé, 38,7 s) : rendu de préchauffage 7,5 s pour 2 648
    géométries et 443 textures. Deux causes, corrigées le 17/12/2026 :
    (1) le rendu de préchauffage passait AVANT tout masquage par distance
    (petit décor de culling.js, tuiles, tuiles d'immeubles, instances) —
    ils sont aussi rangés dans `ctx.cullers` et appliqués une fois juste
    avant ; (2) BRUME DU DÉPART au palier Élevé (`viewCap` dans main.js) :
    portée plafonnée à `BRUME_DEPART` 800 m à l'arrivée, levée au rythme de
    la préchauffe en fond (`prechauffeFond.avancement`, part des octets
    passés, du plus proche au plus loin ; ≤ `BRUME_VITESSE` 150 m/s ; levée
    complète au plus tard 45 s après, tout de suite en tournage). Mesuré
    (banc, Bellecour) : 1 678 → 937 géométries avec la brume, ~2 650 avant
    les masquages. `?nobrume` = portée complète d'emblée, `?brume=N` = autre
    départ. `renderer.compile(objet, caméra, scène)` PARCOURT TOUTE LA SCÈNE
    à chaque appel (relevé des lumières) : `compilerLot` (prechauffe.js)
    présente un lot de feuilles comme une scène — 8× moins de temps de JS,
    utilisé par la préchauffe, la préchauffe en fond et celle de la ville
    lointaine (désormais par lots de 80, une tâche chacun : au palier Élevé
    les reflets des fleuves la lançaient d'un bloc juste après l'arrivée).
    `farCity.setEnabled` ne remet plus la photo à zéro si l'état ne change
    pas. Chrono : temps passé onglet caché non compté (signalé), ce que
    chaque image lente a ajouté au GPU (shaders, géométries, textures),
    levée de la brume.
  - DÉMARRAGE SANS GEL (15/12/2026, PC de bureau de Polo sans carte
    graphique : « la page ne répond pas ») : la ville se bâtissait en UN
    bloc de ~38 s (palier Bas, rendu logiciel) — l'onglet était gelé, ce
    n'était pas le palier Bas trop lourd. `buildRealCity`, `buildOsmBuildings`
    et `buildJardins` sont ASYNC : `await pause(texte, %)` entre les étapes
    (`ctx.buildPause`, posé par main.js : met à jour l'écran de chargement et
    rend la main par `yieldTask()` de ui/loading.js — scheduler.yield ou
    MessageChannel, un vrai setTimeout toutes les 200 ms pour que l'écran se
    repeigne), tous les 1 500 immeubles, toutes les 200 rangées de la grille
    des jardins. ORDRE INCHANGÉ (aucun rand() déplacé) : seulement des
    pauses. Ce qui tourne en parallèle (réseau, boucle de rendu) démarre
    APRÈS la construction. Clés numériques au lieu de chaînes dans
    `world/grid.js` et l'index des escaliers (pentes.js), rejet par cercle
    dans la hauteur des tabliers (realBridges.js) : mêmes résultats.
    Préchauffage des shaders par `renderer.compileAsync` ; le rendu de
    préchauffage de TOUTE la ville (`post.render`) n'est fait qu'avec ombres
    ou rendu ciné (5 s de bloc en logiciel pour rien au palier Bas). Rendu
    LOGICIEL détecté (`weakGpu` de quality.js : SwiftShader, llvmpipe,
    « Basic Render Driver ») → palier Bas d'office (Intel intégré : Moyen).
    WebGL refusé : l'écran d'erreur dit d'activer l'accélération matérielle.
    Mesuré (2 cœurs, SwiftShader, palier Bas) : plus longue tâche 38 s →
    2,6 s, monde prêt ~25 à 30 s selon la charge. Banc :
    `node tools/banc-demarrage.mjs --palier=bas --url=http://localhost:5173/`
    (tâches longues, durée de chaque étape d'après `window.__etapes`, profil
    CPU par fonction ; se connecte tout seul). Toute nouvelle étape lourde
    de la construction : une `await pause(…)` devant.
  - CHAMP DE VISION (14/12/2026, demande de Polo) : `player/fov.js` —
    réglage 60 à 120 affiché « comme CoD » (degrés horizontaux rapportés au
    4:3 : 120 = 104,8° vertical ; défaut 91 PC / 98 tactile = 75° / 82°
    verticaux), menu ☰ → Réglages (`#tb-fov`) et menu Commandes N
    (`#fov-r`), `localStorage lyon_fov`, `?fov=N` sans enregistrer. Voiture
    et avion partent de `baseFov()` et y reviennent. ARME ET BRAS au champ
    d'origine : `updateViewmodelFov` (main.js, juste avant post.render) pose
    sur chaque maillage porté par la caméra un crochet onBeforeRender /
    onAfterRender qui écrase sa matrice monde en x, y dans le repère caméra
    par tan(champ/2) / tan(champ d'origine/2), le temps du dessin seulement
    (projection identique, visée et mires au centre). Mesuré (Moyen,
    Bellecour) : 120 = +4 % de draw calls, triangles identiques.
  - PLATEAU DE LA CROIX-ROUSSE (13/12/2026) : la place de la Croix-Rousse
    (style `arbres`, statue de Jacquard en pierre sur piédestal, sculptée,
    regard vers le boulevard) et l'esplanade du Gros Caillou (style `square`,
    bloc de quartzite sculpté à méplats sur socle, au point publié) entrent
    dans `PLACES`. `planPlacesLyon` passe AVANT `buildJardins` et les jardins
    des collines ignorent les places planifiées (`inPlace` dans jardins.js) :
    avant, le plateau était emmuré comme des jardins privés (murs de pierre et
    haies au milieu de la place). POI 🧵 / 🪨 (`EMOJI` de squares.js).
  - PARVIS DE LA PART-DIEU (13/12/2026) : place Charles-Béraudier dans
    `PLACES` (style `mail`, POI 🚉) — c'était une plaine dallée vide.
  - TOURS PRATICABLES (13/12/2026, Polo : « se poser en haut de la tour ») :
    basilique — le fût portait à 42 m, on atterrissait DANS le couronnement ;
    terrasse octogonale à TH + 3,95 (`poly`, sert à se poser) et merlons
    pleins (basilique.js). Tour métallique : plateformes à 30 % et 62 % et
    sommet à 86 % (garde-corps) praticables (squares.js).
  - THÉÂTRE (13/12/2026) : les grands triangles du relief (mailles de 15 m)
    interpolent le cône des gradins et ressortaient en aplat vert sur les
    premiers rangs et l'orchestre. `P.fitMesh` (theatre.js, appelé par
    `buildTerrainMesh` avant les normales) échantillonne chaque triangle de
    l'emprise couverte par la pierre et abaisse ses sommets jusqu'à 25 cm
    sous la surface (rampes non touchées). `P.meshLowered` = triangles repris.
  - ESPLANADE DE FOURVIÈRE (13/12/2026) : `world/esplanade.js`
    `buildEsplanade` (cityReal.js, juste après la basilique) — terrasse
    dallée PLANE au niveau du parvis, du chevet (boîte de la basilique) au
    bord du belvédère (`ctx.belvedere.x`), ±30 m autour de son axe ; mur de
    soutènement, balustrade de pierre (bahut, dés tous les 3 m, balustres
    tournés fusionnés, colliders `seg`), table d'orientation, POI 🔭.
    `ctx.terrainHeight` réécrit dans l'emprise. Avant : pente brune jusqu'au
    vide, sans garde-corps. Le panorama se voit À LA BALUSTRADE (de 20 m en
    arrière, le bord de la terrasse cache la ville, comme en vrai).
  - NAPPE DE LUMIÈRE (13/12/2026) : `world/nappe.js` `buildCityGlow`
    (cityReal.js, après buildLamps) — la nuit, vue d'en haut, la ville
    restait bleu sombre (lampadaires plafonnés à ~4 200, halos de 3 px pâles
    à 1 km). UN nuage de points le long de toutes les rues ≥ 4,5 m (26 m sur
    les grands axes, 34 m ailleurs, en quinconce, à 5,2 m), teintes sodium /
    chaud / LED (hachage de position), ShaderMaterial additif : rien avant
    120 m (les vrais lampadaires y suffisent), taille d'écran ≥ 1,6 px,
    extinction vers 5 km ; invisible de jour, dans l'arène et les poches.
    ~14 600 points, 1 draw call la nuit seulement.
  - CONCORDANCE AVEC LYON (11/12/2026, banc photo depuis la passerelle du
    Palais de Justice et le pont Bonaparte) : PALETTES de façades adoucies
    (`VIEUX_LYON_TINTS`, `PENTES_TINTS`, `PRESQU_ILE_TINTS`) — l'ACES et la
    lumière chaude saturent fort, les ocres/roses sortaient en brique ;
    enduits à la chaux pastel. BOIS DES COLLINES (`buildGreenery`) : arbres
    plantés sur les pentes (index ≥ `nBase`, sol > 4 m) × 1,75 ; ~45 %
    PERSISTANTS (chênes verts, cèdres : `isEver`, hachage de position, aucun
    rand() de plus) dans `everFoliage` / `everBill` (`noSeason`) ; parc du
    Rosaire 700 × K arbres ; ramure plus dense des imposteurs d'hiver ; sol des
    parcs et balmes en sous-bois (litière l'hiver). Ville lointaine (Moyen /
    Bas) : `ctx.farCityExtras` = copies COMPLÈTES des imposteurs (invisibles,
    montrées le temps du 1er passage de la photo, farCity.js) — sinon la
    colline sortait chauve. BASILIQUE : tours à terrasse crénelée (plus de
    cônes), 26 × KH ; clocher de la Vierge dorée relevé (statue vers 54 m).
    TOUR MÉTALLIQUE : fût plein effilé `tourLoin` (fragments jetés à moins de
    170 m) — le treillis disparaissait sous le pixel au-delà. BELVÉDÈRE :
    `ctx.belvedere` (bord est de l'esplanade) — sous lui, la cime des arbres
    reste sous le parapet (le panorama était bouché). CRAYON : `findCrayon`
    (avant buildOsmBuildings) = tour à contour ROND (≥ 30 sommets) la plus
    proche de (845, −181)·K — l'ancien point désignait une autre tour de
    129 m ; ses deux volumes OSM (fût 142 m, carré de 165 m) sont marqués
    `monument`, le repère reprend fût, rayon et pointe jusqu'à 165 m et porte
    la collision. `landmarkFog` : le PIED d'un repère (< 6 m) garde la brume
    de la ville, le gain ne vient qu'en hauteur (70 m) — fini le Crayon
    flottant au-dessus de la brume.
  - ÉGLISES (11/12/2026, demande de Polo : « le rendu le plus joli
    possible ») : `world/basilique.js` `buildBasilique` remplace l'ancienne
    basilique (boîtes séparées, agrandies ×K) — à l'ÉCHELLE RÉELLE en mètres,
    `Kit` de monuments.js (7 draw calls, ~57 k triangles) : 86 × 35 m,
    quatre tours octogonales de 48 m à terrasse crénelée (pilastres
    d'angle, cordons, baies en plein cintre), portique ouest à quatre
    colonnes de granit rose et fronton sculpté (statues `museGeometry(0.1)`),
    loggia des huit anges cariatides (`museGeometry(0.075)`), pignon à oculus,
    flancs à contreforts / verrières (`roundLancet`, doublées côté intérieur
    car le mur est plein) / arcatures aveugles, toit de plomb, abside en
    hémicycle (mosaïque dorée intérieure `shellInward`, matériau `mosaic`)
    couronnée de saint Michel sculpté (`saintMichel`), chapelle au sud et
    clocher de la Vierge dorée (~54 m). Toujours visitable : porte ouverte,
    colonnes de marbre, voûte bleue à médaillons d'or, autel, sanctuaire,
    visite 360°. Repère : u = est, v = sud. `monumentMaterials(ctx)` (cache
    `ctx.__monumentMats`) partage les matériaux ; `paving` = dallage sans
    émissif. MISE EN LUMIÈRE : le matériau `stone` des monuments a un émissif
    chaud lu dans la texture d'appareil, allumé la nuit (`night − 0,2` ×
    0,42) — cathédrale, Saint-Nizier, basilique, Palais de Justice dorés la
    nuit comme en vrai. SAINT-JEAN : ses deux tours de façade sont des
    volumes OSM À PART (hors contour) — retirés et MESURÉS (`towerHalf`) :
    la façade fait ~30 m (`frontHalf`), elle en faisait 44 et mordait sur la
    Manécanterie ; tours proportionnées (`th`), balustrade ajourée,
    contreforts à pinacles et niches vides entre les portails. SAINT-NIZIER :
    deux flèches à lucarnes, la nord en brique rose (`spireTint`), grand
    portail Renaissance en cul-de-four (`niche`). `ctx.monumentFrames`
    (bancs). `Kit.build(mats, nom, fogK)`. ÉGLISES À CLOCHER-PORCHE
    (`porchChurch`, monuments.js) : SAINT-PAUL (clocher-porche gothique à
    flèche d'ardoise de 1875, tour-lanterne romane octogonale à deux étages
    et lanternon), SAINT-GEORGES (néogothique de Bossan, clocher de 67 m,
    entrée sans tour rue Saint-Georges à l'ouest ; abside ronde ET clocher
    sur le chœur au bord du quai Fulchiron, `towerAt: 'chevet'` — confirmé
    par Polo ; flèche gris ardoise), AINAY (clocher-porche
    roman à pyramide et quatre pyramidions, décor de briques, lanterne
    carrée ; emprise presque carrée → axe imposé est-ouest par `frameOf(…,
    [1, 0])`) — points GPS publiés dans `DEFS`. Portails de Saint-Jean et
    Saint-Nizier : vantaux de chêne au lieu d'un vide noir. PARC DU ROSAIRE :
    bord est ramené à −228·K (gare de la ficelle, réservée par `GARE`) — il
    arrivait sur la place Saint-Jean et rasait les maisons de la rue
    Saint-Jean.
  - ESPACES VERTS ET IMMEUBLES MODERNES (11/12/2026, « poursuivre
    l'amélioration de la map » ; banc photo : Tête d'Or, berges, Confluence
    en aplats de béton, centre commercial de la Part-Dieu en toit de tuiles).
    DONNÉES : `tools/fetch-osm.mjs` exporte `greens` [{ k, p, s }] (k : 'g'
    parc / pelouse / jardin, 'w' bois, 'p' terrain de sport — s 'herbe' |
    'sable' | 'dur' —, 'c' cimetière, 'a' jardins ouvriers, 'j' aire de
    jeux), `paths` [{ w, p }] (allées et pistes cyclables dont la moitié des
    points est dans un espace vert) et, par bâtiment, `k` ('c' commerce /
    bureaux / industrie / gare, 'e' équipement), `y` (année), `rf` (toit
    plat déclaré) — champs facultatifs, rescaleOsm les met à l'échelle.
    `world/greens.js` `buildGreens` (cityReal.js, APRÈS planPlacesLyon,
    AVANT buildGreenery) : CARTE D'OCCUPATION DU SOL (canvas 2048, 1024 en
    tactile, R pelouse / G sous-bois / B stabilisé) lue dans le shader du
    terrain en coordonnées monde (patch chaîné à `userData.shaderPatch`,
    aucun triangle), teintes de la saison, grain propre (le grain du sol
    est un dallage) ; ALLÉES en rubans drapés sur le maillage EXACT du sol
    (`meshHeightFn` : triangles du PlaneGeometry, pas la fonction de
    hauteur) ; ARBRES des parcs (1 / 520 m²), bois (1 / 130 m², moitié moins
    sur les collines), cimetières, jardins ouvriers via
    `ctx.extraTreeSpots` (générateur dédié 9093, plafond 4 600 éclairci
    uniformément), jamais sur allées, terrains, rues, tram, places
    habillées, Bellecour, ni devant le belvédère de Fourvière (`inView`).
    `ctx.greensStats`. Mesuré au palier Moyen : Bellecour inchangé (614
    draw calls), Tête d'Or +15 draw calls / +0,2 M triangles.
    IMMEUBLES MODERNES (`modernOf` dans buildOsmBuildings) : année ≥ 1955,
    tour de plus de 45 m, tout immeuble de la Confluence (au sud de
    45,7418 entre les fleuves), grands volumes de la Part-Dieu, et hors du
    centre ancien (Presqu'île au nord de Perrache, Vieux Lyon, collines)
    les `k: 'c'` > 150 m² et `k: 'e'` > 1 500 m². Teintes `MODERN_TINTS`
    (12 % de couleurs vives `MODERN_ACCENTS`, par hachage : aucun rand()),
    toit-terrasse, pas de corniche. Façade : u décalé de 2048 (u ∈ [2000 ;
    4000[ dans render/facade.js) → mur-rideau, bandeaux vitrés ou baies
    dans un bardage à joints, vitrine au rez-de-chaussée, verre à Fresnel
    approché (`facadeGlass` → rugosité 0,1 au palier Élevé), stores, la nuit
    bureaux éclairés par plateaux. TOITS-TERRASSES GRIS (`FLAT_TINTS`) pour
    tout toit plat sans cour (et les modernes à cour) — ils reprenaient la
    teinte des tuiles. Superstructures de toit : écartées si le point tiré
    tombe hors d'une emprise en L (une cage d'escalier flottait au-dessus de
    la rue).
    EMPRISE (11/12/2026) : BBOX de fetch-osm repoussée au nord (45,788) et à
    l'est (4,862) — le parc de la Tête d'Or entre en entier (lac compris).
    Origine inchangée (Bellecour) : positions et tags ne bougent pas ;
    `bound` 3 112 → 3 470 m, 20 207 bâtiments, 5 Mo ; Bellecour au palier
    Moyen 614 → 639 draw calls, rechargement ~33 s en headless.
  - CHEMIN DE FER, AUTOROUTES ET TUNNELS (11/12/2026, « poursuivre
    l'amélioration de la carte ») : fetch-osm exporte `rails` [{ p, b, t,
    y, e }] (railway=rail | light_rail | narrow_gauge ; b pont, t tunnel ou
    couvert, y voie de service, e électrifiée), `platforms` [{ p, l }]
    (quais de gare, l = simple ligne), les autoroutes / voies rapides et
    leurs bretelles (`road.m` = 1, classe 8, bretelles 5,5, sens unique par
    défaut) et marque les TUNNELS routiers (`road.t` = 1) — main.js les
    retire de `data.roads` juste après rescaleOsm : plus jamais de chaussée
    en surface au-dessus des tunnels de la Croix-Rousse ou de Fourvière.
    `world/rail.js` `buildRail` (après le tram) : ballast à traverses (UNE
    texture canvas, crête 3,4 m + talus), rails (champignon + âme), passage
    à niveau en béton là où la voie coupe une rue, tablier au-dessus de
    l'eau (`railProfile` de tram.js, exporté avec `arc` et `chainTracks`),
    caténaire sur les voies électrifiées (mâts en H tous les ~55 m, jamais
    entre deux voies serrées ni sur une rue, `lodInstances` 420 m ; fils en
    UN LineSegments), quais extrudés à 55 cm, TER Régiolis de 3 voitures sur
    les lignes de plus de 900 m (voies de service exclues), arrêt de 45 s
    aux quais, horaire calé sur `Date.now()`, 4 draw calls, le piéton est
    repoussé. `ctx.onTram` = voies du tram ET du train (posé AVANT
    buildGreens : pas d'arbre ni de voiture garée sur les voies). Mesuré au
    palier Moyen : Bellecour 639 → 643 draw calls, triangles inchangés (les
    rails passent par tiles.js ; en `noTile` ils coûtaient 0,35 M partout).
    VOIES SURÉLEVÉES (11/12/2026) : autour de chaque way ferroviaire
    `b` (franchissement), la voie monte à `RAIL_H` 6,5 m, tenue à plat sur
    `FLAT` 230 m puis rampe de ~2 % sur `RAMP` 320 m — champ de distance
    aux ponts (transformée en chanfrein, mailles de 10 m) → `elevAt` /
    `ctx.railElevAt`, `thR` = sol + surélévation pour `railProfile`, quais,
    mâts (sur le remblai, à 2,3 m de l'axe) et trains. Sur une rue :
    VIADUC (tablier de 1,3 m, la rue passe dessous) ; ailleurs REMBLAI à
    murs de pierre de taille (`stoneTexture`, uv en mètres) jusqu'au sol,
    colliders `seg` un tronçon sur 4. `chainTracks` (tram.js) prolonge
    aussi les chaînes par leur DÉBUT (une chaîne commencée au milieu d'une
    ligne n'en couvrait que la moitié, selon l'ordre des ways). Mâts :
    écartés si une AUTRE way passe à moins de 2,3 m. MARQUISES (12/12/2026) : quai de plus de 40 m × 2,5 m → toit
    extrudé à 3,8 m le long de son axe principal (ACP des sommets), poteaux
    tous les 12 m (InstancedMesh, `lodInstances` 350 m, colliders) —
    `rail-marquises` / `rail-poteaux-quais`. FAUSSES MARQUISES (13/12/2026) :
    les toits de quais de la Part-Dieu (6 × 400 m), Perrache, Saint-Paul,
    Jean-Macé… sont des `building` OSM de 15 à 23 m — ils sortaient en murs
    d'immeubles plantés sur les voies, les trains roulaient dedans.
    `markRailCanopies` (rail.js, AVANT buildOsmBuildings) : emprise allongée
    (≥ 80 m, ≤ 32 m, rapport ≥ 5) dont 60 % de l'axe passe au-dessus d'une
    voie → `b.monument` (rand() consommés puis sauté). 13 sur la carte
    (`ctx.railCanopies`) ; les marquises basses des quais OSM restent. Limite : murs intérieurs
    visibles entre voies parallèles écartées. Le nombre de lignes, de trains
    et de mâts VARIE d'une exécution de l'action osm-data à l'autre (données
    Overpass), pas du code : vérifié sur l'ancien fichier. TRAM : les quads de
    `buildTram` regardaient le SOL (plateforme, ornières, rails invisibles
    d'en haut) — sens corrigé, plateforme en double face (flancs du tablier).
  - MURS PEINTS (12/12/2026) : `world/mursPeints.js` — MUR DES CANUTS
    (bd des Canuts / rue Denfert-Rochereau, `MURS`) : trompe-l'œil INVENTÉ
    (pas une copie de l'œuvre) peint dans un canvas 1024 × 768 à graine
    fixe (rues des pentes en perspective, fenêtres de canuts, escalier
    central, habitants), plan taggable + POI 🖼️. Candidats relevés dans
    buildOsmBuildings (`ctx.murTargets` → `ctx.murCands`, façades ≥ 10 m ×
    8 m à moins de 45·K m), choix final `pickWall` APRÈS le bâti : rayon le
    long de la normale des DEUX côtés contre `ctx.wallFlat`, il faut une rue
    à moins de 35 m et 16 m dégagés (le 1er choix donnait sur une cour de
    18 m, invisible de la rue). Pour un nouveau mur : une entrée `MURS` + un
    peintre dans `PAINTERS`. FRESQUE DES LYONNAIS (city.js,
    `makeFresqueTexture`, quai de la Saône) : refaite en 2048 × 1024 (1024 ×
    512 en tactile) à graine fixe 1978 (l'ancienne, 512 × 256, tirait
    Math.random) — 3 étages × 7 fenêtres à balcon, 14 figures lyonnaises
    naïves à attributs (Guignol, Gnafron, Bocuse, frères Lumière,
    Saint-Ex et le Petit Prince, Ampère, Jacquard, la Mère Brazier…, pas de
    portraits), nom en cartouche sous le balcon, boutiques peintes au
    rez-de-chaussée ; plus d'enseigne « MUR DES LYONNAIS » plaquée dessus.
  - QUÊTES À ÉTAPES (12/12/2026, ticket #27) : `server/src/quests.js` —
    table générique `quests` (player_id, quest, step, flags, choice,
    ready_at), chaque passage d'étape par UPDATE conditionnel (… AND step =
    n : pas de saut ni de récompense en double, même en requêtes
    simultanées), `GET /api/quests`, `POST /api/quests/gone { action }`.
    « LE GONE DE TROP » : cards (Monsieur Gaspard, bouquiniste) → half
    fresque|canuts (comparer la carte devant chaque mur, drapeaux 1|2) →
    choose secret|parle (Guignol, +40 XP, `ready_at` = + GONE_DELAY_MIN,
    120 par défaut) → finish (Mère Fanchon au Café des Gones, +80 XP, secret
    → objet `carte-gone`, objet de quête REFUSÉ par /me/inventory).
    `goneContext(player, npc)` ajoute à la consigne de l'IA SEULEMENT ce que
    le PNJ sait à l'étape en cours. Client `world/goneQuest.js` : répliques
    FIXES FR/EN (2 variantes, jamais la même d'affilée — les répliques des
    PNJ ne passent pas par i18n.js), boutons de choix dans le panneau de
    dialogue (`.talk-acts`, talk.js `showBeat`), panneau ouvert même sans IA
    ou pour les moins de 16 ans quand `goneQuest.has(npc)` (saisie masquée),
    repères 🃏 sur la carte, bulle ❗/❔ au-dessus de Guignol. Le gone est
    peint à une fenêtre fixe du Mur des Canuts (`theGone`, mursPeints.js) et
    fait partie des 14 figures de la Fresque. Banc : le harnais fige
    `Date.now()` → recharger l'état (`goneQuest.load()`) après le délai.
  - REGROUPEMENT DU RENDU AU PALIER MOYEN (12/12/2026, PR #28 de Codex,
    relue) : `render/tileBatches.js` `batchCityTiles` — un `BatchedMesh` par
    parent / matériau / ordre / ombres pour les tuiles de ville
    (`userData.cityTile`, `tileOf`) et le petit mobilier `userData.cityPart`
    (bancs, Vélo'v, rayons et cabines de la grande roue, jets des fontaines
    — matrice recopiée à chaque rendu pour `'jet'`) ; les originaux restent
    dans la scène (collisions, raycasts, tags) et sont masqués le temps de
    `scene.onBeforeRender` → `onAfterRender` (visibilité lue à chaque rendu,
    farCity compris). Seulement si la ville est construite en Moyen avec
    `WEBGL_multi_draw` ; hors Moyen, dans l'arène ou `ctx.noBatches` : rendu
    d'origine. Un groupe dont les géométries n'ont pas les mêmes attributs
    ferait planter `addGeometry` : garder des géométries homogènes par
    matériau sous `cityPart`. Mesuré (banc maison, Bellecour) : ~445 → ~370
    draw calls, temps de soumission en baisse ; banc de la PR (vue à 850 m) :
    642 → 403. `tools/test-tile-batches.mjs` (node --test).
    PR #29 (Codex) : groupes séparés par format de géométrie (`layout`),
    un groupe que three refuse est abandonné seul (`try/catch`, rendu
    individuel), tampons GPU libérés au changement de palier (lots en
    quittant Moyen, sources en y revenant). BANC SUR TÉLÉPHONE
    (`?banc=lots`, `bancLots.js`, chargé à la demande) : caméra fixe à
    Bellecour, plein jour, définition / portée / palier figés
    (`state.tournage`, la baisse automatique de palier l'écoute aussi),
    préchauffage des deux modes puis 6 passages de 8 s A B B A A B, passage
    rejoué si l'onglet perd le focus ; temps d'image médian / p95 / p99,
    i/s, appels par image (`state.benchCalls` : renderer.info cumulé et lu
    à chaque image), GPU, `WEBGL_multi_draw`, résolution ; bouton Copier,
    rien n'est envoyé. Appareil sans l'extension ou ville construite hors
    Moyen : message, pas de mesure. Sur rendu logiciel (llvmpipe) les lots
    sont ~7 % PLUS LENTS (393 contre 660 appels) : seul un vrai téléphone
    tranche.
  - CONFLUENCE (13/12/2026, PR #30 de Codex, relue) : `world/confluence.js`
    — `marquerConfluence(data)` (AVANT buildOsmBuildings) repère par points
    GPS les emprises OSM du musée des Confluences, du Cube Orange et du Cube
    Vert (`b.monument` + `b.confluence` : l'immeuble consomme ses `rand()`
    — y compris ceux des édicules de toit, remontés avant la teinte — puis
    est sauté ; `ctx.emprisesConfluence` écarte les arbres), `batirConfluence`
    les rebâtit (`Kit`, nuage inox, cristal, piliers, cubes percés, pontons et
    voiliers de la darse, mise en lumière émissive, POI 🏛️), groupes
    montrés à la ville lointaine (`ctx.groupesConfluence`, farCity.js). Ancien
    musée de secours si l'emprise manque. Tests : `tools/test-confluence.mjs`.
    Preuves : `docs/perf/confluence/` (8 vues jour / nuit, palier Moyen).
    PONTS EN LONG (13/12/2026) : une rue NON taguée pont qui court dans la
    longueur d'un bassin étroit (darse) donnait un tablier de 210 m sur l'eau
    — `spansOf` (realBridges.js) mesure l'eau EN TRAVERS au milieu du tronçon
    et écarte si elle fait moins de la moitié de la traversée (`untagged`).
    Seul ce tronçon tombe sur la carte actuelle (19 ponts gardés).
  - ENTRACTES DE RECHARGEMENT (13/12/2026, PR #33 + #34 de Codex, relues et
    corrigées) : silhouettes des armes retouchées (crosses AK / M4 affinées,
    vraie crosse du pompe, garde-main du FAMAS ; `SIGHTS` revérifiés,
    `tools/test-silhouettes.mjs`, `docs/perf/armes/`). `player/entractes.js`
    + `ui/entractes.js` : avant-bras qui suivent l'arme pendant le
    rechargement (IK pondérée dans arms.js) ; 1 rechargement sur 15 = gag
    propre à l'arme (`gags` : emoji + bandeau en haut d'écran, 17 %) ; 1
    rechargement complet sur 100 = PANNE « ENRAYÉ ! » avec deux choix dès la
    première fois (« Regarder dans le canon » → l'arme se retourne et vient
    devant l'œil, bouche à 13 cm, on se penche dessus en resserrant le champ
    — `CUT` : retournement 0,85 s, BANG à 1,85 s (éclair `bangInFace` face à
    la caméra, détonation, tête rejetée, carton PAN sur fond blanc qui vire
    au noir), mort `ouch` `cause: 'curiosite'` à 2,45 s puis réapparition
    habituelle ; `cutPose` est appliquée APRÈS la pose normale, bouche
    relevée par `muzzleOf` ; banc : `globalThis.__jamNow` force la panne,
    `__jamCutT` fige la coupure, `tools/banc-canon.mjs` ; ou « TAP RACK » → reprise), JAMAIS en match
    ni en voiture (`interludeJam` passé par main.js : `!ctx.inHiFi &&
    !state.driving`). `tools/test-entractes.mjs`, banc `banc-entractes.mjs`.
  - `src/world/rdv.js` : rendez-vous — toucher la carte (M) pose une balise
    vue par tous 90 s (WS `t: 'rdv'`, relayé par le serveur, 1 / 8 s).
  - Définition d'image plafonnée par un budget de pixels (`basePixelRatio`
    dans main.js : 2,1 Mpx tactile, 3,7 Mpx PC), recalculé au redimension-
    nement (Fold plié/déplié).
  - `src/player/` — contrôles FPS + tactile, arme (modèles détaillés dans
    `weaponModels.js`), joueurs distants, voix.
  - `src/games/` — bornes d'arcade : mini-jeux HTML autonomes en iframe
    sandbox (`builtin/`), pont clavier par postMessage (`shell.js`).
  - `src/tags/` — bombe de peinture, décals réseau, éditeur de tags.
  - `src/progress.js` — niveaux (`levelOf`) et définitions des succès.
  - `src/tournage.js` — MODE TOURNAGE (`?tournage`, chargé à la demande) :
    plans de caméra écrits (`PLANS` : durée, temps d'installation, `vue(t)`),
    palier Élevé imposé le temps de la prise, canvas enregistré par
    MediaRecorder (le HUD HTML n'est pas dans l'image), UNE VIDÉO PAR PLAN
    proposée au téléchargement. La pose de caméra s'applique dans
    `freezer.update`. Plans écrits (`jouer(o)`) : défilé de l'arsenal à la
    1re personne, caméra derrière un bot (sens de marche MESURÉ : les
    avatars sont tournés de π), tir au Kar98k à lunette puis balle suivie au
    ralenti jusqu'à la tête et ragdoll (`remotes.fall` + vrai `hit` de 100 ;
    la cible est pilotée par `avantRendu`, la lunette est un maillage porté
    par la caméra car celle du jeu est en HTML). Saynète du tag (`planTag`) :
    tag posé sur une VRAIE façade dégagée près de Bellecour (`ctx.wallFlat` +
    terrain libre devant, palissade en repli), deux ACTEURS = faux joueurs distants
    pilotés par `net.inject` (`pjoin`, `states`, `shot`), rien ne part au
    serveur ; `remotes.keepDown` garde le corps au sol ; le tag est tracé
    À LA BOMBE (`TRAITS` : lettres en traits ronds aux bords vaporeux, peintes
    trait après trait). `?tournage=N` ne
    tourne que le plan N. Définition figée pendant
    la prise (`state.tournage`, `figerDefinition` dans main.js) : un
    changement de taille du canvas en cours d'enregistrement abîme le fichier.
    BOUCLE DE GAMEPLAY (17/12/2026, portfolio de Polo : boucle muette de
    15-20 s) : chaque vidéo a une MARGE de 0,5 s en tête et en queue (image
    tenue, ou mouvement prolongé pour `filmer(…, { prolonger: true })`) pour
    les fondus enchaînés ; panneau du tournage masqué pendant la prise ;
    REPÈRES DE JEU hors de l'image (`userData.repereJeu` : Roi de la colline,
    quenelle, balises de mission et de rendez-vous, bulles des passants et des
    PNJ causeurs, portiques de départ des courses, portail de l'arène ; et tout
    sprite `depthTest: false` = noms flottants), rendus à la fin ; Fête des
    Lumières coupée (`ctx.tournageSansFete`) ; LUMIÈRE ADAPTATIVE du jeu gardée
    (`lumiereDuJeu` → `tournageLumiere` dans main.js ; render/daylight.js était
    coupé par `state.tournage`). Plan 1 refait (aube seulement, phase 0,012 →
    0,038, au-dessus du garde-corps du pont), plan 5 en UNE prise (panoramique
    38° → 31°, plus de zoom à 9° qui grossissait la ville lointaine au pixel),
    plan 12 « À pied, vue de dos : place Bellecour » (ajouté EN DERNIER pour ne
    pas renuméroter) : la VRAIE vue de dos du jeu — `vueDeDos(on)` →
    `tournageDos` force `chase.begin` (player/chase.js) et `selfBody` même sous
    `state.tournage` ; `pose()` ne touche pas la caméra quand `cam.dos`.
    PRISE IMAGE PAR IMAGE (17/12/2026, après les premières captures de Polo
    sur téléphone : 16 à 23 i/s saccadées, neige au sol) : pendant `filmer`,
    HORLOGE VIRTUELLE — `performance.now` et `Date.now` remplacés, le temps
    avance de 1/30 s par image prise (`post.render` enveloppé : l'image est
    lue par `VideoFrame(canvas)` juste après le rendu, jamais plus vite que le
    temps réel, rejouée si l'encodeur a plus de 6 images en attente ; une
    fois toutes les images prises, le temps avance quand même, sinon la prise
    ne finissait pas), encodage H.264 WebCodecs (`encodeurMp4` : High 4.0 →
    Main → Baseline, matériel puis logiciel, 14 Mb/s) rangé en MP4 par
    mp4-muxer : 30 i/s exactes quel que soit l'appareil. Image FIXE 1920 ×
    1080 (`?video=720` : 1280 × 720) par `tailleFixe` (main.js
    `tailleTournage` : pixel ratio 1, aperçu à l'écran sans déformation,
    `onResize` / `applyRenderScale` la respectent). `?direct` ou pas de
    WebCodecs : ancien enregistrement en temps réel (MediaRecorder). MÉTÉO
    imposée `clair` pendant tout le tournage (`setMeteoImposee`, weather.js :
    ni neige au sol, ni brume du jour). Plan 13 « À pied, vue de dos : rue
    Saint-Jean » (tracé OSM `RUE_SAINT_JEAN`, de la Tour Rose vers la place
    Saint-Jean, cap lissé sur ±6 m, 0,8 m à gauche du tracé : la caméra
    d'épaule frôlait la façade de droite). `planDos(o, { chemin, vitesse,
    phase, leve, decal })` sert aux plans 12 et 13.
    ÉTOILES du dôme coupées pendant le tournage (`ctx.tournageSansEtoiles`,
    main.js) : leurs cases de 0,26° faisaient des carrés de 6 px au champ
    serré des paysages en 1080p, encore visibles sur le ciel bleu de l'aube.
    Sur un téléphone, le plan 5 a sorti 5 images isolées barrées d'un grand pan
    NOIR près de la caméra (esplanade de Fourvière, palier Élevé) : non
    reproduit ici, réparé au montage.
    Montage conseillé : 1 → 13 → 5 (7 + 8 + 7 s marges comprises). Banc :
    banc-photos `--query=tournage=N --eval=` d'un script qui clique « Lancer le
    tournage » et enveloppe `post.render` ; au palier Élevé ce banc plante en
    mémoire à Fourvière sur cette machine (forcer `quality.set` à Moyen dans
    le script).
- GUERRE DES QUARTIERS (07/12/2026, demande de Polo) : `shared/quartiers.js`
  (20 quartiers réels — Vieux Lyon, Croix-Rousse, Guillotière… — centres
  GPS, `quartierAt(x, z)` = centre le plus proche SUR SA RIVE ; rives par le
  côté du segment le plus proche des lignes médianes Saône / Rhône relevées
  sur les polygones d'eau, la Saône fait un S à Saint-Paul). Serveur
  `server/src/territory.js` : `players.crew` (choix 1×/semaine, `POST
  /me/crew`), `tags.quartier` / `tags.crew` (rangés à la pose, anciens tags
  rangés au démarrage), poids d'un tag 0,5^(âge / 3 j), plafond 4 par joueur
  et par quartier (le NOMBRE de joueurs compte), natif × 1,5, propriété à
  1,5 point et 10 % d'avance (le tenant garde la main s'il reste dans les
  deux premiers) ; recalcul 3 s après un tag / toutes les 60 s → message
  `qz { o, s, m, k }` (propriétaires, 3 meilleurs scores, membres, Roi de
  Lyon) + `GET /api/quartiers`. Avantages dans un quartier de son crew : XP
  × 1,5 (tags 22 au lieu de 15, éliminations PvP 75), tags défendus à 7
  balles (`tagHitsToBreak`). Rien ne bloque personne. Client
  `world/quartiersWar.js` : bandeau d'entrée de quartier, calques de carte
  (`ctx.mapUnderlays` / `ctx.mapOverlays` dans map.js, bouton 🏴 QUARTIERS),
  panneau (choix du crew, qui tient quoi, classement), menu ☰ → Quartiers.
- RÉSEAU PAR ZONE (07/12/2026) : ws.js `sendStatesByZone` — états à 15 Hz
  pour les joueurs à moins de 220 m, toutes les 2 s au-delà ; tirs relayés
  à 300 m (`broadcastNear`). Une seule ville partagée, plus de diffusion
  n² à pleine cadence. `?ami=` amène toujours à côté de son ami.
- MÉTÉO DU JOUR (07/12/2026) : weather.js `dayWeather(now)` — un temps par
  jour tiré du numéro du jour et de la saison (hiver : neige ~1 jour sur 4,
  pluie, brume, clair ; été : orages), les fenêtres d'averse du cycle de
  40 min allongées / effacées / changées en neige ; `rainAmount` (pluie
  seule : chaussée mouillée, orage) et `snowAmount`. NEIGE AU SOL :
  `snowCover` (monte en ~4 min de chute, fond en ~15 min, intégrée sur les
  40 dernières minutes : la même chez tous) → `setSnowCover` → patch GLOBAL
  du morceau `fog_fragment` (atmosphere.js) : blanchit tout ce qui regarde
  le ciel (normale tirée des dérivées de la position, garde-fou anti-NaN),
  matériaux Lambert / Standard / Phong seulement, rien à moins de 1,6 m de
  l'œil (armes), `defines.NO_SNOW` sur les humains et avatars. Brume du
  jour : brouillard × 1,45 au plus. `?meteo=neige|pluie|orage|brume|clair`
  impose un temps (chute continue).
- CALENDRIER (07/12/2026) : `world/calendar.js` — fêtes selon la vraie date
  (`EVENTS` : id, nom, emoji, début / fin 'MM-JJ', lieu, constructeur),
  posées par cityReal.js (`buildCalendarEvents`), annoncées à l'arrivée
  (« Aujourd'hui à Lyon », `todayLine`, avec la météo). `?fete=<id>` force
  une fête. MARCHÉ DE NOËL place Carnot (20/11 → 27/12, `world/noel.js`) :
  chalets en 4 rangées (1 InstancedMesh, évitent le bâti), sapin, ampoules
  et boules en UN nuage de points additif qui scintille (allumé la nuit),
  vin chaud (E). Vogue des marrons et Fête des Lumières : inscrites, décor
  à bâtir.
- VERSION ANGLAISE (07/12/2026, interface + PNJ d'abord) : le code reste en
  français ; `client/src/i18n.js` réécrit le DOM à la volée (MutationObserver
  sur textes et attributs placeholder / title / aria-label) avec un
  dictionnaire partagé : `GET /api/i18n/en` au démarrage, textes inconnus
  envoyés par lots à `POST /api/i18n/en` (`server/src/i18n.js` : Claude Haiku,
  table `i18n`, traduits UNE fois pour tous ; 40 textes / requête, 30 req /
  min / adresse, `I18N_DAILY_CAP`). Nombres → `{0}`, `{1}` (une entrée pour
  « 3 élim. » et « 12 élim. »). JAMAIS traduits : `[data-noi18n]`, chat,
  champs de saisie, canvas (sauf via `tr(texte)` : bulles des passants, noms
  des lieux de la carte), répliques PNJ et texte du joueur (talk.js), ligne
  d'infos du HUD (pseudo + diagnostic). Langue : `localStorage lyon_lang`,
  sinon `?lang=` (version Steam : langue du système), sinon navigateur
  (fr… → français, tout le reste → anglais). Bascule : bouton 🇬🇧 / 🇫🇷 de
  l'accueil et du menu Commandes (N). PNJ en anglais : `lang: 'en'` →
  consigne de réponse en anglais (missions comprises), pas de voix Piper
  (françaises) : synthèse du navigateur en-GB, micro natif en-US.
  Pré-traduction sur le VPS : `node tools/i18n-warm.mjs` (~1 000 textes
  extraits du client). Règles de traduction dans `SYSTEM` (touches AZERTY →
  QWERTY, noms lyonnais gardés).
- CLIPS (07/12/2026) : `client/src/clips.js` — l'image rendue est encodée en
  continu (WebCodecs H.264, matériel puis logiciel, 1280×720 au palier Élevé
  sinon 960×540, 30 i/s, image clé chaque seconde de jeu) après
  `post.render()` ; morceaux des 62 dernières secondes gardés en mémoire ;
  F8 / menu ☰ → 🎬 : 15 s, 30 s ou 1 min rangés en MP4 par `mp4-muxer` sans
  réencodage, son du bus maître (MediaStreamTrackProcessor → AudioEncoder
  AAC, sinon Opus). Le HUD HTML n'est pas dans l'image. Actif par défaut sur
  PC hors palier Bas (`localStorage lyon_clips`).
- STEAM (desktop/) : `steamworks.js` si `config.json` `steamAppId` > 0 et
  Steam lancé — succès (`lyon:achievement` → `ACH_<ID>` ; progress.js les
  envoie tous au 1er chargement), overlay, Steam Deck (`lyon:steam` → `deck`,
  clavier virtuel Steam à chaque champ de texte, main.js). Liste des succès,
  page magasin en anglais : `desktop/STEAM.md`.
- MODÉRATION (07/12/2026, demande de Polo, pour Steam et le DSA) :
  `server/src/moderation.js` (tables `mod_reports`, `mod_tag_verdicts`,
  `npc_log`, `ip_bans` ; colonnes joueurs `muted_until`, `banned_until`,
  `notag_until`, `sanction_reason`, `age16`, `ip_hash` ; `tags.hidden`).
  TAGS : visibles TOUT DE SUITE (exigence de Polo), puis `checkTagImage`
  (Claude Haiku en vision, `AI_MODEL_MODO`, verdict mis en cache par empreinte
  de l'image) ; refusé → `tagDel` chez tous, dossier automatique `tag-ia`
  (image gardée 30 j pour pouvoir le rétablir), motif envoyé au joueur
  (`modo`), et DESCENTE DE POLICE : `policeRaid` (ws.js) diffuse `police
  { id, p, r }`, tue le joueur 3,8 s après (`death`, « 👮 la police
  municipale »), pas dans l'arène. Client `world/police.js` : voiture
  POLICE + gyrophares (sprites), 2 agents sculptés (marine, MP5) qui arrivent
  DERRIÈRE la cible, sirène deux-tons `audio.siren`, sommation (synthèse
  vocale), caméra retournée de force (`controls.setLook`, `state.policeHold`
  + `overlayOpen`), rafale ; horloge réelle (pas le dt plafonné de la
  boucle) ; humains sculptés : regard −z, bras en joue = armR.rotation.x
  POSITIF. Banc : `MODO_FAKE_REFUSE=1` (serveur) refuse tout tag sans clé
  API ; `globalThis.__policeT` fige la scène, `ctx.police.start(msg)`.
  3 refus en 7 jours → bombe confisquée 24 h. Cadence : 3 s entre deux tags,
  40 / h, 25 tags vivants par joueur (le plus ancien s'efface).
  FILTRE (`blocked`, `filterChat`, `badName`) : texte « compact » (sans
  accents, leet, lettres répétées fusionnées) contre une liste haine / nazisme
  / sexualisation des mineurs (message NON relayé, 3 en 1 h = silence 1 h) ;
  insultes masquées `***`, coordonnées (téléphone, courriel, Snap / Insta /
  Discord…) masquées dans le chat (anti-approche des mineurs) ; pseudos
  refusés à l'inscription. PNJ : entrée bloquée = pas d'appel au modèle,
  sortie filtrée AVANT affichage et voix, missions IA filtrées, journal
  `npc_log` 30 jours ; dialogues IA réservés aux 16 ans et plus (case dans
  le dialogue, `POST /me/age16`, refus serveur 403 sinon ; « Non » =
  répliques fixes, `localStorage lyon_age16`), badge 🤖 IA, ⚑ sous chaque
  réplique. SIGNALER : touche U / menu ☰ (`ui/report.js`) : tag visé
  (`spray.aimedTag`), joueurs à moins de 80 m (chat récent joint au dossier),
  contestation ; `POST /api/report` (12 / h) ; 3 signaleurs distincts →
  tag masqué (`hidden`) / joueur réduit au silence 1 h en attendant.
  ADMIN (touche P) : dossiers ouverts, décisions de l'IA, sanctions (classer,
  supprimer, rétablir, silence, bombe, bannir = compte + adresse IP hachée,
  déconnexion immédiate) ; motif toujours envoyé au joueur (DSA art. 17).
  Lien Pharos dans le panneau Signaler.
- `desktop/` — VERSION STEAM (07/12/2026) : coquille Electron (PAS un
  workspace npm : le `npm install` du VPS ne télécharge pas Electron) qui
  charge le jeu DU VPS (`config.json` `server`, surcharge `--server=` /
  `LYON_SERVER`) avec `?steam=1` — client et serveur restent ceux du web, un
  push en prod met aussi Steam à jour. `preload.js` expose
  `window.lyonDesktop` (quit, toggleFullscreen, retry, info) : bouton
  Quitter de l'accueil (hud.js) et du menu Commandes (bindings.js), textes
  « navigateur » adaptés. Plein écran par défaut (F11 / Alt+Entrée), page
  `pages/hors-ligne.html` si le serveur ne répond pas, permissions (souris,
  micro, plein écran) pour l'origine du jeu seulement. Builds Windows/Linux
  par `.github/workflows/desktop.yml` (artefacts `LyonArcade-win/linux`),
  envoi SteamPipe : `desktop/steam/` ; guide et liste des démarches de Polo :
  `desktop/STEAM.md`. Test local : `electron --no-sandbox . --server=http://localhost:3000`
  (xvfb-run en headless).
- `server/` — Express + ws + better-sqlite3. `env.js` charge `.env` (racine)
  au démarrage. `ai.js` : client Anthropic partagé + bornes (Sonnet).
  `npcTalk.js` : dialogues libres des PNJ (Claude Haiku, personas `patron`,
  `patronne`, `marchand`, `bouquiniste`, `guide`, `guignol`, `conducteur`,
  `supporter` ; missions `npcQuest`/`npcQuestDone`), historique serveur 15 min, quotas
  joueur + `NPC_DAILY_CAP`) → `POST /api/npc/talk`. `tts.js` : voix Piper
  (une voix par persona, `GET /api/tts/:id` seulement pour les répliques
  émises par le serveur, cache WAV dans `server/data/tts-cache`), installé
  en tâche de fond par `tools/install-piper.mjs`. `stt.js` : micro → texte
  (whisper.cpp compilé par `tools/install-whisper.mjs`, `POST /api/stt` en
  WAV 16 kHz mono brut, prompt de vocabulaire lyonnais, une transcription à
  la fois, hallucinations « sous-titres » filtrées). Client : `ui/talk.js`
  (`ctx.talkTo(id, { title, emoji, greet, fallback })` → false si l'IA est
  coupée, le PNJ garde alors ses répliques fixes). Micro : reconnaissance
  NATIVE du navigateur si dispo (webkitSpeechRecognition, texte en direct ;
  🎤 = mode conversation mémorisé : le micro se rouvre quand le PNJ a fini
  de parler), sinon repli whisper (MediaRecorder → OfflineAudioContext
  16 kHz → WAV). Piper démarre dès la réponse produite, sans attendre le
  client. `ws.js` : positions 15 Hz, PvP
  autoritatif (dégâts/kills/regen), chat de proximité. `api.js` : REST
  (register, tags, scores, progression, génération de bornes par IA si
  `ANTHROPIC_API_KEY`).

### Reflets des quais — contrôle du remplissage

Sur les paliers Moyen et Élevé, le tampon des foyers reste intact. Le tampon envoyé au GPU contient seulement les rubans qui passent devant la caméra et rencontrent le masque d’eau. Une estimation de la surface projetée adapte la largeur et le flux. Les deux bornes dans l’attribut `intervalle` découpent les rubans sans déplacer leurs rides. La sélection est recalculée toutes les 250 ms, ou immédiatement si le joueur se déplace de 3 m ou tourne brusquement. Bas et jour gardent les reflets éteints.

Avec la carte complète, `node tools/banc-photos.mjs --reflets --pas-fixe --size=640x360 --frames=8 --palier=moyen --heures=nuit --lieux=pasteur,guillotiere,justice,bonaparte` compare le tampon entier et la sélection. Ne pas imposer 5 855 instances dans le compteur, ce nombre dépend des données. Mesurer à pose fixe et sans autre charge concurrente.

## Règles du projet

- **Perf mobile d'abord** : pas de vraie lumière dynamique ajoutée (utiliser
  des sprites additifs pour les lueurs), matériaux/géométries partagés,
  particules plafonnées, InstancedMesh pour tout ce qui se répète.
- **Monde déterministe** : la ville est générée avec un seed fixe
  (`makeRand`) pour que les tags tombent sur les mêmes murs chez tout le
  monde. Ne pas introduire de `Math.random()` dans le placement du décor
  persistant.
- **Événements partagés sans serveur** : le cycle jour/nuit (10 min) et le
  silure géant (toutes les 4 min) sont calés sur `Date.now()` — même horloge
  pour tous les joueurs, aucun trafic réseau. Réutiliser ce motif.
- Textures canvas couleur : penser `tex.colorSpace = THREE.SRGBColorSpace`.
- Le protocole WS est minimaliste (`t: 's'|'shot'|'hit'|'chat'|…`) : rester
  rétro-compatible, préférer des champs optionnels aux changements de format.
- Identité du jeu : « Lyon délirant en low-poly » — humour lyonnais (gones,
  fenottes, Guignol, quenelle), couleurs néon arcade, easter eggs bienvenus.

### Parc de la Tête d’Or — ville complète

- Emprise du parc via le polygone vert contenant les Grandes Serres. Remplacer les verrières après les tirages de toit. Les autres bâtiments deviennent des pavillons bas. Les anciennes cartes gardent un contour de secours pour le chemin OSM 8134041 et des points intérieurs pour les petites serres.
- Dimensions des serres par `frameOf`, hauteur par `hScale`. Le dégradé émissif utilise les UV des vitres exclusivement. L’île alimente `extraTreeSpots` avant la végétation, le cinquième champ peut imposer un persistant.
- Aucun appel à `playerPos` pendant la construction. Les six barques attendent le premier tick. Vérifier la vraie ville avec `tools/banc-photos.mjs --pas-fixe --serie --lieux=porte,aerien,serre,ile,lac,bellecour,leclerc,recul` et les deux paliers. Le banc sectoriel reste un contrôle complémentaire.
- PARC PAYSAGER (16/12/2026, « quelque chose de joli ») : tout parc OSM `g` de plus de 15 ha (`GRAND_PARC`, greens.js : Tête d'Or et un parc de 15 ha au sud) n'est plus planté au hasard uniforme (pelouse piquetée) mais par `landscapePark` : lisière dense le long du contour (s'efface vers 40 m), bosquets d'un bruit à deux octaves (`parkNoise`, hachage entier), rives du lac plantées avec trouées pour la vue, arbres isolés majestueux (×1,45 à 1,95) dans les prairies, cèdres en groupes (bruit lent ; 5e champ de `extraTreeSpots` = persistant), bois OSM du parc resserrés. Graine dédiée ; la boucle d'origine consomme toujours ses `rnd()` (les autres espaces verts ne bougent pas) ; budget à part (`MAX_PARC` 3 200, hors plafond général). `ctx.parcsPaysagers` (compteurs).
- ÎLES DU LAC : fetch-osm n'exporte que le contour EXTÉRIEUR des plans d'eau — la grande île de la baie nord était de l'eau (ses allées flottaient). `carveLakeIslands` (cityReal.js, juste après `buildWaterMask`, ville complète) la rend à la terre d'après ce qui est posé dessus : espaces verts dans le plan d'eau, allées qui ne touchent aucune rive (une passerelle touche la terre) raboutées et refermées (bouts à moins de 90 m → intérieur rempli), fermeture morphologique, eau enfermée de moins de 2 ha remplie. Plans d'eau de moins de 1,8 km seulement ; l'île du Souvenir (`ileSouvenirXZ`) garde son sol à elle. Mailles peintes en pelouse (`ctx.ilesLac.cells`, greens.js).
- EAU DORMANTE : `stillWaterInfo(mask)` → `mask.still` (composantes d'eau de moins de 1,8 km) et `mask.stillDist`. L'eau reste à `WATER_Y` (reflets des lampadaires, barques) mais la pelouse DESCEND vers elle sur `BANK_W` 16 m jusqu'à une bordure de pierre de 30 cm (`buildQuayEdges` : `still` sur le contour, sans dallage de quai) — avant, quais de 2 m tout autour du lac. Shader de l'eau : canal G de la carte des rives = dormant (`stillW`) → rides rondes et lentes, ni écume de rive ni traîne en aval, rive d'en face boisée reflétée (horizon décalé de 0,07). `polygonOffset` de l'eau (−6 unités) : vu d'avion le lit perçait en bandes.
- PAVILLONS DU PARC (`b.parc`) : pierre, ocre ou brique (`PARC_TINTS`, hachage), fenêtres, toit de tuiles (< 2 600 m²) ou de zinc — c'étaient de longues boîtes d'enduit aveugles.
- PETIT TRAIN DU PARC : rail.js ne surélève plus que les réseaux reliés à un pont (`upWay` : voies bout à bout ou en T à 3 m près ; `thP` pour trains et quais) — le champ de distance aux ponts le montait à 6,5 m sur remblai de pierre au milieu des pelouses.
- PIROGUE MONOXYLE (16/12/2026, souvenir de Polo) : `pirogue()` (teteDor.js) — chêne d'un seul tronc, 11,80 × 0,96 m, bords de 0,64 m, poupe mutilée, IVe-Ve s. (C14) ; trouvée en 1862 à Brégnier-Cordon lors de l'endiguement du Rhône (PAS au fond du lac), exposée sous abri au parc jusqu'en 2011 (musée Escale Haut-Rhône depuis). Coque en couleurs de sommets (`coquePirogue`), abri de zinc, main courante, lutrin à panneau (canvas) + interaction E (`ctx.notify`, la vraie histoire), POI 🛶 `pirogue`. Emplacement cherché sur la berge près du pied du pont de l'île du Souvenir (balayage fixe : `stillDist` 6 à 11 m, hors allées et obstacles), arbres retirés de `extraTreeSpots` sous l'abri. `ctx.pirogue`. Cygnes et pirogue sous `try/catch` : une exception dans `buildRealCity` (async) FIGE le chargement sans message (une variable `T` qui masquait three.js l'a fait). banc-photos affiche désormais les erreurs de la page. Lieux `pirogue`, `pirogue2`.
- CYGNES : `cygnes()` (teteDor.js) — 7 boucles de 14 à 34 m sur l'eau DORMANTE (graine fixe), couples et solitaires, position sur `Date.now()`, sculptés, UN InstancedMesh. `ctx.cygnes` = boucles.
- PÉDALOS ET BARQUES (16/12/2026, demande de Polo) : `world/lacLoisirs.js` `buildLacLoisirs` (appelé par `batirParc` après cygnes et pirogue, dans le même try/catch ; `ctx.erreursDecor` garde les exceptions du décor du parc — sans lui une erreur était muette). EMBARCADÈRE : ponton de bois de 10 m cherché à 25-220 m de la pirogue (berge à 0,6-3 m de l'eau dormante, eau libre 30 m devant et ±10 m : pas dans le chenal sous le pont de l'île), guichet du loueur, praticable (`ctx.terrainHeight` réécrit), POI 🦆 `embarcadere`. Places à quai cherchées là où la coque tient ET peut sortir (`places` : 2,5 m devant, ±20°). FLOTTILLE sur `Date.now()` (9 boucles sur l'eau dormante, hors boucles des cygnes) : pédalos sculptés à TÊTE DE CANARD avec deux promeneurs, barques avec rameur et rames qui battent — InstancedMesh, cachés à plus de 1,1 km. PÉDALO À SOI : E → panneau `.pedalo-choix` (1 Monter / 2 Pourquoi un pédalo à tête de canard ? / Échap ; `state.overlayOpen`, touches captées). Réplique : la PREMIÈRE fois la vraie (OSS 117 : Rio ne répond plus, Hubert Bonisseur de La Bath), ensuite l'adaptation du loueur (`localStorage lyon_pedalo_canard`, choix de Polo ; une 3e variante viendra). À bord : `ctx.moveAxes` (controls.moveAxes : clavier, joystick, manette) → pédaler / tourner, inertie de l'eau, collisions par les coins de la coque contre l'eau libre et le ponton (`libre` : avancer sans tourner, tourner sans avancer, sinon rebond), le regard tourne avec le canard (`ctx.turnLook`), JAMBES QUI PÉDALENT (cuisse / rotule / tibia / chaussure par IK à deux os sur un pédalier qui tourne, `poseJambes`), bras et corps masqués (`ctx.hideSelfBody`, arme rangée par `ctx.rangerArme`) ; E près d'une berge = descendre, le pédalo retourne à quai. Local, rien sur le réseau. `ui.toast(msg, ms)` accepte une durée (répliques 9 s). Bancs : lieux `embarcadere`, `embhaut`, `ponton`, `pedale`, `pedale2` ; `ctx.lacLoisirs.monter()`, `.ride`, `.ouEst(i)`, `.sondes(x, z)`. Mesuré (Bas, lieu `tetedor`) : +5 draw calls, +0,06 M triangles. ÉCUME DU LAC : le canal G (eau dormante) de la carte des rives déborde de 3 mailles sur la terre — sur la marge où le polygone d'eau dépasse le masque, le lac prenait les rides étirées et l'écume des fleuves (liseré blanc le long des berges).
- ÉQUIPEMENT VISIBLE DES AUTRES (16/12/2026, Polo : « que tout le monde voie tout ce qu'on utilise, que ce soit homogène ») : `player/enginCodes.js` (codes réseau) + `world/equipement.js` (modèles des joueurs DISTANTS, posés dans la scène et recalés chaque image sur leur groupe — pas enfants de l'avatar, que `swapIn` remplace). Champs optionnels de `s`, relayés en fin de ligne de `states` (après `ln`) : `eq` bits (1 jetpack en vol → dossard, bonbonnes et flammes sur le dos ; 2 parachute ouvert → la même voile que la sienne, `makeParachuteModel` aussi utilisé par main.js ; 4 pédalo → `state.engin` posé par lacLoisirs.js, cap dans `vry`, avatar assis par le clip `sit` via `group.userData.sit`, arme masquée), `vt` (modèle de la voiture conduite, rang dans `CAR_KINDS` — ne jamais réordonner) et `vc` (teinte, `rig.paint`) : chacun voit la VRAIE voiture (avant : cabriolet à la couleur du joueur). Serveur : `veh` plafonné à 3 (il l'était à 2 : un cycliste passait pour un AVION). Pédalo : la position envoyée est la place de gauche au niveau de la ligne d'eau (`SIEGE_PEDALO`, œil 1,32). Banc : lieux `equip`, `equip2`, `equip3` (faux joueurs par `net.inject`). Pas encore vus des autres : avion radiocommandé.
- IMMEUBLES 1900 D'ANGLE (16/12/2026, photo de Polo à Villeurbanne) : `angleRotonde` (cityReal.js, dans buildOsmBuildings, AUCUN rand()) choisit l'angle de rue d'un immeuble classique (13 à 33 m, ni Vieux Lyon, ni Bellecour, ni moderne, ni parc) : sommet saillant à 60-120° entre deux façades de plus de 7 m, carrefour devant la bissectrice et rue devant chaque façade (`onRoadAt`), ~42 % des angles éligibles par hachage, jamais deux à moins de 45 m (`rotPris`, vidée à chaque construction). ROTONDE : fût de 18 pans (R 2,2 à 3,1 m, centre à 0,9 R en retrait sur la bissectrice : il couvre l'arête et déborde de ~40 cm) ajouté aux MURS de la tuile (même façade : fenêtres, lumières, enduit ; u à partir de 12 288, grille continue sur le tour), qui dépasse la corniche d'un étage (`ROT_TAMBOUR` 3,4 m) ; colliders `seg`, `wallFlat` ; toit mansardé de zinc forcé. `ctx.rotondes` → `world/rotondes.js` `buildRotondes` (après buildFenetres) : corniches moulurées tournées (corniche de l'immeuble + tête du tambour), DÔME À L'IMPÉRIALE en zinc à côtes, lanternon à baies, épi doré (proche < 260 m ; version 10 côtés de 260 à 1 400 m, copie complète dans `ctx.farCityExtras` pour la photo de la ville lointaine), balcons en couronne aux 2e et 5e étages + garde-corps de fer forgé AJOURÉ (canvas, alphaTest). 5 InstancedMesh, `lodInstances`. ~560 rotondes sur la carte. Mesuré (Moyen, lieu `rot3`) : +0,06 M triangles, ~+3 draw calls. Lieux `rot1` à `rot4`. Les lieux `rot2` / `rot3` sont DANS une emprise (bissectrice × 24 m) : la « corniche qui traverse la rue » qu'on y voit est celle de l'immeuble autour de la caméra, vu de l'intérieur — pas un bug.
- AUDIT DES VOIES (16/12/2026, demande de Polo) : sur la carte actuelle, 3,1 % des rails, 0,4 % des rues et 0,04 % du tram passaient DANS des emprises bâties (script : échantillonnage tous les 2 m contre les polygones, trous compris ; la plupart des rues = couloirs piétons intérieurs de centres commerciaux, laissés tels quels). `world/passages.js` `markPassages` (cityReal.js, juste après markRailCanopies, AVANT buildOsmBuildings, aucun rand()) : `b.auvent` = HALLE OUVERTE quand des rails hors tunnel y courent sur la moitié de sa longueur (grand axe), ou une rue piétonne (classe 4,5) sur 60 % d'une emprise de moins de 40 m de large (rue couverte du pôle de la Confluence) ; `b.pilotis` = 4,8 m quand une rue carrossable (≥ 5,5, hors pont / tunnel) y passe sur 6 m d'un tenant. `b.portes` = points où une voie franchit le contour (pas de poteau à moins de 4,2 / 5,5 m). buildOsmBuildings : murs seulement au-dessus de `yMurBas` (bandeau aveugle de 1,2 m sous le toit d'une halle ; étages à fenêtres sur pilotis), colliders aussi, `poteauxEtSousFace` (poteaux tous les 14 / 7 m le long du contour, double face, un collider chacun ; sous-face tournée vers le bas), toit-terrasse métallique gris pour les halles, ni rotonde ni décor de façade. 8 halles et 1 immeuble sur pilotis. Lieux `halle`, `ruecouverte`, `ruecouverte2`, `pilotis`.
- PONTS ROUTIERS SUR LES VOIES (16/12/2026, suite de l'audit des voies) : OSM fait passer 12 rues `bridge` (hors eau) au-dessus du chemin de fer ; le jeu les croisait à niveau ou montait la voie (champ des ponts ferroviaires) PAR-DESSUS la rue. `world/passagesSup.js` `planPassagesSup` (cityReal.js, juste après buildRealBridges, AVANT les immeubles et les rues) : chaîne = rue-pont + rues qui la prolongent (< 45°, jusqu'à 175 m), franchissements des voies → partie ouverte. Pont COURT (≤ `TRENCH_MAX` 40 m de voies) : c'est la VOIE qui descend en tranchée (`ctx.railPointsTranchee`) ; faisceau large (triage de Gerland) : la rue monte sur RAMPES (~5 %, tablier à `CLEAR` 7,7 m, sous-face 6,6, culées, piles hors des voies, garde-corps et murs de rampe en colliders `seg`), la voie y est rabattue au sol (`ctx.railPointsBas`, champ `dL` de rail.js), trottoirs de la rampe ramenés à 2 m, `road.ps` = rue sur la rampe. `world/tranchees.js` : `trenchWeights` = poids le long du RÉSEAU ferré (Dijkstra sur les ways reliées par un nœud commun, Float64 obligatoire : arrondi Float32 + arêtes nulles = boucle sans fin au chargement) depuis chaque pont, 1 jusqu'à 150 m puis remontée sur 360 m, `DEPTH` 7,7 m ; élévation finale `(1 − w) × surélévation − w × DEPTH` (rail.js `elevOf`), sens de la voie passé par `railProfile` (tram.js) : une ligne qui croise par-dessus sans nœud commun n'est pas entraînée. `buildTranchees` (fin de buildRail) : murs de soutènement en pierre de taille (même appareil que les remblais, mur intérieur d'un faisceau retiré), muret + collision au bord, ballast assombri au fond, TABLIER de chaque rue ou tram qui franchit (sous-face, rives, garde-corps ; rue qui LONGE la tranchée : garde-corps côté voies seulement), sol du quartier PERCÉ par un masque (DataTexture 1 m, `discard` dans le shader du terrain, chaîné à `userData.shaderPatch`). ~8 km de voies en tranchée (lignes des 7e / 8e), 77 tabliers, ~35 k triangles + 8 k pour les rampes, 3 draw calls. SOL À DEUX NIVEAUX : `ctx.solY` = hauteur des pieds de celui qui demande `ctx.terrainHeight` (controls.js via main.js : marche, jetpack, chute) ; −1e9 = « au niveau de la rue » (rail.js, rubans des rues hors rampe dans buildOsmRoads) ; absent = objet posé (trafic, passants : tablier). Sous un tablier ou au fond de la tranchée, on garde le bas. `ctx.passageSupAt`, `ctx.pontAuDessus` (pas de passage à niveau dessous), `ctx.railTopAt`, `ctx.tranchees`. Lieux `tranchee`, `trancheefond`, `trancheeair`, `trancheetram`, `trancheebord`, `rampe`, `rampeair`. ÉCHANGEURS (16/12/2026, même module) : une rue-pont CARROSSABLE (≥ 5,5) qui croise d'autres rues hors carrefour (`roadCrossings` : le point ne tombe sur aucun sommet) prend aussi les rampes ; rue du dessous au sol (`road.ps` absent → ruban au niveau naturel ; trafic : `seg.ps` → `ctx.solY` ; passants et Vélo'v : leur hauteur précédente `yPrev`) ; prolongement de la chaîne arrêté avant l'eau et avant un immeuble ; écarté s'il manque 75 m de rampe d'un côté, s'il croise une autre rue-pont (plusieurs niveaux : pas de couches OSM), ou à moins de 80 m d'une tranchée (`ctx.echangeursEcartes` ~20). Retenus : A7 à la Mulatière (deux chaussées), trois sauts-de-mouton du plateau nord (Caluire), + le triage. Petits « bâtiments » (< 400 m²) sous un tablier = piles cartographiées → `b.monument`. Arbres jamais sous un tablier (buildGreenery). Lieux `ech1` à `ech5`. Restent à niveau : Perrache (centre d'échanges), passerelles piétonnes, échangeurs à plusieurs niveaux.
- PERRACHE (16/12/2026, suite des échangeurs) : VOIES COUVERTES — `world/couverts.js` `markCouverts` (main.js, juste après markSousSol, AVANT le retrait des tunnels routiers ; aucun rand()) : fetch-osm range `covered=yes` / `tunnel=building_passage` sous `t` comme un vrai tunnel. Une chaussée ≥ 5,5 m `t` qui TRAVERSE un bâtiment (≥ 70 % du tracé dans UN bâtiment, et ≥ 60 % de son grand axe) perd `t` et reçoit `couv` : l'autoroute passe sous le centre d'échanges (6 voies, elle s'arrêtait net contre ses deux façades) ; passages.js met alors le bâtiment sur PILOTIS ; une voie rapide (`m` ou ≥ 8 m) donne au bâtiment `y` 1976 (moderne). Rails `t` de moins de 400 m à ≥ 90 % sous le bâti (union : la gare est faite de volumes qui se recouvrent) : `couv`, rendus — trou de 110 m sous la halle, les TER traversent. Passerelles `b` ≤ 4,5 m à 80 % dans un bâtiment (galeries de la dalle du CEP) : retirées (posées au sol, elles traversaient l'autoroute). 12 routes, 27 rails, 15 galeries. passages.js compte les rails dans TOUS les bâtiments qui les contiennent (#15 et #16 de la gare se recouvrent : les deux deviennent des halles). VERRIÈRES : `world/halles.js` — la sous-face d'une halle (`b.auvent`) n'est plus un aplat noir mais une verrière (texture canvas : vitrage, petits fers, pannes, fermes tous les 8 m, sur le grand axe), UN maillage `halles-verrieres`, émissif selon le jour (`ctx.updatables`). Pas de marquise de quai sous une halle (rail.js `sousHalle`) ; dessous des marquises jamais tout noir (émissif 0x1a1e22). Fausse marquise étroite (≥ 45 m, ≤ 10 m de large, axe à W/2 + 1,5 m d'une voie) : `markRailCanopies` la repère aussi (#17923, 20 m de haut entre deux voies). REMBLAIS VOISINS (rail.js, pré-passe `profs` + `remGrid`) : deux voies surélevées à 5,4 à 16 m l'une de l'autre laissaient une gorge de pierre de 6 m de fond — chaque côté qui trouve une voisine (`voisine`) comble la moitié de l'écart (gravier au couronnement ; viaduc : sous-face commune ; pont : tablier commun), sans mur dedans, murs de bout (+ collider) quand l'écart s'ouvre ou se ferme. ~58 000 tronçons comblés, coût nul au banc (Bellecour Bas 452 → 450 draw calls). Lieux `perrache1` à `perrache3`, `cep`, `gare` (sous la verrière, à hauteur de quai), `gare2`, `cepair`. `window.__osm` (avec `?debug`) = données OSM après marquage (bancs).
- CENTRE D'ÉCHANGES DE PERRACHE (16/12/2026, « sa vraie silhouette ») : `world/dalle.js` `buildDalles` (cityReal.js, juste après les passages supérieurs, ville complète ; aucun rand()). couverts.js marque `b.dalle` + `b.monument` toute emprise de plus de 8 000 m² sous laquelle passe une voie rapide (`m` ou ≥ 8 m) — le CEP seul aujourd'hui. Rebâti dans le repère du grand axe (u le long, v en travers ; Carnot côté −v) : PILIERS de 90 cm sous la rive tous les 9 m et en grille entre les chaussées (≥ 5,5 m seulement, `laneDist`), DALLE à 7 m (dallage, parapet de 1,1 m, sous-face à poutres et réglettes allumées), PARKING de 4 niveaux de 3,5 m en retrait de 6 m (tranches de 6 m, médiane glissante : les avancées restent en terrasse ; texture de façade 8 × 3,5 m = bandeau de béton banché + plateau sombre, poteau, voitures, néons en émissif), deux TAMBOURS d'hélicoïdes aux bouts (même case montée d'un niveau par tour : bandes en spirale), enseigne PERRACHE sur le toit lue depuis Carnot, ESCALIERS de 40 marches (12 × 5 m) dans les deux avancées côté Carnot, trémie et garde-corps. Nuit : plateaux, plafond et enseigne s'allument. PRATICABLE : `ctx.terrainHeight` rend sol / marche / dalle / toit du parking selon `ctx.solY` (le niveau le plus haut à moins de 1,2 m au-dessus des pieds) ; sans `solY` ou au niveau de la rue : le sol (l'autoroute, les lampadaires et le trafic restent dessous). Colliders `seg` partout (parapet, murs du parking, tambours, limons), boîtes pour les piliers. POI 🅿️ `centre-echanges`, `ctx.dalles`. Lieux `carnot`, `dallehaut`, `escalier`. PASSERELLE VERS LA GARE (`planPasserelle`) : plus court chemin de la rive de la dalle au bord d'une halle (`b.auvent`) qui ne traverse aucun autre immeuble sur 5 m de large (≤ 140 m ; 83 m aujourd'hui) — tablier au niveau de la dalle, garde-corps vitrés, poteaux et auvent de tôle à sous-face claire, parapet de la dalle ouvert devant, tablier prolongé de 8 m sous la verrière ; praticable comme la dalle. buildDalles est appelé APRÈS buildOsmBuildings (les halles doivent être marquées). SOL DES HALLES (halles.js, dans `buildHallesNuit`) : sous une verrière, `ctx.terrainHeight` rend le dessus des quais (`ctx.quaisInfo`, relevés par rail.js) ou le ballast (`ctx.railTopAt` + 0,33) à qui a les pieds à moins de 1,2 m dessous — on traverse de la dalle à la gare à pied. Lieux `passerelle`, `passerelle2`, `passair`. GARE LA NUIT : `buildHallesNuit` (halles.js, juste après buildRail) — sous chaque halle, réglettes suspendues tous les 10 × 7 m (tige jusqu'à la verrière, longueur propre à la halle) et flaques additives sur le sol des voies (`ctx.railTopAt`), 2 InstancedMesh par halle, allumées la nuit.
- GARDE-CORPS DES HALLES (17/12/2026) : `gardeCorps` (halles.js, appelé par `buildHallesNuit(ctx, data)`) — le long de chaque contour de halle, tous les mètres : sol dedans (`solHalle` = ballast ou quai) contre sol dehors (toute la chaîne de `terrainHeight`, pieds à ce niveau : dalle, passerelle, autre halle comptent comme sol). Plus d'un mètre de vide → garde-corps d'acier (lisse à 1,1 m, sous-lisse, plinthe, montants tous les 2 m ; tronçons fusionnés tant que le sol ne change pas), colliders `seg` jusqu'à 2,4 m (on ne le saute pas). Voie qui SORT de la halle (à moins de 1,7 m de l'axe et pas parallèle au bord, `voiesProches`) : brèche fermée par un collider au niveau du quai, deux panneaux « DANGER — ACCÈS INTERDIT » ; voie qui LONGE le bord : le garde-corps reste s'il est à plus de 1,5 m de l'axe. Un maillage par halle (+ un pour les panneaux). `ctx.gardeCorpsHalles` : ~1,9 km, ~120 brèches, ~39 k triangles. Bellecour inchangé. Lieux `gcbord`, `gcbreche`, `gcrue`, `gcair`.
- PÊCHE V2 (17/12/2026, demande de Polo) : `world/fishing.js` `createFishing` (main.js) — on pêche PARTOUT au bord de l'eau (quais, bas-ports, ponts, berges du lac) : UNE interaction posée 4×/s au bord de l'eau vue devant soi (`eauDevant` : regard ± 40°, 1,5 à 10 m ; posée vers l'eau, un banc plus proche garde la main), pieds entre 0,3 et 22 m au-dessus de `WATER_Y`. Canne portée par la CAMÉRA (blank en 3 tronçons qui ploient, moulinet dont la manivelle tourne à chaque tour, main sculptée `handGeometry(1, 'fist')` — exportée par arms.js — et avant-bras), bras du jeu masqués (`ctx.hideSelfBody`), arme rangée. Phases : lancer (armé, fouetté, bouchon en cloche jusqu'au point de chute 5-13 m au-delà du bord, `audio.castWhoosh` / `plouf`) → attente (4-14 s, × 0,65 à la brune, × 0,75 sous la pluie, × 0,85 au lac ; TOUCHES QUI TAQUINENT : E pendant un tremblement = « trop tôt », E sinon = remonter) → touche (le bouchon plonge, `STRIKE` 0,95 s pour ferrer) → COMBAT : E à petits coups (110 ms au plus) = un tour de moulinet ; tension + par tour, − avec le temps, casse à 1 (`audio.lineSnap`) ; RUSHS du poisson (la ligne file, « LAISSE FILER », tourner pendant un rush = tension ×1,7) jusqu'à épuisement (`endu`) ; décroché au-delà de D0 + 20 m ; pris à 1,2 m. Espèces `ESPECES` (taille, K de Fulton → poids, force, forme du modèle, blague) tirées par `tirage(eau, nuit, silureDehors)` : Saône / Rhône (`fleuveAt` de shared/quartiers.js ; barbeau et silure plus au Rhône ; sandre et anguille la nuit ; silure × 7 quand le silure géant est de sortie, `ctx.silure.active`) ou lac (eau dormante `mask.still`) ; ~7 % de trouvailles (`DECHETS` : Vélo'v, trottinette, godasse, bouteille de Beaujolais, caddie). Poisson SCULPTÉ à la prise (`poissonGeo` : sculpt.js, cache par espèce, raies / taches, barbillons, bec du brochet, tête plate du silure) montré 3 s devant soi, puis on relance. HUD `#peche-hud` (état, barre de tension). MOULINET TACTILE : pendant le combat, sur écran tactile, un doigt posé n'importe où hors boutons mouline en traçant des RONDS (changement de cap cumulé du trait, pas de 8 px : ni centre ni taille imposés ; un tiers de rond = un tour, un aller-retour ne compte pas) — touchstart arrêté en capture sur `window` (ni regard ni joystick pour ce doigt), rouet ↻ à droite dont le bouton suit la manivelle ; E marche toujours. `banc-photos.mjs --tactile` émule un écran tactile (`hasTouch`). Carnet `lyon_peche` (prises, records par espèce) ; le plus long poisson → `submitScore('peche', cm)` (concours, MAX) ; succès `peche1` / `silure` (≥ 1 m, progress.js, ACH_PECHE1 / ACH_SILURE à créer dans Steamworks). Les autres voient la canne (`EQ_CANNE` 16, `makeCanneModel` d'equipement.js). Banc : `globalThis.__pecheForce = 'silure'` impose l'espèce ; eval de banc-photos qui lance, attend la touche, ferre et mouline (relevé : brochet 64 cm en ~17 s, silure 136 cm en ~40 s).
- VOYAGER EN TER (17/12/2026) : `world/terRide.js` `buildTerRide` (cityReal.js, juste après buildHallesNuit). rail.js expose `ctx.ter` = { runs, `etat(r, t)` → { s, dirS, stop: { k, left } | null, marks, L }, `carPose(r, s, dirS, i)`, MOD, NMOD, DWELL } (horaire `sch` : `marks`, `stop(tau)`). À quai, UNE interaction suit la porte la plus proche (2,6 m du point à 1,9 m de l'axe, pieds à hauteur de quai) : « E — Monter dans le TER → destination (départ dans N s) » ; assis côté fenêtre face au sens de la marche (`places`), `ctx.rideFollow` (œil 1,2 m) et le regard tourne avec la voiture (`turnLook`) ; au terminus la voiture « se retourne » → place en miroir (`flip`) sans pivoter la vue. HABITACLE (posé sur la voiture le temps du trajet, construit au 1er voyage) : sièges 2 + 2 en vis-à-vis, allège / trumeaux / imposte, portes, porte-bagages, barres, réglettes, vitres, écrans d'about (canvas : destination, départ, prochain arrêt), 5 voyageurs sculptés ; éclairage CUIT dans les couleurs de sommets, `MeshBasicMaterial` (le soleil traversait le toit, le plafond sortait brun). La voiture où l'on est assis n'est PAS dessinée (rail.js : ses volumes pleins — caisse basse jusqu'à 2,07 m, haut de caisse dès 2,8 m — recouvraient l'habitacle). Arrêts : `audio.trainChime` (carillon maison, pas le jingle d'une compagnie) + annonce vocale + toast, départ : `audio.trainDoors`, roulement `audio.railClack` tous les 18 m. Noms : `GARES` (Perrache, Part-Dieu, Jean-Macé, Saint-Paul, Gorge-de-Loup, Vaise à 450 m), sinon `Lyon-<quartier>` ; destination = dernier arrêt du sens dont le nom change, sinon l'autre bout. « E — Descendre » à l'arrêt : quai contre la porte, sinon sol praticable à moins de 1,7 m sous le plancher, sinon le quai le plus proche (≤ 40 m, `quaiVoisin`). QUAIS PRATICABLES partout (wrapper `terrainHeight` de terRide.js, pieds à moins de 1,2 m dessous) : on descend sur un quai de viaduc (Jean-Macé). Réseau : `EQ_ASSIS` (8) + `vry` → l'avatar des autres s'assoit. `ctx.terRide` pendant le trajet (pas de poussée du train). Bancs : lieux `terquai`, `terdedans`, `terroule`, `terroule2` (`terJs` cherche l'arrivée du TER n° 0 à Perrache : l'heure du banc suit la vraie horloge). `ctx.rideFollow` est posé par main.js APRÈS la ville : ne jamais en faire une condition de construction (c'est ce qui désactivait les bancs où s'asseoir de mobilier.js, corrigé).
- VUE À PIED 1re / 3e PERSONNE ET LUMIÈRE ADAPTATIVE (16/12/2026, PR #38 de Codex, relue) : H à pied (hors arène : là H = marquer) ou menu ☰ → Explorer → 📷 Vue à pied. `player/chase.js` : caméra déportée derrière l'épaule droite SEULEMENT le temps du rendu (`chase.begin` avant selfBody / miroir / post.render, `chase.end` dans un `finally` : interactions, tirs et réseau gardent les yeux), recul selon le champ (pieds dans le cadre), rabattue sur les colliders et le sol (`clearFraction`, pas de 14 cm < rayon 21 cm), hystérésis du retour aux yeux ; `canFollow` : jamais dans l'arène (une caméra déportée verrait par-dessus un conteneur), ni en véhicule, vol, parachute, pédalo, killcam, photo, tournage, stand, arme ou bombe en main, radio tenue. `world/selfBody.js` : même avatar que chez les autres, tête et bras rendus en 3e personne, chargé à la demande au palier Bas. `render/daylight.js` : à l'ombre d'un volume (rayon vers le soleil contre les colliders, 7×/s), exposition +18 % et appoint relevé, lumière rasante plus dorée — multiplie les valeurs que `updateEnvironment` repose à chaque image, rien dans l'arène, `?classicLight` coupe. Banc : banc-photos re-rend l'image après la boucle (caméra revenue aux yeux : on voit l'intérieur de la tête) — capturer dans `post.render` de la boucle (eval qui l'enveloppe). Tests : `tools/test-walk-view.mjs`.
- CANOPÉE VUE DE LOIN (tous les arbres de la ville) : `paintCanopy` (greens.js, appelé par buildGreenery) cuit la couverture des houppiers (R feuillus, G persistants, 1 024 px) ; le shader du terrain la peint au sol au-delà de 100 à 190 m (`vFogDepth`), en houppiers ronds — les imposteurs croisés sont invisibles d'en haut et les bois sortaient en aplats de litière. Litière d'hiver éclaircie (0x575238).
- DESTRUCTION — PROTOTYPE (17/12/2026, idée de Polo : un mur au centre de
  l'arène à ouvrir à la roquette / grenade, ou un QG par camp à détruire pour
  prendre le drapeau ; « reconstruire facilement ») : page À PART
  `client/destruction.html` (entrée de build ajoutée dans vite.config.js,
  servie en prod sous /destruction.html ; le jeu n'en charge rien).
  `src/destruction/fracture.js` (PUR, `tools/test-fracture.mjs`) : panneau
  découpé À L'AVANCE en cellules de Voronoï (graines jetées sur une grille,
  plus grosses au pied, graine fixe = même mur chez tous), voisins par arête
  commune ; `sansAppui` = morceaux en place qui ne touchent plus le sol par
  un chemin de morceaux en place. `structure.js` : moteur JOLT (portage
  WebAssembly `jolt-physics`, MIT, `jolt-physics/wasm` + `.wasm?url`, chargé
  à la demande, ~0,9 Mo JS + 2 Mo WASM) ; un corps STATIQUE par morceau
  (`mAllowDynamicOrKinematic`), forme = enveloppe du prisme RÉTRÉCIE de
  1,5 cm dans le plan (des morceaux qui se touchent pile se coinçaient : 10 →
  0,04 m/s), libéré en dynamique par `exploser(p, r, v)` / `balle(p, d)`,
  puis effondrement de tout ce qui n'a plus d'appui (y compris d'un panneau à
  l'autre : boîtes qui se touchent à 3 cm — le toit du QG tient sur ses
  murs). `reconstruire()` : chaque morceau revient en 1 s, du pied vers le
  haut, et redevient statique. Rendu : UN BatchedMesh, atlas peint (bandes :
  intérieur du béton, mur « GONES », QG). Explosion centrée 45 cm DEVANT le
  point d'impact (sinon les morceaux partaient dans le plan du mur). Mesuré
  (rendu logiciel) : 414 morceaux, ~100 ms de préparation, 1,5 à 3 ms de
  physique avec 80 morceaux en mouvement. `window.__banc` (tirer, structure).
  Pas encore dans l'arène : réseau (état des morceaux par manche), bots (A*
  et ligne de tir à travers les trous), collisions du joueur.
  SOLIDITÉ (17/12/2026, retour de Polo : un linteau de 5 m restait droit
  au-dessus d'un trou) : `typerLiens` / `sansAppuiPortee` (fracture.js) —
  être POSÉ sur un morceau qui tient ne coûte rien, tenir par le côté coûte
  un pas ; un morceau tombe si son plus court chemin jusqu'au sol (parcours
  0-1) dépasse `portee` (panneau : 3 pour un mur, 5 pour une dalle posée sur
  ses murs). `structure.instables()` doit valoir 0 au départ.
  CONTENEURS EN TÔLE (`destruction/conteneur.js`, même jour, « que ça les
  enfonce petit à petit, et que la roquette les fasse éclater en banane ») :
  pas de fracture, la tôle est PLASTIQUE — chaque face = plaque ondulée
  maillée à 7,5 cm (`plaque`), sommets déplacés : balle = petite bosse
  cumulée (plafond 55 cm), souffle = la plaque se creuse en s'éloignant de
  l'explosion, roquette = trou déchiré à bord irrégulier (5e et 11e
  harmoniques) dont les pétales s'enfoncent et se retroussent, triangles du
  trou retirés de l'index ; bord soudé au cadre (`soudure`, 22 cm) ; portes
  arrachées en corps Jolt (sorties de 12 cm de la boîte de collision).
  Reconstruire = sommets, index et portes d'origine. IMMEUBLE de deux étages
  (9 × 7 × 6,8 m, plancher posé sur les murs, façade lyonnaise peinte) :
  1 085 morceaux en tout, ~270 ms de préparation en rendu logiciel.
  Atlas 1024 × 2048 (`BANDES` de banc.js), `opts.bandeInt` de
  creerStructure = bande de l'intérieur du béton.
- MODE DÉMOLITION DE L'ARÈNE (17/12/2026, « go » de Polo) : mode `demolition`
  (dans la rotation) = capture du drapeau où chaque drapeau est ENFERMÉ dans
  le QG de béton de son camp (8 × 8 × 3,6 m, toit, autour de x = ±64,5), plus
  un MUR CENTRAL de 3,4 m le long de x = 0 (du socle de Louis XIV à z = ±20,5 ;
  on le contourne par les bouts tant qu'il tient). Bazooka en plus de sa
  classe (`applyLoadout`), pas de caisse du Gros Caillou (elle serait dans
  le mur). Module PUR commun `shared/arena-demo.js` (fracture déplacée dans
  `shared/fracture.js`, le client la réexporte) : `demoPanneaux` → 950
  morceaux numérotés pareil partout, `exploserDemo` (souffle puis appui par
  portée), `rayonDemo`, `boitesDemo`. SERVEUR AUTORITAIRE (arena.js) : toute
  explosion (`explode` : grenades, fûts, mortier, frappes, roquettes ;
  rayon de démolition par arme `DEMO.rayon`) appelle `demoBlast` APRÈS les
  dégâts → message `dmo { p, f (arrachés), c (effondrés), w, by }` ;
  `dmoAll { e }` = morceaux tombés (rattrapage à l'entrée, `e: []` à chaque
  nouvelle manche = reconstruction). Grille des bots : `blocked` = décor
  fixe (`blocked0`) | morceaux en place sous 1,4 m (`dcnt`) ; `clearShot`
  teste aussi le béton ; `drapeauAccessible(t)` (parcours depuis le
  drapeau). Drapeau au repos = `homeOf(t)` (milieu du QG), capture à la base
  (BASES). ROQUETTES : `rkt { a, b }` (monde) envoyé par le client AU DÉPART
  du tir (`onRocketFired` de weapon.js) → serveur (bazooka en main, 1,5 s,
  ≤ 160 m) : relayé aux autres (`rkt` + `in` = durée de vol), explosion
  programmée à l'arrivée (arme 113 🚀, R 3,4, 85 dégâts) et `boom` `k: 'r'`
  aux autres. Bots attaquants (`botDemo`) : tant que le drapeau adverse
  n'est pas atteignable, ils vont en face du QG (`chooseGoal`) et le
  pilonnent au bazooka (pied du mur, ligne dégagée jusqu'à 60 cm du béton),
  puis entrent par la brèche. CLIENT `world/demolition.js` : Jolt et
  destruction/* chargés À LA DEMANDE (import dynamique, ~0,75 Mo gzip WASM
  + 0,14 Mo JS) quand `ctx.inHiFi` et mode demolition ; groupe local de
  l'arène (`ctx.arenaGroup`, Jolt en repère local : ne pas mettre le
  monde physique à 20 km) ; un collider par morceau en place (`demo: i`),
  retiré au `dmo` (`ColliderGrid.remove` en temps constant : rang `__gi`) ;
  `ctx.nadeBoxes` = décor + béton (rebonds des grenades, nades.js) ;
  `structure.tomber(f, c, p, R)` / `cacher(list)` / `toutRemettre()`.
  CONTENEURS : cosmétiques et locaux — une explosion (`boom`, roquette à
  l'arrivée) ou mes balles (`ctx.bulletHooks`) remplacent un conteneur
  posé au sol par sa version en tôle (`ctx.arenaCans` : instance rangée
  sous le sol, teinte), 10 au plus, remis à la manche suivante ; l'API de
  conteneur.js travaille en coordonnées MONDE (portes arrachées converties
  dans le repère de Jolt). Version tôle = MÊME atlas et même couleur
  d'instance que le conteneur remplacé (`creerConteneur(…, { atlas: { map,
  couleur } })` : Lambert, UV recalculés d'après la position de chaque
  sommet dans le conteneur, sens des faces de BoxGeometry), posée à la pose
  EXACTE de l'instance (`ctx.arenaCans.matrice(i)`) : les conteneurs EN
  ÉTAGE (de biais) se cabossent aussi. Bandeau de l'arène : béton restant
  de chaque QG (`ctx.demolition.integrite(t)`) ; `aevt` `breche` quand un
  drapeau devient atteignable (fil + bannière). `audio.rubble`. Bancs : `node --test
  tools/test-demo.mjs tools/test-demolition.mjs` (partie simulée : brèche
  au bazooka, drapeau pris) ; en jeu (ville procédurale, plus légère :
  lyon-osm.json écarté le temps du banc) `hifi.enter('arcade')` puis
  `net.send({ t: 'arenaCfg', mode: 'demolition', go: 1 })`,
  `ctx.onRocketFired([x, y, z], [x, y, z])`, `__game.demolition.etat`.
  RETOURS DE POLO (17/12/2026, tablette) : MUR CENTRAL d'une façade à
  l'autre (z de ±2,97, contre le socle, à ±58,3, 4,8 m de haut : hors
  d'un saut depuis un conteneur ; il coupe les escaliers de z = ±24) — on
  doit le percer pour passer (`aevt` `passage` au premier trou, serveur
  `moitiesReliees`, `trousMur`). Peinture répétée le long du pan (`repU`,
  atlas en RepeatWrapping). Béton : colliders `noClimb` (controls.js : ni
  marche automatique ni escalade — on montait le QG comme un escalier puis on
  tombait dedans par le toit), toit des QG avec ses cases (solide tant qu'il
  tient). A* (`findPath`) : but enfermé → chemin vers la case atteinte la plus
  proche, plus jamais tout droit à travers les murs. Bots attaquants : chacun
  son couloir (`b.lane`), ils pilonnent le mur au bazooka tant qu'aucun trou
  n'est à moins de 14 m de leur couloir, puis le QG. Drapeau : verrou de
  2,5 s après la mort (`flagLockUntil`) — la position du mort restait sur le
  drapeau lâché, il le reprenait et filait marquer. Grenade : rayon de
  démolition 2,3 m. Pas de pièce de brèche de façade à cheval sur x = 0.
  Tactile : bouton 🔁 `#tb-swap` (arme suivante) dès l'arme en main.
  Avatar `female_adult_06` retiré (demande de Polo), remplacé dans `CROWD.f`.
- FAÇADES ABÎMÉES DE L'ARÈNE (17/12/2026, demande de Polo : « des
  démolitions moindres sur les bâtiments autour ») : `world/facadeDegats.js`,
  TOUS les modes de l'arène. Une explosion à moins de ~2 à 3 m d'une façade
  (plans x = ±(W/2 + 5), z = ±(D/2 + 5)) y creuse un CRATÈRE dessiné par le
  shader des façades (`craterPatch`, chaîné APRÈS `facadeShaderPatch` sur le
  `wallMat` d'arena.js, clé 'facade|crat') : enduit arraché à bord cassé,
  briques à nu qui s'assombrissent vers un trou noir, suie autour, braises
  ~4 s (émissif après `lights_fragment_end`). Sur une FENÊTRE (cellule u
  0,24–0,76 / v 0,25–0,91) jamais de briques (Polo) : vitre soufflée =
  profondeur noire + éclats au bord, lumière de la pièce éteinte. Uniformes
  partagés `CRATERES` (12 cratères au plus, en anneau ; position du MAILLAGE
  = repère de l'arène). Éclats d'enduit / brique : UN InstancedMesh de 64,
  chute + rebond. Synchronisé sans message : `boom` (fxbmqkz, délai `in`
  pour m/q), roquettes des autres par `rkt` (à l'arrivée), la mienne par
  `ctx.onRocketFired` (enveloppé APRÈS createDemolition). Effacé à chaque
  manche (`arena` : mode ou passage entracte → jeu) et hors de l'arène.
  Banc : `ctx.facadeDegats.impact(Vector3 locale, 'r')`.
  MURS ÉVENTRÉS (17/12/2026, « go » de Polo) : les GROSSES explosions
  (`KIND` 3e valeur = 1 : roquette, mortier, fût, frappe, singe) percent le
  mur (`cratH` = axe 1 / 2 + 10). Dans le trou, la PIÈCE derrière : rayon de
  vue (direction passée en repère local par `vec4(…, 0) * viewMatrix`)
  lancé dans une boîte de 4 m de fond à l'étage courant (plancher en
  parquet sous les gravats, plafond, mur du fond tapissé avec une porte),
  ampoule au plafond, éclairée surtout par l'émissif (la lumière de la place
  n'entre pas) ; tranche de la dalle du dessus cassée au milieu du trou.
  `cutPatch` (décor cuit d'arena.js, clé 'crat-cut', au-dessus de 2,5 m et à
  moins de 1,2 m du plan) fait disparaître dans le trou bandeaux, corniches
  et lucarnes — même contour (`cratEdge`) — et le tronçon arraché TOMBE
  (bandeaux recalculés d'après `ctx.arenaRuns` : h et teinte `stone` de
  chaque façade). Gros blocs (UN InstancedMesh de 48 cubes étirés) : un
  rebond, puis couchés au pied du mur jusqu'à la manche suivante (sans
  collision). Poussière : UN nuage de 160 points (couleur à 4 composantes),
  le néon de façade voisin saute (`ctx.neonBreakNear`, arenaNeon.js),
  `audio.rubble`. Les petites explosions gardent le cratère et la fenêtre
  noire. Coût : 3 draw calls (éclats, blocs, poussière).
  BRÈCHES PARTAGÉES (17/12/2026, « go » de Polo : couvert et pièces où
  entrer) : `shared/arena-breche.js` (pur, serveur ET client) —
  `brecheDe(x, y, z, genre)`, `DEGATS`, `ARME_BRECHE` (113 r, 104 m, 102 b,
  101 q, 107 k), `gravats(b, graine)` (boîtes alignées sur la façade, jamais
  dans le mur, écartées du passage, empilées jusqu'à ~1,5 m : COUVERT),
  `ouverture(b)` (pièce si le trou touche le trottoir et passe une tête :
  passage ≤ 2,6 m, linteau ≤ 2,45 m), `facadeBoites(brèches)` (murs des
  îlots découpés : pièce de 4,8 × 4 m sous 2,9 m), `pieceLibre` (une pièce
  par endroit). SERVEUR : `explode` → `brecheFacade` (10 par manche, graine
  tirée ici) → message `brk { b }` ; `brkAll { l }` à l'entrée et `l: []` à
  chaque manche (façades réparées) ; `clearShot` teste `brecheBoxes`
  (gravats + murs découpés : les bots ne tirent ni à travers les gravats ni
  dans les pièces), `nadeBoxes` aussi. CLIENT (facadeDegats.js) : les
  GROSSES explosions viennent du serveur (`brk`, plus de `boom` lourd ni de
  `rkt`), les gravats volent du trou à LEUR place (blocs 0..95, jamais
  recyclés) avec colliders, `ctx.rayDebris` (test exact des balles, main.js
  `worldHitDistance`), `ctx.debrisBoxes` (grenades, nades.js `nadeBoites`) ;
  pièce : `ctx.arenaFacadeCols` (arena.js) remplacés par `facadeBoites`,
  façade PERCÉE (`discard` : trou + passage, cratH + 30, `cratG` = largeur /
  linteau), pièce bâtie derrière (murs fusionnés, plafond, parquet, gravats
  et ampoule en couleurs de sommets ; ~5 appels), face intérieure de la
  façade percée pareil (`troucPatch`, repère de la place). Les cratères des
  pièces ne sont jamais recyclés (`garde`, 16 cratères). Ma roquette hors
  démolition (le serveur ne la voit pas) : brèche LOCALE, décor seulement.
  Tests : `node --test tools/test-breche.mjs`. Banc : roquette en démolition
  (`ctx.onRocketFired`), puis marcher dans la pièce (`state.pointerLocked`).
  MIROIR : les sols de l'arène qui lisent le reflet (`mirror.sols`) sont
  masqués pendant sa prise — l'appel liait la cible en lecture et en
  écriture (« Feedback loop », des centaines de fois par seconde aux paliers
  Moyen / Élevé, appels rejetés ; sans effet visible, vus de dessous).
- RENDU DE L'ARÈNE (17/12/2026, capture de Polo sur tablette : « un dôme où
  la lumière ne passe pas », « plus sharp, plus AAA ») : le DÔME = l'extrémité
  OUVERTE d'un cône de faisceau (arenaNeon.js `shaftGeo`) quand on se tient
  dedans — la lumière est calculée le long du rayon de vue sur les faces
  arrière, et par le bout ouvert il n'y en avait pas : cylindres FERMÉS aux
  deux bouts, et la gaussienne s'éteint avant l'enveloppe (1,6 → 1,4 × le
  rayon utile : plus de bord franc). Banc : sortie du shader en aplat
  (`gl_FragColor` remplacé par un test de seuil) pour voir les silhouettes.
  NETTETÉ (post.js `setArena`) : netteté adaptative 1,0 (0,55 ailleurs),
  grain 0,02, franges 0,0014, bloom 0,86 / 0,5 / 0,5 (il était large et
  voilait les arêtes) ; brume `ARENA_FOG` 0,0093 ; DÉFINITION × 1,6 dans
  l'arène au palier Élevé (`arenaDef`, main.js `basePixelRatio` : la
  tablette rendait 2,1 Mpx étirés sur 5,6 ; la résolution dynamique
  redescend seule). PLUIE : traits effacés aux trois quarts dans un cône de
  ~20° autour du regard à moins de ~25 m (alpha par sommet, weather.js) ;
  GOUTTES SUR L'OBJECTIF : près d'une sur deux glisse vite (accélère,
  s'étire, s'amincit), moins au centre de l'écran, réfraction 0,03, quantité
  0,7 dans l'arène (main.js `dropsAmt`).
- CARTE « GOOGLE MAPS » (17/12/2026, Polo : « pas lisible, on ne peut pas
  zoomer ailleurs, noms des rues au centre des rues, recherche, GPS ») :
  `ui/map.js` refaite — plein écran, déplacement au doigt / à la souris
  (Pointer Events), zoom molette centré sous le curseur, pincement, +/−,
  ◎ recentrer ; vue = centre + mètres par pixel. Géométrie `ctx.mapGeo`
  (`ui/mapGeo.js` `packMapGeo`, appelé dans main.js juste après
  buildRealCity : Float32Array à plat — emprises, rues avec classe / voie
  rapide / pont / nom, espaces verts, rails, tram, allées, escaliers, ponts
  nommés, arrêts de tram, zones piétonnes + rectangle de Bellecour). Couche
  fixe dans un canevas à part, refaite quand la vue change (déformée en
  attendant si elle coûte plus de 14 ms) ; repères et joueurs par-dessus.
  EAU = masque du jeu tracé en vecteur (carrés marchants, Path2D en
  coordonnées monde) : la Saône ne s'arrête plus au milieu. Dézoomé (plus de
  2,2 m/px) : image d'ensemble des immeubles (2 048 px) — eau et image sont
  préparées en tâche de fond 30 s après l'arrivée (tranches de 6 ms), sinon
  à la première ouverture. Mesuré (rendu logiciel) : ville entière 3,1 s →
  60 ms ; de près ~10 à 100 ms. NOMS le long des rues (texte tourné, gardé à
  l'endroit, sans chevauchement, 260 px au moins entre deux mêmes noms),
  ponts, montées, arrêts de tram. Les rues OSM du jeu n'avaient PAS de nom :
  fetch-osm exporte maintenant `n` sur les rues (champ facultatif) — en
  attendant la prochaine exécution de l'action osm-data, repli sur les 12
  grandes rues reconnues par streetsigns.js (`road.nomPlaque`). RECHERCHE
  (lieux, quartiers, rues, ponts, montées, arrêts ; un lieu pas encore
  découvert = cercle de 110 m « à peu près », décalé par hachage ; « sarra »,
  « course », « départ » trouvent le VTT). Toucher la carte = sélection
  (lieu découvert ou rue la plus proche) : 🧭 GUIDER (`world/guide.js` +
  `world/guideGraph.js`, PUR : A* sur les tracés — rues hors voies rapides,
  allées, escaliers ; les bouts de réseau isolés raccordés à 15 m ; départ
  et arrivée sur le réseau principal ; colonne dorée sur la destination,
  bandeau `#guide-hud` flèche vers le point 25 m plus loin + distance,
  recalcul à plus de 35 m, arrivée à 18 m) ou 📍 RDV (crew seulement si on en
  a un : `rdv { crew: 1 }` → ws.js ne relaie qu'au même crew, `crewOf`).
  `ctx.myCrew()` (quartiersWar.js). Test : `node --test tools/test-guide.mjs`
  (vraie carte : réseau principal ≥ 95 %, Fourvière → Bellecour par les rues).
  ESCALIERS (pentes.js) : la main courante est coupée aux coudes (> 30°) —
  un tube joignait des points à 3 marches d'écart et traversait la volée en
  diagonale à chaque lacet ; une marche s'arrête aux coudes du tracé (> 25°)
  au lieu de couper l'angle en dalle de biais. fetch-osm exporte aussi les
  sentiers qui touchent un escalier (nœud commun), même hors des parcs : les
  volées des pentes tombaient isolées dans l'herbe (effet après la prochaine
  exécution de osm-data).
- FORÊTS ET SOUS-BOIS (17/12/2026, « les jardins et les forêts », Polo) : vues du jetpack, les balmes ressemblaient à un verger (arbres espacés sur de la terre brune). CARTE DES FORÊTS : `foretMap` (greens.js, cuite par `paintCanopy`, 1 024 px, ~0,3 s) = bois OSM (canal G pur de la carte d'occupation) + parcs boisés (`ctx.parkRects`) + BALMES (pente > ~16 %, au-dessus de 2,5 m), moins bâti et rues (`ctx.occAt`, exposé par jardins.js : 0 libre, 1 bâti, 2 rue), jardins clos et places × 0,35 ; texture `uForet` du shader du sol + `ctx.foretAt(x, z)` (bilinéaire), `ctx.foretStats`. SOL : litière marbrée, tapis de lierre (`uIvy`, plus présent l'hiver), assombri, `landW.y` (photo de sous-bois de matieres.js) ; au loin la canopée peinte devient CONTINUE dans les bois et commence dès 50 m. SOUS-BOIS EN VOLUME : `world/sousbois.js` `createSousBois` (main.js, après l'herbe ; `?nosousbois`) — comme l'herbe : cases de 2,6 m autour de la caméra (Élevé 78 m, Moyen 56, Bas 34), décision par hachage entier mise en cache, 4 InstancedMesh : persistants (houx, laurier, buis… : `bushGeometry` = couronne à cartes de feuilles des arbres d'été réduite), taillis (l'hiver : 3 cartes croisées de la bande « bouquet » de `bareCrownMaterial`, cornouillers un peu rouges ; sinon buissons clairs), fougères aigles (rousses l'hiver), bois mort moussu. Couleurs en valeurs LINÉAIRES (`setHex` les repassait en linéaire : boules noires). Rétrécis au bord du champ ET quand on les traverse (uniforme de caméra partagé `CAM`, sinon des feuilles d'un mètre devant l'œil). Masqués à plus de 45 m du sol, arène, poches. Mesuré : pas à cache chaud 0,1 à 0,7 ms, premier calcul 6 à 10 ms, ~700 instances (Moyen) / ~1 200 (Élevé) en plein bois. JARDINS : arbustes en buissons à cartes (`bushMaterial`, < 90 m) + lobe bosselé `clumpFarGeometry` (90 à 240 m), teintes de saison (lavande argentée hors été, rosiers taillés l'hiver). IMPOSTEURS D'ARBRES : facteur de nuit `uJour` (cityReal.js) — non éclairés, l'exposition du soir les faisait luire vert pâle vus d'avion. Lieux `pentes1`, `pentes2`, `balme`, `balmeair`, `croixair`, `sousbois` ; `stats.json` relève `sousbois`.
- ARBRES RÉELS — LiDAR 2023 (17/12/2026, Polo : « s'approcher de Google Earth, en plus net ») : `tools/lidar/arbres.py` (Python : numpy, scipy, scikit-image, rasterio, pyproj), lancé par `.github/workflows/lidar.yml` (les serveurs de la Métropole ne sont pas joignables d'ici) → branche `lidar-data` (arbres.bin, canopee.png/json, apercu-fourviere.png, stats.json) ; `arbres.bin` est RECOPIÉ dans `client/public/arbres-lidar.bin` (versionné, ~720 Ko). Données : MNS et MNT 2023 de la Métropole de Lyon (COG à 50 cm, résolus par l'API data.gouv.fr, lus PAR PLAGES via /vsicurl/ à 1 m — ~17 s chacun ; ils sont en CC46 = EPSG:3946, PAS en Lambert-93 : la projection est lue dans le fichier). Licence Ouverte 2.0, crédit « Métropole de Lyon — CRAIG » (toast d'arrivée, coin de la carte M). Hauteur de végétation = MNS − MNT, sans les emprises OSM (branche osm-data, dilatées d'1 m) ni les surfaces lisses (rugosité < 25 cm : toits plats) ; cimes = maxima locaux lissés, suppression par rayon 0,16 h + 1 m ; houppiers = bassins versants (watershed) → rayon. L'infrarouge 2023 n'existe qu'en dalles de 5 cm (dossier du CRAIG) : écarté. Résultat : 120 640 arbres (médiane 10,8 m, rayon 3,9 m), 51 s. Format : 'ARB1', uint32 n, n × [int16 x×5, int16 z×5, uint8 h×4, uint8 r×10] en coordonnées JEU (projection de fetch-osm). Client `world/arbresLidar.js` (`chargerArbresLidar`, chargé en parallèle de la carte, `ctx.arbresLidar` le temps de buildRealCity ; `?nolidar` = arbres inventés). `buildGreenery` : teintes TIRÉES D'ABORD pour tous les arbres inventés (2 tirages chacun, même ordre : la séquence `rand` partagée ne bouge pas), puis dans l'emprise du LiDAR les inventés sont retirés SAUF Bellecour et les places habillées (`placePlans`), et les vrais posés (≥ 4 m, hors eau, rues, voies, ficelle, théâtre, escaliers, Confluence, zones réservées sauf parcs, obstacles par leur VRAIE forme `touchesXZ` — la boîte d'un mur de jardin en biais couvrait la balme) : échelle h / 6,5 (`ARBRE_H`), couronne r / 2,2 (`ARBRE_R`) bornée à ×0,65–1,6, tronc en s^0,6 (un platane de 20 m n'a pas un fût de 1,6 m), persistants des collines par le hachage habituel, teinte par hachage de la position. `t.base` / `t.lidar` / `t.sx` / `t.hsl` portés par chaque arbre (plus d'indices `nBase`). ~92 000 posés (`ctx.arbresLidarStats` : motifs de rejet, ms ~450). Photo de la ville lointaine : copies des imposteurs des COLLINES seulement (90 000 voiles à demi transparents flottaient au-dessus de l'horizon). `lodInstances` : au-delà de 4 000 instances, cases de 96 m et `addUpdateRange` (seul le début du tampon repart au GPU). Mesuré (Moyen) : balme 3,09 → 2,25 M triangles, quai Saint-Antoine / Croix-Rousse +0,1 M, appels inchangés ; Élevé balme 4,14 → 3,40 M. `tools/test-arbres-lidar.mjs`. Lieu `bandeair`. Suite possible : vrais toits (« Volumes de toiture 3D 2018 », faîtages) et couleurs des toits depuis l'orthophoto 2023.
- VRAIS TOITS ET HAUTEURS (18/12/2026, suite des arbres LiDAR, « go » de Polo) : « Volumes de toiture 3D 2018 du bâti de la Métropole de Lyon » (WFS `metropole-de-lyon:fpc_fond_plan_communaut.fpctoit_2018`, Licence Ouverte 2.0) — 66 700 empreintes de toit avec hauteur de FAÇADE, hauteur totale, type plan / non plan (la géométrie est en 2D, z = 0, sauf 3 000). `.github/workflows/toits.yml` (aussi relancée après chaque « Données OSM de Lyon ») : `tools/lidar/toits.py` (WFS par pages, emprise du jeu, Lambert-93 → `toits-brut.json.gz`) puis `tools/lidar/toits-jeu.py` → branche `toits-data` (`toits.bin`, recopié dans `client/public/`). Par immeuble OSM : médianes pondérées par l'aire → hauteur de façade réelle, hauteur du toit, plat / en pente. Toits en pente : immeubles mitoyens (≥ 1 m de mur commun, façades à moins de 3,5 m d'écart) réunis en ÎLOTS, SQUELETTE DROIT de l'îlot (`tools/lidar/toits-squelette.cjs`, `straight-skeleton` 1.1 MIT, TypeScript pur — PAS la v3, CGAL) → faîtages le long des rues, croupes aux angles, noues vers les cours, pas de croupe contre un mitoyen ; pente commune à l'îlot (médiane de toit / distance max, bornée 0,35 à 1), pans coupés à toit / pente (terrasson plat) ; îlot en échec = chaque immeuble seul. Format `TOI3` (clé = SOMME des sommets du contour au décimètre + leur nombre : la moyenne tombait sur des demis arrondis différemment par Python et JS, 7 % perdus). Client `world/toitsReels.js` (`chargerToits`, `?notoits`) : `buildOsmBuildings` prend la hauteur réelle (`h`, aucun rand() n'en dépend ; plus de hauteur forcée autour de Bellecour ni de plafond des pavillons du parc quand il y a la donnée) ; `toitReel` pose les pans dans `tile.sp` (atlas tuiles ou zinc, rangs le long de la gouttière) + PIGNONS / marches en mur aveugle (`tile.wp`, u < 0) là où le profil du toit monte au-dessus de la gouttière le long d'un mur ; ni halle, ni rotonde, ni immeuble moderne (toit plat) ; données plates → toit-terrasse. Corniche seule : `addRoof(…, { kind: 'aucun' })`. Souches de cheminée sur le faîtage, édicules posés sur le pan (`hauteurToit`), pas de rooftop bar sur un toit en pente. Praticable : `toitsPraticables` (wrapper de `ctx.terrainHeight` selon `ctx.solY`, cases de 32 m), plateforme à la gouttière sans cour. Pans rangés à plat (`fi` / `fo`). Serveur : `startToitsAutoUpdate` (server/data/toits.bin, prioritaire sur celui du dépôt, route `/toits.bin`), `.bin` compressés (gzip). ~18 900 immeubles, ~12 800 toits en pente, 2,6 Mo (1,9 Mo gzip). Mesuré (Moyen) : triangles +0,02 à +0,05 M, appels inchangés. Tests : `tools/test-toits.mjs`. Lieux `toitsair`, `toitsbas`, `toitsvieux`, `toitpres`. COULEURS (18/12/2026) : `tools/lidar/toits-couleurs.py` (même action, entre deux passages de toits-jeu.py, qui écrit `hauteurs.json` puis lit `couleurs-toits.json`) — orthophoto lue par WMS à 0,8 m en Lambert-93 : BD ORTHO de la GÉOPLATEFORME IGN (`ORTHOIMAGERY.ORTHOPHOTOS`, Licence Ouverte 2.0, 74 s) ; la dalle unique de 44 Go de la Métropole (COG 5 cm CC46, aperçus ×2 à ×2049) prenait 26 min par bande lue par plages et data.grandlyon.com ne répond plus aux machines de GitHub (WFS, WMS, fichiers) : VOLUMES (`toits-brut.json.gz`) et IMAGE (`ortho-08m.jpg` + `.json`) GARDÉS sur la branche `toits-data` et réutilisés (`TOITS_WFS=1` force le WFS). Décalage des toits hauts (photo non « vraie ortho ») : par immeuble, contour posé sur les arêtes de l'image (±6,4 m), lissé en décalage par mètre de hauteur par cases de 250 m (médian 1,2 m). Couleur = `couleur_dominante` : moitié claire des pixels (quantiles 50-95 : les ombres tiraient au mauve), pic de l'histogramme de chroma (lucarnes, cheminées, verrières ne diluent plus la terre cuite), médiane autour du pic. Aperçus de contrôle `apercus-ortho/*.jpg` (contours sur l'image + aplats). Format `TOI4` = TOI3 + 4 octets (drapeau, r, g, b sRGB). Client : `couleurPhoto` (saturation × 1,35, luminosité × 1,04, HSL en sRGB) remplace la teinte inventée de TOUT toit qui a sa couleur (pas les halles) et choisit zinc / tuiles des toits en pente (gris ou bleuté peu saturé = zinc). Crédit : « toits : Métropole de Lyon, couleurs IGN » (arrivée, carte).
- CHAUSSÉES SÉPARÉES, VOITURES SUR LA PENTE (18/12/2026, captures de Polo
  sur tablette, montée de Choulans) : `markDualCarriageways` (roadfit.js,
  appelée par fitRoadsToFacades) — tronçon par tronçon, un sens unique
  (classe ≥ 7, hors tunnel / rampe) dont un AUTRE sens unique de sens
  contraire court à 3–28 m, presque parallèle, sans façade entre les deux
  (`cast`) : `road.dv[i]` = distance signée (> 0 : l'autre à gauche),
  `road.dp[i]` = son indice ; `road.dual` au-delà de 35 % de la longueur
  (~460 rues : quais Gailleton / Charles-de-Gaulle, Leclerc, Stalingrad,
  Choulans, A7…). Une rue `dual` : 2 files (demi-largeur ≤ 3,4 m, plus
  d'élargissement « grand axe » — à 12–18 m les deux chaussées se
  chevauchaient et le trottoir de l'une recouvrait le bitume de l'autre),
  pas de trottoir côté terre-plein, pas de stationnement (`parkingSides` :
  ni `m` ni `dual` ; tronçons `dv` sautés), pas de piétons côté terre-plein
  ni sur les voies rapides (passersby.js). buildOsmRoads : TERRE-PLEIN de
  béton jusqu'à la ligne médiane (milieu entre l'axe et le point le plus
  proche de l'axe d'en face, `nearestOn` : continu d'un tronçon à l'autre) et
  GLISSIÈRE EN BÉTON (profil GBA 0,82 m, posée par la rue d'indice le plus
  petit, collider `seg`) quand l'écart entre bordures fait 0,4 à 7 m et
  pas sur un tram (`makeTramTest(…, 4)`). `ctx.chausseesSeparees` (~1 900
  tronçons, ~10 km de glissière). VOITURES POSÉES SUR LA CHAUSSÉE :
  `world/roadPose.js` `roadPose(H, x, z, cap)` = hauteur (sol + 5 cm +
  surplus de drape du ruban) + tangage + roulis d'après le sol sous les
  quatre roues, quaternion `Euler(tangage, cap, roulis, 'YXZ')` — voitures
  garées (parked.js, au niveau de la rue `solY = −1e9` ; reposées penchées
  là où l'on descend), trafic (traffic.js `place` : lissé, `car.sp` /
  `car.sr`, recalé net après un saut), voiture conduite (driveFx.js,
  `v.slopePitch` / `v.slopeRoll` lus aussi par la vue intérieure
  `carSeatCam` : l'œil suit la caisse). Avant : caisses à plat sur les
  pentes, roues dans le bitume d'un côté et en l'air de l'autre. TRACES DE
  PNEUS : voir `world/tracesPneus.js` (24/12/2026).
  VUE INTÉRIEURE : œil au moins 24 cm au-dessus de la ligne de caisse
  (`carEyeOf`) — dans la sportive (pavillon 1,2 → 1,24 m) il tombait au ras
  de la planche de bord et le capot peint remplissait le bas du pare-brise.
  EN HAUTEUR (plus de 35 m au-dessus du sol : jetpack, avion) : carte
  d'ombre refaite une image sur 4 (main.js `shadowTick`) ; au palier Moyen
  la photo de la ville lointaine passe à 768 px par face en 8 bits sRGB
  (farCity.js, même mémoire qu'avant ; `?loin512` = l'ancienne). Lieux
  `choulans`, `choulansair`, `choulans1`, `burdeau` (rue à 23 %),
  `bellecourpolo`.
- PROFIL RÉEL DES RUES (18/12/2026, Polo : « que ça corresponde plus aux
  vraies routes de Lyon ») : fetch-osm.mjs exporte par rue `ln` (lanes),
  `wd` (width:carriageway / width / est_width, en MÈTRES RÉELS : rescaleOsm
  n'y touche pas) et `pk` (stationnement : 4 + 1 gauche du tracé + 2 droite,
  d'après parking:left|right|both et l'ancien parking:lane:* ; 4 = interdit
  des deux côtés) — ~2 200 rues avec voies, ~260 avec largeur, ~700 avec
  stationnement. roadfit.js (`real`) : demi-chaussée = wd / 2, sinon voies ×
  3 / 3,2 / 3,3 m + files de stationnement connues ou probables (bornée
  entre 2,4 m et × 1,8 la classe) ; plus d'élargissement « grand axe » vers
  les façades, trottoirs jusqu'aux murs jusqu'à 15 m (avant 9) ; chaussées
  séparées : la largeur des voies OSM (une bretelle à 1 voie fait ~5 m).
  parked.js `parkingSides` : côtés de `pk` tant qu'il reste de quoi rouler.
  `world/lanes.js` `laneLayout(road, ri)` = UN profil en travers (files de
  stationnement, voies, lignes) partagé par traffic.js (files suivies) et
  buildOsmRoads (marquage : pointillés entre les files d'un sens unique,
  axe des voies libres — décalé quand un seul côté est stationné —, ligne
  continue au milieu d'un 2 × 2 voies). CLÔTURES DES JARDINS (jardins.js) :
  au bord du VRAI trottoir (`road.sw`), jamais sur une autre rue (grille
  d'occupation = 2) — elles barraient trottoirs et rues voisines (montée
  de Choulans). ÉCUME : la traîne ne se forme qu'EN AVAL d'un obstacle (pile
  de pont), plus le long d'un quai parallèle au courant (darse). fetch-osm :
  une réponse XML d'Overpass est affichée (motif du refus), 4 vagues de plus
  en plus espacées. ATTENTION : le lyon-osm.json de la branche osm-data est à
  l'échelle 0,5 — les clés de toits.bin sont calculées APRÈS rescaleOsm
  (test-toits.mjs le fait aussi) ; après une nouvelle carte, reprendre
  `toits.bin` de la branche toits-data (l'action Toits suit osm-data).
  Lieux `ruesair`, `ruesbas`.
- MONDES HORS DE LYON — CHAMONIX (18/12/2026, demande de Polo : « commencer par Chamonix, au pied du Mont Blanc, avec les vrais reliefs », plus tard ski, snowboard, parapente et un trajet Lyon ↔ Chamonix). `?ville=chamonix` charge un monde de montagne À LA PLACE de Lyon (même client, même serveur). DONNÉES : `tools/fetch-ville.mjs <id>` (table `VILLES` : centre GPS, demi-côté `half` 11,5 km, horizon `far` 45 km, pas 20 / 250 m), lancé par `.github/workflows/villes.yml` → branche `villes-data` (`chamonix.json`, ~14 Mo) ; le serveur la récupère au démarrage puis toutes les 6 h dans `server/data/villes/` (`startVillesAutoUpdate`, osmUpdate.js, `VILLES_AUTO_UPDATE=0` coupe) et la sert sous `/villes/<id>.json` ; le client se rabat sur raw.githubusercontent. En dev : `git fetch origin villes-data && git show FETCH_HEAD:chamonix.json > client/public/villes/chamonix.json` (gitignoré). Relief : RGE ALTI de l'IGN par le WMS de la Géoplateforme côté français (`loadIgn` : 3 × 3 images BIL de 1 280 px, ~6 m/px ; Terrarium lissait les aiguilles de 150 à 230 m), Terrarium en repli (Italie) et pour l'horizon ; grilles Uint16 base64 (`relief` : (h − base) × 10 ; `far` : × 5). OSM en TROIS requêtes Overpass (bâti / réseau / sols et sommets) — le miroir maps.mail.ru répond quand overpass-api.de est saturé et que kumi / private.coffee sont en panne ; ordre de la bbox Overpass = sud, ouest, nord, est (`toLL(x, z)` : z > 0 = sud). JSON : buildings, roads (`s` sentier), rails, aerialways, pistes, water, rivers, land (`k` forest / glacier / rock / scree / scrub / meadow / town), peaks [x, z, alt, nom], places. CLIENT `world/montagne.js` `buildMontagne(ctx, data)` (async, `ctx.buildPause`) : RELIEF en carreaux de 1 km à trois finesses (20 / 40 / 80 m ; 20 m jusqu'à 4,2 km, 40 m jusqu'à 11 km — en 80 m les aiguilles redevenaient des bosses), jupes de 60 m, normales au pas de 20 m ; `ctx.terrainHeight` = MÊME interpolation à deux triangles que les carreaux fins ; horizon = grille lointaine trouée sous le monde fin. SOL peint dans le shader (Lambert patché) : deux canevas d'occupation 2 048 px en coordonnées monde (`flipY = false` : rangée 0 = nord — sinon forêts et glaciers tombaient en miroir nord-sud) — A : forêt / glacier / roche (éboulis à 150), B : pré / bourg (130) + routes (255, les sentiers n'y sont PAS : ils grisaient la neige) / eau ; plus altitude et pente : limite de neige par saison (`SNOW_LINE`, hiver 0 m), neige retenue par les pentes douces seulement (`hold`), roche granite gris des parois, neiges éternelles au-dessus de 3 300 m, forêts presque noires sous un voile de neige, glaciers bleutés à crevasses, chaussées déneigées. CHALETS : empreintes OSM fusionnées par carreau de 1 km (couleurs de sommets : rez de pierre ou d'enduit, étage de bois ; texture canvas de fenêtres à volets, allumées la nuit), toit à deux pans sur le rectangle minimal avec débord (faces orientées depuis le cœur du volume), TOIT PLAT pour les plans en L / U (remplissage < 80 % du rectangle) et les plus de 900 m² — un toit en rectangle couvrait la rue du départ ; murs, auvents et passages (largeur < 3,5 m ou < 16 m²) sautés ; colliders `seg`. ROUTES en rubans drapés tous les 8 m (cachées au-delà de ~1,8 km), Arve et lacs (matériau gris-vert à part, pas celui des fleuves de Lyon), ÉPICÉAS instanciés autour de la caméra (deux finesses sans fonds, cases de 6,5 / 9,5 m, forêts sous 2 150 m, pentes < ~57°, neige sur les branches par `snowPatch`), étiquettes des 16 plus hauts sommets (POI 🏔️). Départ : point de rue le plus proche du centre, regard le long de la rue vers le sud (`ctx.villeSpawn`, aussi à la réapparition). main.js (`VILLE`) : pas de bannière, d'aéroport, de tags partagés (`globalThis.__villeHorsLyon` : spray.js refuse l'enregistrement et ignore les tags reçus), ni Roi de la colline, Grand Prix, course aérienne, parkour, stand de tir, pétanque, bouchon, Vélo'v, VTT de la Sarra (`if (!ctx.ville)`) ; `camera.far` 90 km, dôme de ciel de 70 km, brume d'air pur (`fogDensityFor(60000)`, pas de ville lointaine). RÉSEAU : `net.setWorldOffset(60000)` — positions envoyées décalées de +60 km, retirées à la réception (`states`, `pjoin`, `players`) : les joueurs de Chamonix se voient entre eux, jamais les Lyonnais (ni l'arène à x ≈ 20 000). Reste à faire : tirs (`shot`), rendez-vous, quartiers et tags hors de Lyon. VOYAGE : menu ☰ → Jouer → 🏔️ Chamonix / 🏙️ Retour à Lyon (`#tb-ville`), menu Commandes (N) `#keys-ville` (rechargent la page avec / sans `?ville=`), annonce unique en arrivant à Lyon (`lyon_vu_chamonix`). Mesuré (Moyen) : bourg ~250 appels / 1,2 M triangles, vue aérienne ~285 / 1,8 M ; monde prêt en ~5 s (rendu logiciel). Banc : lieux `chamonix` (départ), `chamair` (la vallée et le massif depuis 420 m), `chammidi` (sommet du Brévent : les aiguilles), `chamhaut`, `chamglacier`, avec `--query=ville=chamonix` ; `hauteur: '+N'` d'un lieu = N m au-dessus du sol.
- CHAMONIX : REMONTÉES, GLISSE, VOYAGE (18/12/2026, suite, « commence 1, 2, puis 3 »). REMONTÉES (`world/remontees.js` `buildRemontees`, appelé à la fin de buildMontagne) : lignes OSM `data.aerialways` (téléphériques, télécabines, télésièges, téléskis ; « service » et `construction` écartés), `KINDS` par genre (hauteur des gares `st` et des pylônes `pyl`, garde au sol `clr`, flèche `sag`, écart des deux voies `off`, vitesse de voyage `v` et d'affichage `vis`, pas des cabines `gap`). Pylône à chaque sommet intermédiaire, câble échantillonné tous les 10 m (corde − flèche, jamais sous relief + `clr`), deux voies décalées (montée à droite) ; câbles en UN LineSegments, pylônes en UN InstancedMesh ; cabines (benne rouge, télécabine, siège) en UN InstancedMesh par genre, sur `Date.now()` : téléphérique en va-et-vient (30 s en gare), les autres en boucle, seulement pour les lignes à moins de 4 km. E à une gare (bas ou haut, `when` : pas déjà à bord) → sa PROPRE cabine le long de la voie (`ctx.rideFollow`, dedans : faces arrière invisibles = on voit dehors, plancher et montants), avancer = ×4, arrivée = à 10-24 m de la gare sur le côté le moins pentu ; EQ_ASSIS pour les autres ; POI 🚡 aux gares basses. `ctx.remontees` { lines, ride, monter(i, dir) }. GLISSE (`world/glisse.js` `buildGlisse`) : JALONS colorés tous les 50 m de part et d'autre des pistes de descente OSM (vert / bleu / rouge / noir / freeride orange, `lodInstances` 500 m) ; leur trace (30 m) est peinte dans le canal R du 2e canevas d'occupation (montagne.js) : pas de forêt ni d'épicéas dessus, neige damée l'hiver. SKI / SNOWBOARD (K : skis → planche → à pied ; bouton 🎿) : physique propre sur `H` (gravité × gradient, carres qui rongent la vitesse latérale — ski 5,2/s, planche 3,6/s —, reculer = chasse-neige, avancer à l'arrêt = pousser, frottement + traînée, 36 m/s au plus), DÉCOLLAGE quand le sol tombe plus vite qu'une chute libre (> 8 m/s), skis / planche visibles sous soi, `audio.skid` selon le dérapage, le regard suit le cap (`ctx.turnLook`, `ctx.lookYaw`), HUD `#glisse-hud` (km/h, altitude, piste « nom » ou hors-piste). Une remontée prise skis aux pieds : la glisse attend et reprend à l'arrivée (`ctx.glisse.reprendre`). PARAPENTE (Y ; bouton 🪂) : il faut une pente qui descend de 6 m sur 40 m devant soi ; 10 m/s, chute 1,15 m/s (accélérateur 13 / 1,7, freins 7,2 / 0,95, virage = chute en plus), ascendance de pente au vent d'ouest et THERMIQUES (cases de 500 m, hachage, le jour), posé au contact du sol ; voile en caissons + suspentes, EQ_PARACHUTE pour les autres ; pas de remontée en vol. Touches : K et Y ne servent ailleurs qu'en arène / voiture. VOYAGE (`world/voyage.js` `createVoyage`, main.js après createGuide, les DEUX villes) : à Lyon, E sur les quais (`ctx.quaisInfo` à moins de 380 m) ou devant Part-Dieu, Perrache, Vaise → écran de trajet (canevas : plans qui défilent, les Alpes grandissent, arrêts réels Ambérieu → Culoz → Aix → Annecy → La Roche → Cluses → Sallanches → Saint-Gervais, ~8 s, « Passer ») puis `?ville=chamonix&arrivee=gare` ; à Chamonix, gare sur la ligne Saint-Gervais–Vallorcine (point (216, 67) recalé sur la voie, quai à 5 m, quai praticable par `ctx.terrainHeight`, Mont-Blanc Express de 3 voitures à quai avec `obb`) → `arrivee=part-dieu`. À l'arrivée : téléporté sur le quai le plus proche de la gare, `arrivee` retiré de l'adresse. Voies ferrées de Chamonix dessinées (ballast + bande des traverses). VISER LE MONT BLANC depuis Lyon (jumelles, épaule ou lunette ; azimut à moins de 2,6°, angle −1° à +7°) : carte `#vise-sommet` « Mont Blanc · 4 807 m · 158 km — visitable… 🎯 En faire ma destination ? » → E (pris en capture) ou toucher : `ctx.guide.go` vers la gare la plus proche. À Chamonix la carte donne nom, altitude et distance du sommet visé (`ctx.montagne.data.peaks`). JUMELLES (Z hors arène et hors voiture, bouton 🔭, stick gauche cliqué) : `camera.zoom` ×8, masque CSS à deux oculaires, `state.lookScale` 1/5 (lu par `addLook` de controls.js), arme rangée. Bancs : lieux `chamtph` (à bord du 2e tronçon de l'Aiguille du Midi), `chamcable`, `chamski`, `chamvol`, `chamgare` (avec `--query=ville=chamonix`), `jumellesmb` (Fourvière, le Mont Blanc ×8), `gareperrache` ; le champ `js` d'un lieu peut maintenant attendre (`await`) et, avec `js`, la caméra peut finir loin du lieu.
- COURSE LYON → MONT BLANC (18/12/2026, demande de Polo : « une route stylisée qui serpente entre les petits monts avant Chamonix, en course, avec un chrono, pas trop longue ») : monde `?ville=route` GÉNÉRÉ, sans fichier — `world/routeAlpesGen.js` (module PUR, testé par `tools/test-route.mjs`) fabrique les données au format de fetch-ville.mjs, déjà décodées (`decodeGrid` de montagne.js accepte une grille `{ n, res, half, h: Float32Array }`), et `buildMontagne` les bâtit comme Chamonix (relief, sol peint, chalets à colliders, épicéas, lac, étiquettes des sommets). Relief : grille de 20 m sur 7 km + horizon 150 m sur 54 km ; vallée de 790 m (départ) à 1 035 m (arrivée), « petits monts » en crêtes fractales, MASSIF DU MONT BLANC stylisé dans l'axe de la vallée à ~14 km de l'arrivée (`SOMMETS` aux altitudes réelles, dôme du Mont Blanc, aiguilles, arêtes `ARETES`). Tracé : points de contrôle dessinés (`CTRL`, ×0,75), Catmull-Rom tous les 2 m, ~4,6 km, pente ≤ ~13 %, rayon ≥ 83 m ; relief ARASÉ sur ±17 m (au moins une diagonale de maille : la chaussée n'est jamais sous le sol interpolé) puis talus ≤ 0,6. Lac au bord de la route (cuvette douce, rives qui rejoignent le relief SANS bord net — une coupure à q = 2,2 faisait une falaise de 100 m), 4 hameaux de chalets (village d'arrivée « Chamonix — les Bossons »), forêts en taches irrégulières, vaches. `world/routeAlpes.js` `buildCourse` : marquage (axe continu dans les virages serrés), balises J6, glissières à l'extérieur des virages / au-dessus des talus / au lac (colliders `seg`), panneaux à chevrons, panneaux d'entrée des hameaux, arches gonflables (départ, 5 portes, arrivée) à banderole SOUS le tube, ligne à damier, église à clocher à bulbe, vaches (obb). Voiture du joueur sur la grille (`takeSharedRig` + `ctx.startDrive`, comme parked.js ; E monter / descendre), panneau « Choisir sa voiture » (`lyon_route_voiture`). CHRONO (`#course-hud`) : part au passage de la ligne en voiture, portes dans l'ordre (à moins de 20 m de l'axe), écarts au record (`lyon_route_mb` : best + splits), arrivée → score `route-mont-blanc` (36 000 − dixièmes, `ctx.submitScore`, jeu ajouté dans server/src/db.js) et choix (`ui/choix.js` `ouvrirChoix`, panneau générique 1/2/3 au style du pédalo) : continuer à Chamonix (`?ville=chamonix&arrivee=route`, apparition au bourg) ou recommencer ; ↩ / Retour arrière = reprendre au départ. Réseau : décalage 120 km (`VILLE_OFFSET`, Chamonix 60 km). LYON : arche bleue sur la grande rue est-ouest la plus à l'est (`departCourse` de voyage.js, POI 🏁 `course-mont-blanc`) → écran de liaison (4 s) → `?ville=route` ; viser le Mont Blanc propose désormais TRAIN (guidage vers la gare) ou ROUTE (guidage vers l'arche, ou départ immédiat) ; bouton ☰ → Jouer → 🏁 Course Mont Blanc et menu N. HORIZON DES MONTAGNES : `montagne-horizon` porte `userData.noTile` (render/tiles.js le découpait en tuiles masquées au-delà de la portée de vue : le lointain disparaissait, Chamonix compris). SKI : on ne traverse plus les chalets (`skiCollide` de glisse.js : disque de 0,45 m contre seg / obb / boîte, glisse le long du mur). Bancs : lieux `routedepart`, `routevoiture` (monte en voiture), `routeair`, `routeairest`, `routelac`, `routevirage`, `routemb` (le Mont Blanc depuis l'arrivée), `routearrivee` avec `--query=ville=route` ; `departest` (l'arche à Lyon). Monde prêt en ~4 s (génération ~1,2 s en rendu logiciel) ; Moyen ~70-105 appels / 0,9-1,9 M triangles, Élevé ~85-135.
- RETOURS DE POLO SUR CHAMONIX (18/12/2026, tablette) : GLISSE v2 (glisse.js) — skis à taille de guêpe, spatule / talon relevés et fixations, snowboard à nez arrondis et fixations à coque haute (`skiGeo`), posés À PLAT SUR LA PENTE et sur le sol local (le corps est 0,3 m derrière l'œil) ; corps immobile (`ctx.selfPose` lu par selfBody.js : cap, ancrage `anchorYaw`, `y`, genoux pliés ; snowboard : corps de biais) — les jambes couraient sur place. SAUT : ESPACE / SAUT (`controls.jumpHeld`, `setJumpHeld` posé par le bouton tactile, `ctx.jumpHeld`) ; maintenu = on se baisse (`M.charge`, 0,7 s) et on saute plus haut (3,6 → 8,4 m/s). EN L'AIR : avant / arrière = frontflip / backflip (6,4 rad/s), côtés = cork (vrille désaxée) — la caméra suit (`rideFollow` peut rendre `pitch`, `yawAdd`, `roll`, lus par controls.js). RÉCEPTION (`reception`) : tours entiers à ±0,75 rad, demi-tours à ±0,7 (un demi-tour de plus = SWITCH), choc perpendiculaire à la pente ≤ 15 m/s, sinon CHUTE (`chute` : 1,7 s sans commandes, glissade freinée, −500 points). Chutes aussi : carre accrochée (> 108 km/h, vitesse latérale > 11 m/s), sapins (`ctx.montagne.arbreProche`, même tirage que la plantation), chalets (perte de vitesse > 11 m/s). 150 km/h au plus (`VMAX` 42), au-delà de ~100 km/h les skis louvoient et la vue vibre. VENT : `audio.wind(k)`. DESCENTES : une descente commence dès qu'on file (> 4 m/s) et finit à l'arrêt (2,5 s), en remontée ou skis retirés ; points = dénivelé × 3 + figures (salto 1 500, demi-vrille 450, combo × 1,4, temps en l'air) + vitesse max × 8 − chutes ; nommée d'après les repères les plus proches au départ et à l'arrivée (sommets ≥ 2 000 m, gares hautes des téléphériques / télécabines, villages : « Descente Mont Blanc → Chamonix-Mont-Blanc »), record par nom (`lyon_descentes`), score `ski-chamonix` (server/src/db.js). HUD `#glisse-figure` (figures, chutes, bilan). SOMMETS (`world/sommets.js`) : au sommet d'un 3 000 nommé, son nom ; au MONT BLANC « Bravo », confettis et point de départ débloqué (`lyon_mb_gravi`, même au jetpack). Bouton ⛰️ (sous 🔭) : points de départ (Chamonix, Aiguille du Midi, Brévent, Flégère, Grands Montets, Mont Blanc) — skis aux pieds : `ctx.glisse.placer`. Étiquette du Mont Blanc dorée et plus grande, noms sans « / Monte Bianco ». JUMELLES : bouton 🔭 à l'écran en montagne. REMONTÉES : ways OSM coupées raboutées, GARES en volume aux deux bouts (`gares-remontees`, colliders `obb`), câbles qui s'effacent avec la distance (petits 260-700 m, téléphériques 1,4-3,2 km). CHALETS ADOSSÉS : avant-toit au moins 2,6 m au-dessus du sol AMONT (la pente recouvrait le toit). SOL DE MONTAGNE : `NO_SNOW` (la neige au sol globale tirait la normale des dérivées et dessinait des rangées de tirets sombres sur les facettes, qui allaient et venaient avec les chutes de neige — les « bandes noires »). Bandeau des quartiers lyonnais coupé hors de Lyon ; ZOMBIES : en montagne seulement dans le bourg de Chamonix (sol « bourg » ± 40 m, pas en altitude), sorties sur les rues (`ctx.streetRoads` posé par montagne.js), jamais sur la route des Alpes. FLASH DU TIR devant la bouche de l'arme en main (`placeFlash` : `muzzleOf` + 11 cm ; position fixe avant). CHARGEMENT « CHAMONIX VIBE » / « ROUTE DES ALPES » (ui/loading.js : Mont Blanc en SVG, skieur et parapente animés, astuces de montagne) ; titre de l'accueil assorti ; après un voyage (`sessionStorage lyon_voyage`, posé par tous les passages d'un monde à l'autre) l'accueil n'est plus redemandé. Écran de trajet : massif du Mont Blanc dessiné entre les plans, ce qui attend à l'arrivée. Bancs : `chamskipose` (planche), `chamsommet`, `chamgares`, `chamtoit1`, `chamtoit2` ; essai scripté d'un saut chargé + backflip (`--eval`, touches Space / KeyS).
- CHAMONIX : LUMIÈRE, NEIGE ET AMBIANCE (18/12/2026, Polo : « un rendu toujours plus cool, le jeu où l'on se dise : mais quoi, on a ça »). LUMIÈRE DU MASSIF (`world/montLumiere.js` `createLumiere`) : UNE texture RGBA en coordonnées monde (576 px, 384 au palier Bas ; rangée 0 = nord) — R = OMBRE PORTÉE DU RELIEF pour la direction de l'astre du moment (marche de rayon dans la grille des altitudes, pénombre, 12 km au plus ; refaite par tranches de 2,5 ms par image dès que le soleil a tourné de ~0,6°, publiée d'un coup ; tout de suite si l'heure saute), G = OCCLUSION DU CIEL fixe (8 directions). `LUM_PARS` / `LUM_LIGHTS` : lue par le sol, les chalets, les épicéas et les routes (`snowPatch(mat, snow, lum, { planks })` pose `vMW` monde, instances comprises) ; le direct est × R, l'indirect × G après `<lights_fragment_end>`. La carte d'ombre du jeu ne porte qu'à ~60 m : sans elle l'ubac restait éclairé comme l'adret. SOL (montagne.js) : `uCamW` (cameraPosition vaut 0 sur les Lambert), `uDayK`, `uGlowK` ; forêt lointaine verte à cimes poudrées (`canopy`, effacée à moins de 250 m où poussent les vrais épicéas) ; NEIGE DE PRÈS : normale perturbée par `mSurf` (sastrugi étirés, effacés au-delà de 90 m), VELOURS CÔTELÉ des pistes damées (stries de 30 cm dans la ligne de pente ramenée à 4 directions, < 38 m), cristaux qui scintillent (cases de ~3 pixels en puissances de 2, selon l'angle de vue, au soleil seulement), ALPENGLOW (hautes neiges rosies quand le soleil est bas, `glow`). BOURG : de près la carte ne peint plus la chaussée (11 m par pixel : tout le centre était gris) — neige tassée + rubans 3D à accotements enneigés (`BANK`, dégradé enrobé mouillé → neige) ; la route des Alpes garde sa chaussée peinte (clé de programme par monde). CHALETS : socle de pierre aveugle quand le terrain plonge (`base` : les étages partent du haut — gare du Brévent), bardage de planches dans le shader (bois reconnu à sa couleur de sommet), NEIGE EN ÉPAISSEUR sur les toits à deux pans l'hiver (couche de 32 à 54 cm + rives), BALCON de bois sous le pignon aval des chalets à étage de bois. GUIRLANDES (`world/guirlandes.js`, hiver) : chaînettes de 15 ampoules en travers des rues du bourg (les 900 plus proches du centre), UN nuage de points additifs, allumées à la tombée du jour. GLISSE (`world/neigeFx.js`, `ctx.glisse.fx`) : gerbes de poudreuse (320 points animés dans le shader : dérapage, chasse-neige, réception) et TRACES dans la neige (anneau de 900 tronçons, élargies en dérapage, coupées en l'air et aux téléportations) — 2 draw calls, locales. Mesuré (Moyen) : bourg 279 appels / 1,92 M triangles (276 / 1,79 avant), vue aérienne 298 / 2,46 M (297 / 2,35). Bancs : lieux `chamsoir`, `chamaube`, `chamnuit` (heure imposée par `globalThis.__forcePhase`, à passer en dernier), `chamvallee`, `chamfx` (skieur fictif en S : traces + gerbes, `--frames=3`), `chamcarve`, `chamtraces`.
- CHAMONIX : LE BOURG LA NUIT (18/12/2026, suite) : LAMPADAIRES (`world/lampesBourg.js` `buildLampesBourg`, appelé par buildMontagne hors route des Alpes) — le long des rues du bourg (≥ 4,5 m, hors sentiers / tunnels / ponts, sol « bourg »), tous les ~34 m en quinconce, les 1 500 plus proches du centre : candélabre à crosse (UN InstancedMesh, `lodInstances` 240 m), flaque chaude additive sur la neige (220 m), halo de la lanterne en UN nuage de points visible jusqu'à ~5 km (la vallée s'allume vue d'en haut) ; `ctx.lampesBourg`. La fusion maison `mat()` passe d'abord chaque géométrie en non indexée (sinon dépassement de tampon : le module échouait en silence dans son try/catch). FENÊTRES : ~55 % allumées, tirées par fenêtre (`floor(vMapUv)`), teinte chaude variée — elles l'étaient toutes à l'identique. TOITS PLATS : couche de neige de 38 cm avec ses rives l'hiver. GUIRLANDES : aussi dans les rues piétonnes (classe ≥ 3). Mesuré (Moyen) : bourg 287 appels / 1,93 M triangles.
- CHAMONIX : IMMEUBLES DU BOURG (18/12/2026, suite) : `hotel` (montagne.js) = sol « bourg », au moins 8 m, et soit grand volume à toit plat (plan en L / U ou plus de 900 m², ≥ 9 m), soit emprise de plus de 220 m² à moins de 900 m du centre. Leur rez-de-chaussée (2,8 m, u décalé de 1 000 cellules, v ∈ ]0 ; 1[) est DESSINÉ PAR LE SHADER des chalets (`snowPatch` avec `planks`) : piédroits, soubassement, vitrine à montants qui reflète le ciel, store rayé de couleur tirée par travée ; la nuit la vitrine éclaire (`mShop`, ~1 sur 5 fermée, plus clair vers le plafond). Grands volumes à toit plat : dernier étage en ardoise (`comble`). ENDUITS : 7 teintes tirées par immeuble (`PLASTERS` : crèmes, ocre pâle, saumon, gris bleuté) — tout le bourg était du même blanc cassé. PALIER ÉLEVÉ : `snowPatch` pose aussi `userData.shaderPatch` / `shaderPatchKey` — enhance.js remplace le Lambert texturé des chalets par une copie PBR et ne reprend que lui : au palier Élevé les chalets n'avaient ni neige sur les toits, ni ombres des versants, ni bardage (c'était déjà le cas de la neige des toits avant le 18/12). Reste : au palier Élevé le relief tiré de la texture de fenêtre gaufre un peu les vitrines. Aucun triangle de plus hors le comble (bourg Moyen 283 appels / 1,93 M).
- CHAMONIX : ÉTAGES DES IMMEUBLES (18/12/2026, suite) : le STYLE d'un grand immeuble du bourg (0 à 7, hachage de sa position) est rangé dans le décalage de u de ses murs (`uB` = (1 000 + 256 × style) × 2,6 m ; le shader lit `floor((u − 1000) / 256)`). Dans `snowPatch` (`planks`) : volets de COULEUR par immeuble (brun, vert sapin, bordeaux, bleu-gris, gris clair ; style mod 5), BALCONS DE BOIS peints à chaque étage (style mod 4 : 0 = filants, 1 = un par fenêtre, sinon bandeau d'étage clair) avec planches, main courante, dalle, neige sur la lisse l'hiver et ombre sous le balcon du dessus ; jamais sur le comble d'ardoise (reconnu à sa couleur de sommet) ; la bande de balcon de la texture est effacée sur ces immeubles. TOUS les chalets : ~11 % des fenêtres à VOLETS FERMÉS (tirées par cellule, plus de lumière la nuit : `mDark`). PALIER ÉLEVÉ : `mFlat` (zones repeintes par le shader : vitrines, balcons, volets fermés) rend la normale non perturbée après `<normal_fragment_maps>` et `mGlass` lisse les vitrines (rugosité 0,16) — plus de gaufrage tiré de la texture de fenêtre. Aucun triangle de plus. Clé de programme `montagne-neige2`.
- CHAMONIX : BALCONS EN VOLUME ET FUMÉES (18/12/2026, suite) : les balcons FILANTS des grands immeubles (style mod 4 = 0, `styleK` dans montagne.js) sortent du mur — par mur de plus de 3 m et par étage : dalle en saillie de 85 cm, garde-corps de bois double face, retours aux bouts, lisse où la neige se pose (géométrie fusionnée dans le carreau des chalets, ~10 quads par mur et par étage, pas de collider : 2,8 m au-dessus du trottoir) ; le shader ne les peint plus (il garde l'ombre sous le balcon du dessus) ; les balcons par fenêtre (style 1) restent peints. SOUCHES DE CHEMINÉE près du faîtage de 2 toits à deux pans sur 3 (emprise < 1 600 m², hachage de la position). FUMÉES (`world/fumees.js` `buildFumees`) : une souche sur deux fume — UN nuage de points (12 bouffées × les 600 cheminées les plus proches du centre), montée / élargissement / vent d'ouest animés dans le shader, effacé au-delà de ~900 m, plus léger hors hiver et la nuit ; `ctx.fumees`. PALIER ÉLEVÉ : vitrines de nuit × 0,6 (`#ifdef STANDARD`) et verre moins miroir (rugosité 0,42 : il renvoyait le ciel en aplat clair). Mesuré (Moyen) : bourg 281 appels / 1,93 M triangles, toits 282 / 1,97 M. Lieu `chamfumee`. Clé de programme `montagne-neige3`.
- GLISSE : JOUABILITÉ (18/12/2026, retours de Polo sur tablette). SKIS QUI CLIGNOTAIENT : `controls.update` (caméra, via `rideFollow`) passe AVANT les `ctx.updatables` (physique) dans la boucle de main.js — les skis, posés après la physique, avaient une image d'avance sur l'œil (écart œil ↔ skis mesuré de 0,12 à 0,98 m à ~130 km/h selon la durée des images ; 0,30 m constant après). Skis et corps (`ctx.selfPose`) sont désormais posés DANS `follow()` d'après `M.pose` (calculée en fin de physique) : tout objet qui accompagne un `rideFollow` doit être posé au même instant que la caméra. Inclinaison sur la pente lissée (`M.sp0` / `M.sr0`, gardée en l'air), accroupi en l'air seulement après 0,3 s. ARCADE : plus de chute sur « réception trop dure » (on repart quelle que soit la hauteur ; au-delà de 14 m/s de choc : −0 à 18 % de vitesse, vibration), tolérances de figure 1,05 rad (salto) / 0,95 (vrille), carre accrochée seulement à plus de 19 m/s de travers au-delà de 130 km/h ; frottement 0,14 + 0,0017 v² (0,35 + 0,0021 avant), glissade de chute freinée à 7,5 m/s². REGARD limité à −0,95 rad vers le bas skis aux pieds (`state.pitchMin`, lu par les quatre bornes de controls.js ; libre pendant une figure). BANDES SUR LA NEIGE : `mFin` (montagne.js) = le détail fin du sol (relief de la neige, velours, cristaux) s'efface selon l'EMPREINTE DU PIXEL au sol (dFdx / dFdy de la position monde) ; `snowPatch` pose `NO_SNOW` (routes, chalets, épicéas : la neige globale d'atmosphere.js rayait les rues du bourg) — non reproduit au banc, à confirmer sur l'appareil. JUMELLES : masque au-dessus du HUD et des boutons (z-index 60 : on les voyait dans les oculaires), fine mire, curseur de grossissement ×4 à ×12 (`#jumelles-zoom`, molette aussi), sensibilité 1,6 / zoom. JETPACK : le tir part de l'ŒIL vers le réticule, les deux traceurs convergent des bouches vers le point visé (avant : rayons parallèles depuis les bouches, 30 cm sous l'œil). HUD tactile : niveau et badge des défis ne prennent plus le doigt (`pointer-events: none`, clic du badge réservé au PC), pictogrammes centrés (`padding: 0`). Banc : eval qui alterne `controls.update(dt)` et les updatables avec des dt inégaux et relève l'écart œil ↔ skis.
- CHAMONIX : BOSSES DES GLACIERS ET MOTONEIGES (18/12/2026, demande de Polo). BOSSES (`world/bosses.js` `buildBosses`, appelé par buildMontagne hors route des Alpes, AVANT remontées et glisse) : le relief est une grille de 20 m, trop lisse pour décoller — par hachage (cases de 90 m, les mêmes chez tous) on pose sur les glaciers (`landAt.glacier` > 0,6, pente 7 à 50 %, hors séracs) des TREMPLINS orientés dans la ligne de pente (rampe de 14 m en t^2,4, lèvre à 2,4 m, face de 2,5 m ; tailles × 0,8 / 1,05 / 1,5) et des DÔMES (1,7 m). Forme ANALYTIQUE (`profil(type, u, v)`) AJOUTÉE au relief : `H` de montagne.js = relief nu `H0` + `bosseAt` (index par cases de 48 m), donc ski, marche, motoneige, traces et jalons passent dessus ; maillage = relief + forme − 15 cm, fusionné par carreau de 1 km (`userData.noTile`, masqué au-delà de 1,9 km), lèvre peinte en bleu, deux JALONS orange à fanion par tremplin (UN InstancedMesh, 420 m). Un premier essai en plan local instancié faisait une marche de 1,6 m là où le glacier se courbe (97 m/s de vitesse verticale au skieur). ~1 700 bosses (`ctx.bosses` : n, tremplins, liste). DÉCOLLAGE (glisse.js, motoneige.js) : seuil `min(0,35 ; 9 × dt)` = 9 m/s d'écart de vitesse verticale, le même à 30 et 60 images/s (à 0,35 m fixe il fallait 21 m/s à 60 i/s : on ne décollait pas d'une lèvre) ; à la réception `vy` = vitesse verticale du sol suivi (à 0 on redécollait aussitôt sur une pente raide). Mesuré (grand tremplin, pente 45 %, 75 km/h) : 2,0 s en l'air, 6,7 m au-dessus du sol, 0 chute. MOTONEIGES : `world/motoneigeModele.js` (modèle : volumes arrondis fusionnés, couleurs de sommets, avant en −z ; `geoGaree(teinte)` = d'un bloc, `makeMotoneigeModel(teinte)` = en pièces, skis et guidon qui braquent (`userData.braquer`), bulle transparente ; `SELLE_MOTO`) et `world/motoneige.js` `buildMotoneiges` (appelé en FIN de buildMontagne, après `ctx.villeSpawn`). ~110 garées par hachage : 5 en rangée près du départ (POI 🛷), une à chaque bout des téléphériques / télécabines / télésièges, sur les replats d'altitude (cases de 1,4 km), une au sommet du Mont Blanc ; 4 InstancedMesh (une teinte chacun) remplis autour de la caméra (450 m, pas de lodInstances : une motoneige laissée ailleurs y reste pour la session). E (UNE interaction sur la plus proche) → conduite locale par `ctx.rideFollow` : gaz / frein au stick, chenille qui perd l'accroche au-delà de ~56°, 120 km/h au plus, gaz coupés = frein moteur fort et elle TIENT la pente à l'arrêt, SAUT maintenu = frein (l'arrière chasse), décolle sur les bosses, collisions `skiCollide` (exportée par glisse.js, rayon en paramètre) + sapins, traces et gerbes de neigeFx, son `audio.engineStart('car')`, tache de phare additive la nuit. VUE DE DOS par défaut (caméra à ~5,5 m qui TOURNE AUTOUR avec le regard) ou à bord — H (capté) ou toucher le compteur `#moto-hud`, `lyon_moto_vue`. Pilote = selfBody.js : `ctx.selfPose` accepte `x`, `z`, `sit` (clip assis), `full` (tête et bras rendus), `pitch`, `roll` ; `ctx.selfBodyLoad()` (palier Bas) ; bras de la vue subjective masqués (`ctx.motoneige.enSelle`). Rig et pilote posés DANS `follow()` (même instant que la caméra). Réseau : `EQ_MOTONEIGE` 32, cap `vry`, et `state.engin.p` = position de la SELLE envoyée à la place de celle de la caméra (controls.netState) ; equipement.js charge le modèle à la demande et assoit l'avatar. Skis retirés en montant (`ctx.glisse.retirer`), ni skis ni parapente ni remontée en selle. Mesuré : physique ~0,4 ms par image, 78 km/h en montée à 36 %. Bancs : lieux `chambosse`, `chambosse2`, `chambosses`, `chammoto`, `chammotodos`, `chammotobord`, `chammotoautre` (faux joueur : `net.inject` ne passe PAS par le décalage de monde) ; `ctx.motoneige.monter(i)`, `.descendre()`, `.etat`, `.spots`. Vu au banc Élevé : rayures horizontales sur la neige au premier plan (détail fin du sol) — peut-être les « bandes » de Polo, à creuser.
- MOTONEIGE V2 (18/12/2026, retours de Polo sur tablette). BANDES SUR LA NEIGE : c'était l'OCCLUSION AMBIANTE du palier Élevé (ao.js, profondeur lue sur une grande nappe blanche rasante : rayures horizontales à l'écran) — coupée dans les mondes de montagne (`aoOn = !VILLE`, main.js) ; vérifié au banc Élevé (rayures présentes avant, absentes après). MASQUAGE À TORT : culling.js mesurait VIDES (à l'origine du monde) les traces et la poudreuse de neigeFx et les InstancedMesh des motoneiges garées → invisibles à plus de 150 m du bourg ; `userData.noCull` (aussi sur les carreaux de bosses). CAMÉRA : à bord, l'œil est à la TÊTE du pilote et pivote autour du cou (`SELLE_MOTO.oeil`, + 10 cm dans le sens du regard) — avant, fixé à la machine, on passait derrière son propre corps en tournant la tête ; vue de dos : tangage automatique qui garde la motoneige au milieu ; arme en main = toujours à bord. MAINS AU GUIDON : `prise(côté, braquage)` (repère de la motoneige, tourne avec le guidon) → `ctx.selfPose.mains { l, r }` (repère du pilote) → selfBody.js appelle `avatar.reachArm(côté, x, y, z)` (avatars.js, cinématique inverse `reach`) après l'animation ; `armL` / `armR` montrent les bras à bord (les clavicules sont filles du COU : le cou reste, seule la tête s'efface). Arme en main : la droite lâche (bras de la vue subjective, gauche escamotée par `state.oneHandHold` → `holder.userData.oneHand`, weapon.js), la gauche tient le guidon. PILOTE AUTOMATIQUE (X, bouton AUTO) : plein gaz tout droit, les deux mains à l'arme ; coupé par le frein ou un choc. PUISSANCE : `VMAX` 45, `ACC` 15 (courbe 1 − u²), traînée 0,0012 v² → ~148 km/h sur le plat, 160 en descente ; accroche jusqu'à ~58°. SON `audio.engineStart('deuxtemps')` : deux dents de scie désaccordées + carré à l'octave grave écrêtés, résonance de pot qui monte, souffle, battement au ralenti ; VARIATEUR (motoneige.js `R.rpm`) : pas de rapports — gaz ouverts le régime monte droit et tient, gaz coupés il suit la vitesse (0,3 + 0,55 v) : ça hurle encore en ralentissant. NEIGE (neigeFx.js) : `roost` = gerbe de la chenille (en arrière et en l'air, selon gaz et régime) ; traces à couleur et opacité PAR SOMMET (`chenille: true` : fond sombre à crampons — un tronçon de 34 cm sur deux —, bord à l'ombre, bord éclairé, deux traces de skis ; anneau de 2 400 tronçons, seuls les tronçons neufs repartent au GPU : `addUpdateRange`). DESCENDRE : proposé seulement à l'arrêt (< 1,5 m/s), comme les voitures. TACTILE : `body.moto-drive` masque SAUT, TAG, BAS (et 😜 🖼 HOLD) ; GAZ, FREIN (arrière à l'arrêt) et AUTO prennent leur place EXACTE (rectangles relevés avant de les masquer : la disposition du joueur est respectée), le joystick ne fait que diriger (`state.pedalsOnly`, touch.js). Plus de motoneige au sommet du Mont Blanc (« il doit rester pur »). FORÊT L'HIVER : de près (< 140 m, fondu jusqu'à 520 m) le sol des forêts est de la neige (il sortait vert sombre entre les épicéas) ; épicéas proches fermés par-dessous (vus d'en bas dans la pente, on voyait à travers). Bancs : `chammotoroule` (plein gaz : traces), `chamforet` ; les scripts de lieu descendent d'abord (`motoneige.descendre()`), et attendent ~3 s le chargement de l'avatar. Idée de Polo pour plus tard : mission scriptée de 5-10 min (monter chercher quelque chose au Mont Blanc en motoneige, poursuivants en motoneige, redescente).
- MOTONEIGE V3 (18/12/2026, 2e retour de Polo). GUIDON : il braquait à l'envers (`braquer` : rotation −k, `prise` : angle −braquage). ŒIL À BORD : assise et tête calculées dans le repère TOURNÉ de la machine (`Euler(tangage, cap, roulis, 'YXZ')` appliqué à `SELLE_MOTO`) — cabrée en l'air ou penchée dans un dévers, l'œil restait à la verticale de la selle, à ~60 cm de la tête : on se voyait à côté de son corps ; mesuré (os `Bip01_Head` ↔ caméra) : 4 à 6 cm à plat comme cabré à 0,6 rad. DOIGTS : `avatar.gripHand(côté, k)` (avatars.js : os `Finger*` de la main tournés autour de leur z local, +0,95 rad, pouce 0,3 ; le signe négatif les ouvrait en éventail), appelé par selfBody.js quand `pose.mains` tient ; poignet visé derrière et au-dessus de la poignée. DEUX ARMES (akimbo, dagues : `state.deuxArmes`, posé par weapon.js) : aucun bras de l'avatar au guidon (on voyait trois mains). TACTILE : AUTO se pose juste au-dessus de E (le rectangle de BAS tombait sur TIR), bouton ✋ « ranger l'arme » à gauche de GAZ quand une arme est en main (`ctx.rangerArme` : sans lui on ne pouvait ni reprendre le guidon ni revenir en vue de dos). SON : le souffle bouclait sur le tampon de bruit commun d'UNE seconde (motif qui revenait chaque seconde) → tampon propre de 7,3 s ; régime VIVANT (motoneige.js) : envolée en l'air (+0,1), creux à la réception (`R.creux`) et en virage appuyé, flottement lent, et brève coupure du son à la réception (`audio.engineCut`). ÉPICÉAS : `plantAround` remplit du PLUS PRÈS au plus loin par anneaux carrés (en forêt dense le plafond d'instances était atteint et le balayage ligne à ligne laissait tout le sud vide : de grands pans de forêt surgissaient d'un coup), replantés tous les 60 m. ATTENTION (git) : après une fusion en prod, REVENIR sur la branche de travail avant de continuer (un lot a été écrit par mégarde sur la branche de prod locale). Reste : bras de la vue subjective et bras de l'avatar sont deux modèles différents (les unifier = reprendre toute la tenue des armes) ; lieu `chammotobraque`.
- GLISSE ET MOTONEIGE : MAINS, BÂTONS, FIGURES (18/12/2026, 3e retour de Polo). MAIN ORIENTÉE : `avatar.orientHand(côté, f, s)` (avatars.js, repère du groupe : `f` = sens des doigts, `s` = auriculaire → index ; repère de la main relevé sur les os `Finger1` / `Finger2` / `Finger4`, aucune hypothèse sur les axes du squelette), à appeler APRÈS `reachArm` ; `ctx.selfPose.mains.l / .r` = [x, y, z] du poignet + (facultatif) f et s (selfBody.js). Motoneige : paume À PLAT sur la poignée (le poing gardait le roulis de l'avant-bras, pouce en l'air), l'orientation tourne avec le guidon. FIGURES EN MOTONEIGE (motoneige.js) : en l'air, manche en arrière = BACKFLIP, en avant = frontflip (`R.flip`, 5,4 rad/s ; il faut avoir relâché depuis le décollage, `R.flipArm` : garder les gaz ne fait pas tourner), côtés = WHIP (`R.whip`, la machine se couche et l'arrière part de travers, revient quand on relâche) ; réception : tour entier à ±1,1 rad et whip < 0,8, sinon « réception ratée » (vitesse × 0,35) ; annonce « backflip + whip — N s en l'air ». La pose (`R.pose` : pitch + flip, yaw − whip) porte le rig, le pilote et l'œil à bord. Tactile : en l'air (`state.pedalsAir`) le joystick redonne son axe avant / arrière (touch.js), qui ne commande JAMAIS les gaz. BÂTONS DE SKI (glisse.js) : deux poings gantés (`handGeometry(c, 'fist')`) + avant-bras + bâton portés par la CAMÉRA (`batons`, le bâton pivote dans le poing), skis aux pieds sans arme en main ; les bras du jeu sont masqués (`ctx.glisse.batons` lu par main.js) et reviennent dès qu'on sort une arme. `poserBatons` : glisse (poings devant, bâtons vers l'arrière), POUSSÉE (avancer sous 25 km/h : cycle de 0,95 s planté / poussée / retour, `M.pouT`, l'accélération vient par à-coups pendant la poussée), SCHUSS (au-delà de ~40 à 70 km/h, hors virage : poings joints devant le menton, bâtons sous les bras), virage (mains écartées, main intérieure basse), saut (bras écartés), chute. SKIS : un groupe par ski (`skiG`) — pas de patineur pendant la poussée (un ski sur deux chasse sur le côté), chasse-neige (spatules rapprochées), prise de carre en virage. CORPS : skis aux pieds, le recul de 0,3 m du corps suit le regard (× cos de l'écart regard / skis) — retourné, on voyait son torse sans tête plein écran. Bancs : lieux `chammotomains`, `chamskibatons`, `chamskischuss`, `chamskivirage`, `chamskipousse` (les deux derniers laissent `moveAxes` forcé : à passer en dernier) ; figures : eval qui lance la motoneige (`R.air = true; R.vy = 13`) et force `moveAxes` (relevé : backflip 2,7 s, whip). Pas vus des autres joueurs : bâtons, figures (ils voient la machine à plat). Son : aucune boucle de motoneige libre de droits trouvée sur les hôtes joignables d'ici (freesound et Wikimedia bloqués).
- BRAS UNIFIÉS, ÉTAPE 1 (18/12/2026, Polo : « les mêmes bras et les mêmes mains », chantier en plusieurs lots). PRINCIPE RETENU : à la première personne on ne voit JAMAIS les bras de l'avatar — tout ce qu'on tient (arme, guidon, bientôt volant, bâtons, canne) est tenu par les bras de la vue subjective (arms.js), habillés comme le personnage ; les bras de l'avatar servent à la vue de dos et aux autres joueurs, avec les mêmes prises. (Tenir les armes avec le squelette de l'avatar casserait la visée agrandie `ADS_SCALE`, la compensation de champ de fov.js et les gestes de rechargement.) MANCHES : `mancheDe(avatar)` (selfBody.js) découpe dans la texture du personnage le morceau de SON avant-bras droit (sommets pesés par l'os `R_Forearm`, quantiles 20-80 % des UV) → `ctx.mancheJoueur { tex, cuff }` → `arms.setSleeve` (`ctx.setSleeve`), aussi sur les avant-bras des bâtons de ski. TENIR UN OBJET DU MONDE : `ctx.armsHold = { l, r : [x, y, z] monde ou null, axe }` → `arms.setHold` (main.js, chaque image) → `holdArm` : poing (`handGeometry(…, 'fist')`, échangé avec la pose `grip` des armes) paume à plat sur la poignée, avant-bras venu de l'épaule, cible divisée par `viewmodelK()` (fov.js : les objets portés par la caméra sont écrasés en x, y quand le champ n'est pas celui d'origine). Arme en main : la droite tient l'arme, la gauche garde le guidon (branche `oneHand` de arms.js). Motoneige : à bord, `ctx.armsHold` (prises du guidon passées en monde par la pose de la machine) ; les bras de l'avatar (`selfPose.mains`) ne servent plus qu'en vue de dos. RESTE (lots suivants) : mains de l'avatar = mains sculptées gantées (aujourd'hui peau nue chez les autres, gants à la 1re personne), volant des voitures, bâtons et canne par `armsHold`, doigts par prise (les mains traversent encore un peu les armes), prises des armes revues une à une. SON : candidats CC0 repérés sur freesound.org (« Skidoo Skandik engine » de SoundsLikeYukon, 26 s ; « snowmobile start, idle, pull away » de kyles, 32 s ; « Snomobile Brapp 1 » de IMikey18, 8 s) — les fichiers sont servis par cdn.freesound.org, hôte encore bloqué ici.
- BRAS UNIFIÉS, ÉTAPE 2 + VRAI SON DE MOTONEIGE (18/12/2026). MAINS AU GUIDON À BORD : l'axe du guidon passé à `ctx.armsHold` était écrasé par `monde()` (même vecteur temporaire `_vc`, lu après) — il sortait presque vertical : main gauche pouce en l'air, droite pouce en bas ; relevé dans un tableau AVANT (motoneige.js). AVANT-BRAS MODELÉS : `forearmGeometry(côté, z0, z1, k)` (arms.js, exportée, en cache) — anneaux à section ovale « en œuf » : coude, ventre du muscle au premier quart (déporté dehors et dessus), fuseau jusqu'au poignet plat, plis de la manche (creux au coude, rides au poignet), UV de cylindre (la texture de la tenue s'y pose pareil), 720 triangles ; remplace le cylindre + 2 tores de `buildArm` (revers resserré) et l'avant-bras des bâtons de ski (glisse.js). Prises `GRIPS` inchangées (même emprise). SON : `audio.engineStart('deuxtemps')` charge au premier démarrage deux boucles ENREGISTRÉES (`public/sons/motoneige-ralenti.mp3` 5,2 s et `-regime.mp3` 5,0 s, CC0 freesound.org, sources et découpe dans `public/sons/SOURCES.md` ; ~68 Ko chacune ; fichier = 0,25 s de fin + boucle + 0,25 s de début, lu de 0,3 à 0,3 + durée : le remplissage du MP3 ne compte pas) ; `engineUpdate` les fond selon le régime (ralenti → plein régime entre 12 et 62 %, puissance égale), accordées par `playbackRate` (ralenti 1 + 1,58 k, régime 0,6 + 0,5 k : mêmes hauteurs au croisement, ~196 et ~400 Hz d'origine), `engineCut` les coupe aussi ; la synthèse reste dessous à 30 % (et seule si les fichiers manquent). NON ÉCOUTÉ ici (pas de sortie son) : niveaux à régler à l'oreille. Lieu `chamarme` (arme en main).
- BRAS UNIFIÉS, ÉTAPE 3 : GANTS DES JOUEURS (18/12/2026). `ganter(scene)` (avatars.js, appelé par `loadModel` pour les modèles de `PLAYER_CAST` seulement) peint le gant noir de la vue subjective DANS LA TEXTURE de l'avatar : triangles dont les trois sommets sont portés à plus de 50 % par les os `Hand` / `Finger` remplis de `GANT` (93 % : le modelé peint reste), sur la toile de la texture réduite (hors Élevé) ou une copie (`gantes`, Élevé). Une fois par modèle, aucun appel de plus ; joueurs, bots et son propre corps en vue de dos ont les mêmes mains qu'à la première personne ; passants et zombies (modèles civils) gardent les leurs. Lieu `chammotogants` (zoom sur le pilote : il laisse `camera.zoom` à 4,5, à passer en dernier). Le lieu `chammotoautre` met ~170 s (lancer en fond). RESTE : volant des voitures, canne et bâtons par `armsHold`, doigts par prise, prises des armes une à une, mains des AUTRES pilotes sur leur guidon.
- BRAS UNIFIÉS, ÉTAPE 4 : MAINS DES AUTRES PILOTES (18/12/2026). `group.userData.mains = { l, r }` (même format que `ctx.selfPose.mains` : poignet + sens des doigts + sens auriculaire → index, repère du groupe) est lu par `tenirMains()` à la fin de `animate` d'avatars.js (reachArm + orientHand + gripHand ; doigts relâchés quand il repasse à null) ; equipement.js le pose pour un joueur distant en motoneige (`r.motoMains`, guidon droit : le braquage ne passe pas sur le réseau). Arme en main : `poseArmed` reprend les bras après. Lieu `chammotoautre2` (~110 s). NE PAS éditer de fichier pendant qu'un banc tourne : Vite recharge la page (« Execution context was destroyed »). VOLANT DES VOITURES — ESSAYÉ PUIS RETIRÉ : en vue intérieure le centre du volant est à belt + 5 cm, SOUS le dessus plein de la caisse (belt + 7 cm) et le coussin du siège : des mains posées à 9 h 15 sont cachées. Dans le COUPÉ (œil à 24 cm de la ligne de caisse), le coussin bouche déjà toute la moitié basse de la vue (lieu `routevolant`, défaut antérieur à ce chantier ; reculer le coussin découvre le dessus peint de la caisse). À faire avant les mains au volant : refaire l'habitacle (volant et œil relevés, dessus de caisse creusé sous l'habitacle). Capture fidèle en jeu : eval qui enveloppe `post.render` et rend `renderer.domElement.toDataURL()`.
- MODE VOIX DES PNJ (18/12/2026, Polo : « lui parler directement, sans la grosse interface avec tout le texte devant, qu'on puisse l'avoir si on veut pour lire »). `ui/talk.js` : avec le micro NATIF du navigateur (`SR`), une conversation libre s'ouvre SANS panneau — barre `#talk-voix` en bas (pastille d'état : rouge j'écoute / jaune réfléchit / verte parle ; nom ; sous-titre de la dernière réplique ou de ce qu'on dit, en direct ; 🎤 parler ou couper la parole, 📝 panneau complet, ✕), `state.overlayOpen` reste FAUX (regard et déplacement libres, pas de curseur). Boucle : écoute → envoi à la fin de la phrase → réponse à voix haute → réécoute ; rien entendu = une relance puis attente du 🎤 (Tab au clavier). Fin : ✕, Échap, E de nouveau sur le PNJ (`ctx.talkTo` bascule), s'éloigner de 7 m, ou un autre panneau qui s'ouvre. Choix mémorisé (`lyon_talk_compact`, défaut : voix dès que `SR` existe) ; bouton 🗣️ Voix dans le panneau pour y revenir. Le PANNEAU reste d'office pour : case des 16 ans, remise de mission, étape de quête à boutons, micro refusé, erreur du serveur, navigateur sans micro natif (repli whisper inchangé). Banc : `?voixtest` (fait comme si l'IA du serveur était là), `banc-photos.mjs --ecran` (capture de la PAGE après `--eval`, HUD compris → `ecran.png`). NON VÉRIFIÉ ici : la boucle micro réelle (pas de micro en headless). Voix Piper jugée « un peu robotique » par Polo : à améliorer.
- ROUTE DES ALPES V2 : TROIS TUNNELS, 12 KM, LE MONT BLANC AU DERNIER MOMENT (19/12/2026, Polo : « partir directement de Lyon, passer dans un tunnel pour lancer la course… se rapprocher depuis plus loin… découvrir le Mont Blanc au dernier moment »). PR #44 de Codex fusionnée (`world/raccordAlpes.js` : `franchissement` de l'arche de Lyon en voiture, `entrerTunnel(type)` = vue de tunnel SVG qui couvre le changement de page, `lireRaccord` / `raccord` : on reprend au volant du même modèle ; tests `tools/test-raccord-alpes.mjs`) ; en plus : l'arche de Lyon lance le départ SANS guidage quand on la franchit en voiture vers l'extérieur de la ville (voyage.js). GÉNÉRATEUR (routeAlpesGen.js) : tracé de ~12,1 km dans le même monde de 7 km (`CTRL` en mètres) — tunnel du Vuache (340 m, on part DEDANS : `course.sGrille`, chrono à l'arche 110 m après la sortie), gorge et lac vers l'est, montée vers le nord au pied de LA BARRE (`BARRE` / `barre()` : chaînon nord-sud de ~1 150 m, versant ouest long, qui cache le Mont Blanc), tunnel du Châtelard (1 100 m, braqué sur le Mont Blanc : il apparaît à la sortie), descente, arrivée, tunnel des Chavants (au bout : `entrerTunnel()` → Chamonix, plus de panneau de fin). `TUNNELS` (a, b sur le tracé) → `course.tunnels` [{ nom, s0, s1 }] ; le relief n'est PAS arasé au-dessus d'un tunnel (`cov` : au moins `COUVERT` + 6 m sur ±40 m) sauf les 30 premiers mètres derrière une tête ouverte (galerie) ; `data.roads` = un tronçon par partie à ciel ouvert (rien n'est peint au-dessus des tubes) ; barre et buttes s'effacent à moins de 500 m de la chaussée ouverte (`dOpen`) ; `fond()` = altitude de fond par repères ; COULOIR DE VUE de la sortie du Châtelard vers le massif (excès au-dessus d'un plan tassé de 92 %) ; talus de la route borné à 250 m (sans borne la barre était rabotée jusqu'à la route la plus proche : murs verticaux de 900 m) ; profil plat au bord du lac ; pas de porte dans un tunnel. CLIENT (routeAlpes.js `batirTunnels`) : tube balayé le long du tracé (voûte et piédroits carrelés en `MeshBasicMaterial` à texture peinte — luminaires tous les 12 m, halos —, chaussée, trottoirs), têtes de béton extrudées au nom du tunnel, galerie extérieure de 64 m, fond noir aux bouts fermés, murs en colliders `seg` ; `solTunnel(x, z)` → `H` de la course et wrapper de `ctx.terrainHeight` (sol du tube pour qui a les pieds sous la voûte, `ctx.solY` ; au-dessus : la montagne). montagne.js : `ctx.montagne.trous([{ x, z, ux, uz, hl, hw }])` = boîtes où le sol n'est pas dessiné (`uTunA` / `uTunB`, `discard`, monde `route` seulement) et `ctx.montagne.sansArbres(x, z)`. montLumiere.js : départ du rayon d'ombre relevé selon la pente locale (un versant raide s'ombrait lui-même en bandes). Records à part (`lyon_route_alpes`, score `route-alpes` dans server/src/db.js). Vérifié au banc : voiture qui roule dans les trois tubes, sort du Vuache, entre au Châtelard, écran de tunnel aux Chavants. Tests : test-route.mjs (12 tests avec le raccord : couverture des tubes, Mont Blanc caché avant la sortie du Châtelard et visible après). Lieux `routetunnel`, `routesortie`, `routetete`, `routechatelard`, `routereveal`, `routereveal2`, `routechavants`, `routegorge`, `routelacets`, `routebarre`, `routebarre2`. RESTE : les pages restent séparées (le chargement se fait derrière la vue du tunnel) ; arrivée à Chamonix à pied au bourg ; pas de trafic ; son de tunnel ; neige / pluie qui tombent dans le tube.
- RETOURS DU 19/12/2026 (tablette de Polo), lot 2. BORNES IA EN FOND : `POST /api/games` répond 202 `{ pending, title }` tout de suite (la requête tenue 30 s à 2 min tombait en « Failed to fetch » et clouait le joueur devant le panneau) ; la génération continue côté serveur (`gamesEnCours` : une à la fois par créateur), la borne arrive par `game` (à tous) + `gameDone { title, id }` / `gameErr { title, error }` au créateur (`sendToPlayer`) → toasts (main.js) ; le panneau se ferme dès l'envoi. TÉLÉPHÉRIQUE HABITÉ (remontees.js, benne `cable_car` du joueur) : on MARCHE dans la benne (`ride.lx` / `ride.lz`, axes selon le regard ramenés au repère de la cabine, bornés au plancher), allège de tôle jusqu'à 1 m, plinthe, mains courantes, montants, vitres basses fixes et hautes coulissantes dont une sur deux OUVERTE (rien entre l'œil et le paysage), grande baie aux bouts, plafond clair à réglettes (matériau Basic : en Lambert il sortait brun), barres et poignées ; SAUT maintenu = ×4 (avancer sert à marcher) ; `ctx.abortRides` lâche la cabine après une téléportation. Lieu `chamtph2`. OMBRES DES VERSANTS QUI GLISSENT (montLumiere.js) : l'ombre publiée remplaçait l'ancienne d'un coup ~1 fois par seconde (saccades au lever et au coucher) — l'ancienne passe dans le canal B, le shader fond B → R sur l'intervalle entre deux publications (`uLumMix`), seuil de recalcul resserré (~0,35°). PÊCHE (tactile) : canne en main, TIR = l'appui de la pêche (`state.peche`, `state.pecheAppui`) et ne sort plus l'arme, y compris 1,5 s après la fin de la partie (`state.pecheFin`). BOUTON ✋ `#tb-holster` (à côté de 🔁, arme en main, à pied) : ranger l'arme sans passer par le menu ; emplacement `holster` de l'éditeur de disposition.
- TUNNEL DE L'EST ET PASSAGE SANS ÉCRAN (19/12/2026, Polo : « un tunnel dans lequel on puisse rouler, pas un chargement qui ressemble à un tunnel », « pas besoin d'appuyer sur E »). TUNNEL (`world/tunnelLyon.js` `buildTunnelLyon`, appelé par voyage.js ; l'ancienne arche `departCourse` ne reste qu'en repli) : site = rue carrossable (≥ 5,5) qui file vers l'est à moins de 320 m de la dernière rue de la carte (`XM` : le bâti OSM s'arrête vers x ≈ 2 860, bien avant `worldBound`), couloir de 420 m sans obstacle (`ctx.tunnelEst.cands`) — aujourd'hui (2 833, −824). Tête de béton + bandeau, galerie extérieure de 48 m, puis tube DROIT de 3,6 km posé au sol (sol relevé de 30 cm en 18 m) : le long tube (`loin`) n'est dessiné que si l'œil est dans son axe, de dehors on voit la galerie fermée par un fond noir (`bouchon`) ; `banlieue-3d` masquée quand on est dedans. `ctx.dansTunnel(x, z)` (aussi posé par routeAlpes.js) : faisceau des phares, pas de mur invisible du bord de carte (farCity.js). Colliders `seg` tous les 12 m. `world/tunnelDecor.js` = gabarit et textures COMMUNS aux tunnels (TUN_HW 5,6, TUN_MUR 3,4, TUN_CLE 6,6, TUN_PAS 12, matériaux Basic SANS brume : même teinte dans tous les mondes), extrait de routeAlpes.js. CADRE (`client/public/monde.html` + `client/src/cadre.js`) : la page `monde.html` tient le monde visible dans une iframe (`?cadre=1`) ; dès qu'on entre en voiture dans le tunnel (12 m), le monde demande `precharger` → la route des Alpes se charge dans une 2e iframe CACHÉE (`?cadre=attente` : réseau retenu `net.retenir`, son coupé `audio.silence`, 45 images puis `pret` et boucle en pause `cadre.pause`) ; à 70 m au moins, `passer { d, o, dh, vF, vL, type, teinte, tp, date }` → la page cachée reçoit `entrer`, `ctx.entreeCadre` (routeAlpes.js) repose la voiture 240 m avant la sortie du Vuache, à la MÊME phase des luminaires (d modulo 12 m), même écart à l'axe, même cap relatif, même vitesse (extrapolée du délai), même modèle et teinte (`raccord.type` / `.teinte`, `forcee`), gaz tenus 3 s ou jusqu'à un appui sur une pédale (`ctx.tenirGaz` : le doigt posé appartenait à l'autre page) ; elle répond `affiche`, le cadre échange les deux iframes et retire l'ancienne (sa mémoire est rendue), puis `net.liberer()`. Plein écran demandé sur le document du cadre (`cadre.doc()`). Si la route n'est pas prête à 260 m du bout du tube, ou HORS cadre (page ouverte directement : au bout de 420 m) : ancien changement de page (`entrerTunnel`). Sorti du tube plus de 90 s : la page cachée est rendue (`annuler`). Génération de la route dans un WORKER (`routeAlpesGen.worker.js`, `?noworker`). Les deux pages partagent le fil principal : le chargement se sent en à-coups dans le tunnel (seul un vrai appareil dit combien). PAS ENCORE : route → Chamonix et les retours (toujours l'écran de tunnel), cadre par défaut (il faut ouvrir `/monde.html`). Banc : `node tools/banc-cadre.mjs` (ouvre le cadre, prend une voiture, entre dans le tunnel, suit l'échange ; relevé : échange fait, voiture à 30 m/s dans le Vuache) ; lieux `tunnelest`, `tunnelestair`, `tunnelestdedans`, `tunnelestretour`. ROUTE DES ALPES, même jour : le RUBAN 3D de la chaussée regardait le sol (sens du tracé) et n'a jamais été dessiné — on ne voyait que la chaussée peinte à 3,4 m par pixel, en dents de scie ; `rMat` en double face, chaussée pleine largeur + 2,4 m de fondu vers la neige, la peinture ne revient qu'au-delà de 140-520 m. Voitures de la course ×1,4 en vitesse max (×1,2 en accélération). PHARES AU SOL (driveFx.js `phares-sol`) : nappe additive de 10 × 30 m devant la voiture conduite, la nuit et dans les tunnels. SON DES VOITURES : trois boucles enregistrées CC0 (`public/sons/voiture-0/1/2.wav`, opengameart « racing car engine sound loops », fondamentales 43,6 / 65,7 / 76,4 Hz) fondues selon le régime de la boîte simulée et accordées par `playbackRate` (`AUTO_F`), passe-bas ouvert par les gaz ; la synthèse reste dessous à 22 %. NON ÉCOUTÉ ici : niveaux à régler à l'oreille.
- PASSAGE SANS ÉCRAN JUSQU'À CHAMONIX (19/12/2026, suite) : `world/tunnelDroit.js` = le tube droit commun (`tubeDroit(ctx, { x0, z0, y0, ux, uz, long, tete, sens, phase, surAxe })` : tête et galerie facultatives, long tube dessiné dans l'axe seulement, marquage, colliders, sol par `ctx.terrainHeight`, `ctx.dansTunnel` composé ; rend `rep`, `cap`, `LONG`…) et le PASSAGE (`passage(ctx, tube, { ville, pos, voiture, repli, seuil, apres })` : `precharger` en entrant, `passer` quand le monde suivant est prêt, `repli` = ancien changement de page à 260 m du bout ou hors cadre) ; tunnelLyon.js n'est plus que la recherche du site. ROUTE → CHAMONIX : dans le cadre, le bout fermé du tunnel des Chavants (routeAlpes.js `prolonge`) n'a plus ni fond noir ni mur — un tube droit de 3 km le prolonge hors du monde (même phase des luminaires : `phase` = abscisse de la route), Chamonix se charge caché dès l'entrée dans ce tube. CHAMONIX (`world/tunnelCham.js` `buildTunnelCham`, fin de buildMontagne) : le plus long tunnel routier OSM hors Mont-Blanc (Route Blanche, 998 m, bout côté bourg à (−6 418, 3 247), à 7,2 km du centre) ; tube droit depuis le VRAI portail dans la direction du tunnel, tant que le relief couvre la voûte (984 m ; couvert à 44 m), sol percé devant la tête (`ctx.montagne.trous`, désormais compilé dans tous les mondes de montagne), pas d'épicéas dans la bouche, `sens: −1` (les luminaires défilent comme dans le tube de la route alors qu'on roule vers la sortie). `ctx.entreeCadre` : voiture de Lyon (modèle, teinte) créée et reposée à ~260 m de la sortie, même phase, même écart à l'axe, même vitesse ; on en descend et on y remonte (E). Vitesse max × 1,2 dans la vallée. PIÈGE : poser `vx` / `vz` sur une voiture AVANT sa première image de `stepCar` saute son initialisation (`steer`, `yawRate` → NaN, position perdue) — les poser aussi (`yawRate = 0; steer = 0; drifting = false; driftCharge = 0`). Le sol du tube est plat alors que la vraie route plonge à ~20 % devant la tête (le relief ne connaît pas la tranchée) : petite cassure à la sortie. Banc : `node tools/banc-cadre.mjs` enchaîne Lyon → route → Chamonix (relevé : deux échanges, voiture à 37 m/s dans le tube de Chamonix) ; lieux `chamtunnel`, `chamtunnelair`, `chamsortie` (`--query=ville=chamonix`). PAS ENCORE : les retours (Chamonix → route → Lyon), cadre par défaut.
- ALLER-RETOUR SANS ÉCRAN, CADRE PAR DÉFAUT (19/12/2026, Polo : « il faut vraiment qu'il n'y ait pas de chargement ») : CADRE PAR DÉFAUT — `client/index.html` renvoie d'emblée vers `/monde.html` (même adresse, mêmes paramètres) sauf dans une iframe, `?nocadre`, `?steam`, `?tournage`, `?banc`, version Electron et navigateur automatisé (`navigator.webdriver` : les bancs gardent la page seule). Le monde visible dit son adresse au cadre (`ici`) : un rechargement y revient. cadre.js : plusieurs écouteurs par message ; `pret { search }` — un passage ne part que si le monde préparé est LE SIEN ; `precharger` d'un autre monde remplace celui en préparation (demi-tour). TUBE SANS FIN (`passage`, tunnelDroit.js) : tant que le monde suivant n'est pas prêt, la voiture est ramenée en arrière d'un nombre ENTIER de luminaires (≤ 1 200 m, bien avant le bout : tout est identique tous les 12 m, la caméra de poursuite ne lisse que le cap) — plus jamais d'écran de tunnel dans le cadre, quel que soit l'appareil ; `repli` ne sert plus que hors cadre. Le tube est DESSINÉ 2 600 m au-delà de sa longueur utile (`fantome`) : son fond reste trop loin pour qu'on le voie bouger. `tube.arrivee(e, D)` = où reposer une voiture qui arrive (même phase : sens × d + phase ≡ e.d, écart, cap, vitesse) ; `e.porte` dit par quel tunnel on arrive. RETOURS : Chamonix → route (`tunnelCham.js` : `passage` en se renfonçant dans le tube, porte `chamonix` ; la route repose la voiture dans le prolongement des Chavants, sens du retour), route → Lyon (routeAlpes.js `amont` : dans le cadre le fond du Vuache derrière la grille est ouvert sur un tube de 4,8 km, `sens: −1`, `ville: null` = Lyon ; tunnelLyon.js `ctx.entreeCadre` repose la voiture à 420 m de la tête du tunnel de l'Est). `world/voitureArrivee.js` = la voiture avec laquelle on arrive (Chamonix, Lyon) : même modèle et teinte, E pour en descendre / y remonter. SOL DANS LES TUBES (montagne.js `ctx.montagne.tube`, `uTubA` / `uTubB`, 3 volumes ; posé par tubeDroit) : le sol n'est pas dessiné DANS le volume du tube (en hauteur aussi : la montagne au-dessus reste) — la jupe d'un carreau de relief barrait le tube de Chamonix d'un mur blanc, et les ravins le traversaient. Chargement caché : chaque pause du chantier laisse 14 ms au monde visible (`yieldTask`, ui/loading.js). LIMITE CONNUE : les deux mondes partagent le fil principal — le retour vers LYON (25 à 45 s de construction, blocs de 1 à 2 s) se sent en à-coups dans le tunnel ; il faudrait découper plus fin la construction de Lyon. Banc : `node tools/banc-cadre.mjs` joue Lyon → route → Chamonix → route → Lyon et éprouve le tube sans fin (relevé : 4 échanges, voiture toujours au volant, ~55 s de tunnel pour Lyon en rendu logiciel) ; le compteur de trous d'images du banc ne vaut rien en rendu logiciel.
- SITE DU TUNNEL DE L'EST, LE MÊME CHEZ TOUS (19/12/2026, tablette de Polo : pas de tunnel, l'ancienne arche et son écran) : le couloir était éprouvé contre TOUS les colliders — voitures garées et trafic compris, qui varient d'un palier et d'un appareil à l'autre : site à (2 833, −824) au palier Bas, ailleurs au Moyen, aucun sur la tablette (repli sur l'arche). tunnelLyon.js : seuls les MURS comptent (colliders `seg`, hors `car`), et la tête se pose au BOUT d'une rue carrossable qui file vers l'est (rien de la rue ne tombe dans la galerie) ; premier candidat sans mur ni relief. Aujourd'hui (2 592, 2 106), au sud-est (lisière d'un parc), identique aux paliers Bas et Moyen. Tout choix de site fait au chargement doit ne dépendre que de données communes (murs, rues, relief), jamais de ce qui est peuplé selon le palier.
- Lieux du banc : `parcplan` (vu d'en haut), `baienord`, `ilesouest`, `pavillons`, `ilenord`, `rivest`, `rivenord`, `rivesud`, `bosquet`, `pelouse`, `cygnes`. `hauteur` d'un lieu = y ABSOLU des pieds.

### Ombres de ville — tous paliers (21/12/2026)

Demande de Polo : « la map doit encore plus correspondre à la vraie ville de
Lyon, rendu AAAA, en restant jouable sur petites machines ». Constat au banc
photo : le palier Bas n'avait AUCUNE ombre et, aux autres, tout était au soleil
passé le cadre d'ombre (58 m au Moyen).

- `render/ombresVille.js` `createCityShadows(ctx, { renderer, scene, size,
  reach, sweepRows, reveal })` (main.js, après farCity ; vrai Lyon seulement,
  ni Chamonix ni la route) — carte de « plafond d'ombre » :
  1. H : la ville rendue UNE fois vue du dessus (terrain, immeubles, monuments,
     ponts ; ni instances, ni transparents), R16F, puis ÉRODÉE d'une case
     (sinon une rue de 5 m dans l'axe du soleil sortait entièrement à l'ombre).
  2. S(x, z) = altitude sous laquelle on est à l'ombre : marche de 44 pas
     croissants dans H vers le soleil (~340 m). Refaite en continu dans une
     FENÊTRE autour du joueur (portée de vue + 120 m, en 24 bandes = 24
     images), d'un coup après un saut (téléportation, heure imposée), plus un
     balayage de fond de toute la ville (2 / 4 / 8 lignes par image selon le
     palier ; 64 au premier tour).
  3. Lecture : UNE texture par pixel éclairé, branchée sur
     `lights_fragment_begin` de three.js (comme la brume d'atmosphere.js :
     aucun matériau à retoucher, aucune variante de programme). Elle n'éteint
     que le soleil (1re lumière directionnelle, `UNROLLED_LOOP_INDEX == 0`),
     pas la lumière d'appoint. Position monde = `cityShCam + vFogDir`
     (`setCityShadowCam` à chaque image ; farCity.js le pose sur le point de
     prise le temps d'une photo). La normale décale la lecture de 1,2 case vers
     la rue (une façade au soleil lirait le plafond de son propre immeuble).
- Cases de 1,7 m (4096², 2 × 32 Mo) ; 3,4 m (2048², 2 × 8 Mo) sur téléphone
  au palier Bas. Ombres DOUCES par nature (précision ~1 case) : dans le cadre
  de la vraie carte d'ombre (`cityShNear`, keep 0) c'est elle seule qui
  décide, la carte de ville prend le relais au-delà (fondu 70 → 95 % du cadre).
- Uniformes partagés par référence (objets simples) ; la texture de la cible
  renvoie `this` à `clone()` et porte `isRenderTargetTexture = false`, sinon
  `cloneUniforms` la remplace par null dans chaque matériau.
- Le shader des hauteurs inclut `batching_pars_vertex` / `batching_vertex` :
  au Moyen les tuiles passent par des BatchedMesh (tileBatches.js).
- Palier Bas : avec des ombres, le soleil reprend le dosage des autres paliers
  (`SUN_MAX` 2,0, `FILL_MAX` 0,62, `HEMI_DAY` 1,1) ; l'arène garde le sien
  (`ARENA_SUN`).
- Pas d'ombre des arbres ni sur l'eau (shader à part). Nécessite WebGL2 +
  cible demi-flottante (`EXT_color_buffer_half_float` ou `_float`), sinon rien.
- `?noombres` coupe ; `ctx.cityShadows.setEnabled(false)` à chaud ;
  `ctx.cityShadows.debugImage('H' | 'S', x, z, demi-côté)` = image de la carte.
- Banc : `node tools/banc-ombres.mjs --palier=bas` (temps d'image avec / sans,
  alterné à chaud). Mesuré en rendu logiciel (SwiftShader, 960 × 540, Bas) :
  −0,6 % à +8 % selon le lieu (bruit ±5 %) ; carte des hauteurs : ~350 ms une
  fois au chargement. Draw calls de la scène inchangés. PAS mesuré sur un vrai
  GPU faible : à vérifier sur le PC du travail (compteur d'images, A/B avec
  `?noombres`).

### Hôtel de Ville en pierre de taille (21/12/2026)

`classicFront(k, F, { skip, bays })` (monuments.js) : pan de façade classique
écrit en MÈTRES RÉELS sur un mur F = { axis 'u' | 'v', sign, n, t0, t1, top }
du repère du monument — refends et baies cintrées au rez-de-chaussée, étage
noble à chambranles et frontons alternés (triangulaire / cintré), second
étage, pilastres, corniche, balustrade. `buildHotelDeVille` : corps en pierre
dorée (c'était un pavé blanc à fenêtres bleues peintes), pavillons d'angle en
avant-corps coiffés à l'impériale (`imperialRoof`, facettes franches), tympan
cintré autour du bas-relief d'Henri IV, porte sous le cordon de l'étage noble.
26 400 triangles (fusionnés par matériau, comme avant). Lieux du banc : `hdv`,
`hdvair`. Réutilisable pour tout monument classique (Palais Saint-Pierre,
préfecture…).

### Lumière du ciel, ombres des arbres et de l'eau (21/12/2026, suite des ombres de ville)

- LUMIÈRE DU CIEL : la cible S est en RG16F — G = HORIZON MOYEN (sol + moyenne,
  dans 8 directions, de ce qui dépasse un regard à 35° à ~4 / 9 / 19 m, borné à
  26 m). Lecture : `cityAoK = 1 − force × smoothstep(0,4 ; 16 m ; G − y)` —
  rues encaissées, cours et pieds de murs reçoivent moins de ciel, l'effet
  s'efface en montant le long d'une façade ; appliqué à l'éclairage indirect
  (`RE_IndirectDiffuse( irradiance * cityAoK, …` dans `lights_fragment_end`) et
  à la lumière d'appoint (2e directionnelle). Force 0,5 le jour, 0,28 la nuit
  (main.js), y compris dans le cadre de la vraie carte d'ombre. `?nocielville`
  coupe. G ne dépend pas du soleil : cuit UNE fois (variante `AVEC_CIEL` du
  shader de cuisson : fenêtre de départ + premier tour du balayage, 16 × plus
  rapide que les suivants), puis protégé par `gl.colorMask(true, false, false,
  false)` posé À LA MAIN autour du rendu (three ne connaît que tout ou rien ;
  le remettre aussitôt, son cache reste sur « tout écrire »). Recalculé à
  chaque bande, il coûtait +5 à +20 % en rendu logiciel.
- ARBRES : `ctx.arbresOmbre` (cityReal.js, Float32 x, z, hauteur, rayon) =
  un disque par houppier FEUILLU (persistants toute l'année, caducs hors
  hiver), rendu dans la carte des hauteurs après la ville (`trees` de
  createCityShadows). Posé au BAS de la couronne (sol + 2,6 × échelle) : à la
  cime, le feuillage tombait sous son propre plafond d'ombre (arbres noirs).
  ~19 000 en hiver. L'hiver, les platanes nus ne portent rien : à revoir au
  printemps (banc à refaire, la saison suit la vraie date).
- EAU (render/water.js) : `cityShRaw` (l'ombre SANS le fondu du cadre d'ombre
  réel) assombrit la diffusion (× 0,55) et un peu le reflet du ciel (× 0,78) à
  l'ombre des quais, des ponts et des immeubles.
- `debugImage('A', …)` = image de l'horizon moyen. Mémoire : 32 Mo (H) + 64 Mo
  (S en RG) en cases de 1,7 m ; 8 + 16 Mo sur téléphone au palier Bas.
- Mesuré (banc-ombres, Bas, rendu logiciel, régime établi) : +2 à +5 % de temps
  d'image ; le PREMIER lieu mesuré sort à +16 à 20 % tant que le premier tour
  du balayage n'est pas fini (~20 s en rendu logiciel) — le banc mesure la rue
  Saint-Jean en dernier pour cette raison. Toujours pas mesuré sur un vrai GPU.
- Vu au banc, SANS rapport avec ce lot (présent avec `?noombres`) : à l'aube,
  au palier Bas, le soleil sort en grand carré jaune uni (lieu `bonaparte`).

### Forêts vues d'en haut (21/12/2026)

Capture de Polo au jetpack au-dessus de Fourvière, comparée à Google Earth :
« ça n'a rien à voir ». L'imposteur lointain d'un arbre (au-delà de 150 m)
n'était que deux panneaux verticaux en croix : vus d'en haut ils ne montrent
que leur tranche, la colline boisée sortait en sol nu piqueté de cèdres.

- `world/arbresLoin.js` : `impostorGeometry(cone)` = les deux panneaux + un
  CHAPEAU (pyramide basse de 4 triangles sur la couronne ; `cone` = persistants,
  la pyramide est la silhouette du cèdre) ; atlas 128 × 64 (gauche = vue de
  côté, droite = vue de DESSUS) : `leafyImpostorTexture`, `bareImpostorTexture`
  (mipmaps tramées par zone, `coverageMips`), `coniferImpostorTexture`. 8
  triangles par imposteur au lieu de 4 ; les couronnes du LiDAR se touchent, le
  bois se referme. Mêmes géométries pour les copies de la ville lointaine.
- Teintes des imposteurs (non éclairés, valeurs LINÉAIRES, cityReal.js) :
  hiver `bareTint` par hachage de la position (gris-brun sombre comme les
  couronnes 3D, 7 % de feuilles mortes qui tiennent, 12 % de lierre) ; été
  tiré vers l'olive (× 0,42) ; cèdres vert sombre (ils sortaient turquoise).
  Persistants des collines : 30 % (45 % avant : plantation de sapins).
  Canopée peinte au sol l'hiver : 0x7a6e66 (litière claire vue à travers la ramure).
- `?saison=ete|automne|hiver|printemps` (seasons.js) impose la saison : la
  saison suit la vraie date, Google Earth est en été.
- Mesuré (fourvest) : Moyen 1,77 → 1,79 M triangles, appels inchangés.
- Banc : lieux `fourvest` (comme Google Earth), `fourvsud`, `fourvpres`. Le
  PREMIER lieu d'un passage du banc montre un fantôme de la ville dans le ciel
  (photo de la ville lointaine prise au point d'arrivée, horloge figée) : mettre
  un lieu quelconque devant.
- Pas fait : les montées restent très visibles (larges, bordures claires) alors
  qu'en vrai la canopée les recouvre ; les arbres du LiDAR dont le centre tombe
  sur une chaussée sont toujours rejetés.

### Montées sous les arbres et ciel de cumulus (21/12/2026, carte blanche de Polo)

- HOUPPIERS AU-DESSUS DES RUES (cityReal.js, arbres du LiDAR) : une cime relevée
  au-dessus d'une chaussée n'est plus rejetée — son pied est cherché au bord de
  la rue (`auBord` : 8 directions, jusqu'au rayon de couronne + 2 m, arbres de
  7 m et plus), le houppier recouvre la chaussée. ~6 300 arbres déplacés
  (`ctx.arbresLidarStats.deplaces`), ~101 700 posés ; rejets « rue » 2 700.
  Les montées de Fourvière restent visibles (10 m de large avec les trottoirs).
- CIEL (sky.js) : sur la vraie ville (`GRAND` : rayon du dôme entre 3 et 20 km)
  64 cumulus à l'échelle — base 1 000 à 1 900 m, 560 à 1 700 m de large, semis
  de ±1,25 × rayon en positions MONDE (les mêmes chez tous) REPLIÉ autour du
  joueur, fondu au bord. Chamonix, route et ville procédurale gardent l'ancien
  semis. Texture 512 × 256 de DONNÉES (r = part éclairée par le haut, g =
  liseré, a = opacité ; plus de colorSpace sRGB) : lobes + choux-fleurs, bords
  mordus par un bruit, base fondue. Couleur composée dans le shader : lumière
  teintée par `sunTint`, ombre prise au ciel (`midColor`), contre-jour (côté du
  soleil), PERSPECTIVE AÉRIENNE (fondu vers `horizonColor` avec la distance et
  près de l'horizon) — uniformes du dôme partagés par référence. Toujours 4
  draw calls. Vérifié de jour aux paliers Bas et Moyen ; pas de nuit, ni à
  Chamonix. L'heure `couchant` du banc photo n'existe pas (rend le jour).

### Routes des bois et Palais Saint-Pierre (21/12/2026, suite de la carte blanche)

- ROUTES DES BOIS (cityReal.js, juste avant le théâtre) : un tronçon de rue
  carrossable (≥ 5,5, hors voies rapides) des collines (sol > 6 m × KH) sans
  AUCUNE façade en vis-à-vis des deux côtés (`road.fd` infinis, roadfit.js)
  perd ses trottoirs de ville de 2 m : accotement de 50 cm. Vues d'en haut, les
  montées de Fourvière sortaient en larges rubans clairs dans le bois.
  `ctx.routesDesBois` (~1 540 tronçons). Sentiers des parcs des collines
  (greens.js `buildPaths`, sol > 8 m) : terre battue sombre (`_terre`) au lieu
  du stabilisé clair. Reste clair : le chemin pavé du Rosaire (rue de classe
  < 5,5, pavés de pierre).
- PALAIS SAINT-PIERRE (`buildPalaisSaintPierre`, monuments.js ; `DEFS`
  `palais-saint-pierre`, POI 🖼️) : quatre ailes en pierre de taille
  (`classicFront` sur les 4 façades extérieures et les 4 du cloître, travées
  plus larges dedans), toits de tuiles bas, belvédère côté Terreaux, jardin du
  cloître (pelouses, allées, bassin, statue). Aire mini 1 500 (l'emprise fait
  7 600 m² réels). Mesuré : `stpierreair` Moyen 356 appels / 2,03 M, Bas 327 /
  1,31 M. Lieux `stpierre`, `stpierreair`.
- Nuages vérifiés de nuit (Moyen, Carnot) : silhouettes sombres, pas d'erreur.
- CHEMIN DU ROSAIRE ET TOITS DE TUILES (21/12/2026, « le chemin du pavé et le toit de
  tuiles du palais ») : le trait blanc qui serpentait sous la basilique n'était ni une rue ni
  une allée OSM mais le lacet INVENTÉ de `buildParcRosaire` (cityReal.js, sable clair 0xcfc4a5,
  3,5 m) — stabilisé à l'ombre 0x7a705e, 2,5 m. SENTIERS DES BOIS (buildOsmRoads) : un tronçon
  de classe < 5,5 des collines (sol > 8 m) sans aucune façade (`road.fd`) n'est plus pavé de
  mur à mur mais en terre battue de 2,6 m au plus (maillage `sentiers-bois`, ~69 000
  triangles pris aux pavés, `ctx.sentiersBois`). TUILES DES MONUMENTS (monuments.js) :
  matériau `tuile` (`tuileTexture` : canvas 512 px pour 8 × 6,4 m, rangs de 40 cm, tuiles
  nuancées une à une à graine fixe, lichens) + `tileRoofGeo(len, wid, h, hip, kk)` (UV en
  mètres, u le long de la gouttière de chaque pan et de chaque croupe, `keepUV: true`) ;
  Palais Saint-Pierre : toits à 2,3 (unités du repère) avec faîtage au mortier — c'était un
  aplat orange. Mesuré : `stpierreair` Moyen 366 appels / 2,06 M ; `fourvest` Bas 282 / 0,93 M.

### Passe sur les sons (21/12/2026, demande de Polo : voitures, arbres, tonnerre)

- `client/src/ambiance.js` `createAmbiance(ctx, { controls, env, state, ville })`
  (main.js, dans `ctx.updatables`, `ctx.ambiance`) : ambiance SYNTHÉTISÉE, locale,
  aucun fichier ; boucles de bruit filtré créées une fois (quand l'audio tourne),
  seuls gains et filtres bougent, 12×/s. FEUILLES : densité d'arbres autour
  (grille de 16 m sur `ctx.arbresSon` = x, z, persistant, posé par buildGreenery)
  × rafales `ventAt()` calées sur `Date.now()` ; hiver = souffle grave dans les
  branches nues, seuls les persistants bruissent ; automne plus aigu. TRAFIC :
  4 voix sur les voitures de `ctx.trafficMoving` les plus proches (< 70 m) :
  pneus (passe-bande) + ronron (dent de scie), panoramique, Doppler léger,
  chuintement selon `roadWetness()`. Sa voiture : roulement selon la vitesse ;
  vent de vitesse (`audio.wind`, Lyon seulement — en montagne glisse.js le
  tient) aussi en jetpack / avion. RUMEUR de la ville (plus calme la nuit et
  en hauteur), CLAPOT à moins de 26 m de l'eau (`ctx.waterDistance`), OISEAUX
  de jour près des arbres (cadence par saison, corneilles l'hiver), chouette la
  nuit en forêt (`ctx.foretAt`), grillons les nuits d'été, CLOCHES (partiels
  de bourdon, une note par église : `EGLISES`) à l'aube et au soir du cycle à
  moins de 750 m d'un clocher, retardées par la distance. Montagne : vent
  d'altitude seulement. Rien dans l'arène, les poches, en tournage.
  `?noambiance` ou `localStorage lyon_ambiance = '0'` coupe ; `NIVEAU` dose
  tout ; `ctx.ambiance.stats`, `.test` (oiseau, cloche, corneille, chouette).
  TOUJOURS PAS de bruit de pluie.
- TONNERRE : `audio.thunder(prox)` — proche (> 0,45) : claquement sec + coup
  sourd ; toujours un long roulement (bruit brun en boucle, passe-bas qui
  descend) et 3 à 5 reprises en écho ; lointain = montée lente, sans claquement.
  main.js passe `1 − h / 0,36` (l'éclair tôt = proche). `getAudioGraph()` rend
  aussi `bruit` et `bruitLong` (4 s de bruit brun raccordé).
- NON ÉCOUTÉ ici (pas de sortie son) : niveaux mesurés seulement (ambiance
  ~0,02 efficace en sortie, tonnerre proche 0,41 en crête) — à régler à l'oreille.
  banc-photos lance Chromium avec `--autoplay-policy=no-user-gesture-required`
  (mesure par AnalyserNode dans un `--eval`).

### Labo (21/12/2026, Polo : « écouter et voir sans me déplacer dans la map »)

- `/labo.html` = sommaire. `/sons.html` (`src/sonsLabo.js`) : un bouton par son
  d'audio.js (tirs par arme, explosions, zombies, pas, train, pêche, interface),
  moteurs en boucle avec curseurs régime / gaz, tonnerre à 4 distances, et
  l'AMBIANCE (le vrai ambiance.js) jouée sur une fausse scène réglée par
  curseurs (arbres, persistants, voitures qui passent, chaussée mouillée, eau,
  vitesse, hauteur, nuit) ; `ambiance.regrille()` refait la grille d'arbres.
  Tout NOUVEAU son d'audio.js doit y recevoir son bouton.
- `?labo` dans le jeu (`src/labo.js`, chargé à la demande ; lien du sommaire
  avec `&nocadre`) : curseur d'heure (`globalThis.__forcePhase`), défilement
  lent / rapide, retour à l'horloge du jeu, météo imposée (`setMeteoImposee`),
  « aller à… » un POI (lâché de 30 m).
- `/destruction.html` (prototype existant) est lié depuis le sommaire.
- Pages ajoutées aux entrées de build (vite.config.js).

### Sons enregistrés (21/12/2026, Polo : « ça fait placeholder », « il faut des fichiers »)

- La règle « zéro fichier » ne vaut PLUS pour le son : sons ENREGISTRÉS en CC0
  dans `client/public/sons/*.mp3` (mono, 80-96 kb/s, ~1,6 Mo pour 32 fichiers,
  chargés à la demande). `tools/sons/recuperer.py` (ffmpeg + numpy) : manifeste
  nom → id freesound.org, télécharge l'aperçu MP3 HQ (sans compte), VÉRIFIE la
  licence CC0 sur la page, découpe (`coup` : attaque repérée ; `entier` ;
  `boucle` : raccord à puissance égale, fichier = 0,3 s + boucle + 0,3 s ;
  `pas` : n pas découpés), normalise, écrit `SOURCES-ECHANTILLONS.md` et
  `tools/sons/sources.json`. Recherche : page `freesound.org/search/?q=…&f=license:"Creative Commons 0"`
  (attributs `data-sound-id`, `data-title`, `data-num-downloads`).
- audio.js : `echantillon(nom)` (cache `ECH`), `jouer(nom, { vol, rate, pan,
  at, flou, panFin })` → false tant que le fichier n'est pas décodé : chaque
  méthode garde son ANCIENNE SYNTHÈSE en repli (`?sonssynth` la force).
  Branchés : `shotOf` (`TIRS` : arme → échantillon, hauteur, volume),
  `gunshot`, `shotgun`, `rocket`, `explosion`, `reload` (hauteur calée sur la
  durée), `footstep` / `stepAt` (4 pas), `swingOf`, `bladeHit`, `thunder`
  (2 proches, 2 lointains), `horn`, `crash`, + `audio.passage(vol, pan,
  mouillé)` et `audio.cloche(vol, pan, hauteur, at)`. Préchargement des sons
  de combat 1,5 s après le premier geste (`TOT`).
- ambiance.js : boucles enregistrées `feuilles`, `branches`, `ville`, `eau`,
  `roule` substituées au bruit filtré une fois chargées (`couche.rec`) ;
  TRAFIC = un PASSAGE enregistré par voiture qui arrive (stéréo qui balaie,
  9 s par voiture, 1,2 s entre deux), les voix synthétiques se taisent dès
  qu'il marche (`passOK`) ; cloches = échantillon accordé à la note de l'église.
- ENCORE SYNTHÉTISÉS (à remplacer par lots) : zombies, cris, moteurs d'avion /
  jet, jetpack, crissement, vent de vitesse, mortier, sifflement, néon, sirène,
  train, pêche, gravats, planches, interface (récompense, niveau, bornes).
- NON ÉCOUTÉ ici : fichiers choisis d'après titre, téléchargements et mesures
  (durée, attaque, spectre) — Polo valide à l'oreille sur `/sons.html`.
- WEBGPU (question de Polo, 21/12/2026) : pas de migration pour l'instant —
  `WebGPURenderer` ne prend ni `onBeforeCompile` ni `ShaderMaterial` ni
  `EffectComposer` (61 patchs et 52 fichiers à réécrire en TSL), et les petites
  machines visées retomberaient sur son repli WebGL2.

### Rayons de soleil dans les bois (21/12/2026, demande de Polo)

- `world/rayons.js` `createRayons(ctx, { detail, env, tint })` (main.js, juste
  après le sous-bois ; vrai Lyon seulement ; `?norayons` coupe ; `ctx.rayons` :
  `count`, `ms`, `k`, `gain`). Pas de volumétrique : des NAPPES additives ancrées
  dans le monde, une par trouée du couvert, tendues du sol vers le soleil. Le
  vertex shader les pose (axe = direction du soleil du moment, la nappe pivote
  autour de cet axe face à l'œil) ; le fragment dessine des traits fins, la
  poussière qui dérive, et renforce face au soleil (diffusion vers l'avant).
  UN maillage instancié (Élevé 300 nappes à 85 m, Moyen 180 à 66 m, Bas 90 à
  48 m), 1 draw call, rien la nuit, sous un ciel couvert ou la pluie.
- Trouées par hachage entier de cases de 5,5 m (les mêmes chez tous), là où il
  y a des arbres autour (`ctx.arbresSon`, grille de 12 m : bois, parcs,
  alignements serrés) ; ni bâti, ni eau, ni poches, ni arène, ni à plus de 60 m
  du sol.
- LONGUEUR calculée à chaque replacement (4 m de déplacement ou ~1,6° de
  soleil) : le rayon s'arrête dès qu'il sortirait du couvert (plus haut que les
  houppiers au-dessus du sol LOCAL, plus d'arbres autour) ou rentrerait dans la
  pente — sinon, sur une balme, il filait en traits blancs dans le ciel ouvert.
- MÉLANGE : hors Élevé (image 8 bits) mélange « écran » (`OneMinusDstColor`,
  `One`) — le rayon s'ajoute sur le sous-bois sombre et s'efface devant un fond
  déjà clair (ciel, façade au soleil) ; Élevé (cible HDR) : addition simple.
- Force : maximale soleil bas (matin, soir), discrète vers midi.
- Labo (`?labo`) : curseur « rayons » (`ctx.rayons.gain`) pour doser à l'œil.
- Banc : lieux `rayons1` à `rayons5` (soleil bas imposé par `__forcePhase`, à
  passer en dernier ; `rayons5` = pelouse ouverte de la Tête d'Or : aucun rayon
  ne doit y traîner). Mesuré (Moyen, balme) : +1 draw call, triangles inchangés.

### Vie des rues : passants qui discutent, téléphonent, flânent (21/12/2026, demande de Polo)

- ASSETS (Rocketbox, MIT, `tools/rocketbox/README.md`) : `public/avatars/vie_f.glb`
  / `vie_m.glb` (11 clips en plus : `talk2`, `listen`, `listen2`, `laugh`,
  `phone`, `sms`, `look`, `wait`, `stroll`, `photo`, `wave` ; ~1,3 Mo chacun,
  chargés seulement quand un passant en demande un) et 11 personnages de plus
  (`CROWD_PLUS` d'avatars.js : `female_adult_07/08/09/11/12`,
  `male_adult_02/07/09/10/11/12`, ~0,5 à 0,9 Mo chacun ; `female_adult_10`,
  voilée comme la 06, laissée de côté). La bibliothèque en a encore beaucoup
  (282 animations, 232 avatars).
- avatars.js : `group.userData.clip = '<nom>'` → à l'arrêt l'avatar joue ce clip
  (aller-retour `LoopPingPong` : pas de saut au rebouclage), `'stroll'` = démarche
  de flânerie en marchant ; `setProp('phone' | null)` = téléphone dans la main
  droite (boîte posée le long de la main, à l'échelle de l'os). Joueurs et bots
  ne chargent jamais ces clips.
- passersby.js : troupe de 26 (Élevé) / 14 (Moyen) / 6 (Bas), rôles par RANG —
  `scenes` (GROUPES de 2 ou 3 en rond au bord du trottoir, contre les façades si
  la place y est : la parole tourne toutes les 3 à 6,5 s, les autres écoutent,
  22 % de rires ; SOLITAIRES : téléphone, SMS, photo du lieu le plus proche,
  attente / regard alentour, salut au joueur qui passe à moins de 4,2 m), DUOS
  côte à côte (`buddy`), marcheurs dont un tiers flâne. Une scène se recycle à
  plus de 110 m ou après 45 à 100 s hors du regard, jamais à moins de 14 m d'une
  autre ; les marcheurs s'en écartent côté chaussée (`p.lat`). Touché : tout le
  groupe détale (`fled`, repris par la boucle des marcheurs), la scène se reforme
  ailleurs. Taille ±5 % par passant (`p.k`), jamais deux fois le même personnage
  dans un groupe ou un duo. Modèles : 18 au palier Élevé, 8 au Moyen
  (`female_adult_12` et `male_adult_11` ajoutés au jeu léger `LIGHT`). Palier
  Bas : humains sculptés, un groupe de 2 simplement debout face à face.
  `ctx.passersby.scenes`.
- Banc : lieux `pnj0` (groupe de 3), `pnj1` (groupe de 2), `pnj3` (4e scène :
  SMS au Moyen) — le script attend les avatars, se téléporte pour faire
  reformer les scènes, puis se place devant ; ~2 min par lieu. Planche de
  contrôle des modèles et des clips : script Playwright sur `/labo.html` qui
  importe avatars.js (`buildAvatar`, `userData.clip`, `setProp`).
- PAS ENCORE : monter en voiture, ramasser, s'asseoir sur un banc avec un
  journal, boire en terrasse ; les PNJ causeurs et les marchands n'ont pas ces
  clips ; les autres joueurs ne voient pas les mêmes scènes (local, comme les
  passants).

### Retours de Polo du 21/12/2026 (tablette, palier Élevé) : sol en aplats, doubles pistolets, parapluies, troncs, Saint-Jean, fontaines

- SOL SANS TEXTURE (aplats gris / verts à Bellecour, Saint-Jean, Fourvière) : le
  matériau du sol comptait 17 TEXTURES au palier Élevé (16 + la carte des ombres
  de ville ajoutée le matin) ; les GPU à 16 unités (iPad) perdent la dernière →
  carte d'occupation illisible, ni matières ni dallage. Ramené à 13 : canopée et
  forêts dans UNE texture RGBA (`uCanopy`, B = forêt ; plus de `uForet`), et
  `material.userData.leger` (posé sur le sol, lu par enhance.js) = copie PBR sans
  relief ni rugosité tirés de la texture ni texture de détail. RÈGLE : aucun
  matériau au-dessus de 14 textures. Contrôle : `node tools/banc-photos.mjs
  --palier=eleve --lieux=carnot --eval=tools/eval-textures.js` (liste des
  programmes à 9 textures et plus). NON reproduit ici (le rendu logiciel a 32
  unités) : cause établie par le décompte, à confirmer sur la tablette.
- DOUBLES PISTOLETS : le pontet des deux armes était modelé à x = 0 (la pièce
  qui flottait entre les deux) — `triggerGuard(…, x)`. Le modèle est un groupe
  à DEUX sous-groupes (`userData.sides`). CHAQUE pistolet a son chargeur et se
  recharge SEUL dès qu'il est vide (`akimboRl`, weapon.js) : il plonge sous
  l'écran avec sa main (prises `GRIPS.akimbo` déplacées à chaque image) pendant
  que l'autre tire ; touche Recharger = les deux, décalés de 0,35 s. HUD
  « gauche | droite / chargeur » (4e argument de `onAmmoChange`, `ui.setAmmo(…,
  duo)`). Plus de gag ni de panne de rechargement pour cette arme. Banc :
  `globalThis.__akimboP = 0..1` fige le geste du pistolet droit. Tambours de 50
  depuis le 23/12/2026 (voir « RECHARGEMENTS »).
- PARAPLUIES (npcs.js) : tenus EN MAIN — poignée devant l'épaule droite, la
  main droite y vient par `group.userData.mains` ; `upgradeInPlace` appelle
  `av.adopt(g)` (avatars.js) pour que la cinématique inverse travaille dans le
  repère du vrai groupe. Humains sculptés (palier Bas) : parapluie au même
  endroit, bras non levé. Banc : `--meteo=pluie --eval=tools/eval-parapluie.js
  --ecran` (banc-photos accepte `--meteo=`).
- TRONCS D'HIVER : la couronne nue portait une âme de 17 cm élargie avec le
  houppier (rayon du LiDAR), plus grosse que le fût → manchon en haut du tronc.
  Âme à 7 cm, et `bareTrunkGeometry` monte jusqu'à la fourche (bas-port : idem).
- SAINT-JEAN : avec trois portails, contreforts à ±0,33 fw (plus minces), rosace
  bornée par eux (~8 m au lieu de 12), portail central entre eux, portails
  latéraux centrés sous les tours.
- FONTAINES : `world/fontaines.js` `batirFontaine(kind, { pool, jet }, o)` —
  pierre tournée (LatheGeometry) en UN maillage à couleurs de sommets, nappes
  d'eau (texture de filets qui défile, `tickFontaines(dt)` appelé par city.js),
  panaches à origine au pied. `vasques` (Bellecour ; Jacobins avec `statues`),
  `saintjean` (bassin octogonal, piédestal à quatre vasques, édicule à arcades
  et dôme, groupe sculpté inventé). Bartholdi et République inchangés.

### Fourvière d'après le terrain réel, Vélo'v, flash, matrices (21/12/2026, demande de Polo)

- DONNÉES : `client/public/fourviere.json` (relief RGE ALTI de l'IGN, 8 m, versionné ; `tools/fetch-fourviere.mjs`, action `fourviere.yml` → branche `fourviere-data`). `shared/fourviere.js` `collineFourviere` remplace le relief SRTM sur l'emprise (fondu au bord). Fichier absent = ancienne colline et ancienne ficelle. Le sol monte de 5 à 20 m : db.js recale UNE fois les tags (`meta.relief_fourviere`).
- `world/colline.js` : `planFourviere` (basilique à sa vraie place, axe tiré des quatre tours), `terrasserRues` (rues posées À PLAT en travers dans la pente : Chemin Neuf, Gourguillon, Saint-Barthélemy), `affinerSol` (cellules de 15 m coupées en 16 là où il faut, seuils 0,7 m / `tol` 2 ; trous des bouches de tunnel). Une montée / rue NOMMÉE reste pavée même sans façade. Trottoirs de l'emprise : DEUX bandes en onglet (`onglet`, cityReal.js) — d'un seul tenant, le talus soulevait la bande par-dessus la chaussée.
- Plus d'esplanade devant la basilique : place pavée à l'ouest, jardin en pente au chevet avec la porte de la CRYPTE (`world/crypte.js`, poche visitable) ; vraie esplanade au NORD (`esplanade.js`, POI `belvedere-fourviere` : partir de lui, pas de `basilique`, pour le panorama).
- `world/funicular.js` : F2 Vieux Lyon–Fourvière et F1 Vieux Lyon–Minimes–Saint-Just, tracés OSM, viaduc sur la rue Tramassac, tunnels (dessinés seulement à bord ou à moins de 160 m d'une bouche), horaire sur `Date.now()`. La tranchée des Minimes s'arrête à d = 380 : plus loin elle mange la rue de l'Antiquaille.
- `world/velov.js` : vrais vélos (finesse complète < 22 m, allégée jusqu'à 110 m), 14 stations, 70 vélos empruntables, reposables partout.
- FLASH : `placeFlash()` à CHAQUE tir (il n'était posé qu'au changement d'arme : jamais pour l'AK de départ). Banc `tools/banc-flash.mjs`.
- MATRICES : `render/freeze.js` élague `scene.updateMatrixWorld` (seuls les objets bougés ou ajoutés après coup ; les autres contrôlés 1 image sur 4), squelettes des avatars cachés sautés. Un objet déplacé à la main sous un parent figé est vu au plus 4 images plus tard. Banc : `tools/banc-cpu.mjs`.
- farCity.js : le mur invisible ignore les poches (il éjectait des traboules, du café et de la crypte).
- Lieux du banc : `fvparvis`, `fvchevet`, `fvcrypte`, `fvespl`, `fvbord`, `fvair`, `gareht`, `garebas`, `garevia`, `minimes`, `minimesq`, `stjust`, `chneuf`, `gourg`, `stbarth`, `crypte`, `ficellebord`, `velov`, `velovselle`.

### Neige, lampadaires, escaliers, rayons et nef de Fourvière (22/12/2026, retours de Polo)

- NEIGE AU SOL (atmosphere.js) : plus de seuil à 1,6 m de l'œil (c'était la ligne qui suivait la caméra) ; normale lissée du matériau quand elle s'accorde avec celle de la face, sinon celle de la face. Ce que porte la caméra est marqué `NO_SNOW` par `sansNeige` (fov.js), la voiture conduite et les cabines du funiculaire par leur matériau. À l'abri (`ctx.sousVoute`, booléen posé par basilique.js ; poches) : ni neige au sol, ni flocons, ni pluie (weather.js), ni gouttes sur l'objectif (main.js).
- FLAQUES DES LAMPADAIRES (city.js) : l'étirement sur sol mouillé se fait dans le plan de la flaque (il partait à l'horizontale : dans une pente elle couvrait tout l'écran), jamais en pente ; œil lu dans `uOeil` (cameraPosition n'est pas à jour) ; rayon réduit tant que la flaque sortirait du sol.
- ESCALIERS (pentes.js) : `libre(s)` = largeur dégagée de CHAQUE côté (`gM`, `gP`, décalage `off`) — dans une pente en travers le sol recouvrait la moitié des marches et le limon ressortait en lame. Limons plus courts quand la volée tourne. Lieux `escal1` à `escal3`.
- RAYONS DE SOLEIL : seulement dans les vrais bois (10 arbres et plus dans la case, 34 % des trouées à partir de 14).
- NEF DE LA BASILIQUE : `world/nef.js` `buildNef(ctx, k)` (appelé par basilique.js). Atlas canvas 2048 px à graine fixe (1024 au palier Bas), cases dans `C` : quatre murs (bataille navale, procession du vœu, arrivée par la Saône, nuit des lumières ; compositions INVENTÉES), abside, cul-de-four, voûte étoilée, sol de marbre, orgue, autel. UN matériau `MeshBasicMaterial` à ombres cuites dans les couleurs de sommets (nuit = cierges : teinte globale), taches de lumière des vitraux (additif, le jour), flammes en Points : 3 draw calls, ~7 300 triangles. Bâtie à la première approche (< 130 m, ~65 à 90 ms sur la machine de dev), cachée au-delà. Colliders des colonnes, bancs et autel posés tout de suite. `ctx.nef` (triangles, ms, axe). Lieux `nef1` à `nef4`, `choeur`. L'ancien halo `holy` de 24 m (rectangle pâle coupé par les murs) est retiré. La visite 360° (E) reste.
- NUAGES DU DÔME (sky.js, `h22`) : hachage ENTIER (uint). En flottants, les coordonnées du bruit (jusqu'à ~20 000 en fin de journée, `cloudTime`) perdaient leur précision : une case vue de deux voisines ne donnait pas la même valeur selon le GPU (multiplication-addition fusionnée) → cassures droites convergeant vers le zénith. Non reproductible en rendu logiciel ; écart calculé : médiane 0,03 à 1 000, 0,57 à 22 000.

### Zombies de l'invasion : ils perçoivent au lieu de savoir (22/12/2026, kit « Horde de test » de Polo)

- `world/sensZombies.js` (PUR) : un esprit par zombie (`errer` → `chercher` → `chasser`). VUE 26 m sur 120° (11 m si le joueur est accroupi ; plus large une fois en chasse), odorat à 2,6 m, temps de réaction propre à chacun. Perdu : il va à la DERNIÈRE POSITION VUE, continue dans la direction de fuite, fouille 9 s, puis erre. OUÏE : tout bruit passe par `ctx.bruit(x, z, portée)` (tir 55 m, silencieux 14, tir d'un autre joueur 45, roquette 80, klaxon 70, voiture 38, course 11, accroupi 0), position d'autant plus floue que c'est loin. Tout nouveau son fort du joueur doit l'appeler.
- `world/champFlux.js` (PUR) : l'ancien champ de flux de l'invasion, mais PLUSIEURS buts à la fois (cache de 24 champs par case, au plus un nouveau par image en plus de celui du joueur) : chacun va là où IL croit te trouver, culs-de-sac compris. `caler` (invasion.js) ramène un but tombé dans un immeuble à la rue la plus proche.
- invasion.js : ligne de vue `ligneLibre` contre les vraies formes des obstacles (accroupi derrière une voiture = invisible), alerte des voisins à 15 m, grognements situés gauche / droite, écartement entre corps, demi-tours progressifs, bandeau « 👁 N te traquent » / « 🤫 semés ». Ils sortent sur une vague odeur du joueur, plus précise à chaque vague ; ceux qui t'ont oublié sont recyclés hors du champ. Le Grand Gnafron sait toujours où tu es. Corrigé au passage : semer une mêlée faisait disparaître les zombies (`progT` montait au contact).
- L'arène (mode zombies, serveur) n'est PAS concernée. Le « traqueur » JEPA du kit n'est pas intégré (pas d'entraînement fait).
- Banc : `banc-photos.mjs --lieux=carnot,stjean --heures=nuit --eval=tools/eval-zombies.js` ; tests `tools/test-zombies-sens.mjs`. Mesuré (Moyen, 12 zombies, rendu logiciel) : ~1,1 ms par image en médiane, 2,4 ms au 99e centile, un pic de ~16 ms à la première carte des rues.

### Mesure de fluidité, nuit de survie, cathédrale Saint-Jean (22/12/2026, « vas-y, 1 puis 2 puis 3 »)

- MESURE DE FLUIDITÉ (`client/src/bancPerfs.js`, chargé à la demande) : menu ☰ → Réglages → 📊 Fluidité, menu Commandes (N), `?banc=perfs`. 30 s sur place ou trois lieux (≈ 1 min 40) : images/s sur un tour complet, ms processeur par morceau de la boucle (`state.banc`), puis UNE chose coupée à la fois ; `charge` = rendu répété pour passer sous le plafond de l'écran. Définition figée pendant la mesure (`state.definitionFigee`), clips coupés. Rapport à copier, `localStorage lyon_perfs`, rien n'est envoyé. À demander AVANT toute optimisation. `tools/test-perfs.mjs`.
- NUIT DE SURVIE : règles pures dans `shared/survie.js`, `world/survie.js` créé par invasion.js. Élimination discrète (E dans le dos d'un zombie qui n'a rien vu), bouteilles (KeyQ = A sur un clavier français, bouton 🍾 `#survie-hud`) qui attirent, alarme sur une voiture garée, REFUGES `ctx.refuges` { id, nom, x, y, z, nx, nz (vers dehors), w, h, dedans(x, z) } : six planches à clouer, une arrachée au plus toutes les 3,2 s. Salle d'arcade et cathédrale. `tools/test-survie.mjs` ; banc `--heures=nuit --eval=tools/eval-survie.js` (joue sur `ctx.refuges[0]`).
- CATHÉDRALE SAINT-JEAN VISITABLE : `world/cathedrale.js` `buildInterieurSaintJean(ctx, kit en mètres)`, appelé par monuments.js. Nef à trois niveaux, voûtes d'ogives, transept à deux roses, chœur, abside, tribune d'orgue. Deux `MeshBasicMaterial` (pierre répétée, atlas 2048 px) à ombres CUITES : ~32 000 triangles, bâtis en trois images à moins de 130 m, cachés au-delà (un fond noir ferme alors la porte). Vitraux INVENTÉS.
  HORLOGE ASTRONOMIQUE dans le bras nord : aiguille de 24 h à l'heure de l'appareil, date sur le calendrier, automates (coq, anges, garde, Annonciation) à 12, 14, 15 et 16 h ou avec E ; `audio.coq`, hymne à saint Jean à `audio.cloche`. Banc : `ctx.cathedrale.figer(t)`.
  `gothicChurch(…, { ouvert: PORTE })` : le bâti extérieur est fait de pavés pleins vus de dehors ; toute face qui passerait dans la nef est retirée (`Kit.box(…, { sans: 'EOHBSN' })`), le vaisseau est en trois tronçons au droit du transept. Aucun collider du Kit : murs en `seg`, toits et terrasses en `poly` (cathedrale.js) — un pavé droit déborde de 1,5 m sur la porte d'un édifice en biais. `ctx.cathedrale.dedans(x, z)` à tester avant de poser du mobilier (une station Vélo'v tombait dans la nef). `ctx.sousCathedrale` est combiné à `ctx.sousVoute` par basilique.js. On n'y tire pas, SAUF une nuit d'invasion. Portails refaits (voussures en creux, tympans, médaillons).
  Lieux du banc : `sjfacade`, `sjporte`, `sjnef`, `sjnef2`, `sjchoeur`, `sjrose`, `sjbas`, `sjhorloge`, `sjautomates`, `sjtransept`, `sjnord`.

### Circulation refaite (22/12/2026, priorité gameplay de la feuille de route)

- `world/reglesTrafic.js` (PUR) : `profilRue(libre, sensUnique, w, rapide)` → classe ruelle / moyenne / axe / rapide (vitesse, voitures par km de voie, poids aux carrefours, `alterne` = double sens de moins de 4,4 m libres), `feu(phase, ms)` = LE cycle des feux, partagé avec le shader de carrefours.js, `vitesseSure`, `trajetsEnConflit`. `laneLayout(…).profil` ; une rue `alterne` a UNE file centrée, sans ligne d'axe.
- traffic.js `followSpeed` : la voiture prévoit son trajet sur ~65 m (`car.path`, `car.next` = le premier) et prend la plus basse des vitesses permises ; `car.motif` dit pourquoi elle ralentit (feu, priorité, ruelle, file, autre, joueur, approche, rue). Feux par `ctx.noeudsFeux` (« x,z » du nœud → branches et phases) ; carrefour sans feu : premier arrivé, premier passé si les trajets se gênent, jamais si la sortie est bouchée ; ruelle réservée à un sens d'un carrefour à l'autre (`seg.tr`). Elle freine devant le joueur à pied. Bloquée 7 s devant une ruelle : autre rue ; 22 s : elle repart ailleurs, hors de vue.
- Apparitions (`net.spawn`) : tirées selon longueur × densité de la rue, nombre borné par les rues du coin, jamais sur une voiture, dans un carrefour ni devant le regard ou la trajectoire du joueur.
- BANC SANS RENDU : `node tools/banc-circulation.mjs [--palier=moyen] [--duree=240] [--src=<autre copie du dépôt>] [--debug=1]` (vraie carte requise). Avant → après sur 240 s, collisions entre voitures par minute : Bas 1,9 → 0,4, Moyen 4,8 → 0,4, Élevé 12,6 → 1,0 ; piéton immobile renversé 2 à 4 → 0 ; accrochages d'un conducteur tout droit à 70 km/h, Moyen 9,5 → 2,3 ; coût Moyen 0,024 → 0,048 ms par image. Tests : `tools/test-circulation.mjs`.
- RESTE : ~2 à 3 % des passages au feu se font au rouge (voiture déjà engagée ou file coincée), à Élevé des voitures se frôlent encore 2,3 % du temps ; direction, adhérence et caméra du joueur pas touchées.

### Chocs en voiture et ordre de dessin (22/12/2026, retour et relevé de Polo)

- CHOCS (`player/carPhysics.js` `impactCar`, `player/carCollide.js` `avancerCaisse`, PUR, sorti de controls.js) : l'ancienne règle freinait de 6 % par m/s d'impact à chaque sous-pas et pour chaque cercle de la caisse → arrêt net. Désormais l'élan est REDIRIGÉ le long de l'obstacle, repris une seule fois par contact (`contactT` 0,3 s) : ~98 % gardé en frôlant, ~60 % de plein fouet ; de face le volant choisit le côté ; `v.rebond` (lu par `stepCar`) tourne le nez vers la nouvelle route en 0,5 s au plus, puis le joueur reprend la main ; frein ou marche arrière l'annulent (on peut s'appuyer contre un mur). Petit obstacle (`petit` : poteau, borne) = contourné, cap gardé à ±0,4 rad. Parapet des quais : normale sur 12 sondes. Trafic : `bumpVehicle(…, other)`, jamais ramené sous la vitesse de l'autre. Tests `tools/test-chocs.mjs` ; `--tableau [--avant=<ancien carPhysics.js>]`. En jeu (Bas, 60 s à fond sans volant) : 25 chocs, 0 arrêt.
- RELEVÉ DE LA TABLETTE (Adreno 840, Élevé, définition déjà à × 0,7, avant ce lot) : Bellecour 52 i/s, rue Saint-Jean 35, esplanade de Fourvière 40 ; carte graphique limitante partout (moitié de définition : −5 / −9,9 / −12,1 ms ; décor fixe : −11,9 / −4,5 / −9,5 ms ; décor répété : −7,4 / −3,9 / −8,4 ms) ; ombres et bloom ≤ 2 ms ; tas JS 1,6 Go.
- ORDRE DE DESSIN (`render/ordre.js`, `?ancienordre`, `ctx.ordreProche(on)`) : opaques du plus proche au plus loin par tranches, matériau dans la tranche. CIEL dessiné en DERNIER des opaques (`renderOrder` 1000, profondeur 1) : son bruit n'est calculé que là où on le voit. Un opaque SANS écriture de profondeur serait recouvert par lui : le passer en `transparent` (soleil, lune). Rendu logiciel, Moyen : Bellecour −13 %, Saint-Jean −8 %, Fourvière −2 %, image identique ; Élevé à Bellecour : aucun écart mesurable. La mesure de fluidité compare l'ancien et le nouvel ordre sur l'appareil.

### Radios de Vibe Lyon (22/12/2026, morceaux Suno de Polo)

- `client/src/radios.js` (PUR) : neuf stations à l'antenne, 43 titres dans `public/radios` (MP3 112 kb/s, tous à −15,5 LUFS visés, 112 Mo ; originaux sur le Drive de Polo, dossiers « Vibe Lyon — Radios • Lot 01 » et « Lot 02 », tableau de suivi à côté, 17 titres encore à venir ; la station de rap Presqu'île, rang 2, est RETIRÉE à la demande de Polo le 28/12/2026 : ne pas la remplir, garder son rang). Nouveau lot : `python3 tools/sons/radios.py <dossier>` (reconnaît le titre, coupe les silences, règle le volume, remplit radios.js). `enOnde(n)` : titre et position calés sur `Date.now()`, les mêmes pour tous. Le rang d'une station est un code RÉSEAU (`mus` = 4 + rang, 5 à 14) : ajouter en fin, jamais réordonner. Remplacer un morceau = NOUVEAU nom de fichier (gardés un an par les navigateurs).
- `radioSource.js` `creerPoste()` : un `<audio>` lu en direct, passe-bas (vitres, murs), panoramique ; rien n'est téléchargé tant qu'il est inaudible. `music.js` s'en sert pour l'enceinte portable et celle des autres joueurs.
- `world/radiosVille.js` (`ctx.radios`) : AUTORADIO de toute voiture conduite (B, bouton 📻 ; choix gardé dans `lyon_radio`, '0' = éteinte ; sinon station de la voiture, Route du Mont Blanc hors de Lyon), entendu des autres joueurs ; ~48 % des voitures du trafic, étouffées ; ~55 % des terrasses, Café des Gones ; LE SUCRE (Sucrière, POI 🎧) la nuit, sourd du quai, franc sur le toit. La Halle Tony Garnier est absente des données de la carte : son titre passe au Sucre. Musique baissée pendant qu'on parle à un PNJ. « Musique de la ville » (☰ → Musique, menu N) coupe tout sauf son autoradio.
- `/sons.html` : tous les titres par station, francs ou étouffés. Bancs : `node --test tools/test-radios.mjs`, `node tools/banc-radios.mjs [--tactile]` (vrai jeu, horloge réelle, niveau de sortie). NON ÉCOUTÉ ici : dosages dans `NIVEAU`.

### Murs répétés et lots au palier Élevé (22/12/2026, d'après la ville de Malé de D. Vogel)

- MURS RÉPÉTÉS — ESSAYÉ, NON RETENU (branche `claude/essai-murs-repetes`, `render/mursRepetes.js`, `?murs=presquile|tout`) : un rectangle unité partagé, 50 octets par pan (bouts, pied, hauts, cellules, teinte) au lieu de ~147. Image identique, tags et ombres de ville compris. Murs de toute la ville : 40,5 → 13,8 Mo, Presqu'île 6,9 → 2,3 Mo ; mais les murs ne font que 8 % de la géométrie (518 → 500 Mo de tampons), mêmes triangles, chargement inchangé. Les gros postes : voies ferrées (~76 Mo), toits (~85 Mo).
- LOTS EN ÉLEVÉ — À MESURER : `?lots` étend `batchCityTiles` (tileBatches.js) au palier Élevé ; sans cette adresse rien ne change. Banc (rendu logiciel) : image identique, appels 553 → 441 (rue) et 903 → 636 (Terreaux), triangles inchangés, tampons ~525 → 562 Mo. Temps de rendu NON établi : comparer deux rapports de fluidité, avec et sans `?lots`. Jamais de bascule à chaud en Élevé : la ville part deux fois au GPU, l'onglet a été tué deux fois.

### « Dépendance : coco.png », énigme à deux (22/12/2026, script B de la vision, prototype)

- ENTRÉE : `?coco` (rejoint quelqu'un qui attend dans le sas, sinon ouvre un local), `?coco=CODE` (lien du bouton Inviter), `?coco=solo` (le Stagiaire guide). Rien n'est chargé ni modifié en ville sans cette adresse. Pas d'XP, aucun effet sur le jeu principal ; réussite notée dans `quests` (quête `coco`, étape 1) pour les futurs logements.
- ISOLEMENT : poche (`makePocket`) à −300 m + position réseau décalée de 300 000 + 1 000 × n° de salle (`net.setWorldOffset`) : deux duos ne se voient pas, Lyon non plus. ws.js refuse tir / coup / bombe à qui est dans une salle ; `ctx.dansCoco` coupe l'invasion de zombies.
- RÈGLES : `shared/coco-regles.js` (PUR : chemins par graine, `conseil`, partie) ; `server/src/coco.js` décide (messages `coco { a: entrer | bouton | prendre | poser | signe | levier | rejouer | sortir }` → `coco { moi, s, ev }`), chute testée sur la position du porteur à chaque tick, joueur parti = Coco revient au socle, retour par le code, salle vide effacée après 60 s.
- CE QUE CHACUN VOIT (`world/cocoPng.js`) : le porteur voit `U.uCoco` monter à 1 en 5 s (`contaminer` de `cocoDecor.js` remplace les textures case par case par le vrai `public/coco.png`) et son ami en photo plate sur faux damier de transparence ; le guide voit les dalles stables et envoie des flèches (boutons ou touches fléchées, STOP = 0), converties en direction de la PIÈCE puis tournées selon le regard du porteur. Sans porteur, personne ne voit les bonnes dalles. Trois chutes : les bonnes dalles se devinent. Échange de porteur obligatoire au relais. La contamination est désormais bornée par `absurdite(…)`, voir ci-dessous.
- DÉCOR : tout en `MeshBasicMaterial` sans brume, ombres cuites, aucune lumière : même pièce à tous les paliers. `coco.png` : dessin original, `tools/coco/dessiner-coco.py` ; fichier absent = dessin « INTROUVABLE (vexée) » et la partie continue.
- `ui/cocoUi.js` : répliques en file (sous-titre + synthèse), faux plantage (fenêtre du « Service après-vente de la noix de coco » : ne jamais imiter une vraie erreur système), diplôme PNG, légende de Team Fortress 2 PUIS la vraie histoire avec ses sources.
- Un humain sculpté remet sa hauteur à `userData.baseY` à chaque `animate` : le poser hors de y = 0 demande `baseY`.
- Bancs : `node --test tools/test-coco.mjs` ; `node tools/banc-coco.mjs [--solo] [--tactile] [--procedurale] [--palier=moyen]` joue la partie entière avec un ou deux navigateurs et 20 captures.
- V2 (22/12/2026, « garder un équilibre entre l'absurde, l'immersion et le gameplay ») : LABORATOIRE MUNICIPAL DES DÉPENDANCES. Logique à respecter pour toute réplique ou affiche : coco.png est une image de test posée là en 1998, tout Lyon s'appuie dessus, son socle chauffe, il faut la mettre au froid. Le Gardien trouve tout NORMAL (jamais de clin d'œil au joueur).
  ABSURDE PROGRESSIF : `absurdite(tour, u, chutes, porteur)` (règles, pur) est la SEULE source : elle suit l'avancée dans la salle (≤ 0,35 dans la 1re zone, 1 à la fin de la 2e) et pilote textures, mobilier au plafond, musique qui se dérègle, mots des dalles.
  CONTRÔLE VISUEL (2e zone) : barrière à `VERROU_U`. Le symbole n'est envoyé QU'AU PORTEUR (instantané par joueur, `sym`), les quatre leviers ne se tirent que par l'autre ; mauvais levier = le symbole change. Rien de secret ne doit partir dans l'instantané du guide.
  DALTONISME : une dalle stable = claire + cadre épais + coche + « STABLE », une dalle instable = sombre + hachures + croix + mot ; tableau d'état : forme + couleur. Ne jamais distinguer deux choses par la couleur seule (contrôlé en gris et en deutéranopie).
  RECOMMENCER : tout de suite seul, accord de l'autre sous 25 s à deux (`voter`) ; tout minuteur du client passe par `apres` et est annulé au recommencement et à la sortie. Reconnexion : même salle, même rôle (repéré par playerId).
  RÉVÉLATION : table `SCENE` de cocoPng.js (secondes depuis la victoire) — noir et silence, lampes une à une, le mur du fond s'ouvre sur la maquette de Lyon qui se rallume, ce laboratoire en miniature avec deux pions qui bougent comme les joueurs, Coco géante au-dessus, diplômes à l'imprimante. L'alcôve (`FOND`) et la maquette ne sont dessinées qu'à la fin.
  LUMIÈRE : analytique, dans `contaminer` (`uLampes` : 9 rampes de 7 m, `uSpot` : halo de Coco), aucune vraie lumière. SON : `cocoSon.js`, tout synthétisé, à écouter sur `/sons.html` (section 🥥). NON ÉCOUTÉ ici.
  Banc : `window.__game.coco.avancer(sec)` saute dans la mise en scène. Suites et logements : `docs/COCO.md`.

### Téléphone GPS et activités (22/12/2026, PR #55 de ChatGPT, relue et corrigée)

- `ui/phoneGps.js` (PUR) + `phoneGps.css`, branchés dans `ui/map.js` : la carte M s'ouvre en PLEIN ÉCRAN et peut se réduire en téléphone ; le dernier choix est retenu (`lyon_carte_taille`). ACTIVITÉS : `activityCategory(poi)` range les POI d'après leur id (une nouvelle activité = son id dans une des expressions ; jamais un lieu secret), `listActivities` ne garde que le plus proche de chaque nom.
- MINI-GPS (`world/guide.js`, `#guide-hud.phone-gps`) : en haut à GAUCHE (à droite il passait sous les boutons tactiles), sous l'encart de quête, réduit à la flèche et la distance quand la hauteur manque (`.compact`). La colonne dorée sur la destination est là pour tout le monde. LUNETTES GPS après 10 destinations différentes guidées (`vibevps_gps_v1:<compte>`, local) : flèche et distance en haut au centre, comme avant.
- `ctx.guide.go({ … })` sans `phone: true` (train, course) garde le bandeau d'origine.

### Test de charge du serveur (22/12/2026, feuille de route P0)

- `node tools/charge/lancer.mjs [--scenario=ville|foule] [--paliers=…] [--duree=20] [--src=<autre copie>] [--arrivees=N] [--lents=N]` : copie isolée du serveur (base vide, IA coupée), faux joueurs qui envoient ce qu'envoie le vrai client, s'arrête au premier seuil franchi. `mouchard.mjs` mesure le tick de l'intérieur (reconnu à ses 66 ms : à suivre si `TICK_MS` change). Résultats : `docs/perf/charge/RAPPORT.md`. À relancer après tout changement de ws.js ou arena.js.
- `server/src/etats.js` (PUR) : ligne de `states` écrite une fois par tick, zéros de fin omis (nouveau champ = en FIN, 0 = absent, lu avec `?? 0`), ligne inchangée non renvoyée sauf dans l'arène (killcam) et au tour lent. Ne jamais compter sur un flux régulier d'états d'un joueur immobile.
- `server/src/fichiersGz.js` `envoyerGz` : gros fichiers compressés une fois, en mémoire. Ping WebSocket toutes les 25 s : une connexion muette est coupée. Message entrant : 256 Ko au plus.

### GPS aérien (22/12/2026)

- `world/guideVol.js` (PUR, `tools/test-guide-vol.mjs`) : en vol (`vol` = jetpack, avion, parachute, chute libre) à plus de 5 m du sol LOCAL pendant 0,5 s, le guidage donne le cap direct et la distance à vol d'oiseau (`↓ 90 m` au-dessus du but) ; retour aux rues sous 2 m. Pas d'arrivée annoncée à plus de 25 m du but en hauteur. Flèche = cap de la CAMÉRA en vol. `ctx.guide.aerien`. Itinéraires à pied inchangés.
- `controls.position.y` = les PIEDS (la caméra est 1,62 m au-dessus).

### VTT dans la vraie ville, GPS qui tourne avec le regard, arbres lointains (22/12/2026, retours de Polo)

- COURSES DE VTT (`world/vtt.js`, `ctx.vtt`, `ctx.courseVtt`) : elles se courent DANS la ville, plus dans une scène à part (`sarra*.js` supprimés). Trois tracés : la Sarra (piste terrassée dans le relief IGN, `world/pisteVtt.js`, PUR : 457 m, −61 m, six bosses, virages relevés ; `ctx.pisteVtt`, sol affiné par `affinerSol`), Fourvière → Saint-Jean par les escaliers, Les Pentes → Terreaux. Physique pure `world/vttPhysique.js`, vélo `world/vttModele.js`, records `lyon_vtt_<id>`, scores `vtt-<id>`. `?sarra` y mène.
  Pendant une course : jetpack coupé, zombies en pause, tirs refusés par le serveur (bits `eq` 64 VTT et 128 course) ; les autres voient le vélo et le pilote. Un vélo ne sert à rien en l'air : l'essai de décollage regarde 0,11 s devant.
  Bancs : `node --test tools/test-vtt.mjs` ; `node tools/banc-vtt.mjs [--courses=0,1,2] [--photos=course:abscisse:dos|bord] [--tactile] [--eval=a.js,b.js]` (pilote automatique dans le vrai jeu ; dans un script, `__tout(false)` coupe le rendu entre deux `bancStep()`).
- TÉLÉPHONE GPS : `ui/miniGps.js` — la carte TOURNE avec le regard, la flèche du joueur ne bouge pas (70 % de la hauteur), échelle calée sur la suite du trajet. Téléphone tenu en bas, un peu à droite du centre, à gauche des boutons tactiles (`placer`, guide.js). Remplace la position en haut à gauche. `tools/test-mini-gps.mjs`.
- ARBRES LOINTAINS : `world/arbresLoin.js` ne dessine plus d'imposteur à la main : au chargement, l'arbre 3D est PHOTOGRAPHIÉ sous quatre hauteurs de vue (atlas + masque de neige) et posé sur UN panneau tourné vers l'œil, éclairé comme le vrai et de la même teinte d'instance ; fondu tramé croisé entre 124 et 150 m (`fonduProche`). Changer le modèle 3D change donc le lointain tout seul. `Material.clone()` ne copie pas `defines` : les reposer.

### coco.png V3, vraies voix, point d'interaction (22/12/2026, retours de Polo après essai)

Remplace, dans la section « Dépendance : coco.png » : la fin, le faux plantage (retiré), les personnages sculptés, la synthèse vocale et les bulles.

- PARCOURS (`shared/coco-regles.js`, L = 60) : sas → socle → dalles A → relais → dalles B et leviers → PORTE TIMIDE (`oser` : elle s'ouvre quand tous ceux de l'antichambre lui tournent le dos) → pièce susceptible → « supprimer ? » (phase `choix`, `FINAUX`) → `fini`.
- MAUVAIS CHOIX (`EFFETS`, champ `effet`) : serveur → `negatif` (filtre CSS sur le canevas, 14 s) ; corbeille → `renverse` : tout le DÉCOR tourne de π autour de son axe (`decor.renverser`), le joueur ne bouge pas ; interrupteur au plafond. Aucun autre endroit du jeu n'est touché.
- CHUTE (`world/cocoFosse.js`) : on tombe vraiment (`ctx.rideFollow`), puits de 16 m vu par le trou (`U.uTrou` : `discard` dans le sol), serpents dans le vertex shader. Minutage UNIQUE dans les règles (`FOSSE_MS`, `MORSURES`, ms depuis la chute) : relevé face à la porte, le tigre sort, la 1re morsure renverse, corde acceptée dès `corde` (l'AUTRE, du bord) ; à `mort`, `mourir` ramène tout le monde au début (mêmes chemins, `morts`). Seul (ou l'autre parti), la corde tombe toujours à `solo` ; la première fois, le Stagiaire jette d'abord la corde ENTIÈRE.
- CHEMINS en S (`chemin`) : deux traversées en sens inverse, séparées par un rang droit (sur deux rangs voisins elles se recouvriraient : on filerait tout droit). Les dalles sont ternes jusqu'à l'arrivée du PORTEUR (`armee`, local) : il passe en premier. Le Stagiaire marche dans vos pas (`piste`), jamais devant. Au bord, baisser les yeux = se pencher.
- FIN (`SCENE`, cocoPng.js) : supprimer coco.png ne casse RIEN (comme dans la vraie histoire de Team Fortress 2) ; le Gardien se fige à plat : l'image de test, c'était lui. Ne pas l'annoncer avant `figer()`.
- PERSONNAGES : avatars Rocketbox seulement (`GARDIEN`, `STAGIAIRE`), pris dans le jeu léger. `world/cocoPhoto.js` `photographier(renderer, groupe, nom)` = photo détourée du vrai avatar (ami vu par le porteur, Gardien).
- MAQUETTE (`world/cocoMaquette.js`) : les VRAIS immeubles (`ctx.mapGeo.bld`, hauteurs `h`), relief et fleuves du jeu au 1/480 ; bâtie à la phase `choix`. Devant, `reduire` = les vrais maillages de la salle, réduits. Un maillage ajouté au local AVANT « Le fond » y apparaît tout seul.
- VOIX ENREGISTRÉES : `shared/coco-textes.js` = SEULE source des répliques (jamais de nom de joueur dedans). `.github/workflows/voix.yml` → `tools/voix/generer.py` (Qwen3-TTS, Apache 2.0 : un timbre inventé par personnage, chaque prise réécoutée par transcription et refaite si le texte s'entend mal) → branche `voix-data`, à recopier dans `client/public/voix/coco/`. `test-coco.mjs` échoue si une réplique a changé sans sa voix. `audio.voix(nom, { cave })` ; jamais de repli sur la voix du navigateur. Pour un autre lot de répliques écrites : même procédé.
- POINT D'INTERACTION, dans TOUT le jeu : `ui.setPrompt(texte, ou, autres)` (hud.js) — petit rond posé sur l'objet, qui grossit et dit l'action quand on le regarde (`viser`, main.js) ; `it.y` = hauteur du point (sinon 1,05 m au-dessus des pieds). Plus de boîte « ▶ JOUER ». Véhicules et objets sous soi : texte simple en bas.
- INTERFACE de la salle : sous-titres de film (couleur par personnage), consigne qui s'efface après 6 s, aucune boîte.
- Voix de Coco : timbre choisi parmi huit prises par `francais()` (generer.py, log du rapport français / anglais entendu par Whisper) ; prises gardées en `essai_C_*.mp3` sur `voix-data`, à ne PAS recopier dans le client.
- Banc : `node tools/banc-coco.mjs --palier=bas` (deux joueurs, le second en ville procédurale : deux vraies villes ne tiennent pas en mémoire, le processus graphique redémarre et les textures sortent noires) ; `--solo --palier=moyen` pour les images.

### Fluidité tablette, intérieurs, courses balisées (22/12/2026, relevé et captures de Polo)

- INTÉRIEURS (`render/interieurs.js`, `ctx.interieurs` rempli par basilique.js et cathedrale.js) : le temps du rendu, sous la voûte, ne partent au GPU que la salle, ce qui est à moins de 45 m, et ce qui se voit à travers la grande porte si elle est dans le champ. Élevé, basilique : 1 194 → 44 appels, 2,99 → 0,15 M triangles, image identique. Un nouvel édifice visitable = une entrée `{ dedans(p), porte, nx, nz, demi, h }`. `__game.interieurs.coupe` pour comparer.
- DÉFINITION ADAPTATIVE (main.js) : quand la carte graphique limite (`cpuMs` < 72 % de l'image), la définition qui tiendrait ~52 i/s est prise d'un coup au lieu de crans de 0,1 toutes les 10 s, et retenue par palier (`lyon_definition`, tactile). Avant elle : occlusion coupée, puis anticrénelage ×2. Un relevé pris juste après le chargement est donc à définition pleine : comparer deux relevés à définition égale.
- `post.regler({ samples, compact })` : cible de la scène en R11F_G11F_B10F (4 octets au lieu de 8). Gains à lire sur l'appareil : lignes « anticrénelage » et « couleur compacte » de la mesure de fluidité.
- REFLETS SEULS au palier Élevé (farCity.js) : passages 3 fois plus petits, un sur trois images, tous les 110 m.
- COURSES DE VTT : tracés urbains dans `world/tracesVtt.js` (PUR ; `presTrace` écarte arbres du LiDAR et sous-bois). `creerBalises` : flèches au sol, panneaux à chevrons, faisceaux sur la prochaine porte, repère à l'écran avec la distance. Départ de Fourvière sur la terrasse de la crypte (`version` = nouvelle clé de record), second râtelier sur l'esplanade. Une interaction au sol doit vérifier la hauteur du joueur (`auSol`).
- CHOCS ADOUCIS (`impactCar`) : de plein fouet −56 % de vitesse, le nez fait la moitié du chemin ; une autre voiture (`voiture`) se contourne, cap dévié de 20° au plus.
- Un VÉLO n'a pas de moteur (`audio.roueLibre`) ; le son `car` a plu pour de futures motos.

### coco.png vu de la ville : la cabine et la porte de service (23/12/2026)

- Chemin du joueur : la cabine de Bellecour (près de la salle d'arcade) SONNE → on décroche → le Gardien donne rendez-vous → porte de service derrière la salle d'arcade, deux boutons à 5,2 m l'un de l'autre. `?coco`, `?coco=CODE`, `?coco=solo` marchent toujours. Dehors, RIEN d'absurde (règle de Polo : la folie reste dans la salle) : mobilier urbain, ton administratif.
- `shared/coco-ville.js` (PUR) : cadence de la sonnerie (45 s après l'arrivée, à moins de 46 m, 7 coups puis 80 s de calme ; plus jamais une fois l'appel entendu ou l'épreuve réussie), `partenaire` (deux personnes différentes, un bouton chacune, 1,8 s, 14 m).
- `world/cocoVille.js` (Lyon seulement, `window.__game.cocoVille` avec `?debug`) : modèles, appel (combiné en main par `ctx.armsHold`, câble en maillons instanciés), interphone, entrée. `cocoPng.js` n'est chargé qu'en entrant (`startCoco(ctx, { …, demande, surEntree, surSortie })`), une seule poche réutilisée (`ctx.pocheCoco`), on ressort devant la porte.
- Serveur : `coco { a: 'porte', b: 0 | 1 }` → `coco { porte: { b } }` aux voisins, ou `coco { porte: { code } }` aux deux (local réservé 30 s). `GET /api/quests` → `coco` (1 = réussi).
- Voix `v_*` (téléphone) et `i_*` (interphone) dans `shared/coco-textes.js`, passées par `audio.voix(nom, { tel: true })`. Sons CC0 : `audio.tel('cloche' | 'decroche' | 'raccroche')`, `audio.interphone()`.
- Repère de la salle d'arcade : `ctx.arcadeRepere` { monde(x, z), yaw, w, d }.
- MURS (controls.js) : on ne se pose plus sur un collider `seg` / `obb` si l'on ne vient pas d'au-dessus (un contact arrondi posait le joueur sur le toit), et un grand pas (20 images/s en sprint) ressort par la face d'où l'on vient. Les murs de la salle d'arcade portent leur vraie forme (`obb`).
- Banc : `node tools/banc-coco-ville.mjs [--duo] [--photos] [--nuit] [--tactile] [--palier=moyen]`. Lancer les tests avec `node --test tools/test-*.mjs` (avec `tools/*.mjs`, tous les bancs partent).

### Retours sur la cabine, bandes au sol, mains (23/12/2026, Polo sur tablette, collègue sur S26 Ultra)

- BANDES NOIRES EN POINTILLÉ AU SOL : l'OCCLUSION (`render/ao.js`). À demi-résolution, le centre d'un pixel tombait à la frontière de deux lignes de la profondeur ; selon l'arrondi du GPU et la taille de l'image, une ligne lisait sa voisine. Reproduit sur un sol plat : 1412 × 1064, 16 % de pixels assombris à tort, 0 après. Toute lecture de la profondeur se fait par `texelFetch` et la position est reconstruite depuis CE pixel. Les machines puissantes en voyaient plus parce qu'elles gardent l'occlusion. En montagne elle reste coupée (`aoOn = !VILLE`) : c'était sans doute la même cause, à réessayer.
- PASTILLE D'INTERACTION (hud.js `onPromptTap`) : un toucher bref (< 600 ms, < 14 px), plus le simple contact — glisser le doigt depuis la pastille pour regarder déclenchait l'action, partout dans le jeu.
- CABINE : vraie sonnerie à cloche (Western Electric 500, CC0), trois fois plus forte ; après TOUT appel (même rappel, même mission finie), panneau « On y va ? » (guidage, ou entrée directe seul / à deux) ; on peut s'éloigner de 4,5 m sans raccrocher.
- MAINS (`player/arms.js`) : une coque par jointure (l'ancienne plaque d'un bloc flottait en barre), gant plus clair, manchette d'un seul tenant par-dessus la manche (`manchetteGeometry`, plus d'anneau de peau), pose `repos` les mains vides (l'index ne pointe plus). `GANT` d'avatars.js suit la même teinte.
- FÊTE DES LUMIÈRES : lumignons retirés. RÈGLE : un `PointsMaterial` sans `map` dessine des CARRÉS.
- Voix de Coco : celle en place est la bonne ; l'autre timbre est gardé dans `tools/voix/reserve/`.
- Un son REMPLACÉ prend un NOUVEAU nom de fichier (les navigateurs gardent l'ancien).

### Salle d'arcade, idées et bugs, prises en main (23/12/2026, retours de Polo)

- SALLE D'ARCADE (`world/arcade.js`) : deux familles à ne jamais mélanger. « À JOUER ICI » (murs nord et est, îlot) = meubles d'arcade, SEULEMENT les jeux jouables sur place (`estJouable` de shell.js ; les autres lignes de la table `games` ne sont que des classements). « DÉPARTS » (mur ouest) = totems à affiche, `world/departs.js` : arène, VTT, voiture, Grands Prix, défis, Chamonix → un choix, puis « m'y emmener » ou « me guider ». Une nouvelle course s'annonce dans `ctx.courses.<nom>` ({ x, z, partir, enCours, abandonner }) et s'ajoute à une liste de departs.js.
- PLUS D'ANNEAU DE DÉPART EN VILLE : ni celui du Grand Prix (il traversait la salle), ni celui de l'arène au pied de Louis XIV, ni l'accès par la zone du Roi de la colline (la zone reste, l'arène ne s'ouvre que de sa borne : `ctx.entrerArene`). L'anneau du Grand Prix du ciel n'apparaît qu'aux commandes d'un avion. Abandonner : `#abandon-course` ou Retour arrière.
- IDÉES ET BUGS : `server/src/idees.js` (tables `ideas`, `idea_votes`, `notices`), `ui/idees.js`, panneaux de la façade peints par `peindrePanneaux`. Statuts nouveau / prevu / encours / fait / refuse, décidés par un admin DANS le panneau ; tout changement prévient l'auteur (`avis`, rejoué à chaque connexion jusqu'à « Super ! »), « fait » le crédite. Texte passé par `filterChat`, ⚑ = `report` kind `idee` (3 signalements = masqué). `LYON_DATA` = dossier de base à part (tests).
- MINI-JEUX : la manette tactile envoyait chaque appui DEUX fois (window et document) : à Tetris un quart de tour devenait un demi-tour. Un seul `dispatchEvent`, sur le document. Direction tenue = répétée ; A ou B relance après une partie. Bancs : `tools/test-bornes.mjs`, `tools/banc-bornes.mjs`.
- PRISES EN MAIN (`tenir`, arms.js) : `GRIPS[id].r.tient = { axe, dos, pose: 'poignee' | 'manche' }` — `pos` est alors un point de l'AXE de la poignée, la main s'oriente dessus et le POIGNET se plie, l'avant-bras garde sa direction. Tous les fusils à poignée, marteau et bâton (tenus d'UNE main, dressés : `REPOS` de melee.js). Au bout d'un pivot (marteau, bâton) la main tourne EN CONTINU autour du manche pour que le poignet reste dans le prolongement de l'avant-bras (borner cet angle faisait sauter le bras pendant les balayages ; contrôle : `window.sauts(id, coup)` de banc-mains.html). Pompe et Kar98k : main sur le flanc DROIT de la crosse, avant-bras dessous, la crosse se voit jusqu'à l'épaule. Contrôle sous quatre angles : `node tools/banc-mains.mjs ak,marteau@0.45@1` (arme@instant@coup) → /tmp/mains.
- GESTES D'ARME (`player/gestes.js`, PUR, `tools/test-gestes.mjs`) : POMPE du fusil à pompe (`userData.pompe` du modèle, cuite à part) ramenée et repoussée par la main gauche après chaque coup, douille éjectée à ce moment ; dernier coup : au début du rechargement. LANCE-ROQUETTES chargé par la BOUCHE : la roquette est la pièce amovible (`userData.mag`), partie avec le tir ; le tube se lève (`tubeLeve`), la main gauche l'enfile (`mainRoquette`, `RELOAD_KIND` 'roquette'). Sons `audio.pompe`, `audio.rechargeRoquette`. Marteau : plus d'estoc ; bâton : estoc couché vers le réticule. LAMES vers l'avant (épée, couteau, dagues, lance) : `tient.sabre` : la main suit l'avant-bras pendant le coup (l'alignement automatique du marteau les prenait du mauvais côté). Banc : `node tools/banc-gestes.mjs <dossier> pompe,bazooka` (vrai weapon.js, images datées).
- POINGS FERMÉS (23/12/2026) : pose `manche:<rayon>:<biais>` (arms.js) — chaque phalange se plie jusqu'à toucher un manche de ce rayon (`fermer`), le pouce se couche par-dessus (`pouceManche`) ; `biais` = manche en travers de la paume (0,5 pour une lame tenue devant, 0,3 marteau et bâton). Mettre le VRAI rayon du manche du modèle. RPG : porté sur l'épaule (recul dans weapon.js, annulé quand le tube se lève), poignée avant éloignée, bras gauche qui vient de la gauche. `banc-gestes.mjs` accepte n'importe quelle arme (au repos).
- DOUILLES : `EJECTION` par arme (weapon.js), corrigées du champ de l'arme (`viewmodelK`) ; doubles pistolets = la culasse de celui qui tire.
- PONTS (`merge`, realBridges.js) : deux ponts voisins de noms différents ne fusionnent plus. Kitchener-Marchand était avalé par l'autoroute, sa rue finissait dans la Saône et La Choulans partait de l'eau. PARKOUR : absent de la vraie ville depuis l'échelle 1:1 (chaîne de toits trop courte) ; toutes les chaînes possibles sont essayées.
- Banc : `node tools/banc-arcade.mjs [--tactile] [--armes]` lance chaque borne de départ dans le vrai jeu.

### Conduite et motos (23/12/2026, feuille de route)

Remplace, dans « CONDUITE (10/12/2026) » : freins de 44 m/s², « power slide » plein gaz + plein volant, réglage « nerveux ».

- `stepCar` (carPhysics.js) : freins qui mordent en ~0,1 s (`brake`, 23 m/s² ; 100 → 0 en 15 m, c'était 8), lacet borné par l'adhérence en travers (`latMax`, sinon 3,3 × grip), volant plus lent quand on file, freiner élargit, lever le pied referme. DÉRAPAGE SEULEMENT VOULU : frein à main, ou appel (frein puis gaz en braquant) ; La Choulans (`hillDrift`) garde le sien. `v.sol` = `ctx.adherence(x, z)` (driveFx.js : pluie −20 %, neige −25 %). Chiffres : `node tools/banc-conduite.mjs [--avant=<ancien carPhysics.js>]` ; bornes : `tools/test-conduite.mjs`.
- CAMÉRA (`chaseCam`) : devance le virage, s'éloigne à l'accélération et se rapproche au freinage, hauteur lissée, suit la pente, jamais sous le sol, champ + 11° à fond ; un doigt ou la souris tourne AUTOUR de la voiture, elle se replace seule. Joystick : courbe fine au centre. Compteur `#compteur-auto`.
- MOTOS : `world/motoModele.js` (roadster inventé, 4 teintes, en pièces ou garé en deux finesses), `world/motos.js` (`ctx.motos` ; ~130 garées près des lieux et des arceaux à vélos, prises et reposées comme les Vélo'v, non synchronisées). Le véhicule porte `moto: true` et `poser(dt, pos)`, appelé par controls.js juste AVANT la caméra : machine, pilote (`ctx.selfPose.moto`) et mains au même instant. À bord (H / CAM), le corps est caché, `ctx.armsHold` tient le guidon. Moteur de la voiture à 1,38 fois la hauteur (`audio.engineTon`).
- Réseau : `veh` 1 + `vt` = rang de `'moto'` dans CAR_KINDS + `vc` = teinte ; inclinaison et roues déduites du mouvement (equipement.js). Un ancien client voit un cabriolet. Une moto n’entre pas dans La Choulans.
- Banc en jeu : `node tools/banc-moto.mjs [--quoi=moto|voiture] [--palier=moyen] [--nuit]` (pilote automatique sur une vraie rue, photos de dos, penché, à bord, garée, vue d'un autre joueur).

### Motos sur la route des Alpes (23/12/2026, demande de Polo)

- `world/machine.js` `creerMachine(ctx, { vmax, acc, vmaxMoto, accMoto })` = la machine du joueur hors de la ville, voiture OU moto, même interface (`choisir`, `garer`, `prendre`, `lacher`). Sert à la grille de la route (`routeAlpes.js`) et aux arrivées par un tunnel (`voitureArrivee.js`). `passable(v)` dit ce qui peut changer de monde, `teinteDe(v)` sa couleur. `world/motoConduite.js` = la conduite de la moto (pose, pilote, mains), commune avec `motos.js`.
- Le modèle et la teinte suivent dans les deux sens (Lyon, route, Chamonix). Records et classements À PART : `lyon_route_alpes_moto`, jeu `route-alpes-moto`.
- `vitesseDePointe` (carPhysics.js) = la vitesse vraiment atteinte ; `maxSpeed` ne l'est jamais (air et roulement). Les km/h affichés au choix de la machine en viennent.
- CHAUSSÉE DES MONDES DE MONTAGNE (montagne.js) : `ctx.terrainHeight` rend le DESSUS du ruban (14 à 17 cm au-dessus du relief `H` : les roues s'y enfonçaient) ; travers en onglet, sommets partagés d'un tronçon à l'autre (la neige perçait en lignes blanches).
- Bancs : `node tools/banc-route.mjs [--quoi=moto|coupe…]` (pilote automatique sur les 12 km), `node tools/banc-cadre.mjs --quoi=moto` (aller-retour complet par les tunnels).

### L'hypersportive (23/12/2026, images de Polo → Meshy Pro)

- PREMIÈRE voiture qui est un FICHIER : `public/voitures/hypersportive.glb` (2,6 Mo : caisse + une roue avant + une roue arrière) et `-loin.glb` (0,7 Mo, d'un bloc). Dessin original, jamais de marque. Recette Meshy → jeu : `tools/voitures/` ; images et cotes : `docs/refs/voitures/`. Téléchargée une fois EN JEU et à portée, jamais au chargement.
- `world/hyperModele.js` : `habiller(rig)` pose le modèle sur le rig ordinaire de `createCarRig('hyper')` — tout le reste du jeu ne voit qu'une voiture de l'atelier (`SPECS.hyper`). `rig.setInterieur(on)` (driveFx.js) : dehors la coque du modèle, à bord l'habitacle de l'atelier (la coque est pleine). Phares et feux lus dans la texture par le shader (gris à l'avant, rouge à l'arrière). Hors Élevé : Lambert + reflet du ciel, sans carte de métal.
- `world/hyperVille.js` (`ctx.hyper`) : UN exemplaire sur Bellecour, à ~30 m de la salle d'arcade, POI 🏎️. Local, reste où on la laisse. Code réseau `hyper` en FIN de `CAR_KINDS`. Ni dans le trafic, ni garée ailleurs, ni au choix de la route des Alpes (elle y passe par le tunnel).
- MOTEUR (`audio.engineStart('hyper')`) : `sons/hyper-*.mp3`, CC0, fabriqués par `tools/sons/hyper.py` (une montée en régime ramenée à hauteur constante, puis recousue en boucle de 6 s) : ralenti, vrai V12, plein gaz ; coup de gaz au démarrage. Sept rapports, 54 → ~320 Hz. Bouton sur `/sons.html`. NON ÉCOUTÉ ici.
- PIÈGE d’un modèle importé : un sommet à normale ou tangente NULLE = pixel invalide = écran NOIR au palier Élevé (bloom). `reparer()` les refait au chargement, le shader a un garde-fou ; à garder pour tout prochain modèle.
- Montants de TOUTES les voitures fermées reliés au toit (traverse + longerons, carModels.js).
- Bancs : `node tools/banc-hyper.mjs [--palier=…] [--nuit]` (serveur + Vite + vraie carte) ; `banc-voitures.mjs --lod=0 --voitures=6` ; `?dedans` = habitacle.
- HABITACLE (23/12/2026) : `world/hyperInterieur.js` — planche de bord et volant = modèles de Polo (`public/voitures/hyper-habitacle.glb`, 1,8 Mo : `cuire.py --piece=nom,triangles,texture,largeur` puis `assembler.mjs --habitacle`) ; pavillon, montants, portières, baquets et tunnel bâtis ici, aux cotes de CETTE voiture. À bord la coque reste affichée (vrai capot, ailes, rétroviseurs) et le shader de hyperModele.js jette ce qui est dans l'habitacle (`uHyD`) : la coque a des sièges et des parois sommaires. Fichier absent = habitacle de l'atelier.
  `rig.oeil` (œil du conducteur, prioritaire sur `v.eye`) et `rig.tableau(dt, v, ctx)` (volant, combiné, écran central) n'existent que si l'habitacle est chargé ; le compteur en bas de l'écran s'efface alors. Écrans = canvas repeints au plus 20 et 5 fois/s. `player/boite.js` (PUR) : la boîte à sept rapports, commune au son et au compte-tours. `ctx.radios.surEcran()` = station affichée. Pas de mains au volant.
  Contrôle des jours : ouvrir le banc `?lod=0&dedans` avec un décor magenta.

### Quais, La Choulans, chocs et matières de l'hypersportive (23/12/2026, retours de Polo sur tablette)

- PIÈGE three.js : un objet n'est caché que si `visible === false`. `undefined` l'affiche (son propre corps sans tête restait debout à côté de TOUTES les voitures) : `Boolean(…)` sur toute condition posée dans `visible`.
- QUAIS SOUS LES RUES : `world/quaisRues.js` `rendreQuais` (PUR, cityReal.js juste après `ctx.waterMask`) rend à la terre les mailles d'eau situées sous une chaussée qui longe la rive (~9 km de rues débordaient sur le lit : muret en travers de la route, parapet invisible, passage sous le quai). Ponts relevés AVANT (`ctx.bridgeSpans`), bas-ports et lacs intacts. `mask.eauOrigine` = l'ancien masque, à garder pour tout tri qui précède un `rand()` partagé. Filet en voiture : `v.sec` (controls.js) ramène au dernier point sec.
- LA CHOULANS FERMÉE : `world/routeFermee.js` (`surCourse`, `troncFerme`) — ni trafic, ni voiture garée, ni feu, potelet, panneau, banc sur l'axe ; `ctx.choulansEnCours` arrête les rues transversales pendant une course.
- CARREFOURS (toute la ville) : feux, potelets, panneaux et mâts jamais sur la chaussée d'une autre rue (`surRue`) ; glissières et terre-pleins coupés là où passe une troisième rue ; CHAUSSÉE EN ONGLET dans les virages (`onglet`) : plus de pointes claires en travers de la route.
- CONDUITE : `progressif` (carPhysics.js, `SPECS.hyper`) = la puissance arrive en ~0,5 s et la motricité borne le départ : 0 → 100 en ~2,1 s (0,8 avant), 189 km/h (221 avant). Chocs moins renvoyés : de plein fouet 30 % de l'élan, le nez fait un tiers du chemin. `VMAX_BOITE` suit la pointe.
- BRUITS DE CHOC : `audio.crash({ k, voiture, frole })`, quatre familles (`CHOCS`, 9 sons CC0), jamais deux fois le même de suite. NON ÉCOUTÉ ici.
- HYPERSPORTIVE : agrandie de 8 % (`TAILLE` de hyperModele.js + `taille` dans SPECS pour les collisions). CUISSON (cuire.py) : la couleur d'un pixel vient de points semés sur toute la surface, le plus EXTÉRIEUR gagne (les sommets les plus proches étaient souvent ceux d'une paroi intérieure : plaques sur l'aileron et le pare-brise) ; `matieres` = laque blanche, noir satiné, rouge, sans métal en taches ; `creux` noircit les prises d'air. PHARES : `world/hyperPhares.js`, glace fumée au ras de l'aile (contour et galbe relevés sur le modèle fin), trois optiques et un trait de LED.
- Tests : `tools/test-quais.mjs`.
- SOL COUPÉ AU MURET (`world/solQuai.js`, PUR, appelé par buildTerrainMesh) : le maillage du sol (sommets à 13 m) reliait le quai au lit par une pente qui sortait de l'eau devant le muret. Toute case traversée par `ctx.quayContours` est redécoupée en 4 × 4 et coupée net sur la ligne du muret (~3 500 cases, +148 000 triangles rangés en tuiles, 41 km de rives). `geo.userData.quai.lire` = hauteur côté terre dans ces cases (meshHeightFn). `eau-rives` (lacs seulement : au Rhône elle creusait un canal derrière les bas-ports) : bande d'eau de 5 m qui rejoint la pierre là où le polygone OSM s'arrête avant. Tests : `tools/test-sol-quai.mjs`.
- HABITACLE V2 (23/12/2026) : portière et rétroviseur de Polo ajoutés à la planche et au volant (`hyper-cabine.glb`, 2,8 Mo, remplace `hyper-habitacle.glb` ; `cuire.py --piece=…,dos` retire le revers d'un panneau) ; portière droite = la gauche en miroir (`scale.x = -1`). PAVILLON (`peauPavillon`, hyperInterieur.js) : coque unique (plans raccordés en arrondi, vus depuis `O`) où l'on découpe pare-brise, vitres et lunette (`pareBrise`, `vitre`, `lunette` : distances au bord en mètres) — pour élargir un montant ou arrondir un angle, régler ces trois fonctions. Union de boudins (sculpt.js) essayée : effet pâte à modeler. Alcantara = `voitures/alcantara.webp`, recousue depuis la planche de bord (`tools/voitures/alcantara.py`), plaquée selon la face.
- RÉTROVISEURS EXTÉRIEURS VUS DE L'INTÉRIEUR : la portière en cachait la moitié. À bord seulement (`uHyD`), le vertex shader de la caisse les monte de `RETRO_HAUT` (hyperModele.js, le bras s'étire) ; portière baissée de 2 cm (`PORTE`).
- RÉTROVISEURS VIVANTS (23/12/2026, idée de Polo) : `render/retros.js` `createRetros` (main.js, AVANT `setFogCamera` / `setCityShadowCam` : il y pose l'œil arrière, la boucle remet le bon juste après). UNE image de 640 × 176 vers l'arrière, une image sur deux (trois au Bas), partagée par les trois glaces (`glaceRetro` : contour relevé sur les modèles, morceau lu et retourné dans les UV ; hyperInterieur.js). Seulement à bord de l'hypersportive (`rig.glaces()`). Ce qui y entre (`trier`, refait toutes les 24 images) : ciel, sol, immeubles et repères à moins de 170 m (110 au Bas), voitures (`userData.auRetro`), eau (`userData.eau`), arbres en version PLATE même de près (`ctx.arbresPlats`, uniforme `PLATS_DE_PRES`). Exclus à Lyon : tout maillage qui couvre la ville d'un bloc (r > 900 m : rails, glissières). Ni passants, ni mobilier, ni ombres redessinées. Shaders compilés en fond avant la première image. `?noretro` coupe, `__game.retros.stats`. Mesuré en rendu logiciel : 60 à 90 appels et 0,19 à 0,39 M triangles par prise ; temps d'image +10 % (Moyen), +6 % (Bas). PAS mesuré sur un vrai GPU.

### Portrait de Dédé, essai facultatif du 23/12/2026

- `/gnm/index.html` = banc muet (page de build `client/gnm/index.html`) ; `/?visage=dede` puis parler à Dédé au Bouchon des Gones. `&voixtest` ouvre le panneau sans clé d'IA. Sans l'option, rien n'est chargé. La réplique fixe hors panneau ne passe pas par talk.js.
- `client/src/gnm/portrait.js` : tête Google GNM v4 (16 405 sommets, 32 486 triangles) dans SON contexte WebGL 2, 30 images/s, taille d'écran × densité (≤ 384 px), libéré une minute après le dialogue ; contexte perdu = le portrait s'efface et revient au dialogue suivant. Le code va dans `src/` (Vite refuse d'importer un module de `public/`, et les fichiers de `public/` sont gardés UN AN par les navigateurs : tout modèle remplacé prend un nouveau nom, `tete-v4.bin.gzdata`).
- Posé DANS le panneau ou la barre du mode voix (`montrer(hote)`), au-dessus : en haut de l'écran il cachait le menu tactile. Le regard suit la souris, jamais le doigt.
- Bouche : `enveloppe(tampon, horloge)` rapportée au niveau propre de la réplique, horloge corrigée par `retardAudio(ac)` (Bluetooth : ~0,2 s). La synthèse du navigateur n'a qu'une cadence approximative (`rythme`). Tests : `tools/test-portrait.mjs`.
- Export reproductible par `tools/export-gnm.py` (NumPy). Licence et attribution dans `client/public/gnm`.

### Le Bouchon des Gones et les visages qui suivent la voix (23/12/2026)

- RESTAURANT INTÉGRÉ À SON IMMEUBLE : angle Bombarde / Tramassac, au bas de la montée du Chemin Neuf. `world/restoBouchon.js` : `markBouchon(data)` avant les immeubles → `b.resto` ; `buildOsmBuildings` garde étages, balcons et toit mais rien sous le 1er étage (`ctx.bouchonResto` : contour, sol, haut) ; `buildRestoBouchon` (main.js) bâtit devanture, salle, obstacles, personnages. On entre À PIED, sans téléportation : la porte est un vrai trou, les vitres sont transparentes. Sol plat par `ctx.terrainHeight` selon `ctx.solY`. Même recette pour un prochain commerce : marquer l'emprise, bâtir le rez-de-chaussée.
  Trois maillages + atlas peint (`restoAtlas.js`), ~13 400 triangles, salle dessinée à moins de 75 m, lumière cuite dans les couleurs de sommets. `ctx.sousBouchon` (ni pluie ni neige), `ctx.bouchonSalle` (radio n° 3), un `ctx.refuges` de plus. Nom et décor INVENTÉS : jamais l'enseigne du vrai restaurant voisin.
  L'ancienne guinguette du quai (`bouchon.js`) ne sert plus qu'à la ville procédurale ; `quaiDuBouchon` = son ancien point, repère du castelet de Guignol et de pigeons.
- VISAGES (`world/visages.js`) : `donnerVisage(ctx, id, () => groupe)` là où un avatar est posé suffit pour que `ui/talk.js` le fasse parler avec les lèvres, te regarder et changer de mine, quelle que soit la voix (enregistrée, Piper, navigateur). Faits : `patron` (Dédé), `patronne` (Fanchon), `bouquiniste` (Gaspard, qui a enfin un corps), Gardien et Stagiaire de coco.png (`visageDe`, `audio.signalVoix()`). Guignol, sculpté sans mâchoire, parle avec les bras (`donnerGestes`). À FAIRE PLUS TARD, une ligne chacun : `guide`, `conducteur`, `supporter` (missions.js), `marchand` (marches.js). Le modèle de langue n'est prié de donner des mines que pour ceux qui ont un visage.
  Panneau ouvert, `cadrer()` tourne le regard une fois pour que le visage reste au-dessus. `swapForAvatar(…, { interieur: true })` : éclaire un avatar dans une salle sans soleil. Signal de la voix : `voixSignal.js`.
- VOIX ENREGISTRÉES DU « GONE DE TROP » : `shared/gone-textes.js` = seule source des répliques (FR / EN), mines et timbres ; `DIT` = ce que la voix doit prononcer quand l'écrit se lit mal (« canuts »). Atelier par lot : `node tools/voix/textes.mjs gone`, action `voix.yml` (entrée `lot`) → branche `voix-<lot>` → `client/public/voix/<lot>/`. Nouveau lot = un `shared/<lot>-textes.js` avec `TEXTES` et `VOIX`. Français seulement. Les réponses libres de l'IA gardent la voix Piper : le timbre change entre la quête et la causette.
- Bancs : lieux `bouchon`, `bouchonporte`, `bouchonsalle`, `bouchondede`, `bouchonfond`, `bouchonrue`, `bouchonnord` ; `tools/test-voix-gone.mjs`.

### Visage animé sur le corps : l'essai (23/12/2026, adopté par Polo, plus d'option)

- Les avatars Rocketbox ont déjà ~20 os de visage (`Bip01_MJaw`, `…Eyebrow`, `…EyeBlinkTop`, `…MouthCorner`, `…Eye`). `world/visage.js` `creerVisage(groupe)` les anime APRÈS le corps (`group.userData.apres`, avatars.js) : parole, neuf expressions, clignements, regard qui suit le joueur (yeux, puis tête). ~9 µs par image, aucun fichier, aucun appel de dessin (la moustache en ajoute un). Rien au palier Bas (humains sculptés).
- ÉMOTIONS : `shared/emotions.js`. Le modèle de langue écrit `[malice]` dans sa réplique ; `lireEmotions` le retire AVANT filtre, affichage et voix, et le client reçoit `emotions: [[part 0..1, nom]]`. Demandé seulement si le client envoie `visage: true`. Liste fermée, à garder identique à `EXPRESSIONS` (testé).
- `ctx.visages.<pnj>()` rend le même objet que gnm/portrait.js (`montrer`, `parler`, `masquer`…) : ui/talk.js ne fait pas la différence.

### Voix des réponses libres, visages de tous les PNJ, enquête guidée (23/12/2026, retours de Polo)

Remplace, dans ce qui précède : « Piper démarre dès la réponse produite », `Faits / À FAIRE PLUS TARD` des visages, et le timbre de Piper pour la causette.

- POURQUOI C'ÉTAIT LENT : Piper était relancé et rechargeait son modèle à CHAQUE réplique, puis le joueur attendait le son entier. Désormais `server/src/pocket.js` = POCKET TTS (Kyutai ; programme MIT, modèle et voix CC BY 4.0 : les créditer) : un seul programme gardé en mémoire tant qu'on cause (~450 Mo, rendu après 15 min, priorité basse), réveillé par `POST /npc/open` pendant le bonjour. Installé tout seul (`tools/install-pocket.mjs`, version et empreinte figées, AVX2 exigé, 1,5 Go de disque ; `POCKET_AUTO_INSTALL=0` coupe). Moins de 900 Mo de mémoire libre, absent ou en panne : Piper, puis la voix du navigateur.
- PHRASE PAR PHRASE : `shared/phrases.js` découpe (même code serveur et client), `registerLine` rend UN identifiant par phrase (`tts` est un tableau), `ui/talk.js` `dire` enchaîne : la première part pendant que les autres se fabriquent ; l'expression suit la place dans la réplique entière.
- EN FLUX : `/api/tts/:id?flux` envoie le son brut pendant sa fabrication (`ttsFlux`), `client/src/voixFlux.js` le joue avec un quart de seconde d'avance. Mesuré sur 2 cœurs : premier son 0,2 s après le texte (1 s s'il fallait attendre la phrase). Essais sans Internet : `tools/voix/faux-moteur.mjs`, `tools/test-voix-flux.mjs`.
- VOIX : `VOIX_POCKET` [voix du catalogue, vitesse] (la vitesse est écrite dans l'en-tête du WAV : plus vif ET plus aigu). Un nouveau PNJ = une ligne là, une dans `VOICES` (tts.js), une persona, ses `BONJOURS`. Cloner nos timbres inventés demande d'accepter les conditions de `kyutai/pocket-tts` sur Hugging Face : pas fait.
- BONJOURS : `shared/pnj-textes.js` = seule source (trois par PNJ, jamais deux fois le même d'affilée, plus de `greet` dans les appels à `ctx.talkTo`), dits par les timbres imaginés (Qwen3-TTS), la cible. Texte changé : action `voix.yml` (lot `pnj`) → branche `voix-pnj` → `client/public/voix/pnj/`, sans les `ref_*`. `tools/test-voix-pnj.mjs`.
- VISAGES : Lucie, Marcel, Kévin (missions.js), Jojo et Josette (marches.js) en ont un. `donnerVisage` accepte un corps qui change d'un dialogue à l'autre : tous les marchands hommes sont `marchand`, les femmes `marchande`.
- « LE GONE DE TROP » : `suite()` de goneQuest.js est la SEULE source de ce qu'il reste à faire (repère 🃏 sur la carte dès l'étape 0, encart, menu ☰ → Jouer → Enquête et menu N, guidage). Une annonce par visite tant qu'elle n'est pas commencée, le GPS s'enchaîne d'une étape à l'autre, bulles ❔ / ❗ au-dessus de Gaspard et de Fanchon (`ctx.tetesPnj`).
- Banc : `node tools/banc-pnj.mjs [--pnj=guide,marchand]` (se place devant chacun, ouvre le dialogue, relève bouche et sourire). NON ÉCOUTÉ ici : les voix se choisissent à l'oreille.
- ACCENTS (retour de Polo : « certaines ont un accent québécois ») : dans le catalogue de Pocket TTS, SEULE `estelle` vient d'une voix française, toutes les autres d'anglophones. `/voix.html` (labo) = 50 candidates numérotées (42 à 50 : les timbres imaginés dits par Pocket TTS, branche `voix-clones`, états `.safetensors` de 8 à 15 Mo) à noter, `client/src/voixEssai.json` dit qui est quel numéro (moteur, voix, vitesse) : ne pas renuméroter. Page et sons d'essai (`public/voix/essai/`) à retirer une fois le choix fait.
- TIMBRES EN DIRECT (23/12/2026, « elles sont top ») : les réponses libres sont dites par les timbres imaginés (42 à 50 de `/voix.html`), plus par des voix du catalogue. `server/src/timbres.js` : états `.safetensors` de la branche `voix-clones` (commit et empreintes FIGÉS, ~95 Mo), téléchargés une fois dans `server/data/pocket/timbres`, tendus au moteur par un petit serveur sur 127.0.0.1 (il ne lit une voix que par son nom ou une adresse), sans clé. Pas encore là ou refusé : `VOIX_POCKET`. `signature(voix)` fait partie de l'empreinte des sons gardés. Refaire un timbre : `tools/voix/cloner.mjs`, puis commit et empreintes ici. Essai du VRAI moteur (huggingface.co ne répond pas d'ici) : action `moteur-voix.yml` ; relevé : premier son en ~0,1 s, 412 Mo avec les neuf timbres.
- PASSANTS QUI PARLENT ET QU'ON ABORDE (23/12/2026, demande de Polo) : `shared/passants.js` = 22 caractères, UN par avatar (même visage = même personne, même voix, femmes à voix de femme, hommes à voix d'homme : testé), sur huit des neuf timbres (pas de nouvelle voix). `shared/passants-textes.js` = 96 petites phrases (jour, nuit, pluie, fuite, abord) ; voix `client/public/voix/passants/` par l'action `voix-passants.yml` (une machine par timbre ; un « code 124 » = installation lente, relancer). passersby.js : `dire(p, moment)` joue la phrase DE LÀ OÙ IL EST (`audio.parole`, volume et côté suivis à chaque image, lèvres comprises) ; UNE interaction posée sur le plus proche qu'on regarde → `aborder` : il s'arrête, se tourne (son duo aussi, un groupe écoute), causette par `ctx.talkTo(id, { passant: true, salut, fin, timbre })`, E pour dire au revoir. Serveur : `PERSONAS[id].passant` (quartier d'après la position, ni mission ni vente). Sans IA ou moins de 16 ans : une phrase, et il repart. Un visage par corps (`visageDe` le garde sur le groupe). Banc : `node tools/banc-passants.mjs [--sortes=groupe,solo,marcheur,duo]`.
- LES PNJ TIENNENT PAROLE (30/12/2026, Polo : « faut pas qu'ils inventent des trucs à faire alors qu'ils peuvent pas ») : `shared/promesses.js` (PUR, `tools/test-promesses.mjs`). Le modèle reçoit les vrais lieux autour et n'a que deux gestes, en étiquette de fin : `{{gps:Nom}}` (le chemin sur le téléphone, tous les PNJ) et `{{emmene:Nom}}` (un passant y va à pied devant toi, moins de 450 m) → un bouton, ou « oui ». `tenir()` répare ou coupe toute réponse qui dit « suis-moi », « on y va », « je t'emmène » sans geste. Tout nouveau PNJ qui sait FAIRE quelque chose : l'ajouter là, jamais le laisser le promettre.
  La marche : `world/marche.js` (tirée des jumeaux) ; `faisable()` joue le trajet d'avance, sans quoi le graphe des rues passe parfois sous un immeuble muré ; pas faisable = téléphone. `ctx.passersby.emmener(p, lieu)`, `.mene`. Moments enregistrés `route`, `attends`, `arrive`, `laisse` ; `traboule` = phrase dite seulement à moins de 160 m d'une traboule.
- PRONONCIATION : `shared/prononciation.js` (« gône » au o fermé, « canu ») s'applique à tout ce qui est DIT, jamais à ce qui est affiché. generer.py mesure la voyelle et garde la prise au o le plus fermé. Voix refaite sous le même nom : augmenter `VERSION_VOIX` (audio.js).

### Chamonix : l'aiguille du Midi, la wingsuit, les saisons (23/12/2026, demandes de Polo)

- AIGUILLE (`world/aiguilleMidi.js`, appelé par montagne.js AVANT buildRemontees ; atelier `aiguilleOutils.js` : `Maille` en coordonnées monde, `roche`, `neigeDessus`, `caillebotis`) : le relief s'arrête à 3 782 m, on y pose deux pitons de rocher, la gare haute (halle où entre la benne), une passerelle, la galerie et l'ascenseur (65 m, 9 s), la terrasse à 3 842 m et sa flèche. y du monde = altitude réelle. Disposition d'après les lieux, dessin inventé : `docs/AIGUILLE-DU-MIDI.md` (sources des faits).
  `R(a, y)` / `RN` = forme SANS grain des pitons : elle sert aux collisions, au portail, au balcon ; `calme` retient le grain de la roche près du bâti. Praticable par `ctx.terrainHeight` selon `ctx.solY` ; sans `solY`, le relief nu.
  Pour les autres modules : `ctx.montagne.solVol(x, z, y)` (sol dur sous un engin volant), `.dansRocher(x, z, y)`, `.emprise(x, z)`, `.gares` (gare bâtie ailleurs que par remontees.js : hauteur du câble, point d'arrivée). `ctx.aiguille` : terrasse, quai, sortieSki, saut, asc, musee.
- MUSÉE (`world/musee.js`, textes `museeTextes.js`, PUR) : bâti à la première approche, lumière cuite. Jamais de portrait d'une vraie personne ; un texte nouveau = sa source dans le doc.
- WINGSUIT (X, ☰ → 🦅, ou E au portillon jaune) : physique pure `wingsuitPhysique.js` (portance et traînée en v², la combinaison corrige l'angle : pas de montagnes russes), `wingsuit.js` (caméra qui tourne avec le regard, traînées, proximité, `lyon_wingsuit`, score `wingsuit`), `wingsuitModele.js` (tenue + `MAINS` + `poseAile`, commun avec equipement.js). SAUT ou Y → `ctx.glisse.ouvrirVoile`. Réseau : `EQ_WINGSUIT` 256 (ws.js accepte 511), position = le ventre, assiette dans `vpx` / `vrz`. Corps à plat ventre : `ctx.selfPose.ordre = 'YZX'` ; `avatar.ecarter(k)` écarte les jambes.
- SAISONS DE CHAMONIX : la même que Lyon (`currentSeason`, `?saison=`). La neige dépend de l'ALTITUDE partout (`uSnowLine`, `SNOW_LINE` : hiver 0, printemps 1 700, automne 2 300, été 2 900 m) : sol, toits, sapins. Teintes du sol par saison (`T`), mélèzes dorés l'automne, `prairie.js` (herbe, fleurs, troupeaux ; rien l'hiver). `ctx.montagne.neigeAt(x, z)` = la règle du shader en JS : sans neige, ni skis ni motoneige. L'hiver est inchangé. Une averse de la vallée tombe en neige en altitude (weather.js).
- Banc : `node tools/banc-cham.mjs [--saison=ete] [--vues=…] [--ecran]` (une page, pas fixe) ; `node --test tools/test-wingsuit.mjs`.

### Le train : Lyon ↔ Chamonix sans écran, et le Montenvers (24/12/2026, demandes de Polo)

- À BORD (`world/trainVoyage.js`) : `creerTrain(ctx)` = le voyageur assis dans l'habitacle de terRide.js, sur un trajet `{ at(d), y(d) }` ; `profilVoie(arc, H, ways)` = hauteur d'une ligne OSM, tendue sur ses ponts et ses tunnels. `ctx.trainVoyage` pendant le voyage.
- LIAISON (`creerLiaison`) : gare → voie réelle → bouche du tunnel. 30 m plus loin la voiture ne bouge plus, c'est le TUBE qui défile (il ne finit jamais) ; la caméra ne voit que la couche 5 (tube, habitacle, lumières) : le monde n'est plus dessiné pendant que l'autre se charge (cadre.js, `etat.porte = 'train'` : place, regard, vitesse, phase des luminaires). Hors cadre : `?arrivee=train`, l'arrivée se joue pareil. Lyon : `gareLyon.js` (quai le plus proche et sa voie, bouche à 250 m, visible du seul voyageur). Gare sans voie sur la carte (Vaise, hors des données) : on monte directement dans le tube (`depart`). Chamonix : bouche à 2 750 m de la gare. L'écran dessiné de voyage.js (`partir`) n'est plus qu'un repli.
- GARES (`world/garesCham.js`) : la vraie gare de Chamonix (quai entre les deux voies), le train du MONTENVERS sur sa vraie voie (5 km, 10 tunnels, viaducs de pierre), sa gare-terrasse au-dessus de la mer de Glace. SAUT maintenu à bord = plus vite. `rames.js` = trains vus de dehors. `toitDeQuai` : les auvents OSM des gares ne sont pas des chalets. `ctx.montagne.tubeMobile` : le relief n'est pas dessiné dans le volume du train où l'on est assis.
- MÊME CABINE des deux côtés du tunnel (couleur des sièges, place, regard) : sinon l'échange se voit. Une cabine par `tissu` ; le Montenvers a la sienne. PIÈGE : `createVoyage` passe AVANT que main.js pose `ctx.rideFollow` / `ctx.setLook` : tout embarquement automatique attend la première image.
- Bancs : `node tools/banc-train.mjs [--retour] [--nocadre]` (le trajet entier, dans le cadre ou par changement de page), `node tools/banc-cham.mjs --vues=gare,tube,val1,mtv3,mtvterrasse` ; `node --test tools/test-train.mjs`.

### L'atelier des canuts (24/12/2026, demande de Polo : « les canuts, faut le faire », et « ne pas négliger l'aspect grind »)

- Rue Dumenge, à la Croix-Rousse : rez-de-chaussée d'un vrai immeuble, ouvert comme le Bouchon des Gones (`markCanut(data)` avant les immeubles → `b.canut`, `ctx.canutRdc`). `world/canutAtelier.js` : façade, salle à 4 m de plafond, soupente, Joannès (avatar, visage, timbre de Marcel : aucune nouvelle voix), POI 🪡 `atelier-canuts`. `world/metier.js` : les deux métiers Jacquard animés (cartons, lisses, battant, navette) ; `canutAtlas.js` : toile peinte.
- JEU `ui/tissage.js`, règles PURES `shared/canuts.js` : quatre temps (BIS pédale, TAN battant, CLAQUE navette, PAN battant), au doigt, à la souris ou au clavier ; le métier attend pendant la leçon, puis s'accélère avec la suite. Mètres comptés À VIE par le serveur (`server/src/canuts.js`, table `canuts`, `GET /api/canuts`, `POST /canuts/tisser` { n, q } borné par le temps écoulé, `POST /canuts/foulard`), 12 XP par mètre, 60 par palier, classement `canuts`.
- RÉCOMPENSE VISIBLE DE TOUS : cinq soies (1, 4, 10, 25, 60 m) portées en FOULARD (`world/soie.js` `mettreFoulard(humain, rang)`, un maillage de plus par porteur). Réseau : `so` dans `hello` / `pjoin`, message `soie` { id, m }. `PALIERS` : ne jamais réordonner.
- DEHORS : `world/canutsVille.js` : quelques hautes fenêtres d'ateliers éclairées le soir dans les Pentes et à la Croix-Rousse (UN InstancedMesh, choix par hachage) et le bistanclaque de la plus proche.
- Répliques : `shared/canuts-textes.js` (seule source) → action `voix-canuts.yml` → branche `voix-canuts` → `client/public/voix/canuts/`. Faits et sources : `docs/CANUTS.md` ; ne rien faire dire à Joannès qui n'y soit pas sourcé.
- Bancs : `node tools/banc-canuts.mjs --quoi=soies|atelier|jeu` (sans la ville) ; lieux `canutrue`, `canutsalle`… de banc-photos ; tests `tools/test-canuts.mjs`. Sons sur `/sons.html`, NON ÉCOUTÉS ici.

### Décor qui casse en voiture (23/12/2026, demande de Polo d'après une vidéo)

- Ce qu'on percute ralentit et part, au lieu d'arrêter net : tables, chaises et clients de terrasse, chevalets et étals, bancs, corbeilles, vélos garés, arceaux, panneaux, potelets, boîtes aux lettres, feux, poteaux d'incendie (geyser 14 s), arbres (`hautCassable(vitesse)` : 9 m toujours, jusqu'à 18 m vers 95 km/h ; plus grand, il tremble et tient). Restent solides : murs, voitures, lampadaires, glissières. Local, rien sur le réseau.
- `world/casseCorps.js` (PUR) : `SORTES` = seuil de vitesse, part d'élan prise, bruit, éclats ; `creerCorps` / `avancer` (boîte, huit coins, sommeil, un mât ne se pose jamais debout), `creerChute` (arbre). Pas de Jolt.
- `world/casse.js` (`ctx.casse`, `?nocasse`) : déplace les INSTANCES d'origine (`deplacerInstance`, `lireInstance` d'instlod.js), donc aucun appel de dessin de plus hors un nuage d'éclats et les souches ; 44 objets en mouvement au plus (16 au palier Bas). Tout se remet en place une fois loin ET hors du regard.
- RENDRE UN OBJET CASSABLE : `lier(entrées, maillage)` pour ses InstancedMesh, et `casse: fiche(sorte, entrée)` sur son collider (`leger(…)` s'il n'en a pas). Une nouvelle sorte = une ligne dans `SORTES` + un bruit (`audio.casse`, bouton sur `/sons.html`).
- La Choulans n'est pas touchée : aucun arbre à moins de 10 m de sa course ne casse. À faire un jour, à sa demande : les murs réels qui y manquent (`docs/DECOR-CASSABLE.md`).
- Les passants sautent de côté devant la voiture puis détalent (`esquiver`, passersby.js) : personne n'est jamais renversé.
- Banc : `node tools/banc-casse.mjs [--quoi=terrasse,banc,panneau,arbre,grand,incendie|rien] [--palier=bas] [--query=noloin&nomatieres]` ; tests `tools/test-casse.mjs`.

- UN OBJET QUI SE DISLOQUE (banc) : `planches: 'banc'` dans sa sorte + ses pièces en mètres dans `PLANCHES` (casseCorps.js) ; l'instance disparaît, planches et pieds de fonte partent chacun de leur côté (`disloquer`, deux InstancedMesh réutilisés).
- PIÈGE : le décor de la ville PROCÉDURALE (city.js) ne doit rien poser dans la vraie ville. Quatre bancs pleins des anciens quais y traînaient, dont un à Bellecour : c'est lui qui « ne cassait pas ».

### Rechargements, une identité par arme (23/12/2026, demande de Polo)

- `player/recharges.js` (PUR) : une PARTITION par arme, écrite en secondes (`RECHARGES[id].vide` à sec, `.entame` s'il restait des balles) : pose de l'arme, chargeur neuf, ancien chargeur (`saut` : il part dans le monde), levier, main gauche accrochée à des ancres, bruits. `WEAPONS[id].reload` = `vide.duree` (testé). Les atouts raccourcissent : tout s'étire. weapon.js joue (`jouerGeste`), arms.js suit `holder.userData.geste` (retour à la prise en 0,14 s si le geste est coupé).
- EN VISANT, l'arme quitte l'œil le temps du geste et y revient 0,2 s avant la fin (`adsV`, weapon.js ; `ads` et le grossissement ne changent pas) ; `weapon.enJoue` = organes de visée vraiment devant l'œil.
- AK : le chargeur plein frappe l'arrêtoir, chasse le vide, s'accroche par son bec et bascule ; à sec, l'arme se retourne sur l'autre flanc pour tirer le levier. M4 : le vide tombe seul, claque sur l'arrêtoir de culasse. M16 : coup de poignet, poignée en T. MP5 : levier d'abord, « HK slap » à la fin. FAMAS : chargeur derrière la poignée, levier sous l'arche. Précision : chargeur-boîte puis verrou. Kar98k : lame-chargeur de cinq. Kar98k à lunette, bazooka, minigun : gestes d'avant.
- Durées (s, avant → après, à sec / entamé) : AK 1,9 / 1,52 → 1,5 / 1,05 ; M4 1,6 / 1,28 → 1,3 / 0,95 ; M16 1,8 / 1,44 → 1,45 / 1,05 ; MP5 1,5 / 1,2 → 1,4 / 0,95 ; FAMAS 1,7 / 1,36 → 1,45 / 1,05 ; précision 3,0 / 2,4 → 2,3 / 1,5 ; Kar98k 2,0 / 1,6 → 1,65 ; à lunette 0,6 → 0,5 par balle.
- POMPE cartouche par cartouche (`roundReload` 0,36 s) ; vide, la première dans la chambre (0,94 s : pompe ramenée, douille éjectée, cartouche dans la fenêtre, pompe repoussée), les autres dans le tube par-dessous ; plein vide 2,74 s (2,4 avant). Un NOUVEL appui sur la détente coupe et tire (détente restée enfoncée : on recharge jusqu'au bout, Kar98k à lunette aussi).
- DOUBLES PISTOLETS : 2 × 50, tambour visible sous chaque poignée, rechargement 1,9 → 2,6 s par pistolet, dégâts et cadence inchangés ; accessoire « chargeur » × 1,2 seulement (`magPlus`).
- Bruits : `audio.geste(nom)`, dix sons CC0 (`chargeur-*`, `culasse-*`, `cartouche-tube`, `pompe-recule`, `pompe-avance`), boutons sur `/sons.html`. NON ÉCOUTÉS ici.
- Banc : `node tools/banc-gestes.mjs /tmp/g 'ak!,ak~,pompe!' [--url=…] [--images=16] [--ads] [--de=0.8 --a=1.1 --grand]` (`!` à sec, `~` entamé) = planche d'images datées. `globalThis.__reloadT` (phase 0..1) fige le geste, `__reloadVide = false` prend la version entamée. Tests : `tools/test-recharges.mjs` (vrai weapon.js, dans Node).

### Entrées au niveau de la rue (24/12/2026, retour de Polo : « des entrées à moitié dans le sol »)

Remplace « PIED DES MURS (15/12/2026) » (`wBase` = bout le plus bas du mur, jamais au-dessus du centre de l'immeuble).

- CAUSE : un seul niveau de rez-de-chaussée par mur. Dans une rue en pente la moitié haute était enterrée, et le côté amont d'un immeuble entier passait sous la rue.
- `world/piedMurs.js` (PUR, `tools/test-pieds.mjs`) : `profilMur` compte les étages, de niveau, depuis le bout HAUT du trottoir ; `panneauxMur` descend le rez-de-chaussée travée par travée (plafond plus haut, bandeau de pierre, puis un étage glissé dessous : rangées v ≥ 60 de facade.js). Rue plate (moins de 24 cm d'écart) : un seul panneau, comme avant. Sous des devantures, pierre nue.
- `solDevant` (buildOsmBuildings) = sol VU à 60 cm du mur : fonction de hauteur au niveau de la rue, ou maillage du terrain quand il passe au-dessus (`meshHeightFn` exportée par greens.js).
- `wBase` = premier plancher moins un étage : tout ce qui se pose à un ÉTAGE (balcons, corniches, jardinières) s'en sert ; ce qui se pose au SOL prend le pied de sa travée (`ctx.murPieds`, 16e valeur de `ctx.murDecor`), une devanture son `seuil`.
- Audit : `banc-photos --eval=tools/eval-pieds.js`. Travées enterrées de plus de 25 cm : 24 955 sur 107 795 → 108 ; portes 5 447 → 26 ; devantures 3 067 → 22. Restent des murs adossés à un talus plus haut qu'eux. +64 000 panneaux sur toute la ville, appels de dessin inchangés. Lieux `pied1` à `pied10`.
- Relevé au passage, PAS corrigé : 661 travées sur 370 600 où une chaussée passe dans une façade (rues de classe 5,5, surtout Croix-Rousse et Saint-Just).

### Emotes, accroupi au doigt, radio, montre des PNJ, micro (24/12/2026, demandes de Polo)

- EMOTES : `shared/emotes.js` = seule liste ; le RANG est le code réseau (champ `em` de l'état `s`, relayé en FIN de ligne de `states` : rang + 16 × parité, pour refaire le même geste) : ajouter en fin, jamais réordonner, 15 au plus. `clip` = capture Rocketbox (`public/avatars/emo_f|m.glb`, chargées au premier geste, `tools/rocketbox/emotes.mjs`, tourne dans Node), `pose` = os par os dans avatars.js (`doigt`, `montrer`, `assis`) ; humains sculptés : `world/emotesPose.js`.
  `world/emotes.js` (`ctx.emotes.jouer(rang)`) : vue de dos le temps du geste (le corps garde son cap, la caméra tourne autour) hors arène ; dans l'arène, première personne. Bouger, sauter, tirer, s'accroupir l'arrête ; l'arme rangée pour l'occasion revient. Roue `ui/roue.js` : 😜 (glisser ou toucher), 3 (maintenu + souris, ou un chiffre), croix gauche + stick droit ; 4 = refaire, 5 = doigt d'honneur. Plus aucune voix ni bulle.
  Le doigt d'honneur (emote ET arène, `doigt` dans avatars.js) se fait avec les VRAIS doigts du personnage (`poserDoigts`), main un peu grossie.
- ACCROUPI sans arme en main : bouton BAS (`#tb-bas`, à gauche de SAUT), son propre emplacement dans l'éditeur de disposition ; tout mode de véhicule qui masque `#tb-crouch` doit le masquer aussi.
- RADIO : 📻 / B maintenu 0,45 s = couper ou remettre (`ctx.radios.basculer()`), ou le bouton du bandeau ; appui bref = station suivante, ou rallumer. `lyon_radio` '0' = coupée, `lyon_radio_avant` = la station d'avant.
- MONTRE DES PNJ : `shared/horloge.js` (heure et date de Lyon en toutes lettres, dans la consigne de TOUS les PNJ), `shared/fetes.js` = seule liste des fêtes (calendar.js n'y ajoute que les décors).
- MICRO : `shared/micro.js` (PUR) — `recoller` (Android renvoie toute la phrase dans chaque morceau : ne JAMAIS ajouter bout à bout les résultats), `choisir` (cinq écoutes), `corriger` (noms d'ici à l'oreille : un nom souvent mal entendu = une entrée de `LEXIQUE` ou `PETITS`), `finie` (phrase en suspens : on réécoute). Les autres écoutes partent au modèle (`micro`, `autres`). Le son du jeu baisse pendant qu'on parle (`audio.discret`).
- Bancs : `node tools/banc-emotes.mjs` (planches sur fond uni, `--sculpte`), `node tools/banc-emotes-jeu.mjs [--pc]` (vrai jeu au doigt, faux micro) ; tests `test-emotes`, `test-horloge`, `test-micro`.

### Place Bellecour refaite : pavillon, salle d'arcade, bassins, roue, stand (23-24/12/2026, demande de Polo)

Remplace tout ce qui précède sur la décoration de la vraie place (pelouse en bandes, parterres, fontaine à vasques, ancienne salle au centre-ouest, stand à quatre murs, petite roue). La ville procédurale garde les anciens (`buildBellecour`, `buildGrandeRoue`, `buildFountain`).

- LE PLAN : `shared/bellecour.js` (PUR) = SEULE source des positions, en (u, v) mètres dans le repère tourné de la place (`versMonde` / `versPlace`). Pavillons, kiosques et pelouses : emprises OSM ; arbres : LiDAR (`bellePris` garde dégagés l'esplanade et les lieux de jeu) ; bassins : projet de 2008, position DÉDUITE des vides entre les arbres ; stand, pétanque, jetpack : inventés. Déplacer un lieu = une ligne ici, et `tools/test-bellecour.mjs` dit s'il en chevauche un autre.
- SALLE D'ARCADE = pavillon sud-est, celui de l'Office du tourisme, porte vers l'esplanade. `world/pavillon.js` `batirPavillon` (pierre, baies cintrées, fronton, zinc, verrière ; dessin inventé d'après descriptions, sert aussi au pavillon jumeau de l'ouest), `world/salleArcade.js` (parquet en point de Hongrie, lambris, caissons, lustres ; lumière CUITE, dessinée à moins de 55 m). Mêmes dimensions qu'avant (32 × 18 m) : tout ce qui se repère par `ctx.arcadeRepere.monde(x, z)` a suivi (bornes, départs, panneaux, cabine et porte de coco.png, refuge, motos, hypersportive). Ne jamais écrire de position autour de la salle autrement.
- TAGS : ceux de l'ancienne salle et du mur du stand déménagent UNE fois avec leurs murs (db.js, `meta.place_bellecour`).
- `world/bellecour.js` : esplanade de gorrhe (teinte `GORRHE`), promenades, bassin rond et bassin triangulaire à jets, kiosques, Saint-Exupéry, bancs (`ctx.bancsPlace`, versés dans mobilier.js).
- GRANDE ROUE : `world/grandeRoue.js`, 55 m, 28 cabines, pylônes en A sur châssis lesté ; position sur `Date.now()`, la même chez tous. `ctx.grandeRoue` (bancs).
- STAND OUVERT : range.js, sacs de sable et fanions, au nord-est de l'esplanade ; cibles à la même distance (records comparables).
- FONTAINES : l'eau remontait. Une nappe a v = 0 en HAUT, et le décalage de la texture DIMINUE ; `tools/test-fontaines.mjs` le vérifie pour chaque pièce d'eau.
- `world/atelier.js` : `Atelier` (pièces simples fusionnées en couleurs de sommets) et `colliderTourne` (collision d'un volume tourné), à réutiliser.
- Les bancs de la place cassent comme les autres (`fiche('banc', …)`).
- Bancs : lieux `bellefacade`, `bellesalle` à `bellesalle3`, `belleroue`, `bellepied`, `bellenacelle`, `bellestand`, `bellerond`, `belletri`, `bellemail`, `bellenord`, `belleex`, `bellejumeau`, `bellehaut` ; `BL(u, v, du, dv)` = point de la place ; `banc-arcade.mjs --url= --base= --query=noloin,nomatieres` ; `--eval=tools/eval-bellecour.js` (entrer, sortir, roue) et `eval-stand.js` (tirer).


### Quais de Saône et repas chez Dédé (24/12/2026, retours de Polo sur tablette)

- L'EAU S'ARRÊTE LÀ OÙ LA CARTE LE DIT : le masque du lit (`reinforceRiverWater`) était élargi de 4 à 18 m par rapport aux polygones d'eau OSM — d'où des bouquinistes au-dessus de l'eau, une bande de lit à sec, une passerelle trop courte et 64 immeubles effacés au bord du quai. `rendreLitSec` (`world/quaisRues.js`, PUR, appelé AVANT `rendreQuais`) rend à la terre toute maille couverte à moins de 80 % par la carte (~6 900 mailles). `mask.eauOrigine` reste l'ancien masque pour les tris qui précèdent un `rand()` partagé.
- VRAI MURET : `ctx.rive` (`buildQuayEdges`) et `auMuret(rive, x, z, dx, dz)` (`solQuai.js`) = distance au parapet dans une direction. Bouquinistes, marché, berges et passerelles s'en servent : ne plus calculer un décalage depuis le masque de 4 m.
- PASSERELLES (`passerelles.js`) : une RAMPE de 10 à 16 m descend jusqu'au quai (`rampe`, `placeRampe` ; escalier seulement si la place manque), `ctx.surPasserelle(x, z)` écarte arbres et lampadaires. `buildPasserelles` passe avant les arbres des quais.
- IMMEUBLES DES QUAIS revenus : tirés avec leur propre graine (`tirageRendus`), la séquence partagée ne bouge pas. `world/kiosques.js` (PUR) : petit volume isolé sans hauteur connue = un seul niveau (il sortait en tour de sept étages).
- PÊCHE : l'invite n'apparaît qu'à l'arrêt (0,5 s), à moins de 5 m de l'eau, en petit (`#prompt.discret`), et cède la place à toute autre interaction (`gate.basse`).
- REPAS (`world/repas.js`, `ctx.repas`) : E sur une chaise libre du Bouchon. Dédé suit un SCÉNARIO écrit en générateur (chaque `yield` rend une fonction `(dt) → fini ?`) : passe-plat, quenelle posée, deux pas en arrière pour causer, pot de rouge à la demande (bouton, touche 1 ou voix), retour au zinc. Bouchées et gorgées automatiques. `shared/repas-regles.js` (PUR) : 4 verres par jour (`lyon_rouge`), puis « je crois que t'as assez bu » et de l'eau ; sirop pour les moins de 16 ans ; `consigneTable` prévient aussi le modèle de langue. Local : les autres voient seulement le joueur assis.
  Répliques : `shared/repas-textes.js`, lot de voix `repas` (le timbre des bonjours de Dédé). Bruits CC0 `sons/repas-*.mp3`, boutons « chez Dédé » sur `/sons.html`. NON ÉCOUTÉS ici.
- SALLE DU BOUCHON : abat-jour émaillés dedans, verres et pots vraiment transparents (`mVerre`, Fresnel) avec leur vin.
- Bancs : `node tools/banc-repas.mjs` (la salle seule, `client/banc-repas.html`, ~1 min) ; lieux `passpalais`, `passpalaisair`, `passest`, `bouquins`, `bouquinsair`, `saintpaul` ; tests `test-quais.mjs`, `test-repas.mjs`.
- CARRÉS LUMINEUX SUR L'EAU (captures de Polo) : une ride pile dans l'axe du soleil rendait des valeurs énormes, que le bloom étalait en carré. Éclat direct de l'eau borné (water.js) et entrée du bloom bornée à 9 (post.js).
- PIÈGE (render/freeze.js) : `parent.attach(objet)` ne passe pas par `add` ; l'objet n'était plus suivi et gardait sa place à l'écran (assiette, verre). `attach` est désormais enregistré comme `add` ; `tools/test-matrices.mjs`.
- Essai dans le vrai jeu : `node tools/banc-photos.mjs --lieux=bouchondede --tactile --eval=tools/eval-repas.js --ecran` ; invite de pêche : `--lieux=bouquins --tactile --eval=tools/eval-peche-invite.js`.


### Le Rafale (24/12/2026, modèle de Polo, à la place du Mirage 2000)

- Fichiers `public/avions/rafale.glb` (1,5 Mo : cellule 26 000 triangles, jambe de train avant, jambe principale gauche ; la droite est son miroir) et `-loin.glb` (0,4 Mo, 4 300 triangles). Le modèle Meshy (593 000 triangles, TRAIN SORTI, d'un seul tenant) est redressé, découpé et recuit par `tools/avions/cuire.py`, puis `tools/voitures/assembler.mjs <dossier> <sortie> --rafale`. L'autre modèle reçu (train rentré) n'est pas utilisé : une seule cellule, le train se replie.
- `world/rafale.js` `creerRafale({ repli })` : chargé à la demande (loin < 1 500 m, complet < 260 m ; `buildMirageModel` ne sert plus que de repli). `userData.animer(dt, { alt, vitesse, gaz, tangage, d })` : train rentré au-dessus de 9 m sauf en approche lente (< 45 m et < 75 m/s), postcombustion (un dessin, disques de choc), cabré autour des roues au sol (`groundPitchMax` 0,2). Même modèle pour les autres joueurs (`remotes.js`) : train et flammes déduits de leur vol, RIEN de plus sur le réseau (`vjet` inchangé).
- `world/rafaleCockpit.js` (24/12/2026, modèles de Polo) : cockpit COMPLET, `public/avions/rafale-cockpit.glb` (2,4 Mo, téléchargé dès qu'on s'installe) = `cuve` (planche, arceau, banquettes : 42 000 triangles, seul ce que l'œil peut voir), `manche`, `manette`, `siege`. Recette : `tools/avions/cockpit.py` (planche.glb, siege.glb) puis `assembler.mjs … --cockpit`. Tout y est exprimé depuis l'ŒIL du pilote (`OEIL_RAFALE`), en mètres. Vivant : trois écrans (moteurs, carte tournante, armement) posés sur ceux du modèle (`ECRANS`), horizon de secours, manche et manette qui bougent (`commandes`), rétroviseurs de l'arceau (parties blanches de l'image, calculées dans le shader : ciel / sol, sans rendu de plus), les deux MAINS du joueur sur les commandes (`mains()` → `ctx.armsHold`), et le VISEUR DE CASQUE (ci-dessous). La verrière peinte de la cellule s'efface dans le shader (`uDedans`).
- Collision au parking : fuselage tourné (`jetBox`, `obb`) ; on passe sous les ailes. Lecteur de modèles commun : `render/glb.js` (`chargerGlb`, réparation des normales nulles), aussi pour l'hypersportive.
- Bancs : `node tools/banc-rafale.mjs [--palier=eleve] [--vues=avant,vol,bord]` (le modèle seul, sans ville, ~1 min) ; dans le jeu `node tools/banc-photos.mjs --lieux=carnot --eval=tools/eval-rafale.js` (un script `--eval` peut laisser des images dans `window.__vues`).


### Les cristaux de Chamonix (24/12/2026, Polo : « l'aspect grind : être fier d'avoir fait un truc, pouvoir le montrer »)

- Parcours complet et sources : `docs/CRISTAUX.md`. Règles pures `shared/cristaux.js` (`foursDuJour(jour)` : mêmes fours pour tous, sans réseau). L'ORDRE de `MINERAUX`, `PIECES` et `SITES` est un code (base et réseau) : ajouter en FIN.
- SERVEUR (`server/src/cristaux.js`) : décide de tout (four du jour, joueur devant d'après sa position réseau, taille de la pointe). Le stock n'est pas stocké : trouvé moins dépensé.
- BIJOUX PORTÉS (`world/bijoux.js` `mettreBijoux(human, bj)`, un bit par pièce) : même système que le foulard (`repos` et `buste` de soie.js : poses de repos mesurées sur CHAQUE modèle). `bj` dans `hello` / `pjoin`, changement par le message `soie { id, m, bj }`. Tout nouvel objet porté passe par là ; il se voit aussi à Lyon. À la première personne : `arms.setBijoux` (bracelet à droite, montre à gauche).
- SE REGARDER (`seRegarder`, ui/cristaux.js) : `ctx.rideFollow` promène la caméra, `ctx.selfPose.full` montre le corps, `ctx.miroir` masque les bras. Réutilisable pour toute tenue.
- FOUR (`world/cristaux.js`) : éclats = UN nuage de points ; rocher et cristaux bâtis à moins de 700 m. Sa neige est peinte dans le modèle : ne pas lui donner celle de `snowPatch` (elle blanchissait l'intérieur de la fente). `ctx.armsHold.axeR` = axe de l'objet de la main droite quand les deux mains tiennent des choses différentes.
- BOUTIQUE (`world/cristalliere.js`) : même recette que le Bouchon des Gones et l'atelier de Joannès (`atelier()`, lumière cuite, vrai trou pour la porte). `ctx.sousCristalliere` se combine à `ctx.sousVoute` dans aiguilleMidi.js. `garderVisage(nom)` (avatars.js) : un PNJ à nom garde son modèle au palier Moyen.
- Objet déplacé à la main pendant une scène : `updateMatrix()` puis `updateMatrixWorld(true)`, sinon freeze.js le laisse à sa place d'avant.
- Bancs : `node --test tools/test-cristaux.mjs` ; `node tools/banc-cristaux.mjs --jeu [--etapes=boutique,eclat,four,bijou,autres,nuit]`.

### La GT et la recette commune des modèles Meshy (24/12/2026, modèles de Polo)

- RECETTE : `tools/modeles/meshy.py` (classe `Modele` : lire, souder, choisir des triangles par position / couleur / visibilité `vus`, alléger, déplier, recuire) + `visible.c`. Un nouveau modèle = un petit script qui s'en sert (`tools/avions/cockpit.py`, `tools/voitures/gt.py`), puis `assembler.mjs`. Un groupe sans `_c.png` devient une pièce sans texture. Les fichiers d'origine (43 à 102 Mo) ne sont pas versionnés ; le connecteur Drive refuse plus de 10 Mo : passer par un dossier partagé par lien, téléchargé avec `drive.usercontent.google.com/download?id=…&export=download&confirm=t`.
- LA GT (`world/gtModele.js`, `SPECS.gt`, code réseau `gt` en FIN de `CAR_KINDS`) : `gt.glb` (1,6 Mo : `caisse`, `vitres`, `roue` — la même aux quatre coins —, `garniture`), `gt-loin.glb` (0,4 Mo). VITRES À PART et transparentes : l'habitacle se voit du dehors. `garniture` = l'envers de la caisse décalé de 2 cm, contours des vitres lissés, avec une tranche : montants et découpes tombent juste sans rien bâtir à la main (à reprendre pour toute voiture dont la peau est propre). Planche, volant, portières et rétroviseurs = ceux de l'hypersportive (`creerHabitacle(pieces, { garniture, decal })`). LAQUE TEINTABLE : tout ce qui est bleu dans l'image prend `rig.paint`. Reflets d'après la normale de la forme, pas du relief. HABITACLE À LA DEMANDE (`rig.chargerCabine()`, GT et hypersportive : 75 Mo de textures) : à moins de 16 m ou au volant ; avant, glaces presque noires.
- `world/hyperVille.js` `exposer(ctx, {…})` : voiture unique à prendre (hypersportive et GT près de la salle d'arcade, GT noire au parvis de la Part-Dieu, verte place de la Croix-Rousse ; `ctx.gts`). La GT est aussi au choix sur la route des Alpes et passe les tunnels. Moteur : celui de l'hypersportive, plus grave (`engineTon` 0,8). NON ÉCOUTÉ ici.
- Bancs : `banc-voitures.mjs --lod=0 --voitures=8` ; dans la page, `window.siege(8)` et `window.camAt(8, œil, but)`.

### Rafale : charge, voile noir, viseur de casque, vrais sons (24/12/2026, demande de Polo)

- SEUILS du 28/12/2026 (Polo) : rien sous 7,6 G, gris et tunnel vers 9-10, voile noir complet à 12 G tenus ~3 s ; voile rouge plus léger, à partir de −3 G ; les commandes bornent à 12 G (au-delà de 1 000 km/h). Les chiffres ci-dessous datent d'avant.
- CHARGE : `player/chargeG.js` (PUR, `tools/test-charge.mjs`). G ressentis = pesanteur dans l'axe de l'avion + vitesse × tangage / (9,81 × `ECHELLE` 3,9) : le jeu tourne presque quatre fois plus serré qu'un vrai avion (34 G calculés manche au ventre à 790 km/h), l'échelle ramène à ~9,6 G. Rien sous 5,2 G, gris et tunnel vers 7, `evanoui` 2,6 s après ~3 à 5 s au-delà de 8,6 : `controls.js` lâche alors les commandes (`lucide`). G négatifs : voile rouge, jamais d'évanouissement. `vehicle.pilote` n'existe que pour le Rafale ; vaut dans les deux vues. La tête s'enfonce et tremble (`vehicle.tete`).
- VOILE : `ui/voileG.js`, deux calques HTML (gris en `mix-blend-mode: saturation`, tunnel en dégradé) sous le HUD, retirés de l'affichage quand ils ne servent pas.
- VISEUR DE CASQUE : `world/viseur.js`. Panneau accroché à la TÊTE (vitesse, altitude, G, cap du regard, flèche « NEZ » tête tournée) ; horizon, échelle, vecteur vitesse et croix du canon = traits en volume posés sur le vrai monde, coupés aux bords du viseur par le shader : aucun redessin quand la tête bouge. S'efface quand on regarde la planche de bord. Réticule du jeu caché à bord (`body.jet-bord`).
- SONS : `tools/sons/rafale.py` (CC0 : F-16, F-22, Eurofighter, F/A-18, masque à gaz) → quatre boucles + mise en route + allumage de la postcombustion ; `audio.engineCabine(bord, conscience)` étouffe à bord et quand la vue part. RESPIRATION : `majSouffle` (rythme et force selon l'essoufflement, qui met 8 s à passer) → `audio.masque`. Boutons et curseur de G sur `/sons.html`. NON ÉCOUTÉ ici.
- Banc : `node tools/banc-g.mjs [--palier=…] [--sanssons]` (vol réel dans la ville, relevé de G, photos avec le voile, niveaux des sons).

### Retours du 24/12/2026 : carré noir, caméra de l'avion, traces de pneus

- CARRÉ NOIR AU DÉMARRAGE : la fenêtre changeait de taille pendant la construction de la ville, avant les écouteurs `resize`. main.js appelle `onResize()` en arrivant, puis compare deux fois par seconde la taille du canevas à `viewSize()`.
- CAMÉRA DES AVIONS : en tactile, le haut de l'écran (46 %) et la colonne du milieu ne tournent QUE la caméra (`planeLook`, touch.js), jamais les manches, quelle que soit la moitié touchée. En poursuite, `orbite` (controls.js) tourne autour de l'avion et garde la place choisie ; double appui, clic droit ou changement de vue = retour derrière (`recentrerVue`). En cockpit, le même geste remet la tête droite.
- TRACES DE PNEUS : `world/tracesPneus.js` `creerTraces(ctx)` (`marquer`, `lever`, `maj`), un ruban par roue dont chaque tronçon partage exactement les bords du précédent, posé sur le sol, 1 800 tronçons en anneau, 1 appel de dessin, 40 s. Au loin et en rasant une trace fait un dixième de pixel de haut : le vertex shader l'épaissit EN TRAVERS du trait, en pixels, et la pâlit (élargir sa largeur au sol ne suffisait pas : des pointillés). Toute trace fine posée au sol a ce défaut. Test : `tools/test-traces.mjs`.
- DESSOUS DES VOITURES IMPORTÉES : `world/dessousAuto.js` (plancher sombre qui porte ombre + tache de contact). La caisse de Meshy est une peau sans fond : le soleil passait dessous et la voiture semblait flotter. À poser sur tout prochain modèle.

### Trouvé en tournant la bande-annonce (24/12/2026)

- TOURS DE LA PART-DIEU : au palier Élevé elles disparaissaient au-delà de la portée de vue (2 400 m), le Crayon restait seul vu de Fourvière. `buildOsmBuildings` range tout immeuble de plus de `HAUTE` 85 m dans une tuile à part (`haute`), dessinée jusqu'à 7 km avec la brume des repères (`enRepere` : copie du matériau, fonctions de `userData` recopiées à la main). Une tour OSM ≥ 60 m que le relevé des toits de 2018 mesure à moins de la moitié (bâtie depuis) garde sa hauteur OSM. Le socle rond du Crayon est marqué `monument` avec lui.
- GOUTTES SUR L'OBJECTIF (post.js `dropLayer`) : rayon nul = `smoothstep(0, 0)`, la case entière devenait un carré réfracté. Toujours sortir avant quand un rayon peut valoir 0, et ne jamais inverser les bornes d'un smoothstep.
- FLAMME DU RAFALE : `pow` d'un nombre négatif = NaN, carrés noirs au palier Élevé.

### Ponts, buvettes, bancs, cockpit et fond de carte (24/12/2026, captures de Polo)

- PONTS (`realBridges.js`) : `enjamber` prolonge chaque tablier tant que le sol est en creux derrière le quai (45 m au plus) : le pont de la Guillotière passe au-dessus du bassin des berges du Rhône, sa chaussée y était dessinée sur un trou. Un pont routier OSM sans franchissement relevé est repris en détail (`redecoupe`, `souple`) s'il reste sans tablier : une chaussée sur deux manquait au pont Churchill et à l'autoroute à la Mulatière. `ctx.surTablier(x, z, marge)` : ni arbre, ni lampadaire de quai, ni banc, ni buvette ; et c'est lui qui porte au-dessus des bas-ports.
- Contrôle : `node tools/banc-casse.mjs --ponts --quoi=rien` (une voiture traverse les 21 ponts dans les deux sens). À passer après tout changement des ponts, des quais ou du masque d'eau.
- BUVETTES DES QUAIS : `placeAuQuai` (cityReal.js) cherche un rectangle libre et plat au bord de l'eau (données communes seulement). Collisions à la vraie forme, clôture ouverte côté rue.
- BANCS DES PLACES (squares.js) : versés dans `ctx.bancsPlace` → mobilier.js : on s'y assoit, une voiture les casse. Tout nouveau mobilier de rue passe par là ou porte une `fiche` de casse.js.
- COCKPIT DU RAFALE : derrière le siège, la cuve est prolongée par son propre morceau en miroir (`arriere`) et fermée par une cloison. Vues `jour0` à `jour7` de banc-rafale.mjs.
- BANLIEUE PROCHE (banlieue3d.js) : dans la bande où l'on marche, les immeubles ne sortent du sol que vus d'au-dessus de 45 à 110 m (`uHaut`, `aBord`) ; avant, 600 m de rues peintes sans une maison.
- Le banc photo au palier Élevé dépasse la mémoire de cette machine vu d'avion : donner sa portée de 2 400 m au palier Bas le temps de l'essai.

### Guidage laser du Rafale (24/12/2026, idée de Polo)

- AU SOL : dans les jumelles (Z, ☰ → Jumelles), clic ou bouton 🎯 LASER = point laser sur ce qu'on vise (≤ 1,6 km, allumé 2 min, un par joueur). Tout le crew le voit (carte M, point rouge, message) ; sans crew, soi seul, et son propre laser marche. Un joueur d'un autre crew à moins de 60 m est prévenu, sans savoir par qui. Lyon seulement.
- EN VOL : losange `#laser-vol` (les deux vues, bord d'écran compris) : APPROCHE, LARGUE, DÉPASSÉ, PLUS HAUT, puis IMPACT dans N s. Bombe (K, bouton BOMBE) guidée sur ce laser, sinon chute libre comme avant. Au but à moins de 15 m : le laser est consommé, le poseur touche 25 XP par élimination (`LASER` dans shared/guidage.js).
- `shared/guidage.js` (PUR) = vol de la bombe et fenêtre de largage, les mêmes chez le pilote, chez ceux d'en dessous (ils voient la bombe tomber, message `largue`) et dans les tests. `server/src/laser.js` valide et relaie ; les dégâts restent ceux de `bomb` (ws.js). Client : `world/guidage.js` (`ctx.guidage`), modèle `creerBombe`.
- Toute bombe s'arrête désormais sur les toits et les façades (elle les traversait jusqu'au sol).
- Bancs : `node --test tools/test-guidage.mjs` ; `node tools/banc-laser.mjs [--tactile]` (trois joueurs sur un vrai serveur). Le banc avance l'horloge à la main : il lui faut un client non minifié.

### Les Monts d'Or, première étape (24/12/2026, demande de Polo)

- `?ville=montsdor` : 9 × 9 km réels autour de Limonest et du Mont Thou, même principe que Chamonix (menu ☰ → Jouer, menu N, borne VOITURE de la salle d'arcade). Données : `tools/fetch-ville.mjs montsdor` → branche `villes-data` ; pour les refaire, pousser l'outil sur la branche `donnees/villes`. En dev : `git show origin/villes-data:montsdor.json > client/public/villes/montsdor.json`. Réseau décalé de 180 km.
- RÈGLE (docs/VISION) : aucune donnée d'installation militaire. fetch-ville.mjs retire les emprises et lisse le relief dessous ; la future base sera entièrement INVENTÉE, souterraine, et ses missiles ne serviront que DANS ses missions.
- ALTITUDES ABSOLUES (y = 160 à 625 m) : la brume en hauteur y est presque nulle (d'où `fogDensityFor(2400)`), l'horizon des Alpes compte 168 m de moins. Tout constructeur écrit à y = 0 doit être relevé : `rotatedCtx(…, y)`.
- `world/orRelief.js` (PUR) : routes mises à plat en travers dans la pente, talus de 7 m, `pads` = terrains plats (château, stand). `world/montsdor.js` : sol peint (prés, vignes, sous-bois, pierre dorée), carreaux à 4 finesses, murs de pierre sèche, eaux, Lyon au loin en 12 700 volumes. `orBati.js` : 37 000 maisons de pierre dorée, fenêtres et volets dans le shader. `orArbres.js` : bois semés par carrés, mêmes modèles que Lyon.
- COURSE DE CÔTE : `world/coteVerdun.js` (PUR) lit la vraie « Route du Mont Verdun » (3 km, 407 → 586 m) et la donne à `buildCourse` de routeAlpes.js, désormais commun (largeur, textes, records et jeux par course : `cote-verdun`, `cote-verdun-moto`). Pilote automatique : 1 min 59 en coupé, 2 min 01 à moto, sans choc.
- `world/barolliere.js` : le château, au bas de la montée. `world/standVerdun.js` : le stand de tir à la sortie de la grande épingle (celui de Bellecour, posé ailleurs).
- Carte M et guidage : `ctx.mapGeo` avec `eau` (masque pour la carte seule, pas de `ctx.waterMask`). Hors de Lyon : ni quartiers ni « LYON » sur la carte.
- PAS FAIT, exprès : la rive de Saône. Le bloc tombé de la falaise à Couzon (21 octobre 1993, resté debout avec son bois) attend la photo de Polo ; puis escalade des deux côtés, bois du sommet à explorer, plante du hippie pour la forêt des champis. Ensuite : base souterraine et missions.
- Bancs : `banc-photos.mjs --query=ville=montsdor --frames=14 --lieux=orair,orroute,orepingle,orstand,orchateau,orcour,orvillage,orpoley,orlyon,oralpes,orbois` (moins d'images : le masquage par distance n'a pas eu son quart de seconde, il manque des objets) ; `banc-route.mjs --ville=montsdor --quoi=coupe|moto` ; `tools/test-montsdor.mjs`. PAS mesuré sur un vrai appareil.
- Corrigé au passage : à moto, la vue à bord figeait le jeu (driveFx.js lisait l'habitacle d'une moto).

### Carrière de Couzon : le Bloc debout, l'escalade et la fleur (24/12/2026, demande et photos de Polo)

- DONNÉES : `tools/fetch-couzon.mjs` (action `couzon.yml`, branche `couzon-data`) = LiDAR HD de l'IGN à 1 m (sol et végétation, WMS `IGNF_LIDAR-HD_MNT/MNS…LAMB93`, valable partout en France) → `tools/lidar/couzon.py` rouvre la fissure, redresse le bloc, relève le bord de falaise → `client/public/couzon.bin` (0,9 Mo, 0,28 compressé, versionné). Le bloc : 28 × 16 m, 30 m de haut ; la falaise derrière : 62 m. Fichier absent = ancien relief de 10 m.
- `world/couzonRelief.js` (PUR, `tools/test-couzon.mjs`) : `creerRelief(…, { fin })` prend le relief au mètre dans `RECT` (multiples de 180 m depuis le coin du monde : les quatre finesses du sol s'y arrêtent) ; `dresserParoi(H, ligne)` = roche en colonnes × hauteur (bancs, joints, surplombs, couleurs), avec `recul(S, y)` et `point(S, y)`. Bancs calés sur un plan TRÈS lissé : calés sur le bord d'en haut, ils ondulaient en rideau.
- `world/couzon.js` : sol de 1 / 4 / 12 m, parois 30 cm devant lui ; sous elles le sol dessiné est rentré d'un mètre (`Hs`) : ni perçage, ni jour. `flatShading` pour la roche. Buissons : cœur éclairci + touffe pleine (vus de haut, leur cœur sortait noir). Dalles couchées = `obb`.
- FALAISE INFRANCHISSABLE : `ctx.waterGuard(x, z, y des pieds)` avec `.paroi = true` (controls.js `garder`) : à pied, en l'air, en jetpack et en voiture. Sans elle, le sol remontait le joueur en haut d'un seul pas. À reprendre pour toute falaise.
- `world/grimpe.js` (`ctx.montsDor.couzon.grimpe`, `ctx.grimpe` pendant la grimpe) : on grimpe N'IMPORTE OÙ sur le bloc et la falaise (E face à la roche), doigts qui fatiguent, saut = lâcher ; trois voies équipées (`VOIES`) chronométrées (`lyon_grimpe`), corde qui retient, rappel depuis le relais. Local : les autres voient un joueur debout contre la paroi.
- `world/bivouac.js` : hamac, carnet de Zéphyrin (FICTION ; l'histoire vraie est sur le panneau du pied), LA FLEUR : `lyon_fleur_couzon` / `ctx.fleurCouzon`, à lire par la future forêt des champis.
- Bancs : lieux `czavion`, `czsud`, `czface`, `czpied`, `czfente`, `czhaut`, `czbiv`, `czfleur`, `czdessus` (`--query=ville=montsdor`) ; `--eval=tools/eval-grimpe.js` grimpe les trois voies, redescend en rappel et marche contre la falaise.

### Le fort des Gones, sous le Mont Thou (24/12/2026, demande de Polo : « une base incroyable, avec la boule du radar, qui permettra de développer l'histoire »)

- `world/fort/` (Monts d'Or, `?ville=montsdor`), base ENTIÈREMENT INVENTÉE. `plan.js` (PUR) = seule source des volumes, portes, repères ; `bati.js` (géométrie à lumière cuite + `matiereFort`, UN shader pour béton, sol ciré à reflets, roche, métal, lueurs), `outils.js` (meubles), `pieces.js` (une fonction par salle), `dehors.js` (radôme, portail, bouche de la piste), `effets.js` (portes, ascenseurs, antenne, hologramme, mur-écran), `index.js` (`ctx.fort`), `gens.js`, `histoire.js`, `rafaleFort.js`, `textes.js`. MODE D'EMPLOI POUR LES MISSIONS : `docs/FORT.md`.
- SOL À DEUX NIVEAUX : `ctx.terrainHeight` rend le sol du fort à qui a les pieds dedans (`solFort`), la montagne sinon ; le relief n'est pas dessiné dans `PERCES`. Aucune téléportation. `state.plancher` < 0 = plancher qui descend (controls.js colle les pieds et les roues).
- Salles bâties à la demande (10 à 155 ms, une par image), dessinées par les portes ouvertes. Dedans : `ctx.interieurs` (render/interieurs.js) ne garde que ce qui porte `userData.dansInterieur` ou se trouve à moins de 45 m — tout objet ajouté au fort hors d'une salle doit le porter (la coque de la boule disparaissait vue du dedans). `ctx.lieuClos` = lumière sans soleil ni nuit (main.js). 4 à 14 appels, 70 à 100 k triangles.
- BADGE (1 = adjudant-chef, 2 = fin du prologue) ouvre sas, commandement, labo, silo. Visite libre sans l'histoire : un mot à Mornant suffit ; on entre aussi par la piste.
- PERSONNAGES : `tools/rocketbox/tenues-fort.py` peint les tenues (treillis bleu nuit SANS drapeau, général à étoiles, cheveux gris) sur les textures Rocketbox avant conversion → `avatars/fort_*.glb`. Le chef du fort est un GÉNÉRAL, homme blanc de plus de 50 ans (demande de Polo). Ne pas poser quelqu'un dans un meuble : `banc-fort.mjs` le vérifie.
- RAFALE : `makeFlyablePlane` (aviation.js) exportée, options `sol` (parking sous le relief), `libre` (sans brevet), `plafond`, `pilote(car, groupe, dt)`. Sous la montagne la piste tient l'avion dans l'axe, dehors il cabre seul 2 s. Laissé loin, il rentre. Local, pas synchronisé au parking.
- Répliques `shared/fort-textes.js`, voix par `voix-fort.yml` (relancée dès qu'on pousse ce fichier sur `claude/base-mont-thou`) ; trois timbres de plus clonés (`voix-fort-clones`, empreintes dans timbres.js).
- Tests : `node --test tools/test-fort*.mjs`. Bancs : `node tools/banc-fort.mjs [--quoi=pied,auto,vol] [--palier=bas] [--tactile]` (joue tout le prologue à pied) ; banc-photos, lieux `ft*`.

### La frappe des Monts d'Or : 25 éliminations d'affilée dans l'arène (25/12/2026, idée de Polo)

- `shared/arena-frappe.js` = règles et minutage (série, compte à rebours, points d'impact). Le SERVEUR décide (arena.js `lancerFrappe`, `tickFrappe`, `round.frappe`, une par manche, arme 114 🚀) : `aevt` `frappe-presque` à 20, `frappe` { in } à 25, puis `frappe-impact` ; l'onde emporte les adversaires (jamais les coéquipiers), façades et fûts sautent, la manche est à celui qui l'a lancée (`win.frappe` = son nom). Sa mort pendant le compte à rebours n'arrête rien. Pas en zombies, course à l'armement ni 2 contre 2.
- LIMITE DE SCORE : la mêlée s'arrêtait à 20 et le match par équipes à 25, la série était hors d'atteinte. Dès 10 d'affilée, la limite attend (`SURSIS`) et le temps aussi, d'une minute au plus.
- `client/src/world/frappe.js` : missiles cosmétiques venus du nord-ouest, champignon = UN panneau dessiné par le shader, deux anneaux, disque de braise, voile CSS. Mort par la frappe : ni rejeu ni écran de mort, on regarde. Exception voulue par Polo à « les missiles seulement en mission » : l'arène est un mode à part.
- Sons synthétisés `audio.corne`, `bip`, `cataclysme` (boutons sur `/sons.html`). NON ÉCOUTÉS ici.
- Bancs : `node --test tools/test-frappe.mjs` ; `node tools/banc-frappe.mjs [--t=-3,0.6,3] [--ou=x,y,z --vers=x,y,z]` (`__frappeT` fige l'instant), `--vrai` = toute la chaîne avec un serveur lancé sous `FRAPPE_SERIE=1` (jamais en prod).

### Acte I du fort : « Le dernier rempart » (25/12/2026, « yes go » de Polo)

- Monts d'Or, après le prologue : le général → tenir le portail pendant que neuf habitants montent (trois vagues, ~3 min) → la boule, trois salves d'engins à arrêter au-dessus de Lyon (~1 min 30) → le jour se lève. Tout est local (rien sur le réseau, pas encore à deux). Mode d'emploi et suite : `docs/FORT.md`.
- `world/fort/rempart.js`, `interception.js`, `rempartRegles.js` (PUR). ON NE TUE PERSONNE : fléchettes, ronflements (`audio.ronfle`), jamais `gore`. Un habitant touché part chez le docteur, il ne meurt pas.
- `state.phaseImposee` = heure du ciel pour ce joueur seul (envPhase) : la remettre à null en fin de mission. Le crépuscule juste après 0,5 est plus SOMBRE que la nuit : le combat se joue entre 0,43 et 0,47.
- `state.tirAppui` = une fonction : TIR (tactile, manette) l'appelle au lieu de tirer ; la remettre à null.
- Hauteur des pieds près du fort : `pied(p)` ; « x plus grand que le portail » ne veut PAS dire dedans (le chemin sud passe devant).
- XP une seule fois par `POST /quests/rempart` (`finirUneFois`, quests.js).
- `voix-fort.yml` : la branche qui le déclenche est écrite dedans ; `cloner` à la main seulement (timbres.js pointe un commit de `voix-fort-clones`).
- Banc : `node tools/banc-rempart.mjs [--de=portail|boule] [--palier=moyen] [--tactile]` (tireur automatique ; `acte1.tick` et `ciel.tick` avancent la mission plus vite que le rendu). ~5 min au palier Bas, trop long d'une traite au Moyen : le lancer en fond.

### Acte II du fort : « La fleur qui chante » (28/12/2026, scénario Coco de Polo)

- Parcours et ce que l'histoire a posé : `docs/FORT.md`. `world/fort/fleur.js` (mission, `ctx.fort.histoire.acte2`), `zephyrin.js` (Zéphyrin, Lucette, feu de camp), `fleurRegles.js` (PUR). État `S.c`, `cE`, `cZ`, `cVu` dans `lyon_fort`.
- `state.cadransFous` = secondes écoulées, ou null : viseur, écrans du Rafale et bandeau tactile affichent `cadrans(t, alt, vitesse)` (baguettes, Vélo'v…, conversions JUSTES). L'avion, lui, ne change jamais : ne pas y toucher aux commandes.
- `ctx.bivouacCouzon` { centre, fleur, note(couleur, s), chanter(s), mission } : la mission prend la main sur le « E » de la fleur par `mission.label()` / `mission.action()`.
- Le jeu de notes : quatre pétales = couleur ET forme ET chiffre ; jamais de mi (« la falaise est descendue »). Notes `audio.fleur`, `audio.guitare` (synthèse voulue : une fleur qui chante), boutons sur `/sons.html`. NON ÉCOUTÉ ici.
- Aucun équipement obligatoire : route ou avion pour les échos ; escalade, jetpack ou parachute pour le bloc ; Zita ramène au laboratoire.
- L'encart suit le joueur dans les Monts d'Or (`acte2.dehors`), pas dans Lyon. Heure de nuit imposée au bivouac seulement.
- Voix : timbres de Coco (`voix-data`), Zéphyrin H et Lucette R (inventés) dans `shared/fort-textes.js`. XP : `POST /quests/fleur`, une fois.
- Banc : `node tools/banc-fleur.mjs --de=debut|vol|bloc|labo [--palier=moyen]` ; ne pas éditer le client pendant qu'il tourne.

### Lyon ↔ Monts d'Or par les airs (25/12/2026, Polo parti en vol au nord de Lyon : « les Monts d'Or étaient pas déjà en ligne ? »)

- `shared/airs.js` (PUR) : les deux mondes sont deux morceaux de la même vraie carte, Monts d'Or = Lyon + `DECALAGE` (2559, 168, 8968) ; seuils `AIRS` par monde (annonce, charge, passe), `etape`. Tests `tools/test-airs.mjs`.
- `world/parLesAirs.js` (main.js, après createVoyage ; les deux mondes, `ctx.parLesAirs`) : au jetpack ou en avion, plein nord (plein sud au retour), l'autre monde se charge caché (cadre.js), nuage `#nuage-airs`, et l'on reprend au même point, même cap, même vitesse, même appareil (`arriver`, `releve`, `porte: 'air'`). Pas prêt : on continue de voler. Demi-tour de 20 s = préparation annulée.
  Derrière le nuage, le monde quitté lâche sa carte graphique (`quitter` : `forceContextLoss`) AVANT que l'autre s'affiche : ~1,5 Go de moins au moment de l'échange. À reprendre pour les tunnels et le train si un appareil manque de mémoire. Hors cadre ou `deviceMemory` ≤ 4 : la page change (`?arrivee=air`, état dans `lyon_airs`).
- Vitesse mesurée remise à zéro après une téléportation, sinon on était renvoyé aussitôt d'où l'on venait.
- Au sol : panneau MONTS D'OR au bout nord-ouest de Lyon (E), POI `monts-dor` ; étiquette sur la carte des deux mondes.
- `makeFlyablePlane` rend aussi `piloter()` (monter à bord d'où que l'on soit).
- Banc : `node tools/banc-airs.mjs [--seul]` (aller au jetpack, retour en Rafale ; Lyon allégé, deux mondes complets ne tiennent pas dans 8 Go).

### Objets NVIDIA dans le fort, essai (26/12/2026, « go » de Polo)

- Six objets de la bibliothèque SimReady de NVIDIA (CC BY 4.0 : crédit OBLIGATOIRE, `client/public/objets/SOURCES.md` + ligne de la carte M) : lits, table et bras de radio à l'infirmerie ; table élévatrice, moteur V12 et servantes dans l'atelier de Zita. Pas de chariot élévateur dans la bibliothèque. Écarter tout objet qui porte une marque ou un logo.
- RECETTE : action `objets.yml` (branche `donnees/objets`, seule à joindre Hugging Face) → `tools/objets/cuire.py` + `simplifier.mjs` : pièces visibles seulement, quadriques puis meshoptimizer (`Prune`, `Permissive`), faces cachées retirées, UNE image par lot (couleur et creux relus sur l'original ; alpha = brillance, plus de 0,5 = métal). 5,3 M → 30 000 triangles, ~1,5 Mo en tout.
- `world/fort/objets.js` : chargés quand la salle est bâtie, jamais au palier Bas (`?objets` les impose) ; les lits dessinés (`secours`) restent tant que les modèles ne sont pas là. Lumière cuite par sommet avec les plafonniers de la salle (`r.coque.eclat`), alerte et reflets par `matiereObjet` (bati.js). Un objet de plus = une ligne dans `poses`.
- Lieux du banc : `ftlit`, `ftlit2`, `ftradio`, `ftradio2`, `ftmoteur`, `ftmoteur2`, `ftatelier`, `ftservante` (`--query='ville=montsdor&objets'`). `tools/test-objets.mjs`.

### Une seule carte : Lyon et les Monts d'Or (26/12/2026, Polo : « que ce soit la continuité de la map et que la map charge au besoin »)

Remplace le nuage et la deuxième page de la section précédente (gardés pour les appareils à moins de 8 Go, l'iPhone, l'iPad, et `?deuxmondes`).

- `world/orDansLyon.js` (`ctx.carteContinue`) bâtit les Monts d'Or DANS la scène de Lyon, à leur vraie place, quand on y va : en avion (plus de 25 m du sol), au jetpack au nord de z = −900, à pied au nord de z = −1 900, ou par le panneau. États : repos → charge → `sol` (on peut s'y poser) → `pret`. À plus de 4,3 km pendant 90 s : la carte graphique est rendue, tout revient pièce par pièce.
- PAS DE GEL : données lues dans un worker ; la construction est faite de générateurs (`function*`, un `yield` partout où un tour de boucle peut durer) déroulés par `derouler(it, souffle)`, 4 à 7 ms par image ; un objet entre dans la scène à raison d'UN par image, shaders compilés avant (variante de la photo de la ville lointaine comprise : `ctx.compilerPhoto`). Toute nouvelle étape de montsdor.js doit suivre cette règle : `C.mesures()` donne les tranches trop longues et leur étape.
- `world/decale.js` : `decaleCtx` = un ctx dont les coordonnées sont celles des Monts d'Or (Lyon + `DECALAGE`) ; collisions, interactions, caméra, `solY`, trajets, mains sont traduits. Un module des Monts d'Or ne connaît que ce ctx ; `ctx.monde` = le vrai (absent sur la page seule). PIÈGES : un shader qui lit une position monde ajoute `decGLSL()` ; une série instanciée ajoute `modelMatrix[3]` ; les objets passent par `ctx.scene.add` du ctx décalé, jamais par la scène.
- Entre les deux : `campagne-nord`, vrai relief lointain peint comme la banlieue, cousu au bord de Lyon et passé sous le carré des Monts d'Or.
- Restent sur la page seule (`?ville=montsdor`, borne de la salle d'arcade) : chrono de la course de côte, stand de tir. La carte M ne dessine toujours que Lyon ; un joueur de la page seule ne voit pas ceux de la carte continue.
- FORT : affiches rangées par rectangles libres dans l'atlas (`Enseignes`, bati.js) : il débordait, les dernières salles visitées n'en avaient pas.
- Banc : `node tools/banc-continu.mjs [--palier=moyen --leger=6] [--budget=700] [--sans-vues] [--eval=tools/eval-continu-fort.mjs]` (fort visité, général, décollage, retour à Lyon). Mesuré (rendu logiciel, Bas) : tranches de 101 ms au pire (le fort), 16 sur 646 au-dessus de 12 ms ; ~+290 Mo de mémoire vive et ~+260 Mo de carte graphique. PAS mesuré sur un vrai appareil.

### Le vrai pays autour de Lyon, fleuves continus, gare Saint-Paul et maison de 1516 (26/12/2026, captures et photos de Polo)

- FLEUVES QUI S'ARRÊTAIENT : le Rhône et la Saône n'atteignaient pas le bord de la carte. `world/eauxBord.js` `completerEaux(data)` (main.js, juste avant markSousSol) ajoute trois polygones ; au-delà, `world/couronne.js` reprend le même lit avec le même matériau d'eau.
- LA COURONNE (`world/couronne.js`, `ctx.couronne`, `?nocouronne` coupe) : le vrai pays sur ±16 km d'après l'IGN (Licence Ouverte 2.0, crédité) — relief, photo aérienne teintée selon la nuit et l'hiver, 160 000 immeubles instanciés (fenêtres, volets, lumières dans le shader), 43 600 routes en rubans, bois, ~42 000 lampadaires. Chargée 6 s après l'arrivée, par tranches (15 ms au pire en rendu logiciel). Données : `client/public/couronne/` (7,3 Mo), refaites par l'action `couronne.yml` (`tools/couronne/couronne.py`) → branche `couronne-data` ; les fichiers de public/ sont gardés un an : tout fichier remplacé change de NOM.
  Le disque de campagne peint, `campagne-collines` et `banlieue-3d` ne servent plus que sans elle. `couronne-dessous` = photo sous Lyon, vue de dehors ou de très haut seulement ; son ourlet plonge sous les voisins (on voyait le ciel sous leur bord). `cacher(sol, carré)` : la place que prennent les Monts d'Or, seulement une fois leur sol posé en entier (`montsDor.solPret`).
- BANDE NOIRE DU LABO (fort) : deux faces dans le même plan, celle du couloir et celle du mur du labo (`sans:` dans fort/pieces.js). Deux pièces voisines ne doivent jamais dessiner la même face.
- `world/saintPaul.js`, d'après deux photos de nuit de Polo. `marquerSaintPaul(data)` avant le sol (`ctx.saintPaul`) ; `buildSaintPaulPlace` dans main.js.
  GARE SAINT-PAUL : façade travée par travée (`BAIES`), horloge à l'heure, HALL où l'on entre à pied par la porte du milieu, passage qui monte vers un quai et des heurtoirs. Repère : u vers la droite de qui regarde la façade, v vers la place, y depuis le sol du hall (`HF`). Le sol de la ville est abaissé dessous (`abaisse`, repris par affinerSol) et 12 cm sous les pavés de la place (ils étaient percés par taches). Refuge d'invasion.
  MAISON CLAUDE DE BOURG : 14 rue Lainerie, 1516, près de Saint-Paul (pas à Saint-Jean). Façade gothique posée devant le mur OSM (`b.nu` : ce mur reste aveugle, sans balcon ni vitrine).
  LUMIÈRE DE NUIT : `eclairer(mat, lampes)` = projecteurs calculés par pixel dans l'émissif, aucune vraie lumière ; réutilisable pour tout monument.
  Clocher de Saint-Paul : flèche plus haute, couronne de pierre ajourée (`couronne: true` de porchChurch).
- Bancs : `node tools/banc-couronne.mjs [--or] [--nuit] [--vues=ne,saone,haut…] [--vrai] [--palier=moyen --leger=6]` ; lieux `gspface`, `gspporte`, `gsphall`, `gsphall2`, `gspvoies`, `gspair`, `bourg`, `bourg2`, `bourgpres` (un lieu peut donner `vers: [x, z]` au lieu de `yaw`). `tools/test-saint-paul.mjs`.

### Lyon vu du ciel (26/12/2026, captures de Polo en Rafale : « l'affichage lointain qui se transforme par carré »)

- CAUSE : au-delà de la portée de vue (Élevé), immeubles, rues et sol disparaissaient par tuiles, et rien ne les remplaçait : on voyait le ciel par le trou, les bois en îles flottantes (skyline.js).
- VILLE LÉGÈRE (`world/lyonLoin.js` PUR + `batirLyon` de `couronne.js`, prête en même temps que la couronne) : là où la vraie ville s'arrête, le sol devient la photo aérienne posée sur le vrai relief (grille de 35 m) et chaque immeuble un ou plusieurs pavés (`pavesDe` coupe les emprises en L et à cour ; hauteur, toit et enduit de l'immeuble du jeu, notés par `carnet.noter` dans buildOsmBuildings). ~70 dessins pour toute la ville.
  RACCORD : le sol est coupé par un CERCLE fondu autour de l'œil (`setFarCut(p, −rayon, cam, fondu)`, atmosphere.js ; même semis de pixels des deux côtés) ; les pavés s'allument quand la tuile de 200 m de leur immeuble s'éteint (`carnet.masque`, texture 64 × 64). Toute nouvelle façon de masquer une tuile d'immeubles doit appeler `carnet.tuile`.
  Une matière `FAR_CUT` qui doit rester au-delà (disque de campagne) s'exempte comme dans banlieue.js.
- `couronne.enVol` (plus de 110 m au-dessus du sol, 60 en redescendant) : vraie ville sur 1 000 m en Élevé (`?vol=N`), portée du palier ailleurs ; au sol 1 700 m (`?sol=N`, 2 400 avant). En vol, Moyen et Bas n'utilisent plus la photo à 360° de farCity.js (elle repartait tous les 100 m), ni l'Élevé les reflets des fleuves. `vol.h` (render/instlod.js) : la hauteur compte dans la distance du petit décor, des lucarnes et des instances.
- AÉRODROME DE L’EST (remplacé par Bron, voir plus bas) : `surPiste` (couronne.js) — ni maison, ni route, ni lampadaire de l'IGN sur le tarmac et dans l'axe de la piste (la couronne y avait bâti un quartier).
- Trou clair dans les Monts d'Or vus d'avion : la carrière de Couzon, seule à dessiner son sol, était masquée au-delà de 5,2 km. Horizon : valeurs lissées et descente des crêtes selon une distance adoucie (marches d'escalier vues de 900 m d'altitude).
- Banc : `node tools/banc-ciel.mjs [--nuit] [--meteo=pluie] [--noms] [--vues=…]` (points de vue des captures ; `--portee=2400` impose la portée d'Élevé au palier Bas). Mesuré ainsi, même lieu avant → après : croisée des fleuves 565 → 315 dessins, Tête d'Or 533 → 314, à 320 m au-dessus du Rhône 678 → 339, Bellecour au sol 660 → 498. PAS mesuré sur un vrai appareil. Tests : `tools/test-lyon-loin.mjs`.

### Aérodrome de Bron, haute altitude, vol à Mach 1, voyages instantanés (26/12/2026, demande de Polo)

- AVION PERDU EN CHANGEANT DE CAMÉRA : ce n'était pas la caméra. `world/culling.js` mesurait la hauteur du JOUEUR au-dessus du sol pour tout objet : au-delà de ~860 m il masquait l'avion du joueur lui-même. `ecartHauteur` compare maintenant à la hauteur propre de l'objet.
- BRON À SA VRAIE PLACE : `shared/bron.js` (PUR : repère, piste 16/34, clôture, `PLACES`), `world/bron.js` (`ctx.bron` : sol dur, balisage, PAPI, bâtiments, tour, navette vers Bellecour ; chargé quand on y va), avions garés là par aviation.js. L'aérodrome inventé à l'est de la carte n'existe plus dans la vraie ville (les vraies maisons y sont revenues) ; il reste dans la ville procédurale. Le Grand Prix du ciel se court toujours au-dessus de Lyon.
  Données : action `bron.yml` (`tools/bron/bron.py`, IGN) → branche `bron-data` → `client/public/bron/` (2,2 Mo, chargés à la demande ; fichier remplacé = nouveau nom). SOURCES.md.
- VOL (`player/vol.js`, PUR) : Rafale 1 390 km/h en bas, 1 912 en haut (Mach 1,8), postcombustion au-delà de 85 % des gaz, plafond 15 240 m ; avions à hélice 3 000 m. Virage borné par la charge, sous-pas : à Mach 1 on ne traverse pas un immeuble. Bord : message à 22 km, demi-tour à 25 km. Mach affiché à partir de 0,8 (HUD tactile et viseur.js).
- HAUTE ALTITUDE (`world/hauteCiel.js`, `hauteur.js`) : photo réelle de la région jusqu'à 65 km (`region.webp`, chargée au-dessus de 450 m), mer de nuages à 2 100 m quand il fait gris, la pluie et la neige restent dessous, ciel qui s'assombrit. `camera.far` 72 km ; plan proche 1,5 m en vue de dos au-dessus de 150 m.
- VOYAGES (`world/voyages.js`, `ctx.voyages.aller('bellecour' | 'bron' | 'fort')`, `.vers(x, z)`) : ☰ → Jouer → Voyage instantané, menu N, carte M (« ⚡ Y aller » pour les lieux lointains), `?arrivee=bron|fort`. L'avion quitté en vol rentre à sa place.
- Bancs : `node tools/banc-bron.mjs [--palier=eleve --leger=8] [--meteo=gris] [--nuit] [--tactile] [--vues=…] [--eval=tools/eval-mach.js | eval-voyages.js]` ; tests `test-vol.mjs`, `test-bron.mjs`. Mesuré (Bas) : 49 à 139 dessins et 0,09 à 0,37 M triangles en altitude. PAS mesuré sur un vrai appareil, mur du son NON ÉCOUTÉ.

### Vol plus fluide, nuages en volume, GPS en avion, patrouille de Rafale (26/12/2026, retours de Polo sur tablette)

- FLUIDITÉ AU-DESSUS DE LYON (24 à 39 i/s relevées) : la vraie ville restait dessinée dans un cylindre sous l'avion, à toute hauteur. `porteeAuSol(v, h)` (render/instlod.js) = le cercle que coupe la sphère de portée ; `cullTiles` et `couronne.couper` s'en servent, il se referme en montant (plus rien au-delà de la portée, ~1 000 m). `createHautVol` (world/culling.js) retire au-dessus de 500 m les objets `noCull` (monuments, ponts, traboules, crypte…) par leur masque de CALQUES. Ombres de ville figées au-dessus de 700 m, bruit du ciel et grain de la photo calculés seulement là où ils se voient, invasion en pause au-dessus de 300 m. Même vue, palier Moyen : 900 m 517 → 371 dessins, 2 700 m 550 → 363, 7 600 m 236 → 212. Bancs : `banc-bron.mjs --eval=tools/eval-vol-dessins.js | eval-vol-cpu.js`. PAS mesuré sur un vrai appareil.
- `couronne-dessous` (photo sous Lyon, sans lumière) reçoit celle d'un sol plat (`uPlat`) : un carré de 7 km se détachait vu de 15 km.
- GPS AUX COMMANDES D'UN AVION : une ligne en haut à gauche (`#guide-hud.en-avion`), au-dessus de `#plane-look`, la zone tactile de la caméra qui prenait le doigt sur la croix. `body.aircraft-touch-mode` décale l'info et les messages. Bandeau des quartiers muet au-dessus de 250 m.
- PATROUILLE (`world/patrouille.js`, tracés PURS dans `patrouilleTrace.js`) : ronde de deux Rafale tous les 3 puis 4 jours DE JEU (10 min chacun), sur `Date.now()` ; après la foudre de Louis XIV, passage à 1 440 km/h dans l'axe de la Presqu'île (local). `emission()` = son avec son retard : rien avant, bang après le passage. `audio.bang`, `audio.survol`. Boutons dans `?labo` ; `ctx.patrouille.ronde()`, `.repondre()`. Banc : `--eval=tools/eval-patrouille.js --tactile --ecran`.
- MUR DU SON : à bord, pas de bang (on vole plus vite que lui), seulement une secousse ; en vue de poursuite, `audio.bang`. NON ÉCOUTÉ ici.

### Patrouille au tir sur la statue, carré brun, nuit au-dessus des nuages (26/12/2026, captures de Polo)

- PIÈGE des copies de contexte : `rotatedCtx` (utils.js) et `belleCtx` (cityReal.js) recopient `ctx` (`...ctx`) AVANT que main.js y pose ses crochets. `ctx.onRoi` et `ctx.notify` y sont donc des accesseurs vers le vrai contexte : sans cela, tirer sur Louis XIV ne réveillait ni la Garde Royale ni les deux Rafale dans la vraie ville. Tout crochet posé plus tard et lu par un constructeur de la place Bellecour a besoin du même accesseur. Banc : `banc-bron.mjs --eval=tools/eval-statue.js` (tire sur les VRAIS maillages de la statue ; l'ancien essai appelait `repondre()` directement et ne voyait rien).
- `render/air.js` = UNE loi de l'air vu d'avion (`AIR_U`, `AIR_PARS`, `airDe(pos)`, miroir JS `airK`), qui se raréfie en altitude. Tout matériau visible de haut doit la porter ; `voilerAir(mat)` la pose sur un matériau quelconque AVANT sa première compilation (orDansLyon.js le fait pour ce qui passe par sa file ; un maillage ajouté plus tard à un sous-groupe doit le faire lui-même : sol des Monts d'Or). Le « carré brun » autour de Lyon était les Monts d'Or détaillés, sans voile. `AIR_U.uNuit` baisse les lumières de la ville sous la mer de nuages.
- Au-dessus de 150 m, la hauteur compte presque double (`hauteurComptee`, instlod.js) : plus rien de la vraie ville à 620 m, seulement la ville légère. Étoiles éteintes de jour, même très haut.
- Banc : `tools/eval-carre.js` (points de vue exacts des captures, Monts d'Or chargés).

### Lyon ↔ Chamonix en vol, les vraies Alpes (27/12/2026, demande de Polo)

- DONNÉES : `tools/alpes/alpes.py` (action `alpes.yml`, branche `donnees/alpes` → `alpes-data`) : 287 × 172 km, `alpes.pak` (735 carreaux de 8 192 m : relief à 64 m, photo à 16 m) et `alpes-loin.bin` (tout le rectangle, relief 512 m, photo 70 m). Le serveur les récupère tout seul (`startAlpesAutoUpdate`, ETag) et sert `/alpes/index.json`, `/alpes/loin.bin`, `/alpes/t/i_j.bin` en ne lisant que la tranche demandée (`server/src/alpes.js`). En dev : les deux fichiers dans `client/public/alpes/` (hors git). Crédits : `tools/alpes/SOURCES.md`.
- `shared/alpes.js` (PUR) : tout est rangé dans le REPÈRE DE LYON ; `repere(ville)`, `passer(de, a, p)`, `prochain(monde, …)` (quelle page ensuite), `BORNES`. Tests : `tools/test-alpes.mjs`.
- `world/alpes.js` (`ctx.alpes`) : 54 morceaux de loin + une réserve FIXE de places (14 / 30 / 46 selon le palier) pour les carreaux de près, jamais libérées, réutilisées. Le morceau de loin s'efface sous un carreau prêt (texture-masque). Le sol est troué sous Lyon (couronne.js) et sous le massif de Chamonix (montagne.js), avec raccord de hauteur sur 1,1 km. Chargé au premier vol au-dessus de 330 m. Remplace en vol la région en photo et la silhouette peinte de l'horizon. `ctx.terrainHeight` marche partout. Neige selon la saison, bourgs allumés la nuit. Loin de Lyon la vraie ville est masquée (`eloigner`), sa mémoire graphique rendue avant de charger une autre page (`alleger`).
- TROIS PAGES (`world/versChamonix.js`) : Lyon → `?ville=ciel` (cielSeul.js : les Alpes et l'avion, rien d'autre) → Chamonix, et retour. RAISON : deux gros mondes ensemble dépassent la mémoire d'un onglet. Chaque page se charge cachée pendant le vol ; appareil à peu de mémoire ou hors du cadre : changement de page derrière un nuage. Repères dans le ciel (`REPERES`).
- PAGE QUITTÉE : message `mourir` du cadre (monde.html, main.js) — elle vide ses tableaux, ferme le son et la carte graphique. Sans cela le navigateur gardait plus d'un gigaoctet après CHAQUE passage (tunnels et trains compris). Mesure : `tools/banc-memoire-cadre.mjs`.
- PROFONDEUR : plan proche à 3 m de dos, 1 m à bord ; l'habitacle est dessiné dix fois plus grand et plus loin (`setLoupe`, fov.js : même image).
- L'air (`airDe`) se mêle APRÈS `<colorspace_fragment>`, dans la couleur affichée par le dôme ; en vol `ctx.fogAltitude` réduit la brume du jeu (sinon le pays de Lyon portait les deux).
- Bancs : `banc-bron.mjs --eval=tools/eval-alpes.js`, `banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-alpes-cham.js` (survol, saut, parachute, skis), `banc-vols.mjs` (aller-retour complet, quatre échanges de pages). `?noalpes` coupe.

### Postures, parapente, traces, tambours, un seul soleil (27/12/2026, retours de Polo sur tablette)

- POSTURE OS PAR OS : `ctx.selfPose.posture` (son corps, selfBody.js) ou `group.userData.posture` (autres joueurs) → `tenirPosture` d'avatars.js, après le clip `idle` : bassin descendu / reculé, dos et tête penchés, chaque cheville à sa place par cinématique inverse. `world/postures.js` (PUR, `tools/test-postures.mjs`) : `chaise(k, pieds)` (skis et planche, k = recherche de vitesse, saut, chute ; `cheville` pose le pied dans la fixation, pente comprise), `sellette(t, virage)`. Le clip `crouch` est un tireur, un genou à TERRE : ne pas s'en servir pour des genoux fléchis. `vol: true` = pas d'ombre de contact (blobs.js). Le bassin est remis à la main quand la posture finit : le mixeur ne réécrit pas une valeur qui n'a pas changé.
- PARAPENTE : `world/parapente.js` `makeParapente()` (voile à caissons translucide, suspentes sur trois rangs → élévateurs → mousquetons → sellette, poignées et commandes de frein ; `userData.freiner(g, d)`, `userData.mains`), le même pour soi et pour les autres (`EQ_PARAPENTE` 512 EN PLUS de `EQ_PARACHUTE`, plafond `eq` du serveur 1023). Voile, corps et mains (`ctx.armsHold`) posés dans `follow()` par `poserVoile`, tout se balance autour de l'œil (`OEIL`). Textes sans noms de touches sur tablette (`tactile()`).
- TRACES DE MOTONEIGE : 4e valeur d'une bande de neigeFx.js = son avance ; celles des patins naissent sous eux (`patins: 1.95`), celle de la chenille à l'arrière.
- DOUBLES PISTOLETS : l'axe d'un tambour est PARALLÈLE AU CANON (les cartouches y sont couchées comme dans l'arme), face ronde vers l'œil.
- UN SEUL SOLEIL : le dôme ne monte pas avec l'œil (Chamonix) ou reste 160 m dessous (Lyon) ; soleil, lune et étoiles du shader se lisent sur `vrai` (direction depuis la CAMÉRA), le dégradé garde `dir`. Sphères et halos dessinés au fond de l'image (`auFond`, main.js) : ils passaient devant les sommets plus lointains. Étoiles rondes, Voie lactée en bruit doux, rien tant que le soleil est levé.
- À-COUPS EN VOL : la page cachée rend la main entre les gros morceaux du démarrage (`souffler`, main.js : armes, mains sculptées, PNJ, butin), `?ville=ciel` ne préchauffe aucune arme, `renderer.debug.checkShaderErrors` seulement avec `?debug`. Banc : `node tools/banc-acoups.mjs` (tâches longues et fonctions en cause pendant le chargement caché ; en rendu logiciel, « (program) » = le dessin). PAS mesuré sur un vrai appareil.
- Banc : `node tools/banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-postures.js --palier=moyen` (skis, planche, parapente, autre joueur, traces, soleil, nuit).

### La ville par carrés (27/12/2026, d'après truescale.earth, « affichage par carré » demandé par Polo)

- PRINCIPE (`render/carres.js`, `carres.worker.js`, `carresPaquet.js` PUR) : un carré de ville (`userData.cityTile` ou `tileOf`) à plus de `portée + 320 m` S'ENDORT — tampons rendus à la carte graphique, sommets TRANSFÉRÉS à un worker qui les compresse (différences + octets rangés par rang + deflate : ~5 fois moins) ; il se réveille à `portée + 150 m` (plus tôt en vol), un peu par image, et part à la carte graphique SANS être dessiné (`monter`, gamme de dessin vide). Endormi, sa géométrie est VIDE : jamais lire les sommets d'une tuile de ville sans vérifier `geometry.attributes.position`. `ctx.carres.stats()`, `.attente()`, `.loin(m)`, `?sanscarres`.
  (Palier Moyen : rien ne dort, tout est en lots ; seuls les murs à plat et les originaux libérés comptent : tableaux 1 162 → 910 Mo.)
  Restent éveillés : les tours vues de partout (`noCull`), les lots du palier Moyen (`enLot`), immeubles et sol aux paliers Bas et Moyen (la photo de farCity.js les dessine), tout pendant l'arène et le tournage.
- MURS À PLAT (`world/grid.js` `pushMur`) : les ~552 000 boîtes des façades ne sont plus des objets ; `nearby` refabrique EXACTEMENT les mêmes à la demande (cache). Un nouveau mur de ville = `pushMur`, une boîte particulière = `push`.
- ORIGINAUX LIBÉRÉS : `tileBigMeshes(…, { garder })` vide les sommets du maillage d'origine une fois découpé, sauf le sol (`ctx.terrainMesh`, relu par greens, grass, jardins, tranchees).
- La carte des hauteurs des ombres (ombresVille.js) dessine la ville en six passages et libère les carrés lointains ; la préchauffe en fond les saute. Au palier Élevé la portée de départ monte à 1 700 m (celle du sol), plus à 2 400.
- Mesuré (rendu logiciel, Élevé, Bellecour) : tas affiché 1 777 → ~1 315 Mo, tampons 567 → ~447 Mo ; sur le même tour de carte l'ancienne version finissait tuée faute de mémoire. PAS mesuré sur un vrai appareil : le rapport de fluidité dit combien de carrés dorment et le réveil le plus long. Le temps de CONSTRUCTION de la ville n'a pas changé (les immeubles n'en sont que ~6,5 s sur ~36).
- Bancs : `node tools/banc-memoire.mjs [--palier=] [--query=sanscarres]` (tour de carte), `banc-ciel.mjs --eval=tools/eval-carres.js [--query=sanscarres]` (Fourvière et ciel) ; `node --test tools/test-carres.mjs`.

### Nuages en volume, éjection, caméra cinéma, pluie et neige (27/12/2026, retours de vol de Polo)

- NUAGES (`world/nuagesVol.js`, bruits `nuagesBruit.js` PUR faits dans `nuages.worker.js` ; remplace merNuages.js) : vrai volume entre 1 870 et 2 560 m, marché dans une PETITE image (Élevé 1/3, Moyen 1/3,6, Bas 1/5) puis posé dans la scène à sa profondeur, jamais à moins de 75 m de l'œil → plus rien dans la cabine. Dessinés en vol seulement (les cumulus peints du ciel s'effacent, `ctx.cumulusPeints`), `ctx.nuages.rendre` juste avant le rendu ; la petite image rapetisse seule quand l'appareil peine. Banc : `tools/banc-nuages.mjs`.
- À-COUPS EN VOL À CHAMONIX : épicéas, finesse du relief et décor des Alpes passent par des files à budget (~2 ms par image). Avant / après (JS seul, 700 images à 390 m/s) : pire 147 → 23 ms. `tools/eval-vallee.js`. Bord du relief réparé (`reparerBord`, orGrille.js : la dernière rangée était fausse de 488 m).
- MATRICES FIGÉES (freeze.js) : après avoir déplacé un objet à la main, `updateMatrix()` puis `updateMatrixWorld(true)` avant d'y lire un point. Sinon une image de retard = 3 m à 700 km/h : les mains du pilote, posées ainsi, étaient invisibles en vol. En avion, `arms.setHold` est lu APRÈS les updatables. Loupe de cabine (fov.js) : ce qui est porté par la caméra doit avoir `frustumCulled = false`.
- ÉJECTION DU RAFALE (`world/ejection.js` : `TEMPS`, `pasSiege` PUR ; pièces `siegeEjectable.js`) : mains sur la poignée → verrière → fusée vue de dehors → parachute de freinage → séparation (voile automatique sous 420 m ou en urgence). aviation.js `gate.action` passe la main à `ctx.ejection.lancer`, qui la rappelle quand le siège part. L'avion à hélice garde le saut simple. Pas vu des autres joueurs.
- CAMÉRA LIBRE : `ctx.cameraLibre = (camera, dt) => …` emprunte l'œil le temps du rendu (main.js le remet, et cache ce que porte la caméra) ; `.fin()` facultatif.
- CAMÉRA CINÉMA (`world/cinema.js`, `ctx.cinema`) : F9, ☰ → Jouer → 🎥, menu N ; toucher ⏭, H ou CAM = plan suivant. Plans dans `PLANS` (avion / auto / pied), en multiples de la taille du sujet ; jamais dans l'arène. Une étiquette flottante doit porter `userData.repereJeu` ou `depthTest: false` pour disparaître de l'image. Banc : `tools/eval-cinema.js`.
- PLUIE, NEIGE, IMPACTS (`world/precipitations.js`) : tout dans le shader, boîte repliée autour de la caméra qui rend ; traits selon la vitesse relative ; couronnes et ronds au sol, larges sur l'eau ; rien sous un toit (`ctx.cityShadows.hauteurs`, stocké + `base`) ni dans l'habitacle. Banc : `tools/eval-pluie.js`. Toujours PAS de bruit de pluie.
- Mesure de fluidité : lignes « nuages en volume » et « pluie ou neige ». Rien de tout cela n'est mesuré sur un vrai GPU.
- Tests : `tools/test-ejection.mjs`, `tools/test-cinema.mjs`.

### Hélicoptère Tigre, champ de vision à bord (27/12/2026, modèle de Polo)

- MODÈLE : `client/public/avions/tigre.glb` (de près : cellule, rotor, rotor de queue, tourelle) et `tigre-loin.glb`, cuits par `tools/avions/tigre.py` puis `tools/voitures/assembler.mjs --tigre`. Origine sur l'axe du rotor, roues à y = 0 ; axes dans `AXES` (`world/tigre.js`). Remplacer un fichier = nouveau nom.
- `world/tigre.js` `creerTigre()` : rotors (pales puis disque flou selon le régime), tourelle qui suit le centre de l'écran, vitres peintes effacées par le shader à bord. La PLANCHE DE BORD EST PROVISOIRE (deux écrans peints, manche cyclique, pas général) en attendant les modèles de Polo.
- VOL : `player/volHelico.js` (PUR, `tools/test-helico.mjs`) : commandes lâchées = il freine et tient le stationnaire ; mêmes commandes que l'avion (gaz = pas général, manche = inclinaison). `vjet` 2 sur le réseau = hélicoptère. Il se pose et décolle sur place, change de monde comme un avion, attend à Bron (`PLACES.tigre`, shared/bron.js), sans licence.
- ARMES : canon de nez (TIR) et roquettes alternées des deux paniers (ROQ., K).
- `creerViseur({ arme, seuil })` : libellé de l'arme et regard à partir duquel le viseur s'efface.
- CHAMP DE VISION À BORD (`player/fov.js`) : réglage SÉPARÉ de celui à pied, 60 à 170 (`lyon_fov_bord`, `?fovbord=N`, ☰ → Réglages et menu N), voitures, avions et hélicoptère en vue intérieure ; jamais en vue de dos. Tant qu'il n'est pas réglé, il suit celui à pied. À bord les mains gardent leur vraie échelle (`reel`), elles tiennent les commandes du modèle. Au-delà de ~150 le centre devient minuscule et les bords s'étirent (projection plane), c'est normal.
- aviation.js : en quittant la vue intérieure, `ctx.armsHold` doit repasser à null (un commentaire avalait la ligne : les mains restaient figées).
- Sons `helico-*` (CC0, freesound), NON ÉCOUTÉS ici, boutons sur `/sons.html`. Bancs : `banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-tigre.js`.

### Boîte noire, voltige de l'hélicoptère, neige qui craque, mains prises (27/12/2026, captures et demandes vocales de Polo)

- BOÎTE NOIRE (`client/src/boiteNoire.js`, `ctx.boite`) : enregistre TOUTE SEULE, tout le temps : une tranche de 10 s (engin, monde, lieu, vitesse, hauteur, i/s) et chaque image figée avec sa cause (`causeDe`, PUR) : partie de la boucle, animation fautive, shaders / géométries / textures envoyés, morceau de monde qui arrive, page cachée qui se charge, ménage mémoire. Suit d'une page à l'autre (`lyon_boite`, 15 min), signale une page morte sans prévenir (`lyon_boite_vie`). ☰ → Réglages → ✈️ Boîte noire, menu N. À demander après un vol AVANT toute optimisation. Elle tient la place de `state.banc` dans la boucle (`marque`, `animer`). `ctx.updatables.push` note l'étape de construction (`nomBoite`). Test `tools/test-boite.mjs`.
- VOL AU RAS DE LYON (24 à 29 ms de calcul relevées) : aux commandes, `couronne.enVol` vaut dès 9 m du sol (110 avant : la vraie ville restait dessinée jusqu'à 1 700 m) ; `volK` (main.js) resserre encore la portée quand le processeur peine ; carte d'ombre une image sur 3 décollé ; photo des reflets au plus toutes les ~7 s de vol ; petits plans d'eau du pays réunis. Mesuré (Élevé, même vol) : 1 156 → 773 dessins par image. PAS mesuré sur l'appareil. Bancs : `tools/eval-rasoir.js`.
- VOLTIGE DU TIGRE (`volHelico.js`) : la vérité est `v.q` (quaternion). Jusqu'aux 4/5 du manche = assiette, à fond tiré ou de côté = vitesse de rotation sans limite (looping, salto arrière, tonneau) ; lâché, il se redresse au plus court. `v.figure` → `onFigure`. Il tourne autour de son centre (2,3 m), la caméra de dos garde l'horizon (`v.camQuat`, `v.cap`).
- NEIGE VUE D'AVION : `NEIGE_PARS` / `neigeVue` (render/air.js), posée AVANT l'air et dosée par la photo (`neigeBois`) sur le pays de Lyon, ses toits et les Alpes ; elle s'arrêtait net au bord du pays. `AIR_VOILE` : la neige du jeu (atmosphere.js) se voile aussi avec la distance.
- PAS DANS LA NEIGE : `ctx.neigeSous(p)` 0 / 1 (fine, ville) / 2 (croûte, montagne) → `audio.footstep(k, neige)` et `stepAt(…, neige)` ; `pas-neige-0..7`, `pas-neige-fine-0..4` (CC0, recuperer.py option `neige`). NON ÉCOUTÉ ici.
- MAINS PRISES (`state.mainsPrises`, `body.mains-prises`) : wingsuit, parapente, chute, parachute, éjection : ni arme, ni bombe, ni boutons d'action. Toute nouvelle activité à deux mains s'ajoute à cette condition (main.js).
- Écume du fleuve : motif lu sur une composante qui varie (`.y`), l'ancienne valait toujours ~1. Gouttes sur l'objectif : pas sous la neige (`ctx.tombeNeige`). Sentiers d'altitude non dessinés l'hiver. Benne du téléphérique refaite, vitres claires.

### Missiles guidés, alerte et leurres (27/12/2026, demande de Polo : « un peu à la Battlefield »)

- Rafale et Tigre l'un contre l'autre, et contre tout véhicule : `shared/missiles.js` (PUR : vol du missile, réserves, cadence des bips, adversaire d'exercice), `server/src/missiles.js` (le serveur fait voler et juge ; messages en tête du fichier), `client/src/world/missiles.js` + `ui/missiles.css` (`ctx.missiles`). R / bouton MISSILE, F ou A / bouton LEURRES, pris en capture seulement aux commandes. Quatre missiles (un de plus toutes les 9 s), deux salves de leurres (16 s chacune).
- Appareil touché : sa coque encaisse (« Dégâts des avions et des hélicoptères » ci-dessous) ; voiture : 100. Sorti de son appareil, on n'est plus une cible. Un mur ou une colline arrête le missile : c'est le TIREUR qui le voit et le dit (`mmur`), le serveur n'a pas la carte. Voitures du trafic : locales (`ctx.detruireVoiture`).
- Un avion est diffusé à plein débit jusqu'à 5 km (`AIR`, etats.js), et un pilote reçoit ainsi les véhicules ; les piétons restent à 220 m.
- EXERCICE AÉRIEN (menu ☰ → Jouer, menu N) : adversaire LOCAL du même genre, il vise, tire, lâche ses leurres ; touché, on ne perd rien. C'est le seul moyen d'essayer tout seul.
- Bancs : `tools/test-missiles.mjs` ; `node tools/banc-missiles.mjs [--appareil=tigre] [--tactile]` (exercice, puis duel avec un faux joueur du serveur). Sons sur `/sons.html`, NON ÉCOUTÉS ici.

### Dégâts des avions et des hélicoptères, souffle du rotor (30/12/2026, demandes de Polo)

- RÈGLES : `shared/coque.js` (PUR) ; juge : `server/src/coques.js`. Aux commandes, TOUT ce qu'on reçoit va à la coque de l'appareil, jamais au pilote : canon 7 points, roquette ou bazooka 55, missile 100, balle à pied un dixième de ses dégâts. Coques : hélice 60, Rafale et police 100, Tigre 150 (il encaisse un missile, en feu, pas deux). Étages : 1 il fume (≤ 66 %), 2 il brûle (≤ 35 % : commandes molles `v.mal`, il se consume en ~16 s), 3 perdu → éjection chez son pilote, victoire au tireur (`mabat`). Posé et arrêté (`ps` des états) : réparé en 10 s.
- RÉSEAU : `et` (étage) en FIN de ligne d'état ; `coque { id, k, e, by }` au pilote et au tireur ; `epave { g, v, f }` quand un appareil est quitté en l'air : chacun fait tomber celui qu'il VOIT (`remotes.detacher`, `pasEpave`).
- CLIENT `world/degats.js` (`ctx.degats`) : `CibleAir` = volume de tir sans maillage (des boîtes, `raycast` maison) rangé dans `ctx.shootables` : canons, armes à pied et tireurs le touchent sans rien savoir. `aimant()` : aide à la visée du canon au doigt et à la manette ; le tir du Tigre CONVERGE sur l'appareil visé (la caméra est 7 m plus haut que l'arme). Flammes = sprites enfants de l'appareil, fumée = nuage de missiles.js. Jauge `#coque`.
- EXERCICE AÉRIEN : même système, en local ; l'adversaire tire aussi au canon, on ne perd rien.
- FUMÉE D'UN HÉLICOPTÈRE : plaquée vers le bas par le rotor puis emportée derrière (`bouffee(…, pousse, suite, opacite)`).
- SOUFFLE DU ROTOR : `render/ventRotor.js` (uniformes PARTAGÉS, deux hélicoptères au plus) + `world/souffleRotor.js` (`ctx.souffleRotor`, `?nosouffle`) : herbe, prés, buissons, sapins et houppiers proches se couchent vers l'extérieur sous une trentaine de mètres, couronne de poussière ou de neige sous une quinzaine. Nouveau feuillage : `ROTOR` dans ses uniformes, `ROTOR_PARS`, `ROTOR_PLIE(mètres, hauteur 0..1)`.
- Tests : `tools/test-coque.mjs`. Alarme sur `/sons.html`, NON ÉCOUTÉE.

### Modèles de Polo : AK, cockpit du Tigre, char Leclerc (27/12/2026)

- AK EN FICHIER (`player/armesGlb.js`, `public/armes/`, recette `tools/armes/ak.py`) : l'arme modelée par le code s'affiche d'abord, `habillerArme(modele, id, { loin })` la remplace en gardant `userData.mag` et `userData.levier` (les gestes ne changent pas). `VISEE_FICHIER` (weapon.js) = organes de visée du fichier ; `SIGHTS` reste celui de l'arme du code (testé). Balle = douille + ogive assemblées, au bord du chargeur ; la douille sert aussi aux éjections. Camos : la photo (bois et acier dans la même image) s'efface. Autres joueurs et armes au sol : `ak-loin.glb`. Le mur d'armes de l'arène garde l'arme du code.
- `render/glb.js` `geometriePlate(o)` : géométrie en mètres d'un maillage compressé (positions entières + échelle sur le nœud) — obligatoire pour un InstancedMesh ou tout code qui lit les sommets.
- COCKPIT DU TIGRE (`world/tigreCockpit.js`, `public/avions/tigre-cockpit.glb`, `tools/avions/cockpit-tigre.py`) : cuve, manche, pas général, siège ; tout depuis l'œil. Écrans = deux toiles (assiette ; rotor, couple, armement). Il remplace la planche provisoire.
- CHAR LECLERC (`world/chars.js`, modèle `world/leclerc.js`, conduite PURE `player/charPhysics.js`, `tools/chars/leclerc.py`) : un à Bron (`PLACES.char`), un sur Bellecour (`place()` : emplacement libre, le même chez tous). Véhicule ordinaire (`ctx.startDrive`) avec trois crochets lus par controls.js : `conduire` (à la place de stepCar), `regarder` (la visée), `cadrer` (la caméra), plus `ecraser(b)` pour les voitures garées. Tourelle à son rythme vers le point regardé ; le rond = où l'obus tombera.
  Chenilles : UN maillon et UN galet du modèle, instanciés le long de l'enveloppe des roues ; `avancer(gauche, droite)` en mètres.
  Réseau : `veh` 1, `vt` = rang de `'char'`, tourelle et canon dans `vpx` / `vrz` ; obus = `shot` avec `o: 1` (relayé à 1 500 m, seulement si `vt` = 10). Dégâts : `toucher(ctx, p, 7, { obus: true })`, 100 au premier touché.
  `ctx.ecraserGaree(b)` / `ctx.ecraserGarees(x, z, r)` (parked.js) retirent une voiture garée ; l'épave aplatie est locale, 45 s, huit au plus.
- PIÈGE : `Object.assign(cible, { get x() … })` lit l'accesseur UNE fois : `Object.defineProperty`.
- Bancs : `banc-ciel.mjs --eval=` `tools/eval-ak.js`, `eval-tigre-bord.js` (Chamonix), `eval-char.js` (Bron : palier Bas, le Moyen y manque de mémoire ici), `eval-char-ville.js`. Tests : `tools/test-char.mjs`.

### Formule 1 et pilotes de Polo (28/12/2026)

- DEUX FORMULE 1 à Bellecour, à côté de l'hypersportive (`ctx.f1s`, POI 🏁) : l'azur = carrosserie de la 1re voiture de Polo + baquet et harnais de la 2e, la rouge = la 3e ; roues, baquet et volant communs (`public/voitures/f1-*.glb`, 5,4 Mo en tout, téléchargés à moins de 60 m). Recette `tools/voitures/f1.py` puis `assembler.mjs --f1`. La TEINTE choisit la livrée (`f1Nom(hex)`) : elle passe déjà sur le réseau (`vc`), code `f1` en FIN de `CAR_KINDS`.
- `world/f1Modele.js` : `habillerF1(rig)` sur le rig ordinaire ; `rig.animer(dt, v)` (driveFx.js, dedans comme dehors) tourne le volant, peint son écran (rapport, km/h, tours, diodes) et pose le pilote ; `rig.plongee` = regard un peu plus bas (controls.js). L'écusson d'une vraie marque sur le volant est remplacé à la cuisson par le nôtre, les bandes des chaussures aussi : aucune marque.
- À BORD ON EST LE PILOTE : c'est l'exception à « jamais les bras de l'avatar à la première personne » — même corps, mêmes gants que dehors ; `sansTete` retire casque, cou et haut du buste (index à part, sommets partagés) et le shader efface ce qui est à moins de 34 cm de l'œil.
- PILOTES (`avatars/pilote_azur.glb`, `pilote_rouge.glb`, `tools/pilotes/pilote.py`) : modèles en A SANS squelette → avatars du jeu. Le gabarit Rocketbox est amené dans la pose du modèle (articulations relevées à la main, `Pg` / `Hg`), ses poids sont lus au plus près (casque, HANS et doigts à part), puis le modèle est ramené dans la pose de repos : toutes les animations du jeu marchent (`buildAvatar('pilote_azur')`). Un prochain personnage de Polo : mêmes étapes, relever ses articulations. `userData.mains.coude` = vers où plient les coudes.
- Dehors, chaque pilote attend près de sa voiture (pas au palier Bas) et disparaît quand on prend le volant.
- CONDUITE : ~260 km/h, 0 à 100 en ~2 s, 100 à 0 en moins de 16 m (`brake` 34) ; moteur = un vrai V10 de 2003 (Ferrari F2003-GA à Suzuka, CC0) en haut, un V8 de 2012 en bas (`tools/sons/f1.py`, sept rapports, bouton sur `/sons.html`). NON ÉCOUTÉ ici.
- Bancs : `client/banc-f1.html` (`window.voir(voiture, œil, visée, champ, { dedans, volant })`), `tools/eval-f1.js`, `tools/test-f1.mjs`. Un « texSubImage2D: Overload resolution failed » au banc = carte graphique logicielle à court de mémoire (contexte perdu), pas un bug du jeu : alléger par `--query=nolidar&notoits…`.

### Rejoindre un joueur en vol, F1 rouge en V8 (28/12/2026, demandes de Polo)

- PATROUILLE À PLUSIEURS : `player/escorte.js` (PUR, `tools/test-escorte.mjs`) = guidage : interception à pleine vitesse, vitesse épousée, place 30 m derrière, 20 m de côté (celui où l'on arrive), relief évité ; s'il file plus vite que nous on met le cap sur lui sans tricher ; s'il vole trop lentement on tourne autour. `world/escorte.js` (`ctx.escorte`) : bouton `#escorte` en vol, touche X, menus → « Rejoindre en vol ». Avions seulement (Rafale, avion à hélice) ; on peut suivre n'importe quel appareil. `vehicle.guide(…)` remplace les commandes dans controls.js ; manche touché plus d'un quart de seconde = main rendue, gaz calés sur la vitesse. Message `patr { id, on }` : l'autre est prévenu ; deux qui se suivent : celui qui reçoit la demande redevient meneur.
- HORLOGE DE L'EXPÉDITEUR : `tv` (ms, en FIN de ligne de `states`, avions seulement) → `creerHorloge` (remotes.js) : à Mach 1, dater les positions à leur arrivée les faisait sauter de plusieurs mètres. `remotes.enVol()` = position et vitesse des avions.
- Banc : `banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-escorte.js` (faux joueur, horloge virtuelle).
- F1 : flanc intérieur des pneus rendu à la roue (on voyait la route à travers) ; fichiers `f1-2-*.glb`. La ROUGE est en V8 (`engineStart('f1v8')`, `f1-v8-*.mp3`, V8 de 2012, CC0), l'azur garde le V10.
- F1, suite : les roues cuites sans vue de DESSOUS perdaient la bande de roulement posée au sol (trou qui tournait avec la roue) → `f1-3-pieces.glb`. RALENTI enregistré commun aux deux (`f1-ralenti.mp3`), plus de coup de gaz au démarrage. Au volant on ne ramasse plus d'arme ni de radio en roulant dessus (loot.js, radioPickup.js).

### Personnages de Polo, Louis XIV et sa garde (28/12/2026)

- PERSONNAGES (modèles Meshy bras écartés, sans squelette) : `python3 tools/pilotes/pilote.py <modele.glb> <nom> <travail>`, relevés de chacun (articulations, plan de la tête, jupe, bouche, drapeau) dans `tools/pilotes/modeles.py` → `public/avatars/<nom>.glb`, mêmes os que les Rocketbox, donc toutes leurs animations. Faits : `garde_royal`, `poilu`, `aviateur`, `soldat`, plus les deux pilotes de course. Le drapeau français est REPEINT à la cuisson (`drapeau` : bleu vers l'avant du bras), le numéro de régiment au col du poilu effacé (`col`). La mâchoire bouge (`bouche`) : `visageDe(groupe)` les fait parler. `soldat` est dans `PLAYER_CAST` (un pseudo sur quatre), déjà ganté.
- LOUIS XIV (`world/louisxiv.js`) : bronze de Polo à l'échelle du vrai (5,70 m), regard au NORD, sur un piédestal de marbre tiré d'UN profil mouluré (`PROFIL`), nom doré, bornes à chaînes, lutrin à lire (E). Bellecour et arène ; statue sculptée en attendant le fichier. Les balles testent le modèle LÉGER. Les figures du Rhône et de la Saône (frères Coustou) sont au musée depuis 2021 : ne pas les remettre au pied du Roi.
- GARDE ROYALE (`world/gardeRoyale.js`, `ctx.garde`) : deux hommes en faction, quatre à l'attaque après cinq balles dans le Roi (`ctx.onRoi`) ; les passants ne se changent plus en gardes. L'épée suit un poignet et une direction de lame (`COUPS`), la main se referme dessus par `userData.mains`. Répliques : `shared/garde-textes.js`, voix `public/voix/garde/` (action `voix.yml`, lot `garde`), jouées de là où est celui qui parle ; jamais la voix du navigateur.
- ÉPÉE (`tools/armes/epee.py`) : aussi l'arme `epee` du joueur (`armesGlb.js`, `bloc` = le nom du groupe à habiller, quel que soit son pivot).
- PRÉSENCES (`world/sentinelles.js`) : un personnage qui se tient à sa place, sans rien faire d'autre. Pilote de chasse et soldat à Bron et au fort, poilu à l'île du Souvenir : là, ton respectueux, on ne tire pas dessus et il ne plaisante jamais.
- Tests : `tools/test-garde.mjs`.

### Voitures qu'on tape et qu'on fait sauter, sol de Bron (28/12/2026, demandes de Polo)

- `world/heurts.js` (`ctx.heurts`, `?noheurts` coupe) : garées, du trafic, décapotables et voitures d'exposition. TAPÉES par ma voiture (moto, Formule 1, char compris) elles partent selon la vitesse et les masses, tournent, décollent un peu, tapent murs, mobilier et autres voitures, puis restent là, toujours conduisibles ; la mienne perd l'élan donné. Physique PURE : `world/voitureCorps.js` (`MASSES`, `ALLEGE` = une voiture tapée pèse la moitié, `FREIN` = pneus bloqués, `DOUX` = au-delà elle prend de moins en moins). Le char projette une fois lancé (7 m/s), puis écrase ce qu'il rattrape ou prend au pas.
- UNE VOITURE SE CONFIE par `box.prendre = (box) => poignée` sur son obstacle : { type, paint, chez, bouger(x, y, z, yaw, pitch, roll), poser(box), cacher(), revenir(), modele?() }. Toute nouvelle voiture posée en ville doit l'avoir, sinon elle reste un mur. Celles qui roulent n'ont un obstacle qu'autour de ma voiture (`ctx.traficProche`) ; percutées (`car.corps`), elles quittent la circulation et la reprennent plus tard, ailleurs, hors de vue ; le trafic freine devant `ctx.heurts.obstacles()`.
- OBUS DU CHAR, le mien ou celui d'un autre joueur (chacun rejoue l'impact déjà relayé, rien de neuf sur le réseau) : `ctx.heurts.exploser(p)` → la voiture touchée saute, les voisines reçoivent le souffle. `world/epaves.js` : carcasse noircie à braises, boule de feu, flammes et fumée (UN nuage de points pour huit épaves), onde au sol ; roues et tôles par `ctx.casse.reserver` / `piece`. L'épave se pousse encore ; l'original revient à sa place après une minute, hors de vue. Les voitures conduites par un joueur ne sont pas concernées.
- SOL QUI GLISSE SOUS LES PIEDS À BRON : à 9 km de l'origine, une position MONDE interpolée dans un shader (`varying`) saute de 1,6 mm en moyenne, 10 au pire, d'une image à l'autre. Remède : sommets autour d'un repère local (`mesh.position` = le repère, three fait la grande soustraction en double) ET motifs calculés sur la position LOCALE (`withMatiere(…, { local: true })` ; couronne.js : `vCL` + `flat vCO`) : 0,05 mm au bitume, 0,5 dans l’herbe. À faire pour tout sol à plus de ~2 km. Recentrer les sommets seuls, ou découper les triangles, ne change rien. Mesure : `client/banc-sol.html` (`window.mesure(X, Z, mode)`).
- Tests : `tools/test-heurts.mjs`. En jeu : banc-ciel.mjs `--palier=moyen` (au Bas, aucune voiture garée) `--eval=tools/eval-heurts.js` ou `eval-heurts-char.js`.

### Gants des pilotes de F1, bras à bord (28/12/2026, modèles de Polo)

- `tools/pilotes/gants.py` : `cuire` (gant Meshy → 7 000 triangles, étiquettes gribouillées remplacées par une pièce unie), `os` (17 os : main, manchette, 5 × 3 phalanges → `avatars/gant_{rouge,bleu,noir}.glb`, ~390 Ko), `prise` (doigts et pouce refermés jusqu'au contact sur la poignée du volant ; sortie à recopier dans `PRISE_VOLANT` de `world/gants.js`). Une main GAUCHE, la droite est son miroir. `gant_noir` (rouge recoloré) n'est pas branché : les bras de la première personne sont ceux du personnage (plus bas).
- `piloteAssis(nom, true)` (sa propre voiture ; les autres joueurs gardent les mains de l'avatar) : les gants sont posés SUR le volant et tournent avec lui, le poignet de l'avatar vise le leur, ses mains sont retirées (`sansMains`), sa manche resserrée entre dans la manchette, qui s'oriente vers le coude. Fichier absent = mains de l'avatar.
- À BORD (`sansTete`) : buste, cou et casque retirés, bras entiers refermés en arrondi à l'épaule (`EPAULE`, `ROND`), limite coupée au pixel par `aGarde`, ombre peinte sous l'aisselle éclaircie. Ne plus couper les bras par une distance à l'œil : dès 70° de champ on voyait l'intérieur des manches.
### La Choulans refaite, sauts enchaînés (28/12/2026, demandes de Polo)

- LA CHOULANS (`world/choulansRoute.js`, `ctx.choulansPlan`, `?anciennechoulans` = l'ancienne) : la montée était faite de bouts de rues, trottoirs, pavés, terre-pleins et glissières OSM qui se recouvraient, plus le sol qui perçait. `planChoulans` lisse le tracé de la course ; `aplanirChoulans` met le sol à plat en travers d'un pied de mur à l'autre (posé dans `ctx.terrainHeight` avant tout le reste) ; `refaireChoulans` (dans buildOsmRoads) DÉCOUPE tout ruban qui tombe dans le couloir (`couperSoupe`) puis pose une seule chaussée, ses lignes, ses bordures, un trottoir continu. Tout nouveau ruban de rue doit entrer dans la liste `soupes` de cet appel.
- MURS : `prevoirMurs` choisit par tronçon muret, parapet ou soutènement d'après la pente, jamais en travers d'une autre rue ni d'une façade ; `ctx.choulansReserve` écarte arbres et clôtures. Drapeaux et faisceaux retirés : portique au départ et à l'arrivée, chevrons peints au sol pour les portes suivantes, balises bleues dans les virages.
- MUR CENTRAL : `prevoirSeparateur` / `murCentral` (choulansRoute.js) — béton continu de ~720 m entre la montée et la descente, du bas jusqu'au croisement Choulans / Sainte-Foy (`P.sep`, `P.surSep`) ; il remplace les glissières et murets qui s'arrêtaient dans le virage.
- ROUES AU-DESSUS DU GOUDRON : `roadPose` donne le plan de la caisse d'après le sol sous les roues ; en creux ou dans un dévers, ce plan passe sous le ruban dessiné. `leveeDe` (roadPose.js) → `v.levee` (driveFx.js, controls.js pour l'œil à bord) relève la caisse, en continu. Mesuré en F1 dans Choulans : roues enfoncées de 7 à 11 cm avant, −1 à +2 cm après.
- TUNNEL DE FOURVIÈRE (`world/tunnelFourviere.js`, `ctx.tunnelFv`, `?notunnel` coupe) : les deux tubes OSM (~1 880 m, gardés dans `data.tunnelsRoute` avant que main.js retire les tunnels des rues), de la bouche des quais à la sortie ouest. `planTunnel` (PUR) → `poserSol` (profil) → `creuser` (tranchées et bretelles, dans `ctx.terrainHeight` avant les rues ; la descente de Choulans passe PAR-DESSUS les tubes, derrière les têtes) → `degager` (trottoirs qui pendent dans le tube) → `relever` (mur d'immeuble posé sur une bouche) → `batirTunnel` (en dernier). Le sol du tube ne vaut que pour qui a les pieds dedans (`ctx.solY`) : la colline au-dessus ne change pas. Parois en colliders posés autour du joueur. Le trafic ne l'emprunte pas. Croix-Rousse : pas fait. Tests : `tools/test-tunnel-fourviere.mjs`.
- SAUTS ENCHAÎNÉS (`player/bond.js`, PUR) : ressauter dans les 0,16 s avant ou 0,11 s après l'impact garde l'élan, petits sauts, et se déplacer sur le côté en tournant en fait gagner un peu (plafond 1,65 fois la course).
- Bancs : `tools/eval-choulans.js` (ce qui recouvre la chaussée, vues tous les ~100 m ; `?vues` = les vues seules), `tools/test-choulans-route.mjs`, `tools/test-bond.mjs`.

### Bras de la première personne = ceux du personnage, tenues à gagner (28/12/2026, demandes de Polo)

Remplace, dans ce qui précède : les mains et manches sculptées d'arms.js (elles ne servent plus que si le fichier manque), `mancheDe` / `ctx.mancheJoueur`, l'avatar du joueur tiré au sort d'après son pseudo.

- BRAS (`tools/pilotes/mains.py <modele d'origine> <nom> <travail>` → `avatars/mains_<nom>.glb`, ~400 à 500 Ko) : le bras gauche du modèle de Polo, déplié, resserré, prolongé en miroir derrière la coupe ; 17 os, mesures (articulations, rayons) dans les `extras` de l'os Main. Le bras droit est son miroir : ni écusson ni inscription dessus.
- `player/mains.js` : `geste(pose, droite, mesures)` (PUR) donne les angles des doigts de chaque pose (`grip`, `poignee`, `garde`, `repos`, `fist`, `bird`, `manche:rayon:biais` refermée jusqu'au contact) ; `creerBras` (vue subjective), `brasTenant` (bâtons de ski, canne : main sur un manche + avant-bras vers une direction) ; `suivreMains(fn)` : tout ce qui montre les mains du joueur s'y abonne et suit ses changements de tenue. Un SEUL SkinnedMesh par bras ; `userData.vmPeau` le soumet au champ de vision de l'arme (fov.js).
- MAIN GAUCHE SOUS LE GARDE-MAIN : `GRIPS[id].l.fut` = hauteur du dessous du garde-main ; `porter` (arms.js) le pose dans la paume, doigts en travers. À relever pour toute nouvelle arme longue. Guidons : la poignée passe dans le poing (`GUIDON`).
- TENUES : `shared/tenues.js` (rang = code réseau `tn`, dernier champ de `states`, ajouter en FIN), `client/src/tenues.js` (`ctx.tenues`, panneau : menu ☰ → Sac → Tenue, menu N ; gardé sur l'appareil). Soldat pour tout le monde ; garde royal = les quatre gardes de Louis XIV hors de combat ; poilu = une minute de silence près de la sentinelle de l'île du Souvenir, sans arme ni mouvement. `sobre` : en poilu, ni doigt d'honneur, ni danse, ni gag de rechargement. Les bots gardent leur variété.
- Bancs : `banc-mains.mjs <armes> <dossier> <soldat|garde_royal|poilu> [l]`, `banc-gestes.mjs … --qui=`, `tools/eval-mains.js` (Chamonix), `tools/eval-tenues.js` et `eval-canne.js` (Lyon), `tools/test-tenues.mjs`. Une page ouverte avant une modification peut charger mains.js en double (bras absents) : relancer Vite.

### Comptes : la progression suit le joueur, connexion Google (28/12/2026, demande de Polo)

- SAUVEGARDE : le jeu continue de lire et d'écrire localStorage. `shared/sauvegarde.js` (PUR) range chaque clé du JOUEUR avec sa façon de réunir deux versions (union, plus haut, meilleur chrono, histoire la plus avancée, compteur du jour, dernier choix) : un vieil appareil ne peut rien effacer. **Toute nouvelle clé `lyon_*` va dans `REGLES`, ou dans la liste APPAREIL de `tools/test-sauvegarde.mjs`** (le test échoue sinon).
- ENTRÉE DU JEU = `client/src/demarrage.js` (plus main.js) : réunit avec le compte avant de charger le jeu (2,5 s au plus), puis toutes les 20 s et en quittant (`compte/sauvegarde.js`). Serveur : `POST /me/save`, table `sauvegardes` (comptes.js). Changer de joueur sur un appareil vide ses clés, sauf si le joueur d'avant n'avait ni code ni Google.
- Une panne passagère du serveur n'efface plus le compte de l'appareil (seul un 401 le fait) ; code secret : 8 essais par quart d'heure.
- GOOGLE : `shared/compte-config.js` `GOOGLE_CLIENT_ID` (public ; vide = pas de bouton), `compte/google.js` (bouton dessiné par Google, chargé à l'ouverture du panneau), `server/src/jetonGoogle.js` vérifie le jeton. On ne garde qu'une empreinte de l'identifiant : ni adresse, ni nom, ni photo. Absent de la version Steam.
- MON COMPTE : ☰ → Réglages, menu N, accueil (`ui/compte.js`, évènement `lyon:compte`).
- Bancs : `tools/test-sauvegarde.mjs`, `tools/test-comptes.mjs`, `node tools/banc-compte.mjs` (deux appareils, jeu construit).

### L'autoroute de Lyon à Chamonix (28/12/2026, demande de Polo)

- LA VRAIE ROUTE, roulable de bout en bout : quais du Rhône, A42, A40 « des Titans », N205, Route Blanche. 221 km, ~38 min à fond en F1. Guide court : `docs/AUTOROUTE.md`. Elle ne remplace pas la course « Route des Alpes » (routeAlpes.js), qui reste à part.
- DONNÉES (`client/public/autoroute/`, 8 Mo, chargées kilomètre par kilomètre) : `tools/autoroute/autoroute.py` lancé par `.github/workflows/autoroute.yml` (IGN : BD TOPO, RGE ALTI, BD ORTHO, Licence Ouverte) → branche `autoroute-data`, à recopier SANS `controle.png` puis `VERSION` + 1 dans autoroute.js. Un profil tous les 16 m : chaussées, 21 rangs de sol en travers, tunnels, ponts ; photo déroulée le long de la route ; arbres et maisons ; `dessus` = ponts qui passent au-dessus. Deux boucles d'échangeur à 6 et 7 km sont coupées par une courbe (`RACCOURCIS`).
- `world/autorouteTrace.js` (PUR, `tools/test-autoroute.mjs`) : s = abscisse depuis Bellecour, d = écart à l'axe de NOTRE chaussée (positif à droite vers Chamonix, l'autre est à −ec). `T.a(s)`, `T.projeter(x, z)`, `T.pose` (deux étages : tube ou montagne, tablier ou vallée). `de` = largeur DESSINÉE, `dc` = largeur du relevé : ne réduire que `de`.
- `world/autoroute.js` (`ctx.autoroute`) : morceaux de 1 024 m bâtis par tranches, un repère par morceau (à 150 km de l'origine les flottants ne suffisent plus), sol, chaussée (marquage DESSINÉ par le shader), un maillage d'ouvrages, tubes, arbres instanciés, ~6 appels par kilomètre. Barrières en `seg` posées seulement autour du joueur. `render/autorouteMasque.js` : petite carte qui troue le sol lointain (Alpes, pays de Lyon, massif) sous le ruban ; tout nouveau sol lointain doit y passer.
- TROIS PAGES (`autoroutePassage.js`), comme les avions : Lyon (jusqu'à ~2 km après l'entrée, s = 4 448) → « ciel » → Chamonix, sans écran dans le cadre, fondu sinon ; dans les deux sens. À Chamonix, `La Route Blanche` d'OSM n'est plus dessinée et le tunnel des Chavants appartient à l'autoroute, SAUF si l'on arrive de la course Route des Alpes (`autoroutePrevue.js`, `ctx.sansAutoroute`).
- `v.longue` (carPhysics.js) : sur l'autoroute, la vitesse de pointe monte de 30 % et l'air freine moins (F1 375 km/h, hypersportive 264, coupé 195). Nulle part ailleurs.
- CHRONO (`chronoChamonix.js`, `ctx.chronoChamonix`) : départ quai Jules-Courmont (E, POI 🏁) ou borne VOITURE de la salle d'arcade ; neuf passages, une photo à chacun, résumé à l'arrivée. Records `lyon_bellecour_chamonix[_f1|_moto]`, classements `bellecour-chamonix[-f1|-moto]` (72 000 − dixièmes).
- Bancs : `node tools/banc-autoroute.mjs --ville=ciel|lyon|chamonix --lieux=km:écart:vue --pilote=km` (vues r, h, H, c, g, d ; `--couronne` à Lyon), `node tools/banc-autoroute-cadre.mjs` (aller-retour complet par bonds, chrono compris). `?noautoroute` coupe tout.

### Les bêtes (28/12/2026, demande de Polo : « ce qu'on trouve en fonction à peu près de la région »)

- `world/animaux/` : `modeles.js` (un patron de quadrupède sculpté, réglé par espèce dans `PATRONS`, SANS DOM : taillé dans `animaux.worker.js`), `regles.js` (PUR : `ESPECES` = mœurs, `ROBES`, `TROUPES` = qui vit où), `rendu.js` (InstancedMesh, trois finesses par espèce, toute l'animation dans le vertex shader : poids de patte / cou / tête / queue par sommet), `index.js` (vie, fuite, caresses, chats, laisses, parcs à cochons), `regions.js` (ce que chaque monde dit du terrain : `milieu(x, z)`). Aucun fichier, aucune texture, rien sur le réseau.
- MÊMES BÊTES CHEZ TOUS : troupes tirées par hachage de cases de 240 m, emploi du temps par tranches de `Date.now()` (`emploi`). Seule la FUITE est locale ; ensuite chacune retourne à sa place commune. Une bête de plus = `PATRONS` + `ESPECES` + `ROBES` + une `TROUPES` ; le test vérifie que les quatre se répondent.
- OÙ : Lyon = chats des rues calmes, chiens tenus en laisse par les passants, renards des balmes ; Monts d'Or = charolaises, moutons (et leur chien), chèvres, cochons en parc, chevreuils, sangliers, biches et cerfs ; Chamonix et route des Alpes = chamois, bouquetins, biches, sangliers, et selon la saison marmottes, tarines, montbéliardes ; pays autour de Lyon et bords de l'autoroute = vaches et moutons (`C.pays` de couronne.js : bois, vert de la photo, maisons ; `A.boise` d'autoroute.js). Neige au sol : le bétail est rentré.
- APPROCHER : `distanceFuite` — accroupi on arrive à une dizaine de mètres d'une biche, en courant ou en engin tout détale ; tout `ctx.bruit` (tir, klaxon) aussi. Elles s'écartent : pas de collision avec elles, et on ne peut pas les blesser. Bêtes douces : E = caresser. PAS DE CRIS : aucun enregistrement libre trouvé depuis l'atelier.
- Un module appelé dans les Monts d'Or DANS Lyon travaille en coordonnées locales : `monde = local − DECALAGE` (`dx`, `dz`) pour ce qui vient de `ctx.monde` (bruits, poches). `poser(…, œil)` recale l'origine du groupe tous les 600 m (flottants).
- Bancs : `client/banc-animaux.html?noms=vache:1,chat:3&pose=debout|marche|galop|broute|couche|assis` (`:n` = robe) ; `--eval=tools/eval-animaux.js` (va voir chaque genre, `?genres=chamois,biches&dist=13`), `tools/eval-animaux-ville.js` ; `ctx.animaux[i].chercher(genre, x, z)`. `?noanimaux` coupe tout. Ne jamais modifier `client/` pendant qu'un banc tourne : Vite recharge la page. Tests : `tools/test-animaux.mjs`.

### Chamonix : vrais sapins et front de neige (28/12/2026, d'après une photo de La Plagne envoyée par Polo)

- `world/sapins.js` remplace les cônes : à moins de `PRES` m (Élevé 78, Moyen 56, Bas 30) épicéas et mélèzes en branches (atlas de rameaux peint, neige posée l'hiver, mélèzes nus et roux) ; au-delà, leur PHOTO (`imposteurArbre` d'arbresLoin.js, option `apres` = retouches de shader : ombre des versants, `U` = [x, z, rayon] où l'arbre détaillé prend la place, bascule franche). Mêmes tirages et mêmes troncs qu'avant (`arbreProche` : skis, motoneige). `estMeleze` : par bouquets. Mesuré (banc, Moyen) : 2,75 → 1,71 M triangles dans le bois, appels +11.
- `world/frontDeNeige.js` (`ctx.frontDeNeige`) : terrasses « Le Petit Soleil » aux gares de remontées, emplacement CHERCHÉ (`chercherPlace`, pur : plat, ni route, ni voie, ni mur, vue dégagée), 7 au plus à 700 m l'une de l'autre ; s'allonger (E), commander (E) ; plancher praticable. Aucune marque.
- Bancs : `--eval=tools/eval-sapins.js`, `tools/eval-front.js` (`ville=chamonix`). Tests : `tools/test-front-neige.mjs`.

### Grands axes, fluidité au volant, entrée de l'autoroute (28/12/2026 au soir, retours de Polo sur tablette)

- FLUIDITÉ AU VOLANT (boîte noire : 26 images/s en F1, 42 ms de calculs, 8 s de gel). Ce qui coûte, c'est le NOMBRE DE DESSINS (850 à 1 200 par image au palier Élevé), pas les animations (~4 ms). `render/allure.js` (PUR) : au palier Élevé la portée au sol `solK` (part de `SOL_PORTEE`) descend quand le processeur peine — avant, `viewScale` n'avait aucun effet au sol, borné par SOL_PORTEE — ; `ctx.allureRapide` (voiture à plus de 50 km/h) : ombres une image sur deux (la voiture porte une ombre de contact, driveFx.js), pas d'herbe, reflets des quais gelés, carte non préparée ; `ctx.partDecor` raccourcit le petit décor. Le tri des instances (instlod.js) est étalé sur plusieurs images.
- CHANGEMENT DE PALIER SANS GEL (refait le 30/12/2026) : un palier plus bas garde les shaders de la ville tels quels. Rien de ce qui fait partie de la clé d'un shader ne doit changer en jeu : nombre d'ombres (`sun.castShadow`, `renderer.shadowMap.enabled` : jamais redescendus, `ombresBaties` ; la nuit et au palier Bas, la projection d'ombre est sortie du cadre), cible de rendu (`post.setLeger` : ni occlusion ni halo, mais toujours la cible HDR). `sun.castShadow` coupé à la nuit tombée refaisait compiler ~100 shaders : 7 s d'image figée, une fois par soir. Seule la MONTÉE de palier d'une ville bâtie plus bas recompile encore.
- VILLE LÉGÈRE SOUS LES CARRÉS ENDORMIS (30/12/2026) : `ctx.carres.pret` = distance jusqu'à laquelle la vraie ville est réveillée ; `couper` (couronne.js) ne retire la ville légère que jusque-là (−30 m, et pas plus de 900 m/s) — sinon, vu du ciel, un anneau vide là où la vraie n'est pas encore revenue. Essai vu du ciel : attendre `ctx.couronne.lyon` avant de juger, avant cela la ville légère n'est pas posée.
- GRANDS AXES À PLAT (`world/grandsAxes.js`, `ctx.grandsAxes`, `?axespenches` = l'ancien) : toute rue de classe ≥ 7 hors de Fourvière qui penche de plus de 14 % en travers est posée à plat, au niveau du quai quand elle en longe un ; les buttes entre deux chaussées sont arasées, la colline est tenue par un mur (prevoirMurs / murs de choulansRoute.js). 24 rues, ~5 km, surtout le quai nord du Rhône. `affinerSol` prend maintenant une `zone`. Pour une classe plus petite : baisser le seuil dans `planAxes` (143 rues de classe 5,5 penchent encore).
- PIÈGE `makeRoadTest` : il rangeait un tronçon dans les cases de son AXE sans compter sa largeur ; près d'une limite de case, un arbre en pleine voie passait. Corrigé ; `ancien = true` garde l'ancien résultat là où un tirage partagé ou un choix de mur en dépend.
- GLISSIÈRES entre chaussées : morceaux rabouté puis filtrés (`garderGlissieres` : files de moins de 14 m et doublons retirés).
- ENTRÉE DE L'AUTOROUTE (`world/entreeAutoroute.js`) : bout du quai Charles-de-Gaulle, rive gauche, (2367 ; −3067). Tracé bleu et nom toujours visibles sur la carte, lieu connu d'avance (`poi.connu`), panneaux bleus depuis Bellecour.
- KÉVIN : vrai survêtement (`male_adult_10`) et écharpe tricotée (`mettreEcharpe`, soie.js) ; l'ancien était un nageur torse nu peint. Ne plus habiller quelqu'un avec `ganter`.
- Banc : drapeaux `globalThis.__sansAllure`, `__solK`. Vite sans rechargement (`hmr: false, watch: null`) pendant un banc.

### Deux armes, une roue, des couteaux qui tournent (28/12/2026, demandes de Polo)

- LA PAIRE (`player/paire.js`, PUR ; clé `lyon_paire`, suivie par le compte) : deux armes seulement s'alternent (bouton d'armes, touche 2, Y) ; en prendre une autre — roue, sac, molette, ramassage — remplace celle qu'on TIENT. L'arène garde ses classes imposées (`setLoadout`).
- BOUTON D'ARMES (`#tb-swap`) : montre la silhouette de ce qu'il va sortir, mains vides comprises (`swap-mode` ; ✋ garde sa place, invisible, pour que RIEN ne bouge dans la grille). Bref = l'autre arme ; long (0,3 s) ou doigt qui glisse = `ui/roueArmes.js`. Clavier : 2 maintenu + souris ; manette : Y maintenu + stick droit. ROUE RELÂCHÉE AU CENTRE = `weapon.inspecter()` (aussi touche I, toutes les armes). `ui/silhouettes.js` : le vrai modèle aplati dans un canvas 2D, aucun rendu WebGL ; une nouvelle arme n'a rien à dessiner.
- COUTEAUX (`player/couteaux.js`) : papillon et karambit, codes 19 et 20, en FIN de `WEAPON_IDS` ; les trois couteaux sont à tout le monde en ville. Le karambit se tient lame vers le petit doigt (`tient.fixe` : la main reste liée au pivot).
- JOUER AVEC (`player/jeuCouteau.js`) : au bout de 2,6 s sans rien faire, même en marchant, un TOUR tiré au sort ; toute action le coupe. Un tour = une fonction du temps (`TOURS`), testée : elle part de la prise et y revient. La lame suit l'os de l'index (`apres`, appelé par arms.js une fois la main posée). `mains.js` : gestes `ouverte` et `index`, et `A>B@k` = à mi-chemin entre deux gestes.
- TRAJETS CALMES (`state.trajetCalme` : TER, train de Chamonix, cabine de remontée) : assis, seuls les couteaux sortent. `state.sansArme` = le bouton s'efface.
- RAFALE EN RONDE : `volumeSurvol` (patrouilleTrace.js), fond discret au loin, fort à moins de ~600 m ; la réponse du Roi ne change pas.
- Bancs : `node --test tools/test-couteaux.mjs` ; `node tools/banc-gestes.mjs <dossier> 'karambit%helice,papillon%flip,couteau%' [--images=8] [--grand]` (un tour en planche ; `globalThis.__jeu = [tour, u]` le fige).

### Vie des rues : musiciens, statue vivante, des hommes tous différents (28/12/2026, demandes de Polo)

- VARIANTES (`world/variantes.js`, `varier(human, nom, n, { joueur })`) : plusieurs hommes à partir d'UN modèle de Polo (`garde_royal` 7, `soldat` 8, `poilu` 5 ; tables `VARIANTES`). Forme (nez, mâchoire, ventre, carrure : seules les positions sont copiées), texture repeinte d'après la place de chaque texel sur la tête (peau, cheveux, rides, cicatrice, peinture de camouflage, moustache rasée et bouche redessinée), usure (shader), BARBE en vrais poils (`poils` : 3 à 11 couches de la peau du visage percées de brins, 1 appel de dessin, ≤ 3 300 triangles ; l'alpha de la texture repeinte dit où il y a de la peau : rien ne pousse sur la jugulaire). `pousse()` existe deux fois, JS et GLSL : à garder identiques. Texture et géométrie partagées par variante. Repères du visage à relever pour tout nouveau modèle : `TETES` (cm). Gardes de Louis XIV : `HOMMES` (gardeRoyale.js) ; joueurs et bots : `varianteDe(pseudo, nom)`, le même visage chez tous ; Bron et fort aussi. Banc : `client/banc-persos.html` (`ranger([[avatar, n]…])`, `vue('visages'|'cote'|'corps')`).
- MUSICIENS (`world/musiciens.js`, instruments modelés dans `world/instruments.js`) : morceaux ORIGINAUX écrits et synthétisés par `tools/sons/musiciens.py`, une piste par instrument + `world/musiciensPartitions.js` (GÉNÉRÉ : l'instant de chaque note, d'où les gestes). Élio (guitare) sous les platanes de Bellecour, trio de Margot place Saint-Jean ; morceau et mesure calés sur `Date.now()`, sources parties ensemble, chacune située sur SON musicien, décodées à 24 kHz. `ctx.musiqueVive` fait taire les terrasses ; baissée pendant un dialogue ; rien sous la pluie. Nouveau groupe = une entrée dans `artistes.js`. `userData.mains.prise` = doigts à demi pliés.
- FERNAND (`world/statueVivante.js`) : garde royal passé au bronze par `bronzer` (shader, les yeux restent naturels), sur sa caisse à 20 m du Roi. Une pièce (E) = un numéro de `SUITES`, un par réplique `piece` ; à la 8e il part en courant avec son chapeau, absent `ABSENCE` 75 s. Au repos il est FIGÉ (`figer` repart de la pose relevée à chaque image ; ne jamais appeler `userData.apres` sans elle : les os s'accumulent). Local à chaque joueur.
- Répliques `shared/artistes-textes.js`, voix `voix/artistes/` (voix.yml, lot `artistes`). Écoute : `/sons.html`. Rien au palier Bas. `tools/test-artistes.mjs`.

### Vrais commerces, boutiques où l'on entre, instruments (28/12/2026, demandes de Polo : « à la GTA »)

- VRAIS TYPES DE COMMERCE : `client/public/commerces-v1.json` (8 350 commerces OSM : type et place, JAMAIS de nom ; seul `wagdo` marque les restaurants de la chaîne qu'on parodie), relevé par l'action `commerces.yml` (`tools/fetch-commerces.mjs`) → branche `commerces-data` ; relevé refait = NOUVEAU nom de fichier. `world/commerces.js` (PUR) les pose sur la bonne façade (~7 900) ; `RANGS` = case de l'atlas des devantures (`vitrinesPeintes.js`, 32 cases) ET des enseignes. `?nocommerces` = ancien tirage au hasard. Noms d'enseigne inventés, aucune marque.
- BOUTIQUES : `boutiquesPlan.js` (PUR) choisit le vrai commerce (`VOULUES` : wagdo, musique, couteaux, mode) et perce sa façade (`percer`, murs découpés ET colliders) ; `boutiques.js` bâtit devanture, porte, salle, vendeur (`ctx.boutiquesVille[id]`, `ctx.sousBoutique` : ni pluie ni neige) ; meubles dans `boutiquesMeubles.js`. Une boutique de plus = une entrée dans `VOULUES`, un meublier, un vendeur dans `shared/boutiques-textes.js`, sa persona. Tout est offert : pas de monnaie pour l'instant.
- TENUES DE VILLE (`shared/tenues.js`, 23, en FIN de liste : codes réseau) : essayées dans `ui/essayage.js`, portées partout et vues des autres. `buildAvatar(nom, { exact: true })` = CE modèle à tous les paliers ; un avatar de boutique n'est chargé que s'il est porté ou essayé.
- INSTRUMENTS : `client/src/instruments.js` (cordes pincées et piano synthétisés), `ui/instrument.js` (pavés au doigt, 1 à 8 ou les lettres au clavier ; message `zik`, relayé à 60 m), `world/guitareTenue.js` (la guitare en main : première personne, de dos, chez les autres). La guitare prise chez le luthier se garde (`lyon_guitare`, menu ☰ → Sac, menu N).
- WAGDO : bornes, plateau, on mange en trois fois (`wagdoRepas.js`), +50 PV (message `miam`, une fois toutes les 20 s).
- ACCUEIL : on passe la porte, le vendeur salue tout seul, voix enregistrée (jamais le modèle de langue tant que le joueur n'a pas parlé). BOUTON TIR (`sans-tir`, touch.js) : absent mains vides, sa place reste vide.
- MÉMOIRE : identique à la version précédente (tas ~+27 Mo, tampons inchangés, mesuré aux six mêmes endroits). Un banc qui coupe `post.render` entre deux photos laisse la préchauffe charger toute la ville : la machine de dev manque de mémoire, pas le jeu.
- Bancs : `client/banc-vitrines.html`, `client/banc-tenues.html` ; `node --test tools/test-commerces.mjs`.

### Arrivée vue du ciel, pilotes derrière leurs vitres (28/12/2026, demandes de Polo : « on voit la map de haut et on est jeté dessus, à la Battlefield »)

- TOUTE L'ENTRÉE SUR UNE IMAGE (`ui/ciel.js`, `ui/arrivee.js`, `ui/arrivee.css`) : la photo à plomb du Lyon DU JEU est derrière l'accueil, le chargement, puis la carte « OÙ TOMBER ? ». On choisit : la photo descend jusqu'à la hauteur de la caméra (430 m, même cadrage au mètre près : `mpp`), se dissout sur la vraie ville et on plonge (`ctx.cameraLibre`). Points : Bellecour, un lieu clé de SON quartier (`lieuDuQuartier`), Bron et le fort (par `ctx.voyages`), puis les lieux DÉJÀ DÉCOUVERTS de la carte M — la ville se mérite. Choix retenu (`lyon_depart`), et point de retour après une mort en ville (`ctx.pointDepart`). ☰ → Jouer et menu N : « 🪂 Où tomber ? ».
- `CIEL` (ciel.js) : jamais pour un lien qui dit déjà où l'on va (`ami`, `coco`, `arrivee`…), ni au retour d'un voyage, ni dans un banc automatisé (`&ciel` la force, `&noarrivee` l'empêche). `solLibre(ctx, x, z)` = où poser quelqu'un près d'un lieu : dehors, hors chaussée, pas sous un toit ; à réutiliser.
- LA PHOTO : `tools/photo-ville.mjs` puis `tools/photo-ville.py` → `public/photo/lyon-<hiver|ete>-vN.webp` ; à refaire quand la ville change vraiment, sous un NOUVEAU numéro. Le jeu s'appelle « VIBE LYON » à l'accueil et au chargement ; « LYON ARCADE » reste l'enseigne de la salle.
- PILOTES (`world/piloteBord.js`) : un appareil OCCUPÉ vu de dehors (`animer(dt, { occupe: true })`, moins de 110 m) perd sa verrière peinte : `verre()` (rafale.js) et `vitre()` (tigre.js) disent où sont les vitres, la même coque redessinée ne garde qu'elles, en verre ; derrière, le vrai poste, borné à la coque (`borner`), et l'aviateur mains aux commandes. Un nouvel appareil (hélicoptère de police à venir) = son gabarit de vitres. Banc : `client/banc-verriere.html`. La CUVE du Rafale (`cuve`, rafale.js : fond et parois sombres sous le rail) ferme le poste, et une casquette couvre le dos de la planche de bord (coupée à z = −4,33) : la coque n'a pas de faces intérieures, vu de haut on voyait le sol à travers l'avion.
- PRÉNOMS : le même visage deux fois dans la rue = deux personnes (`personne(id, k)`, shared/passants.js), chacune sa causette.
- PHOTO DU CIEL (`public/photo/lyon-hiver|ete-v1.webp`, 1,8 Mo) : prise DANS le jeu, `node tools/photo-ville.mjs` (144 carreaux, ~25 min ici) puis `python3 tools/photo-ville.py` (hors de la ville bâtie : la vraie photo de la ville légère). À refaire quand la ville change beaucoup, sous un NOUVEAU nom (`-v2`).
- Pendant la chute la même photo est posée à plat sous la ville (`tapis`, arrivee.js) : on ne voit plus le bord de la portée. `solLibre` choisit un endroit d'où l'on voit le lieu, jamais le nez au mur (`vueLibre`).
- Carte ouverte : la ville n'est rendue qu'une image sur cinq (`couvre`) et la préchauffe en fond prend 14 ms par image au lieu de 6 (`enChoix`).

### Tout télécharger (28/12/2026)

- `ui/telecharger.js` (☰ → Réglages, menu N) : prend d'avance les fichiers du jeu, déjà servis « à garder un an » (aucun service worker). Liste et poids : `/fichiers.json`, écrit à la compilation par vite.config.js (absent en dev). Avec ou sans la musique (~133 / ~276 Mo). Ne change rien au temps de construction de la ville ni à la première image. Test : `tools/test-telecharger.mjs`.

### Police de quartier (28/12/2026, demande de Polo : « que les flics de ton quartier te préviennent, ou viennent t'aider »)

- RÈGLES : `shared/police-quartier.js` (PUR ; durées et seuils dans `VEILLE` et `RENFORT`), appliquées par `server/src/policeQuartier.js`. Tout part de `etranger(tenu, crew)` : le quartier est TENU par un crew et l'autre en a un, différent. Jamais de bots, d'arène, de poches, d'avion. Un futur vrai système de police se branche là.
- VEILLE : entrer (4 s dans le quartier, une fois par 5 min et par personne), taguer (`policeTag`, api.js), courir (VTT lu dans `eq`, les autres courses par le message `crs` { on }) → `pol` { q, g, qui, n, x, z } aux membres connectés du crew qui tient le quartier ; groupé, 11 s au moins entre deux ; une simple entrée n'est située qu'à 50 m près.
- RENFORT : deux touches en 9 s sur quelqu'un qui est chez lui → `polr` ; à 3 s sommation ; ils ne tirent (`polt`) que si l'agresseur tire encore après 4,6 s, 5 PV par balle, 30 au plus, jamais sous 25 PV ; `polf` 'apaise' (il s'arrête 4,5 s) ou 'fuite' (60 m). 100 s de repos par victime et par agresseur. Ni en course, ni en duel. Le serveur ne connaît pas les murs : on suppose qu'ils voient celui qui vient de tirer.
- CLIENT : `world/policeQuartier.js` (`ctx.policeQuartier`). Ronde de deux agents (Moulin, Tissot) sur les trottoirs des passants (`ctx.passersby.trottoirs`), seulement chez son crew ; à moins de 24 m ils parlent en face, sinon radio (`audio.parole(…, { tel: true })`, `audio.radioClic`). Le renfort est une SECONDE paire, qui part de la ronde si elle est là. « Y aller » : touche 6 ou bouton de `#pol-alerte`. `world/police.js` (descente après un tag refusé) est à part et ne change pas.
- TENUES : `police_male_q1.glb`, `police_female_q1.glb` (Rocketbox MIT repeints par `tools/rocketbox/tenues-police.py`, ~0,65 Mo chacun, chargés quand la ronde apparaît). Palier Bas : agents sculptés.
- RÉPLIQUES : `shared/police-textes.js`, lot de voix `police` ; le pseudo n'est JAMAIS dans la voix, seulement dans le sous-titre ; `ici_<quartier>` = l'annonce de la patrouille à la radio.
- Bancs : `node --test tools/test-police.mjs` ; `node tools/banc-police.mjs` (vrai serveur, vrai jeu, une ennemie pilotée par une vraie connexion ; ~5,5 Go en rendu logiciel : rien d'autre à côté).

### Coutelier : cristaux sertis, et ce qu'on demande aux vendeurs (28/12/2026, demandes de Polo)

- SERTISSAGE (`world/sertissage.js`, à la coutellerie) : au comptoir, une lame puis un cristal de Chamonix ; Fillon prend l'arme, passe par la porte d'arrière-boutique (`STYLES.couteaux.atelier` perce le mur du fond), on entend l'atelier, il la rend (~12 s). Une parure, jamais un avantage. Règles `shared/sertissage.js` (`LAMES` : ordre = code ; `coder` / `decoder` : une pierre par lame dans UN entier `st`).
- LA PIERRE D'ABORD, L'ARME ENSUITE : `POST /cristaux/sertir` débite et enregistre (table `sertis`, on ajoute, on n'efface jamais ; le stock = trouvé − bijoux − pierres) AVANT que l'arme parte. Boutique quittée, réseau coupé, page fermée : ni cristal ni arme perdus. L'arme confiée quitte l'arsenal (`weapon.confier(id)` / `rendre()`).
- LA PIERRE SE VOIT (`world/pierre.js`) : une taille par minéral, dans son chaton, posée par `poserPierre(modele, id)` AVANT `pivotize`, changée par `majPierre`. Groupe `pierre` : un modèle en fichier (épée) le laisse en place. Place par arme : `PLACES`. Chez les autres : `st` dans `players`, `pjoin` et `soie` (comme les bijoux : rien dans les états à 15 Hz). Pastille de couleur dans la roue.
- DEMANDES (`shared/boutiques-demandes.js`, PUR) : « vous avez des armes ? », « je peux utiliser mes cristaux ? », « au revoir », en français et en anglais, reconnus par des MOTS, jamais par le modèle de langue ; au micro, au clavier, ou au bouton. La causette se ferme, le vendeur dit une réplique enregistrée, tend le bras vers `O.lieux[vers]`, un losange doré y attend. Rien de reconnu = la causette habituelle. Sans IA ou moins de 16 ans : les mêmes demandes en boutons.
- L'ARMURIER, À FAIRE : une entrée dans `VOULUES` (boutiquesPlan.js ; vérifier qu'un vrai commerce de ce type existe à portée, sinon choisir l'adresse avec Polo), `STYLES` avec `atelier`, un meublier (mur d'armes : `bakeByMaterial` d'arenaFob.js), un vendeur et sa voix, une ligne dans `DEMANDES` (voir → `mur`, modifier → `comptoir`), et `creerSertissage` à ouvrir aux armes à feu : ce qu'il pose (chargeur, optique, silencieux : `ATTACHMENTS` de weapon.js, aujourd'hui gagnés en arène) à garder côté serveur.
- Bancs : `node --test tools/test-sertissage.mjs` ; `node tools/banc-boutique.mjs <dossier> --url=…` (la salle SANS la ville : léger).

### Image dessinée petite, reconstruite à la définition de l'écran (28/12/2026, Polo : « baisser la définition, ça fait cheap »)

- `render/agrandir.js` (`AgrandirPass`, palier Élevé, `?noagrandi` coupe) : après la sortie du composeur, avant l'étalonnage — 12 lectures, noyau allongé le long de l'arête la plus proche, borné par les 4 voisins ; l'étalonnage (netteté 0,7, grain, gouttes) travaille ensuite au pixel de l'ÉCRAN. Avant, le navigateur étirait. Actif dès que le rendu est plus petit que la sortie : même à définition « pleine » sur tablette (2,1 Mpx de budget, écran de 5,6).
- Deux tailles : le rapport de pixels de three reste celui du RENDU (points, nuages, `getDrawingBufferSize`) ; seul le CANEVAS grandit (`post.setSize(w, h, sortie)`, `tailleSortie` de main.js, `SORTIE_BUDGET` 3,7 Mpx tactile / 8,3 PC, jamais plus de 2,2 fois le rendu en largeur). Rien ne doit dessiner droit sur le canevas au palier Élevé en croyant qu'il a la taille du rendu.
- Pas au palier Moyen : il dessine droit à l'écran, il lui faudrait une cible intermédiaire et d'autres variantes de shaders.
- ESSAYÉ, NON RETENU : la mémoire des images précédentes (caméra qui tremble, relecture par la profondeur, façon DLSS / FSR 2 ; code dans le commit 9f6804b). Contre une image trois fois plus fine, à 60 % : à l'arrêt 25,2 dB contre 23,9 ; en avançant 23,1 contre 23,9 et presque deux fois plus mou, barreaux fins effacés, points parasites. Il faudrait le vrai mouvement de chaque objet.
- Banc : `client/banc-agrandi.html` (petite scène, `comparer({ k })`, `scintiller()`) : à 60 %, étirée 22,8 dB / netteté 7,6, reconstruite 23,8 / 13,1 (pleine : 26,9 / 19,4), et moins de scintillement en avançant (10,4 contre 11,7). Reconstruite à 60 % ≈ étirée à 75 %. En ville, 60 %, contre une image deux fois plus fine : les écarts se tiennent (26,9 et 27,0 dB en voiture), la netteté double presque (5,9 → 10,6 ; pleine 13,6). Coût sur un vrai GPU : lignes « La même vue, dessinée plus ou moins grande » de la mesure de fluidité.
- CORRIGÉ AU PASSAGE : la mesure de fluidité faisait planter la boucle à chaque image hors de son tour (`banc.animer` n'existe que sur la boîte noire).

### Salle d'arcade : le mur des pionniers et Jean-Mi (28/12/2026, demandes de Polo)

- MURS RÉSERVÉS : `shared/salle-reservee.js` (PUR) dit si un point est sur la salle d'arcade (dehors et dedans) ou sur le mur des pionniers : `reserve` (repère local, client), `reserveMonde` (vraie ville, serveur). Ni bombe ni tampon (`interdit` de createSpray, `ctx.tagInterdit`), refus 403 dans `POST /tags`. Un tag déjà posé là reste en base, le client ne l'affiche plus.
- MUR DES PIONNIERS : `world/murPionniers.js`, dans le prolongement de la façade, passage de 1,9 m gardé. `GET /api/pionniers` (`server/src/pionniers.js`) : auteurs distincts de la table `ideas`, du plus ancien au plus récent, 36 au plus, sans les masqués ni les bannis ; leur dernier tag visible (image demandée une par une, `/pionniers/tag/:id`), sinon leur pseudo bombé (`tags/signature.js`, commun avec la killcam), et leur proposition réalisée la plus soutenue. Relu à chaque message `idees`. Au-delà de dix, le dos du mur sert aussi. E : la liste.
- JEAN-MI (`world/geek.js`) : SEUL personnage qui sait que c'est un jeu. `shared/aide-jeu.js` = seule source de l'aide : questions reconnues sans modèle de langue (`sujet`, ordre `ORDRE` : le précis avant le général), fiche EXACTE par appareil (tactile, clavier, manette ; `{KeyM}` = la touche du joueur), menu à ouvrir. Un menu ou une touche qui change = la fiche à changer (`tools/test-geek.mjs` compare avec le code). Ses phrases (`shared/geek-textes.js`, lot de voix `geek`, timbre de l'adjudant Mornant) ne nomment JAMAIS une touche ni un menu : ces détails s'écrivent à part et changent sans refaire une voix.
  ui/talk.js : `autonome` (s'ouvre sans IA et sans la case des 16 ans), `repondre(texte)`, `joker()`, `demandes` à `reponse` : à reprendre pour tout PNJ qui répond seul. En mode voix, une action `doux` (menu, GPS) part d'elle-même ; un voyage attend toujours un bouton. Persona serveur `geek` : même fiche, pour l'appareil du joueur (`scene.appareil`).
- SON ÉCRAN : `public/clips/ecran-jeanmi.{mp4,webm}` (20 s, 400 × 300, ~0,6 Mo, images du film de Polo), chargé à moins de 17 m dans la salle, en pause au-delà. Pas de second rendu 3D. Nouvelle vidéo = nouveau nom.
- Banc SANS la ville : `node tools/banc-salle.mjs <dossier> --url=… [--n=7]`. Tests : `tools/test-pionniers.mjs`, `tools/test-geek.mjs`.

### Le téléphone pliable (29/12/2026, idée de Polo)

- Trois tenues : `petit` (plié, main droite : GPS, appel), `bas` (ouvert, à plat devant soi, le jeu continue), `haut` (ouvert, plein écran, `state.overlayOpen`). `ctx.telephone` (`ui/telephone.js`) ; touche 7 (maintenue : ranger), M = la carte, 📱 en tactile. Un choix « ⛶ Plein écran » reste pour la carte (`lyon_carte_taille`).
- L'OBJET (`player/pliable.js`) est porté par la caméra et placé en PIXELS ; son écran est du HTML calé sur le verre par une `matrix3d` (`calage`). Coordonnées d'un toucher dans une page inclinée : `offsetX / offsetY`, jamais `clientX − rect`. Remplacer le modèle par celui de Polo : garder `TEL` (cotes), les deux moitiés sur charnière et `calage`.
- Mains prises (arme, volant, vol, arène, 3e personne) : même page à plat (`plat`), sans l'objet. Sortir une arme le replie.
- La carte (`ui/map.js`) déménage dans la page (`ouvrir(show, hote)`) : chercher ses éléments dans `frameEl`, plus dans `overlay`. Le bandeau du guidage (`world/guide.js`) s'installe sur le petit écran ; `go({ suivre })` = destination qui bouge.
- APPELS entre membres d'un crew : `server/src/telephone.js` (sonnerie, 25 s, 8 au plus, son crew seulement ; messages `tel`), voix par les liaisons de `player/voice.js` (`enAppel(ids, muet)` : micro ouvert vers eux SEULS si celui de proximité est coupé). « Ne pas me déranger » : `lyon_tel_silence`.
- UN PASSANT MONTRE LE CHEMIN : `lieuDemande` (`shared/telephone.js`) reconnaît « où est la basilique ? », le serveur le dit au modèle (`scene.lieu`), `montrerLieu` ouvre le téléphone bas, fait glisser la carte, pose l'épingle et lance le GPS.
- Vu des autres : `EQ_TELEPHONE` 1024 (`state.telEq`), geste des passants ; rien sur un humain sculpté (palier Bas).
- Bancs : `tools/test-telephone.mjs`, `client/banc-telephone.html`.

### Les jumeaux de Bellecour (29/12/2026, idée de Polo)

- `world/jumeaux.js` (`ctx.jumeaux`, POI 👫 `jumeaux`, Lyon seulement, local) : Rodolphe et Solène, FAUX jumeaux, la même écharpe jaune. E → ils se répondent, chacun propose SA sortie, on tranche (panneau `ouvrirChoix`, pile ou face, ou causer) et ils y vont à pied devant nous : allure de qui les suit, attente à plus de 15 m, abandon à plus de 90 m, un mot en arrivant, puis retour à leur place hors du regard. Une sortie de plus = une entrée dans `ACTIVITES` (id d'un POI, qui la propose, sa réclame, l'arrivée), à moins de `LOIN`.
- Tracé : à moins de 230 m, `parLaPlace` (A* sur une grille de 1,5 m, 2 à 62 ms, une rue coûte cinq fois plus) ; au-delà `ctx.guide.chemin(ax, az, bx, bz)` (rues du GPS : elles font le tour de la place). Coins coupés par `tendre`.
- Répliques et mines : `shared/jumeaux-textes.js`, seule source ; voix `client/public/voix/jumeaux/` (lot `jumeaux` de voix.yml, timbres de Kévin et de Lucie). Tests `tools/test-jumeaux.mjs`.
- CONVERSATION À DEUX : persona `jumeaux` (npcTalk.js, `duo`), une réplique par ligne « R: » / « S: » (`lireDuo`) → la réponse porte `duo: [{ qui, texte, tts, emotions }]`, chacune filtrée et dite par sa voix ; `direDuo` (talk.js) les enchaîne, `parleur(qui)` passe le visage d'un corps à l'autre. Réutilisable pour tout autre duo.
- Banc : `ctx.jumeaux.pas(dt)` avance leur marche sans rendu.

### Hélicoptère de police (29/12/2026, trois modèles de Polo)

- MODÈLES : `tools/avions/helico-police.py` (portes fermées, portes ouvertes, deuxième cockpit) puis `assembler.mjs --police` → `public/avions/police*.glb` (6,7 Mo en tout, à la demande). VITRES dans l'ALPHA de l'image de la coque (0,45) : le shader les efface, `vitrage` redessine la même coque en verre. Le premier cockpit (siège déformé) n'est pas utilisé ; les écrans de trop du deuxième, au dos de la planche, sont repeints en noir. « POLICE » est peint à la cuisson (`mot`).
- `world/helicoPolice.js` `creerHelicoPolice()` : interface de tigre.js. Rotor arrêté = coque aux portes ouvertes, sinon fermée. À bord la coque n'est PAS dessinée : cadre du cockpit + `cabine()` bâtie derrière les sièges. Écrans communs aux hélicoptères : `world/ecransHelico.js`.
- À Bron (`PLACES.police`), pilotable comme le Tigre (`makeFlyablePlane(…, { helico, police })`), sans armes ni missiles : K / bouton PHARE = projecteur qui suit le regard (`world/phareAerien.js` : un faisceau et une tache additifs, aucune vraie lumière), TIR = sirène et gyrophares. Réseau : `vjet` 3 (les autres le voient gyrophares allumés ; ni son phare, ni sa sirène).
- RONDE (`world/rondePolice.js`, tracé PUR `rondePoliceTrace.js`) : cycle de 18 min sur `Date.now()`, posé à Bron, boucles au-dessus de Lyon, retour. Une alerte de la police de quartier (`pol`, `polr`) à moins de 3,5 km le détourne 75 s : il tourne au-dessus et éclaire l'endroit (chez celui qui reçoit l'alerte). `ctx.rondePolice.aller(s)` impose l'instant (bancs).
- Bancs : `node --test tools/test-helico-police.mjs` ; `banc-ciel.mjs --query=ville=chamonix --eval=tools/eval-police.js`, `--eval=tools/eval-ronde-police.js` (vraie ville).

### L'argent, l'armurerie, les patrouilles payées (29/12/2026, demande de Polo)

- RÈGLES : `shared/argent.js` (PUR) — primes des courses, grades, prix, patrouilles. SERVEUR SEUL JUGE : `server/src/argent.js` = un livre de comptes (table `argent`, une ligne par mouvement, le solde est leur somme, jamais effacé). Le client ne dit jamais un montant. Argent pour rire : il ne s'achète pas.
- COURSES : `/api/scores` paie (`payerCourse`) : arrivée + record personnel + podium, de moins en moins à chaque répétition du jour, pause entre deux paies. Nouvelle course = une ligne dans `COURSES`. La réponse porte `argent`, `apiFetch` émet `lyon:argent`. Les scores viennent du client : c'est la pause et l'usure qui bornent la triche.
- PATROUILLES : `server/src/patrouilles.js` suit l'appareil d'après les états du joueur (`veh`, `vjet`, position), valide chaque point, exige l'appareil posé et immobile à Bron, puis paie ; appareil quitté plus de 9 s = perdu, 20 min au plus. Chasse (Rafale, brevet d'avion exigé) 2 500 € → 100 000 € ; police (hélicoptère, 8 s au-dessus de chaque quartier) 1 500 € → 60 000 €. Le grade demande un niveau ET un nombre de vols. Rendez-vous à l'heure et à la demie (± 4 min) : × 1,5, à plusieurs × 1,25. On les prend au pied des appareils, ou par 💶 (téléphone, menu ☰, menu N). `world/argent.js` (`ctx.argent`).
- AU DÉPART : la kalachnikov et le PISTOLET (`player/pistolet.js`, dessin maison, id `pistolet` en fin de `WEAPON_IDS`) : une balle par pression (`semi` ; au doigt, appui gardé = un tir toutes les 0,3 s), culasse mobile (`levier`), tenu à deux mains, famille `poing` chez les autres joueurs. Le Glock de Polo le remplacera par `armesGlb.js`. Les doubles pistolets automatiques ne se ramassent plus, ils s'achètent ; qui les avait les garde. Marteau, pompe, minigun, bazooka et précision se trouvent toujours en ville.
- ARMURERIE « À la Bonne Mire » : vraie armurerie dans OpenStreetMap (à ~450 m de Bellecour), enseigne et vendeuse inventées (Mauricette, voix de Fanchon, lot `boutiques`). `type: 'armes'` dans boutiquesPlan.js. Vitrine `ui/armurerie.js` ; un accessoire part à l'atelier avec elle (`creerSertissage`, `rattrape`), arrière-boutique commune `arriereBoutique`. Objets de l'inventaire : `weapon:<arme>`, `acc:<arme>:<quoi>`, refusés par `/me/inventory`. `weapon.setAchats` : en ville seulement, l'arène garde ses propres accessoires.
- arms.js : une main gauche en `tient` quitte la poignée pour recharger, courir ou tenir un guidon (`quitte`).
- Tests : `tools/test-argent.mjs`. Bancs : `banc-mains.mjs pistolet`, `banc-gestes.mjs <dossier> 'pistolet!' --images=12 --grand`.

### La riposte lyonnaise (29/12/2026, demande de Polo)

- Tirer sur les passants réveille la ville, niveau par niveau : 1 des gones armés, 2 la police municipale, 3 les gendarmes, 4 l'hélicoptère, 5 les chars Leclerc. Règles, seuils et dosages PURS dans `shared/riposte.js` (`tools/test-riposte.mjs`), textes français / anglais dans `shared/riposte-textes.js`. Tout est LOCAL au joueur ; les dégâts partent en `ouch`, étalés par la « bourse » (dix tireurs ne tuent pas en moins de 3 s). Une balle perdue ne déclenche rien, deux oui.
- `ctx.riposte.delit(quoi)` = déclarer une faute (passersby.js `passant`, policeQuartier.js `agent`). Jamais dans l'arène, coco.png, une course, une mission, un tournage, une tenue sobre, ni hors de Lyon (`interdit`) ; église et traboule sont des cachettes (`cachette`). `?noriposte` coupe.
- `world/riposte.js` : états d'un tireur (choix → court → abri → sort → tire), abri cherché par `choisirAbri` (de là, accroupi, on ne me voit pas ; debout ou d'un pas de côté, je vois). PERDU DE VUE : ils fouillent la dernière position vue, plus personne n'arrive, le niveau redescend (deux fois plus vite à plus de 170 m). Rester 11 s dans 7 m fait venir un costaud dans le dos.
- `world/riposteHommes.js` : corps, armes, marche. Arme de poing = `POING` (le pistolet du jeu : le Glock de Polo leur viendra avec le sien). Kalachnikov rare, à partir du niveau 3. Les immeubles étant creux, une case de rue est prise dès qu'une façade passe à moins d'un mètre de son centre ; cases préparées 220 par image.
- `world/riposteBagarre.js` : la caméra tombe (`ctx.rideFollow`, `ctx.auTapis` range l'arme), coups de poing, puis crosse avec SA propre arme ; E ou le bouton martelé dégage. Un seul adversaire, visage tiré au sort à chaque fois.
- `world/riposteMoyens.js` : voitures, chars et leur trajet par les vraies rues (petit graphe de 330 m), hélicoptère. Un char verrouille 1,5 s et tire là où l'on ÉTAIT ; seules les explosions l'arrêtent.
- Banc : `tools/banc-ciel.mjs --eval=tools/eval-riposte.js --query="avatars=1&etapes=1,b,2,3,4,5,r,c,m&nuit=1"` ; `ctx.riposte.niveau(n)`, `.costaud()`, `.etat`. Au palier Bas il n'y a presque pas de voitures garées : ils s'abritent aux angles. NON ÉCOUTÉ ici.

### Claude dans le téléphone (29/12/2026, demande de Polo)

- Application 💬 Claude du téléphone (`ui/claudeTel.js`) : c'est le panneau des dialogues (`ui/talk.js`) POSÉ DANS LA PAGE du téléphone (`hote()`, classe `dans-tel`) — même micro, mêmes voix, même case des 16 ans, même ⚑. `memoire` : la conversation reste écrite d'une ouverture à l'autre. 🗣️ Voix : le téléphone se range, on parle en marchant (`enBarre` / `enPage`). Jamais de micro ouvert sans page ni barre à l'écran.
- DEMANDE CLAIRE = geste immédiat, sans modèle de langue : `ordre(texte, pois, attente)` de `shared/claude-tel.js` (PUR) — GPS vers un lieu, couper le GPS, crew, banque, photo, quartiers, activités, classements, parachute. Nouveau geste = une entrée dans `GESTES` + son action dans `faire` (telephone.js).
- LE RESTE part au serveur : persona `claude` (npcTalk.js, `telephone: true`), avec ses propres `regles` (pas de folklore : il dit qu'il est Claude, une IA), la fiche exacte du jeu, les lieux de la carte du plus proche au plus loin (`lireLieux`, jamais un secret), l'argent, le GPS en cours. Il peut PROPOSER un geste par `{{gps:Nom}}` ou `{{banque}}` : retiré avant l'affichage et la voix (`lireGeste`), refusé si le lieu n'est pas dans la liste, montré en bouton ; « oui » au micro le lance. Il ne fait jamais rien tout seul.
- Sans IA ou moins de 16 ans : les gestes marchent, les questions sur le jeu ont la fiche de l'aide. Voix : son propre timbre, `claude` (`shared/claude-textes.js`, voix enregistrées `public/voix/claude`, réponses libres par `voix-clones-claude` ; X et Y, les deux autres essais, sont sur la branche `voix-claude`).
- « Bellecour » tout court = la statue du roi (`lieuCite`, aussi pour les passants).
- Tests : `tools/test-claude-tel.mjs`. Banc sans clé : `ANTHROPIC_BASE_URL` vers un petit serveur qui imite l'API.
- BOUTONS TACTILES ET DISPOSITION DU JOUEUR (29/12/2026) : un bouton ajouté après qu'un joueur a enregistré sa disposition (`lyon_touch_layout`) n'y est pas, et un bouton déplacé pouvait le recouvrir (📱 sous ☰ : téléphone impossible à ouvrir). `degager` (ui/touch.js) le glisse à la place libre la plus proche (`ui/places.js`, PUR, `tools/test-places.mjs`), refait quand 🔁 / ✋ apparaissent. Le téléphone est aussi dans ☰ → Jouer. Tout nouveau bouton : une entrée dans `SLOTS`, et un essai avec une disposition enregistrée SANS lui.
- MAIN LIBRE des armes à une main : `GARDE` (weapon.js) = poing fermé en garde, avec `tient` ; une prise sans `tient` garde la pose « garde-main » et pend en crochet. banc-mains.html cadre la main DROITE : regarder aussi la vue entière (`window.entier = true`).

### Gestes et projecteur vus des autres (29/12/2026, demande de Polo)

- RÉSEAU : `shared/gestes-reseau.js` (PUR). Champ `ge` de l'état (dernier de `states`) = UN entier tant que le geste dure : recharge (durée), inspection, coup d'arme blanche (rang dans `ATTACKS`), tour de couteau (rang dans `TOURS_RESEAU` : ajouter en FIN). Il ne change qu'au début et à la fin. Émis par `diffuser` (weapon.js, `state.gesteArme`).
- CHEZ CELUI QUI REGARDE : `world/gestesDistants.js` joue le mouvement (mêmes poses que `melee.js` et `jeuCouteau.js`) et rend à l'avatar un décalage et une rotation de l'arme, plus la place de la main gauche (`gesteArme`, `poseArmed`). Chargeur masqué pendant qu'il est à la ceinture ; tours de couteau à moins de 30 m. Les armes blanches sont tenues par le manche, doigts fermés, dressées comme à la 1re personne. Au palier Bas (humains sculptés) : le bras bouge, sans détail. Les bots n'envoient pas de geste.
- PROJECTEUR ET SIRÈNE de l'hélicoptère de police : dans `vc` (libre en vol), `codePhare` / `lirePhare` ; remotes.js crée le faisceau (`phareAerien.js`) chez chacun. Une tache touchée au ras du sol se couche (elle se dressait comme un mur).
- Bancs : `client/banc-gestes-distants.html` (`planche(arme, code, instants)`), tests `tools/test-gestes-reseau.mjs`.

### Équipages des hélicoptères, page des essais (29/12/2026, demandes de Polo)

- PLACES : `shared/equipage.js` (PUR ; le rang d'un siège est un code réseau, ajouter en FIN). Tigre : un TIREUR, derrière le pilote comme en vrai. Police : un COPILOTE (deuxième projecteur) et deux passagers AUX PORTES, à genoux dans la soute, qui vont d'une porte à l'autre et tirent avec leur arme. Le serveur seul attribue (`server/src/equipages.js` : `bord` → `equip { h, l }`) ; pilote descendu, éjecté ou déconnecté = tout le monde dehors, en chute libre s'il volait. On ne se blesse pas entre soi (serveur et client).
- CLIENT : `world/equipage.js` (`ctx.equipage`). On monte près d'un appareil lent ou posé (E, place devant laquelle on se tient). La caméra du passager est posée AVANT l'appareil dans la boucle : `remotes.poseAppareil` fige l'instant, `remotes.update` le reprend (écart de l'œil mesuré : 0). Les passagers des autres sont posés par `apres(dt)`, une fois tous les appareils à leur place. Rien de plus sur le réseau : `ry`, `vpx`, `vrz`, `vc` de l'état habituel (`state.bord`).
- TIREUR : viseur stabilisé sous le nez, × 1 / 3 / 8, ou son poste (H, VUE). Quand il est là, le canon et la tourelle sont à lui (`ctx.equipage.visee(groupe)`), au pilote les roquettes et les missiles. `state.tirTenu(on)` = détente tenue (souris, tactile, manette).
- `setPlace` des modèles : 'soute' (police : coque vue de l'intérieur retirée, `world/souteHelico.js` à la place), 'copilote', 'tireur' (Tigre : second poste). `userData.passagers` > 0 = portes ouvertes en vol.
- TIRS LOINTAINS : le serveur jetait tout tir au-delà de 2 000 m du centre (Bron, Chamonix, bords de Lyon) : limite à 400 km.
- PIÈGE revu : un commentaire `//` glissé au milieu d'une longue ligne avale tout ce qui suit. En milieu de ligne, toujours `/* … */`.
- `/essais.html` (`src/essais.js`) : ce que Polo doit juger en vrai, par onglets (Voix, Sons, 3D, Couleurs), ses avis copiés d'un bouton. Ajouter une carte dans `ESSAIS` à chaque question de goût, la retirer une fois tranchée ; sons d'essai dans `public/voix/essais`.
- Bancs : `client/banc-helicos.html` (`vue(appareil, œil, but, { place, passagers })`), tests `tools/test-equipage.mjs`.

### Sauvegarde de la base (29/12/2026, demande de Polo)

- Tout ce que possèdent les joueurs est dans `server/data/vibevps.db` (SQLite). `server/src/sauvegardeBase.js` en fait une copie par jour pendant que le jeu tourne (fil à part : copie cohérente, contrôlée, compressée) dans `server/data/sauvegardes/` ; garde 14 jours, puis une copie par semaine pendant 8 semaines (tri PUR : `shared/sauvegardeBase.js`). `BASE_SAUVEGARDE=0` coupe. À ne pas confondre avec `shared/sauvegarde.js` (progression d'un joueur dans son navigateur).
- REMETTRE UNE COPIE : arrêter le jeu, `node tools/restaurer-base.mjs` (liste), puis le même avec le nom de la copie. L'ancienne base est mise de côté.
- LIMITE : ces copies sont sur le MÊME serveur (hors du serveur : « Copies chiffrées de la base sur le Drive »). Elles couvrent une erreur ou une base abîmée, pas la perte du serveur. Elles contiennent les clés de connexion des joueurs : ne jamais les servir ni les verser dans le dépôt (public).
- Tests : `tools/test-sauvegarde-base.mjs`.

### L'alerte rouge du fort (29/12/2026, demande de Polo)

- On abat un militaire du fort (ou deux balles portent) → lumières rouges, gyrophares qui balaient toutes les salles, sirène, mur-écran « ALERTE ROUGE », et la garde sort en armes par vagues (Bas 5 à la fois et 14 en tout, Moyen 7 / 20, Élevé 10 / 26). Avant, personne n'était touchable dans la base et la riposte de Lyon n'y va pas. Règles, points d'arrivée et textes PURS : `world/fort/alerteRegles.js` (`tools/test-alerte-fort.mjs`) ; le jeu : `world/fort/alerte.js` → `ctx.fort.rouge` (`lancer()`, `finir()`, `actif`, `etat`). Local au joueur ; dégâts en `ouch` par la même « bourse » que la riposte.
- FIN : garde entière à terre, 24 s sans être vu (les caméras te suivent partout SAUF au mess, à la chambrée, à l'infirmerie et au laboratoire : `SANS_CAMERA`), 7 s dehors, ou la mort (`rouge.mort(par)` donne le titre de l'écran). Lumière et mur-écran reviennent à ce qu'ils étaient ; les militaires tombés sont relevés 40 s plus tard, sans témoin.
- L'HISTOIRE PASSE AVANT (`occupe()`) : scène, mission, `ctx.repriseMission`, alarme écrite, tournage, tenue sobre = personne n'est blessé et rien ne part ; une alarme de l'histoire qui part pendant la nôtre la remplace. Les six personnages encaissent sans dommage, s'accroupissent et se taisent (`when` de gens.js) le temps de l'alerte. Un nouvel acte qui met le fort sous tension : passer par `fort.alarme()` suffit.
- Corps et marche : `creerHomme(…, 'fantassin', { parent })` et `creerTerrain(ctx, { dans, passe })` de riposteHommes.js — `dans` = les volumes du plan (le vide autour n'a pas de murs), `passe` = les portes, qui s'ouvrent devant eux (`fort.rouge.passe`, `PASSAGES`). Un nouveau couloir ou une nouvelle salle : une entrée dans `ARRIVEES`.
- GYROPHARES : `fGyro` (bati.js) fait tourner deux taches rouges sur les murs, même phase que les faisceaux de `creerGyros` (`TOUR`) ; `uGy` = centre de la salle et pas de répétition (`foyer`, index.js). Seulement alerte pleine (> 0,55) : la veilleuse de l'acte I reste calme. Sirène `hurle` (effets.js) en plus de la corne. NON ÉCOUTÉ ici.
- `ctx.combat` { controls, weapon, net, ui } (main.js) : pour tout ennemi bâti hors de main.js. Sous la carte de Lyon, le fort parle en repère décalé : positions de tir et traçantes en repère MONDE (`ctx.dehors`), point touché ramené par `ctx.ici`.
- Banc : `node tools/banc-alerte.mjs [--lyon] [--palier=moyen] [--quoi=tir,vagues,cache,sortie,histoire,mort]` (vraies balles, vagues, fin, histoire intacte, mort).

### Copies chiffrées de la base sur le Drive de Polo (29/12/2026, « prépare, je ferai la manip »)

- `server/src/copiesDrive.js` : après la copie du jour (sauvegardeBase.js), la même part sur Google Drive, CHIFFRÉE. INACTIF tant que `node tools/copies-drive.mjs relier` n'a pas été fait sur le serveur (`server/data/copies-drive.json`, lu à chaque passage : pas de redémarrage). Mode d'emploi pour Polo : `docs/COPIES-DRIVE.md`.
- `server/src/coffre.js` : X25519 + AES-256-GCM. Le serveur n'a que la clé publique : il ferme, il ne rouvre pas. La clé qui ouvre vient de la PHRASE DE SECOURS, montrée une seule fois, jamais écrite sur le serveur. Ne changer ni le format `VLB1`, ni `SEL`, ni les réglages de scrypt : les anciennes copies deviendraient illisibles.
- Droit `drive.file` seulement (l'outil ne voit que ses fichiers). Le ménage (mêmes règles que sur le serveur, `aGarder`) ne passe qu'APRÈS contrôle de l'empreinte reçue par Drive. En panne trois jours : avis aux administrateurs en entrant dans le jeu.
- Tests : `tools/test-copies-drive.mjs` (faux Google, `FAUX_GOOGLE`). Le vrai Drive n'a PAS été essayé d'ici.

### Couteaux, GPS de Claude, mêmes voix partout (29/12/2026, retours de Polo)

- LAMES : au repos la lame est DRESSÉE dans l'axe de l'avant-bras (`REPOS`, melee.js), poignet droit ; une lame couchée vers l'avant obligeait la main à se casser vers l'intérieur. `pv.userData.repos` = l'orientation de repos : tenir (arms.js) mesure le geste à partir d'elle, pas de zéro. TOURS (jeuCouteau.js) : ceux sur l'index et tout le karambit ramènent d'abord la lame à son `socle` (`versSocle`), les autres partent de la lame dressée ; gestesDistants.js fait pareil. Angle du poignet : `globalThis.__pli` avec `__mainsLog`. Bancs : `banc-gestes.mjs /tmp/g 'couteau%lance,papillon%flip'`, `banc-mains.html` (`window.outils`, `window.sauts`).
- CLAUDE NE LANCE LE GPS QUE SUR UN ORDRE CLAIR : `ordre()` (shared/claude-tel.js) demande un verbe de trajet et RIEN d'autre que le lieu (« emmène-moi à la Croix-Rousse ») ; sa phrase est alors enregistrée (`parti`), le modèle n'est pas appelé. « Où est… », « je veux faire une course à… » : il répond, et le trajet reste un bouton. `large` = sans modèle de langue. Un « merci » n'est pas un oui. Étiquette `gps` d'un lieu dont il ne parle pas alors qu'il parle de la liste → bouton de la liste.
- PETIT TÉLÉPHONE : caché derrière un panneau ouvert ; la barre du mode voix passe en haut (`body.tel-petit`).
- MÊMES VOIX : les phrases toutes faites de Claude, des PNJ et des passants (lots `claude`, `pnj`, `passants`) sont dites par le moteur des réponses libres (`tools/voix/direct.mjs` + `direct.py`, action `voix-direct.yml` → branche `voix-direct`), plus par Qwen3-TTS : une phrase changée = relancer cette action, recopier, augmenter `VERSION_VOIX`. Les scènes jouées (coco, gone, fort, garde…) gardent leurs prises de studio. tts.js attend le réveil de Pocket TTS (9 s au plus) avant de laisser Piper, une AUTRE voix, dire la première phrase.

### Rues de versant à plat, parapet du tunnel de Fourvière (29/12/2026, « on va bosser sur la ville »)

- RUES DE VERSANT (`planAxes`, grandsAxes.js, seuil de classe 5,5 ; `?ruespenchees` = les grands axes seuls) : 121 rues de plus (Croix-Rousse, Saint-Just, Sainte-Foy, Caluire) sont à plat en travers, à la hauteur de leur AXE (`P.petite` : jamais descendues au niveau de la rue d'en bas), mur de pierre côté colline, parapet côté vide, rien devant un escalier. Rues encore penchées : 135 → 31 (15,4 → 1,2 km), surtout des bouts de carrefour, l'avenue de la 1re D.F.L. et la descente de Choulans.
- UNE RUE QUI MORD SUR FOURVIÈRE est prise si moins de 80 % de ses points y sont (`exclu`, cityReal.js) ; un grand axe jamais.
- PERF, à garder : le sol est lu des millions de fois au chargement. `presLoin` retient par maille de 4 m les seuls points candidats ; `rangerTroncons` (`P.autour`) range les rues voisines ; `prevoirMurs` écarte les façades hors de la boîte ; `choulansReserve` n'interroge que les axes du coin. Sans eux, le chargement passait de 66 à 180 s au banc ; avec, il est un peu plus court qu'avant. Tous les murs vont dans UN sac (`sacDeMurs` / `poserMurs`), découpé en tuiles.
- TROTTOIRS près d'une rue mise à plat : une bande PAR CÔTÉ, jamais sur la chaussée d'une autre rue (même traitement que La Choulans) — d'un seul tenant, le talus les soulevait par-dessus la route.
- PARAPET DU TUNNEL (`bordHaut`, tunnelFourviere.js, PUR) : mur de tête continu entre la descente de Choulans et les deux bouches (garde-corps d'un mètre, couronnement, parement jusqu'en bas) ; avant, le bord du sol pendait et l'on tombait sur l'autoroute. Plus de passage piéton sur une voie rapide (`road.m`).
- Bancs (banc-ciel.mjs) : `tools/eval-rues-penchees.js` (combien, où, vues ; attendre ~11 s après une téléportation que le carré se réveille), `tools/eval-obstacles-rues.js` (murs en travers d'un axe ; à comparer avec `?ruespenchees`).

### Arrivée sans à-coups (29/12/2026, Polo : « lent, des freezes entre le menu de chargement et quand on drop »)

- CAUSES mesurées (Élevé) : toute la ville était compilée ET attendue avant le premier envoi à la carte graphique, donc un joueur qui choisit vite recevait le décor pendant sa chute ; la vue à 430 m n'avait jamais été dessinée ; la photo posée sous la ville partait à la première image de la chute ; la première photo des reflets et une voiture qui apparaît tombaient au milieu.
- DEUX TOURS (`render/prechauffe.js` : `viser(pos, r)`, `prochePret`) : 700 m autour du point choisi (compilé, attendu, envoyé), puis le reste, repris 1,5 s après l'atterrissage. Objets par tranche ajustés au temps, comme les octets.
- `ui/arrivee.js`, étapes `ouvert.etat` : `attente` (6 s au plus, COMPTE À REBOURS 3-2-1 : `rebours`, un chiffre toutes les 0,56 s si tout est prêt, 2 s au plus sinon) → `repetition` (dix vrais rendus cachés : d'en haut, quatre côtés au sol, quatre à 90 m) → `chute`. Pendant ce temps la photo descend par une transition CSS (`ciel.glisser`) : elle continue même quand une image se fige. Tant que les alentours ne sont pas prêts, AUCUN rendu n'est fait derrière la photo (`lourd`).
- `ctx.arrivee.enChute` : rien de coûteux ne doit commencer (préchauffe, ville lointaine, voitures exposées). Tout nouvel objet qui se charge à l'approche doit le regarder.
- Mesuré (Élevé, saut 4 s après l'ouverture ; calcul et envois, dessins neutralisés), pire image avant → après : carte 791 → 101 ms, chute 501 → 79 ms, premières secondes au sol 139 → 67 ms. PAS mesuré sur un vrai appareil. Le temps de CHARGEMENT n'a pas changé.
- Banc : `node tools/banc-arrivee.mjs --muet [--palier=] [--choix=4] [--lieu=bron] [--vues=dossier]` (relevé par étape ; `--muet` : sans exécuter les dessins).
- ARME AU VOLANT (capture du petit cousin de Polo : l'AK flottait devant l'hypersportive) : dans tout véhicule (`state.driving`), arme et bombe sont rangées et ne se ressortent pas (`toggle`, weapon.js), l'arme revient en descendant. La motoneige n'est pas concernée (on y tire vraiment).

### Souris sur un appareil tactile (29/12/2026, Polo sous Samsung DeX : « le bouton blanchit et ça ne fait rien », viseur immobile)

- `player/entree.js` : `TACTILE` (l'appareil sait toucher : les boutons sont bâtis), `MOBILE` (téléphone ou tablette : budgets de rendu), `IS_TOUCH` = ce qu'on utilise EN CE MOMENT, liaison VIVANTE. La première souris qui bouge bascule (retenu : `lyon_souris`), le premier doigt posé rebascule. Ne jamais recopier `IS_TOUCH` dans une constante ; un réglage de rendu lit `MOBILE`. Un PC à écran tactile était lui aussi pris pour un téléphone.
- Souris en main : seuls ☰ et 📱 restent (`body.souris`) ; les boutons qui n'écoutent que le doigt reçoivent la souris comme un doigt.
- Navigateur d'Android sans capture de souris : `sourisLibre` (controls.js), le regard suit le curseur et continue au bord de l'écran ; `state.pointerLocked` est vrai dans les deux cas.
- Les textes d'aide choisis à la création (`isTouch` passé en paramètre : missiles, courses, tutoriel) gardent le mode du chargement.
- Bancs : `node tools/banc-souris.mjs [--sanscapture]` ; tests `tools/test-entree.mjs`. PAS essayé sur un vrai DeX.

### La ville envoyée par paquets (29/12/2026, relevé de la tablette : 21 ms par image à soumettre ~1 200 dessins un par un)

- `render/lotsVivants.js` (`ctx.lotsVivants`, `?sanslots` coupe) : paliers Bas, Élevé et au-dessus (Moyen a les siens, tileBatches.js), ville de Lyon seulement. Les carrés de ville d'un même matériau partagent UN grand tampon ; à chaque rendu, les originaux s'effacent, les visibles partent en trois envois au plus (du plus proche au plus loin). Un carré qui s'endort (carres.js) rend sa place, un carré qui revient en reprend une (`render/plages.js`, PUR). Même image, mêmes shaders : rien à recompiler.
- Un nouveau maillage découpé par tiles.js ou marqué `cityTile` y entre tout seul s'il est indexé, opaque, sans crochet `onBeforeRender` ni matériau d'ombre à lui. Matrice FIGÉE : un carré qui bouge n'a rien à y faire.
- PIÈGES : un tampon d'indices doit être lié une PREMIÈRE fois comme tampon d'indices (né en COPY_WRITE, il est refusé ensuite et la ville disparaît) ; carte graphique perdue puis rendue = nos tampons sont à refaire (fait, `webglcontextrestored`).
- Mesuré au palier Élevé (machine sans carte graphique, ordres non exécutés) : dessins par image Bellecour 690 → ~525, rue Saint-Jean 874 → ~600, Fourvière 937 → ~575 ; calcul de l'envoi −10 à −20 %. PAS mesuré sur la tablette : la mesure de fluidité a une ligne « ville envoyée par paquets ».
- CE QUI RESTE : ~250 matériaux DIFFÉRENTS à l'écran, chacun règle ses uniformes (~la moitié du temps restant). Trier autrement n'y change presque rien (essayé : −10 % au mieux, au prix de l'ordre proche → loin). Le prochain gain = moins de matériaux par monument, gare et passerelle.
- Bancs : `node tools/banc-dessins.mjs [--ab] [--profil]` (qui fait les dessins, temps d'envoi avec / sans) ; `node tools/banc-lots.mjs [--palier=eleve --rayon=700] [--nuit] [--perte]` (image avec / sans, pixel à pixel : à passer après tout changement ici). Tests : `tools/test-lots-vivants.mjs`.

### Le sol de Bellecour et la neige de Chamonix (29/12/2026, demande de Polo : « avancer sur la map en gardant un bon ratio fidélité / performance »)

- RÈGLE du lot : tout se passe dans les shaders des sols existants. Ni triangle, ni appel de dessin, ni lumière en plus ; chaque détail s'efface quand il passe sous le pixel (empreinte du pixel au sol, `dFdx` / `dFdy`).
- BELLECOUR : `world/bellecourSol.js` `solVecu(mat, { gorrhe })`, posé AVANT `withMatiere` sur l'esplanade et les promenades, en mètres dans le repère de la place. Passages usés et anneau piétiné autour de Louis XIV (tracés INVENTÉS), traces de camions, sable lavé, cailloux, feuilles de platane (automne, hiver) contre les bordures, FLAQUES dans les creux sous l'averse partagée (`PLUIE_U` de render/road.js), reflet analytique du ciel et des façades. Hors rendu ciné la brume est mêlée après le ton : `pow(fogColor, 2.2)` pour s'en servir avant (`#ifdef TONE_MAPPING`). `?solsimple` coupe. Coût mesuré : +1 à 2 % (rendu logiciel, Élevé).
- PLATANES D'HIVER : `bareTrunkGeometry` lisse (12 pans, empattements ; les normales étaient calculées à plat, le tronc sortait à facettes), écorce en plaques 256 × 512.
- NEIGE DU MASSIF : `world/neigeSol.js`, lu par le sol de montagne.js (Chamonix et route des Alpes). Congères et vaguelettes de vent à dérivée analytique (`mNd` : une évaluation = hauteur et pente), scans de neige vierge et piétinée (`matieres/neige_n`, `neigefoulee_n` : pentes en R, G, nuance en B ; chargés dans ces mondes seulement), velours des pistes par passages de dameuse, crevasses le long des lignes d'ALTITUDE, largeur en mètres. `SOLEIL_NEIGE(k)` : le soleil du jeu est jaune, il est ramené vers le blanc sur la neige (sol, toits, rues), sinon elle sort couleur sable ; toute nouvelle neige doit l'appeler. L'hiver, une pente de 45° garde sa neige et l'herbe est sèche, plus verte. Coût : +7 à 13 % sur une vue remplie de neige (rendu logiciel, Élevé).
- RUES DU BOURG l'hiver : `rueEnneigee(rMat)` — bord de neige mordu, bouillie, restes de neige sur l'enrobé, tirés du dégradé de couleur de sommet des rubans.
- Banc : `node tools/banc-vues.mjs --vues=x,z,cap,tangage[,hauteur];… [--rayon=500] [--ville=chamonix] [--phase] [--meteo] [--ms] [--eval]` : vrai rendu, horloge libre, matières de près chargées (banc-photos les fige). `--rayon` réduit la ville pour que le palier Élevé tienne en mémoire. Une vue prise juste après une téléportation lointaine peut montrer un bourg vide : quelques images de retard sur cette machine.

### Carte graphique perdue, Fernand immobile, pilote à la première personne, retour des Alpes (29/12/2026, captures et boîtes noires de Polo)

- « LE JEU EST CASSÉ » (murs blancs, toits noirs, sol sombre) : quand l'onglet passe derrière une autre appli, Android tue le processus graphique du navigateur. WebGL revient et three.js renvoie tout, mais les ~450 toiles 2D où le jeu peint ses images étaient accélérées, donc effacées avec lui. `client/src/toiles.js` (premier import de demarrage.js) : toute toile DÉTACHÉE du document naît avec `willReadFrequently: true` (mémoire centrale). Une toile redessinée à chaque image et jamais relue peut s'en passer : `{ willReadFrequently: false }` explicite. `webglcontextrestored` (main.js) refait ce que la carte graphique avait calculé une seule fois : `envMap.oublier()`, `cityShadows.oublier()`, `farCity.oublier()`, événement `lyon:gpu-rendu` (carte M). RÈGLES : une image calculée par le GPU et gardée doit avoir son `oublier` ; ne jamais rendre la copie en mémoire d'une DataTexture (`t.image.data = null`). Banc : `banc-vues.mjs --perte` (perd le contexte ET efface les toiles).
- FERNAND (`world/statueVivante.js`) : au repos il ne bouge plus d'un cheveu (`figer(P, true)` saute aussi le regard et les paupières), ne réagit pas aux coups, joue ses numéros sans un mot ; il ne parle qu'en partant. `tools/eval-statue-vivante.js`.
- CORPS DU PILOTE (`world/piloteBord.js`, `piloteAuPoste(…, { bord })`) : le même aviateur que celui qu'on voit de dehors, sans sa tête, assis au poste à la première personne. `bord` = bassin, chevilles, mains [poignet, sens des doigts, sens auriculaire → index], inclinaison du dos, taille, tout depuis l'ŒIL. Ses mains suivent manche et manette (`ecarts`), puis la poignée du siège (`tenir`, ejection.js). Tant qu'il est là, `ctx.armsHold.corps` efface les bras de la vue subjective. `userData.aBord` : jamais trié ni en retard d'une image (`cullAvatars` le cherchait là où l'avion était à l'image d'avant). Fait pour le Rafale ; Tigre et hélicoptère de police : passer `bord` et appeler `aBord`. Bancs : vues `corps0`, `maing`, `maind` de banc-rafale.mjs, `tools/eval-pilote-bord.js`.
- NEIGE DANS LE COCKPIT : à Mach 1 un flocon s'étire sur cinq mètres et traversait la cabine, et au-dessus de 150 m l'habitacle est dessiné à la loupe (× 10, fov.js), donc DERRIÈRE la neige. precipitations.js : chaque pixel à moins de `uDedans` de l'œil s'efface, et la neige passe à la même loupe (`loupeDe()`). Tout effet dessiné près de l'œil en vol doit en tenir compte.
- RETOUR DES ALPES (`world/versChamonix.js`, `ui/vueNuages.js` ; depuis le soir même les nuages ne sont plus qu'un secours, voir « Les mondes isolés ») : sur un appareil tactile, Lyon ne se construit plus derrière le vol (boîte noire : 46 s d'images figées, une de 14,7 s, ménages de mémoire de 6 s : deux mondes ne tiennent pas dans 8 Go). À 46 km de Lyon l'avion entre dans la couche : la page change pour de bon, l'attente est un vol dans les nuages animé en CSS (fluide même quand le jeu travaille), et `avancer` repose l'avion là où il serait arrivé. PC : rien ne change ; `?deuxmondes` garde l'ancien passage. L'autoroute (autoroutePassage.js) charge encore Lyon derrière.
- VOL AU-DESSUS DE CHAMONIX : les sapins détaillés (moins de 60 m de l'œil) ne sont plus dessinés à plus de 130 m du sol ni au-delà de 250 km/h. `tools/eval-vol-gpu.js` (ce que coûte chaque morceau de la scène, avion figé) et `tools/eval-vol-envois.js` (octets envoyés par kilomètre).
- BOÎTE NOIRE : section « Passages lents » (tranches sous 30 images/s) : temps de la carte graphique (`EXT_disjoint_timer_query_webgl2`, une image sur vingt), dessins, triangles, envois, mémoire, page chargée derrière, cause principale.

### Les mondes isolés (29/12/2026, Polo : « il faut vraiment une solution où on puisse voler partout »)

- UN MONDE SUR DEUX DANS SON PROPRE PROCESSUS : `public/monde.html` demande le monde suivant avec `iso=1` si le monde visible ne l'est pas (et inversement) ; le serveur (server/src/index.js, et vite.config.js en dev) y répond avec l'en-tête `Document-Isolation-Policy: isolate-and-credentialless` (Chrome 137 sur PC, 146 sur Android). La page a alors son fil et sa mémoire : Lyon se construit sans figer l'avion, et on garde TOUT le jeu en vol. Vaut pour tous les passages (Alpes, autoroute, tunnels, train, Monts d'Or). La carte graphique reste partagée : des images lentes quand le monde lui envoie son décor.
  Conséquences : une page isolée n'a PAS accès au cadre (`window.parent.…` lève une erreur) — tout passe par messages (`cadre.js`) ; plein écran par `cadre.doc()` (relais) ; sessionStorage n'arrive pas à temps d'un processus à l'autre → `cadre.precharger` en envoie une copie par `window.name`. Le cadre dit au monde visible si le suivant est bien isolé (`cadre.sur('isole')`, boîte noire « monde suivant isolé »).
  Retour vers Lyon (versChamonix.js) : au doigt, l'échange attend 60 km ; navigateur qui n'isole pas + appareil tactile = les nuages, comme avant (`?nuages` pour les forcer).
  Banc : `node tools/banc-isole.mjs --url=… --taille=480x260 [--commun] [--sens=chamonix]` (pilotage au doigt pendant la construction). Rendu logiciel, 2 cœurs : 6,7 images/s contre 2,8 dans un seul processus, pire image 1,1 s contre 4,8.
- LE CADRE EN CACHE : le serveur servait toutes les pages .html sauf index.html « pour un an ». Les appareils venus entre le 19 et le 29/12 gardaient leur premier monde.html, sans la mémoire rendue par la page quittée (27/12). Désormais `no-cache`, et `cadreAJour()` (cadre.js, appelé par demarrage.js) remplace un vieux cadre une fois. CHAQUE changement de monde.html : augmenter `window.CADRE` ET `CADRE_ATTENDU` (`tools/test-cadre.mjs`).
- CHANGER LA QUALITÉ À LA MAIN (menu ☰ → Réglages, touche O) ouvre une petite fenêtre (`ui/conseilQualite.js`, demande de Polo du 29/12/2026) : fermer ses autres onglets, mettre son navigateur à jour. Jamais sur un changement automatique, ni dans la version Steam. Ne JAMAIS conseiller de vider les données du site : cela efface le compte non sécurisé.

### Carte hors de Lyon, caps et boussole en vol (30/12/2026, demande de Polo)

- La carte (M, 📱) couvre de Lyon au Cervin dans les trois mondes (Lyon, ciel, Chamonix) : `ui/carteAlpes.js` pose la photo des Alpes (`ctx.alpes.carte()`, chargée seulement si on dézoome au-delà de la ville ou si l'on vole) sous la ville, puis seule au-delà de `LARGE` 26 m/pixel. Chamonix et la route des Alpes ont une vraie carte : `ctx.mapGeo` posé par buildMontagne (immeubles, routes, sentiers, pistes, remontées, torrents, glaciers) sur un relief ombré cuit par tranches. Tout nouveau monde doit poser `ctx.mapGeo`, sinon carte noire.
- Lieux lointains : `shared/reperesAlpes.js` (ciel, carte, recherche). Bouton « 🦁 Cap sur Lyon » sur la carte à plus de 9 km.
- `world/caps.js` : ce que la boussole montre en plus du nord — la destination (or), Lyon et Chamonix quand on est loin ; hors de la vue, le repère reste au bord, du côté où tourner. En vol, la destination est épinglée dans le paysage. Elle suit d'une page à l'autre (`emporter` / `reprendre`, champ `but` de l'état transmis). But à plus de 15 km : arrivé à 2 km près.
- En avion au doigt, de haut en bas : boussole, repères, instruments, CAM ; tout nouveau bandeau du haut se place sous 80 px.
- Tests : `tools/test-caps.mjs`.

### Vol au-dessus des Alpes : nuages, cadence, cockpit, grondement (30/12/2026, boîte noire et retours de Polo)

- AVION CACHÉ PAR LES NUAGES (`world/nuagesVol.js`) : le voile écrivait sa vraie distance dans `gl_FragDepth`, mais son triangle était posé à ~6 m de l'œil ; une puce qui trie avant de calculer le pixel le met alors DEVANT l'avion. Le triangle est maintenant à la distance la plus proche qu'un nuage puisse prendre (`uPres` : 75 m, 260 m à bord, où l'habitacle est dessiné à la loupe × 10). NON reproduit ici (rendu logiciel) : cause probable, à confirmer sur l'appareil. Règle : tout voile plein écran qui écrit `gl_FragDepth` pose aussi une profondeur de triangle honnête.
- SOL DES ALPES (`world/alpes.js`) : deux matériaux par morceau, avec et sans `discard` (`choisir()` : troué seulement au bord de Lyon, de Chamonix, sous l'autoroute ou sous un carreau fin) — un matériau troué n'écrit sa profondeur qu'à la fin et les crêtes cachées étaient calculées pour rien. Bruits de neige et lumières des bourgs calculés seulement là et quand ils comptent. Mailles plus grosses au-delà de 6,5 et 16 km, morceaux lointains une maille sur deux au-delà de 90 km, avec jupes. Les quatre programmes sont prêts avant qu'on montre les Alpes. `render/ordre.js` trie aussi au-delà de 1,5 km.
- PAGE CACHÉE DERRIÈRE UN VOL : elle ne dessine plus qu'une image sur huit, compile par paquets de six en attendant chacun (`compilerObjets(…, souffler)`), se repose la moitié du temps travaillé (`yieldTask`). Une fois prête (`cadre.pret`), elle CONTINUE : tous les shaders, puis 150 Mo de ville au plus (deux mondes en mémoire), une tranche dix fois par seconde (tout partait après l'échange, sous les yeux du joueur) ; un changement de destination n'est cru qu'après 8 s (un looping jetait le monde presque prêt). L'engin piloté y est chargé et dessiné d'avance (`chaufferEngin`, versChamonix.js ; `sessionStorage lyon_engin`).
- PRÉCHAUFFE EN FOND (`render/prechauffe.js`) : un seul objet par variante de shader (`variantes`), trois programmes neufs par image au plus.
- `ScenePass` : la profondeur n'est rassemblée (`resolveDepthBuffer`) que si l'occlusion la lit.
- LE CORPS QUI « PRENAIT LE VENT » : three.js envoie les os en coordonnées du monde ; à 73 km de l'origine chaque sommet s'arrondissait de 5 mm en moyenne, 17 au pire, autrement à chaque image. `render/ossature.js` `osProches(mesh)` ramène les os dans le repère du corps côté processeur (mesuré : 0). Posé sur tous les avatars ; à poser sur tout nouveau `SkinnedMesh` qui peut quitter la ville.
- LA TÊTE SE PENCHE : à bord, regarder de côté déplace l'œil vers la vitre (20 cm au plus, `car.pencher` dans aviation.js, calcul dans controls.js), rien face à la route.
- GRONDEMENT DU RAFALE DEHORS : la boucle de postcombustion venait d'un avion qui PASSE (timbre de 390 à 1 200 Hz et retour, toutes les 4 s). `rafale.py` `constant()` égalise le timbre puis retisse 12,6 s avec des morceaux pris au hasard : `rafale-pc-tenu.mp3`, timbre stable à ±60 Hz. À utiliser pour toute boucle tirée d'un passage. NON ÉCOUTÉ ici.
- Bancs : `node tools/banc-isole.mjs` relève aussi ce que la page cachée a déjà envoyé avant et après l'échange (relevé : +375 shaders après l'échange sur la tablette de Polo ; ici 385 prêts avant). `--rayon=1100 --taille=200x110` (depuis le 30/12 le rayon filtre vraiment les immeubles ; avant, toute la ville était bâtie) : au-delà, 8 Go ne suffisent pas en rendu logiciel, et même là c'est au bord. VÉRIFIER que l'ancien serveur Vite est bien mort avant un banc (`pgrep -f vite.js`) : il sert l'ancien code sans rien dire.

### Retours de vol : arbres du pays, leurres, souffle, ciel, caméra (30/12/2026, captures et boîte noire de Polo)

- LYON TOUT BLANC, SEULES LES LUMIÈRES DÉPASSENT (arrivée en vol) : tant que `couronne.js` charge, `alpes.js` n'avait pas de trou au-dessus de Lyon ; son relief de loin (couleur de l'air pure sous ~1 000 m) passait par-dessus la ville. `uTrou` est maintenant une TAILLE (demi-côté) : la ville seule en attendant, tout le pays ensuite ; sous 1 500 m environ, pas d'Alpes tant que le pays n'est pas là. La page de Lyon chargée derrière un vol fait seulement venir les fichiers du pays (`couronne.prevenir`) et le bâtit 1,5 s après l'échange : le bâtir avant, deux mondes en mémoire, faisait tuer la page (8 Go, banc).
- ARBRES HORS DE LA VILLE (`world/arbresPres.js`, utilisé par couronne.js) : une photo d'arbre s'efface à moins de ~150 m pour laisser la place au vrai ; toute forêt posée avec `ctx.photosArbres` doit donc avoir ses arbres en volume à moins de `PRES`.
- FUMÉE EN RUBAN (`render/trainees.js` : `ouvrir`, `suivre`) pour les leurres ; POUSSIÈRE DU ROTOR (`render/poussiereRotor.js`) : nappe de cinq peaux qui suit le sol + volutes fondues dans le sol, genres terre / ville / neige / eau (`souffleRotor.js`). Dans un shader, un motif qui file se décale avec le RAYON (`r − vitesse × t`), jamais avec `direction × t` : il se déchire au bout de quelques minutes. `ctx.couronne.eau(x, z)` = hauteur de l'eau hors de la ville, ou null.
- EAU (`render/water.js`) : la carte des rives ne couvre que la ville ; lue au-delà, elle disait « rive » partout (motif de tissu blanc sur le Rhône). Rides et écume sous un hélicoptère (`uRotor`).
- PASSAGE D'UN MONDE À L'AUTRE : `car.reprise` (gaz) = l'avion volait déjà — train rentré, moteur lancé sans mise en route (`audio.engineStart(genre, repris)`), mur du son pas rejoué. Conseils dits une fois par visite (`sessionStorage lyon_dit_*`, copié d'un monde à l'autre).
- IMAGES FIGÉES (6,5 s) : la carte des hauteurs des ombres de ville envoyait toute la ville dans une image. `releverHauteurs(N)` (ombresVille.js) : 28 passages espacés de 90 ms quand la page est cachée ou qu'on vole (`lent`), 6 d'un coup derrière l'écran de chargement.
- CIEL : `cielDuMoment()` (hauteur.js, PUR) : la moitié du temps aucun nuage par beau temps, 35 % quelques cumulus, 15 % comme avant ; change toutes les 9 min, le même pour tous et dans tous les mondes. `globalThis.__ciel` (ms) impose un moment.
- LUMIÈRES DE LA VILLE : elles s'allument à `night` 0,42 (0,25 avant). NEIGE au palier Élevé : sa clarté se compte en linéaire (`#ifndef TONE_MAPPING`), elle luisait le soir.
- CAMÉRA CINÉMA : bouton 🎥 à gauche de ☰ (`#tb-cine`, avion, hélicoptère, voiture, moto). `survol` : 14 s, la caméra se recale sur le cap tant que l'avion n'est qu'un point. Le son met son temps (`entendu`, 340 m/s, testé) : supersonique = silence, bang, puis grondement ; `audio.engineLoin({ vol, ton, lp, pan })`.
- CARTE : `GRANDS` (ui/carteAlpes.js) = grands lieux lisibles dézoomés (un nom de quartier écrit au même endroit s'efface : 5e argument des `ctx.mapOverlays`) ; photo du pays à 5 m sous la ville (`dessinerPays`).
- TOITS : tuiles en demi-rond, ressaut des rangs relevé des deux côtés de la marche (roofs.js) ; TUILES FAÎTIÈRES sur chaque arête (`world/faitages.js`, paliers Moyen et au-dessus, 46 m, `?nofaitages`).

### Tunnel vide, page cachée au rythme de la carte graphique, voitures V18, immeubles réels (30/12/2026, demande et boîte noire de Polo)

- PASSANTS DANS LE TUNNEL DE FOURVIÈRE : `ctx.terrainHeight(x, z)` SANS `ctx.solY` rend le sol du tube quand le joueur y est ; tout ce qui vit dans la rue (passants, Vélo'v, pigeons, zombies) demande le niveau de la rue (`solY` −1e9) et se repose quand `ctx.tunnelFv.dedans()`. À faire pour tout nouvel habitant des rues.
- IMAGES FIGÉES « hors du jeu : carte graphique » : la page cachée derrière un vol envoyait son préchauffage d'un bloc, la carte graphique est commune aux deux pages. `render/cadence.js` `creerCadence` : un paquet à la fois, on attend que la carte l'ait FINI (`fenceSync`), puis on la laisse au vol. Tout gros envoi d'une page cachée passe par là (`libre()` / `pose()`). La boîte noire dit ce que faisait la page derrière (`cadre.etape`, canal `lyon-attente`).
- DÉFINITION APPRISE : retenue par monde (`cleDef()`), Lyon ne repart plus à pleine définition après un vol.
- VOITURES V18 (`carModels.js`, `STYLES`, `tole`) : portières, capot, hayon, boucliers, plis de tôle, prises d'air et optiques dessinés par le shader de la caisse ; phares et feux propres à chaque modèle. Aucun triangle de plus.
- IMMEUBLES (`world/immeubles.js`, PUR, `tools/test-immeubles.mjs`, `?noimmeubles`) : BD TOPO de l'IGN (Licence Ouverte), `tools/batiments/batiments.py`, action `batiments.yml` → branche `batiments-data`, relue par le VPS comme les toits (`/immeubles-v1.bin`). 16 280 immeubles : étages, mur, année, usage (`b.etg`, `b.mur`, `b.an`, `b.us`).
  `EM` (buildOsmBuildings) = hauteur d'étage VISÉE, propre à l'immeuble (médiane 3,7 m, c'était 3 m partout) ; `FLOOR_M` ne sert plus qu'à la LARGEUR d'une travée. RÉSIDENCES D'APRÈS-GUERRE (~3 200, `residence()`) : u dans ]4500 ; 7000[ de `render/facade.js` (loggias, volets roulants, hall vitré, trois époques) ; ni balcon filant, ni corniche, ni jardinière. Jamais au Vieux Lyon ; en Presqu'île seulement si le mur est en béton. Le rouge brique de la rive gauche est réservé aux immeubles en brique.
  Mesuré (Bas, même vue) : rive gauche −5 à −8 % de triangles, Presqu'île inchangée ; tampons 801 → 683 Mo. Palier Moyen sur la ville entière : le banc est tué par manque de mémoire, avec ou sans ce lot (`RAY=1600`).

### Vol vers Lyon, autoroute en balade, paquets refusés, son personnage au volant (31/12/2026, boîte noire et captures de Polo)

- PAGE CACHÉE SUR LA MÊME CARTE GRAPHIQUE : `compilerObjets(…, souffler, suivi)` (prechauffe.js) compile UN programme à la fois et ATTEND que la carte l'ait vraiment fini (`isReady` ou `LINK_STATUS`, puis `fenceSync`) ; sans `KHR_parallel_shader_compile` rien n'était attendu, tout s'empilait et l'avion restait figé (10,3 s relevées). Préchauffe `doux` = 1 programme neuf, 4 objets, 1,2 Mo par appel ; carte des hauteurs en 64 passages. L'étape affichée dans la boîte noire donne le dernier et le pire programme.
- AUTOROUTE À LYON : elle se charge en approchant à moins de 2,4 km de l'entrée (ou si le GPS y mène), plus seulement par la course. Le MUR PLEIN du bord de la carte (`addInvisibleWall`, cityReal.js) n'existe plus dans la vraie ville : farCity.js tient le bord, 40 m avant, et sait laisser passer autoroute, Bron et Monts d'Or. Tout nouveau passage hors de la carte = une exception LÀ.
- CARTE M : hors de l'emprise réelle des rues (`emprise()`, map.js), la photo aérienne remplace l'aplat sombre.
- PAQUETS DE VILLE (lotsVivants.js) : `bufferData` refusé par manque de mémoire est détecté (`gl.getError`) ; le paquet se DISSOUT, ses carrés se dessinent un par un, nouvel essai 1 à 8 min plus tard. Avant, tous les murs disparaissaient sans un mot. `globalThis.__lotPlein = true` simule le refus. `ctx.boite.noter(texte)` = ligne « Incidents » du rapport de la boîte noire (à appeler pour tout repli silencieux).
- SON PERSONNAGE AUX COMMANDES, vu de dehors, dans SA tenue : `world/conducteur.js` (toutes les voitures ; vitres de la voiture conduite dans un maillage transparent à part, `makeCarMaterial({ vitres })`), `rig.pilote(on, avatar)` (F1), `piloteAuPoste` (Rafale, Tigre, hélicoptère de police : `userData.mien`, dedans aussi). Soldat d'office = combinaison de l'engin. Pas dans l'hypersportive (vitres d'un bloc avec la coque) ; à bord de la F1, bras et gants de la combinaison. `banc-voitures.html?conducteur=<avatar>`.
- TÉLÉPHONE GPS : au volant, dans la colonne de gauche sous les infos (`gauche()`, telephone.js), jamais devant la voiture.

### La forêt des Veilleurs, un vrai monde, et la nage (31/12/2026, prototype V12 de Polo et GPT, PR #163)

- MONDE `?ville=foret` (menu ☰ → Voyages, menu N, ou la fleur de Zéphyrin au bivouac de Couzon une fois le pétale cueilli) : rien à télécharger, tout est bâti par `client/src/world/foret/`. Chacun est SEUL dans son val (`VILLE_OFFSET` tiré au hasard) ; le jeu à quatre reste à faire. Le val est posé à (3000, 3000) : les restes de Bellecour sont hors de vue ; TOUT le code du val parle en repère local (`O` à ajouter pour les collisions, les invites, `ctx.rideFollow`, `ctx.teleport`).
- `shared/foret-plan.js` (PUR) = le plan : `sol`, `relief` (sans la langue de pierre), `eau`, `plafond` (voûte noyée), `voute`, Fente, grotte, passe, lieux. `shared/foret-quete.js` (PUR) = les étapes `E` (13, plus la fin), les textes, où l'on revient (`reprise`), où attend la monture, l'air des pierres, la brume, le cap des lucioles. Changer un lieu = là, puis `node --test tools/test-foret.mjs` (saut de la Fente, traversée de la grotte et de la passe noyée joués sans rendu).
- `decor.js` : tout ce qui se répète est instancié par SECTEUR de 56 m et masqué par distance ; lueurs de la grotte CUITES dans les sommets (`lueurA` toujours, `lueurB` × `uEveil` quand les cristaux s'éveillent), aura autour du joueur (`uAura`), aucune vraie lampe. `ctx.ambianceMonde({ hemi, sun, fill, lightDir, renderer })` (main.js, fin de updateEnvironment) = un monde qui impose sa lumière, sa brume et son ciel.
- `jeu.js` : les règles de GPT (immobile pendant la charge, jet d'acide, araignées) sur les commandes du jeu. Monture : sa propre physique, œil et bête posés au même instant (`suivreMonture`). Arme : `state.tirAppui` (bouton TIR ou clic), jamais les armes de la ville (`ctx.sansArmes`). Progression dans `lyon_foret`.
- NAGER : `world/nage.js` `createNage(ctx, { eau, sol, plafond })`, réutilisable dans tout monde ; mouvement PUR dans `player/nagePas.js`. Le regard mène, SAUT remonte, 34 s d'air. Lyon ne l'a pas encore (le parapet des quais retient à pied, et le masque d'eau de la ville n'a pas de fond praticable partout).
- Sons : `foret-*.mp3` (CC0, tools/sons/recuperer.py) et la musique du prototype ; section 🌳 de `/sons.html`. `audio.joue(nom, o)` = un échantillon tel quel.
- Bancs : `window.__game.ctx.foret` { P, decor, jeu, O } ; `jeu.q` = la quête, `jeu.etape(e)`, `jeu.chant`.
- LES ZOMBIES SONT DANS SA TÊTE (idée de Polo) : étape `MARCHEURS`, `world/foret/marcheurs.js` — dans le boyau, les gones zombies de Lyon viennent sur le joueur ; ses tirs les traversent, leurs morsures n'enlèvent RIEN (éclair rouge seulement), il leur MARCHE DEDANS et ils se défont. (Ne pas bouger reste le propre du gardien, bien vivant, qu'on apprivoise : ne pas mélanger les deux.) Ils courent au bord de la brume pendant la fuite. La quête finie : `libre: 1` dans `lyon_foret` → `gueri()` : invasion.js ne se lance plus pour LUI (elle est locale à chaque joueur), `ctx.nuitDesAutres` = la nuit d'invasion qu'il ne voit pas ; les tirs des autres restent dessinés, dans le vide. « Refaire la quête » les ramène (`r` + 1, comparé en premier par la sauvegarde). Ni l'arène ni les marcheurs du fort ne sont concernés.
- `araignee.js` : les araignées en UN InstancedMesh (~5 000 triangles chacune), marche des pattes dans le vertex shader (`poser(i, objet, phase, ampleur)`), veines du ventre dans le fragment. `quartz.js` : `geoQuartz()` + `tailler(MeshBasicMaterial)` = cristal à six pans (facettes, veines), même gabarit qu'un losange −1..1. Mesuré (Moyen, avant → après) : salle aux araignées 172 → 155 appels, 0,40 → 0,44 M triangles.
- Prise en main d'un outil du val : `brasTenant` avec le coude DERRIÈRE la main (`vers` proche de +z) ; un manche penché penche aussi la main (`penche`). Lumière des bras : `arms.setFill` suit l'aura de la grotte.

### Mise à jour sans casse (31/12/2026, capture de Polo : anciens gardes sculptés à Bellecour)

- CAUSE : une page ouverte pendant la compilation sur le VPS (client/dist vidé ~20 s, noms de code changés) ratait `GLTFLoader` ; le navigateur retient l'échec d'un `import()` → AUCUN modèle jusqu'au rechargement (personnages, statue du Roi, mains, chars). Signe : mains noires sculptées + humains en primitives aux paliers Moyen / Élevé.
- `npm run build` = `tools/compiler.mjs` : compile dans `client/dist-neuf`, garde le code des versions des 7 derniers jours, échange les dossiers par renommage. Échec de compilation = l'ancienne version reste servie. `/assets/<absent>` répond 404 (avant : la page d'accueil).
- `render/reessai.js` : `reessayer(fn)` (5 reprises en ~75 s), `garder(carte, clé, fn)` (un échec définitif est oublié). Tout chargement de modèle passe par `lire` d'avatars.js ou de glb.js ; `GLTFLoader` et le décodeur sont dans le paquet principal, ne pas les remettre en `import()`.
- Banc : page servie par le serveur du jeu, réponses `/avatars|GLTFLoader/` remplacées par du HTML pendant 45 s : avant, rien ne revient ; après, tout revient seul.

### Retours de Polo dans la forêt, nuit en ville, couteau (31/12/2026)

- EAU DE LA FORÊT : rides en bruit de GRADIENT (`nd`, foret/ciel.js) — le bruit de valeur étiré dessinait des rectangles. Lyon garde la sienne.
- NAGE (`player/nagePas.js` `chercherBerge`, `world/nage.js`) : on se hisse tout seul en poussant contre une rive (ou SAUT), `M.berge(x, z)` = hauteur franchissable, `M.ouvert(x, z)` = eau où l'on peut aller (la passe noyée reste fermée jusqu'à la plongée). `ctx.sansCorps` : son propre corps est caché en nageant et sur le Veilleur.
- VEILLEUR : sa physique se joue dans `suivreMonture(dt)` (l'instant de la caméra) ; `rideFollow` reçoit `dt`. LE BOND : appuyé jusqu'à `APPEL` 18 m trop tôt, il part au bord, avec l'élan qu'il faut (`elan`, `largeur`).
- OÙ ALLER : flèche et distance `#foret-cap`, plus de lucioles accrochées au joueur ; sous l'eau, la flèche montre l'air. « Coincé ? » (`#foret-coince`) ramène sur la trace des derniers endroits sûrs.
- CERCLE QUI CHANTE, jouable SANS SON : colonne de lumière, rayon sur la pierre qui chante, suite écrite à l'écran (`#foret-air`, elle y reste après une erreur), pierres sonnées de loin en les regardant (18 m, dedans ou dehors).
- GARDIEN : un ancêtre blanc à cristaux, plus la même bête en rouge ; avant lui, des yeux s'ouvrent partout puis s'éteignent (`regards`).
- SORTIE PAR LA CASCADE : le ciel est tourné une fois sous terre (`decor.ciel.userData.tourner`) pour que le trou noir soit en face, et rien n'est posé dans ce cône (`face`, `muet` : les tirages restent consommés).
- FLUIDITÉ : redessiner l'ombre coûtait la moitié d'une image au palier Élevé → cadre de 54 m, une image sur quatre ; pas de copie PBR en forêt (`enhanceScene`).
- NUIT EN VILLE : exposition, ciel et lune relevés ; liseré pâle sur tous les zombies de l'invasion. COUTEAU : la prise s'inverse en l'air, main ouverte (`retour` + `h`).

### Fourvière : façade d'après photos libres (31/12/2026, demande de Polo)

- `world/facadeFourviere.js` : porche à trois arcs, loggia des huit anges, frise, fronton ; l'image (`photo/fourviere-facade-v1.webp`, 1 px = 1 cm) vient de trois photos du DOMAINE PUBLIC redressées (`tools/monuments/fourviere/`, `docs/refs/fourviere/SOURCES.md`). Cotes : tout se compte depuis le pied des anges (`B` = 20,4 m du parvis). Une plaque ou une moulure prend l'image par ses coordonnées X, Y ; les tranches prennent la pierre nue (`NU`). `beffroi` = haut des quatre tours.
- MÊME RECETTE pour un autre monument : photos CC0 / domaine public (Wikimedia, `tools/photos/monuments.py`), une dizaine de repères régulièrement espacés par photo, caméra retrouvée, image à plat, puis découpe en couches. Saint-Jean a de quoi faire (photos 57, 58, 65, 73 de la planche 1).
- LICENCES : jamais CC BY-SA ni NC dans le jeu. MoGe-2 (profondeur, normales) a des poids NON COMMERCIAUX : ne pas s'en servir.
- Statues à passer en 3D sur le GPU loué : `docs/refs/fourviere/{vierge,saint-michel,ange,lion}.png`, fond déjà enlevé. En attendant, les anges sont une silhouette gonflée (`poserAnges`).
- Lieux : `fvparvis`, et (−802, −500, 14 m au-dessus du sol, lacet −1,62).

### Le Pistil-Pop à Lyon (31/12/2026, Polo : « en pistolet de blague »)

- Le pistolet-fleur cueilli dans la forêt reste dans la roue des armes de Lyon (`aFleur` de `shared/foret-quete.js` lit `lyon_foret`, `weapon.give('pistil')` dans main.js). `player/pistilPop.js` = modèle, `world/pistil.js` = graine, fleurs (60 instances, 26 s) et pétales : 2 draw calls.
- Aucun dégât, aucun délit. Une cible réagit par `mesh.userData.fleur()` : un passant s'arrête et rit, un zombie s'arrête 2,6 s et éternue (jamais le Grand Gnafron). Les autres joueurs voient les fleurs (message `shot` habituel + arme en main).


### La maison de la Grande Rue, à Sainte-Foy-lès-Lyon (31/12/2026, demande de Polo)

- `world/maisonSteFoy.js` : première vraie maison posée HORS de la carte détaillée, là où la ville n'est faite que des pavés de `couronne.js`. Maison d'angle (30 bis), ses deux voisines, la maison grise d'en face du portail, mur à chaperon plongeant, portail, allée et jardin clos. ~11 000 triangles, une dizaine de dessins, `ctx.maisonFoy` { Y0, sol(u, v), monde(u, v) }.
- MÊME RECETTE pour une autre adresse : un plan PUR en repère de rue (`planFoy` : `sansPave` ôte les pavés de la couronne par leur centre, `sansArbre` écarte les arbres du LiDAR — hors de la carte détaillée, les TOITS y sont pris pour des arbres), lu par cityReal.js AVANT les arbres ; puis le bâti dans main.js. Les obstacles portent `couronne: true`, sinon les pavés voisins disparaissent.
- `Atelier` / `face` / `mur(F, y0, y1, baies)` : murs percés, encadrements, volets, tableaux ; une baie = une case de l'atlas. Ne jamais donner deux premiers coins confondus à `quad` (normale nulle = face noire) : passer par `tri`.
- Sol refait (allée qui monte, jardin en terrasse 1,7 m au-dessus de la rue) visible du joueur seulement (`ctx.solY`) : les rubans de route de la couronne gardent le terrain nu.
- Travées, hauteurs et angles relevés À L'ŒIL sur des vues de rue ; aucune image reprise. Imaginés : perron, façade du jardin, enseigne de la boutique. Aucun nom, aucun point sur la carte : c'est chez des gens.
- Reste : les immeubles d'en face et la suite de la rue sont toujours des pavés. Tests : `tools/test-maison-ste-foy.mjs`.

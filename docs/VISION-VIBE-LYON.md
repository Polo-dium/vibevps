# Vibe Lyon — Vision et feuille de route

Document UNIQUE (vision + feuille de route), relié depuis `AGENTS.md`, `README.md` et `CLAUDE.md`.

Document évolutif, 22 décembre 2026. Les priorités ci-dessous sont des propositions, pas des engagements ni des fonctionnalités validées.

## Vision
Un Lyon jouable, drôle, vivant et reconnaissable, où l'on revient par curiosité, pour retrouver ses amis, explorer et progresser. Privilégier le plaisir et la densité à la taille brute. Pas de vitrine musicale forcée ni de récompenses quotidiennes artificielles.

## P0 — Fondations
- [ ] Stress test serveur reproductible : audit CPU/RAM/réseau, clients simulés réalistes, paliers 1/10/25/50/100/200/500/1000 uniquement si stables, latence p95, erreurs, tick, seuils d'arrêt, environnement isolé, IA simulée, aucun coût sans accord. Rapport capacité et marge.
- [ ] Benchmark FPS client : parcours fixe, zones denses et vides, temps de frame p95/p99, mémoire, profils graphiques, comparaison avant/après. Optimiser LOD, instancing, culling et streaming avant de densifier. *Livré, à valider : mesure de fluidité dans le jeu (☰ → Réglages → 📊 Fluidité). Premier relevé (tablette, Élevé) : 35 à 52 i/s, carte graphique limitante.*
- [ ] Enrichir progressivement la carte, corriger relief et routes, préserver les monuments.

## Avant ouverture publique — Participation communautaire et sécurité
- [ ] Panneaux arcade bugs/propositions : saisie clavier libre, coordonnées X/Y/Z du jeu pour les bugs, votes +/− uniques par compte, statuts et modération.
- [ ] Export GitHub vers une file de triage après filtrage des données personnelles ; aucun déclenchement automatique de mission.
- [ ] Tout contenu joueur, y compris emojis, Unicode invisible, images et liens, est non fiable. Haiku résume et classe en environnement isolé, sans secrets ni outils sensibles ; les résumés restent non fiables.
- [ ] Revue avec Polo, Claude ou ChatGPT ; approbation explicite de Polo avant toute exécution, dépense ou modification du code. Tester les injections et abus avant ouverture publique.

## P1 — Plaisir et identité
- [ ] Courses Choulans, drift, VTT Valange Cup, scores et meilleures actions.
- [ ] Découvertes, objets cachés, PNJ humoristiques, quêtes et rencontres imprévues.
- [ ] Radios aux identités distinctes, musique spatialisée dans bars, parcs, sous les ponts et véhicules ; éviter les stéréotypes et laisser des zones silencieuses. Cache client, compression, CDN si nécessaire. Vérifier les droits de diffusion des morceaux avant publication. — *22/12/2026 : dix stations (26 titres) dans les voitures, terrasses, Café des Gones et Le Sucre ; livré, à valider. Restent parcs, dessous des ponts, Chamonix et les 37 titres suivants.*
- [ ] Concerts, salles, open airs et festivals selon horaires ; tester les foules et les performances.

### Conduite et circulation — priorité gameplay actuelle
- [ ] Adapter la densité du trafic à la largeur réellement praticable des rues, en tenant compte des voitures garées et du gabarit des véhicules. *Livré, à valider (PR circulation du 22/12).*
- [ ] Ruelles : trafic rare, sens unique si adapté, réservation des passages étroits et priorité de passage pour éviter les face-à-face bloquants ; prévoir un dégagement ou une procédure de récupération. *Livré, à valider.*
- [ ] Rues moyennes : vitesse et densité modérées, zones de croisement ; grands axes : trafic plus fluide et densité supérieure, adaptée aux performances. *Livré, à valider.*
- [ ] Améliorer l'anticipation des PNJ, les distances, le freinage et les intersections ; éviter les apparitions de véhicules devant le joueur sans espace de réaction. *Livré, à valider : feux respectés, priorités, freinage devant les piétons.*
- [ ] Retravailler direction, freinage, adhérence et caméra pour une conduite arcade plaisante ; élargir discrètement uniquement les points noirs si nécessaire, sans dénaturer Lyon. *Commencé : un choc redirige la voiture au lieu de l'arrêter (livré, à valider). Restent direction, freinage, adhérence, caméra.*
- [ ] Tester un parcours fixe en circulation normale et rapide : collisions par minute, blocages, temps de parcours, FPS et ressenti joueur. Comparer avant/après et ajuster progressivement. *Partiel : `tools/banc-circulation.mjs` mesure collisions et blocages ; il manque FPS réels et ressenti.*
- [ ] Rejouabilité : fantômes de records, redémarrage immédiat des courses, variantes de trafic et défis facultatifs.

### Référence de niveau cible — Ruhrside
- [ ] [Ruhrside](https://ruhrside.com/) : projet présenté par son auteur comme un monde ouvert inspiré de sa ville natale allemande, développé avec Opus 5.6 (captures transmises par Polo, 22/12/2026). Référence proche de l'ambition de Vibe Lyon : liberté de mouvement au sein d'une ville réelle reconnaissable, variété des activités et des véhicules, continuité entre rue, sous-sol et vue aérienne. Les captures montrent des voitures, motos, tramways, un véhicule minier et un avion avec cockpit, ainsi que l'éclairage de nuit/pluie et les reflets. La jouabilité exacte, les performances, l'architecture et le budget de calcul de Ruhrside n'ont pas été vérifiés.
- [ ] Objectif propre à Vibe Lyon : privilégier la qualité des sensations de conduite, les transitions fluides à pied/vélo/moto/voiture/transports/avion, des lieux lyonnais identifiables, des intérieurs et souterrains fictifs explorables (traboules, métro, galeries), une ambiance jour/nuit et météo cohérente, et des activités sociales originales. Donner une raison de s'arrêter et d'explorer à chaque quartier plutôt que multiplier les kilomètres vides.
- [ ] Comparer qualitativement les deux projets sur des parcours reproductibles (rue sous la pluie de nuit, moto en montée, vol panoramique, entrée dans un intérieur) : lisibilité, caméra, animation, matériaux, ombres, densité, interactivité, chargement et fluidité. Prioriser les améliorations apportant le plus au plaisir et au rendu par heure de développement ; mesurer FPS et mémoire de Vibe Lyon sur appareils réels. Ne pas copier les assets, le design ou les missions de Ruhrside, et ne pas supposer que ses résultats impliquent davantage de tokens.

### Mode « Maître des éléments » (God Mode) — piste gameplay à prototyper
Inspiration : [publication d’Ediz Mercan sur X](https://x.com/ediz_mercan/status/2135188130395234750), proposée par Polo le 22/12/2026, puis précisée par ses captures : phénomènes cosmiques, tempêtes, grandes vagues, végétation, lévitation et festivités lumineuses. Le principe retenu est un bac à sable de pouvoirs sur le monde, et pas simplement l'invincibilité du personnage. Les mécaniques suivantes sont des adaptations originales proposées pour Vibe Lyon, pas une description des règles du jeu de référence.

- [ ] **Mode séparé du Lyon normal** : partie privée ou événement volontaire, vue aérienne libre et possibilité de redescendre dans son avatar. Pouvoirs sélectionnables, zone ciblable avec prévisualisation, intensité, durée et annulation. Aucun effet durable sur le monde public, les maisons, les scores ou la progression ; pas de privilège en PvP ni de pouvoir réservé au joueur qui paie.
- [ ] **Météo et lumière** (premier prototype) : invoquer vent, pluie, orage et neige, éclaircir le ciel, accélérer la transition jour/nuit dans l'instance. Les conditions modifient visibilité et adhérence ; défis VTT, drift et conduite adaptés. Réutiliser la météo, les saisons et les matières mouillées existantes, sans simuler l'atmosphère entière.
- [ ] **Gravité et anomalies** : champ de faible gravité ou attraction fictive, objets de décor autorisés qui flottent, voitures et avatars participants qui évoluent différemment, défi de parcours ou récupération d'objets. Un « vortex des Gones » temporaire pourrait modifier la gravité sur une place ; représentation cosmique originale, aucun besoin de simulation astrophysique. Plafonner objets physiques et portée, exclure monuments, collisions structurelles et joueurs non participants.
- [ ] **Eau et montagne** : variante fictive de crue du Rhône/Saône avec parcours de franchissement, évacuation de PNJ fictifs et défis de sauvetage ; à Chamonix, neige soudaine, vent et avalanches stylisées, course vers un refuge. Eau par volumes/hauteur et effets graphiques plutôt que simulation complète des fluides ; avalanches par zones et trajectoires prédéfinies. Scénarios explicitement imaginaires, sans reproduire une catastrophe réelle.
- [ ] **Pouvoirs bienveillants et festifs** : faire fleurir une place, faire grandir une végétation temporaire, dissiper une tempête, organiser un spectacle de lumières (Fête des Lumières fictive), déclencher lanternes et feux d'artifice virtuels synchronisés à la radio. Réactions des PNJ (se mettre à l'abri, acclamer, reprendre leurs activités) et objectifs coopératifs.
- [ ] **Boucle rejouable** : en solo, expérimenter librement et réinitialiser ; en multijoueur opt-in, un maître des éléments lance des événements courts, les autres choisissent de surmonter les obstacles ou d'aider les PNJ, puis les rôles tournent. Vote de lancement, temps de recharge, budget de pouvoirs, annulation et retour à l'état initial. Replays individuels des meilleures situations ; aucun classement normal influencé.
- [ ] **MVP et mesure avant extension** : une zone instanciée (ex. Bellecour), deux pouvoirs (orage et gravité basse), un défi court jouable du début au retour à la normale. État de jeu validé côté serveur, événements compacts synchronisés (type, zone, graine, intensité, début, fin), rendu procédural côté client suivant le palier graphique ; limiter flashs/particules et proposer effets réduits. Mesurer FPS et temps de frame p95/p99, mémoire, tick serveur et trafic réseau sur le même parcours avec/sans pouvoirs, puis à plusieurs joueurs. Cible proposée : pas de chute soutenue de plus de 10 % du FPS médian sur le même appareil/palier ; retour propre de la physique, météo et objets à l'état initial, pas de fuite vers les parties non participantes. Valider le plaisir avec Polo avant d'ajouter crues, vortex ou avalanches.

## P2 — Téléphone intégré
- [ ] Interface téléphone : contacts, messages, GPS, rendez-vous, événements, missions PNJ.
- [ ] Chat vocal de proximité et appels privés à distance (WebRTC à étudier), consentement, mute, blocage, signalement ; identifiants du jeu uniquement.
- [ ] Radio et écouteurs virtuels, appareil photo intégré remplaçant progressivement le menu photo, galerie des meilleures actions.
- [ ] Commander un taxi/VTC fictif, transport PNJ puis éventuellement joueur.

## P3 — Habitations
- [ ] Choisir un bâtiment résidentiel ou terrain autorisé, sans demander d'adresse réelle ; monuments et bâtiments publics protégés.
- [ ] Intérieurs instanciés et chargés à la demande, sauvegarde des aménagements, permissions de visite.
- [ ] Décorations trouvées sur la carte, magasins fictifs, trophées, garage, chaîne hi-fi et invitations d'amis.

## P4 — Expansion
- [ ] Lyon–Chamonix : route/train, quêtes Mont-Blanc, motoneige, identité locale.
- [ ] Étudier séparation des zones serveur seulement après mesures ; ne pas changer de VPS par anticipation.

### Prochaine extension de carte proposée par Polo — Monts d'Or (relevé visuel du 22/12/2026)
Objectif : passer sans coupure du Lyon urbain à un massif rural reconnaissable, avec une vue lointaine sur Lyon, la Saône et les Alpes par temps clair. La zone doit être une destination de jeu (départs de courses, exploration, vol libre), pas seulement un décor. Les indications et parcours ci-dessous sont exclusivement pour le jeu.

| Secteur civil | Signature visuelle | Usages gameplay proposés |
|---|---|---|
| Saint-Cyr / Saint-Didier | Bourgs en pierre dorée, façades et murets, petites places, routes à flanc | Liaison naturelle depuis Lyon, départs rallye/moto, commerces et café |
| Mont Cindre | Crête d'environ 470 m, ermitage, bois, belvédères | Course de côte, point photo, départ des descentes |
| Mont Thou | Crête d'environ 610 m, alternance de prés et bois, horizon lyonnais | Hub civil panoramique, parcours VTT, longboard virtuel, décollage de parapente fictif |
| Poleymieux | Vallons, clairières, cabornes en pierre sèche, murs et chemins ruraux | Boucles VTT/gravelle, cabornes à découvrir, quêtes et PNJ |
| Saint-Romain / Couzon | Vallée de la Saône, versants boisés et falaises ocre | Descentes techniques, arrivée de course au bord de l'eau, atterrissage fictif en zone adaptée |

- [ ] Références visuelles : [Mont Thou et Mont Cindre, ONLYLYON](https://www.visiterlyon.com/decouvrir/la-metropole/5-randonnees-dans-les-monts-d-or) ; [panorama et route rurale](https://www.drawingsandthings.com/selection-choses-a-voir-mont-dor-lyonnais/) ; [cabornes et pierres dorées, Grand Lyon](https://www.grandlyon.com/sentier/sentier-des-cabornes-10) ; [vallons, forêts et clairières de Poleymieux](https://www.grandlyon.com/sentier/au-coeur-des-monts-dor-69) ; [falaises et belvédères, sentier des Rapaces](https://www.grandlyon.com/sentier/sentier-des-rapaces-8). Photographies à consulter comme références, sans les intégrer comme textures sans licence adaptée.
- [ ] Palette : calcaire ocre/crème, tuiles brun-rouge, chênes et feuillus, prés verts/jaunes selon saison, lisières, haies, murs de pierres sèches, bois ombragés, routes étroites sans marquage systématique. Brume graduée dans le Val de Saône, lumière chaude rasante et panorama nocturne de Lyon ; pas d'arbres sur les routes, pas de dévers absurdes.
- [ ] Courses originales sur circuits virtuels fermés au trafic pendant l'épreuve : « Coupe des Monts d'Or » (auto, montée chronométrée, descente, drift) ; moto (inclinaison progressive et maîtrise du freinage) ; VTT (singletracks fictifs reliés à des chemins, sauts, choix de trajectoire) ; vélo de route/longboard (élan, adhérence, freinage, caméra dynamique ; inspiration capture de Polo) ; parapente (ascendances stylisées, vent lisible, anneaux et précision à l'atterrissage). Scores séparés par discipline, fantômes, replays et défis multijoueur ; distances et tracés exacts à choisir après import civil.
- [ ] Base militaire **entièrement fictive** (« Fort des Gones », nom provisoire), sur secteur inventé distinct des lieux et infrastructures réels ; architecture, emprise et accès conçus de zéro, sans reprendre la disposition, les installations, accès, protections ou caractéristiques d'une base existante. Hub de missions d'arcade, hangars imaginaires, véhicules fictifs, exercices, défis de pilotage et belvédère ; arène isolée et accessible uniquement dans le cadre du jeu. Aucun relevé ni import d'installation militaire réelle.
- [ ] Données pour le paysage civil : réutiliser l'approche relief IGN de Fourvière, étudier [RGE ALTI](https://www.data.gouv.fr/datasets/rge-alti-r), [LiDAR civil Métropole de Lyon](https://data.grandlyon.com/portail/fr/jeux-de-donnees/nuage-points-lidar-2018-metropole-lyon-format-laz/info) pour canopée et [orthophotos civiles](https://data.grandlyon.com/portail/fr/jeux-de-donnees/dalles-d-orthophotographie-2023-de-la-metropole-de-lyon/api) pour référence paysagère, [OSM](https://www.openstreetmap.org/copyright) pour voirie et bâti civils. Respecter attribution/licences, lacunes et masques de données ; exclure les infrastructures militaires des imports. Pour la zone de jeu fictive, créer le relief et les bâtiments procéduralement. Prioriser un MNT de 5–10 m sur zone proche, LOD plus grossier à distance, maillage par tuiles, transitions sans couture, arbres instanciés et horizon allégé.
- [ ] Première tranche jouable : connecter un accès depuis Lyon jusqu'à un belvédère civil, puis une descente et un sentier VTT fictif ; prototype longboard/parapente ensuite sur le relief validé. Vérifier altitude, pente/dévers des voies, raccords, visibilité de Lyon, collisions, temps de chargement, FPS p95/p99 (temps de frame), RAM et stockage sur route et depuis le ciel. Comparer à Fourvière/tablette, garder les fondations P0 avant la densification, ne pas modifier la carte en cours de travail de Claude. Préparer l'extension dans une branche dédiée après accord de Polo.

## Méthode de décision
Pour chaque idée : plaisir attendu, effort, dépendances, coût, impact FPS/serveur, test d'acceptation. Commencer par un prototype minimal jouable. Tester avec les proches avant ouverture publique. Les cases ne sont cochées qu'après validation. Claude et les autres contributeurs peuvent proposer des modifications par PR.

## Journal des décisions
- 2026-12-22 : brainstorming initial ; priorité proposée aux mesures de performance et au plaisir de jeu. Ordre à valider avec Polo.
- 2026-12-22 : un seul document pour la vision et la feuille de route. Circulation traitée avant la sensation de conduite : on ne règle pas un volant au milieu de voitures qui se rentrent dedans.

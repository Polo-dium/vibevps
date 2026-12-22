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

### Références gameplay à explorer
- [ ] [Publication d’Ediz Mercan sur X](https://x.com/ediz_mercan/status/2135188130395234750) — référence proposée par Polo le 22/12/2026. **À analyser : contenu non consultable pour le moment.** Retenir en priorité les mécaniques qui donnent de nouvelles actions, des choix ou des situations rejouables au joueur, plutôt que reproduire une démonstration visuelle. Pour chaque piste confirmée : décrire la boucle de jeu, l'adapter à Lyon/Chamonix, estimer son coût CPU/GPU/réseau et proposer un prototype minimal jouable avec critère de validation. Ne rien implémenter ni prioriser avant d'avoir identifié le contenu réel de la publication.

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

## Méthode de décision
Pour chaque idée : plaisir attendu, effort, dépendances, coût, impact FPS/serveur, test d'acceptation. Commencer par un prototype minimal jouable. Tester avec les proches avant ouverture publique. Les cases ne sont cochées qu'après validation. Claude et les autres contributeurs peuvent proposer des modifications par PR.

## Journal des décisions
- 2026-12-22 : brainstorming initial ; priorité proposée aux mesures de performance et au plaisir de jeu. Ordre à valider avec Polo.
- 2026-12-22 : un seul document pour la vision et la feuille de route. Circulation traitée avant la sensation de conduite : on ne règle pas un volant au milieu de voitures qui se rentrent dedans.

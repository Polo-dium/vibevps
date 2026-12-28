# Campagne future — Coco, Lyon parallèle et vaccin
Cadrage narratif du 28 décembre 2026. Document de travail pour Claude, à intégrer après le chantier carte. Aucun changement de gameplay dans cette PR. Les dialogues ci-dessous sont des propositions, non des décisions définitives.

## Continuité
Reprendre l'acte I « Le dernier rempart » (PR #97), les systèmes existants du fort, les déplacements Lyon–Monts d'Or–Chamonix, le Rafale et les activités de glisse. Ne pas réécrire les systèmes existants. La campagne du remède prolonge la mission principale contre les zombies.

## 1 — Coco et les anomalies
Coco, PNJ comique déjà prévu, introduit une plante entièrement fictive liée aux expériences du fort. Le joueur entend des témoignages contradictoires. En vol, les instruments du Rafale affichent des incohérences scénarisées (sans simuler de panne réelle). Objectif : rejoindre le contact puis enquêter sur les anomalies. Dialogue proposé : Coco : « Je t'avais dit que c'était local. J'ai jamais dit que c'était normal. »
Checkpoint : rencontre terminée et indice enregistré.

## 2 — Monts d'Or
Enquête autour du fort fictif du Mont Toux, avec détour par Couzon et une séquence d'escalade. Découverte d'une expérience botanique fictive et de son lien avec les zombies. Prévoir une voie d'approche alternative si le joueur n'aime pas l'escalade. Les lieux militaires et procédures sont fictifs. Checkpoint après chaque étape de 2–3 minutes.

## 3 — Lyon parallèle
Transition scénarisée vers une variante étrange de Lyon, liée à la plante. Réutiliser les lieux reconnaissables, modifier lumière, ambiance sonore et quelques repères. Le joueur collecte des indices pour revenir et comprendre que le remède est possible. Éviter de dupliquer toute la carte en mémoire ; tester une zone limitée et restaurer l'état normal au retour. Aucun effet persistant hors mission sans choix explicite.

## 4 — Opération Mont-Blanc
Un échantillon de vaccin fictif doit être récupéré dans les Alpes. Une opératrice radio militaire compétente, à l'humour sec, guide le joueur avec une reconnaissance aérienne ou un drone narratif. Dialogue proposé : « Le vaccin est intact. Ton sens de l'orientation, en revanche, reste à confirmer. »
Séquences : arrivée à Chamonix, accès au point de récupération, récupération, poursuite scénarisée, extraction. Proposer des itinéraires alternatifs selon les véhicules et capacités disponibles : ski, motoneige, wingsuit. Aucun trajet obligatoire ne doit dépendre d'un équipement non débloqué. Checkpoints tous les 2–3 minutes environ, reprise sans refaire toute la mission. La radio donne des indications utiles et réagit aux échecs sans spammer.

## 5 — Retour et déploiement
Rapporter l'échantillon au fort ; validation fictive du remède et déploiement narratif. Montrer les conséquences sur Lyon. Respecter la progression individuelle : les joueurs ayant terminé peuvent aider les autres ; ne pas supprimer globalement les zombies pour les joueurs non concernés. Prévoir récompenses cosmétiques et reconnaissance de la contribution coopérative, sans imposer de rang précis avant validation.

## Contrat technique pour Claude
- Auditer la branche courante et les systèmes existants avant toute modification.
- Découper en PR indépendantes : orchestration/états, Coco et anomalies, Monts d'Or et Lyon parallèle, Mont-Blanc, final et coop.
- États de mission persistants, objectifs lisibles, GPS, dialogues sous-titrés, reprise après déconnexion, transitions réversibles et nettoyage des entités temporaires.
- Réutiliser les mécaniques de vol, glisse, véhicules, PNJ et navigation existantes ; ne pas bloquer le chantier carte.
- Prévoir un mode test permettant de rejouer chaque acte sans modifier la progression normale.
- Critères : parcours complet solo, alternatives praticables, checkpoints testés après échec/déconnexion, coop avec progressions différentes, aucune régression du mode libre ni du chargement de carte.
- Choix encore ouverts : nom de l'opératrice, dialogues définitifs, emplacement précis des objectifs, durée totale, récompenses et équilibrage. Les proposer à Polo avant de figer le contenu.

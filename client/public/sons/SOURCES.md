# Sons enregistrés

Tous en Creative Commons 0 (domaine public), pris sur freesound.org.

| Fichier | Source | Auteur | Extrait |
| --- | --- | --- | --- |
| `motoneige-ralenti.mp3` | « Skidoo Skandik engine » — freesound.org/people/SoundsLikeYukon/sounds/726286/ | SoundsLikeYukon | 9,0 → 14,2 s, bouclé (fondu de 0,6 s) |
| `motoneige-regime.mp3` | « snowmobile start, idle, pull away… » — freesound.org/people/kyles/sounds/450949/ | kyles | 14,6 → 19,6 s, bouclé (fondu de 0,6 s) |

Chaque fichier = 0,25 s de fin de boucle + la boucle + 0,25 s de début : on lit
de 0,3 s à 0,3 s + durée (5,2 s / 5,0 s), le remplissage du MP3 ne compte pas.

## Moteur des voitures

`voiture-0.wav`, `voiture-1.wav`, `voiture-2.wav` : boucles sans couture de bas,
moyen et haut régime (fondamentales mesurées 43,6 / 65,7 / 76,4 Hz), tirées de
« racing car engine sound loops » (loop_0, loop_2, loop_5) —
opengameart.org/content/racing-car-engine-sound-loops, CC0. Fichiers d'origine
(WAV 16 bits mono 44,1 kHz : un MP3 ajouterait un blanc à la boucle).
audio.js les fond selon le régime et les accorde par `playbackRate` (`AUTO_F`).

## Moteur de l'hypersportive

Fabriqués par `tools/sons/hyper.py` (hauteur aplatie, boucles recousues de ~6 s,
0,25 s de marge aux deux bouts), tous CC0, freesound.org :

| Fichier | Source | Auteur |
| --- | --- | --- |
| `hyper-ralenti.mp3` (54 Hz) | « Supercar rev » — freesound.org/people/richwise/sounds/478756/ | richwise |
| `hyper-mi.mp3` (110 Hz), `hyper-demarrage.mp3` | « V12 Engine - Short Rev » — freesound.org/people/Janosch-JR/sounds/484191/ | Janosch-JR |
| `hyper-gaz.mp3` (250 Hz) | « Acceleration of a Sports Car Engine like Ferrari or Lamborghini or Porsche » — freesound.org/people/florianreichelt/sounds/457560/ | florianreichelt |

## Rafale et masque du pilote

Fabriqués par `tools/sons/rafale.py`, tous CC0, freesound.org :

| Fichier | Source | Auteur |
| --- | --- | --- |
| `rafale-bord.mp3` | « Jet Fighter Views (Cockpit, Outside)… » — freesound.org/people/qubodup/sounds/162445/ (F/A-18F, US Navy) | qubodup |
| `rafale-ralenti.mp3`, `rafale-demarre.mp3` | « F16 fighter jet start up » — freesound.org/people/ikbenraar/sounds/322178/ | ikbenraar |
| `rafale-plein.mp3` | « Idle F-22 Jet Plane » — freesound.org/people/qubodup/sounds/187734/ | qubodup |
| `rafale-allume.mp3`, `rafale-pc-tenu.mp3` (timbre égalisé, boucle retissée) | « Eurofighter afterburner woomph » — freesound.org/people/surrey_film/sounds/162242/ | surrey_film |
| `masque-inspire-0/1/2.mp3`, `masque-expire-0/1/2.mp3` | « Mask breathing 2 » — freesound.org/people/Diramus/sounds/426298/ | Diramus |

## Moteur des Formule 1

Fabriqués par `tools/sons/f1.py` (hauteur aplatie, boucles recousues), tous en Creative Commons 0, licence lue sur la page le 28/12/2026.

| Fichier | Son d'origine | Auteur |
| --- | --- | --- |
| `f1-gaz.mp3` (700 Hz) | « MSchFerr.aif » : V10 de 2003 dans la ligne opposée de Suzuka — freesound.org/s/14830/ | (voir la page) |
| `f1-mi.mp3` (500 Hz), `f1-ralenti.mp3`, `f1-v8-gaz.mp3` (570 Hz) | « F-1raceCar-IdleAndRaceStartDemo.wav » : V8 de 2012, départ arrêté — freesound.org/s/181187/ | (voir la page) |

`musique-*.mp3`, `piece-*.mp3`, `cliquet.mp3` (28/12/2026) : musiciens de rue et statue vivante. Partitions
originales écrites pour le jeu, instruments entièrement synthétisés par `tools/sons/musiciens.py` (graine fixe).
Aucun enregistrement, aucune mélodie existante.

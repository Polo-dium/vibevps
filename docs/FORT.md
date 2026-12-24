# Le fort des Gones (Mont Thou) : mode d'emploi pour écrire l'histoire

Base souterraine **entièrement inventée**, dans les Monts d'Or du jeu (`?ville=montsdor`). Aucune disposition,
installation ni procédure réelle. Prologue jouable : « Le visiteur ». La suite s'écrit avec ce qui suit.

## Les lieux
`client/src/world/fort/plan.js` est la seule source : `SALLES` (volumes creux), `PORTES`, `LIEUX` (repères nommés
`[x, y, z, cap]` où poser un personnage, un objet, une scène), `PERCES` (où le relief n'est pas dessiné).

Portail → poste de garde → monte-charge → grande galerie → place du Gros Caillou ; au nord la salle de
commandement ; au sud le hangar, puis la piste souterraine ; à l'est laboratoire, infirmerie, mess, chambrée, silo ;
au centre l'ascenseur de verre, jusqu'à la boule radar.

## Ce que l'histoire peut commander : `ctx.fort`
| Appel | Effet |
|---|---|
| `badge = 0..n` | niveau du joueur : une porte s'ouvre si `badge >= PORTES[x].badge` |
| `portes.<nom>.ouvrir()` / `.fermer()` / `.libre()` | force une porte, ou rend la main |
| `appeler('monte' \| 'verre', y)` | envoie un ascenseur (`YA`, `YB`, `YR` de plan.js) |
| `lumiere('commande', [r, g, b])` / `lumiere('commande', null)` | éclairage d'une salle (1 = normal, 0 = noir) |
| `alarme(true, { sirene })` / `alarme(false)` | lumière rouge, gyrophares, sirène |
| `ecran.titre`, `ecran.lignes`, `echos` | mur-écran ; un écho = `[x, z, nom, couleur]` en coordonnées du monde |
| `aller('hangar')` | place le joueur à un repère |
| `sur(événement, f)` | `salle`, `parler`, `refus`, `ascenseur`, `porte`, `caillou`, `alarme`, `longue-vue`, `piece`, `histoire` |
| `rafale` | l'avion du hangar (`auVol()`, `ramener()`) |

## Les gens : `ctx.fort.gens`
`jouer('scene')` enchaîne des répliques écrites (voix, lèvres, mine, sous-titre), `causer('zita')` ouvre la causette
libre, `signaler('zita', '❗')` met un signe au-dessus d'une tête. Répliques : `shared/fort-textes.js`, français et
anglais ; pousser ce fichier sur la branche du fort relance l'action « Voix du fort des Gones » → branche `voix-fort`,
à recopier dans `client/public/voix/fort/` sans les `ref_*`. `tools/test-fort-histoire.mjs` échoue si une réplique
a changé sans sa voix. Nouveau personnage : `GENS`, `SALUTS`, `POSTES` (gens.js) et `DU_FORT` (server/src/npcTalk.js).

## Écrire l'acte I
1. Les répliques dans `SCENES`.
2. Les étapes dans `histoire.js` : `S.etape` au-delà de `FINI`, ce que chacun répond (`DIT`), l'encart (`encart`).
3. `S` est gardé sur l'appareil (`lyon_fort`). Une récompense qui compte devra passer par le serveur, comme `quests.js`.
4. Règles de la vision : projectiles et intercepteurs dans la mission seulement, jamais dans le jeu libre ; interactions
   d'arcade, sans procédure réaliste ; on protège les habitants et l'on soigne.

## Vérifier
`node --test tools/test-fort*.mjs` ; `node tools/banc-fort.mjs --quoi=pied,auto,vol` joue le prologue à pied, descend
en voiture et décolle ; `ctx.fort.histoire.recommencer()` remet à zéro.

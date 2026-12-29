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
| `rouge` | l’alerte rouge quand on tire sur la garde (`alerte.js`) : ne part jamais pendant une scène ou une mission ; `rouge.actif`, `rouge.finir()` |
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

## Acte I : « Le dernier rempart » (écrit le 25/12/2026)
Le général (`S.r` 0 → 1) → le portail, trois vagues, neuf habitants à couvrir (1 → 2) → la boule, trois salves au-dessus
de Lyon (2 → 3) → le général, puis rejouable au pupitre. Code : `rempart.js` (mission), `interception.js` (ciel),
`rempartRegles.js` (vagues, chemins, heures, trajectoires : pur). Ce que l'histoire a posé pour la suite :
- les marcheurs sont des MALADES : on les endort avec les fléchettes du docteur, ceux qu'ils touchent sont soignés ;
- le COUVRE-FEU, faction inventée, croit Lyon perdue et veut « l'éteindre » ; on n'en connaît qu'une voix (`inconnue`) ;
- la CLOCHE, bouclier inventé de Lyon ; Octave sait d'où vient le signal qui appelle les marcheurs.

## Acte II : « La fleur qui chante » (écrit le 28/12/2026)
D'après l'acte 1 de `docs/CAMPAGNE-COCO-VACCIN.md` (« Coco et les anomalies »), fondu dans cette histoire. Après le mot
du général de l'acte I : `S.c` 0 → 1 (briefing, Coco sur le mur-écran) → deux échos à écouter dans les Monts d'Or, dans
l'ordre qu'on veut, en Rafale, en voiture ou à pied (`S.cE`, 1 | 2) → 2 : le Bloc debout de Couzon, Zéphyrin (`S.cZ`), trois
airs à rejouer → 3 : le pétale au laboratoire → 4 ; `S.cVu` = le mot de la fin. Points de reprise : chacune de ces valeurs.
Code : `fleur.js` (mission), `zephyrin.js` (les gens du bivouac, le feu), `fleurRegles.js` (PUR), la fleur elle-même dans
`world/bivouac.js` (`ctx.bivouacCouzon`). Ce que l'histoire a posé pour la suite :
- l'appel du Couvre-Feu est caché dans `coco.png`, l'image que toutes les machines ont ; Coco le trouve « très mal élevé » ;
- la fleur le couvre : autour d'elle, les marcheurs s'arrêtent ; un pétale en calme un, une nuit ;
- Lucette, marcheuse, est revenue quelques secondes : ON PEUT LES RAMENER ;
- la fleur « n'a poussé nulle part » : elle vient d'un AUTRE LYON, qu'on atteindra en traversant l'image (acte III) ;
- Zéphyrin tient la graine de « la vieille de la forêt aux champignons » ; Coco et lui ne sont pas d'accord sur l'année.

## Écrire l'acte III
1. Les répliques dans `SCENES`, puis les voix (action « Voix du fort des Gones » : y mettre le nom de la branche).
2. Un module comme `rempart.js` : `parler(id)` (vrai s'il a répondu), `signes()`, `encart()`, branché dans `histoire.js`.
3. `S` est gardé sur l'appareil (`lyon_fort`) ; une récompense passe par le serveur (`finirUneFois`, quests.js).
4. Outils prêts : `state.phaseImposee` (l'heure du ciel, pour ce joueur seul), `state.tirAppui` (TIR, clic et gâchette
   vont à la mission), `ctx.repriseMission` (où l'on se relève), `ctx.morsure`, `ctx.degainer`, `ctx.kick`.
5. Règles de la vision : projectiles et intercepteurs dans la mission seulement, jamais dans le jeu libre ; interactions
   d'arcade, sans procédure réaliste ; on protège les habitants et l'on soigne.

## Vérifier
`node --test tools/test-fort*.mjs tools/test-rempart.mjs tools/test-fleur.mjs` ; `node tools/banc-rempart.mjs [--de=portail|boule]` joue l'acte I ; `node tools/banc-fleur.mjs --de=debut|vol|bloc|labo` joue l'acte II ; `node tools/banc-fort.mjs --quoi=pied,auto,vol` joue le prologue à pied, descend
en voiture et décolle ; `ctx.fort.histoire.recommencer()` remet à zéro.

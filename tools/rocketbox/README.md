# Avatars Rocketbox → GLB

Avatars réalistes des passants et des PNJ (`client/src/world/avatars.js`),
tirés de la [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox)
(licence MIT, voir `client/public/avatars/LICENSE-rocketbox.md`).

1. `ROOT=$(pwd) bash tools/rocketbox/download.sh` : FBX + textures 512 px
   (PNG) dans `client/public/_pv/rb/<Nom>/` (+ animations dans `anim/`, voir
   les `curl` du README d'origine : `*_idle_neutral_01`, `*_walk_neutral_01`,
   `*_gestic_talk_neutral_01`, `*_sit_table_idle_neutral_01` → `sit`,
   `*_run_neutral_01` → `run`, `*_crouch_idle` → `crouch` ; fichiers nommés
   `anim/m_idle.fbx`, `anim/f_run.fbx`…). Dossier de
   travail : ne pas versionner. Liste des fichiers du dépôt sans tout télécharger :
   `git clone --depth 1 --filter=blob:none --no-checkout` puis `git ls-tree -r HEAD`.
2. Copier `_pv.js` dans `client/src/` (le temps de la conversion) et lancer
   `npm run dev`.
3. `node tools/rocketbox/convert.cjs ANIM_Female_Adult_01,ANIM_Male_Adult_01,Female_Adult_01,…`
   (Playwright ; three du projet : FBXLoader → soudure des sommets, un groupe
   par matériau, matériaux standard, textures JPEG/PNG → GLTFExporter).
   `ANIM_<Nom>` écrit `anim_f.glb` / `anim_m.glb` : squelette seul + clips
   `idle`, `walk` (sur place), `talk`, 15 images/s, rotations + position du
   bassin seulement.
4. Retirer `client/src/_pv.js` et `client/public/_pv/`.

## Vie des rues (21/12/2026)

`node tools/rocketbox/convert.cjs VIE_Female_Adult_01,VIE_Male_Adult_01` écrit
`vie_f.glb` / `vie_m.glb` (~1,3 Mo chacun, chargés à la demande) : clips
`talk2`, `listen`, `listen2`, `laugh`, `phone`, `sms`, `look`, `wait`,
`stroll` (sur place), `photo`, `wave`, 10 images/s. Fichiers d'origine à poser
dans `client/public/_pv/rb/anim/` sous `f_<clip>.fbx` / `m_<clip>.fbx` :
`gestic_talk_relaxed_01`, `gestic_listen_neutral_01`, `gestic_listen_accept_01`,
`gestic_laugh_low`, `cell_phone_talk_01`, `cell_phone_textmessage`,
`idle_look_around_01`, `idle_waiting_01`, `walk_stroll_01`, `take_picture`,
`wave_01` (dossiers `all_animations_max_motextr_static`, `_xy` ou `_xyz` du
dépôt selon le clip). La bibliothèque compte 282 animations et 232 avatars :
liste par `git ls-tree` (voir plus haut). La conversion ouvre `/labo.html`
(page légère) et non le jeu.

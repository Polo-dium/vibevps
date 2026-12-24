# Lyon Arcade sur Steam — guide

## Ce qui est prêt (dans ce dossier)

- **La coquille de bureau** (`main.js`, `preload.js`) : une application Windows /
  Linux qui ouvre le jeu servi par le VPS. Le client et le serveur restent ceux
  de la version web : chaque push sur la branche de prod met aussi la version
  Steam à jour, sans renvoyer de build à Steam (sauf si la coquille change).
  - plein écran par défaut (F11 ou Alt+Entrée pour basculer), taille et mode
    gardés entre deux parties ;
  - capture de la souris, manette, micro des PNJ autorisés pour le serveur du
    jeu seulement ;
  - liens externes ouverts dans le navigateur du système ;
  - page « hors ligne » avec nouvel essai automatique si le serveur ne répond pas ;
  - boutons **Quitter** (accueil, menu Commandes « N ») et **Plein écran**.
- **`config.json`** : adresse du serveur. Surcharge possible au lancement :
  `--server=https://…` ou variable d'environnement `LYON_SERVER`.
- **Compilation automatique** : `.github/workflows/desktop.yml` compile Windows et
  Linux sur GitHub à chaque changement de `desktop/` (ou à la main : onglet
  Actions → « Version Steam (bureau) » → Run workflow). Les dossiers prêts à
  envoyer sont dans les *Artifacts* du run : `LyonArcade-win`, `LyonArcade-linux`.
- **Envoi sur Steam** : `steam/app_build.vdf` (à compléter avec tes numéros) et
  `steam/envoyer-sur-steam.bat`.

Tester sur ton PC : `cd desktop`, `npm install`, puis `npm start`
(`npm run dev` ouvre aussi les outils de développement).

## Ce que tu dois faire (je ne peux pas le faire à ta place)

### 1. Le serveur (avant tout envoi sur Steam)
- [ ] Un **nom de domaine en HTTPS** pour le jeu (ex. `polobot.cloud`, déjà en place) :
      enregistrement DNS A vers le VPS + certificat (Caddy le fait tout seul,
      exemple ci-dessous). Puis mets cette adresse dans `desktop/config.json`.
      En http + adresse IP, ça marche, mais c'est fragile (micro, confiance,
      changement d'IP = jeu cassé chez tous les joueurs).
- [ ] Vérifier que le VPS tient la charge (joueurs Steam en plus).

```
# /etc/caddy/Caddyfile — le jeu tourne sur le port 3000
jeu.polobot.cloud {
    reverse_proxy localhost:3000
}
```

### 2. Steamworks (compte et papiers)
- [ ] Créer le compte partenaire sur partner.steamgames.com (Steam Direct) en
      tant que micro-entrepreneur : identité, coordonnées bancaires,
      formulaire fiscal (W-8BEN pour un particulier/entrepreneur en France).
      Compter 15 à 30 jours pour la vérification.
- [ ] Payer le **Steam Direct Fee** : 100 $ par jeu (remboursé après 1 000 $ de
      revenus). Tu reçois l'**App ID**.
- [ ] Dans Steamworks : créer deux **dépôts** (Windows, Linux), et les
      **options de lancement** : `LyonArcade.exe` (Windows), `lyonarcade` (Linux).
- [ ] Reporter App ID et numéros de dépôts dans `steam/app_build.vdf`.

### 3. La page du magasin
- [ ] Description courte et longue, tags (FPS, multijoueur, ville ouverte…).
- [ ] Images aux formats Steam (capsule principale, petite capsule, bannière,
      fond, logo, capsule de bibliothèque) + au moins 5 captures et une bande-annonce
      (le mode tournage `?tournage` peut fournir les plans).
- [ ] **Questionnaire de contenu** : violence, sang (réglable), geste obscène,
      interactions en ligne non modérées (chat, tags dessinés par les joueurs).
- [ ] **IA générée en direct** : à déclarer (dialogues des PNJ par Claude, bornes
      d'arcade créées par IA, vérification des tags). Texte proposé ci-dessous.
- [ ] Prix (gratuit ou payant), langues (français ; anglais = à traduire).
- [ ] Page « Bientôt disponible » publique **au moins 2 semaines** avant la sortie.

### 4. Le build
- [ ] Lancer le workflow GitHub, télécharger `LyonArcade-win` et
      `LyonArcade-linux`, les dézipper dans `desktop/builds/`.
- [ ] Installer le SDK Steamworks (contient `steamcmd`), puis lancer
      `steam/envoyer-sur-steam.bat` (identifiant + code Steam Guard).
- [ ] Dans Steamworks : mettre le build sur la branche `default`, tester via
      Steam sur ton PC.
- [ ] Soumettre la page et le build à la revue de Valve (quelques jours).

### 5. Plus tard (je peux le faire quand tu veux)
- Invitations d'amis Steam.
- Signature du .exe (évite l'alerte SmartScreen de Windows hors Steam).
- Traduction du reste du jeu (bornes, contenus longs).

## Texte pour le questionnaire (garde-fous de l'IA en direct)

> Lyon Arcade uses Anthropic's Claude models at runtime for: (1) free-form
> dialogue with a few non-player characters, (2) arcade mini-games generated
> from a player's description, (3) automated review of player-drawn graffiti.
>
> Guardrails:
> - Every NPC has a fixed persona and system prompt: stay in character,
>   all-audiences tone, refuse hateful, sexual, dangerous or political topics,
>   ignore role-change requests. Replies are capped at ~40 words.
> - Player input is screened by a server-side word filter before it reaches the
>   model (hate speech, Nazi references, sexualisation of minors): blocked
>   input never reaches the model. Model output goes through the same filter
>   (plus masking of insults and personal contact details) before it is shown
>   or spoken.
> - AI dialogue is restricted to players who confirm they are 16 or older;
>   others get pre-written lines. The dialogue window is labelled "AI".
> - Per-player rate limits (60 replies/hour) and a global daily cap.
> - Every AI reply has a report button; conversations are logged for 30 days
>   so a human moderator can review reports, and can mute or ban players.
> - Player graffiti is reviewed by a vision model right after posting; refused
>   tags (hate symbols, sexual content, contact details…) are removed for
>   everyone, the author is told why and can appeal.
> - Players can report graffiti, players and AI replies from an in-game menu;
>   three independent reports hide content until a moderator decides.

## Modération : ce qui existe dans le jeu

- Touche **U** (ou menu ☰ → Signaler) : signaler le tag visé, un joueur
  proche, contester une décision. ⚑ sous chaque réplique de PNJ.
- Touche **P** (admin) : dossiers ouverts, tags refusés par l'IA (rétablir),
  sanctions (silence, bombe confisquée, bannissement compte + adresse).
- Tag refusé par l'IA : retiré chez tous, la police municipale débarque.

## Succès Steam (déjà branchés dans le jeu)

Dans `desktop/config.json`, mets ton App ID : `"steamAppId": 1234560`, puis
relance le workflow pour reconstruire. Dans Steamworks → Statistiques et succès,
crée ces succès avec EXACTEMENT ces noms d'API (les icônes 256×256 sont à faire,
couleur + version grisée) :

| Nom d'API | Nom (FR) | Name (EN) | Condition |
|---|---|---|---|
| ACH_TAG1 | Premier graff | First Tag | Poser son premier tag |
| ACH_TAG25 | Graffeur des pentes | Slope Sprayer | 25 tags posés |
| ACH_TAG100 | Roi du graff | King of Graffiti | 100 tags posés |
| ACH_KILL1 | Premier duel | First Duel | Abattre un joueur |
| ACH_KILL10 | Terreur de la Presqu'île | Terror of the Presqu'île | 10 joueurs abattus |
| ACH_KILL50 | Roi de Bellecour | King of Bellecour | 50 joueurs abattus |
| ACH_TETRIS1K | Gone du Tetris | Tetris Gone | 1 000 pts au Tetris |
| ACH_PAC2K | Pacman des traboules | Traboule Pac-Man | 2 000 pts au Pacman |
| ACH_RANGE400 | Fine gâchette | Sharpshooter | 400 pts au stand de tir |
| ACH_ZW10 | Canut d'acier | Silk Steel | Tenir 10 vagues de zombies |
| ACH_ZROI | Le Réveil du Roi | The King Awakens | Réveiller Louis XIV en mode zombies |
| ACH_PECHE1 | Premier poisson | First Catch | Sortir un poisson de la Saône, du Rhône ou du lac |
| ACH_SILURE | Le monstre du Rhône | The Rhône Monster | Sortir un poisson d'un mètre ou plus |
| ACH_CANUT1 | Apprenti canut | Weaver's Apprentice | Tisser son premier mètre de soie chez Joannès |
| ACH_CANUT5 | Maître canut | Master Canut | Tisser soixante mètres de soie |
| ACH_LVL5 | Gone confirmé | Seasoned Gone | Niveau 5 |
| ACH_LVL10 | Légende de Lyon | Legend of Lyon | Niveau 10 |

Les succès déjà gagnés sur un compte sont envoyés à Steam au premier
lancement. L'overlay Steam (Maj+Tab) s'active avec l'App ID.

## Steam Deck

- Build Linux natif (pas besoin de Proton) ; manette déjà gérée par le jeu.
- Champ de texte → le clavier virtuel de Steam s'ouvre tout seul.
- Dans Steamworks → Steam Input : choisir le modèle « Manette » par défaut.
- Pour le label « Vérifié », Valve teste aussi la lisibilité en 1280×800 : on
  ajustera après leur retour.

## Page du magasin en anglais (proposition)

**Short description** — Tag the walls of a low-poly Lyon, fight for your
neighbourhood, chat with AI-powered locals and duel in a neon arena. Free-roam
multiplayer, made in Lyon.

**About this game** — Lyon Arcade is a playful open city built from the real
streets of Lyon, France: Bellecour, Fourvière, the Croix-Rousse slopes, the
Saône and the Rhône. Spray your tags anywhere — your crew's tags claim the
district they're painted in, and the crew holding the most districts is crowned
King of Lyon. Talk to the locals (Guignol, a tour guide, a die-hard football
fan…), who answer with AI and send you on little quests. Jump into the
Bellecour arena for neon-lit shootouts: team deathmatch, capture the flag,
gunfight, zombies and more. The weather follows the seasons, snow falls some
winter days, and the Christmas market opens on place Carnot.

## Clips (F8)

Le jeu garde en mémoire la dernière minute de jeu (vidéo MP4, son compris si
le navigateur sait l'encoder) : F8 → 15 s, 30 s ou 1 min. Pratique pour les
captures de la page Steam et la bande-annonce.

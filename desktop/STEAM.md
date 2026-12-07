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
- Succès Steam (les trophées du jeu existent déjà : on les relie à Steam).
- Overlay Steam (Maj+Tab) et invitations d'amis Steam.
- Signature du .exe (évite l'alerte SmartScreen de Windows hors Steam).
- Traduction anglaise.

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

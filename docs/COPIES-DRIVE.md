# Copies de la base sur ton Drive

Chaque jour, le serveur fait une copie de la base des joueurs. Une fois relié à ton Drive, il y envoie aussi cette copie,
chiffrée. Une dizaine de minutes, une seule fois, depuis un ordinateur.

## 1. Côté Google (console.cloud.google.com)

1. Prends le projet qui sert déjà à la connexion Google du jeu.
2. **API et services → Bibliothèque** : cherche « Google Drive API », **Activer**.
3. **Écran de consentement → Audience** : l'état doit être **En production**. En mode « Test », Google coupe l'accès au bout d'une semaine.
4. **Identifiants → Créer → ID client OAuth → Application de bureau**. Nom : « Copies Vibe Lyon ». Garde la fenêtre ouverte.

Le droit demandé (`drive.file`) ne montre à l'outil que les fichiers qu'il crée lui-même, pas le reste de ton Drive.

## 2. Côté serveur

Dans le dossier du jeu, avec le compte qui fait tourner le jeu :

```bash
node tools/copies-drive.mjs relier
```

Il demande l'ID et le code secret du client, donne un lien à ouvrir, puis montre ta **phrase de secours**.

- Le code secret et la phrase se tapent **dans ce terminal**, jamais dans une conversation.
- La phrase est montrée une seule fois. Range-la dans ton gestionnaire de mots de passe. **Sans elle, les copies du Drive sont perdues.** Le serveur ne la garde pas : il sait fermer les copies, pas les rouvrir.
- À la fin, une première copie est envoyée, retéléchargée et rouverte. Si une étape échoue, rien n'est changé.

## Ensuite

| | |
|---|---|
| Où on en est | `node tools/copies-drive.mjs etat` |
| Copies présentes sur le Drive | `node tools/copies-drive.mjs liste` |
| Reprendre une copie | `node tools/copies-drive.mjs recuperer base-….db.gz`, puis, jeu arrêté, `node tools/restaurer-base.mjs base-….db.gz` |
| Serveur perdu | Télécharge un fichier `.coffre` depuis ton Drive, récupère le jeu sur une autre machine (`npm install`), puis `node tools/copies-drive.mjs ouvrir fichier.coffre` |
| Tout arrêter | `node tools/copies-drive.mjs couper` |

Le Drive garde 14 jours, puis une copie par semaine pendant 8 semaines ; les plus vieilles sont supprimées par l'outil.
Si plus rien n'arrive pendant trois jours, un message t'attend en entrant dans le jeu (compte administrateur).

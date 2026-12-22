# AGENTS.md — à lire en premier (Codex, ChatGPT, Claude, tout contributeur)

- **Où va le projet** : [`docs/VISION-VIBE-LYON.md`](docs/VISION-VIBE-LYON.md) — LE document
  unique vision + feuille de route. N'en créez pas un second : modifiez celui-ci par PR.
  Une case n'est cochée qu'après validation par Polo ; ce qui est livré mais pas encore
  validé se note « livré, à valider ».
- **Comment le code est fait** : [`CLAUDE.md`](CLAUDE.md) — déploiement, architecture, règles,
  bancs de mesure. À relire avant toute modification et à compléter après.
- Code, commentaires et interface en français.
- La branche `claude/3d-arcade-map-vps-5v3opg` est la PRODUCTION (le VPS la suit chaque
  minute) : ouvrir une PR vers elle, ne la fusionner qu'avec l'accord de Polo.
- Avant une PR : `node --test tools/test-*.mjs` et `npm run build`.

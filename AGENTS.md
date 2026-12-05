# Consignes pour un assistant de code

Lire d'abord [HANDOFF.md](HANDOFF.md) : architecture, données, déploiement et historique.

- Le site est une page unique sans framework ni build : `public/index.html`. Ne pas introduire de framework ni d'étape de compilation sans demande explicite.
- Le serveur est un Worker Cloudflare : `src/worker.js`, configuré par `wrangler.jsonc`. Les données sont dans le KV `JOURNAL` (clés `state`, `backup/AAAA-MM-JJ`, `poster/<id>`).
- Toute écriture doit exiger l'en-tête `x-edit-key` égal au secret `EDIT_KEY`. Ne jamais l'affaiblir.
- Ne jamais écrire de code qui efface ou remplace `state` sans sauvegarde préalable.
- Tester en local : `npm install`, `cp .dev.vars.example .dev.vars`, `npx wrangler dev`.
- Langue de l'interface et des commentaires : français.

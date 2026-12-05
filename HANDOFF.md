# Passation du projet Hors-champ (Journal de films)

Ce document permet à une personne qui découvre le projet, ou à un assistant comme ChatGPT, de le reprendre sans autre contexte. Il décrit ce qu'est le site, comment il est construit, où sont les données, comment le déployer sur Cloudflare et pourquoi certaines décisions ont été prises.

## 1. En bref

- **Hors-champ** est un journal personnel de films et de séries : chaque titre vu, noté par une couleur, daté, avec des statistiques sur les habitudes de visionnage et une liste « À voir ».
- Volume au 5 décembre 2026 : 1 211 titres vus, 493 titres à voir, environ 450 Ko de JSON.
- Le site est **une seule page HTML** (`public/index.html`), en HTML/CSS/JavaScript sans framework et sans étape de compilation.
- Le serveur se limite à deux routes : `/api/films` (le journal) et `/api/poster/:id` (affiches envoyées à la main).
- Historique : hébergé sur Netlify jusqu'en décembre 2026 (https://journal-de-films.netlify.app), migré vers **Cloudflare Workers** avec ce dépôt.

## 2. Arborescence

```
public/index.html                 toute l'application (interface, graphiques, recherche, Wikidata)
src/worker.js                     Worker Cloudflare : sert public/ et l'API
wrangler.jsonc                    configuration Cloudflare (nom, KV, fichiers statiques)
scripts/migrer-depuis-netlify.mjs copie unique des données Netlify vers Cloudflare
.dev.vars.example                 modèle du code de modification pour le développement local
netlify/, netlify.toml            ancienne version Netlify, à supprimer une fois la migration validée
AGENTS.md                         consignes courtes pour un assistant de code (ChatGPT/Codex)
```

## 3. Architecture

### Interface (`public/index.html`)

- Pages par ancre dans l'URL : `#/` accueil (mur d'affiches, chiffres clés), `#/journal` (carnet par mois ou affiches), `#/a-voir` (grille), `#/stats` (tous les graphiques).
- Recherche globale en haut (Tout, Vus, À voir, Personnes), raccourci clavier `/`. Sur mobile, barre d'onglets en bas.
- Thème clair par défaut, sombre en option.
- Données de secours intégrées dans la page (`<script id="base-data" type="application/json">`), utilisées si le serveur ne répond pas.
- Copie locale dans le navigateur (IndexedDB, sinon localStorage) pour ne rien perdre hors connexion. Clés locales : `hc.key` (code de modification mémorisé), `hc.theme`, `hc.view`, `pa` (cache des affiches trouvées automatiquement).
- Affiches : cherchées automatiquement sur Wikipédia, ou envoyées à la main (stockées côté serveur).
- Bouton « Compléter les fiches » : interroge Wikidata depuis le navigateur pour remplir réalisateurs, acteurs, pays, sous-genres et thèmes. Les fiches restent modifiables à la main.

### Serveur (`src/worker.js`)

| Route | Méthode | Rôle | Code requis |
|---|---|---|---|
| `/api/films` | GET | renvoie le journal complet (404 `{empty:true}` s'il n'existe pas encore) | non |
| `/api/films` | POST | vérifie le code de modification, n'écrit rien (204 ou 401) | oui |
| `/api/films` | PUT | remplace le journal `{films, watchlist}` et écrit une sauvegarde du jour | oui |
| `/api/poster/:id` | GET | renvoie l'image JPEG | non |
| `/api/poster/:id` | PUT / DELETE | envoie (2 Mo max) ou supprime une affiche | oui |

Le code de modification passe dans l'en-tête `x-edit-key`. **Sans le secret `EDIT_KEY` sur Cloudflare, toute écriture est refusée.** La lecture est publique.

### Données (Cloudflare KV, binding `JOURNAL`)

| Clé | Contenu |
|---|---|
| `state` | le journal complet `{ savedAt, films: [...], watchlist: [...], imports: [...] }` |
| `backup/AAAA-MM-JJ` | copie du journal, une par jour, effacée après 90 jours |
| `poster/<id>` | image JPEG d'une affiche envoyée à la main |

Champs d'un titre dans `films` (noms courts pour garder le JSON léger) :

| Champ | Sens |
|---|---|
| `id` | identifiant unique |
| `t` | titre |
| `ty` | type (`Film`, `Série`, `Documentaire`, `Court-métrage`) |
| `ry` / `dec` | année de sortie / décennie |
| `y`, `m`, `d` | date de visionnage (année, mois, jour ; `m` absent = vu sans date) |
| `r` | note en couleur : violet (très bon, à revoir), vert (bon), bleu (correct), orange (bof), rouge (pas aimé), absent = non noté |
| `g` / `sg` | genre / sous-genres et thèmes |
| `dir`, `cast`, `co` | réalisateurs, acteurs, pays de production |
| `wd` | identifiant Wikidata associé |
| `c` | commentaire |
| `pc` / `pu` / `pnone` | affiche envoyée (`/api/poster/<id>`), affiche par URL, pas d'affiche |
| `ts` | horodatage d'ajout |

`watchlist` contient les titres à voir avec les mêmes champs principaux. `imports` garde la trace des imports ponctuels déjà appliqués (`letterboxd-2026-11-16`, `wikidata-reset-2026-12-04`).

Limites à connaître : KV est « cohérent à terme ». Après un enregistrement, un autre appareil peut voir l'ancienne version pendant une minute environ. Pour un journal tenu par une seule personne, c'est sans conséquence. L'offre gratuite autorise 1 000 écritures par jour ; chaque enregistrement en consomme deux.

## 4. Déploiement sur Cloudflare

### Mise en place (une seule fois)

1. **Compte Cloudflare** : créer le compte, puis inviter l'autre personne comme membre (Manage Account > Members) plutôt que de partager un mot de passe.
2. **Relier le dépôt** : Workers & Pages > Create > Import a repository > choisir `journal-de-films`. Garder la commande de déploiement par défaut (`npx wrangler deploy`), sans commande de build. Le compte GitHub qui autorise Cloudflare doit avoir accès au dépôt.
3. **Premier déploiement** : Cloudflare crée tout seul l'espace KV `JOURNAL` (il n'a pas d'id dans `wrangler.jsonc`, c'est voulu). Le site répond sur `https://journal-de-films.<sous-domaine>.workers.dev`.
4. **Code de modification** : Worker > Settings > Variables and secrets > ajouter `EDIT_KEY` de type *Secret*. Reprendre le même code que sur Netlify pour que les appareils qui l'ont mémorisé continuent de fonctionner, ou en choisir un nouveau.
5. **Copier les données** depuis Netlify (Node 18 ou plus) :
   ```
   npm install
   EDIT_KEY="le-code" NOUVEAU="https://journal-de-films.<sous-domaine>.workers.dev" npm run migrer
   ```
   Le script lit l'ancien site (sans rien y modifier), garde une copie locale `sauvegarde-netlify-AAAA-MM-JJ.json`, copie les 4 affiches envoyées à la main puis le journal, et vérifie que les comptes sont identiques. On peut le relancer sans risque.
6. **Vérifier** le nouveau site (accueil, journal, statistiques, ajout d'un film test puis suppression).
7. **Ne plus rien modifier sur l'ancien site** à partir de la migration : les deux ne se synchronisent pas.
8. Optionnel : brancher un nom de domaine (Worker > Settings > Domains & Routes).

### Déploiements suivants

Chaque fusion sur `main` redéploie automatiquement le Worker. Les données dans KV ne sont pas touchées par un déploiement.

### Développement local

```
npm install
cp .dev.vars.example .dev.vars
npx wrangler dev
```
Le site tourne sur http://localhost:8787 avec un KV local vide. Le code de modification local est celui de `.dev.vars`.

### Après validation de la migration

- Supprimer `netlify/`, `netlify.toml` et la dépendance `@netlify/blobs` du `package.json`.
- Supprimer le site sur Netlify, ou y laisser une simple redirection vers la nouvelle adresse.

### Récupérer une sauvegarde

Dans le tableau de bord : Storage & Databases > KV > `JOURNAL`, ou en ligne de commande :
```
npx wrangler kv key get --binding JOURNAL --remote "backup/2026-12-05" > sauvegarde.json
```
Pour restaurer, renvoyer `films` et `watchlist` de ce fichier avec un `PUT /api/films` (même format que le script de migration).

## 5. Historique et décisions

- **16 novembre 2026, création** : page unique sans framework, données dans un seul document JSON, code de modification obligatoire pour écrire (le journal n'est jamais ouvert en écriture). Notes en couleurs plutôt qu'en étoiles.
- **16 novembre 2026, import Letterboxd** : appliqué une seule fois côté serveur, avec sauvegarde préalable, puis fichier supprimé.
- **Cinéastes, acteurs, pays, sous-genres** : remplis depuis Wikidata par le bouton « Compléter les fiches », exécuté dans le navigateur (Wikidata accepte les requêtes de n'importe quelle page). Filtres croisés : cliquer une année, une note, une personne ou un genre filtre toutes les vues.
- **21 novembre 2026, palette pastel** : lilas, sauge, ciel, pêche et corail pour les notes et graphiques.
- **4 décembre 2026, correctifs Wikidata** : la recherche regardait seulement 7 résultats, ce qui ratait des titres courts (Her, Up, M) et associait parfois une série ou un épisode à un film. Recherche portée à 50 résultats, types séparés (film/série), nouvel essai quand Wikidata répond 429 (trop de requêtes). 139 fiches fausses ou introuvables ont été remises à zéro par l'import `wikidata-reset-2026-12-04`. Il reste à relancer « Compléter les fiches » pour les remplir à nouveau.
- **4 et 5 décembre 2026, refonte** : thème clair par défaut (fond `#faf8fc`, accent texte `#6a4bc4`, lavande `#cdbaf7`), sombre en option (`#131017` / `#c7b3f7`). Typographies Instrument Serif (titres) et Instrument Sans (texte). Quatre pages, recherche globale, mur d'affiches sans cases vides.
- **Décembre 2026, migration Cloudflare** : Netlify Blobs remplacé par un seul espace KV (journal, sauvegardes et affiches) pour éviter d'avoir à activer R2 ou une base de données. Les deux fonctions Netlify sont réunies dans `src/worker.js`, avec le même comportement. Le mécanisme d'import ponctuel (`public/lbx-import.json`) n'a pas été repris, ses deux imports étant déjà appliqués.

## 6. Conseils pour la suite

- Garder la page sans étape de compilation : c'est ce qui la rend simple à modifier.
- Toute écriture doit rester protégée par `EDIT_KEY`.
- Tester en local avec `npx wrangler dev` avant de fusionner sur `main`.
- Avant une modification massive des données, télécharger une copie de `/api/films`.

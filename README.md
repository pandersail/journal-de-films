# Hors-champ

A personal film and TV journal: every title watched, rated with a colour, dated, and turned into a small dashboard of viewing habits.

Live site: https://journal-de-films.netlify.app (moving to Cloudflare Workers, see HANDOFF.md)

## Features

- **Colour ratings** instead of stars:
  violet (very good, would rewatch), green (good), blue (fine), orange (meh), red (disliked), or unrated.
- **Dashboard**: key figures, a month-by-year heatmap, cumulative months, genres, rating breakdown and release decades.
- **Best-rated decades**: average rating per release decade.
- **Directors, cast, countries, sub-genres and themes**: most-watched charts, filled from [Wikidata](https://www.wikidata.org) with the "Compléter les fiches" button (run from the browser, editable by hand in each film sheet).
- **Cross-filtering**: click a year, a rating, a type, a month, a genre, a decade, a person, a country or a theme and every view follows.
- **List or poster view**, with search and sorting. Posters are found automatically on Wikipedia or uploaded by hand.
- **"À voir" watchlist**: sort by release date (newest or oldest first), filter by decade, search by title or year. Once a film is seen, it moves into the journal.
- **Letterboxd import**, applied once (November 2026).
- Light and dark themes, mobile-first layout, offline fallback on the device.

## Architecture

```
public/index.html                 single-page app (vanilla HTML/CSS/JS, no framework, no build step)
src/worker.js                     Cloudflare Worker: serves public/ and the API
wrangler.jsonc                    Cloudflare configuration
scripts/migrer-depuis-netlify.mjs one-off copy of the data from the old Netlify site
```

- API: `GET/POST/PUT /api/films` (journal data), `GET/PUT/DELETE /api/poster/:id` (poster images).
- Data lives in one **Cloudflare KV** namespace (binding `JOURNAL`): the whole journal is one JSON document (key `state`), daily backups under `backup/YYYY-MM-DD` (kept 90 days), posters under `poster/<id>`.
- The browser keeps a local copy (IndexedDB, falling back to localStorage) so nothing is lost when offline.
- The `netlify/` folder and `netlify.toml` are the previous hosting, kept until the migration is validated.

Full handover notes (architecture, data model, deployment, decision history), in French: [HANDOFF.md](HANDOFF.md).

## Edit key

Anyone can read the journal. Writing (saving films, uploading or deleting posters) requires the edit key.

- Set the `EDIT_KEY` secret on the Worker (Settings > Variables and secrets, type Secret, or `npx wrangler secret put EDIT_KEY`).
- **If `EDIT_KEY` is not set, all writes are refused.**
- The page asks for the key the first time you edit and remembers it on that device.

## Deployment

Connect the repository in Cloudflare (Workers & Pages > Import a repository). Every merge on `main` deploys. The KV namespace is created automatically on the first deploy. See [HANDOFF.md](HANDOFF.md) for the one-time data migration from Netlify.

## Local development

```
npm install
cp .dev.vars.example .dev.vars
npx wrangler dev
```

## Licence

MIT, see [LICENSE](LICENSE).

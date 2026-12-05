// Copie toutes les données de l'ancien site (Netlify) vers le nouveau (Cloudflare).
// Se lance une seule fois, depuis n'importe quel ordinateur avec Node 18 ou plus :
//
//   EDIT_KEY="le-code-de-modification" \
//   NOUVEAU="https://journal-de-films.<compte>.workers.dev" \
//   node scripts/migrer-depuis-netlify.mjs
//
// Ce que fait le script :
//   1. lit le journal complet sur l'ancien site (lecture publique, rien n'est modifié là-bas) ;
//   2. en garde une copie locale (sauvegarde-netlify-AAAA-MM-JJ.json) ;
//   3. copie les affiches envoyées à la main (/api/poster/...) ;
//   4. envoie le journal au nouveau site, puis vérifie que les comptes sont identiques.
// On peut le relancer sans risque : il remplace simplement les données du nouveau site.

import { writeFile } from "node:fs/promises";

const ANCIEN = (process.env.ANCIEN || "https://journal-de-films.netlify.app").replace(/\/$/, "");
const NOUVEAU = (process.env.NOUVEAU || "").replace(/\/$/, "");
const EDIT_KEY = process.env.EDIT_KEY || "";

if (!NOUVEAU || !EDIT_KEY) {
  console.error("Il faut NOUVEAU (adresse du site Cloudflare) et EDIT_KEY (code de modification).");
  process.exit(1);
}

const auth = { "x-edit-key": EDIT_KEY };

// 0. le code de modification est-il accepté par le nouveau site ?
const check = await fetch(`${NOUVEAU}/api/films`, { method: "POST", headers: auth });
if (check.status !== 204) {
  console.error(`Le nouveau site refuse le code (statut ${check.status}). Vérifier le secret EDIT_KEY sur Cloudflare.`);
  process.exit(1);
}

// 1. lecture de l'ancien site
const res = await fetch(`${ANCIEN}/api/films`, { cache: "no-store" });
if (!res.ok) throw new Error(`Lecture impossible sur ${ANCIEN} (statut ${res.status})`);
const state = await res.json();
console.log(`Ancien site : ${state.films.length} films vus, ${(state.watchlist || []).length} à voir.`);

// 2. copie locale
const fichier = `sauvegarde-netlify-${new Date().toISOString().slice(0, 10)}.json`;
await writeFile(fichier, JSON.stringify(state, null, 1));
console.log(`Copie locale : ${fichier}`);

// 3. affiches envoyées à la main (champ "pc" = "/api/poster/<id>?v=...")
const ids = new Set();
for (const f of [...state.films, ...(state.watchlist || [])]) {
  const m = typeof f.pc === "string" && f.pc.match(/^\/api\/poster\/([^/?]+)/);
  if (m) ids.add(decodeURIComponent(m[1]));
}
let copiees = 0;
for (const id of ids) {
  const img = await fetch(`${ANCIEN}/api/poster/${encodeURIComponent(id)}`);
  if (!img.ok) { console.warn(`  affiche ${id} introuvable sur l'ancien site, ignorée`); continue; }
  const put = await fetch(`${NOUVEAU}/api/poster/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { ...auth, "content-type": "image/jpeg" },
    body: await img.arrayBuffer(),
  });
  if (!put.ok) throw new Error(`Envoi de l'affiche ${id} refusé (statut ${put.status})`);
  copiees++;
}
console.log(`Affiches copiées : ${copiees} sur ${ids.size}.`);

// 4. envoi du journal
const put = await fetch(`${NOUVEAU}/api/films`, {
  method: "PUT",
  headers: { ...auth, "content-type": "application/json" },
  body: JSON.stringify({ films: state.films, watchlist: state.watchlist || [], imports: state.imports || [] }),
});
if (!put.ok) throw new Error(`Envoi du journal refusé (statut ${put.status}) : ${await put.text()}`);

// 5. vérification
const after = await (await fetch(`${NOUVEAU}/api/films`, { cache: "no-store" })).json();
const ok = after.films.length === state.films.length && (after.watchlist || []).length === (state.watchlist || []).length;
console.log(`Nouveau site : ${after.films.length} films vus, ${(after.watchlist || []).length} à voir.`);
console.log(ok ? "Migration terminée, les comptes sont identiques." : "Attention : les comptes diffèrent, ne pas couper l'ancien site.");
process.exit(ok ? 0 : 1);

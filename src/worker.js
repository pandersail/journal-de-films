// Hors-champ : Worker Cloudflare.
// Sert le site statique (dossier public/, via les "assets") et l'API :
//   GET / POST / PUT        /api/films        données du journal (un seul document JSON)
//   GET / PUT / DELETE      /api/poster/:id   affiches envoyées à la main
// Tout est rangé dans un seul espace KV (binding JOURNAL) :
//   "state"              le journal complet { savedAt, films, watchlist, imports }
//   "backup/AAAA-MM-JJ"  copie de secours datée, une par jour (gardée 90 jours)
//   "poster/<id>"        image JPEG d'une affiche

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

// Sans EDIT_KEY configurée (secret Cloudflare), toute écriture est refusée.
function allowed(req, env) {
  const key = env.EDIT_KEY;
  return Boolean(key) && req.headers.get("x-edit-key") === key;
}

const BACKUP_TTL = 60 * 60 * 24 * 90;

async function films(req, env) {
  const kv = env.JOURNAL;
  if (req.method === "GET") {
    const state = await kv.get("state", { type: "json" });
    if (state === null) return json({ empty: true }, 404);
    return json(state);
  }
  if (req.method === "POST") {
    // vérifie le code de modification sans rien écrire
    return new Response(null, { status: allowed(req, env) ? 204 : 401 });
  }
  if (req.method === "PUT") {
    if (!allowed(req, env)) return json({ error: "Code de modification incorrect" }, 401);
    let body;
    try { body = await req.json(); } catch { return json({ error: "JSON invalide" }, 400); }
    if (!body || !Array.isArray(body.films)) return json({ error: "Format inattendu" }, 400);
    const prev = (await kv.get("state", { type: "json" })) || {};
    const state = {
      ...prev,
      savedAt: Date.now(),
      films: body.films,
      watchlist: Array.isArray(body.watchlist) ? body.watchlist : prev.watchlist || [],
    };
    // le script de migration transmet aussi l'historique des imports
    if (Array.isArray(body.imports)) state.imports = body.imports;
    const text = JSON.stringify(state);
    await kv.put("state", text);
    await kv.put(`backup/${new Date().toISOString().slice(0, 10)}`, text, { expirationTtl: BACKUP_TTL });
    return json({ ok: true, savedAt: state.savedAt });
  }
  return json({ error: "Méthode non permise" }, 405);
}

async function poster(req, env, id) {
  if (!id || !/^[\w-]{1,80}$/.test(id)) return new Response("Identifiant invalide", { status: 400 });
  const kv = env.JOURNAL;
  const key = `poster/${id}`;
  if (req.method === "GET") {
    const img = await kv.get(key, { type: "arrayBuffer" });
    if (img === null) return new Response("Introuvable", { status: 404 });
    return new Response(img, {
      headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=31536000, immutable" },
    });
  }
  if (req.method === "PUT") {
    if (!allowed(req, env)) return new Response("Code de modification incorrect", { status: 401 });
    const buf = await req.arrayBuffer();
    if (buf.byteLength > 2_000_000) return new Response("Image trop lourde", { status: 413 });
    await kv.put(key, buf);
    return json({ ok: true });
  }
  if (req.method === "DELETE") {
    if (!allowed(req, env)) return new Response("Code de modification incorrect", { status: 401 });
    await kv.delete(key);
    return new Response(null, { status: 204 });
  }
  return new Response("Méthode non permise", { status: 405 });
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname === "/api/films") return films(req, env);
    const m = pathname.match(/^\/api\/poster\/([^/]+)$/);
    if (m) return poster(req, env, decodeURIComponent(m[1]));
    // tout le reste : fichiers de public/ (index.html, etc.)
    return env.ASSETS.fetch(req);
  },
};

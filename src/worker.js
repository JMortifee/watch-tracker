import { UserError, cleanWatch, faceDate, fileName, parsePage, toCsv, webLink } from "./lib.js";
import { checkLogin } from "./login.js";

const MAX_PHOTO = 15e6;
const MAX_STORED = 8e9; // Cloudflare charges for storage past 10 GB
const IMAGE_TYPE = /^image\/(jpeg|png|webp|avif|gif)$/;
const LIST = `SELECT w.*, (SELECT amount FROM prices WHERE watch_id = w.id ORDER BY id DESC LIMIT 1) AS worth FROM watches w`;

const get = (link, accept) => fetch(link, {
  headers: { "User-Agent": "Mozilla/5.0 (compatible; WatchTracker/1.0)", Accept: accept },
  signal: AbortSignal.timeout(15000),
});

async function findWatch(env, id) {
  const watch = await env.DB.prepare(`${LIST} WHERE w.id = ?`).bind(id).first();
  if (!watch) throw new UserError("That watch isn't in the collection any more.", 404);
  return watch;
}

// Every upload goes through here, so the store can never grow into a bill.
async function store(env, key, bytes, options) {
  let used = bytes.byteLength, cursor;
  do {
    const page = await env.PHOTOS.list({ cursor });
    for (const file of page.objects) used += file.size;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  if (used > MAX_STORED) throw new UserError("The photo store is full. Remove some photos or receipts first.", 507);
  await env.PHOTOS.put(key, bytes, options);
}

async function readPhoto(response) {
  const type = (response.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPE.test(type)) throw new UserError("That file isn't a photo the app can use.");
  if (Number(response.headers.get("Content-Length")) > MAX_PHOTO) throw new UserError("That photo is too big.");
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_PHOTO) throw new UserError("That photo is empty or too big.");
  return [bytes, { httpMetadata: { contentType: type } }];
}

async function copyPhoto(env, id, response) {
  const photo = await readPhoto(response);
  const key = `${id}-${crypto.randomUUID()}`;
  await store(env, key, ...photo);
  return key;
}

async function setMainPhoto(env, watch, key) {
  await env.DB.prepare("UPDATE watches SET photo = ? WHERE id = ?").bind(key, watch.id).run();
  if (watch.photo) await env.PHOTOS.delete(watch.photo);
}

const extraPhotos = async (env, id) =>
  (await env.DB.prepare("SELECT key FROM photos WHERE watch_id = ? ORDER BY id").bind(id).all()).results.map((p) => p.key);

// Copies the website's photos. Any that fail are left out, and the old ones only go once there are new ones.
async function copyFromWebsite(env, id, links) {
  const tries = await Promise.allSettled(links.map(async (link) => {
    const res = await get(link, "image/avif,image/webp,image/jpeg,image/png");
    if (!res.ok) throw new Error(`photo returned ${res.status}`);
    return copyPhoto(env, id, res);
  }));
  for (const t of tries) if (t.reason) console.error("photo copy failed", t.reason);
  const [main, ...extras] = tries.filter((t) => t.value).map((t) => t.value);
  if (!main) return 0;
  const old = await extraPhotos(env, id);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM photos WHERE watch_id = ?").bind(id),
    ...extras.map((key) => env.DB.prepare("INSERT INTO photos (watch_id, key) VALUES (?, ?)").bind(id, key)),
  ]);
  await setMainPhoto(env, await findWatch(env, id), main);
  if (old.length) await env.PHOTOS.delete(old);
  return 1 + extras.length;
}

async function saveWatch(env, request, id) {
  const w = cleanWatch(await request.json());
  const before = id ? await findWatch(env, id) : null;
  const values = [w.name, w.reference, w.cost, w.bought, w.link, w.details, w.color];
  if (id) {
    await env.DB.prepare("UPDATE watches SET name=?, reference=?, cost=?, bought=?, link=?, details=?, color=? WHERE id=?").bind(...values, id).run();
  } else {
    const row = await env.DB.prepare("INSERT INTO watches (name, reference, cost, bought, link, details, color) VALUES (?,?,?,?,?,?,?) RETURNING id").bind(...values).first();
    id = row.id;
  }
  if (w.worth !== null && w.worth !== before?.worth) {
    // Replacing today's entry means fixing a typo doesn't leave it in the history.
    await env.DB.batch([
      env.DB.prepare("DELETE FROM prices WHERE watch_id=? AND date=? AND source='typed in'").bind(id, w.today),
      env.DB.prepare("INSERT INTO prices (watch_id, date, amount, source) VALUES (?,?,?,'typed in')").bind(id, w.today, w.worth),
    ]);
  }
  const photoFailed = w.images.length > 0 && !(await copyFromWebsite(env, id, w.images));
  return Response.json({ id, photoFailed });
}

// Only one watch sits at the top, so giving one a face takes it off the others.
async function setFace(env, watch, key, date = "") {
  const { results } = await env.DB.prepare("SELECT face FROM watches WHERE face IS NOT NULL").all();
  await env.DB.batch([
    env.DB.prepare("UPDATE watches SET face = NULL, face_date = ''"),
    env.DB.prepare("UPDATE watches SET face = ?, face_date = ? WHERE id = ?").bind(key, date, watch.id),
  ]);
  if (results.length) await env.PHOTOS.delete(results.map((w) => w.face));
  return Response.json({ ok: true });
}

async function setReceipt(env, watch, key, name) {
  await env.DB.prepare("UPDATE watches SET receipt = ?, receipt_name = ? WHERE id = ?").bind(key, name, watch.id).run();
  if (watch.receipt) await env.PHOTOS.delete(watch.receipt);
  return Response.json({ ok: true });
}

async function saveReceipt(env, watch, request) {
  if (Number(request.headers.get("Content-Length")) > MAX_PHOTO) throw new UserError("That file is too big. The limit is 15 MB.");
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_PHOTO) throw new UserError("That file is empty or too big. The limit is 15 MB.");
  const key = `receipt-${crypto.randomUUID()}`;
  await store(env, key, bytes);
  return setReceipt(env, watch, key, fileName(request.headers.get("X-File-Name")));
}

async function downloadReceipt(env, watch) {
  const file = watch.receipt && (await env.PHOTOS.get(watch.receipt));
  if (!file) throw new UserError("There's no receipt saved for that watch.", 404);
  // Always a plain download: opening someone else's file inside the app wouldn't be safe.
  return new Response(file.body, { headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(watch.receipt_name).replace(/['()]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}

async function lookup(request) {
  const link = webLink((await request.json()).link);
  let res;
  try { res = await get(link, "text/html"); } catch { /* handled with the bad statuses below */ }
  if (!res?.ok || !/html/.test(res.headers.get("Content-Type") ?? ""))
    throw new UserError("That website wouldn't let the app read the page. You can type the details in and add your own photo.", 502);
  return Response.json(parsePage((await res.text()).slice(0, 3e6), res.url || link));
}

async function exportCsv(env) {
  const { results } = await env.DB.prepare(`${LIST} ORDER BY w.name COLLATE NOCASE`).all();
  const rows = results.map((w) => [w.name, w.reference, w.cost, w.bought, w.worth, w.link, w.details]);
  return new Response(toCsv([["Name", "Reference number", "Paid", "Date bought", "Worth now", "Web link", "Details"], ...rows]), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="my-watches.csv"' },
  });
}

async function route(request, env, url) {
  const [, area, name, id, extra] = url.pathname.split("/");
  const action = `${request.method} ${area}/${name}${id ? "/:id" : ""}${extra ? "/" + extra : ""}`;
  switch (action) {
    case "GET api/watches":
      return Response.json((await env.DB.prepare(`${LIST} ORDER BY w.name COLLATE NOCASE`).all()).results);
    case "POST api/watches":
      return saveWatch(env, request);
    case "POST api/lookup":
      return lookup(request);
    case "GET api/export.csv":
      return exportCsv(env);
    case "GET api/watches/:id": {
      const watch = await findWatch(env, id);
      const { results } = await env.DB.prepare("SELECT date, amount, source FROM prices WHERE watch_id=? ORDER BY id DESC").bind(id).all();
      return Response.json({ ...watch, prices: results, photos: [watch.photo, ...(await extraPhotos(env, id))].filter(Boolean) });
    }
    case "PUT api/watches/:id":
      return saveWatch(env, request, Number(id));
    case "PUT api/watches/:id/photo": {
      const watch = await findWatch(env, id);
      await setMainPhoto(env, watch, await copyPhoto(env, watch.id, request));
      return Response.json({ ok: true });
    }
    case "PUT api/watches/:id/face": {
      const watch = await findWatch(env, id);
      return setFace(env, watch, await copyPhoto(env, watch.id, request), faceDate(request.headers.get("X-Face-Date")));
    }
    case "DELETE api/watches/:id/face":
      return setFace(env, await findWatch(env, id), null);
    case "GET api/watches/:id/receipt":
      return downloadReceipt(env, await findWatch(env, id));
    case "PUT api/watches/:id/receipt":
      return saveReceipt(env, await findWatch(env, id), request);
    case "DELETE api/watches/:id/receipt":
      return setReceipt(env, await findWatch(env, id), null, "");
    case "PUT api/photos/:id": // a smaller copy of a photo the app already has
      if (!(await env.PHOTOS.head(id))) throw new UserError("Not found.", 404);
      await store(env, id, ...(await readPhoto(request)));
      return Response.json({ ok: true });
    case "DELETE api/watches/:id": {
      const watch = await findWatch(env, id);
      const files = [watch.photo, watch.face, watch.receipt, ...(await extraPhotos(env, id))].filter(Boolean);
      await env.DB.batch([
        env.DB.prepare("DELETE FROM prices WHERE watch_id=?").bind(id),
        env.DB.prepare("DELETE FROM photos WHERE watch_id=?").bind(id),
        env.DB.prepare("DELETE FROM watches WHERE id=?").bind(id),
      ]);
      if (files.length) await env.PHOTOS.delete(files);
      return Response.json({ ok: true });
    }
  }
  if (request.method === "GET" && area === "photos" && name) {
    const photo = await env.PHOTOS.get(name);
    if (photo?.httpMetadata?.contentType) return new Response(photo.body, { headers: {
      "Content-Type": photo.httpMetadata.contentType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    } });
  }
  throw new UserError("Not found.", 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      await checkLogin(request, env, url);
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) throw new UserError("Not allowed.", 403);
      if (!/^\/(api|photos)\//.test(url.pathname)) return await env.ASSETS.fetch(request);
      return await route(request, env, url);
    } catch (e) {
      if (e instanceof UserError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  },
};

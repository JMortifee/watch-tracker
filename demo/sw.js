// Stands in for src/worker.js on GitHub Pages, which can only serve files. Everything a visitor changes stays in their own browser.
import { UserError, cleanWatch, faceDate, fileName, toCsv } from "../src/lib.js";
import seed from "./data.json";

const root = new URL("./", self.location.href);
const store = () => caches.open("watch-demo");
const stateKey = new URL("saved-state", root).href;
const photoKey = (key) => new URL(`photos/${encodeURIComponent(key)}`, root).href;

async function load() {
  const saved = await (await store()).match(stateKey);
  return saved ? saved.json() : structuredClone(seed);
}
const save = async (state) => (await store()).put(stateKey, new Response(JSON.stringify(state)));
async function keep(request, name) {
  const key = `${name}-${crypto.randomUUID()}`;
  await (await store()).put(photoKey(key), new Response(await request.blob(), { headers: { "Content-Type": request.headers.get("Content-Type") } }));
  return key;
}
const ok = (body = { ok: true }) => Response.json(body);

async function answer(request, path) {
  const state = await load(), [, name, id, extra] = path.split("/");
  const find = () => {
    const watch = state.watches.find((w) => w.id === Number(id));
    if (!watch) throw new UserError("That watch isn't in the collection any more.", 404);
    return watch;
  };
  const list = () => state.watches.map((w) => ({ ...w, photo: w.photos[0] ?? null, worth: w.prices[0]?.amount ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name));
  switch (`${request.method} ${name}${id ? "/:id" : ""}${extra ? "/" + extra : ""}`) {
    case "GET watches": return ok(list());
    case "GET watches/:id": find(); return ok(list().find((w) => w.id === Number(id)));
    case "GET export.csv": {
      const rows = list().map((w) => [w.name, w.reference, w.cost, w.bought, w.worth, w.link, w.details]);
      return new Response(toCsv([["Name", "Reference number", "Paid", "Date bought", "Worth now", "Web link", "Details"], ...rows]), {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="my-watches.csv"' } });
    }
    case "POST lookup": throw new UserError("This demo can't read websites, only the full app can. You can type the details in and add your own photo.", 502);
    case "POST watches":
    case "PUT watches/:id": {
      const { images, today, worth, ...details } = cleanWatch(await request.json());
      let watch;
      if (id) watch = Object.assign(find(), details);
      else state.watches.push(watch = { id: Math.max(0, ...state.watches.map((w) => w.id)) + 1, ...details, photos: [], prices: [], face: null, face_date: "", receipt: null, receipt_name: "" });
      if (worth !== null && worth !== watch.prices[0]?.amount)
        watch.prices = [{ date: today, amount: worth, source: "typed in" }, ...watch.prices.filter((p) => p.date !== today)];
      await save(state);
      return ok({ id: watch.id, photoFailed: false });
    }
    case "DELETE watches/:id":
      state.watches.splice(state.watches.indexOf(find()), 1);
      break;
    case "PUT watches/:id/photo":
      find().photos[0] = await keep(request, id);
      break;
    case "PUT watches/:id/face":
    case "DELETE watches/:id/face": {
      const watch = find(), key = request.method === "PUT" ? await keep(request, id) : null;
      for (const w of state.watches) Object.assign(w, { face: null, face_date: "" });
      Object.assign(watch, { face: key, face_date: faceDate(request.headers.get("X-Face-Date")) });
      break;
    }
    case "GET watches/:id/receipt": {
      const watch = find(), file = watch.receipt && (await (await store()).match(photoKey(watch.receipt)));
      if (!file) throw new UserError("There's no receipt saved for that watch.", 404);
      return new Response(file.body, { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(watch.receipt_name)}` } });
    }
    case "PUT watches/:id/receipt":
      Object.assign(find(), { receipt: await keep(request, "receipt"), receipt_name: fileName(request.headers.get("X-File-Name")) });
      break;
    case "DELETE watches/:id/receipt":
      Object.assign(find(), { receipt: null, receipt_name: "" });
      break;
    default: throw new UserError("Not found.", 404);
  }
  await save(state);
  return ok();
}

// One at a time, so two saves can't overwrite each other.
let queue = Promise.resolve();
const api = (request, path) => (queue = queue.then(() => answer(request, path)).catch((e) => {
  if (!(e instanceof UserError)) console.error(e);
  return Response.json({ error: e instanceof UserError ? e.message : "Something went wrong. Please try again." }, { status: e.status ?? 500 });
}));

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
  const path = url.pathname.slice(root.pathname.length);
  if (path.startsWith("api/")) e.respondWith(api(e.request, path));
  else if (path.startsWith("photos/")) e.respondWith(store().then((s) => s.match(url.href)).then((mine) => mine ?? fetch(e.request)));
});

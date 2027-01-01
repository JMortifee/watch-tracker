// The stand-in server for the Claude artifact, which can't use a service worker: it answers the app's requests inside the page itself.
import { makeServer } from "./server.js";

// Kept in the browser's own database. If that's blocked, changes last until the page is closed.
const spare = new Map();
const db = await new Promise((done) => {
  try {
    const ask = indexedDB.open("watch-demo", 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore("files");
    ask.onsuccess = () => done(ask.result);
    ask.onerror = () => done(null);
  } catch { done(null); }
});
const run = (mode, work) => new Promise((done, fail) => { const r = work(db.transaction("files", mode).objectStore("files")); r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
const shown = new Map(), blobs = new Map(); // added photos, ready for <img>, and the files behind those addresses
const show = (key, blob) => { if (key === "saved-state") return; const address = URL.createObjectURL(blob); shown.set(key, address); blobs.set(address, blob); };
const api = makeServer({
  async read(key) { const blob = db ? await run("readonly", (s) => s.get(key)) : spare.get(key); return blob && new Response(blob); },
  async write(key, response) { const blob = await response.blob(); show(key, blob); db ? await run("readwrite", (s) => s.put(blob, key)) : spare.set(key, blob); },
});
if (db) for (const key of await run("readonly", (s) => s.getAllKeys())) show(key, await run("readonly", (s) => s.get(key)));

globalThis.photoAddress = (key) => shown.get(key);
const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (address, options) => {
  if (blobs.has(address)) return Promise.resolve(new Response(blobs.get(address))); // artifacts may not fetch blob: addresses
  const path = typeof address === "string" && address.startsWith("api/") ? address.slice(4) : null;
  return path === null ? realFetch(address, options) : api(new Request(new URL("api/" + path, location.origin + "/"), options), "api/" + path);
};
// Downloads have to go through Claude.
const downloads = globalThis.claude?.use?.("downloads");
addEventListener("click", async (e) => {
  const link = e.target.closest?.("a[download]");
  if (!link) return;
  e.preventDefault();
  const note = document.querySelector("#toast"), say = (text) => { note.textContent = text; note.classList.add("show"); setTimeout(() => note.classList.remove("show"), 6000); };
  try {
    const answer = await fetch(link.getAttribute("href")), name = answer.headers.get("Content-Disposition") ?? "";
    const filename = decodeURIComponent(name.match(/filename\*=UTF-8''(.+)/)?.[1] ?? name.match(/filename="(.+?)"/)?.[1] ?? "file");
    const save = await downloads;
    if (!save) return say("Downloads aren't available in this view.");
    await save.save({ filename, data: await answer.blob() });
  } catch (error) { console.warn(error); say("That wasn't downloaded."); }
}, true);
document.querySelector("#reset").onclick = async () => { if (db) await run("readwrite", (s) => s.clear()); spare.clear(); location.reload(); };
// If the page updates while someone is filling in the form, put back what they'd typed.
const hot = globalThis.claude?.hot, typed = "form.edit :is(input:not([type=file], [type=radio], [type=color]), textarea)";
hot?.snapshot?.(() => ({ hash: location.hash, fields: [...document.querySelectorAll(typed)].map((f) => [f.name, f.value]) }));
hot?.ready?.(async (saved) => {
  if (!saved?.fields?.length) return;
  if (location.hash !== saved.hash) location.hash = saved.hash;
  for (let n = 0; n < 40 && !document.querySelector("form.edit"); n++) await new Promise((done) => setTimeout(done, 50));
  for (const [name, value] of saved.fields) { const f = document.querySelector(`form.edit [name="${name}"]`); if (f) f.value = value; }
});
await import("./app.js");

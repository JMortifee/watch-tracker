// The stand-in server for GitHub Pages, which can only serve files.
import { makeServer } from "./server.js";

const root = new URL("./", self.location.href);
const store = () => caches.open("watch-demo");
const address = (key) => new URL(key === "saved-state" ? key : `photos/${encodeURIComponent(key)}`, root).href;
const api = makeServer({ read: async (key) => (await store()).match(address(key)), write: async (key, response) => (await store()).put(address(key), response) });

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
  const path = url.pathname.slice(root.pathname.length);
  if (path.startsWith("api/")) e.respondWith(api(e.request, path));
  else if (path.startsWith("photos/")) e.respondWith(store().then((s) => s.match(url.href)).then((mine) => mine ?? fetch(e.request)));
});

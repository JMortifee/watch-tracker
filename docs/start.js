// The demo's stand-in server has to be running before the app asks it for anything.
document.querySelector("#reset").onclick = async () => { await caches.delete("watch-demo"); location.href = location.pathname; };
try {
  await navigator.serviceWorker.register("sw.js");
  if (!navigator.serviceWorker.controller) await new Promise((done) => {
    navigator.serviceWorker.addEventListener("controllerchange", done, { once: true });
    if (navigator.serviceWorker.controller) done();
    else navigator.serviceWorker.ready.then(() => setTimeout(() => navigator.serviceWorker.controller ? done() : location.reload(), 3000));
  });
  await import("./app.js");
} catch (e) {
  console.error(e);
  document.querySelector("#app").textContent = "This demo needs a normal browser window. Private browsing can stop it working.";
}

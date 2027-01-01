// Makes the GitHub Pages demo in docs/ from the real app's screens. Run: npm run demo
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { buildSync } from "esbuild";

process.chdir(new URL("..", import.meta.url).pathname);
function convert(file, changes) {
  let text = readFileSync(`public/${file}`, "utf8");
  for (const [from, to] of changes) {
    if (!text.includes(from)) throw new Error(`${file} no longer contains ${from}`);
    text = text.replaceAll(from, to);
  }
  writeFileSync(`docs/${file}`, text);
}
// Pages serves the site from a sub-folder, so addresses can't start with /
convert("app.js", [['"/api/', '"api/'], ["/photos/", "photos/"], ['"/dial.js"', '"dial.js"']]);
convert("cut.js", []);
convert("style.css", [["url(/fonts/", "url(fonts/"]]);
convert("index.html", [
  ['"/fonts/', '"fonts/'], ['"/style.css"', '"style.css"'],
  ["<title>", '<meta name="robots" content="noindex">\n<title>'],
  ['<main id="app"></main>', '<main id="app"></main>\n<p class="demo">Demo. Anything you change stays in this browser only. <button type="button" id="reset">Start again</button></p>'],
  ['<script type="module" src="/app.js"></script>', '<script type="module" src="start.js"></script>'],
]);
writeFileSync("docs/start.js", `// The demo's stand-in server has to be running before the app asks it for anything.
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
`);
cpSync("public/dial.js", "docs/dial.js");
rmSync("docs/fonts", { recursive: true, force: true });
cpSync("public/fonts", "docs/fonts", { recursive: true });
writeFileSync("docs/.nojekyll", "");
buildSync({ entryPoints: ["demo/sw.js"], bundle: true, outfile: "docs/sw.js", format: "iife" });

// The Claude artifact: the same pages, with the stand-in server inside the page. Made in artifact/, which isn't kept in git.
rmSync("artifact", { recursive: true, force: true });
cpSync("docs", "artifact", { recursive: true, filter: (from) => !/sw\.js$|start\.js$|\.nojekyll$|\.avif$/.test(from) });
writeFileSync("artifact/index.html", readFileSync("docs/index.html", "utf8")
  .replace("<title>My Watches</title>", `<title>My Watches</title>\n<meta name="claude:search" content="A watch collection tracker. Opens on a working clock made from a real watch dial, standing on a black reflective floor with the other watches either side and the collection's total value underneath. Search the list, open a watch to see photos, value, details and receipt, or add and change watches. Shows sample watches.">`)
  .replace('src="start.js"', 'src="page.js"'));
buildSync({ entryPoints: ["demo/page.js"], bundle: true, outfile: "artifact/page.js", format: "esm", target: "es2022", external: ["./app.js"] });

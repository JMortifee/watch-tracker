// Makes the GitHub Pages demo in docs/ from the real app's screens. Run: npm run demo
import { cpSync, readFileSync, writeFileSync } from "node:fs";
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
convert("style.css", [["url(/fonts/", "url(fonts/"]]);
convert("index.html", [
  ['"/fonts/', '"fonts/'], ['"/style.css"', '"style.css"'],
  ["<title>", '<meta name="robots" content="noindex">\n<title>'],
  ['<main id="app"></main>', '<main id="app"></main>\n<p class="demo">Demo. Anything you change stays in this browser only. <button type="button" id="reset">Start again</button></p>'],
  ["</head>", "<style>.demo { max-width: 1240px; margin: 0 auto; padding: 0 20px 24px; color: var(--soft); text-align: center; } .demo button { min-height: 44px; border: 0; background: none; color: var(--lume); font: inherit; text-decoration: underline; cursor: pointer; }</style>\n</head>"],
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
cpSync("public/fonts", "docs/fonts", { recursive: true });
writeFileSync("docs/.nojekyll", "");
buildSync({ entryPoints: ["demo/sw.js"], bundle: true, outfile: "docs/sw.js", format: "iife" });

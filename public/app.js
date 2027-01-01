import { cutOut } from "./cut.js";

const app = document.querySelector("#app");
const toastBox = document.querySelector("#toast");
const pounds = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const money = (n) => (n == null ? "Not set" : pounds.format(n));
const date = (d) => (d ? new Date(d + "T00:00").toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" }) : "Not set");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

async function api(path, options) {
  let res;
  try { res = await fetch("/api/" + path, options); } catch { throw new Error("Can't reach the app. Refresh the page, and sign in again if it asks."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data;
}
const send = (method, path, body) => api(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

let toastTimer;
function toast(message) {
  toastBox.textContent = message;
  toastBox.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastBox.classList.remove("show"), 6000);
}

const COLORS = ["#1c5fa8", "#1f7a5c", "#8a2c42", "#3a4350", "#b0603f", "#5a4a96"];
const STRAPS = ["#5b3621", "#22262d", "#8a9099", "#2c3a52", "#70472c"];
const PALETTE = [["Blue", "#1c5fa8"], ["Green", "#1f7a5c"], ["Burgundy", "#8a2c42"], ["Copper", "#b0603f"], ["Purple", "#5a4a96"], ["Gold", "#a07a2c"], ["Teal", "#13737f"], ["Grey", "#5d6876"], ["Black", "#1b1f26"], ["Cream", "#d9cdb8"]];
const cardColor = (w) => w?.color || COLORS[(w?.id ?? 0) % COLORS.length];
const tint = (w) => `--tint:${cardColor(w)}`;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
// The demo keeps added photos in the browser, so it says where they are. The real app always serves them itself.
const photo = (key) => globalThis.photoAddress?.(key) ?? "/photos/" + key;

// "My" in square dots, "Watches" in thin lines: a sister to the Mortifee Digital logo.
const DOTS = { M: ["10001", "11011", "10101", "10001", "10001"], Y: ["10001", "01010", "00100", "00100", "00100"] };
const LINES = [["M0 0L5 20L11 5L17 20L22 0", 22], ["M0 20L9 0L18 20M3.600 12H14.400", 18], ["M0 0H16M8 0V20", 16], ["M15 0H0V20H15", 15], ["M0 0V20M16 0V20M0 10H16", 16], ["M0 0H14M0 10H14M0 20H14", 14], ["M14 0H0V10H14V20H0", 14]];
function logo() {
  let x = 1;
  const dots = ["M", "Y"].map((letter, n) => DOTS[letter].map((row, j) => [...row].map((on, i) => on === "1" ? `<rect x="${1 + n * 18 + i * 2.9}" y="${7.2 + j * 2.9}" width="2.1" height="2.1" style="--i:${(i + j * 2 + n * 3) % 9}"/>` : "").join("")).join("")).join("");
  x = 41;
  const lines = LINES.map(([d, width], i) => { const at = x; x += width + 7; return `<path pathLength="1" style="--i:${i}" transform="translate(${at} 1)" d="${d}"/>`; }).join("");
  return `<svg viewBox="0 0 ${x - 6} 22" aria-hidden="true"><g class="dots" fill="currentColor">${dots}</g><g class="lines" fill="none" stroke="currentColor">${lines}</g></svg>`;
}
document.querySelector(".logo").innerHTML = logo();

// The dial shared by the live clock and the drawn watches.
function face(color, minutes, live) {
  const hand = (angle, seconds, shape) => live
    ? `<g class="spin" data-lap="${seconds}">${shape}</g>`
    : `<g transform="rotate(${angle} 100 100)">${shape}</g>`;
  const line = (y1, y2, width, stroke) => `<line x1="100" y1="${y1}" x2="100" y2="${y2}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"/>`;
  const marks = (count, y1, y2, width, stroke, skip) => Array.from({ length: count }, (_, i) => skip(i) ? "" : `<g transform="rotate(${(i * 360) / count} 100 100)">${line(y1, y2, width, stroke)}</g>`).join("");
  const baton = (tip, width) => line(108, tip, width, "#f4f7fb") + line(88, tip + 5, width / 2.6, "#b8ffcf");
  return `<circle cx="100" cy="100" r="98" fill="url(#steel)"/><circle cx="100" cy="100" r="90" fill="#0b1220"/>
    <circle cx="100" cy="100" r="87" fill="${color}"/><circle cx="100" cy="100" r="87" fill="url(#shine)"/>
    ${marks(60, 17, 20, 0.9, "#ffffffb0", (i) => i % 5 === 0)}${marks(12, 20, 32, 5.5, "#f4f7fb", (i) => i === 3)}${marks(12, 21, 31, 2.4, "#b8ffcf", (i) => i === 3)}
    <rect x="152" y="90" width="26" height="20" rx="3" fill="#f4f7fb"/><text ${live ? 'class="today"' : ""} x="165" y="106" text-anchor="middle" font-size="16" font-weight="700" fill="#0b1220">${live ? "" : 8}</text>
    ${hand(minutes / 2, 43200, baton(55, 8))}${hand((minutes * 6) % 360, 3600, baton(30, 6))}
    ${live ? hand((minutes * 360) % 360, 60, line(124, 20, 1.8, "#ff8a4c")) : ""}<circle cx="100" cy="100" r="5.5" fill="#ff8a4c"/>`;
}
const drawnClock = () => `<svg viewBox="0 0 200 200" aria-hidden="true">${face(COLORS[0], 0, true)}</svg>`;
// A real watch's face: one picture holding the dial, three hands and the cap side by side (see dial.js).
function realClock(src, date) {
  const layer = (n, lap) => `<i ${lap ? `data-lap="${lap}"` : ""} style="background-image:url('${esc(src)}');background-position:${n * 25}% 0"></i>`;
  const [x, y, width, height, ink] = (date || "").split(",");
  const number = date ? `<svg viewBox="0 0 1 1"><text class="today" data-width="${width}" x="${x}" y="${Number(y) + height / 2}" font-size="${height / 0.7}" text-anchor="middle" fill="${esc(ink)}"></text></svg>` : "";
  return `<div class="clock" aria-hidden="true">${layer(0)}${number}${layer(1, 43200)}${layer(2, 3600)}${layer(3, 60)}${layer(4)}</div>`;
}
const liveClock = (top) => (top ? realClock(photo(top.face), top.face_date) : `<div class="clock drawn">${drawnClock()}</div>`);

// Sets the hands from the real time every second, so they stay right after the phone sleeps and with animations turned off.
function tick() {
  const now = new Date(), seconds = Math.floor((now - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 1000);
  for (const hand of document.querySelectorAll("[data-lap]")) hand.style.transform = `rotate(${((seconds % hand.dataset.lap) / hand.dataset.lap) * 360}deg)`;
  for (const number of document.querySelectorAll(".today")) {
    if (number.textContent === String(now.getDate())) continue;
    number.textContent = now.getDate();
    number.removeAttribute("textLength");
    const room = number.dataset.width * 0.84; // two figures have to fit where the photo may have had one
    if (room && number.getComputedTextLength() > room) { number.setAttribute("textLength", room); number.setAttribute("lengthAdjust", "spacingAndGlyphs"); }
  }
}
setInterval(tick, 1000);
// Stand-in for watches without a photo.
const drawnWatch = (id) => `<svg class="photo ready" viewBox="31 -4 146 208" aria-hidden="true">
  ${[STRAPS[id % STRAPS.length], "url(#strap)"].map((fill) => `<path d="M72 -5h56l5 60H67zM67 145h66l-5 60H72z" fill="${fill}"/>`).join("")}
  <rect x="163" y="92" width="11" height="16" rx="3" fill="url(#steel)"/>
  <g transform="translate(34 34) scale(.66)">${face(COLORS[id % COLORS.length], (id * 137) % 720)}</g></svg>`;
const picture = (w, alt) => w.photo
  ? `<img class="photo" data-cut="${esc(photo(w.photo))}" alt="${esc(alt)}">`
  : drawnWatch(w.id);

// Shows a photo with its plain background taken off, once that's ready.
async function setPhoto(img, src) {
  img.dataset.cut = src;
  const { src: shown, cut, ratio } = await cutOut(src);
  if (img.dataset.cut !== src) return; // another photo was picked meanwhile
  img.src = shown;
  img.style.setProperty("--ratio", ratio.toFixed(4));
  await img.decode().catch(() => {});
  if (img.dataset.cut !== src) return;
  img.classList.toggle("whole", !cut);
  img.classList.add("ready");
}
const setPhotos = (area) => { for (const img of area.querySelectorAll("img[data-cut]")) setPhoto(img, img.dataset.cut); };

function changePill(change, ending = "") {
  if (!change) return "";
  return `<span class="change ${change > 0 ? "up" : "down"}">${change > 0 ? "Up" : "Down"} ${money(Math.abs(change))}${ending}</span>`;
}
// eBay's own page of what this watch has sold for in the UK. Its rules don't let an app work out a value from its prices, so this is for looking.
// Every word has to match a listing, so with a reference number only the first word of the name (the make) goes in.
function soldPrices(w) {
  const words = w.reference ? `${w.name.split(/\s+/)[0]} ${w.reference}` : w.name;
  return `https://www.ebay.co.uk/sch/i.html?${new URLSearchParams({ _nkw: words, LH_Sold: 1, LH_Complete: 1, LH_PrefLoc: 1 })}`;
}
const gain = (w) => (w.worth != null && w.cost != null ? w.worth - w.cost : null);

function show(html, title) {
  app.innerHTML = html;
  document.title = title;
  tick();
  setPhotos(app);
  scrollTo(0, 0);
  app.querySelector("h1").focus({ preventScroll: true });
}

let homeScroll = 0;
let findNext = false;
function openFind() {
  const box = document.querySelector("#find");
  if (!box) return toast("Add a watch first, then you can search for it.");
  box.focus({ preventScroll: true });
  document.querySelector("#all").scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" });
}

const arrow = (d) => `<svg viewBox="0 0 27 27" aria-hidden="true"><path d="${d}"/></svg>`;
const PLACES = [-1, 1, -1.65, 1.78];
// Something standing on the hero's floor, with its reflection. `place` is how far from the middle: -1 is just left of the clock.
const standing = (place, style, look, link) => `<${link ? `a href="${link}"` : "div"} class="item" style="${style};--x:${place};--far:${Math.abs(place)}" ${link ? 'tabindex="-1"' : ""} aria-hidden="true"><div class="mirror">${look}</div><div class="thing">${look}</div></${link ? "a" : "div"}>`;

function homePage(watches) {
  const count = `${watches.length} ${watches.length === 1 ? "watch" : "watches"}`;
  const valued = watches.filter((w) => w.worth != null);
  const missing = watches.length - valued.length;
  const total = valued.reduce((t, w) => t + w.worth, 0);
  const change = watches.reduce((t, w) => t + (gain(w) ?? 0), 0);
  const top = watches.find((w) => w.face);
  // The clock in the middle, and up to four watches either side of it, the most valuable nearest.
  const beside = watches.filter((w) => w !== top).sort((a, b) => (b.worth ?? 0) - (a.worth ?? 0)).slice(0, 4);
  show(`<section class="stage">
      <div class="glow">${[[0, top], ...beside.map((w, i) => [PLACES[i], w])].map(([x, w]) => `<div class="light" style="${w ? tint(w) : "--tint:#1c5fa8"};--x:${x}"></div>`).join("")}</div>
      <div class="lineup">${beside.map((w, i) => standing(PLACES[i], tint(w), picture(w, ""), `#watch-${w.id}`)).reverse().join("")}${standing(0, top ? tint(top) : "--tint:#1c5fa8", liveClock(top), top && `#watch-${top.id}`)}</div>
      <div class="say"><p class="label">${valued.length ? "Collection value" : "My watches"}</p><h1 class="${watches.length ? "big" : ""}" tabindex="-1">${valued.length ? money(total) : watches.length ? count : "Nothing here yet"}</h1>
        <p class="under">${changePill(change, " on what you paid")}<span class="soft">${watches.length ? `${valued.length ? count : ""}${valued.length && missing ? ", " : ""}${missing ? `${missing} without a value yet` : ""}` : "Add your first watch to get started."}</span></p>
        ${watches.length ? "" : `<a class="button main" href="#add">Add a watch</a>`}</div>
    </section>
    ${watches.length ? `<section class="sec" id="all"><div class="head"><h2>All watches</h2>
      <label class="search"><svg viewBox="0 0 27 27" aria-hidden="true"><circle cx="12" cy="12" r="7.500"/><path d="M17.500 17.500L24 24"/></svg><input type="search" id="find" aria-label="Find a watch" placeholder="Find a watch" autocomplete="off"></label></div>
    <div class="grid">${watches.map((w) => `<a class="card" style="${tint(w)}" href="#watch-${w.id}" data-find="${esc(`${w.name} ${w.reference}`.toLowerCase())}"><div class="case">${picture(w, "")}</div>
      <h3>${esc(w.name)}</h3><p>${w.worth == null ? "No value yet" : `<strong>${money(w.worth)}</strong>`}${changePill(gain(w))}</p></a>`).join("")}<a class="card new" href="#add"><div class="case">${arrow("M13.500 4v19M4 13.500h19")}</div><h3>Add a watch</h3></a></div>
    <p id="none" class="soft" hidden>No watches match that.</p>
    <p class="row"><a class="button" href="/api/export.csv" download>Save my list as a spreadsheet</a></p></section>` : ""}`, "My Watches");

  document.querySelector("#find")?.addEventListener("input", (e) => {
    const typed = e.target.value.toLowerCase().trim().split(/\s+/);
    let hits = 0;
    for (const card of app.querySelectorAll(".card:not(.new)")) {
      card.hidden = !typed.every((word) => card.dataset.find.includes(word));
      if (!card.hidden) hits++;
    }
    app.querySelector(".new").hidden = typed[0] !== "";
    document.querySelector("#none").hidden = hits > 0;
  });
  app.querySelector(".grid")?.addEventListener("click", (e) => {
    const card = e.target.closest(".card:not(.new)");
    if (!card) return;
    homeScroll = scrollY;
    card.querySelector(".photo").style.viewTransitionName = "photo";
  });
  scrollTo(0, homeScroll); // come back to the same place in a long list
  homeScroll = 0;
  if (findNext) openFind();
  findNext = false;
}

// "Case: 40mm steel" becomes a row of its own. Anything else stays as it was typed.
function details(text) {
  let html = "", rows = "", plain = [];
  const flushRows = () => { if (rows) html += `<dl class="list">${rows}</dl>`; rows = ""; };
  const flushPlain = () => { if (plain.join("").trim()) html += `<p class="notes">${esc(plain.join("\n").trim())}</p>`; plain = []; };
  for (const line of text.split(/\r?\n/)) {
    const pair = line.match(/^([A-Z][^:.]{1,26}): +(\S.*)$/);
    if (pair) { flushPlain(); rows += `<div><dt>${esc(pair[1])}</dt><dd>${esc(pair[2])}</dd></div>`; } else { if (line.trim()) flushRows(); plain.push(line); }
  }
  flushRows();
  flushPlain();
  return html;
}

function watchPage(w) {
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  show(`<article class="watch" style="${tint(w)}"><div class="plinth"><div class="light"></div><div class="mirror"></div>${picture(w, `Photo of ${w.name}`)}
      ${w.photos.length > 1 ? `<div class="thumbs">${w.photos.map((key, i) => `<button type="button" data-key="${esc(key)}" aria-label="Show photo ${i + 1} of ${w.photos.length}" aria-pressed="${!i}"><img data-cut="${esc(photo(key))}" alt=""></button>`).join("")}</div>` : ""}</div>
    <div class="facts"><a class="back" href="#home">${arrow("M17 5l-8.500 8.500L17 22")}All watches</a>
      <h1 tabindex="-1">${esc(w.name)}</h1>
      <p class="soft">Worth now</p><div class="big">${w.worth == null ? "Not set" : money(w.worth)}</div>
      ${changePill(gain(w), " since you bought it")}
      <dl class="list">${row("You paid", money(w.cost))}${row("Bought on", date(w.bought))}${w.reference ? row("Reference number", esc(w.reference)) : ""}${w.prices.length ? row("Value last updated", date(w.prices[0].date)) : ""}</dl>
      <div class="row"><a class="button main" href="#edit-${w.id}">Change details or value</a>
        <a class="button" href="${esc(soldPrices(w))}" target="_blank" rel="noopener noreferrer">See sold prices on eBay</a>
        ${w.link ? `<a class="button" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">See its web page</a>` : ""}
        ${w.face ? `<button type="button" class="button" id="untop">Stop using as the clock</button>` : w.photo ? `<button type="button" class="button" id="top">Use as the clock</button>` : ""}</div>
    </div></article>
    <div class="white"><div class="halves ${w.details ? "" : "one"}">
    ${w.details ? `<section><h2>Details</h2>${details(w.details)}</section>` : ""}
    <div><section><h2>Receipt</h2>
      <p class="soft">${w.receipt ? esc(w.receipt_name) : "Keep a photo or PDF of the receipt with this watch."}</p>
      <div class="row">${w.receipt ? `<a class="button" href="/api/watches/${w.id}/receipt" download>Download receipt</a>` : ""}
        <label class="button file"><span>${w.receipt ? "Replace it" : "Add a receipt"}</span><input type="file" id="receipt" aria-label="${w.receipt ? "Replace the receipt" : "Add a receipt"}"></label>
        ${w.receipt ? `<button type="button" class="button danger" id="no-receipt">Remove receipt</button>` : ""}</div></section>
    ${w.prices.length > 1 ? `<section><h2>Past values</h2><dl class="list">${w.prices.map((p) => row(date(p.date), money(p.amount))).join("")}</dl></section>` : ""}</div></div></div>`, w.name);
  const main = app.querySelector(".plinth > .photo"), mirror = app.querySelector(".plinth .mirror");
  // The reflection copies whichever photo is showing. Photos that keep their background hang on the wall instead, with no reflection.
  const reflect = () => mirror.replaceChildren(Object.assign(main.cloneNode(true), { alt: "" }));
  main.addEventListener("load", reflect);
  if (!w.photo) reflect();
  new MutationObserver(reflect).observe(main, { attributes: true, attributeFilter: ["class"] });
  app.querySelector(".thumbs")?.addEventListener("click", (e) => {
    const chosen = e.target.closest("button");
    if (!chosen) return;
    setPhoto(main, photo(chosen.dataset.key)).then(() => { if (!calm.matches) main.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 250, easing: "ease-out" }); });
    for (const b of chosen.parentNode.children) b.setAttribute("aria-pressed", b === chosen);
  });
  // Does the job, says how it went, then shows the page again.
  const act = (button, label, work) => async () => {
    const before = button.textContent;
    button.textContent = label;
    button.closest("button, label").toggleAttribute("disabled", true);
    try { if ((await work()) !== false) return render(); } catch (e) { toast(e.message); }
    button.textContent = before;
    button.closest("button, label").toggleAttribute("disabled", false);
  };
  const on = (id, label, work) => { const b = app.querySelector(id); if (b) b.onclick = act(b, label, work); };
  on("#top", "Reading the dial…", async () => {
    const shown = main.dataset.cut;
    const face = await makeFace([shown, ...w.photos.map(photo).filter((src) => src !== shown)]);
    if (!face) throw new Error("The app couldn't pick out the hands in these photos. A photo taken straight from the front works best.");
    const src = URL.createObjectURL(face.picture);
    const yes = await ask(`Use ${w.name} as the clock?`, "This is how it will look, showing the right time.", "Yes, use it", "No thanks", realClock(src, face.date));
    URL.revokeObjectURL(src);
    if (!yes) return false;
    await api(`watches/${w.id}/face`, { method: "PUT", headers: { "Content-Type": face.picture.type, "X-Face-Date": face.date }, body: face.picture });
    toast("Done. It's now the clock you see first.");
  });
  on("#untop", "Changing…", () => api(`watches/${w.id}/face`, { method: "DELETE" }));
  on("#no-receipt", "Removing…", async () => (await ask("Remove this receipt?", "This can't be undone.", "Yes, remove it", "No, keep it")) && api(`watches/${w.id}/receipt`, { method: "DELETE" }));
  const receipt = app.querySelector("#receipt");
  receipt.onchange = () => {
    const file = receipt.files[0];
    if (file) act(receipt.previousElementSibling, "Saving…", async () => {
      if (file.size > 15e6) { receipt.value = ""; throw new Error("That file is too big. The limit is 15 MB."); }
      await api(`watches/${w.id}/receipt`, { method: "PUT", headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) }, body: file });
      toast("Receipt saved");
    })();
  };
}

// A yes or no question. Anything but the yes button means no.
function ask(title, text, yes, no, extra = "") {
  const box = document.querySelector("#confirm");
  box.querySelector("h2").textContent = title;
  box.querySelector("p").textContent = text;
  box.querySelector("#confirm-extra").innerHTML = extra;
  const [noButton, yesButton] = box.querySelectorAll("button");
  noButton.textContent = no;
  yesButton.textContent = yes;
  yesButton.className = `button ${extra ? "main" : "danger fill"}`;
  box.returnValue = "";
  box.showModal();
  tick();
  return new Promise((done) => { box.onclose = () => done(box.returnValue === "yes"); });
}

// Tries each photo until one gives a working clock face.
async function makeFace(sources) {
  for (const src of sources) {
    const bitmap = await createImageBitmap(await (await fetch(src)).blob());
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height)), width = Math.round(bitmap.width * scale), height = Math.round(bitmap.height * scale);
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const pen = canvas.getContext("2d");
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, width, height);
    pen.drawImage(bitmap, 0, 0, width, height);
    const face = await new Promise((done, fail) => {
      const worker = new Worker("/dial.js", { type: "module" });
      worker.onmessage = (e) => { worker.terminate(); done(e.data); };
      worker.onerror = () => { worker.terminate(); fail(new Error("That didn't work. Please try a different photo.")); };
      worker.postMessage({ data: pen.getImageData(0, 0, width, height).data, width, height });
    });
    if (!face) continue;
    Object.assign(canvas, { width: face.width, height: face.height });
    pen.putImageData(new ImageData(face.data, face.width), 0, 0);
    return { date: face.date, picture: await new Promise((done) => canvas.toBlob(done, "image/webp", 0.9)) };
  }
  return null;
}

function editPage(w) {
  const back = w ? `#watch-${w.id}` : "#home";
  const field = (name, label, attrs = "", hint = "") => `<label>${label}${hint ? `<small>${hint}</small>` : ""}<input name="${name}" value="${esc(w?.[name])}" ${attrs}></label>`;
  const chosen = cardColor(w).toLowerCase();
  const palette = PALETTE.some(([, value]) => value === chosen) ? PALETTE : [...PALETTE, ["Your colour", chosen]];
  show(`<form class="edit" novalidate style="${tint(w)}">
      <div class="plinth"><div class="light"></div><div id="preview">${w ? picture(w, "Current photo") : drawnWatch(0)}</div>
        <label class="button file">${w?.photo ? "Change photo" : "Add your own photo"}<input type="file" name="file" accept="image/*"></label></div>
      <div class="facts"><a class="back" href="${back}">${arrow("M17 5l-8.500 8.500L17 22")}Go back</a>
      <h1 tabindex="-1">${w ? "Change this watch" : "Add a watch"}</h1>
      <div class="parts">
      <section>${field("link", "Link to the watch on a website", 'type="url" inputmode="url" placeholder="https://"', "The maker's page or a shop's. Paste it, then press the button to fill in the photos and details.")}
        <button type="button" class="button" id="lookup">Fill in from the link</button>
        <fieldset id="found" hidden><legend>Photos to keep<small>Untick any you don't want. The first one ticked is the main photo.</small></legend><div class="choices"></div></fieldset></section>
      <section>${field("name", "Name of the watch", 'maxlength="200" autocomplete="off"')}
        ${field("reference", "Reference number", 'maxlength="100" autocomplete="off"', "Often on the papers or case back.")}</section>
      <section><div class="pair">${field("cost", "What you paid (£)", 'type="number" min="0" step="any" inputmode="decimal"')}${field("bought", "Date you bought it", 'type="date"')}</div>
        ${field("worth", "What it's worth now (£)", 'type="number" min="0" step="any" inputmode="decimal"', "Leave blank if you're not sure.")}</section>
      <section><fieldset><legend>Background colour<small>The light behind this watch.</small></legend>
        <div class="swatches">${palette.map(([label, value]) => `<label style="--c:${value}"><input type="radio" name="color" value="${value}" aria-label="${label}" ${value === chosen ? "checked" : ""}></label>`).join("")}
          <label class="own" style="--c:${esc(chosen)}"><input type="color" id="own" value="${esc(chosen)}" aria-label="Choose your own colour"><span>Pick your own</span></label></div></fieldset></section>
      <section><label>Details and notes<small>Start a line with a word and a colon, such as “Case: 40mm steel”, and it gets its own row.</small><textarea name="details" maxlength="10000">${esc(w?.details)}</textarea></label></section>
      </div>
      <p id="message" role="alert"></p>
      <div class="row savebar"><button class="button main" id="save">Save</button></div>
      ${w ? `<button type="button" class="button danger" id="remove">Remove this watch</button>` : ""}</div>
    </form>`, w ? `Change ${w.name}` : "Add a watch");

  const form = app.querySelector("form");
  const f = form.elements;
  const message = app.querySelector("#message");
  const preview = app.querySelector("#preview");
  const atFirst = [...preview.childNodes];
  const foundBox = app.querySelector("#found");
  let images = []; // the website photos still ticked
  let color = w?.color ?? ""; // blank until one is picked, so each new watch still gets its own
  form.addEventListener("input", (e) => {
    if (e.target.name !== "color" && e.target.id !== "own") return;
    color = e.target.value;
    form.style.setProperty("--tint", color);
    if (e.target.id !== "own") return;
    e.target.parentNode.style.setProperty("--c", color);
    for (const radio of form.querySelectorAll("[name=color]")) radio.checked = radio.value === color;
  });
  let savedId = w?.id;
  const setPreview = (sources, alt) => {
    preview.replaceChildren(...sources.map((src, i) => Object.assign(new Image(), { src, className: "photo ready whole", alt: sources.length > 1 ? `${alt} ${i + 1}` : alt, referrerPolicy: "no-referrer" })));
    if (sources.length === 1 && sources[0].startsWith("blob:")) setPhoto(preview.firstChild, sources[0]); // other sites' photos can't be read until they're saved
  };
  function offerPhotos(links) {
    images = links;
    foundBox.hidden = !links.length;
    foundBox.lastElementChild.innerHTML = links.map((src, i) => `<label><input type="checkbox" value="${esc(src)}" aria-label="Keep photo ${i + 1} of ${links.length}" checked><img src="${esc(src)}" alt="" referrerpolicy="no-referrer"></label>`).join("");
    if (links.length) setPreview(links, "Photo from the website");
  }
  foundBox.onchange = () => {
    images = [...foundBox.querySelectorAll(":checked")].map((box) => box.value);
    if (images.length) setPreview(images, "Photo from the website");
    else preview.replaceChildren(...atFirst);
  };
  async function busy(button, label, work) {
    const before = button.textContent;
    button.disabled = true;
    button.textContent = label;
    message.textContent = "";
    try { await work(); } catch (e) { message.textContent = e.message; message.scrollIntoView({ block: "center" }); }
    button.disabled = false;
    button.textContent = before;
  }

  app.querySelector("#lookup").onclick = (e) => busy(e.target, "Reading the page…", async () => {
    const found = await send("POST", "lookup", { link: f.link.value.trim() });
    for (const key of ["name", "reference", "details"]) if (!f[key].value.trim()) f[key].value = found[key];
    const count = found.images.length;
    if (count && !f.file.files.length) offerPhotos(found.images);
    toast(count ? `Filled in, with ${count === 1 ? "1 photo" : `${count} photos`}. Please check it looks right.` : "There was no photo on that page, but you can add your own.");
  });
  f.file.onchange = () => {
    if (!f.file.files[0]) return;
    offerPhotos([]);
    setPreview([URL.createObjectURL(f.file.files[0])], "Your photo");
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    busy(app.querySelector("#save"), "Saving…", async () => {
      for (const [key, label] of [["cost", "What you paid"], ["worth", "What it's worth"], ["bought", "The date"]])
        if (f[key].validity.badInput) throw new Error(`${label} doesn't look right. Please check it.`);
      const photo = f.file.files[0] && (await shrink(f.file.files[0]));
      const body = { images, color, today: today() };
      for (const key of ["name", "link", "cost", "bought", "worth", "reference", "details"]) body[key] = f[key].value;
      const saved = await send(savedId ? "PUT" : "POST", savedId ? `watches/${savedId}` : "watches", body);
      savedId = saved.id; // if the photo upload fails, pressing Save again must not add a second watch
      if (photo) await api(`watches/${savedId}/photo`, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: photo });
      if (images.length && !saved.photoFailed) await shrinkCopies(savedId);
      toast(saved.photoFailed ? "Saved, but the photo couldn't be copied. You can add your own." : "Saved");
      location.hash = `#watch-${savedId}`;
    });
  };
  app.querySelector("#remove")?.addEventListener("click", (e) => {
    ask(`Remove ${w.name}?`, "This can't be undone.", "Yes, remove it", "No, keep it").then((yes) => yes && busy(e.target, "Removing…", async () => {
      await api(`watches/${w.id}`, { method: "DELETE" });
      toast(`${w.name} was removed`);
      location.hash = "#home";
    }));
  });
}

// Phone photos are huge: 1600 pixels is plenty for the screen and saves quickly.
async function shrink(file, type = "image/jpeg") {
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw new Error("That photo couldn't be opened. Please try a different one."); }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const pen = canvas.getContext("2d");
  if (type === "image/jpeg") { pen.fillStyle = "#fff"; pen.fillRect(0, 0, canvas.width, canvas.height); }
  pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("That photo couldn't be opened."))), type, 0.88));
}

// Website photos can be 4 MB each, too slow for a long list on a phone. WebP keeps see-through backgrounds.
async function shrinkCopies(id) {
  const { photos } = await api(`watches/${id}`);
  await Promise.all(photos.map(async (key) => {
    try {
      const big = await (await fetch(photo(key), { cache: "no-store" })).blob();
      if (big.size < 400e3) return;
      const small = await shrink(big, "image/webp");
      if (small.size < big.size) await api(`photos/${key}`, { method: "PUT", headers: { "Content-Type": small.type }, body: small });
    } catch (e) { console.warn("kept the full-size photo", e); }
  }));
}

function draw(page, paint) {
  const apply = () => { document.body.dataset.page = page; paint(); scrolled(); };
  if (document.startViewTransition && !calm.matches) document.startViewTransition(apply);
  else apply();
}

async function render() {
  const here = location.hash;
  const [, page, id] = here.match(/^#\/?([a-z]*)(?:[-/](\d+))?/) ?? []; // older links look like #/watch/3
  try {
    if (page === "add") return draw("edit", () => editPage());
    const known = id && (page === "edit" || page === "watch");
    const data = await api(known ? `watches/${id}` : "watches");
    if (location.hash !== here) return;
    if (known) draw(page, () => (page === "edit" ? editPage(data) : watchPage(data)));
    else draw("home", () => homePage(data));
  } catch (e) {
    draw("error", () => show(`<section class="sec"><h1 tabindex="-1">Something's not right</h1><p class="soft">${esc(e.message)}</p><a class="button main" href="#home">Go to my watches</a></section>`, "My Watches"));
  }
}

const scrolled = () => document.querySelector("#bar").classList.toggle("solid", scrollY > 60);
addEventListener("scroll", scrolled, { passive: true });
// The logo draws itself once a visit, not every time.
try {
  if (!sessionStorage.opened && !location.hash.match(/\d|add/)) { document.documentElement.classList.add("opening"); setTimeout(() => document.documentElement.classList.remove("opening"), 2300); }
  sessionStorage.opened = 1;
} catch { /* no storage: skip the opening */ }
document.querySelector(".logo").onclick = () => { if (document.body.dataset.page === "home") scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" }); };
document.querySelector("#go-find").onclick = () => {
  if (document.body.dataset.page === "home") return openFind();
  findNext = true;
  location.hash = "#home";
};
history.scrollRestoration = "manual";
addEventListener("hashchange", render);
render();

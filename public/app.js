const app = document.querySelector("#app");
const toastBox = document.querySelector("#toast");
const pounds = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const money = (n) => (n == null ? "Not set" : pounds.format(n));
const date = (d) => (d ? new Date(d + "T00:00").toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" }) : "Not set");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in local time

async function api(path, options) {
  let res;
  try { res = await fetch("/api/" + path, options); } catch { throw new Error("Can't reach the app. Check that it's running, then try again."); }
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
const liveClock = (top) => (top ? realClock(`/photos/${top.face}`, top.face_date) : drawnClock());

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
const drawnWatch = (id) => `<svg class="photo" viewBox="0 0 200 200" aria-hidden="true">
  ${[STRAPS[id % STRAPS.length], "url(#strap)"].map((fill) => `<path d="M72 -5h56l5 60H67zM67 145h66l-5 60H72z" fill="${fill}"/>`).join("")}
  <rect x="163" y="92" width="11" height="16" rx="3" fill="url(#steel)"/>
  <g transform="translate(34 34) scale(.66)">${face(COLORS[id % COLORS.length], (id * 137) % 720)}</g></svg>`;
const picture = (w, alt) => w.photo
  ? `<img class="photo" src="/photos/${esc(w.photo)}" alt="${esc(alt)}" loading="lazy">`
  : drawnWatch(w.id);

function changePill(change, ending = "") {
  if (!change) return "";
  return `<span class="pill ${change > 0 ? "up" : "down"}">${change > 0 ? "▲ Up" : "▼ Down"} ${money(Math.abs(change))}${ending}</span>`;
}
const gain = (w) => (w.worth != null && w.cost != null ? w.worth - w.cost : null);

function show(html, title) {
  app.innerHTML = html;
  document.title = title;
  tick();
  scrollTo(0, 0);
  app.querySelector("h1").focus({ preventScroll: true });
}

let homeScroll = 0;
let findNext = false;
function openFind() {
  const box = document.querySelector("#find");
  if (!box) return toast("Add a watch first, then you can search for it.");
  box.focus();
  box.scrollIntoView({ block: "center" });
}

function homePage(watches) {
  const count = `${watches.length} ${watches.length === 1 ? "watch" : "watches"}`;
  const valued = watches.filter((w) => w.worth != null);
  const missing = watches.length - valued.length;
  const total = valued.reduce((t, w) => t + w.worth, 0);
  const change = watches.reduce((t, w) => t + (gain(w) ?? 0), 0);
  show(`<header class="hero glass">${liveClock(watches.find((w) => w.face))}<h1 tabindex="-1">My Watches</h1>
    <div>${watches.length ? `<p class="soft">${valued.length ? "Collection value" : "In the collection"}</p><div class="big">${valued.length ? money(total) : count}</div>
      ${changePill(change, " on what you paid")}
      <p class="soft" style="margin-top:12px">${valued.length ? count : ""}${valued.length && missing ? ", " : ""}${missing ? `${missing} without a value yet` : ""}</p>`
    : `<p class="soft" style="margin-bottom:18px">Nothing here yet. Add your first watch to get started.</p><a class="button main" href="#/add">Add a watch</a>`}</div></header>
    ${watches.length ? `<label class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg><input type="search" id="find" aria-label="Find a watch" placeholder="Find a watch" autocomplete="off"></label>
    <div class="grid">${watches.map((w) => `<a class="card glass" style="${tint(w)}" href="#/watch/${w.id}" data-find="${esc(`${w.name} ${w.reference}`.toLowerCase())}">${picture(w, "")}
      <div><h2>${esc(w.name)}</h2>${w.worth == null ? `<strong class="none">No value yet</strong>` : `<strong>${money(w.worth)}</strong>`}${changePill(gain(w))}</div></a>`).join("")}</div>
    <p id="none" class="soft" hidden>No watches match that.</p>
    <p class="row"><a class="button" href="/api/export.csv" download>Save my list as a spreadsheet</a></p>` : ""}`, "My Watches");
  document.querySelector("#find")?.addEventListener("input", (e) => {
    const words = e.target.value.toLowerCase().split(/\s+/);
    let hits = 0;
    for (const card of app.querySelectorAll(".card")) {
      card.hidden = !words.every((word) => card.dataset.find.includes(word));
      if (!card.hidden) hits++;
    }
    document.querySelector("#none").hidden = hits > 0;
  });
  app.querySelector(".grid")?.addEventListener("click", (e) => {
    const card = e.target.closest(".card");
    if (!card) return;
    homeScroll = scrollY;
    card.querySelector(".photo").style.viewTransitionName = "photo";
  });
  scrollTo(0, homeScroll); // come back to the same place in a long list
  homeScroll = 0;
  if (findNext) openFind();
  findNext = false;
}

function watchPage(w) {
  const row = (label, value, cls = "") => `<div class="${cls}"><dt>${label}</dt><dd>${value}</dd></div>`;
  show(`<a class="button back" href="#/">← All watches</a>
    <article class="watch" style="${tint(w)}"><div class="shots">${picture(w, `Photo of ${w.name}`)}
      ${w.photos.length > 1 ? `<div class="thumbs">${w.photos.map((key, i) => `<button type="button" data-key="${esc(key)}" aria-label="Show photo ${i + 1} of ${w.photos.length}" aria-pressed="${!i}"><img src="/photos/${esc(key)}" alt=""></button>`).join("")}</div>` : ""}</div><div>
      <h1 tabindex="-1">${esc(w.name)}</h1>
      <p class="soft">Worth now</p><div class="big">${w.worth == null ? "Not set" : money(w.worth)}</div>
      ${changePill(gain(w), " since you bought it")}
      <dl class="tiles">${row("You paid", money(w.cost), "glass")}${row("Bought on", date(w.bought), "glass")}${w.reference ? row("Reference number", esc(w.reference), "glass wide") : ""}
        ${w.prices.length ? row("Value last updated", date(w.prices[0].date), "glass wide") : ""}</dl>
      <div class="row"><a class="button main" href="#/edit/${w.id}">Change details or value</a>
        ${w.link ? `<a class="button" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer">See its web page</a>` : ""}
        ${w.face ? `<button type="button" class="button" id="untop">Take it off the top of the page</button>` : w.photo ? `<button type="button" class="button" id="top">Use as the clock at the top</button>` : ""}</div>
    </div></article>
    ${w.details ? `<section class="glass panel"><h2>Details</h2><p class="details">${esc(w.details)}</p></section>` : ""}
    <section class="glass panel"><h2>Receipt</h2>
      ${w.receipt ? `<p class="details">${esc(w.receipt_name)}</p>` : `<p class="soft details">Keep a photo or PDF of the receipt with this watch.</p>`}
      <div class="row">${w.receipt ? `<a class="button" href="/api/watches/${w.id}/receipt" download>Download receipt</a>` : ""}
        <label class="button file"><span>${w.receipt ? "Replace it" : "Add a receipt"}</span><input type="file" id="receipt" aria-label="${w.receipt ? "Replace the receipt" : "Add a receipt"}"></label>
        ${w.receipt ? `<button type="button" class="button danger" id="no-receipt">Remove receipt</button>` : ""}</div></section>
    ${w.prices.length > 1 ? `<section class="glass panel"><h2>Past values</h2><dl>${w.prices.map((p) => row(date(p.date), money(p.amount))).join("")}</dl></section>` : ""}`, w.name);
  app.querySelector(".thumbs")?.addEventListener("click", (e) => {
    const chosen = e.target.closest("button");
    if (!chosen) return;
    app.querySelector(".shots > .photo").src = `/photos/${chosen.dataset.key}`;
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
    const shown = app.querySelector(".shots > .photo").getAttribute("src");
    const face = await makeFace([shown, ...w.photos.map((key) => `/photos/${key}`).filter((src) => src !== shown)]);
    if (!face) throw new Error("The app couldn't pick out the hands in these photos. A photo taken straight from the front works best.");
    const src = URL.createObjectURL(face.picture);
    const yes = await ask(`Put ${w.name} at the top?`, "This is how it will look, showing the right time.", "Yes, use it", "No thanks", realClock(src, face.date));
    URL.revokeObjectURL(src);
    if (!yes) return false;
    await api(`watches/${w.id}/face`, { method: "PUT", headers: { "Content-Type": face.picture.type, "X-Face-Date": face.date }, body: face.picture });
    toast("Done. It's now the clock at the top of your watches.");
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
  yesButton.className = `button ${extra ? "main" : "danger"}`;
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
  const back = w ? `#/watch/${w.id}` : "#/";
  const field = (name, label, attrs = "", hint = "") => `<label>${label}${hint ? `<small>${hint}</small>` : ""}<input name="${name}" value="${esc(w?.[name])}" ${attrs}></label>`;
  const chosen = cardColor(w).toLowerCase();
  const palette = PALETTE.some(([, value]) => value === chosen) ? PALETTE : [...PALETTE, ["Your colour", chosen]];
  show(`<a class="button back" href="${back}">← Go back</a>
    <h1 tabindex="-1">${w ? "Change this watch" : "Add a watch"}</h1>
    <form class="edit" novalidate style="${tint(w)}">
      <section class="glass">${field("link", "Link to the watch on a website", 'type="url" inputmode="url" placeholder="https://"', "The maker's page or a shop's. Paste it, then press the button to fill in the photos and details.")}
        <button type="button" class="button" id="lookup">Fill in from the link</button></section>
      <section class="glass"><div class="picker"><div id="preview">${w?.photo ? `<img src="/photos/${esc(w.photo)}" alt="Current photo">` : drawnWatch(w?.id ?? 0)}</div>
        <label class="button">${w?.photo ? "Change photo" : "Add your own photo"}<input type="file" name="file" accept="image/*"></label></div>
        ${field("name", "Name of the watch", 'maxlength="200" autocomplete="off"')}</section>
      <section class="glass"><div class="pair">${field("cost", "What you paid (£)", 'type="number" min="0" step="any" inputmode="decimal"')}${field("bought", "Date you bought it", 'type="date"')}</div>
        ${field("worth", "What it's worth now (£)", 'type="number" min="0" step="any" inputmode="decimal"', "Leave blank if you're not sure.")}</section>
      <section class="glass"><fieldset><legend>Background colour<small>Shown behind this watch on its card.</small></legend>
        <div class="swatches">${palette.map(([label, value]) => `<label style="--c:${value}"><input type="radio" name="color" value="${value}" aria-label="${label}" ${value === chosen ? "checked" : ""}></label>`).join("")}
          <label class="own" style="--c:${esc(chosen)}"><input type="color" id="own" value="${esc(chosen)}" aria-label="Choose your own colour"><span>Pick your own</span></label></div></fieldset></section>
      <section class="glass">${field("reference", "Reference number", 'maxlength="100" autocomplete="off"', "Often on the papers or case back.")}
        <label>Details and notes<textarea name="details" maxlength="10000">${esc(w?.details)}</textarea></label></section>
      <p id="message" role="alert"></p>
      <button class="button main savebar" id="save">Save</button>
      ${w ? `<button type="button" class="button danger" id="remove">Remove this watch</button>` : ""}
    </form>`, w ? `Change ${w.name}` : "Add a watch");

  const form = app.querySelector("form");
  const f = form.elements;
  const message = app.querySelector("#message");
  const preview = app.querySelector("#preview");
  let images = [];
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
  const setPreview = (sources, alt) => preview.replaceChildren(...sources.map((src, i) =>
    Object.assign(new Image(), { src, alt: sources.length > 1 ? `${alt} ${i + 1}` : alt, referrerPolicy: "no-referrer" })));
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
    if (count && !f.file.files.length) { images = found.images; setPreview(images, "Photo from the website"); }
    toast(count ? `Filled in, with ${count === 1 ? "1 photo" : `${count} photos`}. Please check it looks right.` : "There was no photo on that page, but you can add your own.");
  });
  f.file.onchange = () => {
    if (!f.file.files[0]) return;
    images = [];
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
      location.hash = `#/watch/${savedId}`;
    });
  };
  app.querySelector("#remove")?.addEventListener("click", (e) => {
    ask(`Remove ${w.name}?`, "This can't be undone.", "Yes, remove it", "No, keep it").then((yes) => yes && busy(e.target, "Removing…", async () => {
      await api(`watches/${w.id}`, { method: "DELETE" });
      toast(`${w.name} was removed`);
      location.hash = "#/";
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
      const big = await (await fetch(`/photos/${key}`, { cache: "no-store" })).blob();
      if (big.size < 400e3) return;
      const small = await shrink(big, "image/webp");
      if (small.size < big.size) await api(`photos/${key}`, { method: "PUT", headers: { "Content-Type": small.type }, body: small });
    } catch (e) { console.warn("kept the full-size photo", e); }
  }));
}

function draw(page, paint) {
  const apply = () => {
    document.body.dataset.page = page;
    const home = document.querySelector('#bar a[href="#/"]');
    page === "home" ? home.setAttribute("aria-current", "page") : home.removeAttribute("aria-current");
    paint();
  };
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(apply);
  else apply();
}

async function render() {
  const here = location.hash;
  const [, page, id] = here.split("/");
  try {
    if (page === "add") return draw("edit", () => editPage());
    const known = id && (page === "edit" || page === "watch");
    const data = await api(known ? `watches/${encodeURIComponent(id)}` : "watches");
    if (location.hash !== here) return;
    if (known) draw(page, () => (page === "edit" ? editPage(data) : watchPage(data)));
    else draw("home", () => homePage(data));
  } catch (e) {
    draw("error", () => show(`<h1 tabindex="-1">Something's not right</h1><p>${esc(e.message)}</p><a class="button main" href="#/">Go to my watches</a>`, "My Watches"));
  }
}
document.querySelector("#go-find").onclick = () => {
  if (document.body.dataset.page === "home") return openFind();
  findNext = true;
  location.hash = "#/";
};
history.scrollRestoration = "manual";
addEventListener("hashchange", render);
render();

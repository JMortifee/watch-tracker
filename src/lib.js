// Error whose message is safe and useful to show to the person using the app.
export class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function webLink(value) {
  let url;
  try { url = new URL(value); } catch { throw new UserError("That web link doesn't look right. It should start with https://"); }
  // Public names only, so a link can't be used to reach devices on the home network.
  if (!/^https?:$/.test(url.protocol) || !/\.[a-z][a-z0-9-]*$/i.test(url.hostname) || /\.(local|internal|lan|home)$/i.test(url.hostname))
    throw new UserError("That web link doesn't look right. It should start with https://");
  return url.href;
}

export const MAX_PHOTOS = 5;
const color = (value) => {
  if (value && !/^#[0-9a-f]{6}$/i.test(value)) throw new UserError("That colour doesn't look right.");
  return value || "";
};
const text = (value, max) => String(value ?? "").trim().slice(0, max);

function money(value, label) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new UserError(`${label} should be a number, like 2500.`);
  return n;
}

function day(value) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) throw new UserError("That date doesn't look right.");
  return value;
}

export function cleanWatch(body) {
  const name = text(body.name, 200);
  if (!name) throw new UserError("Please give the watch a name.");
  return {
    name,
    reference: text(body.reference, 100),
    cost: money(body.cost, "The price you paid"),
    worth: money(body.worth, "What it's worth"),
    bought: day(body.bought),
    today: day(body.today) ?? new Date().toISOString().slice(0, 10),
    link: text(body.link, 2000) && webLink(text(body.link, 2000)),
    details: text(body.details, 10000),
    color: color(body.color),
    images: [body.images ?? []].flat().slice(0, MAX_PHOTOS).map((link) => webLink(text(link, 4000))),
  };
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", reg: "®", trade: "™" };
const plain = (s) => String(s ?? "")
  .replace(/<[^>]*>/g, " ")
  .replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex, dec, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? all;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  })
  .replace(/\s+/g, " ").trim();

function findProduct(node) {
  if (!node || typeof node !== "object") return null;
  if (!Array.isArray(node) && [node["@type"]].flat().some((t) => /Product(Group)?$/.test(t))) return node;
  for (const child of Object.values(node)) {
    const found = findProduct(child);
    if (found) return found;
  }
  return null;
}

const squash = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
// Pages often shorten M0A10882 to 10882, so a long run of digits counts as a match too.
function mentions(place, reference) {
  const ref = squash(reference);
  if (ref.length < 5) return 0;
  if (squash(place).includes(ref)) return 2;
  const digits = ref.match(/\d{5,}/g)?.at(-1);
  return digits && squash(place).includes(digits) ? 1 : 0;
}

// Shops often publish their own stock code as the product code. The maker's reference is the one the rest of the page keeps repeating.
function findReference(published, places) {
  const words = places.flatMap((place) => place.split(/[\s_/]+|-(?=\D)|(?<=\D)-/))
    .map((word) => word.replace(/\.(jpe?g|png|webp|avif|html?)$/i, "").replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, "").toUpperCase())
    .filter((word) => /^(?=.*[a-z])(?=(?:.*\d){3})[a-z0-9.-]{6,25}$/i.test(word));
  const score = (code) => places.reduce((sum, place) => sum + mentions(place, code), 0);
  let best = published[0] ?? "";
  for (const code of published) if (score(code) > score(best)) best = code;
  for (const word of new Set(words)) if (score(word) > Math.max(2, score(best))) best = word;
  return best;
}

// Other photos of the same watch: the file name or description has to mention its reference, which leaves out logos and similar watches.
function findImages(html, base, main, reference) {
  const page = html.replace(/\\+(?:u002f|\/)/gi, "/").replace(/&quot;|&#34;|\\/g, '"');
  const links = [...page.matchAll(/(?:https?:|(?<![\w.:]))\/[^"'\s<>()]{4,600}/g)].map(([link]) => link)
    .filter((link) => mentions(link.split("?")[0].split("/").slice(-2).join("/"), reference));
  for (const [tag] of page.matchAll(/<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    if (!mentions(tag.match(/\salt\s*=\s*("[^"]*"|'[^']*')/i)?.[1], reference)) continue;
    links.push(...[...tag.matchAll(/\s(?:data-)?src\s*=\s*["']([^"']+)/gi)].map((m) => m[1]));
  }
  const host = new URL(base).host;
  const found = new Map();
  for (const link of [main, ...links].filter(Boolean)) {
    let url;
    try { url = new URL(webLink(new URL(plain(link).replace(/,$/, ""), base).href)); } catch { continue; }
    const file = url.pathname.match(/^.*?\.(?:jpe?g|png|webp|avif)/i)?.[0];
    if ((!file && link !== main) || /\{|%7B/i.test(url.href)) continue; // {width} means the page fills the size in later
    // The same photo is listed in many sizes: keep the biggest, from the page's own site if there is one.
    const photo = (file ?? url.href).split("/").slice(-2).join("/").replace(/-\w+_default|_(?:\d+x\d*|grande|large|medium|small)(?=\.)/gi, "");
    const width = Number(url.search.match(/[?&](?:sw|w|width)=(\d+)/)?.[1] ?? 5000);
    const rank = (url.host === host ? 1e6 : 0) + width + (/gallery|zoom|large|original/i.test(url.pathname.split("/").pop()) ? 1 : 0);
    if (!found.has(photo) || rank > found.get(photo).rank) found.set(photo, { rank, href: url.href });
  }
  return [...found.values()].slice(0, MAX_PHOTOS).map((p) => p.href);
}

// Reads the product data most shop pages publish for search engines and link previews.
export function parsePage(html, base) {
  const meta = {};
  for (const [tag] of html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    const attrs = {};
    for (const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g))
      attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4];
    const key = (attrs.property ?? attrs.name ?? "").toLowerCase();
    if (key && attrs.content) meta[key] ??= attrs.content;
  }
  let product = null;
  for (const [, json] of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { product ??= findProduct(JSON.parse(json)); } catch { /* broken JSON on their page: use the other sources */ }
  }
  const first = [product?.image].flat()[0];
  const picture = (typeof first === "string" ? first : first?.contentUrl ?? first?.url) || meta["og:image"] || meta["twitter:image"];
  let image = "";
  try { if (picture) image = webLink(new URL(plain(picture), base).href); } catch { /* unusable picture address */ }
  const specs = [product?.additionalProperty ?? []].flat().slice(0, 30)
    .filter((p) => p?.name && p.value != null && typeof p.value !== "object")
    .map((p) => `${plain(p.name)}: ${plain(p.value)}`);
  const name = plain(product?.name || meta["og:title"] || html.match(/<title[^>]*>([^<]*)/i)?.[1]);
  const description = plain(product?.description || meta["og:description"] || meta.description);
  const published = [product?.mpn, product?.sku, html.match(/\sdata-(?:product-)?reference="([^"]{4,30})"/i)?.[1]].map(plain).filter(Boolean);
  const reference = findReference(published, [new URL(base).pathname, name, description, image && new URL(image).pathname]);
  return { name, reference, details: [description, ...specs].filter(Boolean).join("\n"), images: findImages(html, base, image, reference) };
}

// Where the date goes on a clock face: middle, width and height as parts of the dial, then the colour.
export const faceDate = (header) => (/^(0\.\d{4},){4}#[0-9a-f]{6}$/.test(header ?? "") ? header : "");

// The name a downloaded file gets, without anything a computer would trip over.
export function fileName(header) {
  let name;
  try { name = decodeURIComponent(header ?? ""); } catch { name = ""; }
  return name.replace(/[\s\x00-\x1f\x7f"*/:<>?\\|]+/g, " ").trim().slice(-120) || "receipt";
}

export function toCsv(rows) {
  const cell = (v) => {
    let s = String(v ?? "");
    // Spreadsheets run text starting with these as formulas.
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

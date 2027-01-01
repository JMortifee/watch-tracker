(() => {
  // src/lib.js
  var UserError = class extends Error {
    constructor(message, status = 400) {
      super(message);
      this.status = status;
    }
  };
  function webLink(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      throw new UserError("That web link doesn't look right. It should start with https://");
    }
    if (!/^https?:$/.test(url.protocol) || !/\.[a-z][a-z0-9-]*$/i.test(url.hostname) || /\.(local|internal|lan|home)$/i.test(url.hostname))
      throw new UserError("That web link doesn't look right. It should start with https://");
    return url.href;
  }
  var MAX_PHOTOS = 5;
  var color = (value) => {
    if (value && !/^#[0-9a-f]{6}$/i.test(value)) throw new UserError("That colour doesn't look right.");
    return value || "";
  };
  var text = (value, max) => String(value ?? "").trim().slice(0, max);
  function money(value, label) {
    if (value === null || value === void 0 || value === "") return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) throw new UserError(`${label} should be a number, like 2500.`);
    return n;
  }
  function day(value) {
    if (!value) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) throw new UserError("That date doesn't look right.");
    return value;
  }
  function cleanWatch(body) {
    const name = text(body.name, 200);
    if (!name) throw new UserError("Please give the watch a name.");
    return {
      name,
      reference: text(body.reference, 100),
      cost: money(body.cost, "The price you paid"),
      worth: money(body.worth, "What it's worth"),
      bought: day(body.bought),
      today: day(body.today) ?? (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
      link: text(body.link, 2e3) && webLink(text(body.link, 2e3)),
      details: text(body.details, 1e4),
      color: color(body.color),
      images: [body.images ?? []].flat().slice(0, MAX_PHOTOS).map((link) => webLink(text(link, 4e3)))
    };
  }
  var faceDate = (header) => /^(0\.\d{4},){4}#[0-9a-f]{6}$/.test(header ?? "") ? header : "";
  function fileName(header) {
    let name;
    try {
      name = decodeURIComponent(header ?? "");
    } catch {
      name = "";
    }
    return name.replace(/[\s\x00-\x1f\x7f"*/:<>?\\|]+/g, " ").trim().slice(-120) || "receipt";
  }
  function toCsv(rows) {
    const cell = (v) => {
      let s = String(v ?? "");
      if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g, '""')}"`;
    };
    return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  }

  // demo/data.json
  var data_default = {
    watches: [
      {
        id: 1,
        name: "Baume & Mercier Classima 40mm",
        reference: "M0A10882",
        cost: null,
        bought: null,
        link: "https://org-www.baume-et-mercier.com/gb/en/collections/classima-men/watch-classima-10882-minutes.html",
        details: "Case: 40mm stainless steel\nDial: silver, with gold-tone Roman numerals and hands\nStrap: brown leather, alligator pattern, interchangeable\nMovement: quartz (ETA F06.115)\nShows: hours, minutes and date\nWater resistance: 50m\nMaker's longer code: BMM0A10882",
        color: "",
        face: "1-f38a2c26-1856-462f-9ac7-5549c23a34b5.webp",
        face_date: "0.7539,0.5039,0.0672,0.0359,#1c1e20",
        receipt: null,
        receipt_name: "",
        photos: [
          "1-b64fd003-ecf9-468f-a665-943fa7b74ed2.webp",
          "1-174949e4-99fe-40d3-bf8a-6c821946c6d7.webp",
          "1-953457f6-261d-46b7-8967-d0b7a0ac611b.webp",
          "1-0b3db08e-8525-413e-87f6-f4c3087ab213.webp",
          "1-746c02e8-1f19-4b6a-b9fa-bb723e7a0901.webp"
        ],
        prices: []
      },
      {
        id: 5,
        name: "Casio G-Shock GW-M5610U-1ER",
        reference: "GW-M5610U-1ER",
        cost: null,
        bought: null,
        link: "https://www.yorkshirejewellerycompany.co.uk/products/g-shock-gw-m5610u-1er-classic-watch",
        details: `Digital
Case: shock-resistant resin
Strap: black resin
Movement: solar powered, set by radio signal (Multi-Band 6)
Extras: world time, stopwatch, countdown timer, 5 daily alarms, LED light
Water resistance: 200m

Test watch. "Worth now" is Yorkshire Jewellery Company's new price on 27 December 2026, not a valuation.`,
        color: "#8a2c42",
        face: null,
        face_date: "",
        receipt: null,
        receipt_name: "",
        photos: [
          "5-a031ce27-7276-4878-a72e-dd4f7a1931a4.webp",
          "5-18a464d9-0190-4b89-816b-5a75c2d64ae9.webp",
          "5-c33078e9-cc21-419b-93d2-fa1840ee252e.webp"
        ],
        prices: [
          {
            date: "2026-12-27",
            amount: 135,
            source: "typed in"
          }
        ]
      },
      {
        id: 4,
        name: "Hamilton Khaki Field Mechanical 38mm",
        reference: "H69439931",
        cost: null,
        bought: null,
        link: "https://www.watchesofswitzerland.com/products/hamilton-khaki-field-h69439931-17150277",
        details: `Military field watch
Case: 38mm matt stainless steel, 9.5mm thick
Dial: black, luminous numerals
Strap: green NATO
Movement: hand-wound H-50, 80 hours power reserve
Crystal: sapphire
Water resistance: 50m

Test watch. "Worth now" is Hamilton UK's new price on 27 December 2026, not a valuation.`,
        color: "#a07a2c",
        face: null,
        face_date: "",
        receipt: null,
        receipt_name: "",
        photos: [
          "4-f48690e8-6e57-48f6-bd4c-06a3fe1e1a6f.webp",
          "4-15e3e668-6bc9-4a16-9b3d-2c0384b10199.webp",
          "4-773e88b0-ccff-40b0-abe2-d4e9015f3d8a.webp",
          "4-4d62bf10-3f45-4b1d-a8cf-dfb6e61e13c4.webp",
          "4-71e4a63d-df62-4b03-8b36-65cf35898406.webp"
        ],
        prices: [
          {
            date: "2026-12-27",
            amount: 545,
            source: "typed in"
          }
        ]
      },
      {
        id: 3,
        name: "Omega Speedmaster Moonwatch Professional",
        reference: "310.30.42.50.01.002",
        cost: null,
        bought: null,
        link: "https://www.watchmaxx.com/omega-watch-310-30-42-50-01-002",
        details: `Chronograph
Case: 42mm steel, 13.18mm thick
Dial: black, with small seconds, 30-minute and 12-hour counters
Bracelet: steel
Movement: hand-wound Omega 3861, 50 hours power reserve
Crystal: domed sapphire
Water resistance: 50m

Test watch. "Worth now" is Omega UK's new price on 27 December 2026, not a valuation.`,
        color: "#5d6876",
        face: null,
        face_date: "",
        receipt: null,
        receipt_name: "",
        photos: [
          "3-0d15ee59-dff9-42d3-88ad-ae161317a562.webp",
          "3-2f9aa4d2-14c0-47ee-b397-d979ee332894.webp",
          "3-f07d12e2-d6bc-4d8a-b894-b6759a44614d.webp",
          "3-05615aab-2d54-4b29-9e1a-0e53f631826f.webp"
        ],
        prices: [
          {
            date: "2026-12-27",
            amount: 7500,
            source: "typed in"
          }
        ]
      },
      {
        id: 2,
        name: "Tissot Seastar 1000 43mm",
        reference: "T120.407.11.041.03",
        cost: null,
        bought: null,
        link: "https://www.tissotwatches.com/en-gb/t1204071104103.html",
        details: `Diver's watch
Case: 43mm, 316L stainless steel, 12.7mm thick, see-through back
Bezel: ceramic ring, turns anti-clockwise
Dial: blue, with date
Bracelet: steel
Movement: Swiss automatic, Powermatic 80, up to 80 hours power reserve
Crystal: sapphire
Water resistance: 300m

Test watch. "Worth now" is Tissot UK's new price on 27 December 2026, not a valuation.`,
        color: "#13737f",
        face: null,
        face_date: "",
        receipt: null,
        receipt_name: "",
        photos: [
          "2-2830d4f6-1680-4b8f-9d3a-1c20670fa3fa.webp",
          "2-08088d10-74ad-4a11-bfa2-42f1ec79925a.webp",
          "2-7c61d70c-451b-4e59-8c63-bab7a16090d2.webp",
          "2-f87d07b8-0dc5-42c9-8a24-1c4954aa3fbe.webp",
          "2-2dd6947a-7bfe-4863-9ecc-4e755feb5ec2.webp"
        ],
        prices: [
          {
            date: "2026-12-27",
            amount: 770,
            source: "typed in"
          }
        ]
      }
    ]
  };

  // demo/server.js
  function makeServer(store2) {
    async function load() {
      const saved = await store2.read("saved-state");
      return saved ? saved.json() : structuredClone(data_default);
    }
    const save = (state) => store2.write("saved-state", new Response(JSON.stringify(state)));
    async function keep(request, name) {
      const key = `${name}-${crypto.randomUUID()}`;
      await store2.write(key, new Response(await request.blob(), { headers: { "Content-Type": request.headers.get("Content-Type") } }));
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
      const list = () => state.watches.map((w) => ({ ...w, photo: w.photos[0] ?? null, worth: w.prices[0]?.amount ?? null })).sort((a, b) => a.name.localeCompare(b.name));
      switch (`${request.method} ${name}${id ? "/:id" : ""}${extra ? "/" + extra : ""}`) {
        case "GET watches":
          return ok(list());
        case "GET watches/:id":
          find();
          return ok(list().find((w) => w.id === Number(id)));
        case "GET export.csv": {
          const rows = list().map((w) => [w.name, w.reference, w.cost, w.bought, w.worth, w.link, w.details]);
          return new Response(toCsv([["Name", "Reference number", "Paid", "Date bought", "Worth now", "Web link", "Details"], ...rows]), {
            headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="my-watches.csv"' }
          });
        }
        case "POST lookup":
          throw new UserError("This demo can't read websites, only the full app can. You can type the details in and add your own photo.", 502);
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
          const watch = find(), file = watch.receipt && await store2.read(watch.receipt);
          if (!file) throw new UserError("There's no receipt saved for that watch.", 404);
          return new Response(file.body, { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(watch.receipt_name)}` } });
        }
        case "PUT watches/:id/receipt":
          Object.assign(find(), { receipt: await keep(request, "receipt"), receipt_name: fileName(request.headers.get("X-File-Name")) });
          break;
        case "DELETE watches/:id/receipt":
          Object.assign(find(), { receipt: null, receipt_name: "" });
          break;
        default:
          throw new UserError("Not found.", 404);
      }
      await save(state);
      return ok();
    }
    let queue = Promise.resolve();
    return (request, path) => queue = queue.then(() => answer(request, path)).catch((e) => {
      if (!(e instanceof UserError)) console.error(e);
      return Response.json({ error: e instanceof UserError ? e.message : "Something went wrong. Please try again." }, { status: e.status ?? 500 });
    });
  }

  // demo/sw.js
  var root = new URL("./", self.location.href);
  var store = () => caches.open("watch-demo");
  var address = (key) => new URL(key === "saved-state" ? key : `photos/${encodeURIComponent(key)}`, root).href;
  var api = makeServer({ read: async (key) => (await store()).match(address(key)), write: async (key, response) => (await store()).put(address(key), response) });
  self.addEventListener("install", () => self.skipWaiting());
  self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
  self.addEventListener("fetch", (e) => {
    const url = new URL(e.request.url);
    if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
    const path = url.pathname.slice(root.pathname.length);
    if (path.startsWith("api/")) e.respondWith(api(e.request, path));
    else if (path.startsWith("photos/")) e.respondWith(store().then((s) => s.match(url.href)).then((mine) => mine ?? fetch(e.request)));
  });
})();

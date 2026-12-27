import test from "node:test";
import assert from "node:assert/strict";
import { cleanWatch, faceDate, fileName, parsePage, toCsv, webLink } from "../src/lib.js";

test("reads product data, resolves the photo address and strips tags", () => {
  const html = `<meta property="og:title" content="Wrong"><script type="application/ld+json">{bad</script>
    <script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":"Product","name":"Diver &amp; Co","mpn":"AB-1",
    "image":[{"url":"/a.jpg"}],"description":"<b>Steel</b> case","additionalProperty":[{"name":"Size","value":"40 mm"}]}]}</script>`;
  assert.deepEqual(parsePage(html, "https://example.com/x/y"),
    { name: "Diver & Co", reference: "AB-1", details: "Steel case\nSize: 40 mm", images: ["https://example.com/a.jpg"] });
});

test("falls back to link preview tags, and to blanks", () => {
  const html = `<meta content='It&#39;s > a watch' property='og:title'><meta property="og:image" content="https://example.com/b.png?x=1&amp;y=2">`;
  const page = parsePage(html, "https://example.com");
  assert.equal(page.name, "It's > a watch");
  assert.deepEqual(page.images, ["https://example.com/b.png?x=1&y=2"]);
  assert.deepEqual(parsePage("", "https://example.com"), { name: "", reference: "", details: "", images: [] });
});

const product = (fields) => `<script type="application/ld+json">${JSON.stringify({ "@type": "Product", ...fields })}</script>`;

test("uses the maker's reference, not the shop's stock code", () => {
  const shop = product({ name: "Classima 10882", sku: 127477, image: "https://img.example.com/1/classima-m0a10882.jpg", description: "Quartz F06.115" });
  assert.equal(parsePage(shop, "https://example.com/classima-watch-m0a10882-127477.html").reference, "M0A10882");
  const dotted = product({ name: "Diver 300M", sku: "210.30.42.20.01.001", description: "Calibre 8800 in O-MEGASTEEL 316L" });
  assert.equal(parsePage(dotted, "https://example.com/diver-21030422001001").reference, "210.30.42.20.01.001");
  assert.equal(parsePage(product({ name: "Diver", sku: "55", description: "Caliber F06.115" }), "https://example.com/x").reference, "55");
  const maker = `<title>Classima 10882</title><div data-product-reference="M0A10882">`;
  assert.equal(parsePage(maker, "https://example.com/watch-classima-10882.html").reference, "M0A10882");
});

test("finds up to 5 photos of this watch only, each once and at its biggest", () => {
  const html = product({ name: "W", mpn: "AB12345", image: "/p/ab12345-1.jpg?width=100" }) + `<img src="/logo.png" alt="Shop"><img src="/p/zz99999.jpg" alt="Other AB99999">
    <img src="/p/ab12345-1.jpg?width=900"><img data-src="/h/x7.png" src="data:image/gif;base64,AA" alt="AB12345 back">
    <a href="/buy/ab12345">x</a><i>https:files/ab12345-9.jpg</i>{"big":"https:\\/\\/cdn.example.com\\/ab12345-2_800x.jpg?a=1&amp;b=2"}`;
  assert.deepEqual(parsePage(html, "https://example.com/w").images, ["https://example.com/p/ab12345-1.jpg?width=900", "https://cdn.example.com/ab12345-2_800x.jpg?a=1&b=2", "https://example.com/h/x7.png"]);
  const many = product({ mpn: "AB12345" }) + Array.from({ length: 9 }, (_, i) => `<img src="/ab12345-${i}.jpg">`).join("");
  assert.equal(parsePage(many, "https://example.com/w").images.length, 5);
});

test("checks what is typed in", () => {
  assert.equal(cleanWatch({ name: " A ", cost: "" }).cost, null);
  assert.equal(cleanWatch({ name: "A", cost: 0 }).cost, 0);
  for (const bad of [{}, { name: "A", cost: -1 }, { name: "A", cost: "abc" }, { name: "A", bought: "2026-13-40" }, { name: "A", link: "javascript:alert(1)" }, { name: "A", images: ["http://192.168.1.1/a.jpg"] }])
    assert.throws(() => cleanWatch(bad));
  for (const bad of ["http://localhost/x", "http://192.168.1.1/", "http://[::1]/", "http://router.local/", "file:///etc/passwd"])
    assert.throws(() => webLink(bad), bad);
});

test("spreadsheet export escapes quotes and formulas", () => {
  assert.equal(toCsv([['a"b', "=1+1", 5, null]]), '\ufeff"a""b","\'=1+1","5",""\r\n');
});

test("card colours and receipt names are checked", () => {
  assert.equal(cleanWatch({ name: "A", color: "#1c5fa8" }).color, "#1c5fa8");
  assert.equal(cleanWatch({ name: "A" }).color, "");
  assert.throws(() => cleanWatch({ name: "A", color: "red;background:url(x)" }));
  assert.equal(fileName(encodeURIComponent("Reçu n°1.pdf")), "Reçu n°1.pdf");
  assert.equal(fileName(encodeURIComponent('../a"\r\nX: y.pdf')), ".. a X y.pdf");
  assert.equal(fileName("%E0%A4%A"), "receipt");
  assert.equal(fileName(null), "receipt");
  assert.equal(faceDate("0.7500,0.5000,0.0800,0.0400,#101820"), "0.7500,0.5000,0.0800,0.0400,#101820");
  assert.equal(faceDate('0.75,"><script>'), "");
});

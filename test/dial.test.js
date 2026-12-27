import test from "node:test";
import assert from "node:assert/strict";
import { buildFace } from "../public/dial.js";

// A plain watch: grey case, white dial, twelve markers and two blue hands.
function drawWatch(hour, minute) {
  const size = 600, data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = x - 300, dy = 300 - y, r = Math.hypot(dx, dy), deg = (Math.atan2(dx, dy) * 180) / Math.PI;
    const hand = (at, length, half) => { const a = (at * Math.PI) / 180, u = dx * Math.sin(a) + dy * Math.cos(a), v = dx * Math.cos(a) - dy * Math.sin(a); return u > 0 && u < length && Math.abs(v) < half; };
    const off = Math.abs(((deg + 375) % 30) - 15) * Math.PI / 180 * r;
    const c = r > 240 ? null : r > 215 ? [90, 90, 95] : r < 10 || hand(hour, 115, 7) || hand(minute, 165, 5) ? [30, 50, 160] : r > 178 && r < 205 && off < 3 ? [20, 20, 20] : [236, 234, 228];
    const box = Math.abs(dx - 145) < 22 && Math.abs(dy) < 17, digit = Math.abs(dx - 145) < 6 && Math.abs(dy) < 10;
    if (box) data.set(digit ? [20, 20, 20] : Math.abs(dx - 145) > 19 || Math.abs(dy) > 14 ? [120, 120, 120] : [255, 255, 255], (y * size + x) * 4);
    else if (c) data.set(c, (y * size + x) * 4);
  }
  return { data, width: size, height: size };
}

test("finds the hands and lifts them off the dial", () => {
  const face = buildFace(drawWatch(305, 60));
  assert.ok(Math.abs(face.read.hour.deg - 305) < 1.5 && Math.abs(face.read.minute.deg - 60) < 1.5, JSON.stringify(face.read));
  assert.ok(face.read.hour.tip < face.read.minute.tip);
  const n = face.height, blue = (tile, px, py) => { const i = (Math.round(py) * n * 5 + tile * n + Math.round(px)) * 4; return face.data[i + 3] > 200 && face.data[i + 2] > face.data[i] + 60; };
  const u = n * 0.2, a = (305 * Math.PI) / 180;
  assert.ok(!blue(0, n / 2 + Math.sin(a) * u, n / 2 - Math.cos(a) * u), "hand is gone from the dial");
  assert.ok(blue(1, n / 2, n / 2 - u), "hour hand points up in its own picture");
  assert.ok(blue(2, n / 2, n / 2 - u), "minute hand points up in its own picture");
  const [x, y, , , ink] = face.date.split(",");
  assert.ok(Math.abs(x - (0.5 + 145 / n)) < 0.01 && Math.abs(y - 0.5) < 0.01 && ink === "#141414", face.date);
  assert.ok(face.data[(Math.round(y * n) * n * 5 + Math.round(x * n)) * 4] > 240, "old number is rubbed out");
});

test("says no to pictures that aren't a watch face", () => {
  const plain = { width: 400, height: 400, data: new Uint8ClampedArray(400 * 400 * 4).fill(255) };
  assert.equal(buildFace(plain), null);
});

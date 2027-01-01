import assert from "node:assert/strict";
import { test } from "node:test";
import { clearBackground } from "../public/cut.js";

// A dark block in the middle of a picture, on whatever background is given.
function picture(back, block = [30, 30, 30, 255]) {
  const width = 60, height = 60, data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(x >= 20 && x < 40 && y >= 10 && y < 50 ? block : back(x, y), (y * width + x) * 4);
  return { data, width, height };
}
test("takes a white background off and keeps the watch", () => {
  const p = picture(() => [255, 255, 255, 255]), box = clearBackground(p);
  assert.deepEqual(box, { x: 20, y: 10, width: 20, height: 40 });
  assert.equal(p.data[3], 0);
  assert.equal(p.data[(30 * 60 + 30) * 4 + 3], 255);
});
test("keeps a bright steel case on a see-through background", () => {
  const p = picture(() => [0, 0, 0, 0], [235, 238, 240, 255]);
  assert.ok(clearBackground(p));
  assert.equal(p.data[(30 * 60 + 30) * 4 + 3], 255);
});
test("leaves a real photo whole", () => assert.equal(clearBackground(picture((x, y) => [90 + x, 120, 60 + y, 255])), null));

test("clears the soft shadow under a watch", () => {
  const p = picture((x, y) => (y >= 50 && y < 52 && x > 10 && x < 50 ? [215, 215, 215, 255] : [255, 255, 255, 255]));
  assert.deepEqual(clearBackground(p), { x: 20, y: 10, width: 20, height: 40 });
});

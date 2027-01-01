// Lifts a watch off a plain background, so it can stand on the black stage. No AI: it clears whatever see-through or white area touches the edge of the photo.
// Photos with a real background (a wrist, a desk) are left whole.
const LIMIT = 1100;

export function clearBackground({ data, width, height }) {
  const n = width * height, WHITE = 243;
  const faint = (i) => data[i * 4 + 3] < 200; // soft shadows are see-through too
  const white = (i) => Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) >= WHITE;
  const gone = new Uint8Array(n), rim = new Set();
  const edge = [];
  for (let x = 0; x < width; x++) edge.push(x, n - 1 - x);
  for (let y = 0; y < height; y++) edge.push(y * width, y * width + width - 1);
  function spread(from, matches) {
    const queue = from.filter((i) => !gone[i] && matches(i));
    for (const i of queue) gone[i] = 1;
    while (queue.length) {
      const i = queue.pop(), x = i % width;
      for (const j of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j < 0 || j >= n || gone[j]) continue;
        if (matches(j)) { gone[j] = 1; queue.push(j); } else rim.add(j);
      }
    }
  }
  const clearEdge = edge.filter(faint).length / edge.length;
  spread(edge, faint);
  for (const i of edge) if (!gone[i]) rim.add(i);
  // Only treat white as background when nearly everything around the outside is white. A steel case on a see-through background isn't.
  const around = [...rim], whites = around.filter(white), onWhite = whites.length > around.length * 0.7;
  if (!onWhite && clearEdge < 0.85) return null;
  if (onWhite) {
    spread(whites, white);
    // Shop photos often leave a soft grey shadow on the ground. Clear that too, but only right at the bottom and never on a steel bracelet.
    const shade = (i) => { const k = i * 4, c = [data[k], data[k + 1], data[k + 2]]; return [Math.min(...c), Math.max(...c)]; };
    const grey = (i) => { const [dark, light] = shade(i); return dark > 150 && light - dark < 14; };
    const part = (from, to, test) => { let n = 0, all = 0; for (let i = Math.round(from) * width; i < Math.round(to) * width; i++) if (!gone[i]) { all++; if (test(i)) n++; } return all ? n / all : 0; };
    let low = height - 1;
    while (low > height / 2 && part(low, low + 1, (i) => shade(i)[0] < 120) < 0.3) low--; // the last row that's mostly watch
    if (part(low - height * 0.1, low - height * 0.04, grey) < 0.2) { const from = (low - height * 0.04) * width; spread([...rim], (i) => i > from && grey(i)); }
  }

  // The last couple of pixels are half watch, half background: fade them and take the white back out.
  const near = new Uint8Array(n);
  for (let pass = 1; pass <= 2; pass++) for (let i = 0; i < n; i++) {
    if (gone[i] || near[i]) continue;
    const x = i % width, touches = (j) => j >= 0 && j < n && (pass === 1 ? gone[j] : near[j] === 1);
    if ((x && touches(i - 1)) || (x < width - 1 && touches(i + 1)) || touches(i - width) || touches(i + width)) near[i] = pass;
  }
  let l = width, r = 0, t = height, b = 0;
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    if (gone[i]) { data[k + 3] = 0; continue; }
    if (near[i] && onWhite) {
      const a = Math.min(1, Math.max(0.05, (255 - Math.min(data[k], data[k + 1], data[k + 2])) / (near[i] === 1 ? 110 : 45)));
      for (let c = 0; c < 3; c++) data[k + c] = (data[k + c] - 255 * (1 - a)) / a;
      data[k + 3] *= a;
    }
    if (data[k + 3] < 100) continue;
    const x = i % width, y = (i / width) | 0;
    l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
  }
  return r - l < width * 0.1 || b - t < height * 0.1 ? null : { x: l, y: t, width: r - l + 1, height: b - t + 1 };
}

const done = new Map();
let queue = Promise.resolve();
// Gives { src, ratio, cut }. Done one at a time, and remembered, so a long list doesn't hold up the page.
export function cutOut(src) {
  if (!done.has(src)) {
    queue = queue.then(() => work(src)).catch(() => ({ src, ratio: 1, cut: false }));
    done.set(src, queue);
  }
  return done.get(src);
}
async function work(src) {
  const photo = Object.assign(new Image(), { src });
  await photo.decode();
  const bitmap = await createImageBitmap(photo);
  const scale = Math.min(1, LIMIT / Math.max(bitmap.width, bitmap.height)), width = Math.round(bitmap.width * scale), height = Math.round(bitmap.height * scale);
  const canvas = Object.assign(document.createElement("canvas"), { width, height }), pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const picture = pen.getImageData(0, 0, width, height), box = clearBackground(picture);
  if (!box) return { src, ratio: width / height, cut: false };
  Object.assign(canvas, { width: box.width, height: box.height });
  pen.putImageData(picture, -box.x, -box.y);
  const blob = await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no()), "image/webp", 0.92));
  return { src: URL.createObjectURL(blob), ratio: box.width / box.height, cut: true };
}

// Turns a front-on watch photo into a working clock face: finds the dial, lifts the hands off it and patches the gap behind them. No AI, just measuring.
const TAU = Math.PI * 2;
const rad = (deg) => (deg * Math.PI) / 180;

function greyscale({ data, width, height }) {
  const g = new Float32Array(width * height);
  for (let i = 0; i < g.length; i++) g[i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
  return g;
}
function sampler(g, width, height) {
  return (x, y) => {
    if (x < 0 || y < 0 || x >= width - 1 || y >= height - 1) return 255;
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * width + x0;
    return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + width] * (1 - fx) + g[i + width + 1] * fx) * fy;
  };
}

// Every edge of a circle points at its middle, so let edges vote for where the middle is.
function likelyCentres(g, width, height) {
  const step = Math.max(1, Math.round(Math.max(width, height) / 400)), w = Math.floor(width / step), h = Math.floor(height / step);
  const s = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let t = 0;
    for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) t += g[(y * step + j) * width + x * step + i];
    s[y * w + x] = t / step / step;
  }
  const votes = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, gx = s[i + 1] - s[i - 1], gy = s[i + w] - s[i - w], m = Math.hypot(gx, gy);
    if (m < 24) continue;
    for (const sign of [1, -1]) for (let r = w * 0.1; r < w * 0.48; r++) {
      const cx = Math.round(x + (sign * gx * r) / m), cy = Math.round(y + (sign * gy * r) / m);
      if (cx >= 0 && cy >= 0 && cx < w && cy < h) votes[cy * w + cx] += 1 / r;
    }
  }
  const spots = [];
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    let score = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) score += votes[(y + j) * w + x + i];
    spots.push({ score, x: (x + 0.5) * step, y: (y + 0.5) * step });
  }
  spots.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const s of spots) if (picked.every((p) => Math.hypot(p.x - s.x, p.y - s.y) > width * 0.03) && picked.push(s) === 6) break;
  return picked;
}

// How strongly the picture changes at each distance from the middle, all the way round.
function rings(at, cx, cy, max, step = 1) {
  const out = [];
  for (let r = 10; r < max; r += step) {
    let sum = 0;
    for (let a = 0; a < 180; a++) {
      const c = Math.cos((a * TAU) / 180), s = Math.sin((a * TAU) / 180);
      sum += at(cx + c * (r + 1), cy + s * (r + 1)) - at(cx + c * (r - 1), cy + s * (r - 1));
    }
    out.push(Math.abs(sum / 180));
  }
  return out;
}

// Hands are the only things that run unbroken outwards from the middle: compare each point with its neighbours at the same distance.
function evidence(a, R) {
  const N = 720, rows = [], all = [];
  for (let r = R * 0.16; r < R * 0.62; r += Math.max(1, R / 150)) {
    const row = new Float32Array(N), diff = new Float32Array(N);
    for (let k = 0; k < N; k++) row[k] = a.at(a.x + Math.sin((k * TAU) / N) * r, a.y - Math.cos((k * TAU) / N) * r);
    for (let k = 0; k < N; k++) {
      const near = [];
      for (let j = -72; j <= 72; j += 8) near.push(row[(k + j + N) % N]);
      near.sort((x, y) => x - y);
      diff[k] = Math.abs(row[k] - near[9]);
      if (k % 8 === 0) all.push(diff[k]);
    }
    rows.push({ r: r / R, diff });
  }
  all.sort((x, y) => x - y);
  const limit = Math.max(10, 1.6 * all[Math.floor(all.length * 0.75)]);
  // share of the way out to `end` where something stands out at this angle
  return (deg, end) => {
    const k = Math.round((deg * N) / 360);
    let hit = 0, n = 0;
    for (const { r, diff } of rows) {
      if (r > end) break;
      let v = 0;
      for (let j = -3; j <= 3; j++) v = Math.max(v, diff[(k + j + 2 * N) % N]);
      n++;
      hit += Math.min(1, v / limit);
    }
    return hit / n;
  };
}

// The two hands have to agree on a time, which rules out markers, lettering and reflections.
function readTime(seen) {
  let best = { score: 0 };
  for (let t = 0; t < 720; t += 0.25) {
    const minute = (t * 6) % 360, m = seen(minute, 0.6);
    if (m < 0.75) continue;
    for (let slack = -4; slack <= 4; slack += 1) {
      const hour = t / 2 + slack, apart = Math.abs(((hour - minute + 540) % 360) - 180);
      if (apart < 25) continue;
      // Makers photograph watches at about ten past ten, at nearly the same minute, so a tie goes to that and not to a seconds or stopwatch hand.
      const h = seen(hour, 0.38), score = m + h - Math.abs(slack) * 0.005 - Math.min(0.15, Math.abs(t - 609) * 0.01);
      if (h > 0.75 && score > best.score) best = { score, minute, hour: (hour + 360) % 360, m, h };
    }
  }
  return best;
}

function analyse(image) {
  const { width, height } = image, g = greyscale(image), at = sampler(g, width, height);
  const room = (c) => Math.min(c.x, c.y, width - c.x, height - c.y);
  const sharp = (x, y, max) => rings(at, x, y, max).reduce((t, v) => t + v * v, 0);
  // The real middle is the one with clear rings around it. It can be a few pixels out at this stage, so look a little to each side too.
  let c = null, clearest = 0;
  for (const spot of likelyCentres(g, width, height)) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const near = { x: spot.x + i * 4, y: spot.y + j * 4 }, v = sharp(near.x, near.y, room(near));
    if (v > clearest) { clearest = v; c = near; }
  }
  if (!c) return null;
  const max = room(c);
  for (const step of [6, 3, 1.5, 0.7]) {
    let best = -1, next = c;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const v = sharp(c.x + i * step, c.y + j * step, max);
      if (v > best) { best = v; next = { x: c.x + i * step, y: c.y + j * step }; }
    }
    c = next;
  }
  const R = rings(at, c.x, c.y, max).findLastIndex((v) => v >= 18) + 10;
  if (R < 90) return null;
  const a = { ...c, R, at }, seen = evidence(a, R);
  return { ...a, seen, time: readTime(seen) };
}

const median = (list) => list.sort((x, y) => x - y)[list.length >> 1];
const between = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

function takeApart(image) {
  const a = analyse(image);
  if (!(a?.time.score > 1.75)) return null; // real watches score about 2, other pictures 1.5 or less
  const { width, height, data } = image, { x: cx, y: cy, R } = a;
  const colour = (x, y, ch) => {
    x = Math.min(width - 2, Math.max(0, x)); y = Math.min(height - 2, Math.max(0, y));
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * width + x0) * 4 + ch;
    return (data[i] * (1 - fx) + data[i + 4] * fx) * (1 - fy) + (data[i + width * 4] * (1 - fx) + data[i + width * 4 + 4] * fx) * fy;
  };
  // A point `u` along a hand at `deg` and `v` to its right.
  const spot = (deg, u, v) => { const s = Math.sin(rad(deg)), c = Math.cos(rad(deg)); return [cx + s * u + c * v, cy - c * u + s * v]; };
  const tail = Math.round(R * 0.34), end = Math.round(R * 0.95), rows = tail + end;

  const hands = { hour: { deg: a.time.hour, w: 0.13 }, minute: { deg: a.time.minute, w: 0.13 } };
  // The seconds hand is whatever else runs a long way out.
  let seconds = 0;
  for (let k = 0; k < 360; k += 0.5) {
    const v = a.seen(k, 0.6);
    if (v > 0.93 && v > seconds && between(k, a.time.hour) > 16 && between(k, a.time.minute) > 16) { seconds = v; hands.second = { deg: k, w: 0.07 }; }
  }
  const list = Object.values(hands);
  const busy = (x, y) => {
    const dx = x - cx, dy = cy - y;
    return dx * dx + dy * dy < R * R * 0.0049 || list.some(({ deg, w }) => {
      const s = Math.sin(rad(deg)), c = Math.cos(rad(deg));
      return dx * s + dy * c > -tail && Math.abs(dx * c - dy * s) < w * R;
    });
  };

  // What the dial looks like without this hand: the same strip taken from the other hours, matched to the shade on either side.
  function patch(hand, half) {
    const cols = 2 * half + 1, turns = [];
    for (let turn = 10; turn < 360; turn += 10) turns.push(turn);
    const fill = new Float32Array(rows * cols * 3), diff = new Float32Array(rows * cols), known = new Uint8Array(rows * cols);
    const edge = (deg, u, side) => {
      const sum = [0, 0, 0];
      for (let j = 0; j < 5; j++) {
        const [x, y] = spot(deg, u, side * (half + j));
        if (busy(x, y)) return null;
        for (let ch = 0; ch < 3; ch++) sum[ch] += colour(x, y, ch) / 5;
      }
      return sum;
    };
    // Shade difference on each side, evened out along the hand so lettering at the edge doesn't leave streaks.
    const shade = turns.map((turn) => [-1, 1].map((side) => {
      const raw = Array.from({ length: rows }, (_, i) => {
        const here = edge(hand.deg, i - tail, side), there = here && edge(hand.deg + turn, i - tail, side);
        return there && here.map((v, ch) => v - there[ch]);
      });
      const span = Math.round(R * 0.05), step = Math.max(1, span >> 3);
      return raw.map((_, i) => {
        for (let reach = span; reach < rows; reach *= 2) {
          const near = [];
          for (let j = -reach; j <= reach; j += step) if (raw[i + j]) near.push(raw[i + j]);
          if (near.length > 3) return [0, 1, 2].map((ch) => median(near.map((n) => n[ch])));
        }
        return [0, 0, 0];
      });
    }));
    for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) {
      const u = i - tail, v = k - half, f = k / (cols - 1), at = i * cols + k, picks = [[], [], []];
      const near = Math.hypot(u, v) < R * 0.36; // inside the markers any angle will do, further out only whole hours line up
      turns.forEach((turn, n) => {
        if (!near && turn % 30) return;
        const [x, y] = spot(hand.deg + turn, u, v);
        if (busy(x, y)) return;
        for (let ch = 0; ch < 3; ch++) picks[ch].push(colour(x, y, ch) + shade[n][0][i][ch] * (1 - f) + shade[n][1][i][ch] * f);
      });
      if (picks[0].length < 3) continue;
      known[at] = 1;
      const [x, y] = spot(hand.deg, u, v);
      const here = [0, 1, 2].map((ch) => colour(x, y, ch)), dial = picks.map(median);
      fill.set(dial, at * 3);
      // A shadow only makes the dial darker, so take out the best-fitting amount of darkening before comparing.
      const dim = Math.min(1, Math.max(0.35, (here[0] * dial[0] + here[1] * dial[1] + here[2] * dial[2]) / (dial[0] ** 2 + dial[1] ** 2 + dial[2] ** 2 + 1)));
      diff[at] = Math.max(...here.map((v, ch) => Math.abs(v - dim * dial[ch]))) + 0.12 * Math.max(...here.map((v, ch) => Math.abs(v - dial[ch])));
    }
    return { half, cols, fill, diff, known };
  }

  // Measure a hand from the middle outwards: where its centre line runs, how wide it is, and where it stops.
  function measure(p) {
    const at = (u, v) => (Math.abs(v) <= p.half ? p.diff[(u + tail) * p.cols + v + p.half] : 0);
    const known = (u) => p.known[(u + tail) * p.cols + p.half];
    const from = Math.round(R * 0.18), sure = Math.round(R * 0.4), slack = Math.round(R * 0.03), core = Math.max(1, Math.round(R * 0.006));
    // Straight line out of the middle that covers the most hand.
    let lean = 0, most = -1;
    for (let k = -40; k <= 40; k++) {
      let sum = 0;
      for (let u = from; u < R * 0.6; u += 2) if (known(u)) for (let v = -core; v <= core; v++) sum += Math.min(60, at(u, Math.round((u * k) / 400) + v));
      if (sum > most) { most = sum; lean = k / 400; }
    }
    const line = (u, v) => at(u, Math.round(u * lean) + v);
    const strong = (u) => { let m = 0; for (let v = -core; v <= core; v++) m = Math.max(m, line(u, v)); return m; };
    const reachTo = (u, dir, limit, gap) => { let v = 0, off = 0; for (let w = 0; w < p.half && off <= gap; w++) if (line(u, w * dir) > limit) { v = w; off = 0; } else off++; return v; };
    // Two-tone hands have a brighter half, so move the line to midway between the edges.
    const gap = Math.max(1, Math.round(R * 0.007)), far = R * 0.065;
    for (let n = 0; n < 4; n++) {
      const off = [], level = [];
      for (let u = from; u < sure; u++) if (known(u)) level.push(strong(u));
      if (!level.length) return null;
      const limit = Math.max(7, Math.min(40, median(level) * 0.35));
      for (let u = from; u < R * 0.6; u++) if (known(u) && strong(u) > limit) {
        const r = reachTo(u, 1, limit, gap), l = reachTo(u, -1, limit, gap);
        if (r < far && l < far) off.push((r - l) / 2 / u); // further than that it has run into lettering
      }
      if (off.length) lean += median(off);
    }
    const body = [];
    for (let u = from; u < sure; u++) if (known(u)) body.push(strong(u));
    if (body.length < R * 0.08) return null;
    const limit = Math.max(7, Math.min(40, median(body) * 0.35));
    let tip = sure, miss = 0;
    for (let u = from; u < end && miss < Math.max(3, R * 0.014); u++) if (!known(u) || strong(u) > limit) { tip = u; miss = 0; } else if (u > R * 0.3) miss++;
    // Only as wide as both sides agree on, which leaves lettering and markers behind.
    const raw = [];
    for (let u = from; u <= tip; u++) raw.push(known(u) ? Math.min(reachTo(u, 1, limit, gap), reachTo(u, -1, limit, gap)) : null);
    const seenAt = raw.findIndex((v) => v !== null), shape = [], usual = median(raw.filter((v) => v !== null));
    for (let u = 0; u <= tip; u++) {
      const k = Math.max(seenAt, u - from), near = raw.slice(Math.max(0, k - slack), k + slack + 1).filter((v) => v !== null);
      let wide = near.length ? median(near) : shape.at(-1);
      if (u < sure && wide < usual * 0.4) wide = usual;
      shape.push(u > tip * 0.6 ? Math.min(wide, shape.at(-1)) : wide); // hands never widen again towards the tip
    }
    return { lean: (Math.atan(lean) * 360) / TAU, tip, shape, width: median([...shape]) / R, limit };
  }

  for (const [name, hand] of Object.entries(hands)) { // first pass: exact angle and width
    const m = measure(patch(hand, Math.round(hand.w * R)));
    if (m) { hand.next = hand.deg + m.lean; hand.width = m.width; } else if (name === "second") delete hands.second; else return null;
  }
  list.length = 0;
  list.push(...Object.values(hands));
  for (const hand of list) { hand.deg = hand.next; hand.w = Math.min(0.13, hand.width + 0.06); }
  for (const hand of list) { // second pass: closer in, now the hands' real widths are known
    hand.patch = patch(hand, Math.round((hand.w + 0.03) * R));
    const m = measure(hand.patch);
    if (!m) return null;
    Object.assign(hand, { tip: m.tip, shape: m.shape, turn: m.lean });
  }
  return { ...a, hands, colour, spot, tail };
}

// Finds the date window at 3 or 6 o'clock, rubs out the number in the photo and says where today's should go.
// It has to be a small plain box with something in the middle of it, or it's left alone.
function clearDate(out, size) {
  // A white window on a pale dial needs a finer eye than a white one on black.
  for (const close of [30, 20, 13, 8]) { const found = dateBox(out, size, close); if (found) return found; }
  return "";
}
function dateBox(out, size, close) {
  const at = (x, y) => (y * size * 5 + x) * 4, half = size / 2;
  const apart = (i, c) => Math.max(Math.abs(out[i] - c[0]), Math.abs(out[i + 1] - c[1]), Math.abs(out[i + 2] - c[2]));
  let best = null;
  const seen = new Uint8Array(size * size);
  for (const [ax, ay] of [[1, 0], [0, 1]]) for (let d = 0.35; d < 0.8; d += 0.008) for (const side of [0, -0.05, 0.05]) {
    const sx = Math.round(half + (ax * d + ay * side) * half), sy = Math.round(half + (ay * d + ax * side) * half);
    if (seen[sy * size + sx]) continue;
    const paper = [...out.slice(at(sx, sy), at(sx, sy) + 3)], inside = new Set([sy * size + sx]);
    let l = sx, r = sx, t = sy, b = sy;
    for (const p of inside) { // spreads over everything the same colour
      const x = p % size, y = (p / size) | 0;
      seen[p] = 1;
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
      if (r - l > size * 0.16 || b - t > size * 0.13) break;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (apart(at(nx, ny), paper) < close) inside.add(ny * size + nx);
    }
    const w = r - l + 1, h = b - t + 1;
    if (w < size * 0.04 || h < size * 0.035 || w > size * 0.16 || h > size * 0.13) continue;
    if (Math.abs(ax ? (t + b) / 2 - half : (l + r) / 2 - half) > size * 0.02) continue; // windows sit right on the line
    // The number is whatever the box completely surrounds. A printed 3 or 6 on the dial fails this, as its gaps open to the outside. Soft shading counts as box.
    const outside = new Set();
    const leak = (x, y) => { if (x >= l && x <= r && y >= t && y <= b && apart(at(x, y), paper) > 45) outside.add(y * size + x); };
    for (let x = l; x <= r; x++) { leak(x, t); leak(x, b); }
    for (let y = t; y <= b; y++) { leak(l, y); leak(r, y); }
    for (const p of outside) { const x = p % size, y = (p / size) | 0; leak(x + 1, y); leak(x - 1, y); leak(x, y + 1); leak(x, y - 1); }
    if (w * h - outside.size < w * h * 0.7) continue;
    const ink = [];
    let il = r, ir = l, it = b, ib = t;
    for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) {
      if (inside.has(y * size + x) || outside.has(y * size + x) || apart(at(x, y), paper) < 80) continue;
      ink.push(at(x, y));
      il = Math.min(il, x); ir = Math.max(ir, x); it = Math.min(it, y); ib = Math.max(ib, y);
    }
    const tall = (ib - it + 1) / h;
    if (ink.length < w * h * 0.03 || tall < 0.35 || tall > 0.92 || Math.max(...ink.map((i) => apart(i, paper))) < 130) continue;
    if (Math.abs((il + ir) / 2 - (l + r) / 2) > w * 0.17 || Math.abs((it + ib) / 2 - (t + b) / 2) > h * 0.17) continue;
    if (!best || w * h < best.w * best.h) best = { l, t, w, h, il, ir, it, ib, ink, paper };
  }
  if (!best) return "";
  const { l, t, w, h, il, ir, it, ib, ink, paper } = best;
  ink.sort((a, b) => apart(b, paper) - apart(a, paper));
  const dark = ink.slice(0, Math.ceil(ink.length / 3)), color = [0, 1, 2].map((ch) => median(dark.map((i) => out[i + ch])));
  for (let y = Math.max(t, it - 3); y <= Math.min(t + h - 1, ib + 3); y++) for (let x = Math.max(l, il - 3); x <= Math.min(l + w - 1, ir + 3); x++) out.set(paper, at(x, y));
  const part = (n) => (n / size).toFixed(4);
  return [part(l + w / 2), part((it + ib + 1) / 2), part(w), part(ib - it + 1), "#" + color.map((v) => v.toString(16).padStart(2, "0")).join("")].join();
}

// Five pictures side by side: the dial, the hour, minute and seconds hands pointing up, and the cap in the middle.
export function buildFace(image) {
  const a = takeApart(image);
  if (!a) return null;
  const { R, hands, colour, spot, tail, x: cx, y: cy } = a, size = Math.min(720, 2 * R), scale = (2 * R) / size;
  const out = new Uint8ClampedArray(size * 5 * size * 4);
  const hidden = [];
  const put = (tile, px, py, rgb, alpha) => { const i = (py * size * 5 + tile * size + px) * 4; out[i] = rgb[0]; out[i + 1] = rgb[1]; out[i + 2] = rgb[2]; out[i + 3] = alpha * 255; };
  const soft = (inside) => Math.min(1, Math.max(0, inside));
  const rgbAt = (x, y) => [colour(x, y, 0), colour(x, y, 1), colour(x, y, 2)];
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const dx = (px + 0.5) * scale - R, dy = R - (py + 0.5) * scale, r = Math.hypot(dx, dy);
    if (r > R) continue;
    const rgb = rgbAt(cx + dx, cy - dy);
    for (const { deg, patch: p, shape, tip, w } of Object.values(hands)) {
      const s = Math.sin(rad(deg)), c = Math.cos(rad(deg)), u = dx * s + dy * c, v = dx * c - dy * s, margin = R * 0.05;
      if (u < -tail + 2 || u > tip + margin) continue;
      let cover = soft(((u < R * 0.2 ? w * R : Math.min(w * R, (shape[Math.max(0, Math.min(tip, Math.round(u)))] ?? 0) + margin)) - Math.abs(v)) / (R * 0.02));
      if (!cover) continue;
      const i = Math.round(u) + tail, k = Math.min(p.cols - 1, Math.max(0, Math.round(v) + p.half));
      if (!p.known[i * p.cols + k]) { if (r < R * 0.2) hidden.push([px, py, r, dx / (r || 1), dy / (r || 1)]); continue; }
      // Outside the hand itself only its shadow needs patching, not any lettering beside it.
      const dial = [0, 1, 2].map((ch) => p.fill[(i * p.cols + k) * 3 + ch]), dim = (rgb[0] + rgb[1] + rgb[2]) / (dial[0] + dial[1] + dial[2] + 1);
      if (Math.abs(v) > shape[Math.max(0, Math.min(tip, Math.round(u)))] + R * 0.02 && (dim < 0.45 || dim > 1.12)) continue;
      for (let ch = 0; ch < 3; ch++) rgb[ch] = rgb[ch] * (1 - cover) + p.fill[(i * p.cols + k) * 3 + ch] * cover;
    }
    put(0, px, py, rgb, soft(R - r));
    ["hour", "minute", "second"].forEach((name, n) => {
      const hand = hands[name];
      if (!hand) return;
      const u = name === "second" && dy < 0 && dy > -R * 0.2 ? Math.max(-dy, R * 0.12) : dy; // a short tail, copied from the other end
      if (u < 0 || u > hand.tip) return;
      const alpha = soft(hand.shape[Math.round(u)] - Math.abs(dx) + 0.3);
      if (alpha) put(n + 1, px, py, rgbAt(...spot(hand.deg + hand.turn, u, dx)), alpha);
    });
    const cap = soft(R * 0.055 - r);
    if (cap) put(4, px, py, rgbAt(cx + dx, cy - dy), cap);
  }
  // Nothing shows right under the middle at any angle, so carry the shade just outside it inwards.
  for (const [px, py, , dx, dy] of hidden) {
    const sum = [0, 0, 0];
    for (let n = 0; n < 24; n++) {
      const d = (R * (0.2 + (n % 8) * 0.012)) / scale, turn = ((n >> 3) - 1) * 0.12, x = Math.round(size / 2 + (dx * Math.cos(turn) - dy * Math.sin(turn)) * d), y = Math.round(size / 2 - (dy * Math.cos(turn) + dx * Math.sin(turn)) * d);
      for (let ch = 0; ch < 3; ch++) sum[ch] += out[(y * size * 5 + x) * 4 + ch] / 24;
    }
    put(0, px, py, sum, 1);
  }
  return { data: out, width: size * 5, height: size, date: clearDate(out, size), read: Object.fromEntries(Object.entries(hands).map(([k, h]) => [k, { deg: (h.deg + 360) % 360, tip: h.tip / R, width: h.width }])) };
}

// Runs beside the page, so the app doesn't freeze while it works.
if (globalThis.WorkerGlobalScope) onmessage = ({ data }) => {
  const face = buildFace(data);
  postMessage(face && { data: face.data, width: face.width, height: face.height, date: face.date }, face ? [face.data.buffer] : []);
};

// Reads the silhouette of a front-facing garment photo: the body edges, the axis and
// width of each sleeve, the trouser legs and the side with the cleanest fabric.
// All returned coordinates are fractions of the original image, so they can be used
// directly as texture coordinates.
export const ROWS = 50;
const STRIPS = 16;
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
const median = (a) => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0);
const mix = (a, b, t) => a + (b - a) * t;

// Transparent pixels, or pixels that are connected to the border and look like it.
function findBackground({ data, width: w, height: h, channels }) {
  const n = w * h;
  const border = [];
  for (let x = 0; x < w; x++) border.push(x, n - w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const clear = (i) => channels === 4 && data[i * 4 + 3] < 110;
  const alpha = border.filter(clear).length > border.length * 0.18;
  const bg = [0, 1, 2].map((k) => median(border.map((i) => data[i * channels + k])));
  const distance = (i) => {
    const p = i * channels;
    return Math.max(
      Math.abs(data[p] - bg[0]),
      Math.abs(data[p + 1] - bg[1]),
      Math.abs(data[p + 2] - bg[2]),
    );
  };
  // Flood only from the border so a white logo inside a dark shirt stays intact.
  const threshold = clamp(median(border.map(distance)) * 2.4 + 22, 25, 64);
  const outside = new Uint8Array(n);
  const stack = border;
  while (stack.length) {
    const i = stack.pop();
    if (outside[i] || (!clear(i) && (alpha || distance(i) > threshold))) continue;
    outside[i] = 1;
    if (i % w) stack.push(i - 1);
    if (i % w < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < n - w) stack.push(i + w);
  }
  for (let i = 0; i < n; i++) if (clear(i)) outside[i] = 1;
  return { outside, alpha };
}

// Clothes are symmetrical, so the angle at which the silhouette mirrors best onto itself is
// its lean. Returns the clockwise turn, in degrees, that stands it upright, or 0 when unsure.
function findTilt(outside, w, left, right, top, bottom) {
  const points = [];
  const step = Math.max(2, Math.round((right - left) / 60));
  let cx = 0,
    cy = 0;
  for (let y = top; y < bottom; y += step)
    for (let x = left; x < right; x += step)
      if (!outside[y * w + x]) {
        points.push([x, y]);
        cx += x;
        cy += y;
      }
  cx /= points.length;
  cy /= points.length;
  const match = (degrees) => {
    // Axis of a garment that leans by this angle, and its mirror image across that axis.
    const a = (degrees * Math.PI) / 180,
      nx = Math.cos(a),
      ny = -Math.sin(a);
    let best = 0;
    for (const shift of [-0.04, -0.02, 0, 0.02, 0.04]) {
      let same = 0;
      for (const [x, y] of points) {
        const d = 2 * ((x - cx) * nx + (y - cy) * ny - shift * (right - left));
        const mx = Math.round(x - d * nx),
          my = Math.round(y - d * ny);
        if (mx >= left && mx < right && my >= top && my < bottom && !outside[my * w + mx]) same++;
      }
      best = Math.max(best, same / points.length);
    }
    return best;
  };
  const upright = match(0);
  let angle = 0,
    score = upright;
  for (let d = -32; d <= 32; d += 2) {
    const m = match(d);
    if (m > score) {
      score = m;
      angle = d;
    }
  }
  // At the end of the search range the real angle is unknown.
  return score > 0.88 && score > upright + 0.05 && Math.abs(angle) < 30 ? angle : 0;
}

// Samples a sleeve in slices across its own axis, so a stripe on a sleeve that is
// spread out in the photo still runs around the arm on the avatar.
function traceSleeve(points, side, shoulder, torso, w, h) {
  let gx = 0,
    gy = 0;
  for (const [x, y] of points) {
    gx += x;
    gy += y;
  }
  gx = gx / points.length - shoulder[0];
  gy = gy / points.length - shoulder[1];
  const size = Math.hypot(gx, gy);
  if (size < 2) return null;
  const dx = gx / size,
    dy = gy / size;
  const px = side * dy,
    py = -side * dx;
  const along = points.map(([x, y]) => (x - shoulder[0]) * dx + (y - shoulder[1]) * dy);
  const across = points.map(([x, y]) => (x - shoulder[0]) * px + (y - shoulder[1]) * py);
  const sorted = along.slice().sort((a, b) => a - b);
  const length = sorted[Math.floor(sorted.length * 0.985)];
  if (length < torso * 0.08) return null;
  const bins = Array.from({ length: STRIPS + 1 }, () => []);
  along.forEach((d, i) => {
    const k = Math.round((d / length) * STRIPS);
    if (k >= 0 && k <= STRIPS) bins[k].push(across[i]);
  });
  const limits = bins.map((list) => {
    if (list.length < 3) return null;
    list.sort((a, b) => a - b);
    return [list[Math.floor(list.length * 0.03)], list[Math.floor(list.length * 0.97)]];
  });
  for (let k = 1; k <= STRIPS; k++) limits[k] = limits[k] || limits[k - 1];
  // Near the armhole the slice is cut off by the torso. Extend it with the sleeve's own width.
  const first = Math.round(STRIPS * 0.42);
  if (!limits[first]) return null;
  const regular = limits[first][1] - limits[first][0];
  for (let k = first - 1; k >= 0; k--) {
    const outer = limits[k] ? limits[k][1] : limits[k + 1][1];
    limits[k] = [outer - regular * (1 + 0.2 * (1 - k / first)), outer];
  }
  // A cuff can be covered by the body. Do not let one odd slice pinch or flare the sleeve.
  const usual = median(limits.slice(first, STRIPS - 1).map(([a, b]) => b - a));
  for (let k = first; k <= STRIPS; k++) {
    const [a, b] = limits[k],
      mid = (a + b) / 2,
      size = clamp(b - a, usual * 0.72, usual * 1.28) / 2;
    limits[k] = [mid - size, mid + size];
  }
  // The last slices graze a slanted cuff, so keep them inside the fabric.
  const end = limits[STRIPS - 2];
  limits[STRIPS - 1] = end;
  limits[STRIPS] = end;
  const strips = limits.map(([inner, outer], k) => {
    const d = (length * Math.min(k, STRIPS - 0.6)) / STRIPS;
    const point = (q) => [(shoulder[0] + dx * d + px * q) / w, (shoulder[1] + dy * d + py * q) / h];
    return [...point(inner), ...point(outer)];
  });
  return {
    strips,
    length: length / torso,
    widths: limits.map(([a, b]) => (b - a) / torso),
  };
}

// legs: the garment is worn on the legs, so its lower half may be two separate tubes.
// lean: also find out how far an upper garment leans in the photo.
export function traceCut(
  { data, width: w, height: h, channels = 4, depth = 8 },
  { legs: isBottom = false, lean = false } = {},
) {
  const n = w * h;
  if (depth !== 8 || channels < 3 || w < 12 || h < 12) return null;
  const { outside, alpha } = findBackground({ data, width: w, height: h, channels });
  const rows = [],
    xs = [],
    ys = [];
  const colors = new Map();
  for (let y = 0; y < h; y++) {
    const spans = [];
    for (let x = 0; x < w;) {
      const start = x;
      while (x < w && !outside[y * w + x]) x++;
      if (x - start >= Math.max(2, w * 0.018)) {
        spans.push([start, x]);
        for (let j = start; j < x; j++) {
          xs.push(j);
          ys.push(y);
          const p = (y * w + j) * channels;
          const key = (data[p] >> 5) * 64 + (data[p + 1] >> 5) * 8 + (data[p + 2] >> 5);
          const bin = colors.get(key) || [0, 0, 0, 0];
          for (let k = 0; k < 3; k++) bin[k] += data[p + k];
          bin[3]++;
          colors.set(key, bin);
        }
      }
      x++;
    }
    rows.push(spans);
  }
  // Too little left means the garment blends into the background. Almost everything left
  // means the background was never separated. Neither gives a usable outline.
  if (xs.length < n * 0.055 || xs.length > n * 0.93) return null;
  const trim = Math.floor(xs.length * 0.003);
  xs.sort((a, b) => a - b);
  const left = xs[trim],
    right = xs[xs.length - 1 - trim] + 1,
    top = ys[trim],
    bottom = ys[ys.length - 1 - trim] + 1;
  const width = right - left,
    height = bottom - top;
  if (width < 9 || height < 9) return null;
  // Ragged leftovers of a garment that has the same colour as its background.
  if (xs.length < width * height * 0.36) return null;

  const rowAt = (v) => rows[clamp(Math.floor(top + height * v), 0, h - 1)];
  const range = (a, b, fn, count = 14) =>
    Array.from({ length: count }, (_, i) => fn(a + ((b - a) * i) / (count - 1))).filter(Boolean);
  const total = (v) => rowAt(v).reduce((sum, [a, b]) => sum + b - a, 0);

  // Trouser legs: two separate spans for a good part of the lower half.
  const isSplit = (v) => {
    const s = rowAt(v).filter(([a, b]) => b - a > width * 0.1);
    return s.length === 2 && s;
  };
  const split = isBottom && range(0.5, 0.95, (v) => isSplit(v), 20).length >= 9;
  let crotch = null;
  if (split) {
    crotch = 0.95;
    for (let v = 0.94; v > 0.12; v -= 0.01) {
      if (isSplit(v)) crotch = v;
      else if (crotch - v > 0.05) break;
    }
  }
  const legs = Array.from({ length: ROWS + 1 }, (_, i) => {
    const v = clamp(i / ROWS, 0.012, 0.988);
    const spans = rowAt(v);
    if (!spans.length) return null;
    const pair = isSplit(v);
    if (pair) return pair.map(([a, b]) => [a / w, b / w]);
    const a = spans[0][0],
      b = spans[spans.length - 1][1],
      m = (a + b) / 2;
    return [
      [a / w, m / w],
      [m / w, b / w],
    ];
  });
  fill(legs);

  // Garment body. Sleeves that hang next to it are separate spans or get clipped.
  const center = median(
    range(0.3, 0.95, (v) => {
      const s = rowAt(v);
      return s.length && (s[0][0] + s[s.length - 1][1]) / 2;
    }),
  );
  const body = (v) => rowAt(v).find(([a, b]) => a <= center && b >= center);
  const wide = (v) => {
    const s = body(v);
    return s && s[1] - s[0];
  };
  let torso = median(range(0.45, 0.92, wide)) || width * 0.65;
  const hem = median(range(0.86, 0.97, wide)) || torso;
  // Rows where a sleeve shows as its own span next to the body give the true body width.
  const apart = range(
    0.2,
    0.97,
    (v) => {
      const s = rowAt(v).filter(([a, b]) => b - a > width * 0.05);
      const main = s.length === 3 && s[1];
      return main && main[0] <= center && main[1] >= center && main[1] - main[0];
    },
    50,
  );
  const reaches = (v) => rowAt(v).some(([a, b]) => a < left + width * 0.12 || b > right - width * 0.12);
  if (apart.length > 1) torso = median(apart);
  else if (torso > width * 0.82 && hem < width * 0.8) torso = hem;
  else if (torso > width * 0.82 && range(0.55, 0.85, reaches).length > 8 && width > height * 0.95)
    torso = width * 0.62; // arms folded tight against the body
  // A dress or an A-line top widens all the way down. Measure it at the chest instead.
  const bust = median(range(0.2, 0.42, wide));
  const flaring = !split && apart.length < 2 && bust > 0 && hem > bust * 1.25;
  if (flaring) torso = bust;
  torso = clamp(torso, width * 0.2, width);

  let armpit = null;
  for (let v = flaring ? 0.5 : 0.9; v > 0.06; v -= 0.01) {
    const s = wide(v);
    if (s && s > torso * 1.14) {
      armpit = v;
      break;
    }
  }
  const half = torso / 2;
  // A hood or a high collar stands above the shoulders. The panel on the chest starts below it.
  let shoulderLine = 0;
  if (!isBottom && !flaring)
    for (let v = 0.01; v < 0.4; v += 0.01)
      if (wide(v) > torso * 0.82) {
        shoulderLine = v;
        break;
      }
  const lift = clamp(shoulderLine - 0.1, 0, 0.25);
  const tilt = !lean ? 0 : findTilt(outside, w, left, right, top, bottom);
  // Sleeves can reach below the hem. The body ends where its own column of fabric ends.
  let bodyEnd = 1;
  if (!split)
    for (let v = 0.99; v > 0.4; v -= 0.01) {
      const s = wide(v);
      if (s && s > torso * 0.55) {
        bodyEnd = Math.min(1, v + 0.01);
        break;
      }
    }
  const edges = Array.from({ length: ROWS + 1 }, (_, i) => {
    const v = clamp(i / ROWS, 0.012, 0.988) * bodyEnd;
    const s = body(v) || body(v - 0.02);
    if (!s) return null;
    const limit =
      armpit !== null && (!flaring || v <= armpit + 0.02) ? half * (v > armpit ? 1.06 : 1) : width;
    return [Math.max(s[0], center - limit) / w, Math.min(s[1], center + limit) / w];
  });
  fill(edges);

  // Everything outside the body, above the armpit or in a span of its own, is a sleeve.
  const sleeves = [-1, 1].map((side) => {
    if (split) return null;
    const points = [];
    const edge = center + side * half;
    let from = null,
      to = null;
    for (let y = top; y < bottom; y++) {
      const v = (y - top) / height;
      const main = rows[y].find(([a, b]) => a <= center && b >= center);
      for (const span of rows[y]) {
        if (span === main && v > (armpit ?? 0) && (flaring || span[1] - span[0] < torso * 1.14))
          continue;
        for (let x = span[0]; x < span[1]; x++) {
          if (side * (x - edge) > 0) points.push([x, y]);
        }
        if (span === main && span[0] < edge && span[1] > edge) {
          from = from ?? y;
          to = y;
        }
      }
    }
    if (points.length < xs.length * 0.012) return null;
    const anchorY = from === null ? top + height * 0.16 : (from + to) / 2;
    return traceSleeve(points, side, [edge, anchorY], torso, w, h);
  });

  // The back is not in the photo. It borrows the side strip with the fewest prints on it.
  const busy = [-1, 1].map((side) => {
    let sum = 0;
    for (let v = 0.14; v < 0.9; v += 0.012) {
      const y = clamp(Math.floor(top + height * v), 0, h - 1);
      const values = [];
      for (let k = 0.05; k < 0.28; k += 0.03) {
        const p = (y * w + Math.round(center + side * half * (1 - 2 * k))) * channels;
        values.push([data[p], data[p + 1], data[p + 2]]);
      }
      const mid = [0, 1, 2].map((c) => median(values.map((q) => q[c])));
      // Squared hue differences make a small coloured logo count more than a fold.
      for (const q of values) {
        const d = q.map((x, c) => x - mid[c]);
        const grey = (d[0] + d[1] + d[2]) / 3;
        sum += d.reduce((t, x) => t + (x - grey) ** 2, 0) + Math.abs(grey);
      }
    }
    return sum;
  });

  const bin = [...colors.values()].sort((a, b) => b[3] - a[3])[0];
  const hex =
    '#' +
    bin
      .slice(0, 3)
      .map((x) =>
        Math.round(x / bin[3])
          .toString(16)
          .padStart(2, '0'),
      )
      .join('');
  const both = sleeves.filter(Boolean);
  return {
    left: left / w,
    top: top / h,
    width: width / w,
    height: height / h,
    ratio: width / height,
    aspect: w / h,
    // Flat measurements in pixels of the same scale, for lengths and fit.
    torso: torso / (height * (bodyEnd - lift)),
    lift,
    tilt,
    bodyEnd,
    flaring,
    waist: median(range(0.015, 0.06, total, 6)) / height,
    shape: edges.map(([a, b]) => ((b - a) * w) / torso),
    edges,
    sleeves,
    sleeve: both.length ? Math.max(...both.map((s) => s.length)) : 0,
    legs,
    split,
    crotch,
    clean: busy[0] <= busy[1] ? -1 : 1,
    hex,
    alpha,
  };
}

function fill(list) {
  for (let i = 1; i < list.length; i++) list[i] = list[i] || list[i - 1];
  for (let i = list.length - 2; i >= 0; i--) list[i] = list[i] || list[i + 1];
}

const between = (list, v) => {
  const p = clamp(v, 0, 1) * (list.length - 1),
    i = Math.min(list.length - 2, Math.floor(p)),
    t = p - i;
  const blend = (a, b) => (Array.isArray(a) ? a.map((x, k) => blend(x, b[k])) : mix(a, b, t));
  return blend(list[i], list[i + 1]);
};
export const sampleRow = between;

// Turns a position on the avatar into a position in the photo.
// across: -1 to 1 over the visible front, v: 0 at the top of the panel, front: depth direction.
export function panelUV(cut, panel, side, sin, v, front) {
  // Partly follow the angle around the body, so fabric does not smear along the sides.
  const across = 0.6 * sin + (0.4 * Math.asin(clamp(sin, -1, 1))) / (Math.PI / 2);
  // No outline was found. Use the middle of the photo, which is almost always fabric.
  if (!cut) return [0.5 + 0.15 * across, 0.36 + 0.3 * clamp(v, 0, 1), front];
  const y = (value) => cut.top + cut.height * clamp(value, 0.016, 0.984);
  if (panel === 'sleeve') {
    const strip = cut.sleeves[side < 0 ? 0 : 1] || cut.sleeves[side < 0 ? 1 : 0];
    if (strip) {
      const [ix, iy, ox, oy] = between(strip.strips, v);
      const t = 0.5 + 0.43 * side * across;
      return [mix(ix, ox, t), mix(iy, oy, t), front];
    }
    const [a, b] = between(cut.edges, 0.3 + 0.5 * v);
    return [mix(a, b, 0.2 + 0.12 * side * across), y(0.3 + 0.5 * v), front];
  }
  if (panel === 'leg') {
    const [a, b] = between(cut.legs, v)[side < 0 ? 0 : 1];
    return [mix(a, b, 0.5 + 0.43 * across), y(v), front];
  }
  if (panel === 'waist') {
    const [l, r] = between(cut.legs, v);
    return [mix(l[0], r[1], 0.5 + 0.465 * across), y(v), front];
  }
  if (panel === 'torso' || panel === 'coat' || panel === 'open') {
    const lift = cut.lift || 0;
    v = lift + v * (1 - lift);
    const [a, b] = between(cut.edges, v);
    if (front < 0) {
      // Fold the clean side strip once per half. This roughly keeps the scale of the pattern,
      // meets the front at the side seams and never repeats a chest print on the back.
      const d = (1 - Math.abs(across)) / 2;
      const t = d < 0.25 ? 0.065 + d * 0.88 : 0.285 - (d - 0.25) * 0.5;
      const low = Math.max(lift + 0.08, v < 0.32 ? 0.18 + v * 0.4375 : v);
      const [c, e] = between(cut.edges, low);
      return [cut.clean < 0 ? mix(c, e, t) : mix(e, c, t), y(low * cut.bodyEnd), front];
    }
    let t = 0.5 + 0.472 * across;
    if (panel === 'coat' || panel === 'open') {
      // A coat that hangs open in the photo shows its lining in the middle. Skip that part.
      const inner = panel === 'open' ? 0.16 : 0.006;
      const open = Math.max(0, (Math.abs(across) - 0.367) / 0.633);
      t = 0.5 + Math.sign(across) * mix(inner, 0.47, open);
    }
    return [mix(a, b, t), y(v * cut.bodyEnd), front];
  }
  return [cut.left + cut.width * (0.5 + 0.43 * across), y(v), front];
}

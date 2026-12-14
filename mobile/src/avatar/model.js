import { panelUV, sampleRow } from './cut';
import { dimensions } from './body';
import { accessorySlot } from '../services/garmentTypes';

const tau = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const rgb = (hex) =>
  (hex?.match(/^#[a-f\d]{6}$/i) ? hex : '#897F91')
    .slice(1)
    .match(/../g)
    .map((s) => parseInt(s, 16) / 255);
const darker = (hex, k) =>
  '#' +
  rgb(hex)
    .map((c) =>
      Math.round(c * k * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

// Catmull-Rom through rows of numbers. Keeps silhouettes round without more control points.
function curve(keys, steps) {
  const size = Math.max(...keys.map((r) => r.length));
  const rows = keys.map((r) => Array.from({ length: size }, (_, i) => r[i] ?? 0));
  const out = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[Math.max(0, i - 1)],
      b = rows[i],
      c = rows[i + 1],
      d = rows[Math.min(rows.length - 1, i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      out.push(
        b.map(
          (_, j) =>
            0.5 *
            (2 * b[j] +
              (c[j] - a[j]) * t +
              (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
              (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t),
        ),
      );
    }
  }
  out.push(rows[rows.length - 1]);
  return out;
}
// Value of a keyed profile [[y, ...values]] at any height.
function profileAt(rows, y) {
  if (y <= rows[0][0]) return rows[0].slice(1);
  for (let i = 1; i < rows.length; i++)
    if (y <= rows[i][0]) {
      const t = smooth((y - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]));
      return rows[i].slice(1).map((v, k) => mix(rows[i - 1][k + 1], v, t));
    }
  return rows[rows.length - 1].slice(1);
}

// The most common colour in the photo. An open coat shows its lining, so there the tagged
// colour is the better one.
const mainColor = (item) =>
  (item.shape?.front === 'open' && item.color_hex) || item.cut?.hex || item.color_hex;
// How far each garment length reaches below the neck, as [shortest, longest].
const LENGTHS = {
  waist: [50, 63],
  hip: [58, 74],
  thigh: [74, 92],
  knee: [94, 108],
  ankle: [118, 130],
};

export function buildModel(profile, items) {
  const { mass, leg, arm, waist, shoulder, hip, scale } = dimensions(profile);
  const bulk = Math.sqrt(mass);
  const groups = new Map();

  // Joins rings of [x, y, z, u, v, front] with the same point count into a smooth surface.
  function surface(rings, material, { open = false, fold = 0, textured = false } = {}) {
    const item = typeof material === 'object' ? material : null;
    const color = rgb(item ? mainColor(item) : material);
    const key = (textured && item?.texture) || '';
    const last = rings[0].length - 1;
    // One flat list of 13 numbers per point: position, texture, normal, colour, fabric.
    const points = new Float32Array(rings.length * (last + 1) * 13);
    let at = 0;
    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r],
        below = rings[r ? r - 1 : 0],
        above = rings[r < rings.length - 1 ? r + 1 : r];
      for (let i = 0; i <= last; i++) {
        const p = ring[i],
          a = ring[i === 0 ? (open ? 0 : last - 1) : i - 1],
          b = ring[i === last ? (open ? last : 1) : i + 1],
          c = below[i],
          d = above[i];
        const ux = b[0] - a[0],
          uy = b[1] - a[1],
          uz = b[2] - a[2],
          vx = d[0] - c[0],
          vy = d[1] - c[1],
          vz = d[2] - c[2];
        const nx = uy * vz - uz * vy,
          ny = uz * vx - ux * vz,
          nz = ux * vy - uy * vx,
          len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        for (let k = 0; k < 6; k++) points[at++] = p[k];
        points[at++] = nx / len;
        points[at++] = ny / len;
        points[at++] = nz / len;
        points[at++] = color[0];
        points[at++] = color[1];
        points[at++] = color[2];
        points[at++] = fold;
      }
    }
    const count = (rings.length - 1) * last * 6;
    if (!groups.has(key)) groups.set(key, { size: 0, parts: [] });
    const group = groups.get(key);
    const out = new Float32Array(count * 13);
    let to = 0;
    const put = (index) => {
      out.set(points.subarray(index * 13, index * 13 + 13), to);
      to += 13;
    };
    for (let j = 1; j < rings.length; j++)
      for (let i = 0; i < last; i++) {
        const a = (j - 1) * (last + 1) + i,
          b = a + last + 1;
        put(a);
        put(a + 1);
        put(b);
        put(b);
        put(a + 1);
        put(b + 1);
      }
    group.parts.push({ out, category: item?.category || null });
    group.size += out.length;
  }

  // Horizontal sections, bottom to top. Each row is [height, half width, depth, x, z].
  // The optional gap leaves the front of a jacket open over the selected top.
  function loft(
    rows,
    material,
    {
      gap = 0,
      fold = 0,
      segments = 28,
      map = false,
      side = 0,
      box = 1,
      vAt = null,
      uvAt = null,
      dip = 0,
    } = {},
  ) {
    const cut = material?.cut;
    const bottom = rows[0][0],
      span = rows[rows.length - 1][0] - bottom || 1;
    const rings = rows.map(([y, w, d, x = 0, z = 0]) => {
      const v = vAt ? vAt(y) : 1 - (y - bottom) / span;
      return Array.from({ length: segments + 1 }, (_, i) => {
        const a = gap + ((tau - gap * 2) * i) / segments;
        const sin = Math.sin(a),
          cos = Math.cos(a);
        const ripple =
          fold &&
          fold *
            (0.48 * Math.sin(9 * a + y * 0.11) +
              0.24 * Math.cos(15 * a - y * 0.23) +
              0.28 * Math.sin(6 * a + y * 0.57));
        const bx = box === 1 ? sin : Math.sign(sin) * Math.abs(sin) ** box,
          bz = box === 1 ? cos : Math.sign(cos) * Math.abs(cos) ** box;
        // The neckline sits lower in front. The top strip of the photo shows the inside of
        // the collar at the back of the neck, so the front skips it.
        const drop = dip && cos > 0 ? cos * Math.exp((y - neck) / 3.6) : 0;
        return [
          x + (w + ripple) * bx,
          y - dip * drop,
          z + (d + ripple) * bz,
          ...(uvAt
            ? uvAt(sin, cos, x + w * bx, y)
            : map
              ? panelUV(cut, map, side, sin, v + 0.05 * drop, cos)
              : [0.5, 0.5, cos]),
        ];
      });
    });
    surface(rings, material, { open: gap > 0, fold, textured: Boolean(map) });
  }

  // Sections across a path, listed from the far end up. Each row is [x, y, z, width, depth, v].
  function tube(rows, material, { fold = 0, segments = 20, map = false, side = 0, hem = 0 } = {}) {
    const rings = rows.map(([x, y, z, w, d, v = 0.5], r) => {
      const a = rows[Math.max(0, r - 1)],
        b = rows[Math.min(rows.length - 1, r + 1)];
      let tx = b[0] - a[0],
        ty = b[1] - a[1],
        tz = b[2] - a[2];
      const len = Math.hypot(tx, ty, tz) || 1;
      tx /= len;
      ty /= len;
      tz /= len;
      // Frame: across stays in the frontal plane, forward completes it.
      const flat = Math.hypot(tx, ty) || 1;
      const ax = ty / flat,
        ay = -tx / flat;
      const fx = ay * tz,
        fy = -ax * tz,
        fz = ax * ty - ay * tx;
      return Array.from({ length: segments + 1 }, (_, i) => {
        const t = (tau * i) / segments,
          sin = Math.sin(t),
          cos = Math.cos(t);
        const ripple = fold && fold * (0.5 * Math.sin(5 * t + v * 21) + 0.4 * Math.sin(3 * t - v * 34));
        const p = (w + ripple) * sin,
          q = (d + ripple) * cos;
        return [
          x + ax * p + fx * q,
          y + ay * p + fy * q,
          z + fz * q,
          ...(map ? panelUV(material?.cut, map, side, sin, v, cos) : [0.5, 0.5, cos]),
        ];
      });
    });
    if (hem) {
      // Turn the edge inwards so the opening has thickness.
      const [c, next] = rows;
      const inward = (k, up) =>
        rings[0].map(([x, y, z, ...uv]) => [
          c[0] + (x - c[0]) * k + (next[0] - c[0]) * up,
          c[1] + (y - c[1]) * k + (next[1] - c[1]) * up,
          c[2] + (z - c[2]) * k + (next[2] - c[2]) * up,
          ...uv,
        ]);
      rings.unshift(inward(1 - hem * 2, 0.8), inward(1 - hem, 0));
    }
    surface(rings, material, { fold, textured: Boolean(map) });
  }

  const oval = (x, y, z, w, h, d, col, segments = 18) =>
    loft(
      Array.from({ length: 11 }, (_, i) => {
        const a = Math.PI * (i / 10 - 0.5);
        return [y + h * Math.sin(a), Math.max(0.01, w * Math.cos(a)), d * Math.cos(a), x, z];
      }),
      col,
      { segments },
    );

  const find = (cat) => items.find((c) => c.category === cat);
  const top = find('top'),
    pants = find('bottom'),
    coat = find('outerwear'),
    shoes = find('shoes');
  const accessories = items.filter((c) => c.category === 'accessory');
  const name = (c) => (c?.subcategory || '').toLocaleLowerCase('tr-TR');
  const skin = '#C99B80',
    base = '#E5DED9',
    dark = '#262228',
    hair = '#2B2225';
  const worn = (slot) => accessories.find((c) => accessorySlot(c) === slot);
  const cap = worn('hat'),
    glasses = worn('glasses'),
    gloves = worn('gloves');

  // ---- Measurements of the clothes, read from their photos when possible ----
  const belt = leg + 20;
  const neck = 150.6;
  const topLength = (item, fallback) => {
    const cut = item?.cut;
    const measured = cut
      ? clamp(
          cut.torso > 0.46 ? 62 * (0.71 / cut.torso) ** 0.36 : 72.5 * (0.46 / cut.torso) ** 1.15,
          52,
          112,
        )
      : fallback;
    const known = LENGTHS[item?.shape?.length];
    return known ? clamp(measured, ...known) : measured;
  };
  const fit = (cut) => (cut ? clamp((cut.torso - 0.64) * 12, 0, 3.4) : 1);
  const longName = /kazak|sweat|kapüş|uzun kol|triko|hırka|hoodie/;
  const shortName = /tişört|t-shirt|tshirt|polo|kısa kol/;
  // Sleeve end as a share of the arm, 0 for sleeveless.
  function sleeveReach(item) {
    const cut = item?.cut;
    const named = longName.test(name(item)) ? 1 : shortName.test(name(item)) ? 0.4 : null;
    const known = item?.shape?.sleeves;
    if (/atlet|askılı|kolsuz|yelek/.test(name(item)) || known === 'none') return 0;
    // Sleeves that lie against the body are invisible in the outline. Bare arms under a coat
    // look far worse than a sleeve too many, so without other knowledge there is a sleeve.
    if (known === 'long' || item?.category === 'outerwear') return 1;
    if (!cut?.sleeve) return named ?? (known ? 0.42 : /elbise/.test(name(item)) ? 0 : 1);
    if (known === 'short') return clamp((cut.sleeve * 50 + 8) / arm, 0.28, 0.6);
    const measured = (cut.sleeve * 50 + 8) / arm;
    if (named === 1) return 1;
    if (named) return clamp(measured, 0.28, 0.6);
    return measured > 0.78 ? 1 : clamp(measured, 0.2, 0.78);
  }

  // ---- Body ----
  const chest = Math.max(shoulder - 2.4, waist * 0.9),
    belly = waist * 0.75;
  const bodyRows = [
    [leg - 6, hip * 0.97, hip * 0.7],
    [leg + 5, hip, hip * 0.74],
    [belt + 6, waist * 0.97, belly],
    [126, chest * 0.98, Math.max(11.6 * mass, belly * 0.86)],
    [134, chest + 0.3, 11.3 * mass],
    [139, shoulder - 2, 9.8 * mass],
    [142.3, shoulder - 2.9, 8.3 * mass],
    [144.9, shoulder - 6, 7.1 * bulk],
    [147.2, shoulder * 0.47 * 0.98, 6.4],
    [neck - 0.8, 6.3, 5.9],
    [neck + 1, 5.5, 5.4],
  ];
  const bodyAt = (y) => profileAt(bodyRows, y);

  // Arms hang a little away from the body and bend slightly forward at the elbow.
  const coatCut = coat?.cut;
  const reach = Math.max(shoulder + 5.2, waist + 8.2, hip + 7.4) + (coat ? 1.6 : 0);
  const sx = shoulder - 0.4;
  const wristY = 145 - arm * 0.985;
  // [x, y, z, skin radius] from the shoulder to the wrist.
  const armPath = curve(
    [
      [sx - 5.6, 137.2, -0.3, 4.2 * bulk],
      [sx - 1.6, 137, -0.3, 4.6 * bulk],
      [sx + 0.9, 133.6, -0.3, 4.65 * bulk],
      [mix(sx + 1.6, reach, 0.3), mix(138, wristY, 0.3), -0.4, 4.5 * bulk],
      [mix(sx + 1.6, reach, 0.56), mix(138, wristY, 0.52), -0.2, 4.0 * bulk],
      [mix(sx + 1.6, reach, 0.78), mix(138, wristY, 0.75), 1.2, 3.7 * bulk],
      [reach, wristY, 3.4, 2.75 * Math.sqrt(bulk)],
    ],
    6,
  );
  // Share of the arm length covered at each point, measured from the shoulder seam.
  const seam = 4;
  const travelled = [0];
  for (let i = 1; i < armPath.length; i++) {
    const [a, b] = [armPath[i - 1], armPath[i]];
    travelled.push(travelled[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  const whole = travelled[travelled.length - 1] - travelled[seam];
  const armRow = (share) => {
    const target = travelled[seam] + share * whole;
    let i = travelled.findIndex((d) => d >= target);
    if (i < 0) i = travelled.length - 1;
    if (i === 0) return armPath[0];
    const t = (target - travelled[i - 1]) / (travelled[i] - travelled[i - 1] || 1);
    return armPath[i - 1].map((v, k) => mix(v, armPath[i][k], t));
  };
  const start = -travelled[seam] / whole;

  function sleeve(item, side, share, extra) {
    const strip = item?.cut?.sleeves?.[side < 0 ? 0 : 1] || item?.cut?.sleeves?.[side < 0 ? 1 : 0];
    const long = share > 0.97;
    const count = Math.max(9, Math.round(26 * share));
    const rows = [];
    for (let i = count; i >= -4; i--) {
      const s = i < 0 ? (start * -i) / 4 : (share * i) / count;
      const v = clamp(s / share, 0, 1);
      const [x, y, z, r] = armRow(s);
      // A flat sleeve of width w closes into a tube with radius w / pi.
      const measured = strip ? (sampleRow(strip.widths, v) * 50) / Math.PI : r + 1.1;
      const loose = clamp(measured, r + 0.75, r + 2.7) + extra;
      let radius = mix(r + 0.45 + extra, loose, smooth(clamp(s * 2.6, 0, 1)));
      if (long) {
        // Fabric gathers above the cuff, then the cuff holds it at the wrist.
        const cuff = clamp((v - 0.91) / 0.03, 0, 1);
        radius = mix(radius, Math.max(r + 0.85, Math.min(radius, 4.5)) + extra * 0.5, smooth(cuff));
      }
      rows.push([side * x, y, z, radius, radius * 1.04, v]);
    }
    tube(rows, item || base, {
      hem: 0.06,
      fold: long ? 0.3 : 0.16,
      map: 'sleeve',
      side,
      segments: 22,
    });
  }

  // ---- Head ----
  loft(
    curve(
      [
        [143, 8.6, 7.2],
        [147, 6.4, 5.9],
        [151, 5.5, 5.5],
        [157, 5.4, 5.6, 0, 0.2],
      ],
      3,
    ),
    skin,
  );
  loft(
    curve(
      [
        [152.2, 0.5, 0.7, 0, 5.6],
        [152.8, 2.7, 2.8, 0, 5],
        [154.6, 4.7, 5.6, 0, 3.3],
        [157.5, 6.2, 7.9, 0, 1.6],
        [161, 7.15, 8.8, 0, 0.5],
        [165, 7.6, 9.2],
        [169, 7.4, 9, 0, -0.2],
        [172.6, 6, 7.6, 0, -0.4],
        [175, 3.4, 4.7, 0, -0.5],
        [175.8, 0.1, 0.1, 0, -0.5],
      ],
      3,
    ),
    skin,
    { segments: 32, box: 0.94 },
  );
  for (const s of [-1, 1]) {
    oval(7.35 * s, 161.6, -0.8, 1.0, 2.4, 1.6, skin);
    oval(s * 3, 162.5, 7.8, 1.3, 0.66, 0.8, '#EDE6E1');
    oval(s * 3, 162.52, 8.22, 0.72, 0.68, 0.5, '#35261F');
    oval(s * 2.95, 163.25, 7.86, 1.62, 0.3, 0.95, darker(skin, 0.72));
    tube(
      [
        [s * 1.5, 164.9, 8.75, 0.12, 0.2],
        [s * 2.3, 165.2, 8.6, 0.36, 0.4],
        [s * 3.4, 165.3, 8.2, 0.33, 0.4],
        [s * 4.5, 164.9, 7.5, 0.1, 0.15],
      ],
      hair,
      { segments: 10 },
    );
  }
  // Nose and mouth.
  loft(
    curve(
      [
        [158.5, 0.4, 0.3, 0, 8.7],
        [159, 1.25, 1.15, 0, 9],
        [160, 1.05, 1.3, 0, 9.1],
        [162, 0.62, 0.8, 0, 8.9],
        [164.6, 0.5, 0.35, 0, 8.6],
      ],
      3,
    ),
    skin,
    { segments: 14 },
  );
  oval(0, 156.75, 8.75, 1.75, 0.3, 0.75, '#9F6254');
  oval(0, 156.25, 8.6, 1.4, 0.38, 0.75, '#B5776A');
  if (cap) {
    loft(
      curve(
        [
          [165.6, 8.4, 9.9],
          [167.4, 8.6, 10.2],
          [171, 8.15, 9.6],
          [174.4, 6.4, 7.6],
          [176.6, 3.6, 4.5],
          [177.2, 0.1, 0.1],
        ],
        3,
      ),
      cap,
      { fold: 0.1 },
    );
    if (!/bere/.test(name(cap))) oval(0, 166.2, 10.4, 7.4, 0.55, 7, cap, 26);
    oval(0, 177.1, 0, 0.8, 0.5, 0.8, cap);
    loft(
      [
        [158.5, 5.9, 5.2, 0, -3.4],
        [161, 7.4, 6.7, 0, -2.8],
        [166, 8, 8, 0, -1.9],
      ],
      hair,
    );
  } else {
    // Short hair: full at the crown, tight at the sides, clear of the forehead.
    loft(
      curve(
        [
          [157.4, 5.2, 3.6, 0, -4.6],
          [160, 6.9, 5.8, 0, -3.6],
          [164, 7.95, 7.5, 0, -2.4],
          [168.2, 8.15, 8.9, 0, -0.9],
          [171.5, 7.9, 9.6, 0, 0.2],
          [174.6, 6.6, 8.2, 0, 0.5],
          [176.9, 4, 5.2, 0, 0.4],
          [177.7, 0.1, 0.1, 0, 0.3],
        ],
        4,
      ),
      hair,
      { segments: 36, fold: 0.22 },
    );
  }
  if (glasses) {
    for (const s of [-1, 1]) {
      oval(3.75 * s, 162.4, 9.05, 3.35, 2.45, 0.85, glasses, 24);
      oval(7.35 * s, 163.3, 4.4, 0.35, 0.4, 5.4, glasses);
      oval(4.3 * s, 163.6, 9.72, 0.9, 0.13, 0.2, '#A59EAC');
    }
    oval(0, 163, 9.75, 1.5, 0.35, 0.4, glasses);
  }

  // ---- Trousers or skirt, legs and shoes ----
  const cutB = pants?.cut;
  const skirt =
    /etek/.test(name(pants)) ||
    (cutB && !cutB.split && cutB.ratio > 0.62 && !/pant|jean|kot|şort/.test(name(pants)));
  const legX = hip * 0.5;
  const legEndLimit = 24;
  const hemTop = neck - topLength(top, 64);
  const croppedTop = hemTop > leg + 10;
  // Trousers stop just inside the top that covers them, so they never show through it.
  const coverY = croppedTop ? belt : Math.max(hemTop + 2.5, legEndLimit);
  const namedShort = /şort|short|bermuda/.test(name(pants));
  const namedLong = /pantolon|jean|kot|chino|eşofman|tayt/.test(name(pants));
  // The waistband is about 40 cm flat on every size, which sets the scale of the photo.
  const bottomLength = cutB
    ? clamp(Math.min(40 / (cutB.waist || 0.4), 52 / cutB.ratio), 26, 100)
    : namedShort
      ? 46
      : 100;
  const full = !skirt && !namedShort && (namedLong || bottomLength > 78);
  const legEnd = full ? 6.2 : Math.max(8, belt - Math.min(bottomLength, skirt ? 92 : 74));
  const dress = top?.cut && !pants && topLength(top) > 84;
  const bare = dress || skirt || !full;
  const crotchY = leg * 0.985;
  // Line the crotch in the photo up with the crotch of the avatar.
  const legV = (y) => {
    // Stay just above the photo's crotch, where the gap between the legs casts a shadow.
    const c = cutB?.crotch ? clamp(cutB.crotch - 0.05, 0.08, 0.3) : (belt - crotchY) / (belt - legEnd);
    return y > crotchY
      ? (c * (belt - y)) / (belt - crotchY)
      : mix(c, 1, (crotchY - y) / (crotchY - legEnd));
  };
  const flat = (belt - legEnd) / Math.PI;
  // Above the crotch both trouser legs and the hips share one mapping, so no seam shows.
  const hipUV = (cos, x, y) =>
    panelUV(cutB, 'waist', 0, clamp(x / (hip + 0.6), -1, 1), clamp(legV(y), 0.012, 1), cos);
  const legUV = (side) => (sin, cos, x, y) => {
    const leg = panelUV(cutB, 'leg', side, sin, clamp(legV(y), 0, 1), cos);
    const k = smooth(clamp((y - crotchY + 7) / 8, 0, 1));
    return k ? leg.map((v, i) => mix(v, hipUV(cos, x, y)[i], k)) : leg;
  };
  const shoeColor = shoes || '#E4DDD9';
  for (const s of [-1, 1]) {
    const x = legX * s,
      ankle = x + s * 1.2,
      thigh = hip * 0.5;
    const skinLeg = [
      [5, 3.2, 3.8, ankle, -0.6],
      [12, 3.1, 3.6, ankle, -0.6],
      [leg * 0.36, 4.9, 5.4, ankle, -1],
      [leg * 0.52, 4.8, 5.2, x + s * 0.6, -0.2],
      [leg * 0.6, 5.5, 5.9, x + s * 0.5, 0],
      [leg * 0.85, thigh * 0.93, hip * 0.57, x, 0],
      [leg + 3, thigh * 0.97, hip * 0.63, x, 0],
    ].map(([y, w, d, ...r]) => [
      y,
      w * (y < leg * 0.8 ? bulk : 1),
      d * (y < leg * 0.8 ? bulk : 1),
      ...r,
    ]);
    if (bare) loft(curve(skinLeg, 4), skin);
    if (!skirt && !dress) {
      const rows = [];
      const n = full ? 30 : 16;
      for (let i = 0; i <= n; i++) {
        const y = mix(legEnd, Math.min(leg + 3, coverY), i / n);
        const [w, d, cx, cz] = profileAt(skinLeg, y);
        const v = legV(y);
        let r = w + 0.9;
        if (cutB?.split) {
          const [a, b] = sampleRow(cutB.legs, v)[s < 0 ? 0 : 1];
          r = ((b - a) / cutB.height) * cutB.aspect * flat;
        } else if (/bol|eşofman|geniş/.test(name(pants))) r = w + 2.4;
        const limit = Math.abs(cx) - 0.3; // legs may touch but not pass through each other
        r = clamp(r, w + 0.7, Math.max(w + 0.7, Math.min(limit, w + 4.6)));
        const blend = smooth(clamp((y - leg * 0.78) / (leg * 0.2), 0, 1));
        r = mix(r, thigh * 1.0, blend);
        // Fabric breaks softly over the shoe.
        const stack = full ? Math.exp(-((y - 12) ** 2) / 60) * Math.sin(y * 1.1) * 0.45 : 0;
        rows.push([
          y,
          r + stack,
          Math.max(r * mix(1.05, 1, blend), d + 0.8) + stack,
          cx,
          cz + (y < 16 && full ? 0.5 : 0),
        ]);
      }
      const [by, bw, bd, bx, bz] = rows[0];
      loft(
        [[by + 1.2, bw - 0.7, bd - 0.7, bx, bz], [by + 0.05, bw - 0.3, bd - 0.3, bx, bz], ...rows],
        pants || dark,
        { fold: 0.26, map: 'leg', side: s, uvAt: legUV(s), segments: 28 },
      );
    }
    // Sole and upper.
    loft(
      [
        [0.2, 4.5, 12, ankle, 4.6],
        [0.5, 4.95, 12.8, ankle, 4.6],
        [2.4, 5.05, 13, ankle, 4.6],
        [3.1, 4.8, 12.6, ankle, 4.6],
      ],
      '#EDEBEA',
      { box: 0.9 },
    );
    loft(
      curve(
        [
          [3, 4.85, 12.6, ankle, 4.6],
          [4.6, 4.85, 12.3, ankle, 4.4],
          [6.6, 4.5, 10.2, ankle, 2.9],
          [8.6, 4.1, 7, ankle, 0.6],
          [10.6, 3.9, 5, ankle, -0.6],
          [11.6, 3.5, 4.4, ankle, -0.7],
        ],
        3,
      ),
      shoeColor,
      { map: 'item' },
    );
    for (let k = 0; k < 4; k++)
      oval(ankle, 6.5 + k * 0.85, 12 - k * 1.75, 2.5 - k * 0.1, 0.26, 0.5, '#ECE8E7');
  }
  if (skirt) {
    const rows = [];
    for (let i = 0; i <= 22; i++) {
      const y = mix(legEnd, belt, i / 22),
        v = (belt - y) / (belt - legEnd);
      const [w, d] = bodyAt(y);
      let r = Math.max(w, hip * (y < leg + 5 ? 1.02 + (leg + 5 - y) * 0.004 : 0)) + 0.6;
      if (cutB) {
        const [l, q] = sampleRow(cutB.legs, v);
        const wide = ((q[1] - l[0]) / cutB.width) * cutB.ratio * (belt - legEnd) * 0.5;
        r = clamp(wide, r, r + 11);
      }
      rows.push([y, r, d + (r - w) * 0.9]);
    }
    loft(rows, pants, { fold: 0.7, map: 'waist', segments: 48 });
  } else if (!dress)
    loft(
      [crotchY - 3.5, crotchY - 1, leg + 3, leg + 8, leg + 13, belt - 1, belt]
        .map((y) => Math.min(y, Math.max(coverY, crotchY - 3)))
        .filter((y, i, all) => !i || y > all[i - 1])
        .map((y, i) => {
          const [w, d] = bodyAt(y);
          const k = i === 0 ? 0.3 : i === 1 ? 0.74 : 1;
          const under = 0.5;
          return [y, (w + 0.1) * k, (d + under) * (i === 0 ? 0.45 : i === 1 ? 0.8 : 1)];
        }),
      pants || dark,
      { fold: 0.08, map: 'waist', segments: 40, uvAt: (sin, cos, x, y) => hipUV(cos, x, y) },
    );

  // ---- Torso, top and coat ----
  function shell(item, ease, length, offset) {
    const cut = item?.cut;
    const hem = neck - length;
    const n = Math.round(length / 1.9);
    const reference = cut && !cut.flaring ? sampleRow(cut.shape, 0.5) : 1;
    const rows = [];
    for (let i = 0; i <= n; i++) {
      const y = mix(hem, neck, i / n),
        v = 1 - i / n;
      const [w, d] = bodyAt(y);
      const lower = smooth(clamp((138 - y) / 14, 0, 1)); // ease opens below the shoulders
      const clear = offset + 0.45 * smooth(clamp((leg + 14 - y) / 6, 0, 1));
      let width = w + clear + ease * lower;
      let depth = d + clear + ease * 0.6 * lower;
      // Fabric hangs from the chest. It does not follow the waist in.
      const hang = chest + offset + ease * 0.55;
      if (y < 130) {
        const soft = smooth(clamp((130 - y) / 18, 0, 1)) * 0.72;
        width = Math.max(width, mix(width, hang, soft));
      }
      if (cut && y < 128) {
        // Keep the outline of the photo: tapered, straight or flared.
        const flare = (sampleRow(cut.shape, v) / reference - 1) * chest;
        const change = clamp(flare, -2.5, 13) * smooth(clamp((128 - y) / 16, 0, 1));
        width = Math.max(w + offset + 0.5, width + change);
        depth += Math.max(0, change) * 0.6;
      }
      const crease =
        0.3 * Math.sin(y * 0.83) * Math.exp(-Math.abs(y - belt - 2) / 15) * (y < 126 ? 1 : 0);
      rows.push([y, width + crease, depth + crease * 1.2]);
    }
    return rows;
  }
  const lip = (rows) => {
    const [y, w, d] = rows[0];
    return [[y + 1.4, w - 0.9, d - 0.9], [y + 0.05, w - 0.35, d - 0.35], ...rows];
  };

  const topReach = sleeveReach(top);
  const coatReach = coat ? sleeveReach({ ...coat, subcategory: name(coat).replace('triko', '') }) : 0;
  const lengthTop = topLength(top, 64);
  const easeTop = fit(top?.cut) * (coat ? 0.45 : 1);
  if (hemTop > leg + 12)
    loft(
      [leg + 8, belt, belt + 8, 116].map((y) => {
        const [w, d] = bodyAt(y);
        return [y, w + 0.45, d + 0.4];
      }),
      base,
    );
  const topRows = shell(top, easeTop, lengthTop, 0.9);
  loft(lip(topRows), top || base, {
    fold: 0.24,
    map: 'torso',
    segments: 48,
    box: 0.93,
    dip: top?.cut ? 3 : 0,
    vAt: (y) => clamp((neck - y) / lengthTop, 0, 1),
  });
  if (!top?.cut) {
    // Without a photo outline, model the neckline that the photo would have shown.
    loft(
      [
        [149.2, 7.4, 7],
        [150.9, 6.5, 6.4],
        [151.4, 5.8, 5.8],
      ],
      top || base,
      { fold: 0.06 },
    );
  }
  for (const item of [top, coat]) {
    if (!item || !(item.shape?.hood || /kapüş|hood|parka/.test(name(item)))) continue;
    const out = item === coat ? 1.9 : 0;
    loft(
      curve(
        [
          [139, 9, 2.6, 0, -8.2],
          [143, 11.2, 5, 0, -6.6],
          [147.5, 11, 7.4, 0, -4],
          [151, 8.8, 7.4, 0, -2.4],
          [153, 6.9, 6.4, 0, -1.4],
          [152, 6, 5.8, 0, -1],
        ].map(([y, w, d, x, z]) => [y + out * 0.4, w + out, d + out, x, z - out * 0.5]),
        4,
      ),
      item,
      { fold: 0.3, segments: 32 },
    );
  }

  for (const side of [-1, 1]) {
    const visible = coat ? Math.max(coatReach, topReach) : topReach;
    if (visible < 0.97) {
      const rows = [];
      const from = Math.max(visible - 0.1, start);
      for (let i = 14; i >= 0; i--) {
        const [x, y, z, r] = armRow(mix(from, 1, i / 14));
        rows.push([side * x, y, z, r, r * 1.03]);
      }
      tube(rows, skin, { segments: 18 });
    }
    if (topReach && (!coat || coatReach < topReach))
      sleeve(top, side, topReach, coat ? 0 : easeTop * 0.12);
    if (coat && coatReach) sleeve(coat, side, coatReach, 1.15);
    // Relaxed hand: palm, four curled fingers and a thumb.
    const hx = side * reach,
      hy = wristY;
    tube(
      [
        [hx + side * 0.2, hy - 9, 4.9, 2.9, 1.35],
        [hx + side * 0.3, hy - 7, 4.7, 3.5, 1.65],
        [hx + side * 0.2, hy - 4, 4.3, 3.4, 1.85],
        [hx, hy - 1, 3.8, 2.65, 2.2],
        [hx - side * 0.1, hy + 2, 3.2, 2.72 * Math.sqrt(bulk), 2.78 * Math.sqrt(bulk)],
      ],
      gloves || skin,
      { segments: 16 },
    );
    for (let f = 0; f < 4; f++) {
      const fx = hx + side * 0.25 + (f - 1.5) * 1.5,
        long = 7 - 0.75 * Math.abs(f - 1.4);
      tube(
        curve(
          [
            [fx, hy - 8.2 - long, 6.2, 0.1, 0.1],
            [fx, hy - 8 - long, 6.1, 0.55, 0.55],
            [fx, hy - 8.2 - long * 0.55, 5.7, 0.8, 0.8],
            [fx, hy - 7.6, 4.8, 0.88, 0.95],
          ],
          3,
        ),
        gloves || skin,
        { segments: 10 },
      );
    }
    tube(
      curve(
        [
          [hx - side * 3.6, hy - 9.2, 7.3, 0.1, 0.1],
          [hx - side * 3.6, hy - 8.8, 7.2, 0.7, 0.7],
          [hx - side * 3.5, hy - 6.2, 6.4, 0.95, 0.95],
          [hx - side * 1.9, hy - 2.6, 4.5, 1.15, 1.2],
        ],
        3,
      ),
      gloves || skin,
      { segments: 10 },
    );
  }

  if (coat) {
    const extra = /kaban|palto|trenç/.test(name(coat)) ? 14 : 0;
    const closed = coat.shape?.front === 'closed';
    const own = Math.max(topLength(coat, 66) + (coatCut ? 0 : extra), extra && !coat.shape ? 80 : 0);
    // A zipped coat tucks away a top that is only a little longer. A clearly longer one shows.
    const length = closed && lengthTop - own < 10 ? Math.max(own, lengthTop + 1.5) : own;
    const rows = shell(coat, Math.max(1.2, fit(coatCut)), length, 2.6).map(([y, w, d]) => [
      y,
      w,
      d + (y < 142 ? 0.9 : 0.4),
    ]);
    const vAt = (y) => clamp((neck - y) / length, 0, 1);
    // A coat that is zipped up in its photo is worn zipped up, so its own front stays visible.
    loft(closed ? lip(rows) : rows, coat, {
      gap: closed ? 0 : 0.44,
      fold: 0.24,
      map: closed ? 'torso' : coat.shape?.front === 'open' ? 'open' : 'coat',
      segments: 48,
      box: 0.93,
      vAt,
      dip: closed ? 3 : 2,
    });
    const lining = darker(mainColor(coat), 0.5);
    loft(
      rows.map(([y, w, d]) => [y, w - 0.55, d - 0.55]),
      lining,
      { gap: closed ? 0 : 0.44, segments: 40, box: 0.93, dip: closed ? 3 : 2 },
    );
    for (const side of closed ? [] : [-1, 1])
      loft(
        rows.map(([y, w, d]) => [
          y - 2 * Math.cos(0.44) * Math.exp((y - neck) / 3.6),
          0.4,
          0.45,
          side * (w - 0.2) * Math.sin(0.44) ** 0.93,
          (d - 0.2) * Math.cos(0.44) ** 0.93,
        ]),
        darker(mainColor(coat), 0.72),
        { segments: 8 },
      );
  }

  // ---- Remaining accessories ----
  for (const accessory of accessories.filter((c) => c !== cap && c !== glasses)) {
    const slot = accessorySlot(accessory);
    // Gloves are drawn with the hands. A zipped coat covers a necklace.
    if (slot === 'gloves' || (slot === 'necklace' && coat?.shape?.front === 'closed')) continue;
    if (slot === 'watch' || slot === 'bracelet') {
      // The watch sits on one wrist and the bracelet on the other, just below the cuff.
      const side = slot === 'watch' ? 1 : -1;
      const [x, y, z, r] = armRow(1);
      const thick = slot === 'watch' ? 0.9 : 0.5;
      tube(
        [
          [side * x, y - 1.2 - thick, z + 0.3, r + 0.75, r + 0.85],
          [side * x, y - 1.2 - thick * 0.5, z + 0.25, r + 1.05, r + 1.15],
          [side * x, y - 1.2 + thick * 0.5, z + 0.15, r + 1.05, r + 1.15],
          [side * x, y - 1.2 + thick, z + 0.1, r + 0.75, r + 0.85],
        ],
        accessory,
        { segments: 24 },
      );
      if (slot === 'watch') {
        oval(side * (x + 0.5), y - 1.2, z + r + 1.1, 1.9, 1.9, 0.6, accessory);
        oval(side * (x + 0.5), y - 1.2, z + r + 1.55, 1.45, 1.45, 0.3, '#F3F1EE');
      }
    } else if (slot === 'ring')
      tube(
        [-0.35, 0.35].map((d) => [-(reach + 0.63), wristY - 9.4 + d, 5.1, 1.02, 1.08]),
        accessory,
        { segments: 14 },
      );
    else if (slot === 'scarf')
      loft(
        curve(
          [
            [145, 8.6, 8.4, 0, 1],
            [148, 9.6, 9.8, 0, 1],
            [151.5, 8.8, 9, 0, 0.8],
            [154, 6.6, 7, 0, 0.4],
          ],
          3,
        ),
        accessory,
        { map: 'item', fold: 0.5 },
      );
    else if (slot === 'belt')
      loft(
        [belt - 3, belt + 0.4].map((y) => {
          const [w, d] = bodyAt(y);
          return [y, w + 1.1, d + 1.3];
        }),
        accessory,
      );
    else if (slot === 'necklace') {
      // A chain from the sides of the neck down to a pendant on the chest, over the clothes.
      const chain = Array.from({ length: 21 }, (_, i) => {
        const t = -1 + i / 10;
        const y = 149.4 - 12 * (1 - Math.abs(t) ** 1.7);
        const x = 7.2 * Math.sin((t * Math.PI) / 2);
        const [w, d] = profileAt(topRows, y);
        const front = d * Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) + (y > 146 ? 0.9 : 1.1);
        return [x, y, front, 0.34, 0.34];
      });
      tube(chain, accessory, { segments: 8 });
      const [, y, z] = chain[10];
      oval(0, y - 1.3, z + 0.1, 1.1, 1.4, 0.5, accessory);
    } else if (slot === 'earrings')
      for (const s of [-1, 1]) oval(7.6 * s, 158.4, -0.5, 0.7, 1.1, 0.6, accessory);
    else
      loft(
        curve(
          [
            [wristY - 30, 8, 3.4, -reach - 1, 6],
            [wristY - 29, 9, 4.4, -reach - 1, 6],
            [wristY - 18, 9, 4.2, -reach - 1, 6],
            [wristY - 14, 7.4, 3, -reach - 1, 6],
          ],
          3,
        ),
        accessory,
        { map: 'item', box: 0.7 },
      );
  }

  // Soft contact shadow. The shader fades it out from the centre (fabric = -1).
  const shadow = [0.01, 0.35, 0.7, 1].map((k) =>
    Array.from({ length: 33 }, (_, i) => {
      const a = (tau * i) / 32;
      return [k * 31 * Math.sin(a), 0, 3 + k * 19 * Math.cos(a), k, 0, 1];
    }),
  );
  surface(shadow, '#3A3540', { fold: -1 });

  return {
    scale,
    marks: { neck: 143, wrist: wristY + 4, hand: hip + 4, belt, ankle: 12 },
    groups: Array.from(groups, ([uri, { size, parts }]) => {
      const vertices = new Float32Array(size);
      let offset = 0;
      // Which garment each run of triangles belongs to, so a tap can be traced back to it.
      const owners = [];
      for (const { out, category } of parts) {
        vertices.set(out, offset);
        offset += out.length;
        owners.push([offset, category]);
      }
      return { uri, vertices, owners };
    }),
  };
}

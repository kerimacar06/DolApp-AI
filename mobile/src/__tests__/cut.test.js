import { traceCut, panelUV } from '../avatar/cut';
import { buildModel } from '../avatar/model';

const SIZE = 120;
const TEE = [
  0.36, 0.06, 0.5, 0.1, 0.64, 0.06, 0.78, 0.12, 0.97, 0.36, 0.84, 0.46, 0.71, 0.32, 0.71, 0.94, 0.29,
  0.94, 0.29, 0.32, 0.16, 0.46, 0.03, 0.36, 0.22, 0.12,
];
const LONG = [
  0.38, 0.05, 0.5, 0.1, 0.62, 0.05, 0.76, 0.12, 0.97, 0.85, 0.86, 0.9, 0.72, 0.4, 0.72, 0.95, 0.28, 0.95,
  0.28, 0.4, 0.14, 0.9, 0.03, 0.85, 0.24, 0.12,
];
const TROUSERS = [0.3, 0.03, 0.7, 0.03, 0.76, 0.97, 0.55, 0.97, 0.5, 0.3, 0.45, 0.97, 0.24, 0.97];
const DRESS = [
  0.36, 0.03, 0.44, 0.1, 0.56, 0.1, 0.64, 0.03, 0.66, 0.3, 0.62, 0.42, 0.9, 0.97, 0.1, 0.97, 0.38, 0.42,
  0.34, 0.3,
];
const VEST = [0.3, 0.03, 0.4, 0.15, 0.6, 0.15, 0.7, 0.03, 0.75, 0.3, 0.75, 0.97, 0.25, 0.97, 0.25, 0.3];

function inside(shape, x, y) {
  let hit = false;
  for (let i = 0, j = shape.length - 2; i < shape.length; j = i, i += 2) {
    const [ax, ay, bx, by] = [shape[i], shape[i + 1], shape[j], shape[j + 1]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
}
// background null means transparent.
function photo(shape, { background = null, colour = () => [30, 60, 140] } = {}) {
  const channels = background ? 3 : 4;
  const data = new Uint8Array(SIZE * SIZE * channels);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const [u, v] = [(x + 0.5) / SIZE, (y + 0.5) / SIZE];
      const on = inside(shape, u, v);
      const value = on ? colour(u, v) : background || [0, 0, 0];
      data.set(background ? value : [...value, on ? 255 : 0], (y * SIZE + x) * channels);
    }
  return { data, width: SIZE, height: SIZE, channels, depth: 8 };
}

test.each([
  ['transparent', null],
  ['opaque', [205, 203, 199]],
])('a tee on a %s background keeps its body, sleeves and colour', (_, background) => {
  const cut = traceCut(photo(TEE, { background }));
  expect(cut.hex).toBe('#1e3c8c');
  expect(cut.edges[30][0]).toBeCloseTo(0.29, 1);
  expect(cut.edges[30][1]).toBeCloseTo(0.71, 1);
  expect(cut.sleeves.every(Boolean)).toBe(true);
  expect(cut.sleeve).toBeGreaterThan(0.3);
  expect(cut.sleeve).toBeLessThan(0.9);
});

test('sleeve length separates long sleeves, short sleeves and sleeveless tops', () => {
  const length = (shape) => traceCut(photo(shape)).sleeve;
  expect(length(LONG)).toBeGreaterThan(1.1);
  expect(length(TEE)).toBeLessThan(length(LONG));
  expect(length(VEST)).toBe(0);
});

test('legs are only split for garments worn on the legs', () => {
  const cut = traceCut(photo(TROUSERS), { legs: true });
  expect(cut.split).toBe(true);
  expect(cut.crotch).toBeGreaterThan(0.25);
  expect(cut.crotch).toBeLessThan(0.45);
  const [left, right] = cut.legs[45];
  expect(left[1]).toBeLessThan(right[0]);
  expect(traceCut(photo(LONG)).split).toBe(false);
});

test('a dress that widens downwards is measured at the chest', () => {
  const cut = traceCut(photo(DRESS));
  expect(cut.flaring).toBe(true);
  expect(cut.torso).toBeLessThan(0.45);
});

test('photos without a usable outline return null', () => {
  const everywhere = [0, 0, 1, 0, 1, 1, 0, 1];
  expect(traceCut(photo(TEE, { background: [30, 60, 140] }))).toBeNull();
  expect(traceCut(photo(everywhere))).toBeNull();
  expect(traceCut(photo([0.48, 0.48, 0.52, 0.48, 0.52, 0.52, 0.48, 0.52]))).toBeNull();
  expect(traceCut({ ...photo(TEE), depth: 16 })).toBeNull();
});

test('every panel samples fabric and not the background', () => {
  for (const [shape, panels, options] of [
    [TEE, ['torso', 'coat', 'sleeve']],
    [LONG, ['torso', 'sleeve']],
    [TROUSERS, ['leg'], { legs: true }],
  ]) {
    const cut = traceCut(photo(shape), options);
    for (const panel of panels) {
      let total = 0,
        hit = 0;
      for (const side of [-1, 1])
        for (let v = 0.12; v < 0.97; v += 0.05)
          for (let t = -1; t <= 1; t += 0.1)
            for (const front of panel === 'torso' ? [1, -1] : [1]) {
              const [x, y] = panelUV(cut, panel, side, t, v, front);
              total++;
              if (inside(shape, x, y)) hit++;
            }
      expect([panel, hit / total > 0.95]).toEqual([panel, true]);
    }
  }
});

test('the back never repeats a print from the chest', () => {
  const logo = (x, y) => x > 0.58 && x < 0.66 && y > 0.36 && y < 0.46;
  const cut = traceCut(photo(TEE, { colour: (x, y) => (logo(x, y) ? [240, 120, 20] : [30, 60, 140]) }));
  expect(cut.clean).toBe(-1);
  for (let v = 0; v <= 1; v += 0.02)
    for (let t = -1; t <= 1; t += 0.05) {
      const [x, y] = panelUV(cut, 'torso', 0, t, v, -1);
      expect(logo(x, y)).toBe(false);
    }
});

test('traced garments build a finite model, with or without an outline', () => {
  const body = { height: 172, weight: 68 };
  const top = {
    id: 'a',
    category: 'top',
    subcategory: 'Genel Parça',
    color_hex: '#1E3C8C',
    texture: 'file:///a.png',
  };
  const pants = {
    id: 'b',
    category: 'bottom',
    subcategory: 'Genel Parça',
    color_hex: '#222222',
    texture: 'file:///b.png',
  };
  for (const shape of [TEE, LONG, DRESS, VEST, null]) {
    const model = buildModel(body, [
      { ...top, cut: shape && traceCut(photo(shape)) },
      { ...pants, cut: traceCut(photo(TROUSERS), { legs: true }) },
    ]);
    expect(model.groups.map((g) => g.uri)).toEqual(
      expect.arrayContaining(['', top.texture, pants.texture]),
    );
    for (const { vertices } of model.groups) {
      expect(vertices.length % 39).toBe(0);
      expect(vertices.every(Number.isFinite)).toBe(true);
    }
  }
});

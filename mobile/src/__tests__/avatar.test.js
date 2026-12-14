import { parseProfile, dimensions } from '../avatar/body';
import { buildModel } from '../avatar/model';
import { selectItems, harmony } from '../services/match';
import { demoClothes } from '../demo';
import { deviceLooks } from '../services/deviceLooks';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

test('height and weight are required, decimal commas work and optional fields override estimates', () => {
  expect(parseProfile({ height: '170' }).error).toBeTruthy();
  expect(parseProfile({ height: '170', weight: '0' }).error).toBeTruthy();
  expect(parseProfile({ height: '170', weight: '70', leg: '165' }).error).toBeTruthy();
  const { profile } = parseProfile({ height: '176', weight: '70,5' });
  expect(profile.weight).toBe(70.5);
  expect(dimensions({ ...profile, weight: 92 }).waist).toBeGreaterThan(dimensions(profile).waist);
  const detail = dimensions({ ...profile, leg: 86, arm: 62, waist: 90 });
  expect(detail.leg).toBe(86);
  expect(detail.arm).toBe(62);
  expect(detail.waist).toBeCloseTo(90 / 5.63);
});

test('outfits form complete triangles with finite coordinates in 3D', () => {
  const items = selectItems(demoClothes, { temperature: 4 });
  const mesh = buildModel({ height: 176, weight: 72, waist: 85 }, items);
  expect(mesh.groups[0].vertices.length % 39).toBe(0);
  expect(mesh.groups[0].vertices.every(Number.isFinite)).toBe(true);
  expect(
    buildModel(
      { height: 175, weight: 75 },
      items.filter((c) => c.id !== 'demo-shades'),
    ).groups[0].vertices.length,
  ).toBeLessThan(mesh.groups[0].vertices.length);
});

test('climate, layers, prints and colour affect the local selection', () => {
  const options = [{ category: 'bottom', id: 'short', subcategory: 'Şort' }, ...demoClothes];
  const ids = (temp) => selectItems(options, { temperature: temp }).map((c) => c.id);
  expect(ids(5)).toContain('demo-jacket');
  expect(ids(5)).not.toContain('short');
  expect(ids(31)).not.toContain('demo-jacket');
  expect(ids(31)).not.toContain('demo-green');
  expect(harmony({ color_hex: '#FF0000' }, { color_hex: '#00FFFF' })).toBeGreaterThan(
    harmony({ color_hex: '#FF0000' }, { color_hex: '#00FF00' }),
  );
  expect(harmony({ pattern: 'plaid' }, { pattern: 'striped' })).toBeLessThan(0);
});

test('favorite and worn states survive separate edits and repeated taps', async () => {
  const first = await deviceLooks.save({ selectedItems: [{ id: 'purple' }, { id: 'shades' }] });
  await deviceLooks.update(first.id, { is_favorite: true });
  const second = await deviceLooks.save({ selectedItems: [{ id: 'green' }] });
  await Promise.all([
    deviceLooks.wear(second.id, '2026-12-14'),
    deviceLooks.wear(second.id, '2026-12-14'),
  ]);
  expect((await deviceLooks.state(first.id, '2026-12-14')).wornToday).toBe(false);
  expect((await deviceLooks.favorites())[0].item_ids).toEqual(['purple', 'shades']);
  expect(await deviceLooks.history(10)).toHaveLength(1);
  expect((await deviceLooks.history(10))[0].outfits.item_ids).toEqual(['green']);
  expect((await deviceLooks.state(second.id, '2026-12-15')).wornToday).toBe(false);
  await deviceLooks.undo(second.id, '2026-12-14');
  expect(await deviceLooks.history(10)).toEqual([]);
  expect(await deviceLooks.favorites()).toHaveLength(1);
});

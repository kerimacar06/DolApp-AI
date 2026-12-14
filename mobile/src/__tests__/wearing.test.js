import { accessorySlot, putOn } from '../services/garmentTypes';
import { pickCategory } from '../avatar/pick';
import { buildModel } from '../avatar/model';
import { demoClothes } from '../demo';

const piece = (id, category, subcategory) => ({ id, category, subcategory, color_hex: '#C9A227' });
const profile = { height: 176, weight: 72 };

test('farklı aksesuarlar birlikte takılır, aynı yere takılanlar yer değiştirir', () => {
  const names = ['Şapka', 'Güneş gözlüğü', 'Kol saati', 'Kolye', 'Bilezik'];
  const worn = names.reduce((list, n) => putOn(list, piece(n, 'accessory', n)), []);
  expect(worn.map((c) => c.subcategory)).toEqual(names);
  const beanie = piece('b', 'accessory', 'Bere');
  expect(putOn(worn, beanie).map((c) => c.subcategory)).toEqual(['Bere', ...names.slice(1)]);
  expect(putOn(worn, worn[2])).toBe(worn);
});

test('iki ceket üst üste giyilmez', () => {
  const first = piece('1', 'outerwear', 'Mont'),
    second = piece('2', 'outerwear', 'Ceket');
  expect(putOn([first], second)).toEqual([second]);
  expect(accessorySlot(piece('x', 'accessory', 'Broş'))).toBe('other');
});

describe('avatara dokunma', () => {
  const look = ['hoodie', 'jeans', 'white', 'cap'].map((k) => demoClothes.find((c) => c.id === 'demo-' + k));
  const jacket = demoClothes.find((c) => c.id === 'demo-jacket');
  const tap = (items, height, x = 0, angle = 0) => {
    const model = buildModel(profile, items);
    const unit = 94 / model.scale;
    const aspect = 1 / 0.63;
    return pickCategory(model, { x: (x * aspect) / unit, y: (height - 89) / unit, angle, aspect });
  };
  test('dokunulan giysinin kategorisi bulunur', () => {
    expect(tap(look, 125)).toBe('top');
    expect(tap(look, 50, 9)).toBe('bottom');
    expect(tap(look, 5, 9)).toBe('shoes');
    expect(tap(look, 171)).toBe('accessory');
    expect(tap(look, 125, 60)).toBeNull();
  });
  test('ceketin önü açıkken ortası üstü, kenarı ceketi seçer; arkadan ceket gelir', () => {
    expect(tap([...look, jacket], 125)).toBe('top');
    expect(tap([...look, jacket], 125, 14)).toBe('outerwear');
    expect(tap([...look, jacket], 125, 0, Math.PI)).toBe('outerwear');
  });
  test('çıplak ten de o bölgeye giyilecek türü açar', () => {
    expect(tap([look[0]], 160)).toBe('accessory');
  });
});

test('tüm aksesuarlar birlikte geçerli bir model üretir', () => {
  const names = ['Bere', 'Gözlük', 'Saat', 'Kolye', 'Bilezik', 'Yüzük', 'Küpe', 'Kemer', 'Atkı', 'Eldiven', 'Çanta'];
  const model = buildModel(profile, names.map((n) => piece(n, 'accessory', n)));
  expect(model.groups.every((g) => g.vertices.every(Number.isFinite))).toBe(true);
});

test('kolları fotoğrafta seçilmeyen montun da kolları vardır, yelek kolsuzdur', () => {
  const arm = (name, shape) => {
    const model = buildModel(profile, [{ ...piece('m', 'outerwear', name), shape }]);
    const unit = 94 / model.scale;
    const x = (23 / 0.63) / unit;
    return pickCategory(model, { x, y: (115 - 89) / unit, angle: 0, aspect: 1 / 0.63 });
  };
  expect(arm('Mont')).toBe('outerwear');
  expect(arm('Genel Parça', { sleeves: 'long', length: 'hip', front: 'closed' })).toBe('outerwear');
  expect(arm('Şişme Yelek')).toBe('top');
});

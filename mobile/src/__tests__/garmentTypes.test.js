import { groupOf, typeOf, typesIn } from '../services/garmentTypes';
import { demoClothes } from '../demo';

const piece = (category, subcategory) => ({ category, subcategory });

test('türler kıyafet adından bulunur', () => {
  expect(typeOf(piece('bottom', 'Kot Şort'))).toBe('Şort');
  expect(typeOf(piece('bottom', 'Kot Pantolon'))).toBe('Pantolon');
  expect(typeOf(piece('accessory', 'Kol Saati'))).toBe('Saat');
  expect(typeOf(piece('accessory', 'Gümüş KOLYE'))).toBe('Takı');
  expect(typeOf(piece('accessory', 'Güneş gözlüğü'))).toBe('Gözlük');
  expect(typeOf(piece('top', 'Polo Yaka Tişört'))).toBe('Tişört');
  expect(typeOf(piece('top', ''))).toBe('Diğer');
});

test('dış giyim Üst Giyim içinde, ayrı bir tür olarak görünür', () => {
  expect(groupOf(piece('outerwear', 'Kot ceket'))).toBe('top');
  expect(typeOf(piece('outerwear', 'Kot ceket'))).toBe('Ceket ve mont');
});

test('yalnızca bulunan türler listelenir, her kıyafet bir gruba düşer', () => {
  expect(typesIn(demoClothes, 'accessory')).toEqual(['Şapka', 'Gözlük']);
  expect(typesIn(demoClothes, 'bottom')).toEqual([]);
  expect(typesIn(demoClothes, 'shoes')).toEqual([]);
  expect(demoClothes.every((c) => ['top', 'bottom', 'shoes', 'accessory'].includes(groupOf(c)))).toBe(true);
});

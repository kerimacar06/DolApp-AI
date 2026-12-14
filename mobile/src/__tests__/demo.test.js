import { demoClothes, garmentImage, sampleLook } from '../demo';

test('the starter look only uses available local items', () => {
  const look = sampleLook(demoClothes);
  expect(look.selectedItems.map(item => item.category)).toEqual([
    'top', 'bottom', 'shoes', 'accessory', 'accessory',
  ]);
  expect(new Set(demoClothes.map(item => item.id)).size).toBe(demoClothes.length);
  expect(sampleLook(demoClothes.filter(c => c.id !== 'demo-hoodie'))).toBeNull();
  expect(sampleLook([{id: 'personal', category: 'top'}])).toBeNull();
});

test('real photos use thumbnails with a fallback to the original', () => {
  expect(garmentImage({ image_url: 'photo', thumb_url: 'thumb' })).toEqual({uri: 'thumb'});
  expect(garmentImage({ image_url: 'photo' })).toEqual({uri: 'photo'});
  expect(garmentImage({ asset: 12 })).toBe(12);
});

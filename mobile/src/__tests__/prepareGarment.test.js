jest.mock('expo-file-system/legacy', () => ({ deleteAsync: jest.fn(async () => {}) }));
jest.mock('../services/imageUtils', () => ({
  shrinkPhoto: jest.fn(async () => 'small.jpg'),
  rotatePhoto: jest.fn(async (uri, turn) => uri + '@' + turn),
}));
jest.mock('../services/removeBg', () => ({ removeBackground: jest.fn() }));
jest.mock('../services/gemini', () => ({ analyzeGarmentWithGemini: jest.fn() }));

import { prepareGarment } from '../services/prepareGarment';
import { removeBackground } from '../services/removeBg';
import { analyzeGarmentWithGemini } from '../services/gemini';

test('etiketler arka plan silinmesini beklemez ve ikisi de küçük fotoğrafı kullanır', async () => {
  let finish;
  removeBackground.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  analyzeGarmentWithGemini.mockResolvedValue({ category: 'top' });
  let cleaned = false;
  const tagged = new Promise((resolve) => {
    prepareGarment('big.jpg', { onTags: resolve, onCleaned: () => (cleaned = true) });
  });
  expect(await tagged).toEqual({ category: 'top' });
  expect(cleaned).toBe(false);
  finish({ uri: 'clean.png', removed: true });
  expect(removeBackground).toHaveBeenCalledWith('small.jpg');
  expect(analyzeGarmentWithGemini).toHaveBeenCalledWith('small.jpg');
});

test('yan çekilmiş mont dik çevrilir, aksesuar olduğu gibi kalır', async () => {
  removeBackground.mockResolvedValue({ uri: 'clean.png', removed: true });
  analyzeGarmentWithGemini.mockResolvedValue({ category: 'outerwear', top_side: 'right' });
  expect((await prepareGarment('big.jpg')).cleanUri).toBe('clean.png@270');
  analyzeGarmentWithGemini.mockResolvedValue({ category: 'accessory', top_side: 'right' });
  expect((await prepareGarment('big.jpg')).cleanUri).toBe('clean.png');
});

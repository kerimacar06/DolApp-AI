jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  saveDailyOutfit,
  loadDailyOutfit,
  clearDailyOutfit,
  saveWardrobeCache,
  loadWardrobeCache,
} from '../cache';

const wardrobe = [
  { id: 't1', category: 'top', subcategory: 'Gömlek' },
  { id: 'b1', category: 'bottom', subcategory: 'Kot' },
  { id: 's1', category: 'shoes', subcategory: 'Sneaker' },
];

const outfit = {
  title: 'Test Kombini',
  weather_reasoning: 'w',
  color_reasoning: 'c',
  styling_tips: 's',
  source: 'ai',
  selectedItems: wardrobe,
};

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.useRealTimers();
});

describe('günün kombini önbelleği', () => {
  test('aynı gün kaydedilen kombin güncel gardıroptan geri yüklenir', async () => {
    await saveDailyOutfit(outfit, 'outfit-123');
    const res = await loadDailyOutfit(wardrobe);
    expect(res.savedOutfitId).toBe('outfit-123');
    expect(res.outfit.title).toBe('Test Kombini');
    expect(res.outfit.selectedItems.map((i) => i.id)).toEqual(['t1', 'b1', 's1']);
  });

  test('ertesi gün eski kombin kullanılmaz (yeni öneri üretilir)', async () => {
    jest.useFakeTimers({ now: new Date('2026-10-27T10:00:00') });
    await saveDailyOutfit(outfit);
    jest.setSystemTime(new Date('2026-10-28T09:00:00'));
    expect(await loadDailyOutfit(wardrobe)).toBeNull();
  });

  test('silinen parça kombinden düşer; üst ya da alt kalmazsa kombin geçersiz sayılır', async () => {
    await saveDailyOutfit(outfit);
    const withoutShoes = await loadDailyOutfit(wardrobe.filter((c) => c.id !== 's1'));
    expect(withoutShoes.outfit.selectedItems.map((i) => i.id)).toEqual(['t1', 'b1']);
    expect(await loadDailyOutfit(wardrobe.filter((c) => c.id !== 't1'))).toBeNull();
  });

  test('temizlenince boş döner', async () => {
    await saveDailyOutfit(outfit);
    await clearDailyOutfit();
    expect(await loadDailyOutfit(wardrobe)).toBeNull();
  });
});

describe('çevrimdışı gardırop önbelleği', () => {
  test('kaydedilen liste geri okunur', async () => {
    await saveWardrobeCache(wardrobe);
    const res = await loadWardrobeCache();
    expect(res.clothes).toHaveLength(3);
    expect(typeof res.savedAt).toBe('string');
  });

  test('önbellek yoksa null', async () => {
    expect(await loadWardrobeCache()).toBeNull();
  });
});

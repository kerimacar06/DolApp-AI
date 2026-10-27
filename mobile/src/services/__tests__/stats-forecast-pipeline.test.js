import { computeWardrobeStats } from '../stats';

// --- İstatistikler ---

describe('gardırop istatistikleri', () => {
  const now = new Date('2026-10-27T12:00:00');
  const old = '2026-08-01T10:00:00Z'; // 30 günden önce eklenmiş
  const clothes = [
    { id: 't1', category: 'top', primary_color: 'Lacivert', created_at: old },
    { id: 't2', category: 'top', primary_color: 'Beyaz', created_at: old },
    { id: 'b1', category: 'bottom', primary_color: 'Mavi', created_at: old },
    { id: 's1', category: 'shoes', primary_color: 'Beyaz', created_at: old },
    { id: 'new', category: 'accessory', primary_color: 'Siyah', created_at: '2026-10-20T10:00:00Z' },
  ];
  const wears = [
    { worn_on: '2026-10-26', outfits: { item_ids: ['t1', 'b1', 's1'] } },
    { worn_on: '2026-10-20', outfits: { item_ids: ['t1', 'b1'] } },
    { worn_on: '2026-08-10', outfits: { item_ids: ['t2', 'b1', 'silinmis'] } },
    { worn_on: '2026-11-05', outfits: { item_ids: ['t2'] } }, // ileri tarih: sayılmaz
  ];
  const s = computeWardrobeStats(clothes, wears, now);

  test('en çok giyilenler sayıya göre, eşitlikte yakın zamanda giyilen önce; silinmiş kıyafet yok sayılır', () => {
    expect(s.mostWorn.map((m) => [m.cloth.id, m.count])).toEqual([['b1', 3], ['t1', 2], ['s1', 1], ['t2', 1]]);
  });

  test('son 30 gün ve toplam giyim günü; ileri tarihli kayıt sayılmaz', () => {
    expect(s.wearsLast30).toBe(2);
    expect(s.totalWearDays).toBe(3);
  });

  test('30 gündür giyilmeyen: son giyilişi eski olan dahil, yeni eklenen hariç', () => {
    expect(s.notWorn30.map((c) => c.id)).toEqual(['t2']);
    expect(s.notWorn30Ratio).toBeCloseTo(1 / 5);
  });

  test('en çok tercih edilen renk giyim sayısıyla ağırlıklı', () => {
    expect(s.topColor).toEqual({ name: 'Mavi', count: 3 });
  });

  test('boş veride çökmez', () => {
    const e = computeWardrobeStats([], [], now);
    expect(e).toEqual(expect.objectContaining({ totalItems: 0, totalWearDays: 0, mostWorn: [], topColor: null, notWorn30Ratio: 0 }));
  });
});

// --- 7 günlük tahmin ---

describe('hava tahmini', () => {
  const { fetchDailyForecast, forecastDayToWeatherData } = require('../weather');
  afterEach(() => { delete global.fetch; });

  test('Open-Meteo günlük yanıtı günlere çevrilir', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        daily: {
          time: ['2026-10-28', '2026-10-29'],
          weather_code: [61, 0],
          temperature_2m_max: [17.4, 21.6],
          temperature_2m_min: [12.4, 13.1],
          apparent_temperature_max: [16.2, 20.9],
          precipitation_sum: [3.2, 0],
          precipitation_probability_max: [80, 5],
          wind_speed_10m_max: [20.5, 8.1],
        },
      }),
    }));
    const days = await fetchDailyForecast(41, 29);
    expect(days).toHaveLength(2);
    expect(days[0]).toEqual(expect.objectContaining({ date: '2026-10-28', tempMax: 17, tempMin: 12, condition: 'rainy', precipitationProbability: 80 }));
  });

  test('hata olursa sahte tahmin değil boş dizi', async () => {
    global.fetch = jest.fn(async () => { throw new Error('ağ yok'); });
    expect(await fetchDailyForecast(41, 29)).toEqual([]);
  });

  test('günlük tahmin kombin motorunun hava biçimine çevrilir', () => {
    const w = forecastDayToWeatherData({ date: '2026-10-28', tempMax: 18, tempMin: 12, apparentMax: 16, precipitation: 3, windSpeed: 20, weatherCode: 61, label: 'Yağmurlu', condition: 'rainy' });
    expect(w).toEqual(expect.objectContaining({ temperature: 15, precipitation: 3, condition: 'rainy', date: '2026-10-28' }));
    expect(w.label).toContain('en düşük 12°C');
    expect(forecastDayToWeatherData(null)).toBeNull();
  });
});

// --- Toplu yükleme kuyruğu ---

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  deleteAsync: jest.fn(async () => {}),
  readAsStringAsync: jest.fn(async () => 'AAAA'),
  EncodingType: { Base64: 'base64' },
}));
jest.mock('../removeBg', () => ({ removeBackground: jest.fn() }));
jest.mock('../gemini', () => ({ analyzeGarmentWithGemini: jest.fn() }));
jest.mock('../supabase', () => ({
  isSupabaseConfigured: jest.fn(() => true),
  uploadClothAssets: jest.fn(async ({ cleanUri }) => ({ image_url: 'https://x/' + cleanUri, thumb_url: 'https://x/t', original_url: 'https://x/o' })),
  addCloth: jest.fn(async (data) => ({ id: 'yeni', ...data })),
  getWearHistory: jest.fn(async () => []),
}));

describe('toplu yükleme kuyruğu', () => {
  const { removeBackground } = require('../removeBg');
  const { analyzeGarmentWithGemini } = require('../gemini');
  const { addCloth, isSupabaseConfigured } = require('../supabase');
  const { processGarment, processBatch } = require('../garmentPipeline');

  beforeEach(() => jest.clearAllMocks());

  test('başarılı fotoğraf normalize edilmiş etiketlerle kaydedilir ve adımlar sırayla bildirilir', async () => {
    removeBackground.mockResolvedValue({ uri: 'file:///cache/nobg_1.png', removed: true });
    analyzeGarmentWithGemini.mockResolvedValue({ category: 'top', subcategory: 'Gömlek', primary_color: 'Mavi', color_hex: '#123456', season: 'summer', style: 'formal' });
    const steps = [];
    const r = await processGarment('file:///foto.jpg', (s) => steps.push(s));
    expect(r.status).toBe('saved');
    expect(steps).toEqual(['background', 'analyzing', 'uploading', 'saved']);
    expect(addCloth).toHaveBeenCalledWith(expect.objectContaining({ category: 'top', season: 'summer', style: 'formal', thumb_url: 'https://x/t' }));
  });

  test('AI kategoriyi bulamazsa kaydedilmez, elle düzenlemeye bırakılır', async () => {
    removeBackground.mockResolvedValue({ uri: 'file:///foto.jpg', removed: false });
    analyzeGarmentWithGemini.mockResolvedValue(null);
    const r = await processGarment('file:///foto.jpg');
    expect(r).toEqual(expect.objectContaining({ status: 'needs_review', cleanUri: 'file:///foto.jpg', removed: false }));
    expect(addCloth).not.toHaveBeenCalled();
  });

  test('yükleme hatası "failed" olarak döner, uygulama çökmez', async () => {
    removeBackground.mockResolvedValue({ uri: 'file:///cache/nobg_2.png', removed: true });
    analyzeGarmentWithGemini.mockResolvedValue({ category: 'shoes' });
    addCloth.mockRejectedValueOnce(new Error('RLS'));
    const r = await processGarment('file:///foto.jpg');
    expect(r).toEqual(expect.objectContaining({ status: 'failed', error: 'RLS' }));
  });

  test('Demo Modu (Supabase yok) → failed', async () => {
    isSupabaseConfigured.mockReturnValueOnce(false);
    expect((await processGarment('file:///foto.jpg')).status).toBe('failed');
  });

  test('toplu işlem sırayla çalışır, özet döner ve iptal edilebilir', async () => {
    removeBackground.mockImplementation(async (uri) => ({ uri, removed: false }));
    analyzeGarmentWithGemini
      .mockResolvedValueOnce({ category: 'top' })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ category: 'bottom' });
    const order = [];
    const res = await processBatch(['a', 'b', 'c'], { onItemStep: (i, s) => s === 'background' && order.push(i) });
    expect(order).toEqual([0, 1, 2]);
    expect(res).toEqual(expect.objectContaining({ saved: 2, needsReview: 1, failed: 0, cancelled: false }));

    let n = 0;
    const cancelled = await processBatch(['a', 'b', 'c'], { shouldCancel: () => n++ >= 1 });
    expect(cancelled.cancelled).toBe(true);
    expect(cancelled.results).toHaveLength(1);
  });
});

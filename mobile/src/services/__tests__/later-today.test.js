// "Öğlen güneşli ama akşam yağmur var" senaryosu: günün geri kalanı kombine yansıyor mu?

const mockCalls = [];
let mockResponses = [];
jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
    getGenerativeModel: (params, opts) => ({
      generateContent: async (request) => {
        mockCalls.push({ request });
        const next = mockResponses.shift();
        if (next instanceof Error) throw next;
        return { response: { text: () => next } };
      },
    }),
  })),
}));
jest.mock('expo-file-system/legacy', () => ({ readAsStringAsync: jest.fn(), EncodingType: { Base64: 'base64' } }));

import { summarizeRestOfDay } from '../weather';

// Saatlik tahmin üretici: [saat, sıcaklık, yağış ihtimali, weather_code]
const hourly = (rows, day = '2026-10-27') => ({
  time: rows.map(([h]) => `${day}T${String(h).padStart(2, '0')}:00`),
  temperature_2m: rows.map((r) => r[1]),
  precipitation_probability: rows.map((r) => r[2]),
  precipitation: rows.map((r) => (r[2] >= 60 ? 1.2 : 0)),
  weather_code: rows.map((r) => r[3]),
});

describe('günün geri kalanı özeti', () => {
  test('öğlen güneşli, akşam yağmurlu ve serin → katman gerekli, yağış saati doğru', () => {
    const lt = summarizeRestOfDay(
      hourly([[12, 20, 0, 0], [13, 21, 0, 0], [15, 20, 5, 1], [17, 17, 30, 3], [19, 14, 70, 61], [21, 12, 85, 63], [23, 11, 60, 61]]),
      { time: '2026-10-27T12:30', temperature_2m: 20 }
    );
    expect(lt.rain).toEqual({ start: '19:00', end: '23:00', maxProbability: 85 });
    expect(lt.minTemp).toBe(11);
    expect(lt.needsLayer).toBe(true);
    expect(lt.summary).toContain("19:00'dan itibaren yağış bekleniyor");
    expect(lt.summary).toContain('11°C');
  });

  test('hava kodu "çiseleme" deyip ihtimal %2 ise yağış sayılmaz (yanlış alarm olmasın)', () => {
    const lt = summarizeRestOfDay(
      hourly([[14, 16, 2, 51], [16, 16, 2, 51], [18, 15, 0, 3], [20, 15, 0, 3]]),
      { time: '2026-10-27T13:10', temperature_2m: 16 }
    );
    expect(lt.rain).toBeNull();
    expect(lt.needsLayer).toBe(false);
    expect(lt.summary).toBeNull();
  });

  test('gece geç saatte bugünden az saat kaldıysa sonraki 6 saate bakılır', () => {
    const rows = [[22, 10, 0, 0], [23, 9, 0, 0]];
    const next = [[0, 8, 0, 0], [1, 7, 0, 0], [2, 7, 50, 61], [3, 6, 60, 61]];
    const h = hourly(rows);
    const n = hourly(next, '2026-10-28');
    const merged = Object.fromEntries(Object.keys(h).map((k) => [k, [...h[k], ...n[k]]]));
    const lt = summarizeRestOfDay(merged, { time: '2026-10-27T21:40', temperature_2m: 11 });
    expect(lt.fromTime).toBe('22:00');
    expect(lt.toTime).toBe('03:00');
    expect(lt.rain.start).toBe('02:00');
    expect(lt.crossesMidnight).toBe(true); // AI'a "günün geri kalanı" değil "önümüzdeki saatler" denir
  });

  test('saatlik veri yoksa null', () => {
    expect(summarizeRestOfDay(undefined, { time: '2026-10-27T12:00', temperature_2m: 20 })).toBeNull();
  });
});

describe('kombin motoru akşam riskini dikkate alıyor', () => {
  let gemini;
  beforeAll(() => {
    process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'test-anahtar';
    jest.isolateModules(() => { gemini = require('../gemini'); });
  });
  beforeEach(() => { mockCalls.length = 0; mockResponses = []; });

  const wardrobe = [
    { id: 't1', category: 'top' }, { id: 'b1', category: 'bottom' },
    { id: 'o1', category: 'outerwear', subcategory: 'Hırka' }, { id: 's1', category: 'shoes' },
  ];
  const sunnyNoon = {
    temperature: 21, apparentTemperature: 21, label: 'Açık / Güneşli', condition: 'sunny', precipitation: 0, windSpeed: 8,
    laterToday: { fromTime: '13:00', toTime: '23:00', rain: { start: '19:00', end: '23:00', maxProbability: 85 }, minTemp: 11, needsLayer: true, summary: "19:00'dan itibaren yağış bekleniyor (en yüksek %85); sıcaklık 23:00 civarı 11°C'ye düşüyor" },
  };

  test('AI istemine "GÜNÜN GERİ KALANI" satırı ve şemsiye/katman kuralı gider', async () => {
    mockResponses = [JSON.stringify({ selected_item_ids: ['t1', 'b1', 'o1'] })];
    await gemini.recommendOutfitWithGemini(wardrobe, sunnyNoon);
    const prompt = mockCalls[0].request;
    expect(prompt).toContain("GÜNÜN GERİ KALANI (13:00–23:00): 19:00'dan itibaren yağış bekleniyor");
    expect(prompt).toContain('şemsiye');
  });

  test('gece yarısını geçen pencere AI istemine "ÖNÜMÜZDEKİ SAATLER" diye gider', async () => {
    mockResponses = [JSON.stringify({ selected_item_ids: ['t1', 'b1'] })];
    const lateNight = { ...sunnyNoon, laterToday: { ...sunnyNoon.laterToday, fromTime: '23:00', toTime: '04:00', crossesMidnight: true } };
    await gemini.recommendOutfitWithGemini(wardrobe, lateNight);
    expect(mockCalls[0].request).toContain('ÖNÜMÜZDEKİ SAATLER (23:00–04:00)');
    expect(mockCalls[0].request).not.toContain('GÜNÜN GERİ KALANI (');
  });

  test('AI çalışmazsa kural tabanlı motor öğlen 21°C olsa da dış giyim ekler ve şemsiye hatırlatır', async () => {
    mockResponses = [Object.assign(new Error('503'), { status: 503 }), Object.assign(new Error('503'), { status: 503 })];
    const outfit = await gemini.recommendOutfitWithGemini(wardrobe, sunnyNoon);
    expect(outfit.source).toBe('rules');
    expect(outfit.selectedItems.map((i) => i.id)).toContain('o1');
    expect(outfit.styling_tips).toContain('şemsiye');
    expect(outfit.weather_reasoning).toContain('Günün geri kalanında');
  });

  test('akşam riski yoksa ve hava ılıksa kural tabanlı motor dış giyim eklemez', async () => {
    mockResponses = [Object.assign(new Error('503'), { status: 503 }), Object.assign(new Error('503'), { status: 503 })];
    const calm = { ...sunnyNoon, laterToday: { ...sunnyNoon.laterToday, rain: null, needsLayer: false, summary: null } };
    const outfit = await gemini.recommendOutfitWithGemini(wardrobe, calm);
    expect(outfit.selectedItems.map((i) => i.id)).not.toContain('o1');
  });
});

describe('toplu yükleme: anlık sonuç ve durdurma', () => {
  test('her fotoğraf bitince onItemResult çağrılır; durdurulunca kalanlar "cancelled" olur', async () => {
    jest.resetModules();
    jest.doMock('../removeBg', () => ({ removeBackground: jest.fn(async (uri) => ({ uri, removed: false })) }));
    jest.doMock('../gemini', () => ({ analyzeGarmentWithGemini: jest.fn(async () => ({ category: 'top' })) }));
    jest.doMock('../supabase', () => ({
      isSupabaseConfigured: () => true,
      uploadClothAssets: jest.fn(async () => ({ image_url: 'u', thumb_url: null, original_url: null })),
      addCloth: jest.fn(async (d) => ({ id: Math.random().toString(36), ...d })),
    }));
    const { processBatch, PIPELINE_STEPS } = require('../garmentPipeline');
    const resultsSeen = [];
    const steps = {};
    let processed = 0;
    const res = await processBatch(['a', 'b', 'c'], {
      onItemResult: (i, r) => { resultsSeen.push([i, r.status]); processed++; },
      onItemStep: (i, s) => { steps[i] = s; },
      shouldCancel: () => processed >= 1,
    });
    expect(resultsSeen).toEqual([[0, 'saved']]);
    expect(steps).toEqual({ 0: 'saved', 1: 'cancelled', 2: 'cancelled' });
    expect(res.cancelled).toBe(true);
    expect(PIPELINE_STEPS.cancelled).toBe('Durduruldu (işlenmedi)');
  });
});

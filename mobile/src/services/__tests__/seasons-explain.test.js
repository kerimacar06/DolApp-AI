// Çoklu mevsim/tarz etiketleri ve düzenlenen kombinin açıklamasının yenilenmesi.

const mockCalls = [];
let mockResponses = [];
jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
    getGenerativeModel: (params, opts) => ({
      generateContent: async (request) => {
        mockCalls.push({ model: params.model, timeout: opts?.timeout, request });
        const next = mockResponses.shift();
        if (next instanceof Error) throw next;
        return { response: { text: () => next } };
      },
    }),
  })),
}));
jest.mock('expo-file-system/legacy', () => ({
  readAsStringAsync: jest.fn(async () => 'AAAA'),
  EncodingType: { Base64: 'base64' },
}));

import {
  ALL_SEASONS, getSeasons, getStyles, normalizeSeasons, normalizeStyles, legacySeason, legacyStyle,
} from '../garmentTags';

let gemini;
beforeAll(() => {
  process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'test-anahtar';
  jest.isolateModules(() => { gemini = require('../gemini'); });
});
beforeEach(() => { mockCalls.length = 0; mockResponses = []; });

describe('mevsim/tarz yardımcıları', () => {
  test('yeni dizi varsa o okunur, sıralı ve tekrarsız döner', () => {
    expect(getSeasons({ seasons: ['winter', 'autumn', 'winter'], season: 'summer' })).toEqual(['autumn', 'winter']);
    expect(getStyles({ styles: ['sporty', 'casual'] })).toEqual(['casual', 'sporty']);
  });

  test('eski kayıtlar: tekil sütundan okunur, all_season dört mevsim sayılır', () => {
    expect(getSeasons({ season: 'all_season' })).toEqual(ALL_SEASONS);
    expect(getSeasons({ season: 'winter', seasons: null })).toEqual(['winter']);
    expect(getSeasons({})).toEqual(ALL_SEASONS);
    expect(getStyles({ style: 'formal' })).toEqual(['formal']);
    expect(getStyles({})).toEqual(['casual']);
  });

  test('geçersiz değerler atılır; boş kalırsa varsayılan', () => {
    expect(normalizeSeasons(['kış', 'Summer '])).toEqual(['summer']);
    expect(normalizeSeasons(['kış'])).toEqual(ALL_SEASONS);
    expect(normalizeStyles(['iş'])).toEqual(['casual']);
  });

  test('eski sütunlar için tekil değer: dört mevsim → all_season, değilse ilki', () => {
    expect(legacySeason(ALL_SEASONS)).toBe('all_season');
    expect(legacySeason(['winter', 'autumn'])).toBe('autumn');
    expect(legacyStyle(['sporty', 'casual'])).toBe('casual');
  });
});

describe('kıyafet analizi: birden fazla mevsim ve tarz', () => {
  const analyze = async (raw) => {
    mockResponses = [JSON.stringify(raw)];
    return gemini.analyzeGarmentWithGemini('file:///foto.jpg');
  };

  test('kazak: sonbahar + kış; sneaker: günlük + spor', async () => {
    const tags = await analyze({ category: 'top', subcategory: 'Kazak', seasons: ['winter', 'autumn'], styles: ['casual', 'sporty'] });
    expect(tags.seasons).toEqual(['autumn', 'winter']);
    expect(tags.styles).toEqual(['casual', 'sporty']);
  });

  test('model eski tekil biçimde cevap verirse de anlaşılır', async () => {
    const tags = await analyze({ category: 'top', season: 'summer', style: 'formal' });
    expect(tags.seasons).toEqual(['summer']);
    expect(tags.styles).toEqual(['formal']);
  });

  test('analiz istemi TÜM mevsimleri ve tarzları dizi olarak ister', async () => {
    await analyze({ category: 'top' });
    const prompt = mockCalls[0].request[0];
    expect(prompt).toContain('"seasons"');
    expect(prompt).toContain('TÜM mevsimler');
    expect(prompt).not.toContain('"season":');
  });

  test('kombin istemine kıyafetin mevsim ve tarz dizileri gider (eski kayıt da)', async () => {
    mockResponses = [JSON.stringify({ selected_item_ids: ['t1', 'b1'] })];
    await gemini.recommendOutfitWithGemini([
      { id: 't1', category: 'top', seasons: ['autumn', 'winter'], styles: ['casual'] },
      { id: 'b1', category: 'bottom', season: 'all_season', style: 'formal' },
    ], null);
    const prompt = mockCalls[0].request;
    expect(prompt).toMatch(/"seasons": \[\s*"autumn",\s*"winter"\s*\]/);
    expect(prompt).toMatch(/"styles": \[\s*"formal"\s*\]/);
    expect(prompt).not.toContain('"season":');
  });
});

describe('düzenlenen kombinin açıklaması (explainOutfitWithGemini)', () => {
  const items = [
    { id: 't1', category: 'top', subcategory: 'Kapüşonlu Sweatshirt', primary_color: 'Siyah' },
    { id: 'b1', category: 'bottom', subcategory: 'Kot Pantolon', primary_color: 'Mavi' },
    { id: 's1', category: 'shoes', subcategory: 'Sneaker', primary_color: 'Beyaz' },
  ];
  const weather = {
    temperature: 16, apparentTemperature: 14, label: 'Kapalı / Bulutlu', condition: 'cloudy', precipitation: 0, windSpeed: 20,
    laterToday: { fromTime: '17:00', toTime: '23:00', rain: { start: '19:00', end: '22:00', maxProbability: 70 }, needsLayer: true, summary: "19:00'dan itibaren yağış bekleniyor (en yüksek %70)" },
  };

  test('AI istemi yalnızca kombindeki parçaları içerir ve "listede olmayanı anlatma" der', async () => {
    mockResponses = [JSON.stringify({ title: 'Yeni', weather_reasoning: 'Serin', color_reasoning: 'Siyah-mavi', styling_tips: 'Şemsiye al' })];
    const out = await gemini.explainOutfitWithGemini(items, weather);
    expect(out).toEqual({ source: 'ai', title: 'Yeni', weather_reasoning: 'Serin', color_reasoning: 'Siyah-mavi', styling_tips: 'Şemsiye al' });
    const prompt = mockCalls[0].request;
    expect(prompt).toContain('"id": "t1"');
    expect(prompt).not.toContain('Şapka');
    expect(prompt).toContain('Listede olmayan bir parçadan');
    expect(prompt).toContain("GÜNÜN GERİ KALANI (17:00–23:00)");
  });

  test('AI çalışmazsa kurallarla, yalnız kombindeki parçalara dayanan açıklama döner', async () => {
    mockResponses = [Object.assign(new Error('503'), { status: 503 }), Object.assign(new Error('503'), { status: 503 })];
    const out = await gemini.explainOutfitWithGemini(items, weather);
    expect(out.source).toBe('rules');
    expect(out.color_reasoning).toContain('Kapüşonlu Sweatshirt, Kot Pantolon, Sneaker');
    expect(out.color_reasoning).toContain('Siyah, Mavi, Beyaz');
    expect(out.weather_reasoning).toContain('Kombinde dış giyim yok');
    expect(out.styling_tips).toContain('şemsiye');
  });

  test('AI eksik açıklama döndürürse kurallara düşer', async () => {
    mockResponses = [JSON.stringify({ title: 'Boş', weather_reasoning: '', color_reasoning: '' })];
    const out = await gemini.explainOutfitWithGemini(items, weather);
    expect(out.source).toBe('rules');
  });

  test('dış giyim varsa "koruma sağlar" der; boş kombinde null', async () => {
    mockResponses = [Object.assign(new Error('x'), { status: 503 }), Object.assign(new Error('x'), { status: 503 })];
    const out = await gemini.explainOutfitWithGemini([...items, { id: 'o1', category: 'outerwear', subcategory: 'Kot Ceket' }], weather);
    expect(out.weather_reasoning).toContain('koruma sağlar');
    expect(await gemini.explainOutfitWithGemini([], weather)).toBeNull();
  });
});

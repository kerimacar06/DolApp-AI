// Gemini servisinin mantığı, gerçek API'ye istek atmadan (kota harcamadan) test edilir.
// @google/generative-ai taklit edilir: her testte dönecek yanıt mockResponses ile ayarlanır.

const mockCalls = [];
let mockResponses = [];

jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
    getGenerativeModel: (params, opts) => ({
      generateContent: async (request) => {
        mockCalls.push({ model: params.model, params, timeout: opts?.timeout, request });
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

let gemini;
beforeAll(() => {
  process.env.EXPO_PUBLIC_GEMINI_API_KEY = 'test-anahtar';
  jest.isolateModules(() => {
    gemini = require('../gemini');
  });
});

beforeEach(() => {
  mockCalls.length = 0;
  mockResponses = [];
});

const wardrobe = [
  { id: 't1', category: 'top', subcategory: 'Gömlek' },
  { id: 't2', category: 'top', subcategory: 'Kazak' },
  { id: 'b1', category: 'bottom', subcategory: 'Kot' },
  { id: 'o1', category: 'outerwear', subcategory: 'Mont' },
  { id: 's1', category: 'shoes', subcategory: 'Sneaker' },
  { id: 'a1', category: 'accessory', subcategory: 'Şapka' },
  { id: 'a2', category: 'accessory', subcategory: 'Gözlük' },
  { id: 'a3', category: 'accessory', subcategory: 'Atkı' },
];
const weather = { temperature: 12, apparentTemperature: 10, label: 'Yağmurlu', condition: 'rainy', precipitation: 1, windSpeed: 10 };

const fetchError = (status) => Object.assign(new Error(`HTTP ${status}`), { status });

describe('kıyafet analizi (analyzeGarmentWithGemini)', () => {
  test('geçerli yanıt normalize edilir; geçersiz renk/mevsim/tarz varsayılana çekilir', async () => {
    mockResponses = ['{"category":"Top","subcategory":"Gömlek","primary_color":"Mavi","color_hex":"mavi","season":"yaz","style":"şık"}'];
    const tags = await gemini.analyzeGarmentWithGemini('file:///foto.jpg');
    expect(tags).toEqual(expect.objectContaining({
      category: 'top', subcategory: 'Gömlek', color_hex: '#9CA3AF',
      seasons: ['spring', 'summer', 'autumn', 'winter'], styles: ['casual'],
    }));
  });

  test('listede olmayan kategori → null (kullanıcı elle girer)', async () => {
    mockResponses = ['```json\n{"category":"dress"}\n```'];
    expect(await gemini.analyzeGarmentWithGemini('file:///foto.jpg')).toBeNull();
  });

  test('JSON yanıt istenir ve ilk model 20 sn zaman aşımıyla çağrılır', async () => {
    mockResponses = ['{"category":"top"}'];
    await gemini.analyzeGarmentWithGemini('file:///foto.jpg');
    expect(mockCalls[0].params.generationConfig.responseMimeType).toBe('application/json');
    expect(mockCalls[0].timeout).toBe(20000);
  });

  test('hızlı model 503 verirse ana modele geçilir', async () => {
    mockResponses = [fetchError(503), '{"category":"shoes"}'];
    const tags = await gemini.analyzeGarmentWithGemini('file:///foto.jpg');
    expect(mockCalls.map((c) => c.model)).toEqual(['gemini-3.5-flash-lite', 'gemini-3.5-flash']);
    expect(mockCalls[1].timeout).toBe(25000);
    expect(tags.category).toBe('shoes');
  });

  test('liste içinde gelen yanıt da okunur, kalıp bilgisi avatara taşınır', async () => {
    mockResponses = ['[{"category":"outerwear","subcategory":"Şişme Mont","sleeves":"long","length":"hip","front":"closed","hood":true,"top_side":"left"}]'];
    const tags = await gemini.analyzeGarmentWithGemini('file:///foto.jpg');
    expect(tags).toEqual(expect.objectContaining({
      category: 'outerwear', top_side: 'left',
      shape: { sleeves: 'long', length: 'hip', front: 'closed', hood: true },
    }));
    expect(mockCalls[0].params.generationConfig.responseSchema.required).toContain('category');
  });

  test('400 gibi kalıcı hatada yedek model denenmez, null döner', async () => {
    mockResponses = [fetchError(400)];
    expect(await gemini.analyzeGarmentWithGemini('file:///foto.jpg')).toBeNull();
    expect(mockCalls).toHaveLength(1);
  });
});

describe('kombin önerisi (recommendOutfitWithGemini)', () => {
  test('soğuk havada eksik AI seçimi sıcak bir kombinle tamamlanır',async()=>{
    mockResponses=[JSON.stringify({selected_item_ids:['t1','b1']})];
    const outfit=await gemini.recommendOutfitWithGemini(wardrobe,weather);
    expect(outfit.selectedItems.map(c=>c.id)).toEqual(expect.arrayContaining(['t2','b1','o1']));
  });
  test('kategori sınırları uygulanır ve gardıropta olmayan id atılır', async () => {
    mockResponses = [JSON.stringify({ selected_item_ids: ['t1', 't2', 'b1', 'a1', 'a2', 'a3', 'yok'], title: 'AI Kombini' })];
    const outfit = await gemini.recommendOutfitWithGemini(wardrobe, {temperature:21,precipitation:0});
    expect(outfit.source).toBe('ai');
    expect(outfit.selectedItems.map((i) => i.id)).toEqual(['t1', 'b1', 'a1', 'a2']);
  });

  test('üst ya da alt seçilmezse kural tabanlı motora düşülür', async () => {
    mockResponses = [JSON.stringify({ selected_item_ids: ['t1', 's1'] })];
    const outfit = await gemini.recommendOutfitWithGemini(wardrobe, weather);
    expect(outfit.source).toBe('rules');
  });

  test('hava yokken istem "Hava durumu bilinmiyor" der, sahte sıcaklık yazılmaz', async () => {
    mockResponses = [JSON.stringify({ selected_item_ids: ['t1', 'b1'] })];
    await gemini.recommendOutfitWithGemini(wardrobe, null);
    expect(mockCalls[0].request).toContain('Hava durumu bilinmiyor');
    // Kurallardaki sabit "18°C" eşiği kalabilir; sahte bir "Sıcaklık: …" satırı olmamalı
    expect(mockCalls[0].request).not.toMatch(/Sıcaklık: -?\d/);
  });

  test('tercihler isteme eklenir; kombin isteğinin ilk zaman aşımı 35 sn', async () => {
    mockResponses = [JSON.stringify({ selected_item_ids: ['t1', 'b1'] })];
    await gemini.recommendOutfitWithGemini(wardrobe, weather, {
      liked: [{ title: 'Sevdiğim', item_ids: ['t2', 'b1'] }],
      disliked: [],
      recentlyWornOutfits: [['t1', 'b1']],
      recentlyWornTopIds: ['t1'],
    });
    const prompt = mockCalls[0].request;
    expect(prompt).toContain('Sevdiğim');
    expect(prompt).toContain('Son 2 Günde Giyilen Üst Parçalar');
    expect(mockCalls[0].timeout).toBe(35000);
  });

  test('her iki model de başarısız olursa kural tabanlı kombin döner', async () => {
    mockResponses = [fetchError(503), fetchError(429)];
    const outfit = await gemini.recommendOutfitWithGemini(wardrobe, weather);
    expect(outfit.source).toBe('rules');
    expect(outfit.selectedItems.some((i) => i.category === 'top')).toBe(true);
    expect(outfit.selectedItems.some((i) => i.category === 'bottom')).toBe(true);
  });
});

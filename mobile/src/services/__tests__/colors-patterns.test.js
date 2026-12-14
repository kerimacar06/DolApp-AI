jest.mock('@react-native-async-storage/async-storage',()=>require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// Çok renkli ve desenli kıyafetler: AI etiketleri, kombin istemi ve veritabanına kayıt.

const mockCalls = [];
let mockResponses = [];
jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn().mockImplementation(() => ({
    getGenerativeModel: () => ({
      generateContent: async (request) => {
        mockCalls.push({ request });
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
  jest.isolateModules(() => { gemini = require('../gemini'); });
});
beforeEach(() => { mockCalls.length = 0; mockResponses = []; });

const analyze = async (raw) => {
  mockResponses = [JSON.stringify(raw)];
  return gemini.analyzeGarmentWithGemini('file:///foto.jpg');
};

describe('kıyafet analizi: ikincil renk ve desen', () => {
  test('lacivert-beyaz çizgili gömlek: iki renk ve desen korunur', async () => {
    const tags = await analyze({
      category: 'top', subcategory: 'Gömlek', primary_color: 'Lacivert', color_hex: '#1E3A8A',
      secondary_color: 'Beyaz', secondary_color_hex: '#FFFFFF', pattern: 'Striped', season: 'spring', style: 'casual',
    });
    expect(tags).toEqual(expect.objectContaining({
      primary_color: 'Lacivert', secondary_color: 'Beyaz', secondary_color_hex: '#FFFFFF', pattern: 'striped',
    }));
  });

  test('düz kıyafette ikincil renk boş, desen "solid"', async () => {
    const tags = await analyze({ category: 'top', primary_color: 'Siyah', color_hex: '#000000', secondary_color: '', secondary_color_hex: '' });
    expect(tags.secondary_color).toBe('');
    expect(tags.secondary_color_hex).toBe('');
    expect(tags.pattern).toBe('solid');
  });

  test('tanımsız desen "solid" olur; geçersiz ikincil hex atılır', async () => {
    const tags = await analyze({ category: 'bottom', primary_color: 'Gri', color_hex: '#808080', secondary_color: 'Siyah', secondary_color_hex: 'siyah', pattern: 'zebra' });
    expect(tags.pattern).toBe('solid');
    expect(tags.secondary_color).toBe('Siyah');
    expect(tags.secondary_color_hex).toBe('');
  });

  test('ikincil renk ana renkle aynıysa (büyük/küçük harf farkıyla) yok sayılır, kodu da düşer', async () => {
    const tags = await analyze({ category: 'top', primary_color: 'İndigo', color_hex: '#4B0082', secondary_color: 'indigo', secondary_color_hex: '#4B0082' });
    expect(tags.secondary_color).toBe('');
    expect(tags.secondary_color_hex).toBe('');
  });

  test('ikincil renk adı yoksa yalnız gelen hex kodu da atılır', async () => {
    const tags = await analyze({ category: 'top', primary_color: 'Bej', color_hex: '#D6C6A8', secondary_color_hex: '#FF0000' });
    expect(tags.secondary_color_hex).toBe('');
  });

  test('analiz istemi desen seçeneklerini ve "logo ikinci renk sayılmaz" kuralını içerir', async () => {
    await analyze({ category: 'top' });
    const prompt = mockCalls[0].request[0];
    expect(prompt).toContain('"pattern": "solid" | "striped" | "plaid" | "colorblock" | "patterned"');
    expect(prompt).toContain('secondary_color_hex');
    expect(prompt).toContain('Küçük logo');
  });
});

describe('kombin istemi çok renkli/desenli parçaları anlatır', () => {
  const wardrobe = [
    { id: 't1', category: 'top', subcategory: 'Gömlek', primary_color: 'Lacivert', color_hex: '#1E3A8A', secondary_color: 'Beyaz', secondary_color_hex: '#FFFFFF', pattern: 'striped' },
    { id: 'b1', category: 'bottom', subcategory: 'Chino', primary_color: 'Bej', color_hex: '#D6C6A8', secondary_color: null, pattern: 'solid' },
    { id: 'o1', category: 'outerwear', subcategory: 'Ceket', primary_color: 'Kahverengi', color_hex: '#7B4B2A', secondary_color: 'Yeşil', pattern: 'plaid' },
  ];

  const sentWardrobe = (prompt) => {
    const start = prompt.indexOf('[', prompt.indexOf('KULLANICININ GARDIROBU'));
    const end = prompt.indexOf('\n]', start) + 2;
    return JSON.parse(prompt.slice(start, end));
  };

  test('desenli parçada secondary_color ve pattern gider, düz parçada hiç gönderilmez', async () => {
    mockResponses = [JSON.stringify({ selected_item_ids: ['t1', 'b1'] })];
    await gemini.recommendOutfitWithGemini(wardrobe, null);
    const items = sentWardrobe(mockCalls[0].request);
    expect(items.find((i) => i.id === 't1')).toEqual(expect.objectContaining({ secondary_color: 'Beyaz', pattern: 'striped' }));
    const solid = items.find((i) => i.id === 'b1');
    expect(solid).not.toHaveProperty('secondary_color');
    expect(solid).not.toHaveProperty('pattern');
  });

  test('renk kuralı iki desenli parçayı aynı kombine koymamayı söyler', async () => {
    mockResponses = [JSON.stringify({ selected_item_ids: ['t1', 'b1'] })];
    await gemini.recommendOutfitWithGemini(wardrobe, null);
    expect(mockCalls[0].request).toContain('iki farklı desenli parçayı');
  });
});

describe('veritabanına kayıt: migration 004 çalıştırılmamışsa', () => {
  const missingColumn = { code: 'PGRST204', message: "Could not find the 'pattern' column of 'clothes' in the schema cache" };

  const loadSupabase = (responses) => {
    const inserted = [];
    const updated = [];
    jest.resetModules();
    jest.doMock('react-native-url-polyfill/auto', () => ({}));
    jest.doMock('../imageUtils', () => ({ createThumbnail: jest.fn() }));
    jest.doMock('../cache', () => ({ saveWardrobeCache: jest.fn(), loadWardrobeCache: jest.fn() }));
    jest.doMock('@supabase/supabase-js', () => ({
      createClient: () => ({
        from: () => {
          const chain = {
            insert: (rows) => { inserted.push(rows[0]); return chain; },
            update: (row) => { updated.push(row); return chain; },
            eq: () => chain,
            select: () => chain,
            single: async () => responses.shift(),
          };
          return chain;
        },
      }),
    }));
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://ornek.supabase.co';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'ornek-anahtar';
    let mod;
    jest.isolateModules(() => { mod = require('../supabase'); });
    return { mod, inserted, updated };
  };

  const row = { category: 'top', primary_color: 'Lacivert', secondary_color: 'Beyaz', secondary_color_hex: '#FFFFFF', pattern: 'striped', image_url: 'u' };

  test('addCloth yeni sütunlar olmadan bir kez daha dener, ikincil renk adı yine kaydedilir', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    // PostgREST eksik sütunları birer birer bildirir
    const missingHex = { code: 'PGRST204', message: "Could not find the 'secondary_color_hex' column of 'clothes' in the schema cache" };
    const { mod, inserted } = loadSupabase([
      { data: null, error: missingColumn },
      { data: null, error: missingHex },
      { data: { id: 'c1' }, error: null },
    ]);
    const saved = await mod.addCloth(row);
    expect(saved).toEqual({ id: 'c1' });
    expect(inserted).toHaveLength(3);
    expect(inserted[2]).not.toHaveProperty('pattern');
    expect(inserted[2]).not.toHaveProperty('secondary_color_hex');
    expect(inserted[2].secondary_color).toBe('Beyaz');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('migration_004'));
    warn.mockRestore();
  });

  test('updateCloth desen ve ikincil rengi gönderir; başka bir hata yeniden denenmez', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { mod, updated } = loadSupabase([{ data: null, error: { code: '23514', message: 'check constraint' } }]);
    await expect(mod.updateCloth('c1', { pattern: 'striped', secondary_color_hex: '#FFFFFF', image_url: 'x' })).rejects.toEqual(expect.objectContaining({ code: '23514' }));
    expect(updated).toEqual([{ pattern: 'striped', secondary_color_hex: '#FFFFFF' }]);
    warn.mockRestore();
  });
});

describe('form kaydı (normalizeGarmentForm)', () => {
  const { normalizeGarmentForm } = require('../garmentFormData');
  const base = { category: 'top', subcategory: 'Gömlek', primary_color: 'Lacivert', color_hex: '#1E3A8A', season: 'spring', style: 'casual' };

  test('ikincil renk ve desen kayda geçer', () => {
    const out = normalizeGarmentForm({ ...base, secondary_color: ' Beyaz ', secondary_color_hex: '#FFFFFF', pattern: 'striped' });
    expect(out).toEqual(expect.objectContaining({ secondary_color: 'Beyaz', secondary_color_hex: '#FFFFFF', pattern: 'striped' }));
  });

  test('boş ikincil renk null olur, uydurma değer yazılmaz; ad yoksa kod da null', () => {
    const out = normalizeGarmentForm({ ...base, secondary_color: '  ', secondary_color_hex: '#FFFFFF', pattern: 'zebra' });
    expect(out.secondary_color).toBeNull();
    expect(out.secondary_color_hex).toBeNull();
    expect(out.pattern).toBe('solid');
  });
});

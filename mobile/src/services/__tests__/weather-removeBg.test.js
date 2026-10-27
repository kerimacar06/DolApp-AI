jest.mock('expo-file-system/legacy', () => ({
  readAsStringAsync: jest.fn(async () => 'AAAA'),
  downloadAsync: jest.fn(async (url, target) => ({ status: 200, uri: target })),
  EncodingType: { Base64: 'base64' },
  cacheDirectory: 'file:///cache/',
}));

import { fetchWeatherData } from '../weather';
import { removeBackground } from '../removeBg';

const jsonResponse = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
const textResponse = (text) => ({ ok: true, status: 200, text: async () => text });

afterEach(() => {
  delete global.fetch;
});

describe('hava durumu', () => {
  test('servis hata verirse sahte veri değil null döner', async () => {
    global.fetch = jest.fn(async () => { throw new Error('ağ yok'); });
    expect(await fetchWeatherData(41, 29)).toBeNull();
  });

  test('Open-Meteo yanıtı kullanılabilir alanlara çevrilir', async () => {
    global.fetch = jest.fn(async () => jsonResponse({
      current: { temperature_2m: 12.6, apparent_temperature: 10.2, relative_humidity_2m: 80, precipitation: 0.4, weather_code: 61, wind_speed_10m: 14 },
    }));
    const w = await fetchWeatherData(41, 29);
    expect(w).toEqual(expect.objectContaining({ temperature: 13, apparentTemperature: 10, condition: 'rainy', precipitation: 0.4 }));
  });
});

describe('arka plan silme (Hugging Face, Gradio 5)', () => {
  const sseWithHeartbeat =
    'event: heartbeat\ndata: null\n\n' +
    'event: complete\ndata: [[{"url":"https://x/a.webp"},{"url":"https://x/b.webp"}],{"url":"https://x/no_bg.png"}]\n\n';

  test('kuyrukta heartbeat gelse de şeffaf PNG indirilir → removed: true', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ event_id: 'e1' }))
      .mockResolvedValueOnce(textResponse(sseWithHeartbeat));
    const res = await removeBackground('file:///foto.jpg');
    expect(res.removed).toBe(true);
    expect(res.uri).toMatch(/^file:\/\/\/cache\/nobg_\d+\.png$/);
    const FileSystem = require('expo-file-system/legacy');
    expect(FileSystem.downloadAsync).toHaveBeenCalledWith('https://x/no_bg.png', expect.any(String));
  });

  test('servis hata verirse orijinal fotoğraf döner → removed: false', async () => {
    global.fetch = jest.fn(async () => { throw new Error('HF kapalı'); });
    expect(await removeBackground('file:///foto.jpg')).toEqual({ uri: 'file:///foto.jpg', removed: false });
  });

  test('"event: error" gelirse removed: false', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ event_id: 'e1' }))
      .mockResolvedValueOnce(textResponse('event: error\ndata: null\n\n'));
    expect((await removeBackground('file:///foto.jpg')).removed).toBe(false);
  });
});

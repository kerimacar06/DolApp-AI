import * as FileSystem from 'expo-file-system/legacy';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { PATTERN_OPTIONS } from '../theme';

const GEMINI_MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'];
const GEMINI_API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';

const isGeminiConfigured = () => {
  return Boolean(
    GEMINI_API_KEY &&
    !GEMINI_API_KEY.includes('your-gemini-api-key')
  );
};

const getGenAI = () => {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenerativeAI(GEMINI_API_KEY);
};

// Modelleri sırayla deneyen zaman aşımlı yardımcı fonksiyon
const generateWithFallback = async (genAI, request, timeouts = [30000]) => {
  let lastError = null;
  for (let i = 0; i < GEMINI_MODELS.length; i++) {
    const modelName = GEMINI_MODELS[i];
    const timeoutMs = Array.isArray(timeouts)
      ? (timeouts[i] !== undefined ? timeouts[i] : timeouts[timeouts.length - 1])
      : timeouts;
    try {
      const model = genAI.getGenerativeModel(
        {
          model: modelName,
          generationConfig: { responseMimeType: 'application/json' },
        },
        { timeout: timeoutMs }
      );
      const result = await model.generateContent(request);
      return result;
    } catch (err) {
      lastError = err;
      const status = err.status;
      // 503, 429, 500 veya zaman aşımı/ağ hatası (status yok/undefined) ise sıradaki modeli dene
      const isRetryable = !status || status === 503 || status === 429 || status === 500;
      if (isRetryable) {
        console.warn(`Gemini modeli (${modelName}) başarısız oldu (status: ${status || 'zaman aşımı/ağ'}), sıradaki model deneniyor:`, err.message);
        continue;
      }
      // Diğer hatalarda (400, 403, 404 vb.) hemen fırlat
      throw err;
    }
  }
  throw lastError;
};

const VALID_CATEGORIES = ['top', 'bottom', 'outerwear', 'shoes', 'accessory'];
const VALID_SEASONS = ['winter', 'summer', 'autumn', 'spring', 'all_season'];
const VALID_STYLES = ['casual', 'formal', 'sporty'];
const HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;
const VALID_PATTERNS = PATTERN_OPTIONS.map((o) => o.id);

const cleanText = (v) => (typeof v === 'string' ? v.trim() : '');
const cleanHex = (v) => (typeof v === 'string' && HEX_REGEX.test(v.trim()) ? v.trim() : '');

const normalizeTags = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const category = typeof raw.category === 'string' ? raw.category.toLowerCase().trim() : '';
  if (!VALID_CATEGORIES.includes(category)) {
    return null; // Kategori bu 5 türden biri değilse kullanıcı elle girsin
  }

  const season = typeof raw.season === 'string' ? raw.season.toLowerCase().trim() : '';
  const style = typeof raw.style === 'string' ? raw.style.toLowerCase().trim() : '';
  const colorHex = cleanHex(raw.color_hex) || '#9CA3AF';
  const primaryColor = cleanText(raw.primary_color);
  const pattern = cleanText(raw.pattern).toLowerCase();

  // Çok renkli kıyafet: ikincil renk ana renkle aynıysa ya da adı yoksa yok sayılır
  let secondaryColor = cleanText(raw.secondary_color);
  if (secondaryColor.toLocaleLowerCase('tr-TR') === primaryColor.toLocaleLowerCase('tr-TR')) secondaryColor = '';
  const secondaryHex = secondaryColor ? cleanHex(raw.secondary_color_hex) : '';

  return {
    category,
    subcategory: typeof raw.subcategory === 'string' ? raw.subcategory.trim() : '',
    primary_color: primaryColor,
    color_hex: colorHex,
    secondary_color: secondaryColor,
    secondary_color_hex: secondaryHex,
    pattern: VALID_PATTERNS.includes(pattern) ? pattern : 'solid',
    season: VALID_SEASONS.includes(season) ? season : 'all_season',
    style: VALID_STYLES.includes(style) ? style : 'casual',
  };
};

// --- 1. Kıyafet Görseli Analizi (Otomatik Etiketleme) ---

export const analyzeGarmentWithGemini = async (imageUri) => {
  if (!isGeminiConfigured()) {
    console.warn('Gemini API anahtarı girilmemiş.');
    return null;
  }

  try {
    const genAI = getGenAI();

    // Görseli ve MIME türünü belirleme
    let mimeType = 'image/jpeg';
    let base64Data = '';
    if (imageUri.startsWith('data:')) {
      const match = imageUri.match(/^data:([^;]+);base64,/);
      if (match) {
        mimeType = match[1];
      }
      base64Data = imageUri.split(',')[1];
    } else {
      const lowerUri = imageUri.toLowerCase();
      mimeType = lowerUri.endsWith('.png') ? 'image/png' : 'image/jpeg';
      base64Data = await FileSystem.readAsStringAsync(imageUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
    }

    const prompt = `Bu kıyafet fotoğrafını incele ve moda uzmanı gibi analiz et.
Yalnızca ve yalnızca aşağıdaki JSON formatında saf bir JSON çıktısı ver (başka hiçbir metin veya markdown tırnağı yazma):
{
  "category": "top" | "bottom" | "outerwear" | "shoes" | "accessory",
  "subcategory": "Kıyafetin türü (Örn: Kazak, Tişört, Kot Pantolon, Kumaş Pantolon, Trençkot, Sneaker, Bot)",
  "primary_color": "Kıyafette en çok yer kaplayan rengin Türkçe adı (Örn: Lacivert, Siyah, Bej, Haki, Kırmızı)",
  "color_hex": "#HexRenkKodu (Örn: #1E3A8A)",
  "secondary_color": "Kıyafette belirgin ikinci bir renk varsa (çizgi, ekose, parçalı renk, baskı) Türkçe adı; yoksa boş metin",
  "secondary_color_hex": "İkinci rengin #HexRenkKodu; yoksa boş metin",
  "pattern": "solid" | "striped" | "plaid" | "colorblock" | "patterned",
  "season": "winter" | "summer" | "autumn" | "spring" | "all_season",
  "style": "casual" | "formal" | "sporty"
}
Desen: solid = düz/tek renk, striped = çizgili, plaid = ekose/kareli, colorblock = büyük renk blokları (ör. iki renkli mont), patterned = baskılı/desenli (çiçekli, puantiyeli, grafik baskı).
Küçük logo, düğme, fermuar ve dikiş ikinci renk sayılmaz; bu durumda secondary_color boş ve pattern "solid" olur.`;

    const result = await generateWithFallback(genAI, [
      prompt,
      {
        inlineData: {
          data: base64Data,
          mimeType: mimeType,
        },
      },
    ], [25000, 35000]);

    const responseText = result.response.text();
    // JSON bloğunu temizleme
    const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson);
    return normalizeTags(parsed);
  } catch (error) {
    console.warn('Gemini kıyafet analizi hatası:', error.message || error);
    return null;
  }
};

// --- 2. İklim & Renk Duyarlı Kombin Motoru ---

// Günün geri kalanındaki değişim (weather.js → summarizeRestOfDay) istem satırına çevrilir
const laterTodayLine = (weatherData) => {
  const lt = weatherData?.laterToday;
  if (!lt || !lt.summary) return '';
  const label = lt.crossesMidnight ? 'ÖNÜMÜZDEKİ SAATLER' : 'GÜNÜN GERİ KALANI';
  return `
- ${label} (${lt.fromTime}–${lt.toTime}): ${lt.summary}`;
};

export const recommendOutfitWithGemini = async (wardrobeItems, weatherData, preferences = null) => {
  if (!wardrobeItems || wardrobeItems.length === 0) {
    return null;
  }

  // Eğer Gemini API anahtarı yoksa kural tabanlı yerel eşleme yap
  if (!isGeminiConfigured()) {
    console.warn('Gemini API anahtarı yok, kural tabanlı kombin motoru çalışıyor.');
    return generateRuleBasedOutfit(wardrobeItems, weatherData);
  }

  try {
    const genAI = getGenAI();

    // Kıyafetlerin özetini hazırlayalım
    const itemsSummary = wardrobeItems.map((item) => ({
      id: item.id,
      category: item.category,
      subcategory: item.subcategory,
      color: item.primary_color,
      hex: item.color_hex,
      // Çok renkli/desenli parçalarda ek bilgi; düz parçalarda alan hiç gönderilmez (JSON'da undefined düşer)
      secondary_color: item.secondary_color || undefined,
      pattern: item.pattern && item.pattern !== 'solid' ? item.pattern : undefined,
      season: item.season,
      style: item.style
    }));

    // Kullanıcı tercihleri bölümü
    let preferencesSection = '';
    if (preferences) {
      const wardrobeIds = new Set(wardrobeItems.map((i) => i.id));
      const prefLines = [];

      if (preferences.liked && preferences.liked.length > 0) {
        const relevantLiked = preferences.liked
          .filter((p) => p.item_ids && p.item_ids.some((id) => wardrobeIds.has(id)))
          .map((p) => `- "${p.title}": [${p.item_ids.filter((id) => wardrobeIds.has(id)).join(', ')}]`);
        if (relevantLiked.length > 0) {
          prefLines.push(`Daha Önce Beğenilen Kombinler:\n${relevantLiked.join('\n')}`);
        }
      }

      if (preferences.disliked && preferences.disliked.length > 0) {
        const relevantDisliked = preferences.disliked
          .filter((p) => p.item_ids && p.item_ids.some((id) => wardrobeIds.has(id)))
          .map((p) => `- "${p.title}": [${p.item_ids.filter((id) => wardrobeIds.has(id)).join(', ')}]`);
        if (relevantDisliked.length > 0) {
          prefLines.push(`Beğenilmeyen Kombinler (Bu kombinasyonu aynen tekrar önerme):\n${relevantDisliked.join('\n')}`);
        }
      }

      if (preferences.recentlyWornOutfits && preferences.recentlyWornOutfits.length > 0) {
        const lines = preferences.recentlyWornOutfits
          .map((ids) => ids.filter((id) => wardrobeIds.has(id)))
          .filter((ids) => ids.length > 0)
          .map((ids) => `- [${ids.join(', ')}]`);
        if (lines.length > 0) {
          prefLines.push(`Son 7 Günde Giyilen Kombinler:\n${lines.join('\n')}`);
        }
      }

      if (preferences.recentlyWornTopIds && preferences.recentlyWornTopIds.length > 0) {
        const topIds = preferences.recentlyWornTopIds.filter((id) => wardrobeIds.has(id));
        if (topIds.length > 0) {
          prefLines.push(`Son 2 Günde Giyilen Üst Parçalar (id listesi):\n[${topIds.join(', ')}]`);
        }
      }

      if (prefLines.length > 0) {
        preferencesSection = `\n\nKULLANICI TERCİHLERİ:\n${prefLines.join('\n\n')}`;
      }
    }

    const weatherSection = weatherData
      ? `HAVA DURUMU:
- Sıcaklık: ${weatherData.temperature}°C (Hissedilen: ${weatherData.apparentTemperature}°C)
- Durum: ${weatherData.label} (${weatherData.condition})
- Yağış: ${weatherData.precipitation} mm, Rüzgar: ${weatherData.windSpeed} km/s${laterTodayLine(weatherData)}`
      : `HAVA DURUMU:
- Hava durumu bilinmiyor; mevsime uygun, katmanlı bir kombin seç.`;

    const prompt = `Sen profesyonel bir stilist ve moda danışmanısın.
Görevin, kullanıcının gardırobundaki mevcut kıyafetlerden BUGÜNKÜ HAVA DURUMUNA ve RENK UYUMU KURALLARINA göre en şık kombini seçmek.

${weatherSection}${preferencesSection}

KULLANICININ GARDIROBU (Mevcut Parçalar):
${JSON.stringify(itemsSummary, null, 2)}

KURALLAR:
1. Kombinde mutlaka 1 'top' (üst giyim) ve 1 'bottom' (alt giyim) seç.
2. Sıcaklık şu an ya da GÜNÜN GERİ KALANINDA 18°C'den düşükse veya yağış varsa/bekleniyorsa gardıropta varsa 1 'outerwear' (dış giyim/mont/ceket/hırka) ekle. Kullanıcı gün boyu dışarıda kalabilir: şu an hava güzel olsa bile akşam yağmur ya da belirgin soğuma bekleniyorsa bunu dikkate al, weather_reasoning'de saatini belirterek açıkla; yağış bekleniyorsa styling_tips'te şemsiye almayı hatırlat.
3. Varsa 1 'shoes' (ayakkabı) ekle.
4. RENK UYUMU: Parçaların renkleri birbiriyle estetik olarak uyumlu olmalı (Örn: Nötr + Vurgu renk, monokromatik kontrast veya tamamlayıcı renkler). "secondary_color" alanı olan parça çok renklidir: iki rengini de hesaba kat ve diğer parçaları bu renklerden biriyle uyumlu ya da nötr seç. "pattern" alanı olan parça desenlidir (striped = çizgili, plaid = ekose, colorblock = parçalı renk, patterned = baskılı): onu düz parçalarla dengele, iki farklı desenli parçayı (ör. çizgili gömlek + ekose ceket) aynı kombine koyma.
5. Yalnızca gardıropta listelenen kıyafetlerin "id" değerlerini kullan.
6. Beğenilen kombinlerdeki renk ve tarz eğilimlerine yakın seçim yap.
7. Beğenilmeyen kombini aynen tekrar önerme.
8. Son 7 günde giyilen kombinlerden birini aynen tekrar önerme. Son 2 günde giyilen üst parçaları mümkünse kullanma; başka uygun üst yoksa kullanabilirsin.
9. Uygunsa ve gardıropta varsa en fazla 2 aksesuar ekleyebilirsin (şapka, gözlük, atkı, kemer); hava ve tarzla uyumlu olsun. Zorunlu değil.

Lütfen SADECE aşağıdaki JSON formatında yanıt ver (başka metin ekleme):
{
  "selected_item_ids": ["seçilen_kiyafet_id_1", "seçilen_kiyafet_id_2", "..."],
  "title": "Kombinin Başlığı (Örn: Yağmurlu Sonbahar Şıklığı: Bej & Lacivert Dengesi)",
  "weather_reasoning": "Hava durumuna neden uygun olduğuna dair açıklama (Sıcaklık ve yağış uyumu)",
  "color_reasoning": "Renklerin neden birbiriyle uyumlu olduğuna dair stil açıklaması (Renk teorisi)",
  "styling_tips": "Kullanıcıya özel pratik bir stil veya aksesuar ipucu"
}`;

    const result = await generateWithFallback(genAI, prompt, [35000, 45000]);
    const text = result.response.text();
    const cleanJson = text.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson);

    // AI çıktısını ve seçilen parçaları doğrula
    if (!parsed || !Array.isArray(parsed.selected_item_ids)) {
      return generateRuleBasedOutfit(wardrobeItems, weatherData);
    }

    // Seçilen kıyafetleri gardıropla eşleştir ve kategori sınırlarını uygula:
    // top: 1, bottom: 1, outerwear: 1, shoes: 1, accessory: 2
    const wardrobeMap = new Map(wardrobeItems.map((i) => [i.id, i]));
    const counts = { top: 0, bottom: 0, outerwear: 0, shoes: 0, accessory: 0 };
    const cappedItems = [];

    for (const id of parsed.selected_item_ids) {
      const item = wardrobeMap.get(id);
      if (!item) continue;
      const cat = item.category;
      const limit = cat === 'accessory' ? 2 : 1;
      if ((counts[cat] || 0) < limit) {
        counts[cat] = (counts[cat] || 0) + 1;
        cappedItems.push(item);
      }
    }

    // top veya bottom yoksa kural tabanlı yedeğe düş
    if (counts.top < 1 || counts.bottom < 1) {
      return generateRuleBasedOutfit(wardrobeItems, weatherData);
    }

    return {
      source: 'ai',
      title: parsed.title || (weatherData ? 'Günün Önerilen Kombini' : 'Günün Kombini'),
      weather_reasoning: parsed.weather_reasoning || (weatherData ? 'Bugünkü hava şartlarına göre seçildi.' : 'Mevsime uygun katmanlı parçalar seçildi.'),
      color_reasoning: parsed.color_reasoning || 'Renkler estetik olarak dengelendi.',
      styling_tips: parsed.styling_tips || 'Şık ve rahat bir gün dileriz.',
      selectedItems: cappedItems,
    };
  } catch (error) {
    console.warn('Gemini kombin önerisi hatası:', error.message || error);
    return generateRuleBasedOutfit(wardrobeItems, weatherData);
  }
};

// Fallback: Kural Tabanlı Kombin Seçici (Gemini olmadan da çalışan motor)
const generateRuleBasedOutfit = (items, weather) => {
  const tops = items.filter((i) => i.category === 'top');
  const bottoms = items.filter((i) => i.category === 'bottom');
  const outers = items.filter((i) => i.category === 'outerwear');
  const shoes = items.filter((i) => i.category === 'shoes');
  const accessories = items.filter((i) => i.category === 'accessory');

  const selected = [];
  if (tops.length > 0) selected.push(tops[0]);
  if (bottoms.length > 0) selected.push(bottoms[0]);

  if (weather) {
    // Şu anki hava ya da günün geri kalanı (akşam yağmur/soğuma) dış giyim gerektiriyorsa
    const isCold = weather.temperature < 18 || weather.precipitation > 0 || Boolean(weather.laterToday?.needsLayer);
    if (isCold && outers.length > 0) {
      selected.push(outers[0]);
    }
  } else {
    // Hava durumu yoksa mevsime uygun katman olarak varsa dış giyim ekle
    if (outers.length > 0) {
      selected.push(outers[0]);
    }
  }

  if (shoes.length > 0) {
    selected.push(shoes[0]);
  }

  if (accessories.length > 0) {
    selected.push(accessories[0]);
  }

  // Eğer hiç top/bottom bulunamadıysa var olan ilk 2-3 parçayı seç
  const finalItems = selected.length > 0 ? selected : items.slice(0, 2);

  const title = weather
    ? `${weather.label} İçin Günün Kombini`
    : 'Günün Kombini';
  const later = weather?.laterToday?.summary;
  const weatherReasoning = weather
    ? `Hava ${weather.temperature}°C olduğu için günün sıcaklığına uygun parçalar eşleştirildi.` +
      (later
        ? ` ${weather.laterToday.crossesMidnight ? 'Önümüzdeki saatlerde' : 'Günün geri kalanında'} ${later}; bu yüzden katman eklendi.`
        : '')
    : 'Hava bilgisi alınamadığı için gardırobunuzdan dengeli ve katmanlı parçalar seçildi.';

  return {
    source: 'rules',
    title,
    weather_reasoning: weatherReasoning,
    color_reasoning: 'Gardırobunuzdaki parçalar dengeli renk tonlarıyla eşleştirildi.',
    styling_tips: weather?.laterToday?.rain
      ? `${weather.laterToday.rain.start}'dan sonra yağış bekleniyor; yanına şemsiye almayı unutma.`
      : weather
      ? 'Rahat sneakerlar veya hafif aksesuarlarla görünümünüzü tamamlayabilirsiniz.'
      : 'Hava şartlarına göre yanınıza uygun bir ceket veya şemsiye alabilirsiniz.',
    selectedItems: finalItems,
  };
};

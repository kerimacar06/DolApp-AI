import { selectItems, warmEnough } from './match';
import * as FileSystem from 'expo-file-system/legacy';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { PATTERN_OPTIONS } from '../theme';
import { getSeasons, getStyles, normalizeSeasons, normalizeStyles } from './garmentTags';

const GEMINI_MODELS = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'];
// Fotoğraf etiketlemede hızlı model önce denenir (~2 sn); ana model yoğunken 25 sn bekletebiliyor.
// İki model de yoğunsa hızlı olan bir kez daha denenir.
const TAGGING_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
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
const generateWithFallback = async (genAI, request, timeouts = [30000], { models = GEMINI_MODELS, schema } = {}) => {
  let lastError = null;
  for (let i = 0; i < models.length; i++) {
    const modelName = models[i];
    const timeoutMs = Array.isArray(timeouts)
      ? (timeouts[i] !== undefined ? timeouts[i] : timeouts[timeouts.length - 1])
      : timeouts;
    try {
      const model = genAI.getGenerativeModel(
        {
          model: modelName,
          generationConfig: {
            responseMimeType: 'application/json',
            ...(schema ? { responseSchema: schema } : {}),
          },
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
const HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;
const VALID_PATTERNS = PATTERN_OPTIONS.map((o) => o.id);

const cleanText = (v) => (typeof v === 'string' ? v.trim() : '');
const cleanHex = (v) => (typeof v === 'string' && HEX_REGEX.test(v.trim()) ? v.trim() : '');

const oneOf = (...values) => ({ type: 'STRING', enum: values });
const text = { type: 'STRING' };
// Yanıtın biçimi model tarafında zorunlu tutulur; aksi halde alanlar eksik gelebiliyor.
const TAG_SCHEMA = {
  type: 'OBJECT',
  properties: {
    category: oneOf(...VALID_CATEGORIES),
    subcategory: text,
    primary_color: text,
    color_hex: text,
    secondary_color: text,
    secondary_color_hex: text,
    pattern: oneOf(...VALID_PATTERNS),
    seasons: { type: 'ARRAY', items: oneOf('spring', 'summer', 'autumn', 'winter') },
    styles: { type: 'ARRAY', items: oneOf('casual', 'formal', 'sporty') },
    sleeves: oneOf('none', 'short', 'long'),
    length: oneOf('waist', 'hip', 'thigh', 'knee', 'ankle'),
    front: oneOf('open', 'closed'),
    hood: { type: 'BOOLEAN' },
    top_side: oneOf('up', 'right', 'down', 'left'),
  },
  required: [
    'category', 'subcategory', 'primary_color', 'color_hex', 'pattern', 'seasons', 'styles',
    'sleeves', 'length', 'front', 'hood', 'top_side',
  ],
};

// 3D avatarın kalıbı için: fotoğraftaki dış çizgiden her zaman anlaşılamayan bilgiler.
const readShape = (raw) =>
  raw.sleeves && raw.length
    ? { sleeves: raw.sleeves, length: raw.length, front: raw.front, hood: raw.hood === true }
    : undefined;

const normalizeTags = (answer) => {
  const raw = Array.isArray(answer) ? answer[0] : answer;
  if (!raw || typeof raw !== 'object') return null;

  const category = typeof raw.category === 'string' ? raw.category.toLowerCase().trim() : '';
  if (!VALID_CATEGORIES.includes(category)) {
    return null; // Kategori bu 5 türden biri değilse kullanıcı elle girsin
  }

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
    // Bir kıyafet birden fazla mevsim/tarza ait olabilir; eski tekil biçim de kabul edilir
    seasons: normalizeSeasons(raw.seasons ?? raw.season),
    styles: normalizeStyles(raw.styles ?? raw.style),
    shape: readShape(raw),
    top_side: raw.top_side,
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
Yalnızca fotoğraftaki ana kıyafete bak; arka planı, zemini, askıyı ve giyen kişiyi yok say.
Yalnızca ve yalnızca aşağıdaki JSON formatında saf bir JSON çıktısı ver (başka hiçbir metin veya markdown tırnağı yazma):
{
  "category": "top" | "bottom" | "outerwear" | "shoes" | "accessory",
  "subcategory": "Kıyafetin türü (Örn: Kazak, Tişört, Kot Pantolon, Kumaş Pantolon, Trençkot, Sneaker, Bot)",
  "primary_color": "Kıyafette en çok yer kaplayan rengin Türkçe adı (Örn: Lacivert, Siyah, Bej, Haki, Kırmızı)",
  "color_hex": "#HexRenkKodu (Örn: #1E3A8A)",
  "secondary_color": "Kıyafette belirgin ikinci bir renk varsa (çizgi, ekose, parçalı renk, baskı) Türkçe adı; yoksa boş metin",
  "secondary_color_hex": "İkinci rengin #HexRenkKodu; yoksa boş metin",
  "pattern": "solid" | "striped" | "plaid" | "colorblock" | "patterned",
  "seasons": ["spring" | "summer" | "autumn" | "winter", ...],
  "styles": ["casual" | "formal" | "sporty", ...]
}
seasons: Kıyafetin rahatça giyilebileceği TÜM mevsimler (1–4 tane). Örn: kalın kazak ["autumn", "winter"], tişört ["spring", "summer"], kot pantolon dört mevsim ["spring", "summer", "autumn", "winter"].
styles: Uygun olduğu TÜM tarzlar (1–3 tane): casual = günlük, formal = şık, sporty = spor. Örn: beyaz sneaker ["casual", "sporty"], blazer ceket ["formal", "casual"].
Desen: solid = düz/tek renk, striped = çizgili, plaid = ekose/kareli, colorblock = büyük renk blokları (ör. iki renkli mont), patterned = baskılı/desenli (çiçekli, puantiyeli, grafik baskı).
Küçük logo, düğme, fermuar ve dikiş ikinci renk sayılmaz; bu durumda secondary_color boş ve pattern "solid" olur.
Mont, kaban, ceket, hırka, yelek "outerwear" kategorisidir; elbise "top" kategorisidir.
sleeves: "none" kolsuz, "short" kısa kol, "long" uzun kol (katlanmış ya da gövdeye yapışık dursa da). Kolu olmayan türlerde "none".
length: Giyildiğinde kıyafetin bittiği yer: "waist" bel, "hip" kalça, "thigh" uyluk, "knee" diz, "ankle" ayak bileği.
front: Önü fotoğrafta açık duran mont, ceket, hırka "open"; fermuarı/düğmesi kapalıysa ya da önü açılmıyorsa "closed".
hood: Kapüşonu varsa true.
top_side: Fotoğrafta kıyafetin üst kısmı (yaka, kapüşon, bel) hangi kenara bakıyor: "up", "right", "down", "left".`;

    const result = await generateWithFallback(genAI, [
      prompt,
      {
        inlineData: {
          data: base64Data,
          mimeType: mimeType,
        },
      },
    ], [20000, 25000, 20000], { models: TAGGING_MODELS, schema: TAG_SCHEMA });

    const responseText = result.response.text();
    // JSON bloğunu temizleme
    const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    const tags = normalizeTags(JSON.parse(cleanJson));
    if (!tags) console.warn('Gemini yanıtı kullanılamadı:', cleanJson.slice(0, 200));
    return tags;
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

// Hava durumu istem bölümü (kombin önerisi ve açıklama yenileme ortak kullanır)
const buildWeatherSection = (weatherData) =>
  weatherData
    ? `HAVA DURUMU:
- Sıcaklık: ${weatherData.temperature}°C (Hissedilen: ${weatherData.apparentTemperature}°C)
- Durum: ${weatherData.label} (${weatherData.condition})
- Yağış: ${weatherData.precipitation} mm, Rüzgar: ${weatherData.windSpeed} km/s${laterTodayLine(weatherData)}`
    : `HAVA DURUMU:
- Hava durumu bilinmiyor; mevsime uygun, katmanlı bir kombin seç.`;

// AI'a gönderilen parça özeti
const summarizeItems = (items) =>
  items.map((item) => ({
    id: item.id,
    category: item.category,
    subcategory: item.subcategory,
    color: item.primary_color,
    hex: item.color_hex,
    // Çok renkli/desenli parçalarda ek bilgi; düz parçalarda alan hiç gönderilmez (JSON'da undefined düşer)
    secondary_color: item.secondary_color || undefined,
    pattern: item.pattern && item.pattern !== 'solid' ? item.pattern : undefined,
    seasons: getSeasons(item),
    styles: getStyles(item),
  }));

export const recommendOutfitWithGemini = async (wardrobeItems, weatherData, preferences = null, previous = []) => {
  if (!wardrobeItems || wardrobeItems.length === 0) {
    return null;
  }

  // Eğer Gemini API anahtarı yoksa kural tabanlı yerel eşleme yap
  if (!isGeminiConfigured()) {
    console.warn('Gemini API anahtarı yok, kural tabanlı kombin motoru çalışıyor.');
    return generateRuleBasedOutfit(wardrobeItems, weatherData, previous);
  }

  try {
    const genAI = getGenAI();

    // Kıyafetlerin özetini hazırlayalım
    const itemsSummary = summarizeItems(wardrobeItems);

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

    const weatherSection = buildWeatherSection(weatherData);

    const prompt = `Sen profesyonel bir stilist ve moda danışmanısın.
Görevin, kullanıcının gardırobundaki mevcut kıyafetlerden BUGÜNKÜ HAVA DURUMUNA ve RENK UYUMU KURALLARINA göre en şık kombini seçmek.

${weatherSection}${preferencesSection}

Hissedilen ya da gerçek sıcaklık 15°C altında ise mevcutsa kazak, uzun pantolon ve mont seç.
${previous?.length ? 'Önceki seçimden farklı bir kombin öner: '+JSON.stringify(previous.map(i=>i.id)) : ''}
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
      return generateRuleBasedOutfit(wardrobeItems, weatherData, previous);
    }

    // Seçilen kıyafetleri gardıropla eşleştir ve kategori sınırlarını uygula:
    // top: 1, bottom: 1, outerwear: 1, shoes: 1, accessory: 2
    const wardrobeMap = new Map(wardrobeItems.map((i) => [i.id, i]));
    const counts = { top: 0, bottom: 0, outerwear: 0, shoes: 0, accessory: 0 };
    const cappedItems = [];

    for (const id of parsed.selected_item_ids) {
      const item = wardrobeMap.get(id);
      if (!item || cappedItems.includes(item)) continue;
      const cat = item.category;
      const limit = cat === 'accessory' ? 2 : 1;
      if ((counts[cat] || 0) < limit) {
        counts[cat] = (counts[cat] || 0) + 1;
        cappedItems.push(item);
      }
    }

    // top veya bottom yoksa kural tabanlı yedeğe düş
    if (counts.top < 1 || counts.bottom < 1 || !warmEnough(wardrobeItems,cappedItems,weatherData)) {
      return generateRuleBasedOutfit(wardrobeItems, weatherData, previous);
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
    return generateRuleBasedOutfit(wardrobeItems, weatherData, previous);
  }
};

// Fallback: Kural Tabanlı Kombin Seçici (Gemini olmadan da çalışan motor)
const generateRuleBasedOutfit = (items, weather, previous) => {
  const finalItems=selectItems(items,weather,previous);
  const colors=[...new Set(finalItems.map(c=>c.primary_color).filter(Boolean))];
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
    color_reasoning: colors.length ? 'Renk paleti · '+colors.join(', ') : 'Gardırobundaki parçalar eşleştirildi.',
    styling_tips: weather?.laterToday?.rain
      ? `${weather.laterToday.rain.start}'dan sonra yağış bekleniyor; yanına şemsiye almayı unutma.`
      : weather
      ? 'Rahat sneakerlar veya hafif aksesuarlarla görünümünüzü tamamlayabilirsiniz.'
      : 'Hava şartlarına göre yanınıza uygun bir ceket veya şemsiye alabilirsiniz.',
    selectedItems: finalItems,
  };
};

// --- 3. Düzenlenen Kombinin Açıklamasını Yenileme ---

const CATEGORY_NAMES = { top: 'üst', bottom: 'alt', outerwear: 'dış giyim', shoes: 'ayakkabı', accessory: 'aksesuar' };

/**
 * Kullanıcı kombini düzenleyince (parça değiştir/ekle/çıkar) açıklamayı yeni parçalara göre yeniden yazar.
 * Parçalar değiştirilmez. AI'a ulaşılamazsa kurallarla, yalnızca kombindeki parçalara dayanan kısa bir açıklama döner.
 * @returns {Promise<null | { source: 'ai' | 'rules', title, weather_reasoning, color_reasoning, styling_tips }>}
 */
export const explainOutfitWithGemini = async (items, weatherData) => {
  if (!items || items.length === 0) return null;
  if (!isGeminiConfigured()) return describeOutfitByRules(items, weatherData);

  try {
    const genAI = getGenAI();
    const prompt = `Sen profesyonel bir stilist ve moda danışmanısın.
Kullanıcı kombinini kendisi düzenledi. Aşağıdaki parçaları DEĞİŞTİRME; yalnızca bu kombini açıkla.

${buildWeatherSection(weatherData)}

KOMBİNDEKİ PARÇALAR (kombin tam olarak bunlardan oluşuyor):
${JSON.stringify(summarizeItems(items), null, 2)}

KURALLAR:
1. Yalnızca listedeki parçaları kombinin parçası olarak anlat. Listede olmayan bir parçadan (ör. şapka, atkı, ceket) kombindeymiş gibi bahsetme.
2. styling_tips'te kombinde olmayan bir parçayı yalnızca "eklenebilir" diye öneri olarak söyleyebilirsin.
3. Hava uygunluğunu dürüstçe değerlendir: kombin hava için yetersizse (ör. soğuk ya da yağışlı havada dış giyim yok) bunu weather_reasoning'de nazikçe belirt.
4. Günün geri kalanında yağış bekleniyorsa styling_tips'te şemsiyeyi hatırlat.

Lütfen SADECE aşağıdaki JSON formatında yanıt ver (başka metin ekleme):
{
  "title": "Kombinin Başlığı",
  "weather_reasoning": "Hava durumuna uygunluğu",
  "color_reasoning": "Renk uyumu (renk teorisi)",
  "styling_tips": "Pratik bir stil ipucu"
}`;

    const result = await generateWithFallback(genAI, prompt, [20000, 30000]);
    const cleanJson = result.response.text().replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson);
    const weatherReasoning = cleanText(parsed?.weather_reasoning);
    const colorReasoning = cleanText(parsed?.color_reasoning);
    if (!weatherReasoning || !colorReasoning) {
      console.warn('Gemini kombin açıklaması eksik geldi, kurallarla açıklanıyor.');
      return describeOutfitByRules(items, weatherData);
    }
    return {
      source: 'ai',
      title: cleanText(parsed.title) || describeOutfitByRules(items, weatherData).title,
      weather_reasoning: weatherReasoning,
      color_reasoning: colorReasoning,
      styling_tips: cleanText(parsed.styling_tips),
    };
  } catch (error) {
    console.warn('Gemini kombin açıklaması hatası, kurallarla açıklanıyor:', error.message || error);
    return describeOutfitByRules(items, weatherData);
  }
};

// AI yokken: yalnızca kombindeki parçalara dayanan, uydurma içermeyen kısa açıklama
export const describeOutfitByRules = (items, weather) => {
  const hasOuter = items.some((i) => i.category === 'outerwear');
  const lt = weather?.laterToday;
  const needsLayer = weather ? weather.temperature < 18 || weather.precipitation > 0 || Boolean(lt?.needsLayer) : false;

  let weatherReasoning = weather ? `Hava ${weather.temperature}°C (${weather.label}).` : 'Hava bilgisi alınamadı.';
  if (lt?.summary) {
    weatherReasoning += ` ${lt.crossesMidnight ? 'Önümüzdeki saatlerde' : 'Günün geri kalanında'} ${lt.summary}.`;
  }
  if (needsLayer) {
    weatherReasoning += hasOuter
      ? ' Kombindeki dış giyim parçası serin havaya karşı koruma sağlar.'
      : ' Kombinde dış giyim yok; serin hava için bir ceket ya da hırka eklemeyi düşünebilirsin.';
  }

  const colors = [];
  for (const i of items) {
    for (const c of [i.primary_color, i.secondary_color]) {
      const name = cleanText(c);
      if (name && !colors.some((x) => x.toLocaleLowerCase('tr-TR') === name.toLocaleLowerCase('tr-TR'))) colors.push(name);
    }
  }
  const parts = items.map((i) => i.subcategory || CATEGORY_NAMES[i.category] || 'parça');

  return {
    source: 'rules',
    title: weather ? `${weather.label} İçin Düzenlenmiş Kombin` : 'Düzenlenmiş Kombin',
    weather_reasoning: weatherReasoning,
    color_reasoning: colors.length
      ? `Kombin ${parts.join(', ')} parçalarından oluşuyor; renkler: ${colors.join(', ')}.`
      : `Kombin ${parts.join(', ')} parçalarından oluşuyor.`,
    styling_tips: lt?.rain ? `${lt.rain.start}'dan sonra yağış bekleniyor; yanına şemsiye almayı unutma.` : '',
  };
};

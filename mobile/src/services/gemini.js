import * as FileSystem from 'expo-file-system/legacy';
import { GoogleGenerativeAI } from '@google/generative-ai';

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
        { model: modelName },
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
  "primary_color": "Türkçe ana renk adı (Örn: Lacivert, Siyah, Bej, Haki, Kırmızı)",
  "color_hex": "#HexRenkKodu (Örn: #1E3A8A)",
  "secondary_color": "Varsa ikincil renk adı veya boş",
  "season": "winter" | "summer" | "autumn" | "spring" | "all_season",
  "style": "casual" | "formal" | "sporty"
}`;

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
    return JSON.parse(cleanJson);
  } catch (error) {
    console.warn('Gemini kıyafet analizi hatası:', error.message || error);
    return null;
  }
};

// --- 2. İklim & Renk Duyarlı Kombin Motoru ---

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

    const prompt = `Sen profesyonel bir stilist ve moda danışmanısın.
Görevin, kullanıcının gardırobundaki mevcut kıyafetlerden BUGÜNKÜ HAVA DURUMUNA ve RENK UYUMU KURALLARINA göre en şık kombini seçmek.

HAVA DURUMU:
- Sıcaklık: ${weatherData.temperature}°C (Hissedilen: ${weatherData.apparentTemperature}°C)
- Durum: ${weatherData.label} (${weatherData.condition})
- Yağış: ${weatherData.precipitation} mm, Rüzgar: ${weatherData.windSpeed} km/s${preferencesSection}

KULLANICININ GARDIROBU (Mevcut Parçalar):
${JSON.stringify(itemsSummary, null, 2)}

KURALLAR:
1. Kombinde mutlaka 1 'top' (üst giyim) ve 1 'bottom' (alt giyim) seç.
2. Sıcaklık 18°C'den düşükse veya hava yağmurluysa gardıropta varsa 1 'outerwear' (dış giyim/mont/ceket) ekle.
3. Varsa 1 'shoes' (ayakkabı) ekle.
4. RENK UYUMU: Parçaların renkleri birbiriyle estetik olarak uyumlu olmalı (Örn: Nötr + Vurgu renk, monokromatik kontrast veya tamamlayıcı renkler).
5. Yalnızca gardıropta listelenen kıyafetlerin "id" değerlerini kullan.
6. Beğenilen kombinlerdeki renk ve tarz eğilimlerine yakın seçim yap.
7. Beğenilmeyen kombini aynen tekrar önerme.
8. Son 7 günde giyilen kombinlerden birini aynen tekrar önerme. Son 2 günde giyilen üst parçaları mümkünse kullanma; başka uygun üst yoksa kullanabilirsin.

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

    // Seçilen kıyafetlerin orijinal objelerini eşleştir
    const selectedItems = wardrobeItems.filter((i) => parsed.selected_item_ids.includes(i.id));

    return {
      source: 'ai',
      title: parsed.title || 'Günün Önerilen Kombini',
      weather_reasoning: parsed.weather_reasoning || 'Bugünkü hava şartlarına göre seçildi.',
      color_reasoning: parsed.color_reasoning || 'Renkler estetik olarak dengelendi.',
      styling_tips: parsed.styling_tips || 'Şık ve rahat bir gün dileriz.',
      selectedItems: selectedItems.length > 0 ? selectedItems : wardrobeItems.slice(0, 2),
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

  const selected = [];
  if (tops.length > 0) selected.push(tops[0]);
  if (bottoms.length > 0) selected.push(bottoms[0]);

  const isCold = weather.temperature < 18 || weather.precipitation > 0;
  if (isCold && outers.length > 0) {
    selected.push(outers[0]);
  }
  if (shoes.length > 0) {
    selected.push(shoes[0]);
  }

  // Eğer hiç top/bottom bulunamadıysa var olan ilk 2-3 parçayı seç
  const finalItems = selected.length > 0 ? selected : items.slice(0, 2);

  return {
    source: 'rules',
    title: `${weather.label} İçin Günün Kombini`,
    weather_reasoning: `Hava ${weather.temperature}°C olduğu için günün sıcaklığına uygun parçalar eşleştirildi.`,
    color_reasoning: 'Gardırobunuzdaki parçalar dengeli renk tonlarıyla eşleştirildi.',
    styling_tips: 'Rahat sneakerlar veya hafif aksesuarlarla görünümünüzü tamamlayabilirsiniz.',
    selectedItems: finalItems,
  };
};

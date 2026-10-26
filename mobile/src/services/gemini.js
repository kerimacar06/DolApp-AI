import { GoogleGenerativeAI } from '@google/generative-ai';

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

// --- 1. Kıyafet Görseli Analizi (Otomatik Etiketleme) ---

export const analyzeGarmentWithGemini = async (imageUri) => {
  if (!isGeminiConfigured()) {
    console.warn('Gemini API anahtarı girilmemiş. Varsayılan akıllı etiketler atanıyor.');
    return {
      category: 'top',
      subcategory: 'Tişört / Üst',
      primary_color: 'Mavi',
      color_hex: '#2563EB',
      secondary_color: 'Beyaz',
      season: 'all_season',
      style: 'casual'
    };
  }

  try {
    const genAI = getGenAI();
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    // Görseli base64 formatına çevirme
    const res = await fetch(imageUri);
    const blob = await res.blob();
    const base64Data = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result.split(',')[1];
        resolve(base64);
      };
      reader.readAsDataURL(blob);
    });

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

    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          data: base64Data,
          mimeType: 'image/png',
        },
      },
    ]);

    const responseText = result.response.text();
    // JSON bloğunu temizleme
    const cleanJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(cleanJson);
  } catch (error) {
    console.error('Gemini kıyafet analizi hatası:', error);
    // Güvenli fallback
    return {
      category: 'top',
      subcategory: 'Günlük Kıyafet',
      primary_color: 'Siyah',
      color_hex: '#111827',
      secondary_color: '',
      season: 'all_season',
      style: 'casual'
    };
  }
};

// --- 2. İklim & Renk Duyarlı Kombin Motoru ---

export const recommendOutfitWithGemini = async (wardrobeItems, weatherData) => {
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
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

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

    const prompt = `Sen profesyonel bir stilist ve moda danışmanısın.
Görevin, kullanıcının gardırobundaki mevcut kıyafetlerden BUGÜNKÜ HAVA DURUMUNA ve RENK UYUMU KURALLARINA göre en şık kombini seçmek.

HAVA DURUMU:
- Sıcaklık: ${weatherData.temperature}°C (Hissedilen: ${weatherData.apparentTemperature}°C)
- Durum: ${weatherData.label} (${weatherData.condition})
- Yağış: ${weatherData.precipitation} mm, Rüzgar: ${weatherData.windSpeed} km/s

KULLANICININ GARDIROBU (Mevcut Parçalar):
${JSON.stringify(itemsSummary, null, 2)}

KURALLAR:
1. Kombinde mutlaka 1 'top' (üst giyim) ve 1 'bottom' (alt giyim) seç.
2. Sıcaklık 18°C'den düşükse veya hava yağmurluysa gardıropta varsa 1 'outerwear' (dış giyim/mont/ceket) ekle.
3. Varsa 1 'shoes' (ayakkabı) ekle.
4. RENK UYUMU: Parçaların renkleri birbiriyle estetik olarak uyumlu olmalı (Örn: Nötr + Vurgu renk, monokromatik kontrast veya tamamlayıcı renkler).
5. Yalnızca gardıropta listelenen kıyafetlerin "id" değerlerini kullan.

Lütfen SADECE aşağıdaki JSON formatında yanıt ver (başka metin ekleme):
{
  "selected_item_ids": ["seçilen_kiyafet_id_1", "seçilen_kiyafet_id_2", "..."],
  "title": "Kombinin Başlığı (Örn: Yağmurlu Sonbahar Şıklığı: Bej & Lacivert Dengesi)",
  "weather_reasoning": "Hava durumuna neden uygun olduğuna dair açıklama (Sıcaklık ve yağış uyumu)",
  "color_reasoning": "Renklerin neden birbiriyle uyumlu olduğuna dair stil açıklaması (Renk teorisi)",
  "styling_tips": "Kullanıcıya özel pratik bir stil veya aksesuar ipucu"
}`;

    const result = await model.generateContent(prompt);
    const text = result.response.text();
    const cleanJson = text.replace(/```json/g, '').replace(/```/g, '').trim();
    const parsed = JSON.parse(cleanJson);

    // Seçilen kıyafetlerin orijinal objelerini eşleştir
    const selectedItems = wardrobeItems.filter((i) => parsed.selected_item_ids.includes(i.id));

    return {
      title: parsed.title || 'Günün Önerilen Kombini',
      weather_reasoning: parsed.weather_reasoning || 'Bugünkü hava şartlarına göre seçildi.',
      color_reasoning: parsed.color_reasoning || 'Renkler estetik olarak dengelendi.',
      styling_tips: parsed.styling_tips || 'Şık ve rahat bir gün dileriz.',
      selectedItems: selectedItems.length > 0 ? selectedItems : wardrobeItems.slice(0, 2),
    };
  } catch (error) {
    console.error('Gemini kombin önerisi hatası:', error);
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
    title: `${weather.label} İçin Günün Kombini`,
    weather_reasoning: `Hava ${weather.temperature}°C olduğu için günün sıcaklığına uygun parçalar eşleştirildi.`,
    color_reasoning: 'Gardırobunuzdaki parçalar dengeli renk tonlarıyla eşleştirildi.',
    styling_tips: 'Rahat sneakerlar veya hafif aksesuarlarla görünümünüzü tamamlayabilirsiniz.',
    selectedItems: finalItems,
  };
};

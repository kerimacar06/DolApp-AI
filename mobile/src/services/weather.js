// Open-Meteo Hava Durumu Servisi (Tamamen Ücretsiz, API Key GEREKTİRMEZ)

const WMO_CODES = {
  0: { label: 'Açık / Güneşli', icon: '☀️', condition: 'sunny', recommendation: 'Güneş gözlüğü ve hafif kıyafetler için harika bir gün.' },
  1: { label: 'Çoğunlukla Açık', icon: '🌤️', condition: 'mostly_sunny', recommendation: 'Hafif ve ferah kombinler tercih edilebilir.' },
  2: { label: 'Parçalı Bulutlu', icon: '⛅', condition: 'partly_cloudy', recommendation: 'Mevsimlik katmanlı giyim uygun.' },
  3: { label: 'Kapalı / Bulutlu', icon: '☁️', condition: 'cloudy', recommendation: 'Üzerine hafif bir ceket veya hırka alabilirsin.' },
  45: { label: 'Sisli', icon: '🌫️', condition: 'foggy', recommendation: 'Hava serin olabilir, koruyucu bir dış giyim önerilir.' },
  48: { label: 'Buzlu Sis', icon: '🌫️', condition: 'foggy', recommendation: 'Sıkı giyinin ve sıcak tutan parçalar seçin.' },
  51: { label: 'Hafif Çisenti', icon: '🌦️', condition: 'drizzle', recommendation: 'Yağmurluk veya su itici dış giyim iyi bir tercih.' },
  53: { label: 'Çisenti', icon: '🌦️', condition: 'drizzle', recommendation: 'Hafif yağışa uygun mont ve kapüşonlu üstler.' },
  55: { label: 'Yoğun Çisenti', icon: '🌧️', condition: 'drizzle', recommendation: 'Su geçirmez parçalar tercih edilmeli.' },
  61: { label: 'Hafif Yağmurlu', icon: '🌧️', condition: 'rainy', recommendation: 'Şemsiye ve su geçirmez ayakkabı/mont şart.' },
  63: { label: 'Yağmurlu', icon: '🌧️', condition: 'rainy', recommendation: 'Koyu renkler ve su tutmayan kıyafetler ideal.' },
  65: { label: 'Kuvvetli Yağmurlu', icon: '🌧️', condition: 'heavy_rain', recommendation: 'Kalın su geçirmez mont ve bot tercih edin.' },
  71: { label: 'Hafif Kar Yağışlı', icon: '🌨️', condition: 'snowy', recommendation: 'Termal içlik, kazak ve kalın kışlık botlar.' },
  73: { label: 'Kar Yağışlı', icon: '❄️', condition: 'snowy', recommendation: 'Sıcak tutan yün kazaklar ve şişme mont.' },
  75: { label: 'Yoğun Kar Yağışlı', icon: '❄️', condition: 'snowy', recommendation: 'Maksimum sıcaklık sağlayan katmanlı kış kombinleri.' },
  80: { label: 'Sağanak Yağış', icon: '🌦️', condition: 'showers', recommendation: 'Dış giyimde su geçirmezlik ön planda olmalı.' },
  95: { label: 'Gök Gürültülü Fırtına', icon: '⛈️', condition: 'stormy', recommendation: 'Rüzgara ve yağışa dayanıklı koruyucu giyim.' }
};

export const fetchWeatherData = async (latitude = 41.0082, longitude = 28.9784) => {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,precipitation_probability,precipitation,weather_code&forecast_hours=24&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP Hatası: ${res.status}`);
    }
    const data = await res.json();
    const current = data.current;
    const weatherInfo = WMO_CODES[current.weather_code] || {
      label: 'Değişken',
      icon: '🌤️',
      condition: 'mild',
      recommendation: 'Hafif katmanlı giyim uygun.'
    };

    return {
      // Günün geri kalanı: öğlen güneşli olsa bile akşam yağmur/soğuk geliyorsa kombin buna göre seçilsin
      laterToday: summarizeRestOfDay(data.hourly, current),
      temperature: Math.round(current.temperature_2m),
      apparentTemperature: Math.round(current.apparent_temperature),
      humidity: current.relative_humidity_2m,
      precipitation: current.precipitation,
      windSpeed: current.wind_speed_10m,
      weatherCode: current.weather_code,
      label: weatherInfo.label,
      icon: weatherInfo.icon,
      condition: weatherInfo.condition,
      recommendation: weatherInfo.recommendation,
      raw: current
    };
  } catch (error) {
    console.warn('Hava durumu verisi alınamadı:', error.message || error);
    return null;
  }
};

// --- Günün geri kalanı (saatlik tahminden) ---

// Yağmur, kar ya da fırtına sayılan WMO kodları
const WET_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);

const hourOf = (isoLocal) => isoLocal.slice(11, 16); // '2026-10-27T19:00' → '19:00'

/**
 * Şu andan gece yarısına kadarki saatleri özetler (gece geç saatteyse sonraki 6 saat).
 * Kullanıcı öğlen öneri alıp akşam dönecekse, akşamki yağmur/soğuma bu özetle kombine yansır.
 * @returns {null | { fromTime, toTime, rain: { start, end, maxProbability } | null, minTemp, minTempTime, tempDrop, needsLayer, summary }}
 */
export const summarizeRestOfDay = (hourly, current) => {
  if (!hourly || !Array.isArray(hourly.time) || !current?.time) return null;

  const nowHour = current.time.slice(0, 13); // '2026-10-27T13'
  const today = current.time.slice(0, 10);
  const upcoming = hourly.time
    .map((t, i) => ({
      time: t,
      temp: hourly.temperature_2m?.[i],
      prob: hourly.precipitation_probability?.[i] ?? null,
      precip: hourly.precipitation?.[i] ?? 0,
      code: hourly.weather_code?.[i],
    }))
    .filter((h) => h.time.slice(0, 13) > nowHour);

  let window = upcoming.filter((h) => h.time.slice(0, 10) === today);
  if (window.length < 4) window = upcoming.slice(0, 6);
  if (window.length === 0) return null;

  // Yağış ihtimali varsa ona güvenilir (%40+). Hava kodu "çiseleme" deyip ihtimal %2 olabiliyor;
  // bu yüzden kod ve miktar sadece ihtimal bilgisi yoksa kullanılır.
  const isWet = (h) => (h.prob != null ? h.prob >= 40 : h.precip >= 0.3 || WET_CODES.has(h.code));
  const wet = window.filter(isWet);
  const rain = wet.length
    ? {
        start: hourOf(wet[0].time),
        end: hourOf(wet[wet.length - 1].time),
        maxProbability: wet.some((h) => h.prob != null) ? Math.max(...wet.map((h) => h.prob ?? 0)) : null,
      }
    : null;

  const coldest = window.reduce((a, b) => (b.temp < a.temp ? b : a));
  const minTemp = Math.round(coldest.temp);
  const tempDrop = Math.round(current.temperature_2m - coldest.temp);
  const getsCold = tempDrop >= 5 || (minTemp < 14 && current.temperature_2m >= 16);

  const parts = [];
  if (rain) {
    parts.push(`${rain.start}'dan itibaren yağış bekleniyor` + (rain.maxProbability != null ? ` (en yüksek %${rain.maxProbability})` : ''));
  }
  if (getsCold) parts.push(`sıcaklık ${hourOf(coldest.time)} civarı ${minTemp}°C'ye düşüyor`);

  return {
    fromTime: hourOf(window[0].time),
    toTime: hourOf(window[window.length - 1].time),
    // Gece geç saatte pencere ertesi güne taşar; o zaman "günün geri kalanı" değil "önümüzdeki saatler" denmeli
    crossesMidnight: window[window.length - 1].time.slice(0, 10) !== today,
    rain,
    minTemp,
    minTempTime: hourOf(coldest.time),
    tempDrop,
    needsLayer: Boolean(rain) || getsCold,
    summary: parts.length ? parts.join('; ') : null,
  };
};

// --- 7 günlük tahmin (kombin planlama için) ---

const DEFAULT_WEATHER_INFO = {
  label: 'Değişken',
  icon: '🌤️',
  condition: 'mild',
  recommendation: 'Hafif katmanlı giyim uygun.',
};

/**
 * Önümüzdeki günlerin tahmini. Hata olursa sahte veri değil boş dizi döner.
 * @returns {Promise<Array<{ date: 'YYYY-MM-DD', tempMax, tempMin, apparentMax, precipitation, precipitationProbability, windSpeed, weatherCode, label, icon, condition, recommendation }>>}
 */
export const fetchDailyForecast = async (latitude = 41.0082, longitude = 28.9784, days = 7) => {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&forecast_days=${days}&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP Hatası: ${res.status}`);
    }
    const { daily } = await res.json();
    return daily.time.map((date, i) => {
      const info = WMO_CODES[daily.weather_code[i]] || DEFAULT_WEATHER_INFO;
      return {
        date,
        tempMax: Math.round(daily.temperature_2m_max[i]),
        tempMin: Math.round(daily.temperature_2m_min[i]),
        apparentMax: Math.round(daily.apparent_temperature_max[i]),
        precipitation: daily.precipitation_sum[i],
        precipitationProbability: daily.precipitation_probability_max?.[i] ?? null,
        windSpeed: daily.wind_speed_10m_max[i],
        weatherCode: daily.weather_code[i],
        label: info.label,
        icon: info.icon,
        condition: info.condition,
        recommendation: info.recommendation,
      };
    });
  } catch (error) {
    console.warn('Hava tahmini alınamadı:', error.message || error);
    return [];
  }
};

// Bir günün tahminini, kombin motorunun beklediği "anlık hava" biçimine çevirir.
// Gün içi ortalama yerine en yüksek sıcaklık kullanılmaz: gün boyunca giyileceği için
// en düşük ve en yüksek sıcaklığın ortalaması alınır.
export const forecastDayToWeatherData = (day) => {
  if (!day) return null;
  return {
    temperature: Math.round((day.tempMax + day.tempMin) / 2),
    apparentTemperature: day.apparentMax,
    humidity: null,
    precipitation: day.precipitation,
    windSpeed: day.windSpeed,
    weatherCode: day.weatherCode,
    label: `${day.label} (en düşük ${day.tempMin}°C, en yüksek ${day.tempMax}°C)`,
    icon: day.icon,
    condition: day.condition,
    recommendation: day.recommendation,
    date: day.date,
  };
};

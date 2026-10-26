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
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=auto`;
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
    console.error('Hava durumu verisi alınamadı:', error);
    // İnternet veya GPS yoksa güvenli varsayılan veri (18°C Ilık)
    return {
      temperature: 19,
      apparentTemperature: 18,
      humidity: 55,
      precipitation: 0,
      windSpeed: 10,
      weatherCode: 1,
      label: 'Parçalı Bulutlu',
      icon: '⛅',
      condition: 'mild',
      recommendation: 'Ilık bir hava, gömlek veya ince kazak tercih edebilirsin.'
    };
  }
};

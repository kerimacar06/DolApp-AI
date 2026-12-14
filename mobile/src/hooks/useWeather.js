import { useInitialLoad } from '../hooks/useInitialLoad';
import { useState } from 'react';
import * as Location from 'expo-location';
import { fetchWeatherData } from '../services/weather';

export function useWeather() {
  const [weather, setWeather] = useState(null);
  const [loadingWeather, setLoadingWeather] = useState(true);

  const loadWeather = async () => {
    setLoadingWeather(true);
    try {
      let lat = 41.0082;
      let lon = 28.9784;
      let cityName = 'İstanbul (varsayılan)';

      // Konum alınamazsa (kapalı, izin yok, zaman aşımı) varsayılan konumla devam et
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') {
          let timer;
          const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Konum zaman aşımı (5s)')), 5000);
          });
          try {
            const loc =
              (await Location.getLastKnownPositionAsync()) ||
              (await Promise.race([
                Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
                timeoutPromise,
              ]));
            if (loc) {
              lat = loc.coords.latitude;
              lon = loc.coords.longitude;
              cityName = 'Konumun';
              try {
                const geoRes = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon });
                if (Array.isArray(geoRes) && geoRes.length > 0) {
                  const geo = geoRes[0];
                  const name = geo.city || geo.subregion || geo.region;
                  if (name) cityName = name;
                }
              } catch {
                // Ters coğrafi kodlama hata verirse sessizce atla
              }
            }
          } finally {
            if (timer) clearTimeout(timer);
          }
        }
      } catch (locErr) {
        console.warn('Konum alınamadı, varsayılan konum kullanılıyor:', locErr.message || locErr);
      }
      const data = await fetchWeatherData(lat, lon);
      if (data) {
        setWeather({ ...data, city: cityName, latitude: lat, longitude: lon });
      } else {
        setWeather(null);
      }
    } catch (err) {
      console.warn('Konum veya hava durumu hatası:', err);
      setWeather(null);
    } finally {
      setLoadingWeather(false);
    }
  };

  useInitialLoad(loadWeather);

  return {
    weather,
    loadingWeather,
    loadWeather,
  };
}

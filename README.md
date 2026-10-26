# DolApp AI: Akıllı Gardırop & AR Sanal Kabin Uygulaması

DolApp AI, hava durumu verilerini ve gardırobunuzdaki kıyafetlerin renk teorisine dayalı uyumunu analiz ederek günlük kombin önerileri sunan yapay zeka destekli mobil uygulamadır.

---

## 📁 Proje Dosya Yapısı

```
DolApp AI/
├── mvp.md                  # 5 Adımlı MVP Yol Haritası & Mimari
├── supabase_schema.sql     # Supabase Veritabanı ve Storage kurulum SQL scripti
└── mobile/                 # React Native (Expo) Mobil Uygulaması
    ├── App.js              # Ana Arayüz (Günün Kombini, Gardırobum, Kıyafet Ekle)
    ├── .env                # API ve Supabase anahtarları
    ├── .env.example        # Örnek ortam değişkenleri şablonu
    └── src/
        └── services/
            ├── supabase.js # Veritabanı ve kıyafet fotoğraf deposu
            ├── weather.js  # Open-Meteo canlı hava durumu servisi (Ücretsiz)
            ├── removeBg.js # remove.bg API + Hugging Face RMBG ücretsiz fallback
            └── gemini.js   # Gemini 2.5 Flash ile kıyafet analiz & renkli kombin motoru
```

---

## ⚡ 1. Adım: Supabase Kurulumu (2 Dakika)

1. [Supabase](https://supabase.com) hesabınıza giriş yapıp yeni bir proje oluşturun.
2. Sol menüden **SQL Editor** bölümüne gelin.
3. Proje ana dizinindeki [`supabase_schema.sql`](./supabase_schema.sql) dosyasının tüm içeriğini yapıştırıp **Run** butonuna basın.
   * Bu işlem `clothes` (kıyafetler), `outfits` (kombinler) tablolarını ve `wardrobe` isimli fotoğraf havuzunu otomatik oluşturur.
4. Supabase'de sol alttaki **Project Settings -> API** bölümünden:
   * **Project URL**
   * **anon public key**
   bilgilerini kopyalayın.

---

## 🔑 2. Adım: API Anahtarlarını Girme

[`mobile/.env`](./mobile/.env) dosyasını açıp bilgileri yapıştırın:

```env
EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJh...
EXPO_PUBLIC_GEMINI_API_KEY=AIza...
EXPO_PUBLIC_REMOVE_BG_API_KEY=your-remove-bg-key
```

> **Not:** API anahtarlarını henüz girmeseniz bile uygulama **Demo Modu**nda açılır; Open-Meteo ile gerçek canlı hava durumunu çeker ve kural tabanlı motorla çalışmaya devam eder.

---

## 📱 3. Adım: Uygulamayı Telefonda Çalıştırma

1. Terminalde `mobile` klasörüne geçin:
   ```bash
   cd mobile
   ```
2. Expo sunucusunu başlatın:
   ```bash
   npx expo start
   ```
3. Telefonunuza **Expo Go** (App Store / Google Play) uygulamasını indirin.
4. Ekranda çıkan **QR kodu** telefonunuzun kamerasıyla (iOS) veya Expo Go içinden (Android) okutarak uygulamayı anında telefonunuzda canlı deneyimleyin!

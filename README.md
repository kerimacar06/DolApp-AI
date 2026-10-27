# DolApp AI: Akıllı Gardırop & AR Sanal Kabin Uygulaması

DolApp AI, hava durumu verilerini ve gardırobunuzdaki kıyafetlerin renk teorisine dayalı uyumunu analiz ederek günlük kombin önerileri sunan yapay zeka destekli mobil uygulamadır.

---

## 📁 Proje Dosya Yapısı

```
DolApp AI/
├── mvp.md                       # 5 Adımlı MVP Yol Haritası & Mimari
├── supabase_schema.sql          # Supabase veritabanı + depolama kurulumu (tek dosya, güncel)
├── supabase_migration_00*.sql   # Eski kurulumları güncellemek için (yeni kurulumda gerekmez)
├── TASKS.md                     # Claude ↔ Gemini görev, inceleme ve tartışma kaydı
├── RAPOR_*.md                   # Claude ve Gemini'nin proje inceleme raporları
└── mobile/                      # React Native (Expo SDK 58) Mobil Uygulaması
    ├── App.js                   # Ana arayüz (Günün Kombini, Gardırobum, Kıyafet Ekle)
    ├── .env                     # API ve Supabase anahtarları (git'e gönderilmez)
    ├── .env.example             # Örnek ortam değişkenleri şablonu
    └── src/
        ├── screens/
        │   └── HistoryScreen.js # Geçmiş: giyilen ve favori kombinler
        └── services/
            ├── supabase.js      # Veritabanı, depolama, kombin ve geçmiş servisleri
            ├── weather.js       # Open-Meteo canlı hava durumu (ücretsiz)
            ├── removeBg.js      # Arka plan silme (Hugging Face BRIA RMBG, ücretsiz)
            ├── imageUtils.js    # Listeler için küçük önizleme üretimi
            └── gemini.js        # Gemini ile kıyafet analizi ve kişiselleştirilmiş kombin motoru
```

---

## ⚡ 1. Adım: Supabase Kurulumu (2 Dakika)

1. [Supabase](https://supabase.com) hesabınıza giriş yapıp yeni bir proje oluşturun.
2. Sol menüden **SQL Editor** bölümüne gelin.
3. Proje ana dizinindeki [`supabase_schema.sql`](./supabase_schema.sql) dosyasının tüm içeriğini yapıştırıp **Run** butonuna basın.
   * Bu işlem `clothes` (kıyafetler), `outfits` (kombinler), `outfit_wears` (giyim geçmişi) tablolarını ve `wardrobe` isimli fotoğraf havuzunu oluşturur.
   * Dosya birden fazla kez çalıştırılabilir. Daha önce eski şemayla kurulmuş bir proje için de aynı dosyayı çalıştırmak yeterlidir; eksik tablo ve alanları ekler.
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
EXPO_PUBLIC_GEMINI_API_KEY=...
```

> Gemini anahtarı: https://aistudio.google.com/app/apikey (ücretsiz katman model başına günde ~20 istek). Arka plan silme için anahtar gerekmez.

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

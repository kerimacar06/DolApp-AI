# DolApp AI - MVP Yol Haritası & Teknik Mimari

Bu belge, DolApp AI projesinin ilk Minimum Viable Product (MVP) geliştirme aşamalarını, mimarisini ve ücretsiz teknoloji yığınını tanımlar.

---

## 🎯 MVP Hedefi
Kullanıcının gardırobundaki kıyafetleri dijital ortama aktarmak (arka planı temizlenmiş şekilde), anlık konumdaki hava durumu verisini almak ve kıyafetlerin renk uyumu ile günün hava koşullarına göre **Gemini AI** destekli akıllı kombin önerileri üretmek.

---

## 🛠️ Ücretsiz Teknoloji Yığını (100% Free Tier)

| Alan | Kullanılan Teknoloji / Servis | Maliyet & Kullanım Şekli |
| :--- | :--- | :--- |
| **Mobil Uygulama** | React Native (Expo) | Ücretsiz / Açık kaynak |
| **Veritabanı & Auth** | Supabase (PostgreSQL) | Ücretsiz Plan (500MB DB, 50k MAU) |
| **Fotoğraf Depolama** | Supabase Storage (`wardrobe` bucket) | Ücretsiz Plan (1GB Depolama) |
| **İklim & Hava Durumu** | Open-Meteo API | Tamamen ücretsiz, API anahtarı gerektirmez |
| **Kıyafet Analizi & Kombin** | Google Gemini 2.5 Flash API | Google AI Studio Free Tier (ücretsiz) |
| **Arka Plan Temizleme** | remove.bg API (+ Ücretsiz Fallback: Hugging Face RMBG) | remove.bg Ücretsiz 50 çağrı/ay + sınırsız HF RMBG API |

---

## 🚀 5 Adımlı MVP Yol Haritası

### 1. Adım: Proje İskeleti ve Supabase Kurulumu
- Expo projesinin başlatılması (`mobile/`).
- Gerekli bağımlılıkların yüklenmesi:
  - `@supabase/supabase-js`
  - `expo-image-picker`, `expo-location`
  - `lucide-react-native` veya `@expo/vector-icons`
- Supabase SQL şemasının (`supabase_schema.sql`) hazırlanması:
  - `clothes` tablosu (kıyafet bilgileri, renkler, kategoriler, mevsimler, storage URL'leri)
  - `outfits` tablosu (oluşturulan ve beğenilen kombinler)
  - `wardrobe` storage bucket ve RLS (erişim) kuralları.

### 2. Adım: Kıyafet Yükleme & Arka Plan Silme (`remove.bg` & Fallback)
- Telefonda kamera veya galeriden kıyafet fotoğrafı seçme arayüzü.
- `remove.bg` API çağrısı ile arka planın otomatik silinmesi.
- Yedek plan: `remove.bg` ücretsiz 50 sınırına takılmamak için Hugging Face Space üzerinden çalışan ücretsiz açık kaynak `BRIA-RMBG / rembg` fallback desteği.
- Şeffaf PNG görselin Supabase Storage (`wardrobe` klasörü) içerisine yüklenmesi.

### 3. Adım: Gemini AI ile Otomatik Kıyafet Analizi & Etiketleme
- Şeffaf kıyafet görselinin Gemini 2.5 Flash modeline gönderilmesi.
- Yapay zekanın şu JSON çıktısını vermesi:
  ```json
  {
    "category": "top | bottom | outerwear | shoes | accessory",
    "subcategory": "T-shirt, Kazak, Kot Pantolon, Mont vb.",
    "primary_color": "Lacivert",
    "color_hex": "#1B2A4A",
    "secondary_color": "Beyaz",
    "season": "winter | summer | autumn | spring | all_season",
    "style": "casual | formal | sporty"
  }
  ```
- Kullanıcının etiketleri onaylayıp veya düzenleyip Supabase veritabanına kaydetmesi.

### 4. Adım: Gardırop Ekranı (Kıyafet Yönetimi)
- Supabase'deki kıyafetlerin kategori sekmelerine (Tümü, Üst Giyim, Alt Giyim, Dış Giyim, Ayakkabı) göre filtrelenmesi.
- Kıyafetlerin şeffaf arka planla kartlar halinde listelenmesi.
- Kıyafet detayını görme ve silme özelliği.

### 5. Adım: Canlı Hava Durumu & Renk Duyarlı Kombin Motoru
- `expo-location` ile cihazın koordinatlarının alınması.
- `Open-Meteo API` üzerinden anlık sıcaklık (°C), yağış ihtimali ve hava durumunun çekilip ekranda gösterilmesi.
- Gardıroptaki kıyafet listesi + güncel hava durumu verisinin Gemini AI'ya gönderilmesi.
- Gemini'nin **renk teorisi kurallarına** (tamamlayıcı, kontrast, monokromatik) ve **iklim koşullarına** göre en uygun kombin parçalarını seçmesi.
- Önerilen kombinin ekranda görsel olarak sergilenmesi ve *"Neden bu kombin seçildi?"* stil ve hava durumu açıklamasının sunulması.

# DolApp AI — Kapsamlı Proje İnceleme Raporu (Gemini)

**Tarih:** 26 Ekim 2026  
**Hazırlayan:** Gemini (Yapay Zeka Eş-Geliştirici)  
**Kapsam:** Mobil uygulama (`mobile/App.js`, `src/`), veritabanı şeması ve migrasyonlar, servis mimarisi, paket ve yapılandırma dosyaları.

---

## Yönetici Özeti

DolApp AI; React Native (Expo SDK 58), Supabase (PostgreSQL & Storage), Gemini AI ve Open-Meteo servislerini birleştiren modern, iklim ve renk duyarlı başarılı bir MVP'dir. Geliştirme sürecinde arka plan temizleme (remove.bg + Hugging Face Gradio 5 SSE fallback), Gemini kademeli model desteği (flash + flash-lite), görsel önizleme sıkıştırması (512px WEBP/PNG thumbnail) ve giyim geçmişi senkronizasyonu gibi kritik sorunlar çözülmüştür. 

Uygulamanın bir sonraki olgunluk seviyesine (Beta ve Üretim) taşınabilmesi amacıyla tespit edilen hatalar, mimari iyileştirme alanları ve eksik ürün özellikleri aşağıda önem derecelerine göre sınıflandırılarak sunulmuştur.

---

## 1. Hatalar ve Güvenlik / Veri Riskleri

### 1.1. Supabase RLS Politikalarının Herkese Açık Olması
- **Neden:** `supabase_schema.sql` ve `supabase_migration_001_kombin_gecmisi.sql` dosyalarında Row Level Security (RLS) etkinleştirilmiş ancak tüm kurallar `USING (true)` ve `WITH CHECK (true)` olarak tanımlanmıştır. İstemci uygulamasındaki anonim anahtara (`anon_key`) sahip herhangi biri tüm kıyafet ve kombin veritabanını silebilir veya başka kullanıcıların gardırobunu görüntüleyebilir.
- **Öneri:** Supabase Auth (E-posta / Google ile giriş) sisteme dahil edilmeli, tablolardaki `user_id` alanı zorunlu tutulmalı ve RLS politikaları `auth.uid() = user_id` şartıyla kullanıcı bazlı sınırlandırılmalıdır.
- **Önem Derecesi:** **Yüksek**

### 1.2. Kıyafet Silindiğinde Supabase Depolama Dosyalarının Kalması (Depolama Sızıntısı)
- **Neden:** `mobile/src/services/supabase.js` içerisindeki `deleteCloth` fonksiyonu sadece `clothes` tablosundaki satırı silmektedir. Kıyafete ait `wardrobe` depolama havuzundaki ana görsel, küçük resim (`thumb`) ve orijinal fotoğraf dosyaları silinmemektedir.
- **Öneri:** Kıyafet veritabanından silinmeden önce ilişkili dosya yolları ayrıştırılarak `supabase.storage.from('wardrobe').remove([paths])` çağrısıyla depolama havuzundan da temizlenmeli veya PostgreSQL tarafında bir Storage temizleme tetikleyicisi/Edge Function tanımlanmalıdır.
- **Önem Derecesi:** **Yüksek**

### 1.3. İlişkisel Veri Bütünlüğü Eksikliği (Kıyafet Silindiğinde Kombinlerin Bozulması)
- **Neden:** `outfits` tablosunda kıyafet referansları `item_ids UUID[]` şeklinde ham bir dizi olarak tutulmaktadır; tablolar arasında yabancı anahtar (foreign key) kısıtı yoktur. Gardıroptan bir kıyafet silindiğinde, o kıyafeti içeren geçmiş ve favori kombinlerde ilgili ID ölü bir referans olarak kalmakta ve arayüzde eksik parçalı kombinler oluşmaktadır.
- **Öneri:** Ya `outfits` ile `clothes` arasında `ON DELETE CASCADE` destekleyen bir ara ilişki tablosu (`outfit_items`) kurulmalı ya da kıyafetler fiziksel olarak silinmek yerine `is_deleted = true` veya `is_archived = true` bayrağıyla arşivlenmelidir (soft-delete).
- **Önem Derecesi:** **Orta**

### 1.4. Geçici Önbellek Dosyalarının Silinmemesi (Cihaz Hafızası Şişmesi)
- **Neden:** `mobile/src/services/removeBg.js` (`nobg_*.png`) ve `mobile/src/services/imageUtils.js` (`thumb_input_*.png`) fonksiyonları telefonun önbellek dizinine (`FileSystem.cacheDirectory`) yerel dosyalar üretmektedir ancak işlem tamamlandıktan sonra bu dosyalar silinmemektedir. Kullanıcı onlarca kıyafet ekledikçe uygulamanın cihazda kapladığı alan kontrolsüzce büyür.
- **Öneri:** İlgili fonksiyonların `finally` bloklarında geçici dosyalar `FileSystem.deleteAsync(uri, { idempotent: true })` çağrısıyla anında temizlenmelidir.
- **Önem Derecesi:** **Orta**

---

## 2. Geliştirilebilecek Yerler (Mimari, Performans ve Kod Kalitesi)

### 2.1. Monolitik `App.js` Yapısı (Tek Dosyada 2100+ Satır)
- **Neden:** Uygulamanın neredeyse tüm kullanıcı arayüzü, form durumları, modal pencereleri (`ItemPickerModal`), sekme geçişleri ve hava durumu/kombin mantığı tek bir `App.js` dosyası içerisinde yer almaktadır. Bu durum kodun okunabilirliğini, bakımını, birim testlerinin yazılmasını zorlaştırmakta ve geliştirme sırasında yan etki riskini artırmaktadır.
- **Öneri:** Bileşenler modüler hale getirilmelidir: Ekranlar (`WardrobeScreen`, `OutfitScreen`), bileşenler (`ItemPickerModal`, `GarmentFormModal`), iş mantığı ise özel React kancalarına (`useWardrobe`, `useWeather`, `useOutfitEngine`) ayrıştırılmalıdır.
- **Önem Derecesi:** **Yüksek**

### 2.2. Yerel Önbellekleme ve Çevrimdışı (Offline-First) Desteği
- **Neden:** Uygulama her açıldığında ve sekmeler arası geçişte gardırop verisi her seferinde doğrudan Supabase'den çekilmektedir. İnternetin olmadığı veya zayıf olduğu ortamlarda (asansör, mağaza kabini, metro) gardırop listelenememekte ve kullanıcı uygulamayı kullanamamaktadır.
- **Öneri:** React Query (TanStack Query) veya yerel bir depolama katmanı (AsyncStorage / SQLite) entegre edilerek gardırop cihazda önbelleğe alınmalı; veriler çevrimdışı görüntülenebilmeli ve değişiklikler internet geldiğinde senkronize edilmelidir.
- **Önem Derecesi:** **Orta**

### 2.3. API Anahtarlarının İstemci Kodunda Yer Alması (Güvenlik Riskine Açık Mimari)
- **Neden:** `EXPO_PUBLIC_GEMINI_API_KEY` ve `EXPO_PUBLIC_REMOVE_BG_API_KEY` değişkenleri derleme anında doğrudan istemci JavaScript paketine gömülür. Kötü niyetli bir kullanıcı uygulamayı tersine mühendislikle inceleyerek bu anahtarları çıkartabilir ve API kotalarını tüketebilir.
- **Öneri:** Üretim aşamasında Gemini ve görsel işleme istekleri basit bir Supabase Edge Function (sunucusuz arka yüz) arkasına taşınmalı, API anahtarları yalnızca sunucu ortamında saklanmalıdır.
- **Önem Derecesi:** **Orta**

### 2.4. Şeffaf Görsellerin Veri Boyutu ve Yükleme Performansı
- **Neden:** Arka planı silinen kıyafet görselleri Supabase'e tam çözünürlüklü PNG formatında yüklenmektedir. PNG kayıpsız bir format olduğundan dosya boyutları 1.5–3 MB arasında değişebilmektedir. Liste ekranında thumbnail kullanılsa da kombin detayında ve form ekranında yüksek veri tüketimi yaşanmaktadır.
- **Öneri:** Ana görsel yüklenmeden önce `expo-image-manipulator` ile en uzun kenarı maksimum 1024px olacak şekilde ölçeklenmeli ve sıkıştırılmalıdır; böylece görsel kalitesi kaybolmadan dosya boyutları %60–70 oranında azaltılabilir.
- **Önem Derecesi:** **Düşük**

---

## 3. Eksik Özellikler & "Olsa İyi Olur" (Kullanıcı Deneyimi ve Ürün Gelişimi)

### 3.1. Kayıtlı Kıyafeti Düzenleme (Edit Garment) Özelliği
- **Neden:** Kullanıcı bir kıyafeti gardıroba kaydettikten sonra rengini, kategorisini, alt türünü veya mevsimini değiştirememektedir; yapılan bir yazım hatasını düzeltmenin tek yolu kıyafeti silip baştan fotoğraf çekmektir. AI analizinin rengi veya türü ufak bir yanılmayla tahmin ettiği durumlarda bu durum kullanıcıyı çok yormaktadır.
- **Öneri:** Gardırop kartına veya detay modalına bir "Düzenle" düğmesi eklenmeli; form mevcut kıyafet bilgileriyle açılarak `updateCloth` servisi üzerinden güncellenebilmelidir.
- **Önem Derecesi:** **Yüksek**

### 3.2. "Çamaşırda / Kirli" Durum Yönetimi (Laundry Status)
- **Neden:** Kullanıcı bir kombini "Bugün Giydim" olarak işaretlediğinde kıyafetler doğal olarak kirlenir; ancak gardıropta hâlâ hazır ve temiz görünürler. Ertesi gün AI motoru aynı pantolonu veya gömleği tekrar önerebilmektedir.
- **Öneri:** Kıyafet tablosuna `is_in_laundry` (çamaşırda/kirli) alanı eklenmeli; giyilen kıyafetler isteğe bağlı olarak tek tuşla çamaşıra atılabilmeli ve kullanıcı "Yıkandı / Dolaba Koy" diyene kadar kombin öneri motorundan geçici olarak hariç tutulmalıdır.
- **Önem Derecesi:** **Yüksek**

### 3.3. Gardırop İçi Arama ve Gelişmiş Filtreleme
- **Neden:** Mevcut gardırop sekmesinde sadece temel kategori şeridi (Tümü, Üst, Alt, vb.) bulunmaktadır. Gardıroptaki kıyafet sayısı 30-40 parçayı aştığında kullanıcının belirli bir kıyafeti (örneğin "siyah boğazlı kazak" veya "keten gömlek") bulması zorlaşmaktadır.
- **Öneri:** Arama çubuğu (metinle arama), mevsime göre filtreleme (`Yazlık`, `Kışlık`), tarza göre filtreleme (`Spor`, `Klasik`) ve favori parçalara göre süzme seçenekleri eklenmelidir.
- **Önem Derecesi:** **Orta**

### 3.4. Gelecek Tarihli Kombin Planlama (Kombin Takvimi)
- **Neden:** Geçmiş sekmesi sadece geçmişte giyilenleri listelemektedir; kullanıcı yarınki önemli bir toplantı, hafta sonu daveti veya bir seyahat için önceden kombin planlayamamaktadır.
- **Öneri:** Gelecek günleri de kapsayan bir takvim görünümü sunulmalı; kullanıcı ileri bir tarihe hava durumu tahminini de görerek kombin atayabilmeli veya "Seyahat Bavulu / Kapsül Gardırop" listesi oluşturabilmelidir.
- **Önem Derecesi:** **Orta**

### 3.5. Gardırop Analitiği ve Giyim İstatistikleri (Cost-per-Wear / Insights)
- **Neden:** Dijital gardırop uygulamalarının en büyük katma değerlerinden biri kullanıcının giyim alışkanlıklarını fark etmesini sağlamaktır. Kullanıcı şu an hangi kıyafetlerini hiç giymediğini veya en çok hangi rengi giydiğini görememektedir.
- **Öneri:** "Gardırobunun %35'ini son 1 aydır hiç giymedin", "En çok tercih ettiğin renk: Lacivert", "En çok giyilen parça: Mavi Jean (14 kez)" gibi görsel grafik ve istatistik kartları eklenerek kullanıcı etkileşimi artırılmalıdır.
- **Önem Derecesi:** **Düşük**

### 3.6. Galeriden Çoklu Fotoğraf Seçimi (Batch Upload)
- **Neden:** Uygulamaya ilk kez başlayan bir kullanıcının gardırobundaki 20–30 kıyafeti tek tek fotoğraflayıp her birinin arka plan temizliğini ve AI analizini beklemesi onboarding (ilk alışma) sürecinde yüksek terk etme oranına yol açabilir.
- **Öneri:** Galeriden aynı anda birden fazla fotoğraf seçilebilmeli ve arka planda çalışan bir yükleme kuyruğu ile fotoğraflar sırayla işlenip gardıroba topluca eklenebilmelidir.
- **Önem Derecesi:** **Düşük**

---

## Sonuç ve Değerlendirme

DolApp AI, temel hedefleri (iklim duyarlılığı, arka plan temizleme, Gemini tabanlı stilist motoru ve giyim geçmişi) eksiksiz çalışan güçlü ve tutarlı bir altyapıya sahiptir. Yukarıda sıralanan 14 madde içerisinde özellikle:
1. **Güvenlik (RLS & Auth)**
2. **Kayıtlı kıyafeti düzenleme**
3. **Çamaşırda/kirli durumu**
4. **App.js'in modülerleştirilmesi**

maddeleri uygulamanın ticari ve akademik bir başarıya ulaşması için en öncelikli adımlar olarak öne çıkmaktadır.

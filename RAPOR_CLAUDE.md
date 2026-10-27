# DolApp AI — Claude'un İnceleme Raporu

**Tarih:** 26 Ekim 2026 · **Kapsam:** `mobile/` (App.js, ekranlar, servisler), SQL dosyaları · **Kod değiştirilmedi.**
Gemini'nin raporundan (`RAPOR_GEMINI.md`) bağımsız yazıldı.

Önem: 🔴 Yüksek · 🟠 Orta · 🟢 Düşük

---

## 1. Hatalar ve riskler

| # | Önem | Sorun | Neden önemli | Öneri |
|---|---|---|---|---|
| 1 | 🔴 | **Veritabanı herkese açık** | RLS kuralları `USING (true)`: uygulamayı açan herkes anon anahtarla **tüm** kıyafetleri, kombinleri okuyabilir, silebilir, depoya dosya yükleyebilir. | Supabase Auth ile giriş + `user_id = auth.uid()` kuralları. Profil aşamasıyla birlikte yapılabilir. |
| 2 | 🔴 | **API anahtarları uygulama paketinin içinde** | `EXPO_PUBLIC_*` değişkenleri pakete gömülür; Gemini anahtarı APK'dan çıkarılıp kotan tüketilebilir. | Gemini çağrılarını bir Supabase Edge Function'a taşı; uygulama sadece kendi sunucunu çağırsın. |
| 3 | 🟠 | **Hava durumu servisi çökünce sahte veri gösteriliyor** | `weather.js` hata olursa sabit "19°C, Parçalı Bulutlu" döndürüyor. Kullanıcı bunu gerçek sanıyor, AI da bu sahte havaya göre kombin seçiyor. | Hata durumunda "Hava durumu alınamadı" de; kombin isteminde "hava bilinmiyor" yaz. |
| 4 | 🟠 | **Arka plan silinemezse kullanıcıya söylenmiyor** | Hugging Face başarısız olursa orijinal fotoğraf sessizce kullanılıyor; ekranda yine "Temizlenmiş Önizleme" yazıyor. | Başarısız olursa bunu göster: "Arka plan silinemedi, orijinal fotoğraf kullanılacak." |
| 5 | 🟠 | **AI'ın cevabı doğrulanmıyor** | Kıyafet analizinde gelen JSON kontrol edilmeden forma basılıyor. AI listede olmayan bir kategori (ör. "dress") dönerse kayıt veritabanı kuralına takılıp hata verir; geçersiz renk kodu da gösterimi bozar. | Gelen alanları izinli değerlerle karşılaştır; geçersizse varsayılana çek. Gemini'nin `responseMimeType: 'application/json'` özelliğiyle düz JSON iste. |
| 6 | 🟠 | **Kıyafet silinince dosyaları depoda kalıyor** | `deleteCloth` sadece veritabanı satırını siliyor; tam kalite, önizleme ve orijinal görsel (3 dosya) depoda sahipsiz kalıyor, alan dolduruyor. | Silerken üç dosyayı da depodan sil. |
| 7 | 🟠 | **`supabase_schema.sql` güncel değil** | Migration 001 ve 002'deki tablolar/alanlar ana şema dosyasında yok. Projeyi sıfırdan kuran biri (ör. hocan) eksik veritabanıyla karşılaşır. | Migration'ları şemaya işle ya da README'ye "sırayla şu 3 dosyayı çalıştırın" yaz. |
| 8 | 🟢 | **Ücretsiz AI kotası hızlı bitiyor** | Uygulama her açılışta otomatik yeni kombin istiyor; günlük 20 istek birkaç açılışta biter. | Günün kombinini bir kez üretip sakla; sadece "Yeniden Öner" yeni istek atsın. |
| 9 | 🟢 | **Dış servislere bağımlılık** | Arka plan silme ücretsiz bir Hugging Face demosuna dayanıyor (her an kapanabilir); remove.bg 1 Aralık'ta kapanıyor, o kod ölü kalacak. | Kendi sunucu fonksiyonuna ya da telefonda çalışan bir modele geçişi planla; remove.bg kodunu kaldır. |

## 2. Geliştirilebilecek yerler

| # | Önem | Konu | Öneri |
|---|---|---|---|
| 10 | 🟠 | **Kaydedilen kıyafet düzenlenemiyor** | AI yanlış kategori/renk verdiyse tek yol silip baştan eklemek. Gardırop kartına "Düzenle" ekle. |
| 11 | 🟠 | **Mevsim ve tarz elle girilemiyor** | Formda sadece tür, kategori, renk var; AI çalışmazsa mevsim ve tarz hep varsayılan kalıyor (bunlar kombin seçiminde kullanılıyor). Forma iki seçim ekle. |
| 12 | 🟠 | **`App.js` 2100 satır** | Bütün ekranlar ve 30'a yakın durum tek dosyada; hata ayıklamak ve sunumda anlatmak zor. Ekranları `screens/` altına ayır (Günün Kombini, Gardırop, Kıyafet Ekle). |
| 13 | 🟢 | **Listeyi yenileme yok** | Gardırop sadece uygulama açılırken yükleniyor. Aşağı çekip yenileme (pull-to-refresh) ekle. |
| 14 | 🟢 | **Otomatik test yok** | Bugün yaptığımız Node testleri projede değil. En azından servis fonksiyonları için birkaç test dosyası eklemek "nasıl doğruladınız?" sorusuna cevap olur. |

## 3. Olsa iyi olur

| # | Fikir | Neden |
|---|---|---|
| 15 | **Profil / ilk açılış ekranı** (cinsiyet, boy, kilo, ölçüler) | Saçma kombinleri azaltır; 3D aşamasının da temeli. *(Kullanıcı sonraya bıraktı.)* |
| 16 | **Kombine aksesuar önerisi** | AI şu an aksesuar seçmiyor; kurallara "uygunsa 1–2 aksesuar ekle" eklenebilir. |
| 17 | **Gardırop istatistikleri** | "En çok giydiğin parça", "30 gündür giymediklerin": giyim geçmişi verisi zaten var. |
| 18 | **Hava durumu kartında şehir adı** | Kullanıcı hangi konumun havasını gördüğünü bilmiyor (konum alınamazsa İstanbul). |

---

### Öncelik önerim
1. **Hemen (küçük işler, büyük etki):** 3, 4, 5, 6, 7
2. **Sunumdan önce:** 10, 11, 8, 12
3. **Profil/3D aşamasıyla birlikte:** 1, 2, 15

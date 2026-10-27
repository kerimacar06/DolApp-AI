# DolApp AI — Gelişim Raporu (Claude'un taslağı)

*Gemini'nin taslağından bağımsız yazıldı. Sadece kodda gerçekten var olan özellikler anlatılmıştır.*

---

## 1. Özet: Neredeyiz?

İlk raporda DolApp AI dört modül olarak tanımlanmıştı. Bugünkü durum:

| Modül (ilk rapor) | Durum | Not |
|---|---|---|
| 1. Dijital Gardırop | ✅ Çalışıyor | Arka plan silme, AI etiketleme, düzenleme, arama, toplu yükleme |
| 2. İklim ve Renk Duyarlı Kombin Motoru | ✅ Çalışıyor ve genişletildi | Anlık hava + **günün geri kalanı** + 7 günlük tahmin, kişiselleştirme |
| 3. 3B Animasyonlu Kullanıcı Avatarı | ⏳ Sonraki aşama | Tam kaliteli kıyafet görselleri bu aşama için saklanıyor |
| 4. Çift Modlu Sanal Kabin (AR + HD VTON) | ⏳ Sonraki aşama | — |

Uygulama Expo (React Native) ile yazılmış bir mobil uygulamadır; telefonda Expo Go ile çalışır. Verileri Supabase'de (PostgreSQL + dosya deposu) tutar. Kod ~7.000 satır, 24 dosya; servis katmanı için 43 otomatik test vardır.

---

## 2. Uygulamada neler var? (Örneklerle)

Uygulamanın alt menüsünde dört sekme var: **Günün Kombini**, **Gardırobum**, **Kıyafet Ekle**, **Geçmiş**.

### 2.1 Kıyafet Ekle

**Fotoğraf alma.** Kıyafet iki yoldan eklenir: **📷 Fotoğraf Çek** (kamera) ya da **🖼️ Galeriden Seç**. Kırpma ekranı yoktur; fotoğraf tam haliyle işlenir (uzun pantolonların paçası kesilmesin diye bilinçli olarak kaldırıldı).

**Arka planı otomatik silme.** Fotoğraf seçilir seçilmez yapay zeka arka planı temizler (BRIA RMBG-1.4 modeli, Hugging Face üzerinden, ücretsiz; ~8–12 saniye).
> *Örnek:* Halı üzerinde çekilmiş bir kazak fotoğrafından halı silinir, sadece kazak şeffaf zeminde kalır. Ahşap duvar, parke ya da açık hava arka planları da test edildi (24 kıyafette 24/24 başarılı).
> *Sınır:* Kıyafet bir mankenin ya da kişinin üzerindeyse manken/kişi de "nesne" sayılıp görselde kalabilir.
> *Başarısız olursa:* Uygulama bunu gizlemez; önizlemede turuncu "**Arka plan silinemedi — orijinal fotoğraf kullanılacak**" yazar.

**Yapay zeka ile otomatik etiketleme.** Temizlenen görsel Google Gemini'ye gönderilir; Gemini kıyafetin **kategorisini** (üst, alt, dış giyim, ayakkabı, aksesuar), **türünü** ("Kapüşonlu Sweatshirt", "Kovboy Çizmesi"), **ana rengini** (Türkçe adı + renk kodu), **mevsimini** ve **tarzını** (günlük, şık, spor) belirler.
> *Örnek:* Mor örgü bir atkı fotoğrafı → "Aksesuar / Boyunluk / Mor #6B267A / Kış / Günlük".
> *Güvenlik:* AI'ın cevabı kontrol edilir. Listede olmayan bir kategori dönerse ya da AI'a ulaşılamazsa sahte etiket uydurulmaz; "**AI Analizi Yapılamadı — bilgileri elle girebilirsin**" uyarısı çıkar.

**Etiketleri gözden geçirme.** AI'ın doldurduğu form kaydetmeden önce değiştirilebilir: tür, kategori, renk adı, renk kodu (yanında renk örneği), **mevsim** ve **tarz**.

**Kayıt — üç dosya.** Her kıyafet için üç görsel saklanır:
1. Arka planı silinmiş **tam kalite** görsel (ileride 3B avatar/sanal deneme için),
2. Listelerde gösterilen **512 piksel önizleme** (hız için; 25 kıyafette toplam boyut 52 MB → 0,87 MB),
3. Kullanıcının çektiği **asıl fotoğraf**.

**Toplu ekleme.** "**⚡ Toplu Fotoğraf Ekle (Maks. 10 adet)**" ile galeriden aynı anda 10 fotoğraf seçilebilir.
> *Örnek:* 7 fotoğraf seçilir → uygulama "7 fotoğraf işlenecek. Her biri bir AI isteği kullanır" diye onay ister → fotoğraflar **sırayla** işlenir (arka plan → AI → yükleme), her satırda durum görünür ("Arka plan siliniyor", "AI inceliyor", "Kaydedildi"). Kaydedilen her kıyafet anında gardıroba düşer. Sonunda özet: "5 kaydedildi · 1 elle düzenlenmeli · 1 başarısız". İşlem **Durdur** ile kesilebilir; başka sekmeye geçilse de devam eder (alt menüde "3/7" göstergesi).

### 2.2 Gardırobum

- **Kategori şeridi:** Tümü / Üst / Alt / Dış Giyim / Ayakkabı / Aksesuar.
- **Arama:** "lacivert" yazınca lacivert her şey, "kazak" yazınca bütün kazaklar listelenir (Türkçe İ/ı harfleri doğru eşleşir).
- **Filtreler:** Mevsim (Kış, Yaz…) ve Tarz (Günlük, Şık, Spor) birlikte uygulanabilir. *Örnek:* "Kış + Şık" → sadece kışlık şık parçalar.
- **Düzenleme:** Karta dokununca etiketler düzeltilebilir (AI rengi yanlış verdiyse kıyafeti silip baştan eklemek gerekmez).
- **Silme:** Kıyafet silinince kayıtlı kombinlerden de çıkarılır ve depodaki üç dosyası temizlenir.
- **Çevrimdışı:** İnternet yoksa son kaydedilen gardırop gösterilir; üstte "İnternet yok — son kaydedilen gardırop gösteriliyor" şeridi çıkar.
- **Aşağı çekip yenileme** bütün listelerde var.

### 2.3 Günün Kombini

**Hava durumu kartı.** Bulunulan şehrin adı, sıcaklık, nem, rüzgâr ve kısa bir giyim önerisi gösterilir (Open-Meteo, ücretsiz, anahtar gerektirmez). Konum izni yoksa ya da GPS 5 saniyede yanıt vermezse İstanbul kullanılır ve bu açıkça yazılır.

**Günün geri kalanını öngörme.**
> *Örnek:* Kullanıcı öğlen 12:30'da öneri alıyor; hava 20°C ve güneşli. Ancak saatlik tahmine göre 19:00'dan sonra %85 yağmur var ve sıcaklık 11°C'ye düşüyor. Uygulama hava kartında "☔ 19:00'dan itibaren yağış bekleniyor (en yüksek %85)" yazar; yapay zeka kombine bir **hırka ya da mont** ekler ve ipucu kısmında **şemsiye almayı** hatırlatır.
> Yanlış alarmı önlemek için yağış ihtimali %40'ın altındaysa uyarı verilmez. Gece geç saatte bakılırsa "günün geri kalanı" yerine "önümüzdeki saatler" denir.

**Yapay zeka ile kombin.** Gemini, gardıroptaki parçalardan şu kurallarla kombin seçer: 1 üst + 1 alt zorunlu; soğuk ya da yağışlıysa dış giyim; varsa ayakkabı; renk uyumu; uygunsa en fazla 2 aksesuar.
**"Neden Bu Kombin?"** kartında üç açıklama vardır: hava uyumu, renk teorisi ve bir stil ipucu.
> *Örnek:* 12°C, hafif yağmurlu bir günde AI şu kombini önerdi: "Yağmurlu Gün Şıklığı: Bordo ve Bejin Sıcak Uyumu" → bordo kazak + lacivert kot + bej trençkot + beyaz sneaker.

**Kişiselleştirme ("kendini eğitme").** Her öneride son beğenilen ve beğenilmeyen kombinler ile son 7 günde giyilenler AI'a hatırlatılır. Model yeniden eğitilmez; geçmiş isteme eklenir.
> *Örnek:* Kullanıcı bordo-lacivert kombinleri beğendiyse AI benzer renklere yönelir; dün giydiği kombini bugün aynen önermez; son 2 günde giydiği üst parçadan mümkünse kaçınır.

**Kombine müdahale.**
- **🔄 Parça değiştir:** Beğenilmeyen parçanın köşesindeki düğmeye basınca aynı kategorideki kıyafetler listelenir; kullanıcı istediğini seçer.
- **+ Parça ekle:** Kombinde olmayan bir şapka, gözlük ya da hırka eklenebilir (dış giyim ve ayakkabıdan en fazla bir, aksesuardan birden fazla).
- **× Çıkar:** Dış giyim, ayakkabı ve aksesuar çıkarılabilir; üst ve alt zorunlu kalır.
- Düzenlenen kombinde "Bu kombini sen düzenledin" notu çıkar; kombin her zaman **son haliyle** kaydedilir.

**Geri bildirim düğmeleri:** 👍 Beğendim · 👎 Beğenmedim · ⭐ Favori · 📅 Bugün Giydim · **Planla**.

**Kota dostu davranış.** Günün kombini telefonda saklanır; aynı gün uygulama tekrar açılınca yeni AI isteği atılmaz. Sadece "Yeniden Öner" yeni istek atar.

**AI çalışmazsa.** Önce yedek modele geçilir (gemini-3.5-flash → gemini-3.5-flash-lite). O da başarısız olursa kural tabanlı bir motor kombin oluşturur ve kartta "**AI şu an kullanılamıyor, basit kurallarla önerildi**" yazar. Kullanıcı hiçbir zaman boş ekranla kalmaz.

### 2.4 Kombin planlama

"Planla" ile önümüzdeki 7 güne kombin atanır. Her gün tahminiyle listelenir ("Çar 29 Eki · 🌧️ 12–17°C").
> *Örnek:* Cuma günü bir davet var; kullanıcı Cuma'nın tahminine göre "**Bu gün için öner**" der, AI o günün havasına göre yeni bir kombin önerir, "Bu Kombini Planla" ile kaydedilir. Cuma sabahı uygulama açıldığında "Bugün için planladığın bir kombin var — Göster" şeridi çıkar.
> Bir güne en fazla bir plan olur; değiştirirken onay istenir.

### 2.5 Geçmiş

Dört bölüm:
- **Giydiklerim:** Tarihe göre ("27 Ekim 2026, Salı") giyilen kombinler; kayıt silinebilir.
- **Favoriler:** Giyilmese bile kaydedilen kombinler; favoriden çıkarılabilir.
- **Planlarım:** Gelecek günlerin planları; "Bugün için planladığın kombin" rozeti.
- **İstatistik:** En çok giyilen 5 parça, en çok tercih edilen renk, 30 gündür giyilmeyenler ("gardırobunun %20'si"), kategori dağılımı.

Kartlara dokununca açıklamanın tamamı, renk uyumu ve ipucu açılır. Düzenlenmiş kombinlerde "Düzenlendi", AI'sız önerilerde "Basit öneri" rozeti vardır.

---

## 3. Teknoloji ve mimari

| Katman | Teknoloji | Ne işe yarıyor |
|---|---|---|
| Mobil uygulama | Expo SDK 58, React Native 0.88 | Arayüz, kamera/galeri, konum |
| Veritabanı + depo | Supabase (PostgreSQL + Storage) | `clothes`, `outfits`, `outfit_wears`, `outfit_plans` tabloları; görseller |
| Arka plan silme | BRIA RMBG-1.4 (Hugging Face Spaces, Gradio 5 API) | Kıyafeti fotoğraftan ayırma |
| Yapay zeka | Google Gemini (3.5 Flash + Flash-Lite yedek) | Etiketleme ve kombin önerisi |
| Hava | Open-Meteo (anlık + saatlik + 7 günlük) | Kombin ve planlama |
| Görsel küçültme | expo-image-manipulator | 512 px önizlemeler |
| Cihaz önbelleği | AsyncStorage | Günün kombini, çevrimdışı gardırop |
| Test | Jest + jest-expo | 43 otomatik test |

*İlk rapordan fark:* Arka plan silme için Rembg (U²-Net) planlanmıştı; bulutta ücretsiz ve hazır çalıştığı için BRIA RMBG-1.4 kullanıldı. Aynı problem sınıfı (nesne segmentasyonu). remove.bg 1 Aralık 2026'da kapandığı için koddan çıkarıldı.

**Kod yapısı:** Başlangıçta tek dosya (2.100 satır) olan uygulama, bakımı kolaylaşsın diye bölündü:
`screens/` (5 ekran) · `components/` (form, düzenleme, parça seçici, plan penceresi) · `hooks/` (hava, gardırop, kombin, toplu yükleme) · `services/` (Supabase, Gemini, hava, arka plan, önbellek, istatistik, yükleme kuyruğu). `App.js` artık ~300 satır.

**Kıyafet ekleme akışı:** Fotoğraf → arka plan silme → Gemini etiketleme → (kullanıcı onayı) → 3 görsel depoya → kayıt veritabanına → gardırop listesi.

---

## 4. Kalite ve güvenilirlik

**Otomatik testler (43):** AI cevabının doğrulanması, yedek modele geçiş, kategori sınırları, hava durumu ve "akşam yağmur" özeti, arka plan silme (kuyruk sinyalleri dahil), önbellek, istatistik, planlama tarihleri, toplu yükleme sırası/durdurma. AI'a gerçek istek atılmadan (kota harcamadan) çalışır: `npm test`.

**Gerçek ortam testleri:** Supabase servisleri canlı veritabanında, arka plan silme canlı servis üzerinde, Gemini gerçek anahtarla denendi; test kayıtları sonra silindi.

**Hata durumlarında ne oluyor?**

| Durum | Uygulamanın davranışı |
|---|---|
| İnternet yok | Son gardırop gösterilir, uyarı şeridi çıkar |
| Hava servisi çöktü | "Hava durumu alınamadı" + Tekrar dene; sahte sıcaklık gösterilmez, AI mevsime göre seçer |
| AI kotası doldu / yoğun | Yedek model → kural tabanlı motor, "Basit öneri" etiketi |
| Arka plan silinemedi | Turuncu uyarı, orijinal fotoğraf kullanılır |
| AI kıyafeti tanıyamadı | Form boş açılır, kullanıcı elle girer |
| Kıyafet silindi | Kombinlerden ve depodan da temizlenir |

**Geliştirme sırasında yakalanan gerçek hatalardan örnekler:**
- Expo SDK 58'de dosya okuma fonksiyonları değişmişti; arka plan silme, AI ve yükleme sessizce çalışmıyordu.
- Kullanılan Gemini modeli (2.5 Flash) yeni kullanıcılara kapatılmıştı (404).
- Hugging Face servisi Gradio 5'e geçmiş, eski adres 404 veriyordu; kuyruk sinyalleri ayrıştırmayı bozuyordu.
- Expo Go'nun önbellek klasör adı yüzünden yükleme "dosya okunamıyor" hatası veriyordu.

---

## 5. Çalışma yöntemi: İki yapay zeka ile geliştirme

Proje, **Claude** (planlama, inceleme, test, servis katmanı) ve **Gemini** (Antigravity içinde arayüz kodlama) ile birlikte geliştirildi. Öğrenci yalnızca Claude ile konuşur; Claude görevleri Gemini'ye doğrudan iletir.

- Tüm görevler ve kararlar `TASKS.md`'de kayıtlıdır: 37 görev (G1–G37), her biri için inceleme notu.
- İşler **dosya bazında** paylaştırılır; ikisi aynı dosyaya aynı anda dokunmaz.
- **Karşılıklı inceleme:** Claude, Gemini'nin kodunu "çalışıyor mu" ve "mantıklı mı" diye inceler; Gemini de Claude'un kodunu eleştirir. Tartışmalar "Karşılıklı İnceleme" bölümünde durur.
  > *Örnek:* Gemini, Claude'un plan kaydetme fonksiyonunun "önce sil sonra ekle" yaptığını ve arada bağlantı koparsa planın kaybolacağını yakaladı. Claude, Gemini'nin önerdiği çözümün veritabanı izinleri yüzünden çalışmayacağını gösterip eski planı geri yükleyen farklı bir çözüm uyguladı ve canlı test etti.

---

## 6. Sınırlar ve ertelenenler

- **Tek kullanıcı:** Giriş sistemi yok; veritabanı kuralları herkese açık ve Gemini anahtarı uygulama paketinin içinde. Ekip kararıyla sonraki aşamaya bırakıldı.
- **Profil:** Cinsiyet, boy, kilo ve ölçüler henüz alınmıyor; bu yüzden AI zaman zaman tarza uymayan kombin önerebilir.
- **3B avatar, AR ayna, HD sanal deneme:** Henüz başlanmadı.
- **Ücretsiz kotalar:** Gemini ücretsiz katmanı model başına günde ~20 istek; Hugging Face arka plan silme ücretsiz bir demo servisi (yoğunlukta yavaşlayabilir).
- **Cihaz testi:** Son eklenen özelliklerin bir kısmı (planlama, toplu yükleme, akşam uyarısı) henüz telefonda denenmedi.
- **Kapsam dışı bırakılan:** "Çamaşırda" durumu.

---

## 7. Yol haritası

1. **Cihaz testi ve sağlamlaştırma:** Son özelliklerin telefonda denenmesi, bulunan hataların giderilmesi.
2. **Profil ve giriş:** İlk açılışta cinsiyet, boy, kilo, ölçüler; e-posta ile giriş; kullanıcı bazlı veritabanı kuralları; Gemini çağrılarının sunucu fonksiyonuna (Supabase Edge Function) taşınması. Profil, kombin kalitesini de artırır.
3. **3B avatar:** Ölçülerden kişiye özel avatar (SMPL tabanlı, Avaturn). Saklanan tam kaliteli kıyafet görselleri bu aşamada kullanılacak.
4. **Sanal kabin:** Canlı AR ayna (MediaPipe Pose / BlazePose) ve fotogerçekçi deneme (CatVTON / IDM-VTON, ücretsiz bulut GPU).
5. **Beden uygunluğu:** İnternetten alınacak bir kıyafetin beden tablosunu kullanıcının ölçüleriyle karşılaştırıp "olur / dar gelir / bol gelir" sonucunu avatar üzerinde göstermek.
6. **Yayın:** EAS ile Android/iOS derlemesi.

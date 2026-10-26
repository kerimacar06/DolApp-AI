-- ==========================================================
-- DolApp AI: Supabase Veritabanı ve Depolama (Storage) Şeması
-- ==========================================================
-- Bu dosyayı Supabase Dashboard -> SQL Editor alanına yapıştırıp "Run" butonuna basarak tek seferde çalıştırabilirsiniz.

-- 1. UUID Uzantısı
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Kıyafetler Tablosu (clothes)
CREATE TABLE IF NOT EXISTS public.clothes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE, -- Giriş yapılmadığında da test edilebilmesi için opsiyonel
    image_url TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('top', 'bottom', 'outerwear', 'shoes', 'accessory', 'other')),
    subcategory TEXT,                                         -- Tişört, Kazak, Kot Pantolon, Mont, vb.
    primary_color TEXT,                                       -- Türkçe renk adı: Mavi, Siyah vb.
    color_hex TEXT,                                           -- Renk kodu: #1B2A4A
    secondary_color TEXT,
    season TEXT CHECK (season IN ('winter', 'summer', 'autumn', 'spring', 'all_season')),
    style TEXT DEFAULT 'casual',                              -- casual, formal, sporty
    is_favorite BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Kombinler Tablosu (outfits)
CREATE TABLE IF NOT EXISTS public.outfits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT,
    reasoning TEXT,                                           -- AI'ın hava durumu ve renk uyumu açıklaması
    weather_temperature NUMERIC,                              -- O anki sıcaklık (°C)
    weather_condition TEXT,                                   -- Açık, Yağmurlu, Bulutlu vb.
    item_ids UUID[] NOT NULL,                                 -- Kombini oluşturan kıyafetlerin ID listesi
    is_favorite BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Otomatik Güncelleme Tarihi Tetikleyicisi (updated_at)
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE 'plpgsql';

DROP TRIGGER IF EXISTS update_clothes_modtime ON public.clothes;
CREATE TRIGGER update_clothes_modtime
    BEFORE UPDATE ON public.clothes
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();

-- 5. Row Level Security (RLS) - Başlangıçta MVP testi için erişim politikaları
ALTER TABLE public.clothes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outfits ENABLE ROW LEVEL SECURITY;

-- MVP geliştirme aşamasında her istemcinin (anon) okuma/yazma yapabilmesi için izinler
-- (İleride kullanıcı bazlı auth eklendiğinde auth.uid() = user_id olarak sıkılaştırılabilir)
CREATE POLICY "Public Read Clothes" ON public.clothes FOR SELECT USING (true);
CREATE POLICY "Public Insert Clothes" ON public.clothes FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Clothes" ON public.clothes FOR UPDATE USING (true);
CREATE POLICY "Public Delete Clothes" ON public.clothes FOR DELETE USING (true);

CREATE POLICY "Public Read Outfits" ON public.outfits FOR SELECT USING (true);
CREATE POLICY "Public Insert Outfits" ON public.outfits FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Delete Outfits" ON public.outfits FOR DELETE USING (true);

-- 6. Supabase Storage: 'wardrobe' isimli kıyafet depolama havuzunu (bucket) oluşturma
INSERT INTO storage.buckets (id, name, public)
VALUES ('wardrobe', 'wardrobe', true)
ON CONFLICT (id) DO NOTHING;

-- Storage için erişim izinleri (Fotoğrafların uygulamadan yüklenip doğrudan görüntülenebilmesi için)
CREATE POLICY "Public Access to Wardrobe Bucket" ON storage.objects
    FOR SELECT USING (bucket_id = 'wardrobe');

CREATE POLICY "Public Upload to Wardrobe Bucket" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id = 'wardrobe');

CREATE POLICY "Public Delete from Wardrobe Bucket" ON storage.objects
    FOR DELETE USING (bucket_id = 'wardrobe');

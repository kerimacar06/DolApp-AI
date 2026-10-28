-- ==========================================================
-- DolApp AI: Supabase Veritabanı ve Depolama (Storage) Şeması
-- ==========================================================
-- YENİ KURULUM: Bu dosyayı Supabase Dashboard -> SQL Editor alanına yapıştırıp "Run" ile
-- tek seferde çalıştırın. Bu dosya migration 001–005'i de içerir; onları ayrıca
-- çalıştırmanıza gerek yoktur.
-- MEVCUT KURULUM: Dosya birden fazla kez çalıştırılabilir (idempotent); eksik olanı ekler.

-- 1. Tablolar ------------------------------------------------

-- Kıyafetler
CREATE TABLE IF NOT EXISTS public.clothes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE, -- Giriş sistemi gelene kadar opsiyonel
    image_url TEXT NOT NULL,                                  -- Arka planı silinmiş, TAM KALİTE görsel
    category TEXT NOT NULL CHECK (category IN ('top', 'bottom', 'outerwear', 'shoes', 'accessory', 'other')),
    subcategory TEXT,                                         -- Tişört, Kazak, Kot Pantolon, Mont, vb.
    primary_color TEXT,                                       -- Türkçe renk adı: Mavi, Siyah vb.
    color_hex TEXT,                                           -- Renk kodu: #1B2A4A
    secondary_color TEXT,                                     -- Çok renkli kıyafette ikinci renk (yoksa boş)
    season TEXT CHECK (season IN ('winter', 'summer', 'autumn', 'spring', 'all_season')),
    style TEXT DEFAULT 'casual',                              -- casual, formal, sporty
    is_favorite BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- (migration 002) Listelerde gösterilen önizleme ve kullanıcının çektiği asıl fotoğraf
ALTER TABLE public.clothes
    ADD COLUMN IF NOT EXISTS thumb_url TEXT,
    ADD COLUMN IF NOT EXISTS original_url TEXT;

-- (migration 004) Çok renkli ve desenli kıyafetler: ikincil rengin kodu ve desen
ALTER TABLE public.clothes
    ADD COLUMN IF NOT EXISTS secondary_color_hex TEXT,
    ADD COLUMN IF NOT EXISTS pattern TEXT NOT NULL DEFAULT 'solid';
ALTER TABLE public.clothes DROP CONSTRAINT IF EXISTS clothes_pattern_check;
ALTER TABLE public.clothes
    ADD CONSTRAINT clothes_pattern_check
    CHECK (pattern IN ('solid', 'striped', 'plaid', 'colorblock', 'patterned'));

-- (migration 005) Bir kıyafet birden fazla mevsim ve tarzda olabilir (season/style uyumluluk için durur)
ALTER TABLE public.clothes
    ADD COLUMN IF NOT EXISTS seasons TEXT[],
    ADD COLUMN IF NOT EXISTS styles TEXT[];
UPDATE public.clothes
SET seasons = CASE
        WHEN season IS NULL OR season = 'all_season' THEN ARRAY['spring', 'summer', 'autumn', 'winter']
        ELSE ARRAY[season]
    END
WHERE seasons IS NULL OR cardinality(seasons) = 0;
UPDATE public.clothes
SET styles = ARRAY[COALESCE(NULLIF(style, ''), 'casual')]
WHERE styles IS NULL OR cardinality(styles) = 0;
ALTER TABLE public.clothes DROP CONSTRAINT IF EXISTS clothes_seasons_check;
ALTER TABLE public.clothes
    ADD CONSTRAINT clothes_seasons_check
    CHECK (seasons IS NULL OR (cardinality(seasons) >= 1 AND seasons <@ ARRAY['spring', 'summer', 'autumn', 'winter']));
ALTER TABLE public.clothes DROP CONSTRAINT IF EXISTS clothes_styles_check;
ALTER TABLE public.clothes
    ADD CONSTRAINT clothes_styles_check
    CHECK (styles IS NULL OR (cardinality(styles) >= 1 AND styles <@ ARRAY['casual', 'formal', 'sporty']));

-- Kombinler
CREATE TABLE IF NOT EXISTS public.outfits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT,
    reasoning TEXT,                                           -- AI'ın hava durumu açıklaması
    weather_temperature NUMERIC,                              -- O anki sıcaklık (°C)
    weather_condition TEXT,                                   -- Açık, Yağmurlu, Bulutlu vb.
    item_ids UUID[] NOT NULL,                                 -- Kombini oluşturan kıyafetlerin ID listesi
    is_favorite BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- (migration 001) Geri bildirim ve kaynak bilgisi
ALTER TABLE public.outfits
    ADD COLUMN IF NOT EXISTS color_reasoning TEXT,
    ADD COLUMN IF NOT EXISTS styling_tips TEXT,
    ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'ai',                  -- 'ai' | 'rules' | 'edited'
    ADD COLUMN IF NOT EXISTS feedback TEXT,                             -- 'liked' | 'disliked' | NULL
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'outfits_feedback_check') THEN
        ALTER TABLE public.outfits
            ADD CONSTRAINT outfits_feedback_check CHECK (feedback IN ('liked', 'disliked'));
    END IF;
END $$;

-- (migration 001) Giyim geçmişi: hangi kombin hangi gün giyildi
CREATE TABLE IF NOT EXISTS public.outfit_wears (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    outfit_id UUID NOT NULL REFERENCES public.outfits(id) ON DELETE CASCADE,
    worn_on DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (outfit_id, worn_on)
);

-- (migration 003) İleri tarihli kombin planı: bir güne en fazla bir plan
CREATE TABLE IF NOT EXISTS public.outfit_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    outfit_id UUID NOT NULL REFERENCES public.outfits(id) ON DELETE CASCADE,
    planned_on DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS outfit_plans_planned_on_key ON public.outfit_plans (planned_on);

-- 2. updated_at tetikleyicileri -------------------------------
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
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();

DROP TRIGGER IF EXISTS update_outfits_modtime ON public.outfits;
CREATE TRIGGER update_outfits_modtime
    BEFORE UPDATE ON public.outfits
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();

-- 3. Row Level Security ---------------------------------------
-- UYARI: MVP aşamasında herkese açık. Giriş sistemi (plan Faz 5) gelince
-- auth.uid() = user_id ile kullanıcı bazlı kurallara çevrilecek.
ALTER TABLE public.clothes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outfits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outfit_wears ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Read Clothes" ON public.clothes;
DROP POLICY IF EXISTS "Public Insert Clothes" ON public.clothes;
DROP POLICY IF EXISTS "Public Update Clothes" ON public.clothes;
DROP POLICY IF EXISTS "Public Delete Clothes" ON public.clothes;
CREATE POLICY "Public Read Clothes" ON public.clothes FOR SELECT USING (true);
CREATE POLICY "Public Insert Clothes" ON public.clothes FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Clothes" ON public.clothes FOR UPDATE USING (true);
CREATE POLICY "Public Delete Clothes" ON public.clothes FOR DELETE USING (true);

DROP POLICY IF EXISTS "Public Read Outfits" ON public.outfits;
DROP POLICY IF EXISTS "Public Insert Outfits" ON public.outfits;
DROP POLICY IF EXISTS "Public Update Outfits" ON public.outfits;
DROP POLICY IF EXISTS "Public Delete Outfits" ON public.outfits;
CREATE POLICY "Public Read Outfits" ON public.outfits FOR SELECT USING (true);
CREATE POLICY "Public Insert Outfits" ON public.outfits FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Outfits" ON public.outfits FOR UPDATE USING (true);
CREATE POLICY "Public Delete Outfits" ON public.outfits FOR DELETE USING (true);

DROP POLICY IF EXISTS "Public Read Outfit Wears" ON public.outfit_wears;
DROP POLICY IF EXISTS "Public Insert Outfit Wears" ON public.outfit_wears;
DROP POLICY IF EXISTS "Public Delete Outfit Wears" ON public.outfit_wears;
CREATE POLICY "Public Read Outfit Wears" ON public.outfit_wears FOR SELECT USING (true);
CREATE POLICY "Public Insert Outfit Wears" ON public.outfit_wears FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Delete Outfit Wears" ON public.outfit_wears FOR DELETE USING (true);

ALTER TABLE public.outfit_plans ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public Read Outfit Plans" ON public.outfit_plans;
DROP POLICY IF EXISTS "Public Insert Outfit Plans" ON public.outfit_plans;
DROP POLICY IF EXISTS "Public Delete Outfit Plans" ON public.outfit_plans;
CREATE POLICY "Public Read Outfit Plans" ON public.outfit_plans FOR SELECT USING (true);
CREATE POLICY "Public Insert Outfit Plans" ON public.outfit_plans FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Delete Outfit Plans" ON public.outfit_plans FOR DELETE USING (true);

-- 4. Depolama (Storage): 'wardrobe' kovası ---------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('wardrobe', 'wardrobe', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public Access to Wardrobe Bucket" ON storage.objects;
DROP POLICY IF EXISTS "Public Upload to Wardrobe Bucket" ON storage.objects;
DROP POLICY IF EXISTS "Public Delete from Wardrobe Bucket" ON storage.objects;
CREATE POLICY "Public Access to Wardrobe Bucket" ON storage.objects
    FOR SELECT USING (bucket_id = 'wardrobe');
CREATE POLICY "Public Upload to Wardrobe Bucket" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id = 'wardrobe');
CREATE POLICY "Public Delete from Wardrobe Bucket" ON storage.objects
    FOR DELETE USING (bucket_id = 'wardrobe');

-- ==========================================================
-- DolApp AI — Migration 005: Bir kıyafet birden fazla mevsim ve tarzda
-- ==========================================================
-- Supabase Dashboard -> SQL Editor alanına yapıştırıp "Run" ile çalıştırın.
-- Birden fazla kez çalıştırmak güvenlidir. (Yeni kurulumda supabase_schema.sql zaten içerir.)
-- Eski tekil season/style sütunları uyumluluk için kalır; uygulama ikisini de yazar.

ALTER TABLE public.clothes
    ADD COLUMN IF NOT EXISTS seasons TEXT[],
    ADD COLUMN IF NOT EXISTS styles TEXT[];

-- Mevcut kıyafetleri taşı: 'all_season' (ya da boş) → dört mevsim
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

-- Supabase API'nin yeni sütunları hemen görmesi için şema önbelleğini yenile
NOTIFY pgrst, 'reload schema';

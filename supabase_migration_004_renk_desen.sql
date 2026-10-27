-- ==========================================================
-- DolApp AI — Migration 004: Çok renkli ve desenli kıyafetler
-- ==========================================================
-- Supabase Dashboard -> SQL Editor alanına yapıştırıp "Run" ile çalıştırın.
-- Birden fazla kez çalıştırmak güvenlidir. (Yeni kurulumda supabase_schema.sql zaten içerir.)
-- secondary_color sütunu ilk şemadan beri vardır; burada ikincil rengin kodu ve desen eklenir.

ALTER TABLE public.clothes
    ADD COLUMN IF NOT EXISTS secondary_color_hex TEXT,
    ADD COLUMN IF NOT EXISTS pattern TEXT NOT NULL DEFAULT 'solid';

ALTER TABLE public.clothes DROP CONSTRAINT IF EXISTS clothes_pattern_check;
ALTER TABLE public.clothes
    ADD CONSTRAINT clothes_pattern_check
    CHECK (pattern IN ('solid', 'striped', 'plaid', 'colorblock', 'patterned'));

-- Supabase API'nin yeni sütunları hemen görmesi için şema önbelleğini yenile
NOTIFY pgrst, 'reload schema';

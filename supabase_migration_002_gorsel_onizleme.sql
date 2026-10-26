-- ==========================================================
-- DolApp AI — Migration 002: Görsel önizleme ve orijinal fotoğraf
-- ==========================================================
-- Supabase Dashboard -> SQL Editor alanına yapıştırıp "Run" ile çalıştırın.
-- Birden fazla kez çalıştırmak güvenlidir.
--
-- image_url    : arka planı silinmiş, TAM KALİTE görsel (3D aşaması için korunur)
-- thumb_url    : listelerde gösterilen küçük önizleme (~512 px)
-- original_url : kullanıcının çektiği, arka planı silinmemiş asıl fotoğraf

ALTER TABLE public.clothes
    ADD COLUMN IF NOT EXISTS thumb_url TEXT,
    ADD COLUMN IF NOT EXISTS original_url TEXT;

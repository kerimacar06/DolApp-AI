-- ==========================================================
-- DolApp AI — Migration 001: Kombin geri bildirimi, favoriler ve giyim geçmişi
-- ==========================================================
-- Supabase Dashboard -> SQL Editor alanına yapıştırıp "Run" ile çalıştırın.
-- Birden fazla kez çalıştırmak güvenlidir.

-- 1. outfits tablosuna yeni alanlar
ALTER TABLE public.outfits
    ADD COLUMN IF NOT EXISTS color_reasoning TEXT,
    ADD COLUMN IF NOT EXISTS styling_tips TEXT,
    ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'ai',                  -- 'ai' | 'rules'
    ADD COLUMN IF NOT EXISTS feedback TEXT,                             -- 'liked' | 'disliked' | NULL
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'outfits_feedback_check') THEN
        ALTER TABLE public.outfits
            ADD CONSTRAINT outfits_feedback_check CHECK (feedback IN ('liked', 'disliked'));
    END IF;
END $$;

DROP TRIGGER IF EXISTS update_outfits_modtime ON public.outfits;
CREATE TRIGGER update_outfits_modtime
    BEFORE UPDATE ON public.outfits
    FOR EACH ROW
    EXECUTE FUNCTION update_modified_column();

-- 2. Giyim geçmişi: hangi kombin hangi gün giyildi
CREATE TABLE IF NOT EXISTS public.outfit_wears (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,  -- İleride giriş eklendiğinde kullanılacak
    outfit_id UUID NOT NULL REFERENCES public.outfits(id) ON DELETE CASCADE,
    worn_on DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (outfit_id, worn_on)
);

-- 3. RLS politikaları (MVP: herkese açık, ilk şemadaki gibi)
ALTER TABLE public.outfit_wears ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Update Outfits" ON public.outfits;
CREATE POLICY "Public Update Outfits" ON public.outfits FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Public Read Outfit Wears" ON public.outfit_wears;
DROP POLICY IF EXISTS "Public Insert Outfit Wears" ON public.outfit_wears;
DROP POLICY IF EXISTS "Public Delete Outfit Wears" ON public.outfit_wears;
CREATE POLICY "Public Read Outfit Wears" ON public.outfit_wears FOR SELECT USING (true);
CREATE POLICY "Public Insert Outfit Wears" ON public.outfit_wears FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Delete Outfit Wears" ON public.outfit_wears FOR DELETE USING (true);

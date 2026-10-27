-- ==========================================================
-- DolApp AI — Migration 003: İleri tarihli kombin planı
-- ==========================================================
-- Supabase Dashboard -> SQL Editor alanına yapıştırıp "Run" ile çalıştırın.
-- Birden fazla kez çalıştırmak güvenlidir. (Yeni kurulumda supabase_schema.sql zaten içerir.)

CREATE TABLE IF NOT EXISTS public.outfit_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,   -- Giriş sistemi gelince kullanılacak
    outfit_id UUID NOT NULL REFERENCES public.outfits(id) ON DELETE CASCADE,
    planned_on DATE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bir güne en fazla bir plan (giriş sistemi gelince kullanıcı başına olacak)
CREATE UNIQUE INDEX IF NOT EXISTS outfit_plans_planned_on_key ON public.outfit_plans (planned_on);

ALTER TABLE public.outfit_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public Read Outfit Plans" ON public.outfit_plans;
DROP POLICY IF EXISTS "Public Insert Outfit Plans" ON public.outfit_plans;
DROP POLICY IF EXISTS "Public Delete Outfit Plans" ON public.outfit_plans;
CREATE POLICY "Public Read Outfit Plans" ON public.outfit_plans FOR SELECT USING (true);
CREATE POLICY "Public Insert Outfit Plans" ON public.outfit_plans FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Delete Outfit Plans" ON public.outfit_plans FOR DELETE USING (true);

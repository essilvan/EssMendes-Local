-- ============================================================================
-- Migração: Rastreador de Posição Local no Google (google_rankings)
-- Armazena histórico sob demanda de posicionamento no Google Places Text Search
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.google_rankings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    keyword TEXT NOT NULL,
    position INTEGER,
    top_competitors JSONB NOT NULL DEFAULT '[]'::jsonb,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices para isolamento por loja e histórico cronológico
CREATE INDEX IF NOT EXISTS idx_google_rankings_store_id
    ON public.google_rankings (store_id);

CREATE INDEX IF NOT EXISTS idx_google_rankings_store_checked_at
    ON public.google_rankings (store_id, checked_at DESC);

-- Habilitar Row Level Security (RLS)
ALTER TABLE public.google_rankings ENABLE ROW LEVEL SECURITY;

-- Políticas multi-tenant (membros do tenant ou super_admin)
DROP POLICY IF EXISTS "Membros do tenant podem ler google_rankings" ON public.google_rankings;
CREATE POLICY "Membros do tenant podem ler google_rankings"
ON public.google_rankings
FOR SELECT
USING (
    EXISTS (
        SELECT 1
        FROM public.tenant_users tu
        WHERE tu.tenant_id = google_rankings.store_id
          AND tu.user_id = auth.uid()
    )
    OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'super_admin'
    )
);

DROP POLICY IF EXISTS "Membros do tenant podem gerenciar google_rankings" ON public.google_rankings;
CREATE POLICY "Membros do tenant podem gerenciar google_rankings"
ON public.google_rankings
FOR ALL
USING (
    EXISTS (
        SELECT 1
        FROM public.tenant_users tu
        WHERE tu.tenant_id = google_rankings.store_id
          AND tu.user_id = auth.uid()
    )
    OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'super_admin'
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1
        FROM public.tenant_users tu
        WHERE tu.tenant_id = google_rankings.store_id
          AND tu.user_id = auth.uid()
    )
    OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'super_admin'
    )
);

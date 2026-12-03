-- ============================================================================
-- Migração: Métricas e Movimentações da Vitrine (store_events)
-- Registra visualizações (page_view), cliques no WhatsApp e cliques no mapa
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.store_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (event_type IN ('page_view', 'whatsapp_click', 'map_click')),
    metadata TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índice composto para consultas rápidas por loja e período (7d / 30d / total)
CREATE INDEX IF NOT EXISTS idx_store_events_store_created_at
    ON public.store_events (store_id, created_at DESC);

-- Habilitar Row Level Security (RLS)
ALTER TABLE public.store_events ENABLE ROW LEVEL SECURITY;

-- Política 1: INSERT público (anon e authenticated) apenas para tipos de evento válidos
DROP POLICY IF EXISTS "Permitir registro publico de store_events validos" ON public.store_events;
CREATE POLICY "Permitir registro publico de store_events validos"
ON public.store_events
FOR INSERT
TO anon, authenticated
WITH CHECK (
    store_id IS NOT NULL
    AND event_type IN ('page_view', 'whatsapp_click', 'map_click')
);

-- Política 2: SELECT autenticado apenas para membros do tenant ou super_admin
DROP POLICY IF EXISTS "Administradores podem ler store_events da loja" ON public.store_events;
CREATE POLICY "Administradores podem ler store_events da loja"
ON public.store_events
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.tenant_users tu
        WHERE tu.tenant_id = store_events.store_id
          AND tu.user_id = auth.uid()
    )
    OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'super_admin'
    )
);

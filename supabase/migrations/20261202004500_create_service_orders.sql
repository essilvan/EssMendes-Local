-- ============================================================================
-- Migração: Histórico de OS & Lembrete de Revisão (service_orders)
-- Custo zero de APIs externas com fila de disparos em 1 clique via WhatsApp
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.service_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    client_name TEXT NOT NULL,
    client_whatsapp TEXT NOT NULL,
    vehicle_model TEXT NOT NULL,
    vehicle_plate TEXT NOT NULL,
    service_performed TEXT NOT NULL,
    current_km INTEGER NOT NULL CHECK (current_km >= 0),
    interval_km INTEGER NOT NULL CHECK (interval_km > 0),
    next_review_km INTEGER NOT NULL CHECK (next_review_km >= 0),
    service_date DATE NOT NULL DEFAULT CURRENT_DATE,
    reminder_date DATE NOT NULL,
    review_reminder_sent BOOLEAN NOT NULL DEFAULT false,
    google_review_sent BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices para isolamento por loja e ordenação da fila de lembretes
CREATE INDEX IF NOT EXISTS idx_service_orders_store_id
    ON public.service_orders (store_id);

CREATE INDEX IF NOT EXISTS idx_service_orders_store_reminder_date
    ON public.service_orders (store_id, reminder_date ASC);

-- Habilitar Row Level Security (RLS)
ALTER TABLE public.service_orders ENABLE ROW LEVEL SECURITY;

-- Políticas de RLS multi-tenant (membros do tenant ou super_admin)
DROP POLICY IF EXISTS "Membros do tenant podem ler service_orders" ON public.service_orders;
CREATE POLICY "Membros do tenant podem ler service_orders"
ON public.service_orders
FOR SELECT
USING (
    EXISTS (
        SELECT 1
        FROM public.tenant_users tu
        WHERE tu.tenant_id = service_orders.store_id
          AND tu.user_id = auth.uid()
    )
    OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'super_admin'
    )
);

DROP POLICY IF EXISTS "Membros do tenant podem gerenciar service_orders" ON public.service_orders;
CREATE POLICY "Membros do tenant podem gerenciar service_orders"
ON public.service_orders
FOR ALL
USING (
    EXISTS (
        SELECT 1
        FROM public.tenant_users tu
        WHERE tu.tenant_id = service_orders.store_id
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
        WHERE tu.tenant_id = service_orders.store_id
          AND tu.user_id = auth.uid()
    )
    OR EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role = 'super_admin'
    )
);

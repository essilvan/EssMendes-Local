-- ============================================================================
-- Migração: Controle de leitura (is_read) e Realtime em public.vehicle_quotes
-- Alimenta o badge vermelho de novos orçamentos na barra lateral do painel
-- ============================================================================

ALTER TABLE public.vehicle_quotes
    ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT false;

-- Orçamentos antigos já atendidos/concluídos iniciam como lidos
UPDATE public.vehicle_quotes
SET is_read = true
WHERE status IS NOT NULL
  AND status <> 'pending'
  AND is_read = false;

-- Índice para contagem rápida de orçamentos não lidos por oficina
CREATE INDEX IF NOT EXISTS idx_vehicle_quotes_tenant_unread
    ON public.vehicle_quotes (tenant_id, is_read, status);

-- Habilita Supabase Realtime para vehicle_quotes (idempotente)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
    ) THEN
        BEGIN
            ALTER PUBLICATION supabase_realtime ADD TABLE public.vehicle_quotes;
        EXCEPTION
            WHEN duplicate_object THEN NULL;
            WHEN undefined_object THEN NULL;
        END;
    END IF;
END $$;

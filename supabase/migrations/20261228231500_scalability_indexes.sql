-- =============================================================================
-- Migration: Índices de Escalabilidade para 100+ Estabelecimentos
-- Criado em: 2026-12-28
-- Objetivo: Acelerar filtros financeiros/planos no Super Admin, consultas de
--           histórico de veículos por placa, prospecção IA e avaliações públicas.
-- =============================================================================

-- 1. Tenants: filtros por plano, status da assinatura e datas de vencimento
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'plan_tier'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_tenants_plan_tier
      ON public.tenants (plan_tier);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'subscription_status'
  ) AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'next_billing_date'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_tenants_subscription_next_billing
      ON public.tenants (subscription_status, next_billing_date);
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name = 'subscription_expires_at'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_tenants_subscription_expires_at
      ON public.tenants (subscription_expires_at);
  END IF;
END $$;

-- 2. Service Orders: consulta pública/admin por oficina + placa do veículo
DO $$
BEGIN
  IF to_regclass('public.service_orders') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_service_orders_store_plate
      ON public.service_orders (store_id, upper(vehicle_plate));
  END IF;
END $$;

-- 3. Tenant Reviews: ordenação rápida de avaliações visíveis na vitrine pública
DO $$
BEGIN
  IF to_regclass('public.tenant_reviews') IS NOT NULL
     AND EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'tenant_reviews' AND column_name = 'is_visible'
     ) THEN
    CREATE INDEX IF NOT EXISTS idx_tenant_reviews_tenant_visible_created
      ON public.tenant_reviews (tenant_id, is_visible, created_at DESC);
  END IF;
END $$;

-- 4. Prospecting Leads: dedupe por place_id e listagem por status/data
DO $$
BEGIN
  IF to_regclass('public.prospecting_leads') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'prospecting_leads' AND column_name = 'place_id'
    ) THEN
      CREATE INDEX IF NOT EXISTS idx_prospecting_leads_place_id
        ON public.prospecting_leads (place_id);
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'prospecting_leads' AND column_name = 'status'
    ) THEN
      CREATE INDEX IF NOT EXISTS idx_prospecting_leads_status_created
        ON public.prospecting_leads (status, created_at DESC);
    END IF;
  END IF;
END $$;

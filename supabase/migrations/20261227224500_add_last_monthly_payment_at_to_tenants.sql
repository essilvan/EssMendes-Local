-- ==============================================================================
-- Migration: Registra data do último pagamento de mensalidade em tenants
-- Data: 27 de Dezembro de 2026
-- ==============================================================================

ALTER TABLE public.tenants
ADD COLUMN IF NOT EXISTS last_monthly_payment_at TIMESTAMPTZ NULL;

COMMENT ON COLUMN public.tenants.last_monthly_payment_at IS 'Data e hora da última confirmação de pagamento da mensalidade recorrente';

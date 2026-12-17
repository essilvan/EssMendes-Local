-- ==============================================================================
-- Migration: Controle opcional do bloco "Faça seu Agendamento" na vitrine pública
-- Data: 16 de Dezembro de 2026
-- ==============================================================================

ALTER TABLE public.tenants
ADD COLUMN IF NOT EXISTS show_booking_widget BOOLEAN DEFAULT false;

-- Mantém ativado por padrão para nichos existentes dependentes de horário marcado
-- e desativado (false) para oficinas/nichos automotivos
UPDATE public.tenants
SET show_booking_widget = CASE
  WHEN LOWER(COALESCE(niche, theme_niche, category, '')) ~ '(auto|oficina|mecan|motor|freio|pneu|funilar|dealership|guincho|reboque)'
    THEN false
  WHEN LOWER(COALESCE(niche, theme_niche, category, '')) ~ '(barbear|barber|salao|beleza|estetica|clinica|saude|odonto|dentist|spa|pet|veterin|tosa)'
    THEN true
  ELSE false
END
WHERE show_booking_widget IS NULL;

COMMENT ON COLUMN public.tenants.show_booking_widget IS 'Define se o bloco Faça seu Agendamento é exibido na vitrine pública (padrão false para oficinas automotivas)';

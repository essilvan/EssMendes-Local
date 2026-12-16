-- ==============================================================================
-- Migration: Micro-título (eyebrow) e Peças/Sub-serviços (tags) em services
-- Data: 16 de Dezembro de 2026
-- ==============================================================================

ALTER TABLE public.services
ADD COLUMN IF NOT EXISTS eyebrow TEXT NULL,
ADD COLUMN IF NOT EXISTS tags TEXT[] NULL;

COMMENT ON COLUMN public.services.eyebrow IS 'Micro-título editorial em caixa alta exibido acima do nome do serviço (ex: PROTEÇÃO DO MOTOR)';
COMMENT ON COLUMN public.services.tags IS 'Lista de peças ou sub-serviços incluídos para exibição em chips e SEO Local';

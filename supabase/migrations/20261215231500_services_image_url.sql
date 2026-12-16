-- ==============================================================================
-- Migration: Foto Ilustrativa no Catálogo de Serviços (image_url)
-- Data: 15 de Dezembro de 2026
-- ==============================================================================

ALTER TABLE public.services
ADD COLUMN IF NOT EXISTS image_url TEXT NULL;

COMMENT ON COLUMN public.services.image_url IS 'URL pública da foto ilustrativa do serviço armazenada no bucket establishment-photos (pasta services/{tenantId}/)';

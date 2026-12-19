-- ==============================================================================
-- Migration: Garante colunas de site e enriquecimento em prospecting_leads
-- Data: 19 de Dezembro de 2026
-- ==============================================================================

ALTER TABLE public.prospecting_leads
ADD COLUMN IF NOT EXISTS website TEXT NULL,
ADD COLUMN IF NOT EXISTS has_website BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS region TEXT NULL,
ADD COLUMN IF NOT EXISTS photo_url TEXT NULL,
ADD COLUMN IF NOT EXISTS photo_urls JSONB NULL,
ADD COLUMN IF NOT EXISTS place_types TEXT[] NULL,
ADD COLUMN IF NOT EXISTS primary_type TEXT NULL,
ADD COLUMN IF NOT EXISTS detected_niche TEXT NULL;

UPDATE public.prospecting_leads
SET has_website = (website IS NOT NULL AND BTRIM(website) <> '')
WHERE has_website IS DISTINCT FROM (website IS NOT NULL AND BTRIM(website) <> '');

COMMENT ON COLUMN public.prospecting_leads.website IS 'URL oficial do site/rede social retornada pela Google Places API (websiteUri)';
COMMENT ON COLUMN public.prospecting_leads.has_website IS 'Indica se o lead possui link de website cadastrado no Google Places';

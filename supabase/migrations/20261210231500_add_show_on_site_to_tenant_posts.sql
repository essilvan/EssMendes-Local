-- ==============================================================================
-- Migration: Controle de Visibilidade na Vitrine (show_on_site) em tenant_posts
-- Permite manter posts apenas no painel para exportacao ao Google Meu Negocio
-- ==============================================================================

ALTER TABLE public.tenant_posts
ADD COLUMN IF NOT EXISTS show_on_site BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_tenant_posts_show_on_site
  ON public.tenant_posts(tenant_id, show_on_site, is_active);

-- Atualiza politica de leitura publica para respeitar show_on_site = true
DROP POLICY IF EXISTS "Public can view active tenant posts" ON public.tenant_posts;
CREATE POLICY "Public can view active tenant posts"
ON public.tenant_posts FOR SELECT
TO anon, authenticated
USING (is_active = true AND show_on_site = true);

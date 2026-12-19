import type { MetadataRoute } from 'next';
import { createClient } from '@/lib/supabase/server';
import { extractTenantNiche, getTenantPublicUrl } from '@/utils/tenant-url';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://essmendes.com.br';

  try {
    const supabase = await createClient();
    const { data: tenants, error } = await supabase
      .from('tenants')
      .select('slug, niche, theme_niche, theme_settings, updated_at, created_at')
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('[sitemap] Erro ao buscar tenants no Supabase:', error);
    }

    const tenantEntries: MetadataRoute.Sitemap = (tenants || [])
      .filter((t) => Boolean(t.slug))
      .map((t) => ({
        url: getTenantPublicUrl(t.slug, extractTenantNiche(t)),
        lastModified: t.updated_at ? new Date(t.updated_at) : new Date(t.created_at || Date.now()),
        changeFrequency: 'weekly',
        priority: 0.8,
      }));

    return [
      {
        url: baseUrl,
        lastModified: new Date(),
        changeFrequency: 'daily',
        priority: 1.0,
      },
      {
        url: `${baseUrl}/diagnostico`,
        lastModified: new Date(),
        changeFrequency: 'weekly',
        priority: 0.9,
      },
      ...tenantEntries,
    ];
  } catch (err) {
    console.error('[sitemap] Falha ao gerar sitemap dinâmico:', err);
    return [
      {
        url: baseUrl,
        lastModified: new Date(),
        changeFrequency: 'daily',
        priority: 1.0,
      },
    ];
  }
}

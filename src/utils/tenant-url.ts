/**
 * Domínio oficial para estabelecimentos do nicho automotivo / oficinas.
 */
export const AUTOMOTIVE_SHOWCASE_DOMAIN = "oficinatec.com.br";

/**
 * Domínio oficial para os demais nichos (pizzaria, restaurante, barbearia, clínica, etc.).
 */
export const DEFAULT_SHOWCASE_DOMAIN = "essmendes.com.br";

/**
 * Alias mantido por compatibilidade.
 */
export const PUBLIC_SHOWCASE_DOMAIN = DEFAULT_SHOWCASE_DOMAIN;

/**
 * Retorna true apenas para nichos automotivos / oficinas mecânicas.
 */
export function isAutomotiveDomainNiche(niche?: string | null): boolean {
  const norm = String(niche || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (!norm) return false;
  return /(^auto$|^automotive$|^automotivo$|auto_center|autocenter|oficina|mecan|funilar|estetica.?automot|centro.?automot|borracharia|retifica|auto.?eletric)/.test(
    norm
  );
}

/**
 * Extrai o nicho mais específico disponível a partir dos registros de tenant e profile.
 */
export function extractTenantNiche(
  tenant?: Record<string, any> | null,
  profile?: Record<string, any> | null
): string {
  return String(
    tenant?.niche ||
      tenant?.theme_niche ||
      tenant?.theme_settings?.niche ||
      tenant?.category ||
      tenant?.segment ||
      profile?.business_category ||
      profile?.template_id ||
      ""
  ).trim();
}

/**
 * Retorna o domínio base da vitrine conforme o nicho:
 * - Automotivo / oficina -> oficinatec.com.br
 * - Qualquer outro nicho -> essmendes.com.br
 */
export function getTenantBaseDomain(niche?: string | null): string {
  return isAutomotiveDomainNiche(niche)
    ? AUTOMOTIVE_SHOWCASE_DOMAIN
    : DEFAULT_SHOWCASE_DOMAIN;
}

/**
 * Retorna a URL pública oficial do tenant no subdomínio correspondente ao nicho:
 * - Automotivo: https://${slug}.oficinatec.com.br
 * - Outros nichos: https://${slug}.essmendes.com.br
 */
export function getTenantPublicUrl(
  slug: string,
  niche?: string | null,
  path: string = ""
): string {
  const cleanSlug = String(slug || "").trim();
  let resolvedNiche = niche;
  let resolvedPath = path;

  // Compatibilidade caso o 2º argumento seja um path ou hash (ex: "#produtos")
  if (
    typeof niche === "string" &&
    (niche.startsWith("/") || niche.startsWith("#")) &&
    !path
  ) {
    resolvedPath = niche;
    resolvedNiche = undefined;
  }

  const domain = getTenantBaseDomain(resolvedNiche);
  const cleanPath = resolvedPath
    ? resolvedPath.startsWith("/") || resolvedPath.startsWith("#")
      ? resolvedPath
      : `/${resolvedPath}`
    : "";
  return `https://${cleanSlug}.${domain}${cleanPath}`;
}

/**
 * Retorna o texto formatado para exibição do subdomínio:
 * ${slug}.oficinatec.com.br ou ${slug}.essmendes.com.br
 */
export function getTenantDisplayDomain(
  slug: string,
  niche?: string | null
): string {
  const cleanSlug = String(slug || "").trim();
  return `${cleanSlug}.${getTenantBaseDomain(niche)}`;
}

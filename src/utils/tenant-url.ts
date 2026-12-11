/**
 * Domínio comercial principal das vitrines públicas multi-tenant.
 */
export const PUBLIC_SHOWCASE_DOMAIN = "oficinatec.com.br";

/**
 * Retorna a URL pública oficial do tenant no formato de subdomínio de produção:
 * https://${slug}.oficinatec.com.br
 */
export function getTenantPublicUrl(slug: string, path: string = ""): string {
  const cleanSlug = slug.trim();
  const cleanPath = path
    ? path.startsWith("/") || path.startsWith("#")
      ? path
      : `/${path}`
    : "";
  return `https://${cleanSlug}.${PUBLIC_SHOWCASE_DOMAIN}${cleanPath}`;
}

/**
 * Retorna o texto oficial formatado para exibição do subdomínio:
 * ${slug}.oficinatec.com.br
 */
export function getTenantDisplayDomain(slug: string): string {
  const cleanSlug = slug.trim();
  return `${cleanSlug}.${PUBLIC_SHOWCASE_DOMAIN}`;
}

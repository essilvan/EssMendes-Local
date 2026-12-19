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

const AUTOMOTIVE_NICHE_KEYWORDS = [
  "auto",
  "oficina",
  "mecanic",
  "mecanica",
  "mechanic",
  "centro automotivo",
  "auto center",
  "auto centro",
  "funilaria",
  "pintura",
  "estetica automotiva",
  "pneu",
  "freio",
  "embreagem",
  "troca de oleo",
  "multimarcas",
  "veiculo",
  "carro",
  "moto",
  "car_dealership",
  "dealership",
  "concessionaria",
  "guincho",
  "reboque",
  "towing",
  "borracharia",
  "retifica",
];

const AUTOMOTIVE_NAME_FALLBACK_KEYWORDS = [
  "auto center",
  "auto centro",
  "autocenter",
  "oficina",
  "mecanic",
  "funilaria",
  "multimarcas",
  "veiculos",
  "motors",
  "pneus",
  "car center",
];

const GENERIC_NICHES = new Set([
  "",
  "default",
  "general",
  "servicos",
  "services",
  "retail_default",
  "comercio",
]);

function normalizeText(raw?: string | null): string {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Retorna true apenas para nichos automotivos / oficinas / veículos.
 * Usa normalização sem acentos + busca por palavra-chave (.includes).
 * Quando o nicho é ausente ou genérico, aceita `name` como fallback opcional.
 */
export function isAutomotiveDomainNiche(
  niche?: string | null,
  name?: string | null
): boolean {
  const normNiche = normalizeText(niche);

  if (normNiche) {
    if (AUTOMOTIVE_NICHE_KEYWORDS.some((kw) => normNiche.includes(kw))) {
      return true;
    }
    if (!GENERIC_NICHES.has(normNiche)) {
      return false;
    }
  }

  const normName = normalizeText(name);
  if (normName) {
    if (
      AUTOMOTIVE_NAME_FALLBACK_KEYWORDS.some((kw) => normName.includes(kw)) ||
      /\bcar\b/.test(normName)
    ) {
      return true;
    }
  }

  return false;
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
      tenant?.business_category ||
      tenant?.segment ||
      profile?.business_category ||
      profile?.template_id ||
      ""
  ).trim();
}

/**
 * Retorna o domínio base da vitrine conforme o nicho (e opcionalmente o nome como fallback):
 * - Automotivo / oficina / veículos -> oficinatec.com.br
 * - Qualquer outro nicho -> essmendes.com.br
 */
export function getTenantBaseDomain(
  niche?: string | null,
  name?: string | null
): string {
  return isAutomotiveDomainNiche(niche, name)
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
  path: string = "",
  name?: string | null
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

  const domain = getTenantBaseDomain(resolvedNiche, name);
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
  niche?: string | null,
  name?: string | null
): string {
  const cleanSlug = String(slug || "").trim();
  return `${cleanSlug}.${getTenantBaseDomain(niche, name)}`;
}

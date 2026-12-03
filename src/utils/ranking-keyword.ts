import { extractNeighborhoodAndCity } from "@/utils/address";

const NICHE_SEARCH_TERMS: Record<string, string> = {
  automotive: "oficina mecânica",
  auto: "oficina mecânica",
  automotivo: "oficina mecânica",
  mechanic: "oficina mecânica",
  car_dealership: "revenda de veículos seminovos",
  towing: "guincho 24 horas",
  petshop: "pet shop",
  restaurant: "restaurante",
  gastronomia: "restaurante",
  food: "restaurante",
  barbearia: "barbearia",
  estetica_saude: "clínica de estética",
  health_beauty: "clínica de estética",
  confeitaria: "confeitaria",
  bakery: "confeitaria",
  moveis: "loja de móveis",
};

/**
 * Monta automaticamente a palavra-chave padrão de busca local:
 * "{nicho/categoria} em {bairro/cidade}" (ex: "oficina mecânica em Taguatinga, Brasília - DF")
 */
export function buildDefaultRankingKeyword(params: {
  niche?: string | null;
  category?: string | null;
  address?: string | null;
  storeName?: string | null;
}): string {
  const nicheKey = String(params.niche || "")
    .trim()
    .toLowerCase();
  const nicheTerm =
    NICHE_SEARCH_TERMS[nicheKey] ||
    (params.category && params.category.trim().length > 2
      ? params.category.trim().toLowerCase()
      : "") ||
    (params.storeName ? params.storeName.trim() : "serviços locais");

  const location = extractNeighborhoodAndCity(params.address || "");
  if (location) {
    return `${nicheTerm} em ${location}`;
  }
  return nicheTerm;
}

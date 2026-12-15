import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { generateContentWithGemini, extractValidJson } from "@/lib/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export interface RegionalDemandReport {
  estimatedMonthlySearches: string;
  demandScore: number;
  demandLabel: "Alta Procura" | "Procura Moderada" | "Nicho Específico";
  demandLevel: "Alta" | "Média" | "Baixa";
  buyerIntent: string;
  missedOpportunitiesMonthly: string;
  top3TrafficShare: string;
  ambiguityWarning?: string | null;
  suggestedCorrectedQuery?: string | null;
  relatedKeywords: string[];
  googleSuggestActive: boolean;
  googleSuggestExactMatch: boolean;
  googleSuggestTerms: string[];
  fromCache?: boolean;
}

const DEMAND_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

interface CachedDemandEntry {
  report: RegionalDemandReport;
  expiresAt: number;
}

const globalForDemandCache = globalThis as unknown as {
  __essmendesRegionalDemandCache?: Map<string, CachedDemandEntry>;
};

const regionalDemandMemoryCache: Map<string, CachedDemandEntry> =
  globalForDemandCache.__essmendesRegionalDemandCache || new Map();
globalForDemandCache.__essmendesRegionalDemandCache = regionalDemandMemoryCache;

function buildDemandCacheKey(query: string, city: string): string {
  const normQuery = String(query || "").toLowerCase().trim().replace(/\s+/g, " ");
  const normCity = String(city || "brasil").toLowerCase().trim().replace(/\s+/g, " ");
  return `${normQuery}::${normCity}`;
}

function getCachedDemandReport(cacheKey: string): RegionalDemandReport | null {
  const entry = regionalDemandMemoryCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    regionalDemandMemoryCache.delete(cacheKey);
    return null;
  }
  return { ...entry.report, fromCache: true };
}

function setCachedDemandReport(cacheKey: string, report: RegionalDemandReport): void {
  if (regionalDemandMemoryCache.size > 500) {
    const firstKey = regionalDemandMemoryCache.keys().next().value;
    if (firstKey) regionalDemandMemoryCache.delete(firstKey);
  }
  regionalDemandMemoryCache.set(cacheKey, {
    report,
    expiresAt: Date.now() + DEMAND_CACHE_TTL_MS,
  });
}

function extractCityFromAddress(address?: string | null, fallbackCity?: string | null): string {
  if (fallbackCity && fallbackCity.trim().length >= 2) {
    return fallbackCity.trim();
  }
  const clean = String(address || "").trim();
  if (!clean) return "Brasil";
  const parts = clean
    .split(/[-–,]/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 3 && !/^\d{5}-?\d{3}$/.test(p) && !/^brasil$/i.test(p));
  if (parts.length >= 2) {
    return `${parts[parts.length - 2]} - ${parts[parts.length - 1]}`.slice(0, 60);
  }
  return parts[0]?.slice(0, 60) || "Brasil";
}

export interface RankingCompetitor {
  position: number;
  name: string;
  rating: number | null;
  user_ratings_total: number;
  reviews_count?: number;
  place_id: string | null;
  is_client: boolean;
  is_current_store?: boolean;
}

export interface GoogleRankingRecord {
  id: string;
  store_id: string;
  keyword: string;
  position: number | null;
  top_competitors: RankingCompetitor[];
  checked_at: string;
}

function normalizeText(value?: string | null): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePlaceId(id?: string | null): string {
  return String(id || "")
    .replace(/^places\//i, "")
    .trim();
}

function normalizeStoreNameForMatch(value?: string | null): string {
  const base = normalizeText(value);
  if (!base) return "";
  const stripped = base
    .replace(
      /\b(ltda|me|epp|eireli|s a|sa|e direcao|direcao hidraulica|direcao|auto center|autocenter|centro automotivo|oficina mecanica|mecanica|servicos automotivos|comercio|pecas e servicos|e servicos|automotiva|automotivo)\b/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
  return stripped.length >= 4 ? stripped : base;
}

function namesMatch(candidateName: string, targetName: string): boolean {
  const aRaw = normalizeText(candidateName);
  const bRaw = normalizeText(targetName);
  if (!aRaw || !bRaw) return false;
  if (aRaw === bRaw) return true;
  if (aRaw.length >= 5 && bRaw.length >= 5 && (aRaw.includes(bRaw) || bRaw.includes(aRaw))) {
    return true;
  }

  const a = normalizeStoreNameForMatch(candidateName);
  const b = normalizeStoreNameForMatch(targetName);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) {
    return true;
  }

  const stopWords = new Set(["de", "da", "do", "das", "dos", "e", "em", "na", "no", "para", "com", "auto", "car"]);
  const tokensA = a.split(" ").filter((t) => t.length >= 3 && !stopWords.has(t));
  const tokensB = b.split(" ").filter((t) => t.length >= 3 && !stopWords.has(t));
  if (tokensA.length >= 2 && tokensB.length >= 2) {
    const setA = new Set(tokensA);
    const setB = new Set(tokensB);
    let overlap = 0;
    for (const t of setB) {
      if (setA.has(t)) overlap++;
    }
    const minLen = Math.min(setA.size, setB.size);
    if (overlap >= 2 && overlap / minLen >= 0.75) {
      return true;
    }
  }

  return false;
}

/**
 * Remove expressões relativas de GPS que confundem a busca de servidor no Google Places
 * (ex: "perto de mim", "próximo a mim", "aqui perto", "na região").
 */
function normalizePlacesSearchQuery(rawQuery: string): string {
  let cleaned = String(rawQuery || "")
    .replace(/\b(perto\s+de\s+mim|pr[oó]ximo\s+[aà]\s+mim|pr[oó]ximo\s+de\s+mim|aqui\s+perto|na\s+regi[aã]o|perto\s+daqui|pr[oó]ximo\s+daqui|aberto\s+agora|or[cç]amento\s+whatsapp)\b/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,-]+|[\s,-]+$/g, "")
    .trim();

  // Remove palavras consecutivas duplicadas (ex: "taguatinga taguatinga")
  const words = cleaned.split(" ");
  const dedupedWords: string[] = [];
  for (const w of words) {
    const prev = dedupedWords[dedupedWords.length - 1];
    if (!prev || normalizeText(prev) !== normalizeText(w)) {
      dedupedWords.push(w);
    }
  }
  cleaned = dedupedWords.join(" ").trim();

  return cleaned.length >= 3 ? cleaned : rawQuery.trim();
}

/**
 * Sanitiza um chip de busca relacionada garantindo ausência de palavras repetidas,
 * redundâncias ("troca de trocar", "perto de mim") ou concatenações mecânicas.
 */
function sanitizeRelatedKeyword(term: string): string | null {
  let cleaned = String(term || "")
    .replace(/\b(perto\s+de\s+mim|pr[oó]ximo\s+[aà]\s+mim|pr[oó]ximo\s+de\s+mim|aqui\s+perto|na\s+regi[aã]o|aberto\s+agora|or[cç]amento\s+whatsapp)\b/gi, " ")
    .replace(/\b(troca\s+de\s+trocar|trocar\s+troca\s+de|conserto\s+de\s+consertar|reparo\s+de\s+reparar|manuten[cç][aã]o\s+de\s+manuten[cç][aã]o)\b/gi, (m) =>
      m.toLowerCase().startsWith("troca")
        ? "troca de"
        : m.toLowerCase().startsWith("conserto")
        ? "conserto de"
        : m.toLowerCase().startsWith("reparo")
        ? "reparo de"
        : "manutenção de"
    )
    .replace(/\s+/g, " ")
    .replace(/^[\s,-]+|[\s,-]+$/g, "")
    .trim();

  if (cleaned.length < 5) return null;

  // Remove palavras consecutivas repetidas e detecta palavras significativas duplicadas no mesmo chip
  const tokens = cleaned.split(" ");
  const resultTokens: string[] = [];
  const seenSignificant = new Set<string>();
  const stopWords = new Set(["de", "da", "do", "das", "dos", "e", "em", "na", "no", "para", "com", "por", "a", "o", "df", "sp", "rj", "mg", "go"]);

  for (const token of tokens) {
    const norm = normalizeText(token);
    if (!norm) continue;
    const prev = resultTokens[resultTokens.length - 1];
    if (prev && normalizeText(prev) === norm) continue;
    if (norm.length >= 4 && !stopWords.has(norm)) {
      // Evita radical repetido como "troca" + "trocar" ou "embreagem" + "embreagem"
      const stem = norm.slice(0, Math.min(norm.length, 5));
      if (seenSignificant.has(norm) || seenSignificant.has(stem)) {
        continue;
      }
      seenSignificant.add(norm);
      seenSignificant.add(stem);
    }
    resultTokens.push(token);
  }

  const finalTerm = resultTokens.join(" ").trim();
  return finalTerm.length >= 5 ? finalTerm : null;
}

/**
 * Extrai o serviço base limpo e a cidade/bairro curto para gerar variações naturais sem duplicação.
 */
function extractBaseServiceAndLocation(cleanQuery: string, city: string): {
  baseService: string;
  shortLocation: string;
} {
  const shortCityRaw = String(city || "")
    .split(/[-–,/]/)[0]
    .trim();
  const shortLocation =
    shortCityRaw && shortCityRaw.toLowerCase() !== "brasil" ? shortCityRaw : "";

  let service = cleanQuery;
  if (shortLocation) {
    const escapedCity = shortLocation.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    service = service.replace(new RegExp(`\\b(em\\s+)?${escapedCity}(\\s+df|\\s+sp|\\s+rj|\\s+go|\\s+mg)?\\b`, "gi"), " ");
  }

  service = service
    .replace(
      /\b(trocar|troca\s+de|consertar|conserto\s+de|reparar|reparo\s+de|manutencao\s+de|manutenção\s+de|melhor|preco|preço|valor|oficina\s+especializada\s+em|oficina\s+de|oficina|mecanica|mecânica)\b/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .replace(/^[\s,-]+|[\s,-]+$/g, "")
    .trim();

  if (service.length < 3) {
    service = cleanQuery;
  }

  return { baseService: service, shortLocation };
}

/**
 * Resolve coordenadas (lat, lng) da loja para locationBias (10 km):
 * 1) Banco (tenant_profiles / tenants)
 * 2) Google Place Details pelo place_id cadastrado
 * 3) Fallback de geocodificação rápida pela cidade/endereço
 */
async function resolveStoreCoordinates(params: {
  apiKey: string;
  tenantData: Record<string, any>;
  profileData: Record<string, any>;
  targetPlaceId: string;
  targetStoreAddress: string;
  targetCity: string;
}): Promise<{ lat: number; lng: number } | null> {
  const { apiKey, tenantData, profileData, targetPlaceId, targetStoreAddress, targetCity } = params;

  const latCandidates = [
    profileData.latitude,
    profileData.lat,
    tenantData.latitude,
    tenantData.lat,
  ];
  const lngCandidates = [
    profileData.longitude,
    profileData.lng,
    tenantData.longitude,
    tenantData.lng,
  ];

  const lat = latCandidates.map(Number).find((v) => Number.isFinite(v) && Math.abs(v) > 0.01);
  const lng = lngCandidates.map(Number).find((v) => Number.isFinite(v) && Math.abs(v) > 0.01);

  if (lat !== undefined && lng !== undefined) {
    return { lat, lng };
  }

  // Fallback 1: Place Details pelo place_id da empresa
  if (targetPlaceId) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(
        `https://places.googleapis.com/v1/places/${encodeURIComponent(targetPlaceId)}`,
        {
          method: "GET",
          signal: controller.signal,
          headers: {
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "location",
          },
        }
      );
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const pLat = Number(data?.location?.latitude);
        const pLng = Number(data?.location?.longitude);
        if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
          return { lat: pLat, lng: pLng };
        }
      }
    } catch {
      // ignora e tenta fallback por cidade
    } finally {
      clearTimeout(timer);
    }
  }

  // Fallback 2: busca coordenadas da cidade/endereço
  const locationQuery = targetStoreAddress || (targetCity !== "Brasil" ? targetCity : "");
  if (locationQuery) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": "places.location",
        },
        body: JSON.stringify({
          textQuery: locationQuery,
          languageCode: "pt-BR",
          regionCode: "BR",
          maxResultCount: 1,
        }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const pLat = Number(data?.places?.[0]?.location?.latitude);
        const pLng = Number(data?.places?.[0]?.location?.longitude);
        if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
          return { lat: pLat, lng: pLng };
        }
      }
    } catch {
      // ignora
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

/**
 * Consulta o endpoint público de sugestões do Google Brasil:
 * verifica se o termo exato aparece nas sugestões reais e coleta até 6 variações relacionadas da região.
 */
async function fetchGoogleBrasilSuggestions(query: string): Promise<{
  exactMatch: boolean;
  suggestions: string[];
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=pt-BR&gl=br&ie=utf-8&oe=utf-8&q=${encodeURIComponent(
      query
    )}`;
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*",
      },
    });
    if (!res.ok) return { exactMatch: false, suggestions: [] };
    const data = await res.json().catch(() => null);
    const rawList: unknown[] = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
    const normalizedQuery = normalizeText(query);
    let exactMatch = false;
    const unique: string[] = [];

    for (const item of rawList) {
      if (typeof item !== "string") continue;
      const clean = item.trim();
      if (!clean) continue;
      const normItem = normalizeText(clean);
      if (normItem === normalizedQuery) {
        exactMatch = true;
        continue;
      }
      if (!unique.some((u) => normalizeText(u) === normItem)) {
        unique.push(clean);
      }
      if (unique.length >= 6) break;
    }

    return { exactMatch, suggestions: unique };
  } catch (err) {
    console.warn("[/api/check-ranking] Google Suggest indisponível:", err);
    return { exactMatch: false, suggestions: [] };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Extrai termo sugerido entre aspas de uma mensagem de ambiguidade (para botão de 1 clique).
 */
function extractSuggestedQueryFromWarning(warning?: string | null): string | null {
  if (!warning) return null;
  const match = warning.match(/['"“]([^'"”]{4,80})['"”]/);
  return match?.[1]?.trim() || null;
}

/**
 * Fallback determinístico e calibrado de demanda regional baseado no Google Suggest + Top 20 + Top 5 reviews.
 */
function buildFallbackDemandReport(params: {
  keyword: string;
  city: string;
  businessNiche: string;
  googleSuggestExactMatch: boolean;
  googleSuggestTerms: string[];
  totalCompetitors: number;
  top5ReviewsSum: number;
  totalTop20Reviews: number;
}): RegionalDemandReport {
  const {
    keyword,
    googleSuggestExactMatch,
    googleSuggestTerms,
    totalCompetitors,
    top5ReviewsSum,
  } = params;

  // Score calibrado (0..100) combinando Google Suggest + competitividade do Top 20 + volume de reviews do Top 5
  let score = 22;
  if (googleSuggestExactMatch) score += 22;
  score += Math.min(googleSuggestTerms.length * 5, 22);
  score += Math.min(Math.round((totalCompetitors / 20) * 16), 16);
  if (top5ReviewsSum >= 2500) score += 18;
  else if (top5ReviewsSum >= 1000) score += 14;
  else if (top5ReviewsSum >= 400) score += 10;
  else if (top5ReviewsSum >= 120) score += 6;
  const demandScore = Math.max(15, Math.min(96, score));

  const demandLabel: "Alta Procura" | "Procura Moderada" | "Nicho Específico" =
    demandScore >= 68
      ? "Alta Procura"
      : demandScore >= 42
      ? "Procura Moderada"
      : "Nicho Específico";

  const demandLevel: "Alta" | "Média" | "Baixa" =
    demandLabel === "Alta Procura"
      ? "Alta"
      : demandLabel === "Procura Moderada"
      ? "Média"
      : "Baixa";

  const minSearches =
    demandScore >= 75 ? 320 : demandScore >= 60 ? 220 : demandScore >= 42 ? 120 : 50;
  const maxSearches =
    demandScore >= 75 ? 520 : demandScore >= 60 ? 370 : demandScore >= 42 ? 230 : 110;

  const minTop3 = Math.round(minSearches * 0.62);
  const maxTop3 = Math.round(maxSearches * 0.68);

  const lower = normalizeText(keyword);
  let buyerIntent = "Procura comercial local com intenção de orçamento";
  if (/(freio|pastilha|disco|embreagem|guincho|socorro|bateria|pane)/.test(lower)) {
    buyerIntent = "Alta urgência — troca/reparo imediato";
  } else if (/(oleo|revisao|alinhamento|balanceamento|suspensao|amortecedor|ar condicionado|oficina|mecanica)/.test(lower)) {
    buyerIntent = "Manutenção preventiva e agendamento próximo";
  } else if (/(restaurante|bar|pizza|churrasco|cerveja)/.test(lower)) {
    buyerIntent = "Decisão rápida de consumo / ida ao local";
  } else if (/(pet|veterinar|banho|tosa)/.test(lower)) {
    buyerIntent = "Cuidado recorrente e agendamento local";
  }

  const { baseService, shortLocation } = extractBaseServiceAndLocation(
    keyword,
    params.city
  );
  const locSuffix = shortLocation ? ` ${shortLocation}` : "";

  const naturalTemplates = [
    `troca de ${baseService}${locSuffix}`,
    `oficina especializada em ${baseService}${locSuffix}`,
    `conserto de ${baseService}${locSuffix}`,
    `manutenção de ${baseService}${locSuffix}`,
    `mecânica ${baseService}${locSuffix}`,
    `revisão de ${baseService}${locSuffix}`,
  ];

  const mergedKeywords = Array.from(
    new Set(
      [...googleSuggestTerms, ...naturalTemplates]
        .map((k) => sanitizeRelatedKeyword(k))
        .filter((k): k is string => Boolean(k) && normalizeText(k) !== lower)
    )
  ).slice(0, 5);

  const missedOpportunitiesMonthly = `~${minTop3} a ${maxTop3} cliques/mês vão para o Top 3`;

  return {
    estimatedMonthlySearches: `${minSearches} a ${maxSearches} buscas/mês`,
    demandScore,
    demandLabel,
    demandLevel,
    buyerIntent,
    missedOpportunitiesMonthly,
    top3TrafficShare: missedOpportunitiesMonthly,
    ambiguityWarning: null,
    suggestedCorrectedQuery: null,
    relatedKeywords: mergedKeywords,
    googleSuggestActive: googleSuggestExactMatch || googleSuggestTerms.length > 0,
    googleSuggestExactMatch,
    googleSuggestTerms,
    fromCache: false,
  };
}

/**
 * Análise Estruturada e Determinística (temperature: 0.1) via Gemini com cache de 7 dias.
 */
async function buildRegionalDemandReport(params: {
  keyword: string;
  city: string;
  storeAddress: string;
  businessNiche: string;
  googleSuggestExactMatch: boolean;
  googleSuggestTerms: string[];
  rawPlaces: any[];
}): Promise<RegionalDemandReport> {
  const {
    keyword,
    city,
    storeAddress,
    businessNiche,
    googleSuggestExactMatch,
    googleSuggestTerms,
    rawPlaces,
  } = params;

  const cacheKey = buildDemandCacheKey(keyword, city);
  const cached = getCachedDemandReport(cacheKey);
  if (cached) {
    return cached;
  }

  const totalTop20Reviews = rawPlaces.reduce(
    (sum, p) => sum + Number(p?.userRatingCount || 0),
    0
  );
  const top5 = rawPlaces.slice(0, 5);
  const top5ReviewsSum = top5.reduce(
    (sum, p) => sum + Number(p?.userRatingCount || 0),
    0
  );
  const top10Names = rawPlaces
    .slice(0, 10)
    .map((p, idx) => `#${idx + 1} ${String(p?.displayName?.text || "Estabelecimento").trim()} (${Number(p?.userRatingCount || 0)} av.)`)
    .join("; ");

  const fallback = buildFallbackDemandReport({
    keyword,
    city,
    businessNiche,
    googleSuggestExactMatch,
    googleSuggestTerms,
    totalCompetitors: rawPlaces.length,
    top5ReviewsSum,
    totalTop20Reviews,
  });

  if (!process.env.GEMINI_API_KEY) {
    setCachedDemandReport(cacheKey, fallback);
    return fallback;
  }

  const prompt = `Você é um analista sênior de SEO Local e Inteligência Comercial do Google Brasil.
Analise os dados reais abaixo e retorne ESTRITAMENTE um JSON válido em Português do Brasil (PT-BR), com estimativas conservadoras, realistas e coerentes para apresentação comercial.

DADOS REAIS COLETADOS:
- Termo pesquisado: "${keyword}"
- Nicho/Segmento da empresa analisada: "${businessNiche || "Negócio Local"}"
- Cidade / Região: "${city}" (Endereço completo: "${storeAddress || city}")
- Termo exato presente no Google Suggest Brasil: ${googleSuggestExactMatch ? "SIM" : "NÃO"}
- Sugestões reais do Google Suggest Brasil (${googleSuggestTerms.length}): ${
    googleSuggestTerms.length > 0
      ? googleSuggestTerms.join(" | ")
      : "nenhuma sugestão retornada"
  }
- Total de concorrentes encontrados no Top 20 do Google Maps: ${rawPlaces.length}
- Soma total de avaliações dos Top 5 concorrentes: ${top5ReviewsSum} avaliações (Soma Top 20: ${totalTop20Reviews})
- Top 10 estabelecimentos retornados pelo Google Maps para este termo: ${top10Names || "nenhum"}

REGRAS ESTRITAS:
1. "estimatedMonthlySearches": faixa realista e conservadora de buscas/mês na região (ex: "240 a 390 buscas/mês"). Nunca inflacione nem use zero.
2. "demandScore": inteiro de 0 a 100 representando a força da demanda local baseado no Google Suggest + competitividade do Top 20 + volume de avaliações do Top 5.
3. "demandLabel": EXATAMENTE uma das opções: "Alta Procura", "Procura Moderada" ou "Nicho Específico".
4. "buyerIntent": descrição curta e comercial da intenção do cliente (ex: "Alta urgência — troca/reparo imediato").
5. "missedOpportunitiesMonthly": estimativa comercial de clientes/cliques mensais absorvidos pelos 3 primeiros colocados no Maps (ex: "~170 a 260 cliques/mês vão para o Top 3").
6. "ambiguityWarning": verifique os nomes dos Top 10 estabelecimentos retornados pelo Google Maps acima. Se a maioria NÃO pertencer ao nicho "${businessNiche || "Negócio Local"}" (por exemplo, pesquisar "disco taguatinga" numa oficina mecânica e o Maps retornar lojas de vinil/música ou restaurantes), preencha com um aviso curto sugerindo o termo correto entre aspas simples (ex: "Termo amplo: tente 'disco de freio taguatinga' para ver concorrentes automotivos"). Se os concorrentes forem do mesmo nicho, retorne null.
7. "suggestedCorrectedQuery": se ambiguityWarning for preenchido, informe APENAS o termo corrigido curto pronto para busca (ex: "disco de freio taguatinga"); caso contrário, null.
8. "relatedKeywords": array com EXATAMENTE 5 termos locais naturais e de alta conversão em PT-BR a partir do SERVIÇO BASE + BAIRRO/CIDADE (ex: para embreagem em Taguatinga: ["troca de embreagem taguatinga", "oficina especializada em embreagem taguatinga", "conserto de embreagem taguatinga df", "kit embreagem instalado taguatinga", "mecânica câmbio e embreagem taguatinga"]). PROIBIDO incluir "perto de mim", "próximo a mim", "aqui perto" ou repetir palavras consecutivas/redundantes (ex: nunca escreva "troca de trocar").

FORMATO EXATO DO JSON:
{
  "estimatedMonthlySearches": "...",
  "demandScore": 72,
  "demandLabel": "Alta Procura",
  "buyerIntent": "...",
  "missedOpportunitiesMonthly": "...",
  "ambiguityWarning": null,
  "suggestedCorrectedQuery": null,
  "relatedKeywords": ["...", "...", "...", "...", "..."]
}`;

  try {
    const rawText = await generateContentWithGemini(prompt, {
      temperature: 0.1,
      maxOutputTokens: 600,
      responseMimeType: "application/json",
      timeoutMs: 9000,
    });

    const parsed = extractValidJson(rawText, {});

    const rawScore = Number(parsed?.demandScore);
    const demandScore = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(100, Math.round(rawScore)))
      : fallback.demandScore;

    const rawLabel = String(parsed?.demandLabel || "").trim().toLowerCase();
    const demandLabel: "Alta Procura" | "Procura Moderada" | "Nicho Específico" =
      rawLabel.includes("alta")
        ? "Alta Procura"
        : rawLabel.includes("nicho") || rawLabel.includes("espec") || rawLabel.includes("baix")
        ? "Nicho Específico"
        : rawLabel.includes("moder") || rawLabel.includes("méd") || rawLabel.includes("med")
        ? "Procura Moderada"
        : fallback.demandLabel;

    const demandLevel: "Alta" | "Média" | "Baixa" =
      demandLabel === "Alta Procura"
        ? "Alta"
        : demandLabel === "Procura Moderada"
        ? "Média"
        : "Baixa";

    const rawRelated = Array.isArray(parsed?.relatedKeywords)
      ? parsed.relatedKeywords
          .filter((k: unknown): k is string => typeof k === "string" && k.trim().length >= 3)
          .map((k: string) => k.trim())
      : [];

    const mergedRelated = Array.from(
      new Set(
        [...rawRelated, ...googleSuggestTerms, ...fallback.relatedKeywords]
          .map((k) => sanitizeRelatedKeyword(k))
          .filter(
            (k): k is string =>
              Boolean(k) && normalizeText(k) !== normalizeText(keyword)
          )
      )
    ).slice(0, 5);

    const missedOpportunitiesMonthly =
      typeof parsed?.missedOpportunitiesMonthly === "string" &&
      parsed.missedOpportunitiesMonthly.trim().length >= 5
        ? parsed.missedOpportunitiesMonthly.trim()
        : fallback.missedOpportunitiesMonthly;

    const ambiguityWarning =
      typeof parsed?.ambiguityWarning === "string" &&
      parsed.ambiguityWarning.trim().length >= 8 &&
      parsed.ambiguityWarning.trim().toLowerCase() !== "null"
        ? parsed.ambiguityWarning.trim()
        : null;

    const suggestedCorrectedQuery =
      ambiguityWarning
        ? (typeof parsed?.suggestedCorrectedQuery === "string" &&
          parsed.suggestedCorrectedQuery.trim().length >= 3 &&
          parsed.suggestedCorrectedQuery.trim().toLowerCase() !== "null"
            ? parsed.suggestedCorrectedQuery.trim()
            : extractSuggestedQueryFromWarning(ambiguityWarning))
        : null;

    const report: RegionalDemandReport = {
      estimatedMonthlySearches:
        typeof parsed?.estimatedMonthlySearches === "string" &&
        parsed.estimatedMonthlySearches.trim().length >= 5
          ? parsed.estimatedMonthlySearches.trim()
          : fallback.estimatedMonthlySearches,
      demandScore,
      demandLabel,
      demandLevel,
      buyerIntent:
        typeof parsed?.buyerIntent === "string" &&
        parsed.buyerIntent.trim().length >= 5
          ? parsed.buyerIntent.trim().slice(0, 90)
          : fallback.buyerIntent,
      missedOpportunitiesMonthly,
      top3TrafficShare: missedOpportunitiesMonthly,
      ambiguityWarning,
      suggestedCorrectedQuery,
      relatedKeywords: mergedRelated.length >= 3 ? mergedRelated : fallback.relatedKeywords,
      googleSuggestActive: googleSuggestExactMatch || googleSuggestTerms.length > 0,
      googleSuggestExactMatch,
      googleSuggestTerms,
      fromCache: false,
    };

    setCachedDemandReport(cacheKey, report);
    return report;
  } catch (err) {
    console.warn("[/api/check-ranking] Fallback de demanda regional ativado:", err);
    setCachedDemandReport(cacheKey, fallback);
    return fallback;
  }
}

export async function POST(request: Request) {
  try {
    // 1. Valida autenticação e tenant ativo
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx?.tenantId) {
      return NextResponse.json(
        { success: false, error: authError || "Sessão expirada. Faça login novamente." },
        { status: 401 }
      );
    }

    const apiKey =
      process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "GOOGLE_PLACES_API_KEY não configurada no servidor.",
        },
        { status: 500 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const requestedStoreId =
      typeof body?.store_id === "string" ? body.store_id.trim() : "";
    const keyword =
      typeof body?.keyword === "string" ? body.keyword.trim() : "";
    const providedPlaceId =
      typeof body?.google_place_id === "string"
        ? body.google_place_id.trim()
        : "";
    const providedStoreName =
      typeof body?.store_name === "string" ? body.store_name.trim() : "";

    if (keyword.length < 3) {
      return NextResponse.json(
        {
          success: false,
          error: "Informe uma palavra-chave de busca (mínimo 3 caracteres).",
        },
        { status: 400 }
      );
    }

    // Isolamento multi-tenant: apenas Super Admin pode consultar outro store_id explícito
    const storeId =
      tenantCtx.isSuperAdmin && requestedStoreId
        ? requestedStoreId
        : tenantCtx.tenantId;

    const supabase = createAdminClient();

    // 2. Carrega dados oficiais da loja para matching preciso (place_id, nome, nicho e cidade/endereço)
    const [tenantRes, profileRes] = await Promise.all([
      supabase
        .from("tenants")
        .select("*")
        .eq("id", storeId)
        .maybeSingle(),
      supabase
        .from("tenant_profiles")
        .select("*")
        .eq("tenant_id", storeId)
        .maybeSingle(),
    ]);

    const tenantData = (tenantRes.data || {}) as Record<string, any>;
    const profileData = (profileRes.data || {}) as Record<string, any>;

    const targetPlaceId = normalizePlaceId(
      providedPlaceId ||
        tenantData.google_place_id ||
        profileData.google_place_id ||
        ""
    );
    const targetStoreName =
      providedStoreName ||
      tenantData.name ||
      profileData.name ||
      tenantCtx.tenant?.name ||
      "";

    const targetStoreAddress = String(profileData.address || tenantData.address || "").trim();
    const targetCity = extractCityFromAddress(
      targetStoreAddress,
      profileData.city || tenantData.city
    );
    const targetBusinessNiche = String(
      tenantData.business_category ||
        profileData.business_category ||
        tenantData.category ||
        profileData.category ||
        tenantData.niche ||
        tenantData.theme_niche ||
        "Oficina Mecânica / Negócio Local"
    ).trim();

    // 2.5 Normaliza query removendo expressões relativas ("perto de mim", "aqui perto", etc.)
    //     e resolve coordenadas (lat, lng) do estabelecimento/cidade para locationBias de 10 km
    const normalizedSearchQuery = normalizePlacesSearchQuery(keyword);
    const storeCoords = await resolveStoreCoordinates({
      apiKey,
      tenantData,
      profileData,
      targetPlaceId,
      targetStoreAddress,
      targetCity,
    });

    const buildPlacesBody = (queryText: string) => {
      const payload: Record<string, any> = {
        textQuery: queryText,
        languageCode: "pt-BR",
        regionCode: "BR",
        maxResultCount: 20,
      };
      if (storeCoords) {
        payload.locationBias = {
          circle: {
            center: {
              latitude: storeCoords.lat,
              longitude: storeCoords.lng,
            },
            radius: 10000.0,
          },
        };
      }
      return JSON.stringify(payload);
    };

    // 3. Executa em paralelo: Google Places Text Search (Top 20 com locationBias 10km) + Google Suggest Brasil
    const [placesRes, suggestResult] = await Promise.all([
      fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "places.id,places.displayName,places.rating,places.userRatingCount",
        },
        body: buildPlacesBody(normalizedSearchQuery),
      }),
      fetchGoogleBrasilSuggestions(normalizedSearchQuery),
    ]);

    if (!placesRes.ok) {
      const errText = await placesRes.text().catch(() => "");
      console.error(
        "[/api/check-ranking] Erro Google Places Text Search:",
        placesRes.status,
        errText
      );
      return NextResponse.json(
        {
          success: false,
          error:
            "Falha ao consultar a Google Places API. Verifique a chave ou tente novamente.",
        },
        { status: 502 }
      );
    }

    const placesJson = await placesRes.json();
    let rawPlaces: any[] = Array.isArray(placesJson?.places)
      ? placesJson.places.slice(0, 20)
      : [];

    // Se a query literal com verbo inicial ("trocar ...", "consertar ...") retornou poucos resultados (<= 2),
    // consulta automaticamente com "oficina ..." mantendo o mesmo locationBias de 10 km para refletir concorrentes reais.
    if (
      rawPlaces.length <= 2 &&
      /^(trocar|troca\s+de|consertar|conserto\s+de|reparar|reparo\s+de)\s+/i.test(
        normalizedSearchQuery
      )
    ) {
      const broaderQuery = normalizedSearchQuery.replace(
        /^(trocar|troca\s+de|consertar|conserto\s+de|reparar|reparo\s+de)\s+/i,
        "oficina "
      );
      try {
        const retryRes = await fetch("https://places.googleapis.com/v1/places:searchText", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask":
              "places.id,places.displayName,places.rating,places.userRatingCount",
          },
          body: buildPlacesBody(broaderQuery),
        });
        if (retryRes.ok) {
          const retryJson = await retryRes.json().catch(() => null);
          if (Array.isArray(retryJson?.places) && retryJson.places.length > rawPlaces.length) {
            rawPlaces = retryJson.places.slice(0, 20);
          }
        }
      } catch {
        // mantém resultado original
      }
    }

    // 4. Localiza a posição exata da loja do cliente (1..20 ou null se fora do Top 20)
    let foundPosition: number | null = null;
    for (let idx = 0; idx < rawPlaces.length; idx++) {
      const place = rawPlaces[idx];
      const placeId = normalizePlaceId(place?.id);
      const displayName = String(place?.displayName?.text || "").trim();

      const matchedById =
        Boolean(targetPlaceId) && Boolean(placeId) && placeId === targetPlaceId;
      const matchedByName =
        Boolean(targetStoreName) && namesMatch(displayName, targetStoreName);

      if (matchedById || matchedByName) {
        foundPosition = idx + 1;
        break;
      }
    }

    // 5. Salva lista completa desde o #1 até a posição da loja do cliente (ou até #20 se fora do Top 20)
    const sliceLimit = foundPosition !== null ? foundPosition : rawPlaces.length;
    const topCompetitors: RankingCompetitor[] = rawPlaces
      .slice(0, sliceLimit)
      .map((place, idx) => {
        const placeId = normalizePlaceId(place?.id) || null;
        const name = String(place?.displayName?.text || "Estabelecimento").trim();
        const isClient =
          foundPosition !== null
            ? idx + 1 === foundPosition
            : (Boolean(targetPlaceId) && placeId === targetPlaceId) ||
              (Boolean(targetStoreName) && namesMatch(name, targetStoreName));
        const totalRatings =
          place?.userRatingCount !== undefined &&
          place?.userRatingCount !== null
            ? Number(place.userRatingCount)
            : 0;

        return {
          position: idx + 1,
          name,
          rating:
            place?.rating !== undefined && place?.rating !== null
              ? Number(place.rating)
              : null,
          user_ratings_total: totalRatings,
          reviews_count: totalRatings,
          place_id: placeId,
          is_client: isClient,
          is_current_store: isClient,
        };
      });

    // 6. Em paralelo: busca medição anterior no histórico + gera Relatório de Demanda Regional via Gemini
    const [prevPosResult, demandReport] = await Promise.all([
      (async () => {
        try {
          const { data: prevRows } = await supabase
            .from("google_rankings")
            .select("position, checked_at")
            .eq("store_id", storeId)
            .order("checked_at", { ascending: false })
            .limit(1);

          if (prevRows && prevRows.length > 0) {
            return prevRows[0].position !== null &&
              prevRows[0].position !== undefined
              ? Number(prevRows[0].position)
              : null;
          }
        } catch {}
        return null;
      })(),
      buildRegionalDemandReport({
        keyword: normalizedSearchQuery,
        city: targetCity,
        storeAddress: targetStoreAddress,
        businessNiche: targetBusinessNiche,
        googleSuggestExactMatch: suggestResult.exactMatch,
        googleSuggestTerms: suggestResult.suggestions,
        rawPlaces,
      }),
    ]);

    const previousPosition = prevPosResult;

    // 7. Persiste a nova medição em google_rankings
    const checkedAt = new Date().toISOString();
    let savedRecord: GoogleRankingRecord = {
      id: `temp-${Date.now()}`,
      store_id: storeId,
      keyword,
      position: foundPosition,
      top_competitors: topCompetitors,
      checked_at: checkedAt,
    };
    let persistenceWarning: string | null = null;

    const { data: inserted, error: insertError } = await supabase
      .from("google_rankings")
      .insert({
        store_id: storeId,
        keyword,
        position: foundPosition,
        top_competitors: topCompetitors,
        checked_at: checkedAt,
      })
      .select("*")
      .single();

    if (insertError) {
      console.error("[/api/check-ranking] Erro ao salvar em google_rankings:", insertError);
      if (insertError.code === "42P01") {
        persistenceWarning =
          "Tabela 'google_rankings' ainda não criada no Supabase. Execute a migração SQL para salvar o histórico.";
      } else {
        persistenceWarning =
          "Resultado consultado no Google, mas não foi possível salvar no histórico.";
      }
    } else if (inserted) {
      savedRecord = inserted as GoogleRankingRecord;
    }

    const delta =
      previousPosition !== null && foundPosition !== null
        ? previousPosition - foundPosition
        : null;

    return NextResponse.json(
      {
        success: true,
        ranking: savedRecord,
        demand_report: demandReport,
        previous_position: previousPosition,
        delta,
        total_results: rawPlaces.length,
        persistence_warning: persistenceWarning,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[/api/check-ranking] Exceção:", err);
    const msg =
      err instanceof Error
        ? err.message
        : "Erro interno ao verificar posição no Google.";
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

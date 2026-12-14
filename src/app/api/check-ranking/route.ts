import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { generateContentWithGemini, extractValidJson } from "@/lib/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export interface RegionalDemandReport {
  estimatedMonthlySearches: string;
  demandLevel: "Alta" | "Média" | "Baixa";
  buyerIntent: string;
  top3TrafficShare: string;
  relatedKeywords: string[];
  googleSuggestActive: boolean;
  googleSuggestTerms: string[];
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

function namesMatch(candidateName: string, targetName: string): boolean {
  const a = normalizeText(candidateName);
  const b = normalizeText(targetName);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 5 && b.length >= 5) {
    if (a.includes(b) || b.includes(a)) return true;
  }
  return false;
}

/**
 * Consulta o endpoint público de sugestões do Google Brasil para coletar buscas relacionadas reais.
 */
async function fetchGoogleBrasilSuggestions(query: string): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=pt-BR&gl=br&q=${encodeURIComponent(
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
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const rawList: unknown[] = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
    const normalizedQuery = normalizeText(query);
    const unique: string[] = [];
    for (const item of rawList) {
      if (typeof item !== "string") continue;
      const clean = item.trim();
      if (!clean || normalizeText(clean) === normalizedQuery) continue;
      if (!unique.some((u) => normalizeText(u) === normalizeText(clean))) {
        unique.push(clean);
      }
      if (unique.length >= 5) break;
    }
    return unique;
  } catch (err) {
    console.warn("[/api/check-ranking] Google Suggest indisponível:", err);
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fallback determinístico de demanda regional baseado no volume real de concorrentes e avaliações no Top 20.
 */
function buildFallbackDemandReport(params: {
  keyword: string;
  googleSuggestTerms: string[];
  totalCompetitors: number;
  totalTop20Reviews: number;
  top3AvgReviews: number;
}): RegionalDemandReport {
  const { keyword, googleSuggestTerms, totalCompetitors, totalTop20Reviews, top3AvgReviews } =
    params;

  const isHigh =
    googleSuggestTerms.length >= 3 ||
    totalTop20Reviews >= 1800 ||
    top3AvgReviews >= 250;
  const isMedium =
    !isHigh &&
    (googleSuggestTerms.length >= 1 ||
      totalTop20Reviews >= 500 ||
      totalCompetitors >= 10);

  const demandLevel: "Alta" | "Média" | "Baixa" = isHigh
    ? "Alta"
    : isMedium
    ? "Média"
    : "Baixa";

  const minSearches = isHigh ? 320 : isMedium ? 140 : 60;
  const maxSearches = isHigh ? 580 : isMedium ? 280 : 130;
  const top3Clicks = Math.round(((minSearches + maxSearches) / 2) * 0.58);

  const lower = normalizeText(keyword);
  let buyerIntent = "Procura local com intenção de orçamento";
  if (/(freio|pastilha|disco|embreagem|guincho|socorro|bateria|pane)/.test(lower)) {
    buyerIntent = "Urgência mecânica / troca imediata";
  } else if (/(oleo|revisao|alinhamento|balanceamento|suspensao|ar condicionado|oficina|mecanica)/.test(lower)) {
    buyerIntent = "Manutenção preventiva e reparo local";
  } else if (/(restaurante|bar|pizza|churrasco|cerveja)/.test(lower)) {
    buyerIntent = "Decisão rápida de consumo / ida ao local";
  } else if (/(pet|veterinar|banho|tosa)/.test(lower)) {
    buyerIntent = "Cuidado recorrente e agendamento próximo";
  }

  const baseVariations = [
    `${keyword} preço`,
    `${keyword} perto de mim`,
    `melhor ${keyword}`,
    `${keyword} orçamento whatsapp`,
    `${keyword} aberto agora`,
  ];

  const mergedKeywords = Array.from(
    new Set([...googleSuggestTerms, ...baseVariations])
  ).slice(0, 5);

  return {
    estimatedMonthlySearches: `${minSearches} a ${maxSearches} buscas/mês`,
    demandLevel,
    buyerIntent,
    top3TrafficShare: `~${top3Clicks} clientes/mês indo para os 3 primeiros`,
    relatedKeywords: mergedKeywords,
    googleSuggestActive: googleSuggestTerms.length > 0,
    googleSuggestTerms,
  };
}

/**
 * Análise de Demanda e Volume de Pesquisa Regional via Gemini usando termo, sugestões reais do Google e métricas do Top 20.
 */
async function buildRegionalDemandReport(params: {
  keyword: string;
  storeAddress: string;
  googleSuggestTerms: string[];
  rawPlaces: any[];
}): Promise<RegionalDemandReport> {
  const { keyword, storeAddress, googleSuggestTerms, rawPlaces } = params;
  const totalTop20Reviews = rawPlaces.reduce(
    (sum, p) => sum + Number(p?.userRatingCount || 0),
    0
  );
  const top3 = rawPlaces.slice(0, 3);
  const top3AvgReviews =
    top3.length > 0
      ? Math.round(
          top3.reduce((sum, p) => sum + Number(p?.userRatingCount || 0), 0) /
            top3.length
        )
      : 0;

  const fallback = buildFallbackDemandReport({
    keyword,
    googleSuggestTerms,
    totalCompetitors: rawPlaces.length,
    totalTop20Reviews,
    top3AvgReviews,
  });

  if (!process.env.GEMINI_API_KEY) {
    return fallback;
  }

  const prompt = `Você é um analista sênior de SEO Local e Inteligência de Mercado do Google Brasil.
Analise a demanda regional para o termo de busca abaixo e retorne ESTRITAMENTE um JSON válido em Português do Brasil (PT-BR).

DADOS REAIS COLETADOS:
- Termo pesquisado: "${keyword}"
- Endereço / Região de referência da empresa: "${storeAddress || "Brasil"}"
- Sugestões reais ativas no Google Suggest Brasil (${googleSuggestTerms.length}): ${
    googleSuggestTerms.length > 0
      ? googleSuggestTerms.join(" | ")
      : "nenhuma sugestão exata retornada"
  }
- Total de concorrentes retornados no Top 20 do Google Maps: ${rawPlaces.length}
- Soma de avaliações no Top 20: ${totalTop20Reviews} avaliações (média do Top 3: ${top3AvgReviews} avaliações)

REGRAS:
1. "estimatedMonthlySearches": faixa realista e coerente de buscas mensais estimadas na região (ex: "260 a 420 buscas/mês"). Nunca use números absurdos nem zero.
2. "demandLevel": exatamente uma das opções: "Alta", "Média" ou "Baixa".
3. "buyerIntent": descrição curta e comercial da intenção do cliente (máx. 55 caracteres, ex: "Urgência mecânica / troca imediata").
4. "top3TrafficShare": estimativa comercial de cliques/clientes mensais capturados pelos 3 primeiros colocados no Google Maps (ex: "~180 clientes/mês indo para os 3 primeiros").
5. "relatedKeywords": array com 4 a 5 termos relacionados da região em PT-BR (misturando as sugestões reais do Google Suggest com variações locais de alta intenção comercial).

FORMATO EXATO DO JSON:
{
  "estimatedMonthlySearches": "...",
  "demandLevel": "Alta",
  "buyerIntent": "...",
  "top3TrafficShare": "...",
  "relatedKeywords": ["...", "...", "...", "..."]
}`;

  try {
    const rawText = await generateContentWithGemini(prompt, {
      temperature: 0.45,
      maxOutputTokens: 512,
      responseMimeType: "application/json",
      timeoutMs: 8000,
    });

    const parsed = extractValidJson(rawText, {});
    const rawLevel = String(parsed?.demandLevel || "").trim().toLowerCase();
    const demandLevel: "Alta" | "Média" | "Baixa" = rawLevel.includes("alt")
      ? "Alta"
      : rawLevel.includes("baix")
      ? "Baixa"
      : rawLevel.includes("med") || rawLevel.includes("méd")
      ? "Média"
      : fallback.demandLevel;

    const rawRelated = Array.isArray(parsed?.relatedKeywords)
      ? parsed.relatedKeywords
          .filter((k: unknown): k is string => typeof k === "string" && k.trim().length >= 3)
          .map((k: string) => k.trim())
      : [];

    const mergedRelated = Array.from(
      new Set([...googleSuggestTerms, ...rawRelated, ...fallback.relatedKeywords])
    )
      .filter((k) => normalizeText(k) !== normalizeText(keyword))
      .slice(0, 5);

    return {
      estimatedMonthlySearches:
        typeof parsed?.estimatedMonthlySearches === "string" &&
        parsed.estimatedMonthlySearches.trim().length >= 5
          ? parsed.estimatedMonthlySearches.trim()
          : fallback.estimatedMonthlySearches,
      demandLevel,
      buyerIntent:
        typeof parsed?.buyerIntent === "string" &&
        parsed.buyerIntent.trim().length >= 5
          ? parsed.buyerIntent.trim().slice(0, 80)
          : fallback.buyerIntent,
      top3TrafficShare:
        typeof parsed?.top3TrafficShare === "string" &&
        parsed.top3TrafficShare.trim().length >= 5
          ? parsed.top3TrafficShare.trim()
          : fallback.top3TrafficShare,
      relatedKeywords: mergedRelated.length >= 3 ? mergedRelated : fallback.relatedKeywords,
      googleSuggestActive: googleSuggestTerms.length > 0,
      googleSuggestTerms,
    };
  } catch (err) {
    console.warn("[/api/check-ranking] Fallback de demanda regional ativado:", err);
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

    // 2. Carrega dados oficiais da loja para matching preciso (place_id e nome)
    const [tenantRes, profileRes] = await Promise.all([
      supabase
        .from("tenants")
        .select("id, name, google_place_id")
        .eq("id", storeId)
        .maybeSingle(),
      supabase
        .from("tenant_profiles")
        .select("name, google_place_id, address")
        .eq("tenant_id", storeId)
        .maybeSingle(),
    ]);

    const targetPlaceId = normalizePlaceId(
      providedPlaceId ||
        tenantRes.data?.google_place_id ||
        profileRes.data?.google_place_id ||
        ""
    );
    const targetStoreName =
      providedStoreName ||
      tenantRes.data?.name ||
      profileRes.data?.name ||
      tenantCtx.tenant?.name ||
      "";

    const targetStoreAddress = String(profileRes.data?.address || "").trim();

    // 3. Executa em paralelo: Google Places Text Search (Top 20) + Google Suggest Brasil
    const [placesRes, googleSuggestTerms] = await Promise.all([
      fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "places.id,places.displayName,places.rating,places.userRatingCount",
        },
        body: JSON.stringify({
          textQuery: keyword,
          languageCode: "pt-BR",
          regionCode: "BR",
          maxResultCount: 20,
        }),
      }),
      fetchGoogleBrasilSuggestions(keyword),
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
    const rawPlaces: any[] = Array.isArray(placesJson?.places)
      ? placesJson.places.slice(0, 20)
      : [];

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
        keyword,
        storeAddress: targetStoreAddress,
        googleSuggestTerms,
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

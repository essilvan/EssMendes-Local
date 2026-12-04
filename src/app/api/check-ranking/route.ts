import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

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
        .select("name, google_place_id")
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

    // 3. Consulta sob demanda na Google Places API (New) — Text Search (Top 20)
    const placesRes = await fetch(
      "https://places.googleapis.com/v1/places:searchText",
      {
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
      }
    );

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

    // 6. Busca medição anterior no histórico para calcular evolução
    let previousPosition: number | null = null;
    try {
      const { data: prevRows } = await supabase
        .from("google_rankings")
        .select("position, checked_at")
        .eq("store_id", storeId)
        .order("checked_at", { ascending: false })
        .limit(1);

      if (prevRows && prevRows.length > 0) {
        previousPosition =
          prevRows[0].position !== null && prevRows[0].position !== undefined
            ? Number(prevRows[0].position)
            : null;
      }
    } catch {}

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

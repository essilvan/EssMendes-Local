import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import {
  classifyLeadWebsite,
  hydrateLeadFromRow,
  mergeLeadMetaIntoChatHistory,
} from "@/utils/prospecting-website";

async function fetchPlaceWebsite(
  placeId: string,
  apiKey: string
): Promise<{ website: string | null; phone?: string | null } | null> {
  // 1. Google Places API (New v1) Place Details
  try {
    const newRes = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "id,websiteUri,nationalPhoneNumber,internationalPhoneNumber",
        },
      }
    );

    if (newRes.ok) {
      const data = await newRes.json().catch(() => null);
      if (data) {
        const website = data.websiteUri ? String(data.websiteUri).trim() : null;
        const phone = String(
          data.nationalPhoneNumber || data.internationalPhoneNumber || ""
        ).trim();
        return { website: website || null, phone: phone || null };
      }
    }
  } catch {
    // tenta fallback legacy abaixo
  }

  // 2. Fallback Google Places Legacy Place Details
  try {
    const legacyUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(
      placeId
    )}&fields=website,formatted_phone_number,url&language=pt-BR&key=${encodeURIComponent(
      apiKey
    )}`;
    const legacyRes = await fetch(legacyUrl);
    if (legacyRes.ok) {
      const legacyJson = await legacyRes.json().catch(() => null);
      const result = legacyJson?.result;
      if (result) {
        const website = result.website ? String(result.website).trim() : null;
        const phone = result.formatted_phone_number
          ? String(result.formatted_phone_number).trim()
          : null;
        return { website: website || null, phone };
      }
    }
  } catch {
    // ignora falha individual
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const { data: authContext, error: authError } = await getAuthenticatedTenant();
    if (
      authError ||
      !authContext ||
      (!authContext.isSuperAdmin && authContext.role !== "super_admin")
    ) {
      return NextResponse.json(
        { success: false, error: "Acesso restrito ao Super Admin." },
        { status: 403 }
      );
    }

    const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim() || "";
    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "Variável GOOGLE_PLACES_API_KEY não configurada.",
        },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const leadIds: string[] = Array.isArray(body?.leadIds)
      ? body.leadIds.filter((id: any) => typeof id === "string" && id.trim())
      : [];

    const supabase = createAdminClient();
    let query = supabase
      .from("prospecting_leads")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (leadIds.length > 0) {
      query = query.in("id", leadIds);
    }

    const { data: leads, error: listErr } = await query;
    if (listErr) {
      return NextResponse.json(
        {
          success: false,
          error: `Erro ao consultar leads: ${listErr.message}`,
        },
        { status: 500 }
      );
    }

    const rows = (leads || []).filter((r: any) => Boolean(r?.place_id));
    let checkedCount = 0;
    let withWebsiteCount = 0;
    let socialOnlyCount = 0;
    let withoutWebsiteCount = 0;

    // Processa em lotes de 5 para evitar rate-limit da Google Places API
    const batchSize = 5;
    for (let i = 0; i < rows.length; i += batchSize) {
      const batch = rows.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (row: any) => {
          const details = await fetchPlaceWebsite(row.place_id, apiKey);
          if (!details) return;

          checkedCount++;
          const cleanWebsite = details.website ? details.website.trim() : null;
          const hasWebsite = Boolean(cleanWebsite && cleanWebsite.length > 0);
          const classified = classifyLeadWebsite(cleanWebsite);

          if (classified.kind === "website") withWebsiteCount++;
          else if (classified.kind === "social_only") socialOnlyCount++;
          else withoutWebsiteCount++;

          const updatePayload: Record<string, any> = {
            website: cleanWebsite,
            has_website: hasWebsite,
          };
          if (details.phone && !row.phone) {
            updatePayload.phone = details.phone;
          }

          let { error: updErr } = await supabase
            .from("prospecting_leads")
            .update(updatePayload)
            .eq("id", row.id);

          if (
            updErr &&
            (updErr.code === "PGRST204" || /column/i.test(updErr.message))
          ) {
            const fallbackUpdate: Record<string, any> = {
              chat_history: mergeLeadMetaIntoChatHistory(row.chat_history, {
                website: cleanWebsite,
                has_website: hasWebsite,
              }),
            };
            if (details.phone && !row.phone) {
              fallbackUpdate.phone = details.phone;
            }
            const retry = await supabase
              .from("prospecting_leads")
              .update(fallbackUpdate)
              .eq("id", row.id);
            updErr = retry.error;
          }

          if (updErr) {
            console.warn(
              `[recheck-websites] Falha ao atualizar lead ${row.id}:`,
              updErr.message
            );
          }
        })
      );
    }

    const { data: refreshedRows, error: refreshErr } = await supabase
      .from("prospecting_leads")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);

    if (refreshErr) {
      return NextResponse.json(
        {
          success: false,
          error: `Erro ao recarregar leads atualizados: ${refreshErr.message}`,
        },
        { status: 500 }
      );
    }

    const hydratedLeads = (refreshedRows || []).map((row: any) =>
      hydrateLeadFromRow(row)
    );

    return NextResponse.json({
      success: true,
      checkedCount,
      withWebsiteCount,
      socialOnlyCount,
      withoutWebsiteCount,
      leads: hydratedLeads,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err?.message || "Erro ao reverificar sites dos leads.",
      },
      { status: 500 }
    );
  }
}

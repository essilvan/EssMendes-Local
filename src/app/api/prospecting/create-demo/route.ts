import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import {
  detectProspectingNiche,
  getNicheDemoConfig,
} from "@/utils/prospecting-niche";
import { getNicheFallbackGallery } from "@/utils/establishment-photos";
import { getTenantPublicUrl } from "@/utils/tenant-url";
import {
  downloadAndPersistGoogleImage,
  isGooglePhotoUrl,
} from "@/services/tenant-storage.service";

function slugifyName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

async function fetchGooglePlaceDetails(
  placeId: string,
  apiKey: string,
  includeCoverPhoto: boolean
): Promise<{
  photoMediaUrls: string[];
  types: string[];
  primaryType: string | null;
  openingHours: string[] | null;
}> {
  if (!placeId || !apiKey) {
    return { photoMediaUrls: [], types: [], primaryType: null, openingHours: null };
  }

  try {
    const fieldMask = includeCoverPhoto
      ? "photos,types,primaryTypeDisplayName,regularOpeningHours.weekdayDescriptions"
      : "types,primaryTypeDisplayName,regularOpeningHours.weekdayDescriptions";

    const res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`,
      {
        headers: {
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": fieldMask,
        },
      }
    );
    if (!res.ok) {
      return { photoMediaUrls: [], types: [], primaryType: null, openingHours: null };
    }
    const data = await res.json().catch(() => null);
    if (!data) {
      return { photoMediaUrls: [], types: [], primaryType: null, openingHours: null };
    }

    // Na prévia gratuita, baixa no máximo 1 foto de capa (maxWidthPx=800) para espelhar no Supabase Storage
    const photoMediaUrls: string[] = includeCoverPhoto
      ? ((Array.isArray(data.photos) ? data.photos : [])
          .slice(0, 1)
          .map((ph: any) =>
            ph?.name
              ? `https://places.googleapis.com/v1/${ph.name}/media?maxWidthPx=800&key=${encodeURIComponent(
                  apiKey
                )}`
              : null
          )
          .filter(Boolean) as string[])
      : [];

    const types: string[] = Array.isArray(data.types)
      ? data.types.filter((t: any) => typeof t === "string")
      : [];
    const primaryType = data.primaryTypeDisplayName?.text
      ? String(data.primaryTypeDisplayName.text).trim()
      : null;
    const openingHours = Array.isArray(
      data.regularOpeningHours?.weekdayDescriptions
    )
      ? data.regularOpeningHours.weekdayDescriptions
      : null;

    return { photoMediaUrls, types, primaryType, openingHours };
  } catch {
    return { photoMediaUrls: [], types: [], primaryType: null, openingHours: null };
  }
}

const HOURS_24H = [
  "domingo: Atendimento 24 horas",
  "segunda-feira: Atendimento 24 horas",
  "terça-feira: Atendimento 24 horas",
  "quarta-feira: Atendimento 24 horas",
  "quinta-feira: Atendimento 24 horas",
  "sexta-feira: Atendimento 24 horas",
  "sábado: Atendimento 24 horas",
];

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

    const body = await request.json().catch(() => ({}));
    const leadId = typeof body?.leadId === "string" ? body.leadId.trim() : "";

    if (!leadId) {
      return NextResponse.json(
        { success: false, error: "leadId não informado." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { data: lead, error: leadErr } = await supabase
      .from("prospecting_leads")
      .select("*")
      .eq("id", leadId)
      .maybeSingle();

    if (leadErr || !lead) {
      return NextResponse.json(
        { success: false, error: "Lead não encontrado." },
        { status: 404 }
      );
    }

    const apiKey = process.env.GOOGLE_PLACES_API_KEY?.trim() || "";

    // Verifica antecipadamente se o tenant demo já existe e já possui fotos salvas no Supabase Storage
    let existingTenantId: string | null = null;
    let existingSlug = lead.demo_slug || "";
    let existingStoredPhotos: string[] = [];

    if (existingSlug) {
      const { data: existingTenant } = await supabase
        .from("tenants")
        .select("id, slug, cover_image_url")
        .eq("slug", existingSlug)
        .maybeSingle();

      if (existingTenant) {
        existingTenantId = existingTenant.id;
        existingSlug = existingTenant.slug;

        const { data: existingProfile } = await supabase
          .from("tenant_profiles")
          .select("place_photos")
          .eq("tenant_id", existingTenant.id)
          .maybeSingle();

        const rawExisting: string[] = [
          ...(Array.isArray(existingProfile?.place_photos)
            ? existingProfile.place_photos
            : []),
          ...(existingTenant.cover_image_url ? [existingTenant.cover_image_url] : []),
        ].filter(
          (u): u is string =>
            typeof u === "string" &&
            u.startsWith("http") &&
            !isGooglePhotoUrl(u) &&
            u.includes("supabase.co")
        );

        existingStoredPhotos = Array.from(new Set(rawExisting));
      }
    }

    // Reutiliza fotos já salvas no Supabase Storage (nunca persiste URL direta da Google Places API)
    const nonGoogleLeadPhotos: string[] = (
      Array.isArray(lead.photo_urls)
        ? lead.photo_urls
        : lead.photo_url
        ? [String(lead.photo_url)]
        : []
    ).filter(
      (u: any): u is string =>
        typeof u === "string" && u.startsWith("http") && !isGooglePhotoUrl(u)
    );

    let placePhotos: string[] =
      existingStoredPhotos.length > 0 ? existingStoredPhotos : nonGoogleLeadPhotos;
    let placeTypes: string[] = Array.isArray(lead.place_types)
      ? lead.place_types
      : [];
    let primaryType: string | null = lead.primary_type || null;
    let openingHours: string[] | null = null;

    const shouldDownloadCoverPhoto = placePhotos.length === 0;
    let googlePhotoMediaUrls: string[] = [];

    if (lead.place_id && apiKey) {
      const fetched = await fetchGooglePlaceDetails(
        lead.place_id,
        apiKey,
        shouldDownloadCoverPhoto
      );
      googlePhotoMediaUrls = fetched.photoMediaUrls;
      if (fetched.types.length > 0) placeTypes = fetched.types;
      if (fetched.primaryType) primaryType = fetched.primaryType;
      if (fetched.openingHours) openingHours = fetched.openingHours;
    }

    const nicheKey = detectProspectingNiche(
      lead.business_name,
      placeTypes,
      primaryType
    );
    const cityLabel = lead.region || "Brasília - DF";
    const nicheConfig = getNicheDemoConfig(
      nicheKey,
      lead.business_name,
      primaryType,
      cityLabel
    );

    // Baixa no máximo 1 foto de capa do Google UMA única vez e faz upload para o Supabase Storage
    if (shouldDownloadCoverPhoto && googlePhotoMediaUrls.length > 0) {
      const storageFolder =
        existingTenantId ||
        existingSlug ||
        `demo-${slugifyName(lead.business_name || lead.place_id || "vitrine")}`;

      const persisted = await downloadAndPersistGoogleImage({
        url: googlePhotoMediaUrls[0],
        tenantId: storageFolder,
        photoType: "cover",
        niche: nicheConfig.tenantNiche,
        category: primaryType,
      });

      if (persisted.success && persisted.newUrl && !isGooglePhotoUrl(persisted.newUrl)) {
        placePhotos = [persisted.newUrl];
      }
    }

    // Garante pelo menos 3 fotos (usando galeria local de fallback do nicho, sem URLs do Google)
    const nicheFallbackGallery = getNicheFallbackGallery(nicheKey, primaryType);
    const galleryPhotos: string[] = [...placePhotos.slice(0, 4)];
    if (galleryPhotos.length < 3) {
      for (const fallbackUrl of nicheFallbackGallery) {
        if (galleryPhotos.length >= 4) break;
        if (!galleryPhotos.includes(fallbackUrl)) {
          galleryPhotos.push(fallbackUrl);
        }
      }
    }
    const coverImageUrl = galleryPhotos[0] || nicheConfig.fallbackCoverUrl;
    const effectiveHours =
      openingHours || (nicheConfig.key === "towing" ? HOURS_24H : null);

    let tenantId: string | null = existingTenantId;
    let finalSlug = existingSlug;

    const tenantPayload: Record<string, any> = {
      name: lead.business_name,
      niche: nicheConfig.tenantNiche,
      theme_niche: nicheConfig.themeNiche,
      primary_color: nicheConfig.primaryColor,
      cover_image_url: coverImageUrl,
      google_place_id: lead.place_id || null,
      google_rating: lead.rating ?? 4.8,
      google_reviews_count: lead.total_reviews ?? 42,
      google_review_url: lead.place_id
        ? `https://search.google.com/local/writereview?placeid=${lead.place_id}`
        : null,
      service_fee_enabled: nicheConfig.key === "restaurant",
      service_fee_percent: 10,
      subscription_status: "trial",
      business_attributes: null,
      theme_settings: {
        template_id: "premium",
        niche: nicheConfig.themeNiche,
        primary_color: nicheConfig.primaryColor,
      },
    };

    if (effectiveHours) {
      tenantPayload.opening_hours = effectiveHours;
    }

    if (tenantId) {
      await supabase.from("tenants").update(tenantPayload).eq("id", tenantId);
    } else {
      const baseSlug = `demo-${
        slugifyName(lead.business_name || "negocio") || "vitrine"
      }`;
      finalSlug = baseSlug;

      const { data: collision } = await supabase
        .from("tenants")
        .select("id")
        .eq("slug", finalSlug)
        .maybeSingle();

      if (collision) {
        finalSlug = `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`;
      }

      const { data: createdTenant, error: tenantErr } = await supabase
        .from("tenants")
        .insert({
          ...tenantPayload,
          slug: finalSlug,
        })
        .select("id, slug")
        .single();

      if (tenantErr || !createdTenant) {
        return NextResponse.json(
          {
            success: false,
            error:
              tenantErr?.message || "Erro ao criar tenant demonstrativo.",
          },
          { status: 500 }
        );
      }

      tenantId = createdTenant.id;
      finalSlug = createdTenant.slug;
    }

    // 2. Upsert perfil da vitrine com bio personalizada do subnicho e foto real
    await supabase.from("tenant_profiles").upsert(
      {
        tenant_id: tenantId,
        name: lead.business_name,
        description: nicheConfig.description,
        editorial_summary: nicheConfig.editorialSummary(
          lead.business_name,
          cityLabel
        ),
        phone_whatsapp: lead.phone || null,
        address: lead.address || null,
        cover_image_url: coverImageUrl,
        hero_image_url: coverImageUrl,
        place_photos: galleryPhotos,
        primary_color: nicheConfig.primaryColor,
        template_id: "premium",
        rating: lead.rating ?? 4.8,
        review_count: lead.total_reviews ?? 42,
      },
      { onConflict: "tenant_id" }
    );

    // 3. Popula catálogo específico do subnicho usando nomes reais das colunas do Supabase
    if (nicheConfig.key === "restaurant") {
      await supabase.from("menu_items").delete().eq("tenant_id", tenantId);
      await supabase.from("menu_categories").delete().eq("tenant_id", tenantId);

      const uniqueCategories = Array.from(
        new Set(nicheConfig.items.map((i) => i.category))
      );
      const { data: cats } = await supabase
        .from("menu_categories")
        .insert(
          uniqueCategories.map((name, idx) => ({
            tenant_id: tenantId,
            name,
            display_order: idx + 1,
            is_active: true,
          }))
        )
        .select("id, name");

      const catMap = new Map<string, string>();
      (cats || []).forEach((c: any) => catMap.set(c.name, c.id));

      await supabase.from("menu_items").insert(
        nicheConfig.items.map((item) => ({
          tenant_id: tenantId,
          category_id: catMap.get(item.category) || null,
          category: item.category,
          name: item.name,
          description: item.description,
          price: item.price,
          image_url: item.image_url,
          is_available: true,
        }))
      );

      const { data: existingTable } = await supabase
        .from("restaurant_tables")
        .select("id")
        .eq("tenant_id", tenantId)
        .limit(1)
        .maybeSingle();

      if (!existingTable) {
        await supabase.from("restaurant_tables").insert({
          tenant_id: tenantId,
          table_number: "01",
          name: "Mesa 01",
          is_active: true,
        });
      }
    } else {
      await supabase.from("menu_items").delete().eq("tenant_id", tenantId);
      await supabase.from("services").delete().eq("tenant_id", tenantId);
      await supabase.from("tenant_products").delete().eq("tenant_id", tenantId);

      const { error: svcErr } = await supabase.from("services").insert(
        nicheConfig.items.map((item) => ({
          tenant_id: tenantId,
          name: item.name,
          description: item.description,
          price: 0,
          duration_minutes: item.duration_minutes ?? 45,
          is_active: true,
        }))
      );

      if (svcErr) {
        console.error("[create-demo] Erro ao inserir services:", svcErr.message);
      }

      let { error: prodErr } = await supabase.from("tenant_products").insert(
        nicheConfig.items.map((item, idx) => ({
          tenant_id: tenantId,
          name: item.name,
          description: item.description,
          category: item.category,
          price: 0,
          image_url: item.image_url,
          is_available: true,
          is_featured: idx === 0,
          display_order: idx + 1,
        }))
      );

      if (
        prodErr &&
        (prodErr.code === "PGRST204" ||
          prodErr.code === "42703" ||
          /column/i.test(prodErr.message))
      ) {
        const retry = await supabase.from("tenant_products").insert(
          nicheConfig.items.map((item) => ({
            tenant_id: tenantId,
            name: item.name,
            description: item.description,
            category: item.category,
            price: 0,
            image_url: item.image_url,
            is_available: true,
          }))
        );
        prodErr = retry.error;
      }

      if (prodErr) {
        console.error(
          "[create-demo] Erro ao inserir tenant_products:",
          prodErr.message
        );
      }
    }

    // 4. Atualiza lead em prospecting_leads
    const nextStatus =
      lead.status === "new" || !lead.status ? "demo_created" : lead.status;
    const baseUpdate = {
      demo_slug: finalSlug,
      status: nextStatus,
    };
    const extendedUpdate = {
      ...baseUpdate,
      photo_url: placePhotos[0] || lead.photo_url || null,
      place_types: placeTypes,
      primary_type: primaryType,
      detected_niche: nicheConfig.key,
    };

    const { error: updErr } = await supabase
      .from("prospecting_leads")
      .update(extendedUpdate)
      .eq("id", lead.id);

    if (
      updErr &&
      (updErr.code === "PGRST204" || /column/i.test(updErr.message))
    ) {
      await supabase
        .from("prospecting_leads")
        .update(baseUpdate)
        .eq("id", lead.id);
    }

    return NextResponse.json({
      success: true,
      demoSlug: finalSlug,
      demoUrl: getTenantPublicUrl(finalSlug, nicheConfig.key),
      niche: nicheConfig.key,
      nicheLabel: nicheConfig.label,
      coverImageUrl,
      status: nextStatus,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err?.message || "Erro ao gerar vitrine de demonstração.",
      },
      { status: 500 }
    );
  }
}

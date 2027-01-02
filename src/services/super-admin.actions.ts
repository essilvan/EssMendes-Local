"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant, checkIsSuperAdmin } from "@/lib/supabase/tenant";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { slugify } from "@/utils/slugify";
import { extractNeighborhoodAndCity } from "@/utils/address";
import type { SuperAdminTenantItem } from "@/types";
import { calculateLocalPresenceScore } from "@/utils/presence-score-engine";

/**
 * Resolve URLs curtas do Google Maps (ex: maps.app.goo.gl/xxx ou goo.gl/maps/xxx)
 */
async function resolveShortGoogleMapsUrl(url: string): Promise<string> {
  if (!url.startsWith("http")) return url;
  if (!url.includes("goo.gl") && !url.includes("maps.app.goo.gl")) {
    return url;
  }

  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      },
    });
    return res.url || url;
  } catch (err) {
    console.warn("[resolveShortGoogleMapsUrl] Erro ao resolver URL curta:", err);
    return url;
  }
}

/**
 * Retorna todos os tenants cadastrados para visualização no painel Super Admin
 */
export async function getAllTenantsForSuperAdminAction(): Promise<{
  success: boolean;
  data?: SuperAdminTenantItem[];
  error?: string;
}> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Usuário não autenticado." };
    }

    let isSuper = false;
    const userEmail = (user.email || "").toLowerCase().trim();
    if (userEmail === "essilvanmendes@gmail.com") {
      isSuper = true;
    }

    // Checa papel de super_admin na tabela profiles
    if (!isSuper) {
      try {
        const { data: profileRow } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();

        if (profileRow?.role === "super_admin") {
          isSuper = true;
        }
      } catch {}
    }

    if (!isSuper) {
      const { data: tenantUser } = await supabase
        .from("tenant_users")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();

      if (checkIsSuperAdmin(user, tenantUser?.role)) {
        isSuper = true;
      }
    }

    if (!isSuper) {
      return { success: false, error: "Acesso restrito ao Super Admin." };
    }

    // 1. Busca todos os estabelecimentos cadastrados na tabela tenants
    const { data: tenants, error: tenantsError } = await supabase
      .from("tenants")
      .select("*")
      .order("created_at", { ascending: false });

    if (tenantsError) {
      return { success: false, error: `Erro ao buscar empresas: ${tenantsError.message}` };
    }

    if (!tenants || tenants.length === 0) {
      return { success: true, data: [] };
    }

    const tenantIds = tenants.map((t) => t.id);

    // 2. Busca dados de perfil vinculados (endereço, telefone, logo, google_place_id, opening_hours_json)
    const { data: profiles } = await supabase
      .from("tenant_profiles")
      .select("tenant_id, address, phone_whatsapp, logo_url, rating, google_rating, google_reviews_count, google_place_id, opening_hours_json")
      .in("tenant_id", tenantIds);

    const profileMap = new Map<string, any>();
    if (profiles) {
      for (const p of profiles) {
        profileMap.set(p.tenant_id, p);
      }
    }

    // 3. Contagem de produtos cadastrados em tenant_products para cada tenant
    const { data: products } = await supabase
      .from("tenant_products")
      .select("tenant_id")
      .in("tenant_id", tenantIds);

    const productCountMap = new Map<string, number>();
    if (products) {
      for (const prod of products) {
        const current = productCountMap.get(prod.tenant_id) || 0;
        productCountMap.set(prod.tenant_id, current + 1);
      }
    }

    // 4. Mapeia para o DTO final SuperAdminTenantItem
    const tenantItems: SuperAdminTenantItem[] = tenants.map((t) => {
      const p = profileMap.get(t.id);
      const rawAddress = p?.address || "";
      const city = (t as any).city || extractNeighborhoodAndCity(rawAddress) || "Não informada";
      const phone = (t as any).phone || p?.phone_whatsapp || null;
      const logoUrl = p?.logo_url || null;
      const googleRating = t.google_rating ?? p?.google_rating ?? p?.rating ?? null;
      const googleReviews = t.google_reviews_count ?? p?.google_reviews_count ?? null;
      const googlePlaceId = (t as any).google_place_id || p?.google_place_id || null;
      const openingHours = (t as any).opening_hours || p?.opening_hours_json || null;
      const totalProducts = productCountMap.get(t.id) || 0;
      const score = t.presence_score ?? 60;

      let status = "forte";
      if (score >= 80) status = "excelente";
      else if (score < 40) status = "critica";
      else if (score < 65) status = "moderada";

      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        niche:
          (t as any).niche ||
          (t as any).theme_niche ||
          (t as any).theme_settings?.niche ||
          p?.business_category ||
          null,
        theme_niche: (t as any).theme_niche || null,
        category: (t as any).category || null,
        business_category: p?.business_category || null,
        theme_settings: (t as any).theme_settings || null,
        city,
        phone,
        contact_email: (t as any).contact_email || null,
        permissions: (t as any).permissions || null,
        logo_url: logoUrl,
        google_place_id: googlePlaceId,
        google_rating: googleRating,
        google_reviews_count: googleReviews,
        opening_hours: openingHours,
        total_products: totalProducts,
        presence_score: score,
        status,
        setup_fee_paid: Boolean((t as any).setup_fee_paid ?? (t as any).setup_paid),
        setup_fee_amount:
          (t as any).setup_fee_amount !== null && (t as any).setup_fee_amount !== undefined
            ? Number((t as any).setup_fee_amount)
            : 197,
        setup_paid_at: (t as any).setup_paid_at || null,
        monthly_fee_amount:
          (t as any).monthly_fee_amount !== null && (t as any).monthly_fee_amount !== undefined
            ? Number((t as any).monthly_fee_amount)
            : 97,
        plan_tier: (t as any).plan_tier || null,
        subscription_status: (t as any).subscription_status || "trialing",
        subscription_expires_at: (t as any).subscription_expires_at || (t as any).current_period_end || null,
        created_at: t.created_at,
      };
    });

    return { success: true, data: tenantItems };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro desconhecido";
    return { success: false, error: msg };
  }
}

/**
 * Seleciona um tenant ativo para o Super Admin gerenciar em nome da empresa.
 * Armazena a seleção em cookie HTTP-Only 'em_active_tenant_id' e redireciona.
 */
export async function selectManagedTenantAction(
  tenantId: string,
  targetPath: string = "/admin/dashboard"
): Promise<{ success: boolean; error?: string; redirectUrl?: string }> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Usuário não autenticado." };
    }

    const { data: tenantUser } = await supabase
      .from("tenant_users")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (!checkIsSuperAdmin(user, tenantUser?.role)) {
      return { success: false, error: "Apenas Super Admins podem gerenciar empresas." };
    }

    // Confirma se o tenant existe
    const { data: targetTenant, error: targetError } = await supabase
      .from("tenants")
      .select("id, name, slug")
      .eq("id", tenantId)
      .maybeSingle();

    if (targetError || !targetTenant) {
      return { success: false, error: "Estabelecimento não encontrado." };
    }

    // Salva o cookie de impersonação
    const cookieStore = await cookies();
    cookieStore.set("em_active_tenant_id", tenantId, {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 7 dias
    });

    revalidatePath("/admin", "layout");
    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/produtos");
    revalidatePath("/admin/avaliacoes");
    revalidatePath("/admin/posts");
    revalidatePath("/super-admin");

    return { success: true, redirectUrl: targetPath };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao selecionar empresa";
    return { success: false, error: msg };
  }
}

/**
 * Limpa o cookie de impersonação e retorna ao painel do Super Admin
 */
export async function clearManagedTenantAction() {
  const cookieStore = await cookies();
  cookieStore.delete("em_active_tenant_id");
  revalidatePath("/admin", "layout");
  revalidatePath("/super-admin");
  redirect("/super-admin");
}

export interface CreateTenantManualInput {
  mapsUrl?: string;
  companyName?: string;
  customSlug?: string;
  niche?: string;
  primaryColor?: string;
  whatsapp: string;
  address?: string;
  description?: string;
  activateAfterCreate?: boolean;
  services?: Array<{
    name: string;
    price?: number | null;
    description?: string;
  }>;
}

const NICHE_DEFAULT_META: Record<string, { color: string; category: string }> = {
  car_dealership: { color: "#1E293B", category: "Revenda de Veículos & Seminovos" },
  towing: { color: "#dc2626", category: "Guincho & Socorro 24h" },
  automotive: { color: "#2563eb", category: "Oficina Mecânica & Automotivo" },
  moveis: { color: "#92400e", category: "Móveis & Decoração" },
  restaurant: { color: "#dc2626", category: "Restaurante & Bar" },
  confeitaria: { color: "#f43f5e", category: "Confeitaria & Bolos Artesanais" },
  petshop: { color: "#ea580c", category: "Pet Shop & Veterinária" },
  barbearia: { color: "#d97706", category: "Barbearia" },
  estetica_saude: { color: "#0d9488", category: "Saúde & Estética" },
  retail_default: { color: "#2563eb", category: "Comércio Local" },
  default: { color: "#0f766e", category: "Serviços Especializados" },
  servicos: { color: "#0f766e", category: "Serviços Especializados" },
};

/**
 * Criação Flexível de Estabelecimento no Super Admin:
 * Suporta tanto cadastro rápido via Link do Google Maps quanto cadastro 100% manual
 * para estabelecimentos que ainda não possuem Perfil da Empresa no Google.
 */
export async function createTenantAction(
  input: CreateTenantManualInput
): Promise<{
  success: boolean;
  tenant?: { id: string; name: string; slug: string };
  error?: string;
}> {
  try {
    const cleanMapsUrl = input.mapsUrl?.trim() || "";
    const manualCompanyName = input.companyName?.trim() || "";
    const cleanWhatsapp = input.whatsapp?.trim() || "";
    const manualAddress = input.address?.trim() || "";
    const manualDescription = input.description?.trim() || "";
    const selectedNiche = input.niche?.trim() || "default";
    const nicheMeta = NICHE_DEFAULT_META[selectedNiche] || NICHE_DEFAULT_META.default;
    const effectivePrimaryColor = input.primaryColor?.trim() || nicheMeta.color;

    if (!cleanMapsUrl && !manualCompanyName) {
      return {
        success: false,
        error: "Informe o nome do negócio ou cole o link do Google Maps.",
      };
    }

    if (!cleanWhatsapp) {
      return {
        success: false,
        error: "Por favor, informe o número de WhatsApp da empresa.",
      };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Usuário não autenticado." };
    }

    let isSuper = checkIsSuperAdmin(user);
    if (!isSuper) {
      try {
        const { data: profileRow } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        if (profileRow?.role === "super_admin") {
          isSuper = true;
        }
      } catch {}
    }

    if (!isSuper) {
      const { data: tenantUser } = await supabase
        .from("tenant_users")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();

      if (checkIsSuperAdmin(user, tenantUser?.role)) {
        isSuper = true;
      }
    }

    if (!isSuper) {
      return { success: false, error: "Acesso restrito ao Super Admin." };
    }

    const db = createAdminClient();

    let companyName = manualCompanyName;
    let googlePlaceId = "";
    let formattedAddress = manualAddress;
    let category = nicheMeta.category;
    let rating: number | null = null;
    let reviewCount: number | null = 0;
    let placePhotos: string[] = [];
    let latitude: number | null = null;
    let longitude: number | null = null;
    let editorialSummary = manualDescription;
    let openingHours: string[] | null = null;
    let searchName = "";
    const reviewsToSave: Array<{
      author_name: string;
      rating: number;
      text: string;
      relative_time?: string;
      author_photo_url?: string;
    }> = [];

    // 1. Se houver link/Place ID do Google Maps, tenta enriquecer via Google Places API
    if (cleanMapsUrl) {
      const resolvedUrl = await resolveShortGoogleMapsUrl(cleanMapsUrl);

      const chijMatch = resolvedUrl.match(/(ChIJ[a-zA-Z0-9_\-]{20,})/);
      if (chijMatch && chijMatch[1]) {
        googlePlaceId = chijMatch[1];
      }

      const coordsMatch = resolvedUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
      if (coordsMatch && coordsMatch[1] && coordsMatch[2]) {
        latitude = parseFloat(coordsMatch[1]);
        longitude = parseFloat(coordsMatch[2]);
      }

      const placeNameMatch = resolvedUrl.match(/\/place\/([^/@?]+)/);
      if (placeNameMatch && placeNameMatch[1]) {
        searchName = decodeURIComponent(placeNameMatch[1].replace(/\+/g, " "));
        if (searchName.includes(",")) {
          searchName = searchName.split(",")[0].trim();
        }
      }

      const apiKey = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY;

      if (apiKey) {
        try {
          let placeDetailsData: any = null;

          if (googlePlaceId) {
            const detailsUrl = `https://places.googleapis.com/v1/places/${googlePlaceId}`;
            const fields = [
              "id",
              "displayName",
              "formattedAddress",
              "rating",
              "userRatingCount",
              "reviews",
              "editorialSummary",
              "photos",
              "primaryTypeDisplayName",
              "location",
              "regularOpeningHours",
              "currentOpeningHours",
            ].join(",");

            const detailsRes = await fetch(detailsUrl, {
              headers: {
                "Content-Type": "application/json",
                "X-Goog-Api-Key": apiKey,
                "X-Goog-FieldMask": fields,
              },
            });

            if (detailsRes.ok) {
              placeDetailsData = await detailsRes.json();
            }
          }

          if (!placeDetailsData && (searchName || cleanMapsUrl)) {
            const searchUrl = "https://places.googleapis.com/v1/places:searchText";
            const queryText = searchName || cleanMapsUrl;
            const fields = [
              "places.id",
              "places.displayName",
              "places.formattedAddress",
              "places.rating",
              "places.userRatingCount",
              "places.reviews",
              "places.editorialSummary",
              "places.photos",
              "places.primaryTypeDisplayName",
              "places.location",
              "places.regularOpeningHours",
              "places.currentOpeningHours",
            ].join(",");

            const searchRes = await fetch(searchUrl, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Goog-Api-Key": apiKey,
                "X-Goog-FieldMask": fields,
              },
              body: JSON.stringify({
                textQuery: queryText,
                languageCode: "pt-BR",
              }),
            });

            if (searchRes.ok) {
              const searchJson = await searchRes.json();
              if (searchJson.places && searchJson.places.length > 0) {
                placeDetailsData = searchJson.places[0];
              }
            }
          }

          if (placeDetailsData) {
            if (placeDetailsData.id) googlePlaceId = placeDetailsData.id;
            if (!companyName && placeDetailsData.displayName?.text) {
              companyName = placeDetailsData.displayName.text;
            }
            if (!formattedAddress && placeDetailsData.formattedAddress) {
              formattedAddress = placeDetailsData.formattedAddress;
            }
            if (placeDetailsData.rating) {
              rating = parseFloat(placeDetailsData.rating);
            }
            if (placeDetailsData.userRatingCount) {
              reviewCount = parseInt(placeDetailsData.userRatingCount, 10);
            }
            if (
              selectedNiche === "default" &&
              placeDetailsData.primaryTypeDisplayName?.text
            ) {
              category = placeDetailsData.primaryTypeDisplayName.text;
            }
            if (!editorialSummary && placeDetailsData.editorialSummary?.text) {
              editorialSummary = placeDetailsData.editorialSummary.text;
            }
            if (placeDetailsData.location) {
              latitude = placeDetailsData.location.latitude;
              longitude = placeDetailsData.location.longitude;
            }
            if (Array.isArray(placeDetailsData.photos)) {
              // Limita a no máximo 4 fotos principais para espelhar uma única vez no Supabase Storage
              placePhotos = placeDetailsData.photos
                .slice(0, 4)
                .map(
                  (ph: any) =>
                    `https://places.googleapis.com/v1/${ph.name}/media?maxWidthPx=1000&key=${apiKey}`
                );
            }
            if (Array.isArray(placeDetailsData.reviews)) {
              for (const r of placeDetailsData.reviews.slice(0, 5)) {
                reviewsToSave.push({
                  author_name: r.authorAttribution?.displayName || "Cliente Google",
                  rating: r.rating || 5,
                  text: r.text?.text || r.originalText?.text || "",
                  relative_time: r.relativePublishTimeDescription || "recentemente",
                  author_photo_url: r.authorAttribution?.photoUri || null,
                });
              }
            }
            const rawHours =
              placeDetailsData.currentOpeningHours?.weekdayDescriptions ||
              placeDetailsData.regularOpeningHours?.weekdayDescriptions ||
              placeDetailsData.current_opening_hours?.weekday_text ||
              placeDetailsData.opening_hours?.weekday_text ||
              null;
            if (rawHours) {
              openingHours = rawHours;
            }
          }
        } catch (apiErr) {
          console.warn("[createTenantAction] Erro ao consultar Places API:", apiErr);
        }
      }
    }

    // 2. Fallbacks limpos sem inventar dados de avaliação do Google
    if (!companyName) {
      companyName = searchName || "Novo Estabelecimento";
    }

    const neighborhoodCity = extractNeighborhoodAndCity(formattedAddress);
    const locationLabel = neighborhoodCity ? `em ${neighborhoodCity}` : "na sua região";
    const headline =
      manualDescription ||
      `Especialistas em ${category.toLowerCase()} com atendimento de alta qualidade e excelência ${locationLabel}.`;

    if (!editorialSummary) {
      editorialSummary = `Bem-vindo à ${companyName}! Atendimento dedicado, confiança e produtos/serviços de alto padrão ${locationLabel}.`;
    }

    // 3. Criação do Tenant com slug limpo (só adiciona sufixo -2, -3... se já estiver ocupado; nunca -1)
    const preferredSlugSource = input.customSlug?.trim() || companyName;
    const baseSlug = slugify(preferredSlugSource) || "empresa-local";
    let finalSlug = baseSlug;
    let counter = 2;

    while (true) {
      const { data: existingSlug } = await db
        .from("tenants")
        .select("id")
        .eq("slug", finalSlug)
        .maybeSingle();

      if (!existingSlug) break;
      finalSlug = `${baseSlug}-${counter}`;
      counter++;
    }

    const { data: newTenant, error: insertTenantError } = await db
      .from("tenants")
      .insert({
        name: companyName,
        slug: finalSlug,
        plan_tier: "free",
        niche: selectedNiche === "default" ? "servicos" : selectedNiche,
        theme_niche: selectedNiche === "default" ? "servicos" : selectedNiche,
        theme_settings: {
          template_id: "premium",
          niche: selectedNiche === "default" ? "servicos" : selectedNiche,
          primary_color: effectivePrimaryColor,
        },
        google_rating: rating,
        google_reviews_count: reviewCount ?? 0,
        google_place_id: googlePlaceId || null,
        presence_score: rating ? 75 : 55,
      })
      .select("id, name, slug")
      .maybeSingle();

    if (insertTenantError || !newTenant) {
      return {
        success: false,
        error: `Erro ao criar tenant: ${insertTenantError?.message || "Falha desconhecida"}`,
      };
    }

    const tenantId = newTenant.id;

    // 3.5 Espelha as fotos baixadas do Google UMA única vez para o Supabase Storage (nunca salva URL direta da Google Places API)
    const persistedPhotos: string[] = [];
    if (placePhotos.length > 0) {
      const { downloadAndPersistGoogleImage, isGooglePhotoUrl } = await import(
        "@/services/tenant-storage.service"
      );

      for (let idx = 0; idx < placePhotos.length; idx++) {
        const rawUrl = placePhotos[idx];
        if (!rawUrl) continue;
        if (!isGooglePhotoUrl(rawUrl)) {
          persistedPhotos.push(rawUrl);
          continue;
        }
        const mirrored = await downloadAndPersistGoogleImage({
          url: rawUrl,
          tenantId,
          photoType: idx === 0 ? "cover" : `photo_${idx + 1}`,
          niche: selectedNiche === "default" ? "servicos" : selectedNiche,
          category,
        });
        if (mirrored.success && mirrored.newUrl && !isGooglePhotoUrl(mirrored.newUrl)) {
          persistedPhotos.push(mirrored.newUrl);
        }
      }
    }

    if (persistedPhotos.length > 0) {
      await db
        .from("tenants")
        .update({ cover_image_url: persistedPhotos[0] })
        .eq("id", tenantId);
    }

    // 4. Criação do Profile em tenant_profiles apenas com URLs do Supabase Storage
    const logoUrl = persistedPhotos.length > 0 ? persistedPhotos[0] : null;

    const { error: profileError } = await db.from("tenant_profiles").insert({
      tenant_id: tenantId,
      name: companyName,
      description: headline,
      editorial_summary: editorialSummary,
      address: formattedAddress || null,
      phone_whatsapp: cleanWhatsapp,
      phone: cleanWhatsapp,
      logo_url: logoUrl,
      google_maps_url: cleanMapsUrl || null,
      google_place_id: googlePlaceId || null,
      rating: rating,
      google_rating: rating,
      review_count: reviewCount ?? 0,
      google_reviews_count: reviewCount ?? 0,
      business_category: category,
      opening_hours_json: openingHours,
      place_photos: persistedPhotos,
      latitude: latitude,
      longitude: longitude,
      template_id: "premium",
      primary_color: effectivePrimaryColor,
    });

    if (profileError) {
      console.warn("[createTenantAction] Erro ao criar perfil:", profileError);
    }

    // 5. Cadastra serviços informados manualmente ou serviços iniciais sugeridos sob consulta
    const manualServices = (input.services || [])
      .filter((s) => s && s.name && s.name.trim().length > 0)
      .map((s) => ({
        tenant_id: tenantId,
        name: s.name.trim(),
        description:
          s.description?.trim() ||
          `Atendimento especializado em ${s.name.trim()}.`,
        duration_minutes: 45,
        price:
          s.price !== null && s.price !== undefined && Number(s.price) > 0
            ? Number(s.price)
            : null,
        is_active: true,
      }));

    const servicesToInsert =
      manualServices.length > 0
        ? manualServices
        : [
            {
              tenant_id: tenantId,
              name: `Atendimento / Consulta em ${category}`,
              description:
                "Avaliação inicial dedicada e orçamento sob medida sem compromisso.",
              duration_minutes: 45,
              price: null,
              is_active: true,
            },
            {
              tenant_id: tenantId,
              name: "Serviço Especializado Personalizado",
              description:
                "Execução com técnicas avançadas e garantia de satisfação.",
              duration_minutes: 60,
              price: null,
              is_active: true,
            },
          ];

    await db.from("services").insert(servicesToInsert);

    // 6. Salva avaliações reais do Google se encontradas (Zero Mock Data)
    if (reviewsToSave.length > 0) {
      const reviewsPayload = reviewsToSave.map((r) => ({
        tenant_id: tenantId,
        author_name: r.author_name,
        rating: r.rating,
        text: r.text,
        relative_time: r.relative_time,
        author_photo_url: r.author_photo_url,
        is_official_google: true,
      }));
      await db.from("tenant_reviews").insert(reviewsPayload);
    }

    // 7. Vincula o usuário atual como super_admin em tenant_users
    await db.from("tenant_users").insert({
      tenant_id: tenantId,
      user_id: user.id,
      role: "super_admin",
    });

    // 8. Recalcula score de presença inicial
    try {
      const { scoreResult } = calculateLocalPresenceScore({
        tenant: {
          id: tenantId,
          name: companyName,
          slug: finalSlug,
          google_rating: rating,
          google_reviews_count: reviewCount ?? 0,
        },
        profile: {
          name: companyName,
          business_category: category,
          phone_whatsapp: cleanWhatsapp,
          phone: cleanWhatsapp,
          address: formattedAddress,
          description: headline,
          editorial_summary: editorialSummary,
          logo_url: logoUrl,
          place_photos: placePhotos,
          google_rating: rating,
          rating: rating,
          google_reviews_count: reviewCount ?? 0,
          review_count: reviewCount ?? 0,
        },
        servicesCount: servicesToInsert.length,
        productsCount: 0,
        postsCount: 0,
        reviews: reviewsToSave.map((r, idx) => ({
          id: `temp-${idx}`,
          rating: r.rating,
          text: r.text,
          reply_text: null,
        })),
        portfolioCount: 0,
      });

      await db
        .from("tenants")
        .update({
          presence_score: scoreResult.totalScore,
          updated_at: new Date().toISOString(),
        })
        .eq("id", tenantId);
    } catch {}

    // 9. Opcionalmente ativa o tenant recém-criado para redirecionar direto à tela de edição
    if (input.activateAfterCreate) {
      const cookieStore = await cookies();
      cookieStore.set("em_active_tenant_id", tenantId, {
        path: "/",
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    revalidatePath("/super-admin");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/configuracoes");
    revalidatePath("/admin/perfil");
    revalidatePath("/admin/dashboard");
    revalidatePath(`/${finalSlug}`);

    return {
      success: true,
      tenant: {
        id: newTenant.id,
        name: newTenant.name,
        slug: newTenant.slug,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao cadastrar estabelecimento";
    return { success: false, error: msg };
  }
}

/**
 * Wrapper mantido para retrocompatibilidade com chamadas que passam (mapsUrl, whatsapp).
 */
export async function createTenantFromGoogleMapsAction(
  mapsUrl: string,
  whatsapp: string
): Promise<{
  success: boolean;
  tenant?: { id: string; name: string; slug: string };
  error?: string;
}> {
  return createTenantAction({ mapsUrl, whatsapp });
}

/**
 * Ressincroniza os horários de funcionamento do Google Places para um tenant existente
 */
export async function syncTenantGoogleHoursAction(
  tenantId: string,
  googlePlaceId?: string
): Promise<{ success: boolean; opening_hours?: string[]; error?: string }> {
  try {
    if (!tenantId) {
      return { success: false, error: "ID da empresa não informado." };
    }

    const supabase = await createClient();

    let placeId = googlePlaceId;
    if (!placeId) {
      const { data: tenant } = await supabase
        .from("tenants")
        .select("google_place_id")
        .eq("id", tenantId)
        .maybeSingle();

      if (tenant?.google_place_id) {
        placeId = tenant.google_place_id;
      } else {
        const { data: profile } = await supabase
          .from("tenant_profiles")
          .select("google_place_id")
          .eq("tenant_id", tenantId)
          .maybeSingle();

        if (profile?.google_place_id) {
          placeId = profile.google_place_id;
        }
      }
    }

    if (!placeId) {
      return {
        success: false,
        error: "Esta empresa não possui um Google Place ID vinculado para sincronização.",
      };
    }

    const apiKey =
      process.env.GOOGLE_PLACES_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY;

    if (!apiKey) {
      return {
        success: false,
        error: "Chave da Google Places API não configurada no servidor.",
      };
    }

    let hours: string[] = [];

    // 1. Tenta consulta via Google Places Details API (Legacy)
    try {
      const legacyUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(
        placeId
      )}&fields=current_opening_hours,opening_hours&language=pt-BR&key=${apiKey}`;

      const legacyRes = await fetch(legacyUrl);
      if (legacyRes.ok) {
        const legacyData = await legacyRes.json();
        const legacyHours =
          legacyData.result?.current_opening_hours?.weekday_text ||
          legacyData.result?.opening_hours?.weekday_text;

        if (Array.isArray(legacyHours) && legacyHours.length > 0) {
          hours = legacyHours;
        }
      }
    } catch (err) {
      console.warn("[syncTenantGoogleHoursAction] Aviso na API Legacy:", err);
    }

    // 2. Fallback para Google Places API (New) se não obteve horários
    if (hours.length === 0) {
      try {
        const newUrl = `https://places.googleapis.com/v1/places/${encodeURIComponent(
          placeId
        )}?languageCode=pt-BR`;

        const newRes = await fetch(newUrl, {
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "currentOpeningHours,regularOpeningHours",
          },
        });

        if (newRes.ok) {
          const newData = await newRes.json();
          const newHours =
            newData.currentOpeningHours?.weekdayDescriptions ||
            newData.regularOpeningHours?.weekdayDescriptions;

          if (Array.isArray(newHours) && newHours.length > 0) {
            hours = newHours;
          }
        }
      } catch (err) {
        console.warn("[syncTenantGoogleHoursAction] Aviso na API New:", err);
      }
    }

    if (hours.length === 0) {
      return {
        success: false,
        error: "A ficha do Google Places não possui horários cadastrados ou a API não retornou dados.",
      };
    }

    // 3. Atualiza tenants e tenant_profiles
    await supabase
      .from("tenants")
      .update({
        opening_hours: hours,
        updated_at: new Date().toISOString(),
      })
      .eq("id", tenantId);

    await supabase
      .from("tenant_profiles")
      .update({
        opening_hours_json: hours,
        updated_at: new Date().toISOString(),
      })
      .eq("tenant_id", tenantId);

    revalidatePath("/super-admin");
    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/configuracoes");

    return {
      success: true,
      opening_hours: hours,
    };
  } catch (err: any) {
    console.error("[syncTenantGoogleHoursAction] Erro:", err);
    return {
      success: false,
      error: err.message || "Erro inesperado ao sincronizar horários do Google.",
    };
  }
}

const RESERVED_SLUGS = new Set([
  "www",
  "app",
  "admin",
  "super-admin",
  "local",
  "api",
  "login",
  "register",
  "fatura",
  "orcamento",
  "diagnostico",
  "sitemap",
]);

/**
 * Verifica disponibilidade de um slug de vitrine (ignorando a própria loja atual).
 */
export async function checkSlugAvailabilityAction(
  rawSlug: string,
  currentTenantId?: string
): Promise<{
  available: boolean;
  normalizedSlug: string;
  error?: string;
}> {
  try {
    const normalizedSlug = slugify(rawSlug || "");
    if (!normalizedSlug || normalizedSlug.length < 3) {
      return {
        available: false,
        normalizedSlug,
        error: "O endereço deve ter pelo menos 3 caracteres (letras, números ou hífen).",
      };
    }

    if (RESERVED_SLUGS.has(normalizedSlug)) {
      return {
        available: false,
        normalizedSlug,
        error: "Este endereço é reservado pelo sistema.",
      };
    }

    const db = createAdminClient();
    let query = db
      .from("tenants")
      .select("id")
      .eq("slug", normalizedSlug);

    if (currentTenantId) {
      query = query.neq("id", currentTenantId);
    }

    const { data: existing } = await query.maybeSingle();

    if (existing) {
      return {
        available: false,
        normalizedSlug,
        error: "Este endereço já está em uso por outra loja.",
      };
    }

    return { available: true, normalizedSlug };
  } catch (err) {
    return {
      available: false,
      normalizedSlug: slugify(rawSlug || ""),
      error:
        err instanceof Error
          ? err.message
          : "Erro ao verificar disponibilidade.",
    };
  }
}

/**
 * Atualiza o slug (endereço público https://[slug].oficinatec.com.br) de uma loja
 * com validação de permissão (dono da loja ou Super Admin) e disponibilidade.
 */
export async function updateTenantSlugAction(input: {
  tenantId?: string;
  newSlug: string;
}): Promise<{
  success: boolean;
  slug?: string;
  error?: string;
}> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx?.tenantId) {
      return {
        success: false,
        error: authError || "Sessão expirada. Faça login novamente.",
      };
    }

    const targetTenantId =
      tenantCtx.isSuperAdmin && input.tenantId
        ? input.tenantId
        : tenantCtx.tenantId;

    const availability = await checkSlugAvailabilityAction(
      input.newSlug,
      targetTenantId
    );
    if (!availability.available) {
      return {
        success: false,
        error: availability.error || "Endereço indisponível.",
      };
    }

    const db = createAdminClient();
    const { data: currentRow } = await db
      .from("tenants")
      .select("slug")
      .eq("id", targetTenantId)
      .maybeSingle();

    const oldSlug = currentRow?.slug || "";

    const { error: updateErr } = await db
      .from("tenants")
      .update({
        slug: availability.normalizedSlug,
        updated_at: new Date().toISOString(),
      })
      .eq("id", targetTenantId);

    if (updateErr) {
      return {
        success: false,
        error: `Erro ao salvar endereço: ${updateErr.message}`,
      };
    }

    revalidatePath("/super-admin");
    revalidatePath("/admin", "layout");
    revalidatePath("/admin/configuracoes");
    revalidatePath("/admin/perfil");
    revalidatePath("/admin/dashboard");
    revalidatePath("/sitemap.xml");
    if (oldSlug) revalidatePath(`/${oldSlug}`);
    revalidatePath(`/${availability.normalizedSlug}`);

    return {
      success: true,
      slug: availability.normalizedSlug,
    };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Erro inesperado ao atualizar endereço da vitrine.",
    };
  }
}

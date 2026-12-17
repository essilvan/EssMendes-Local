"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { updateProfileSchema } from "@/lib/validations/profile.schema";
import { revalidatePath } from "next/cache";

export interface ProfileActionState {
  success?: boolean;
  error?: string;
  message?: string;
}

export async function updateTenantProfileAction(
  _prevState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  const rawRatingStr = formData.get("rating")?.toString().trim() || "";
  const rawReviewCountStr = formData.get("reviewCount")?.toString().trim() || "";
  const parsedRatingVal =
    rawRatingStr && !Number.isNaN(Number(rawRatingStr)) && Number(rawRatingStr) > 0
      ? Number(rawRatingStr)
      : null;
  const parsedReviewCountVal =
    rawReviewCountStr && !Number.isNaN(Number(rawReviewCountStr)) && Number(rawReviewCountStr) > 0
      ? Math.floor(Number(rawReviewCountStr))
      : 0;

  const rawData = {
    companyName: formData.get("companyName")?.toString().trim() || "",
    description: formData.get("description")?.toString().trim() || "",
    editorialSummary: formData.get("editorialSummary")?.toString().trim() || "",
    phoneWhatsapp: formData.get("phoneWhatsapp")?.toString().trim() || "",
    address: formData.get("address")?.toString().trim() || "",
    logoUrl: formData.get("logoUrl")?.toString().trim() || "",
    primaryColor: formData.get("primaryColor")?.toString().trim() || "",
    googleMapsUrl: formData.get("googleMapsUrl")?.toString().trim() || "",
    googleReviewUrl: formData.get("googleReviewUrl")?.toString().trim() || "",
    rating: parsedRatingVal,
    reviewCount: parsedReviewCountVal,
    placePhotos: formData.get("placePhotos")?.toString().trim() || "",
    templateId: formData.get("templateId")?.toString().trim() || "premium",
    themeNiche: formData.get("themeNiche")?.toString().trim() || "",
    businessAttributes: formData.get("businessAttributes")?.toString().trim() || "",
    coverImageUrl: formData.get("coverImageUrl")?.toString().trim() || "",
    serviceFeeEnabled: formData.get("serviceFeeEnabled") === "true",
    serviceFeePercent: formData.get("serviceFeePercent")
      ? Number(formData.get("serviceFeePercent"))
      : 10,
    showBookingWidget: formData.get("showBookingWidget") === "true",
  };

  // 1. Validação com Zod
  const validation = updateProfileSchema.safeParse(rawData);
  if (!validation.success) {
    const firstError = validation.error.issues[0]?.message || "Dados inválidos.";
    console.error("[updateTenantProfileAction] Erro de validação Zod:", firstError, rawData);
    return { error: firstError };
  }

  const {
    companyName,
    description,
    editorialSummary,
    phoneWhatsapp,
    address,
    logoUrl,
    primaryColor,
    googleMapsUrl,
    googleReviewUrl,
    rating,
    reviewCount,
    placePhotos: rawPlacePhotos,
    templateId,
    themeNiche,
    businessAttributes,
    coverImageUrl,
    serviceFeeEnabled,
    serviceFeePercent,
    showBookingWidget,
  } = validation.data;

  // 2. Obter tenant_id e usuário autenticado com tratamento de erros
  const { data: tenantContext, error: tenantContextError } = await getAuthenticatedTenant();
  if (tenantContextError || !tenantContext) {
    console.error("[updateTenantProfileAction] Erro ao obter tenant autenticado:", tenantContextError);
    return { error: tenantContextError || "Sessão expirada. Faça login novamente." };
  }

  const tenantId = tenantContext.tenantId;
  const adminSupabase = createAdminClient();

  // Tratamento seguro do array de fotos
  let parsedPhotos: string[] | undefined;
  if (rawPlacePhotos) {
    try {
      const parsed = JSON.parse(rawPlacePhotos);
      if (Array.isArray(parsed)) {
        parsedPhotos = parsed.filter((p) => typeof p === "string" && p.trim().length > 0);
      }
    } catch {
      console.warn("[updateTenantProfileAction] Falha ao parsear placePhotos");
    }
  }

  // Tratamento seguro do objeto JSON de atributos e comodidades
  let parsedBusinessAttributes: Record<string, any> | undefined;
  if (businessAttributes) {
    try {
      const parsed = JSON.parse(businessAttributes);
      if (parsed && typeof parsed === "object") {
        parsedBusinessAttributes = parsed;
      }
    } catch {
      console.warn("[updateTenantProfileAction] Falha ao parsear businessAttributes");
    }
  }

  try {
    // 3. Atualizar nome, theme_niche, theme_settings e business_attributes na tabela `tenants`
    console.log("[updateTenantProfileAction] Salvando template, nicho e atributos no Supabase:", {
      templateId,
      themeNiche,
      primaryColor,
    });
    const normalizedRating =
      rating !== null && rating !== undefined && Number(rating) > 0
        ? Number(rating)
        : null;
    const normalizedReviewCount =
      reviewCount !== null && reviewCount !== undefined && Number(reviewCount) > 0
        ? Math.floor(Number(reviewCount))
        : 0;

    const resolvedShowBookingWidget = Boolean(showBookingWidget);

    const tenantUpdateData: Record<string, any> = {
      name: companyName,
      niche: themeNiche || "servicos",
      theme_niche: themeNiche || "servicos",
      google_rating: normalizedRating,
      google_reviews_count: normalizedReviewCount,
      show_booking_widget: resolvedShowBookingWidget,
      theme_settings: {
        template_id: templateId || "premium",
        niche: themeNiche || "servicos",
        primary_color: primaryColor || "#0d9488",
        show_booking_widget: resolvedShowBookingWidget,
        hide_booking_widget: !resolvedShowBookingWidget,
      },
      updated_at: new Date().toISOString(),
    };

    if (parsedBusinessAttributes !== undefined) {
      tenantUpdateData.business_attributes = parsedBusinessAttributes;
    }

    if (coverImageUrl) {
      tenantUpdateData.cover_image_url = coverImageUrl;
    }

    if (googleReviewUrl !== undefined) {
      tenantUpdateData.google_review_url = googleReviewUrl || null;
    }

    if (serviceFeeEnabled !== undefined) {
      tenantUpdateData.service_fee_enabled = Boolean(serviceFeeEnabled);
    }

    if (serviceFeePercent !== undefined && !isNaN(Number(serviceFeePercent))) {
      tenantUpdateData.service_fee_percent = Number(serviceFeePercent);
    }

    let { error: tenantError } = await adminSupabase
      .from("tenants")
      .update(tenantUpdateData)
      .eq("id", tenantId);

    // Fallback gracioso caso a coluna show_booking_widget ainda não tenha sido aplicada no banco remoto
    if (tenantError && tenantError.code === "PGRST204") {
      const { show_booking_widget: _ignored, ...fallbackTenantUpdate } = tenantUpdateData;
      const retryRes = await adminSupabase
        .from("tenants")
        .update(fallbackTenantUpdate)
        .eq("id", tenantId);
      tenantError = retryRes.error;
    }

    if (tenantError) {
      console.error("[updateTenantProfileAction] Erro no Supabase ao atualizar tabela 'tenants':", tenantError);
      return { error: `Erro ao atualizar dados da empresa: ${tenantError.message}` };
    }

    // 4. Upsert na tabela `tenant_profiles` com injeção segura de tenant_id
    const profilePayload: Record<string, any> = {
      tenant_id: tenantId,
      name: companyName,
      description: description || null,
      editorial_summary: editorialSummary || description || null,
      phone_whatsapp: phoneWhatsapp || null,
      address: address || null,
      logo_url: logoUrl || null,
      primary_color: primaryColor || "#0d9488",
      template_id: templateId || themeNiche || "premium",
      google_maps_url: googleMapsUrl || null,
      rating: normalizedRating,
      google_rating: normalizedRating,
      review_count: normalizedReviewCount,
      google_reviews_count: normalizedReviewCount,
      updated_at: new Date().toISOString(),
    };

    if (coverImageUrl) {
      profilePayload.cover_image_url = coverImageUrl;
      profilePayload.hero_image_url = coverImageUrl;
    }

    if (parsedPhotos !== undefined) {
      profilePayload.place_photos = parsedPhotos;
    }

    if (parsedBusinessAttributes !== undefined) {
      profilePayload.business_attributes = parsedBusinessAttributes;
    }

    let { error: profileError } = await adminSupabase
      .from("tenant_profiles")
      .upsert(profilePayload, { onConflict: "tenant_id" });

    // Fallback gracioso caso alguma coluna opcional ainda não exista no Supabase remoto
    if (profileError && profileError.code === "PGRST204") {
      const fallbackPayload: Record<string, any> = {
        tenant_id: tenantId,
        description: description || null,
        phone_whatsapp: phoneWhatsapp || null,
        address: address || null,
        logo_url: logoUrl || null,
        primary_color: primaryColor || "#0d9488",
        google_maps_url: googleMapsUrl || null,
        rating: normalizedRating,
        review_count: normalizedReviewCount,
        updated_at: new Date().toISOString(),
      };
      if (parsedPhotos !== undefined) {
        fallbackPayload.place_photos = parsedPhotos;
      }
      const fallbackRes = await adminSupabase
        .from("tenant_profiles")
        .upsert(fallbackPayload, { onConflict: "tenant_id" });
      profileError = fallbackRes.error;
    }

    if (profileError) {
      console.error("[updateTenantProfileAction] Erro no Supabase ao atualizar tabela 'tenant_profiles':", profileError);
      return { error: `Erro ao salvar perfil do estabelecimento: ${profileError.message}` };
    }

    // 5. Revalidação de Cache das páginas (incluindo vitrine pública em subdomínios)
    revalidatePath("/", "layout");
    revalidatePath("/admin/configuracoes");
    revalidatePath("/admin/perfil");
    revalidatePath("/admin/dashboard");
    if (tenantContext.tenant?.slug) {
      revalidatePath(`/${tenantContext.tenant.slug}`);
    }

    return {
      success: true,
      message: "Configurações do estabelecimento salvas com sucesso!",
    };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : "Erro inesperado";
    console.error("[updateTenantProfileAction] Exceção capturada ao salvar perfil:", err);
    return {
      error: `Erro ao processar alterações: ${errorMsg}`,
    };
  }
}

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { ProfileForm } from "@/components/admin/ProfileForm";
import { StorePerformanceAndRankingPanel } from "@/components/admin/StorePerformanceAndRankingPanel";
import { TenantSlugEditor } from "@/components/admin/TenantSlugEditor";
import { buildDefaultRankingKeyword } from "@/utils/ranking-keyword";
import { resolveShowBookingWidget } from "@/utils/booking-widget";
import type { GoogleRankingRecord } from "@/app/api/check-ranking/route";
import {
  getStoreEventsSummary,
  type StoreEventsSummary,
} from "@/services/store-events.service";
import { Settings, AlertCircle } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ConfiguracoesPage() {
  let tenant: any = null;
  let profile: any = null;
  let settings: any[] = [];
  let rawServices: any[] = [];
  let initialRankings: GoogleRankingRecord[] = [];
  let rankingsTableMissing = false;
  let storeEventsSummary: StoreEventsSummary | null = null;
  let user: any = null;
  let tenantError: string | null = null;

  try {
    const supabase = await createClient(); // cliente server com cookies

    // 1. Buscar usuário logado
    const {
      data: { user: authUser },
      error: authError,
    } = await supabase.auth.getUser();
    user = authUser || null;

    if (authError) {
      console.warn("[ConfiguracoesPage] Aviso ao obter auth user:", authError.message);
    }

    // 2. Tentar obter o contexto do tenant autenticado via getAuthenticatedTenant
    let authenticatedTenantId: string | null = null;
    try {
      const tenantRes = await getAuthenticatedTenant();
      if (tenantRes?.data?.tenantId) {
        authenticatedTenantId = tenantRes.data.tenantId;
      }
      if (tenantRes?.error) {
        tenantError = tenantRes.error;
      }
    } catch (authErr: any) {
      console.warn("[ConfiguracoesPage] Aviso defensivo ao autenticar tenant:", authErr);
      tenantError = authErr?.message || null;
    }

    // 3. Buscar tenant no banco usando maybeSingle()
    if (authenticatedTenantId) {
      const { data: tenantData, error: tErr } = await supabase
        .from("tenants")
        .select("*")
        .eq("id", authenticatedTenantId)
        .maybeSingle();

      if (!tErr && tenantData) {
        tenant = tenantData;
      } else if (tErr) {
        console.warn("[ConfiguracoesPage] Aviso ao buscar tenant por ID:", tErr.message);
      }
    }

    // Fallback: se não encontrou pelo authenticatedTenantId e temos usuário logado
    if (!tenant && user) {
      const { data: tenantData, error: fallbackErr } = await supabase
        .from("tenants")
        .select("*")
        .maybeSingle();

      if (!fallbackErr && tenantData) {
        tenant = tenantData;
      }
    }

    // 4. Buscar profile no banco usando maybeSingle()
    if (tenant?.id) {
      const { data: profileData, error: pErr } = await supabase
        .from("tenant_profiles")
        .select("*")
        .eq("tenant_id", tenant.id)
        .maybeSingle();

      if (!pErr && profileData) {
        profile = profileData;
      } else if (pErr) {
        console.warn("[ConfiguracoesPage] Aviso ao buscar profile:", pErr.message);
      }

      // 5. Buscar serviços cadastrados usando select
      try {
        const { data: servs, error: sErr } = await supabase
          .from("services")
          .select("id, name, description, price, duration_minutes, is_active, created_at")
          .eq("tenant_id", tenant.id)
          .order("created_at", { ascending: false });

        if (!sErr && servs) {
          rawServices = servs;
        }
      } catch (sEx) {
        console.warn("[ConfiguracoesPage] Aviso ao buscar services:", sEx);
      }

      // 5.5 Buscar últimas 2 medições de ranking local no Google (sob demanda)
      try {
        const adminDb = createAdminClient();
        const { data: rankRows, error: rankErr } = await adminDb
          .from("google_rankings")
          .select("*")
          .eq("store_id", tenant.id)
          .order("checked_at", { ascending: false })
          .limit(2);

        if (rankErr?.code === "42P01") {
          rankingsTableMissing = true;
        } else if (!rankErr && Array.isArray(rankRows)) {
          initialRankings = rankRows as GoogleRankingRecord[];
        }
      } catch {}

      // 5.6 Buscar resumo de movimentações da vitrine (store_events)
      try {
        storeEventsSummary = await getStoreEventsSummary(tenant.id, "30d");
      } catch {}
    }

    // 6. Buscar platform_settings com tolerância a ausência da tabela
    try {
      const { data: settingsData, error: setErr } = await supabase
        .from("platform_settings")
        .select("*");

      if (!setErr && settingsData) {
        settings = settingsData;
      }
    } catch (setEx) {
      console.warn("[ConfiguracoesPage] Aviso platform_settings:", setEx);
    }
  } catch (err) {
    console.error("Erro defensivo ao carregar dados de configuracoes:", err);
  }

  // 2. TRATAMENTO DE VALORES NULOS NO RETORNO:
  // Garantir que tenant e profile passem com objetos padrão vazios `{}` caso venham nulos
  const safeTenant = tenant || {};
  const safeProfile = profile || {};

  let cleanPlacePhotos: string[] = [];
  if (safeProfile.place_photos) {
    if (Array.isArray(safeProfile.place_photos)) {
      cleanPlacePhotos = safeProfile.place_photos.filter(
        (p: any) => typeof p === "string" && p.trim().length > 0
      );
    } else if (typeof safeProfile.place_photos === "string") {
      try {
        const parsed = JSON.parse(safeProfile.place_photos);
        if (Array.isArray(parsed)) {
          cleanPlacePhotos = parsed.filter(
            (p: any) => typeof p === "string" && p.trim().length > 0
          );
        }
      } catch {
        if (safeProfile.place_photos.startsWith("http")) {
          cleanPlacePhotos = [safeProfile.place_photos];
        }
      }
    }
  }

  const initialData = {
    tenantId: safeTenant.id || "",
    companyName:
      safeTenant.name ||
      (user?.user_metadata?.company_name as string) ||
      "",
    description: safeProfile.description || "",
    editorialSummary: safeProfile.editorial_summary || safeProfile.description || "",
    phoneWhatsapp: safeProfile.phone_whatsapp || safeTenant.phone || "",
    address: safeProfile.address || safeTenant.address || "",
    logoUrl: safeProfile.logo_url || (cleanPlacePhotos.length > 0 ? cleanPlacePhotos[0] : ""),
    coverImageUrl:
      safeTenant.cover_image_url ||
      safeProfile.cover_image_url ||
      safeProfile.hero_image_url ||
      "",
    placePhotos: cleanPlacePhotos,
    primaryColor:
      safeTenant.theme_settings?.primary_color ||
      safeProfile.primary_color ||
      "#0d9488",
    themeNiche:
      safeTenant.niche ||
      safeTenant.theme_settings?.niche ||
      safeTenant.theme_niche ||
      safeProfile.template_id ||
      "default",
    themeSettings: safeTenant.theme_settings || null,
    googlePlaceId:
      safeTenant.google_place_id || safeProfile.google_place_id || "",
    googleMapsUrl: safeProfile.google_maps_url || "",
    googleReviewUrl:
      safeTenant.google_review_url ||
      (safeTenant.google_place_id
        ? `https://search.google.com/local/writereview?placeid=${safeTenant.google_place_id}`
        : ""),
    serviceFeeEnabled: Boolean(safeTenant.service_fee_enabled),
    serviceFeePercent:
      safeTenant.service_fee_percent !== null &&
      safeTenant.service_fee_percent !== undefined
        ? Number(safeTenant.service_fee_percent)
        : 10,
    showBookingWidget: resolveShowBookingWidget(safeTenant, safeProfile),
    rating:
      safeProfile.google_rating ?? safeProfile.rating ?? safeTenant.google_rating
        ? Number(
            safeProfile.google_rating ??
              safeProfile.rating ??
              safeTenant.google_rating
          )
        : null,
    reviewCount:
      safeProfile.google_reviews_count ??
      safeProfile.review_count ??
      safeTenant.google_reviews_count
        ? Number(
            safeProfile.google_reviews_count ??
              safeProfile.review_count ??
              safeTenant.google_reviews_count
          )
        : 0,
    slug: safeTenant.slug || "",
    businessAttributes:
      safeTenant.business_attributes ||
      safeProfile.business_attributes ||
      null,
    services: (rawServices || []).map((s: any) => ({
      id: s?.id || "",
      name: s?.name || "Serviço",
      description: s?.description || null,
      price: s?.price !== null && s?.price !== undefined ? Number(s.price) : null,
      duration_minutes: s?.duration_minutes !== null && s?.duration_minutes !== undefined && Number(s?.duration_minutes) > 0 ? Number(s.duration_minutes) : null,
      show_duration: Boolean(s?.show_duration),
      is_active: Boolean(s?.is_active),
      created_at: s?.created_at || new Date().toISOString(),
    })),
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-600/20">
          <Settings className="h-3.5 w-3.5" />
          <span>Configurações do Estabelecimento</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Perfil & Informações Públicas
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Personalize as informações do seu negócio que aparecem para seus clientes.
        </p>
      </div>

      {tenantError && !tenant && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">Aviso de sincronização:</p>
            <p className="mt-0.5">{tenantError}</p>
          </div>
        </div>
      )}

      {/* Métricas da Vitrine, Ranking Local & Relatório Executivo PDF */}
      {safeTenant.id && (
        <StorePerformanceAndRankingPanel
          storeId={safeTenant.id}
          storeName={initialData.companyName || "Sua Loja"}
          googlePlaceId={safeTenant.google_place_id || safeProfile.google_place_id || null}
          defaultKeyword={buildDefaultRankingKeyword({
            niche: initialData.themeNiche,
            category: safeProfile.business_category,
            address: initialData.address,
            storeName: initialData.companyName,
          })}
          initialSummary={
            storeEventsSummary || {
              range: "30d",
              page_views: 0,
              whatsapp_clicks: 0,
              map_clicks: 0,
              conversion_rate: 0,
              top_whatsapp_services: [],
            }
          }
          initialRankings={initialRankings}
          rankingsTableMissing={rankingsTableMissing}
        />
      )}

      {/* Editor Rápido do Endereço da Vitrine (Slug dinâmico por nicho) */}
      {safeTenant.id && (
        <TenantSlugEditor
          tenantId={safeTenant.id}
          initialSlug={initialData.slug}
          niche={initialData.themeNiche}
        />
      )}

      {/* Formulário Isolado com 'use client' */}
      <ProfileForm initialData={initialData} />
    </div>
  );
}

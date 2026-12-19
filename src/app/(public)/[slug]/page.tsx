import { createAdminClient } from "@/lib/supabase/admin";
import { notFound, permanentRedirect } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { PublicTenantHub } from "@/components/public/PublicTenantHub";
import { getPublicRestaurantMenuAction } from "@/services/restaurant.actions";
import { sanitizePhoneNumber } from "@/utils/phone";
import { getBusinessStatus } from "@/utils/opening-hours";
import { extractNeighborhoodAndCity, sanitizeDescription } from "@/utils/address";
import {
  extractTenantNiche,
  getTenantBaseDomain,
  getTenantPublicUrl,
} from "@/utils/tenant-url";
import { buildTenantIconsMetadata } from "@/lib/favicon";
import type { Service, TenantProfile, PortfolioItem, TenantReview, TenantPost, TenantProduct, TenantProfessional } from "@/types";

interface PublicPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export const revalidate = 60;

/**
 * Resolução resiliente do slug ou subdomínio do tenant
 */
async function resolveTenantSlug(slugParam: string): Promise<string> {
  let cleanSlug = typeof slugParam === "string" ? decodeURIComponent(slugParam).trim() : "";
  if (!cleanSlug) {
    try {
      const headerList = await headers();
      const rawHost = headerList.get("x-forwarded-host") || headerList.get("host") || "";
      const host = rawHost.toLowerCase().split(":")[0];
      if (host.endsWith(".localhost")) {
        cleanSlug = host.replace(".localhost", "").trim();
      } else if (host.endsWith(".oficinatec.com.br")) {
        cleanSlug = host.replace(".oficinatec.com.br", "").trim();
      } else if (host.endsWith(".essmendes.com.br")) {
        cleanSlug = host.replace(".essmendes.com.br", "").trim();
      }
    } catch {
      // Ignora se headers não estiver disponível
    }
  }
  return cleanSlug;
}

/**
 * 1. Geração Dinâmica de Metadados SEO Local Avançado
 */
export async function generateMetadata({
  params,
}: PublicPageProps): Promise<Metadata> {
  const { slug } = await params;
  const cleanSlug = await resolveTenantSlug(slug);
  const supabase = createAdminClient();

  // Busca flexível por slug ou custom_domain com select(*) seguro
  let { data: tenant } = await supabase
    .from("tenants")
    .select("*")
    .or(`slug.eq.${cleanSlug},custom_domain.eq.${cleanSlug}`)
    .maybeSingle();

  if (!tenant) {
    const directRes = await supabase
      .from("tenants")
      .select("*")
      .eq("slug", cleanSlug)
      .maybeSingle();
    tenant = directRes.data;
  }

  if (!tenant) {
    return {
      title: "EssMendes Local | Agendamentos",
      description: "Plataforma de presença digital e agendamento de serviços locais.",
      icons: buildTenantIconsMetadata({ niche: "automotive" }),
    };
  }

  const [profileRes, servicesRes, rawPostsRes] = await Promise.all([
    supabase
      .from("tenant_profiles")
      .select("name, description, editorial_summary, logo_url, address, phone_whatsapp, phone, business_category, place_photos, cover_image_url")
      .eq("tenant_id", tenant.id)
      .maybeSingle(),
    supabase
      .from("services")
      .select("name")
      .eq("tenant_id", tenant.id)
      .eq("is_active", true)
      .limit(10),
    supabase
      .from("tenant_posts")
      .select("tags, title")
      .eq("tenant_id", tenant.id)
      .eq("is_active", true)
      .limit(5),
  ]);

  const profile = profileRes.data;
  const services = servicesRes.data || [];
  const rawPosts = rawPostsRes.data || [];

  const displayName = (tenant as any)?.business_name || profile?.name || tenant.name || "Estabelecimento";
  const title = `${displayName} | EssMendes Local`;
  const description =
    (tenant as any)?.description ||
    profile?.description ||
    profile?.editorial_summary ||
    (services.length > 0
      ? `Conheça os serviços e produtos de ${displayName}: ${services.slice(0, 4).map((s: any) => s.name).filter(Boolean).join(", ")}.`
      : `Agende seu horário com ${displayName}`);

  const postTags: string[] = rawPosts.flatMap((p) => p.tags || []);
  const resolvedMetadataNiche = extractTenantNiche(tenant, profile);
  const canonicalUrl = getTenantPublicUrl(tenant.slug, resolvedMetadataNiche, "", displayName);

  // Trata fotos do local para Open Graph
  let ogImage = tenant.cover_image_url || profile?.cover_image_url || profile?.logo_url || null;
  if (!ogImage && profile?.place_photos) {
    if (Array.isArray(profile.place_photos) && profile.place_photos.length > 0) {
      ogImage = profile.place_photos[0];
    } else if (typeof profile.place_photos === "string") {
      try {
        const parsed = JSON.parse(profile.place_photos);
        if (Array.isArray(parsed) && parsed.length > 0) ogImage = parsed[0];
      } catch {
        if (profile.place_photos.startsWith("http")) ogImage = profile.place_photos;
      }
    }
  }

  const tenantCity = (tenant as any)?.city || extractNeighborhoodAndCity(profile?.address) || "Sua Região";

  const ogImages = ogImage
    ? [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: `Capa e presença digital de ${displayName}`,
        },
      ]
    : [];

  const dynamicKeywords = Array.from(
    new Set([
      displayName,
      tenant.name,
      profile?.name || tenant.name,
      profile?.business_category || "",
      "agendamento online",
      "horário marcado",
      "catálogo de serviços",
      "catálogo de produtos",
      "atendimento local",
      tenantCity,
      ...postTags,
    ])
  ).filter(Boolean);

  const icons = buildTenantIconsMetadata({
    logoUrl: profile?.logo_url || (tenant as any)?.logo_url || null,
    niche:
      (tenant as any)?.niche ||
      (tenant as any)?.theme_niche ||
      profile?.business_category ||
      (tenant as any)?.category ||
      "automotive",
    primaryColor: (tenant as any)?.theme_settings?.primaryColor || null,
  });

  return {
    title,
    description,
    icons,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "EssMendes Local",
      locale: "pt_BR",
      type: "website",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((i) => i.url),
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    keywords: dynamicKeywords,
  };
}

/**
 * 2. Página Pública do Estabelecimento (Local Business Hub)
 */
export default async function PublicTenantPage({ params }: PublicPageProps) {
  const { slug } = await params;
  const cleanSlug = await resolveTenantSlug(slug);
  const supabase = createAdminClient();

  // 2.1 Busca o tenant pelo slug ou custom_domain selecionando todas as colunas
  let { data: tenant } = await supabase
    .from("tenants")
    .select("*")
    .or(`slug.eq.${cleanSlug},custom_domain.eq.${cleanSlug}`)
    .maybeSingle();

  if (!tenant) {
    const directRes = await supabase
      .from("tenants")
      .select("*")
      .eq("slug", cleanSlug)
      .maybeSingle();
    tenant = directRes.data;
  }

  console.log("Dados do Tenant carregados:", { slug: cleanSlug, theme_niche: tenant?.theme_niche });

  if (!tenant) {
    notFound();
  }

  // 2.2 Fetch paralelo e resiliente de todas as tabelas filhas vinculadas ao tenant.id
  const [
    profileRes,
    servicesRes,
    portfolioRes,
    reviewsRes,
    postsRes,
    productsRes,
    professionalsRes,
  ] = await Promise.all([
    supabase
      .from("tenant_profiles")
      .select("*")
      .eq("tenant_id", tenant.id)
      .maybeSingle(),
    supabase
      .from("services")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("portfolio_items")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("is_active", true)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("tenant_reviews")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("is_visible", true)
      .order("created_at", { ascending: false }),
    supabase
      .from("tenant_posts")
      .select("*")
      .eq("tenant_id", tenant.id)
      .order("created_at", { ascending: false })
      .limit(24),
    supabase
      .from("tenant_products")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("is_available", true)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("tenant_professionals")
      .select("*")
      .eq("tenant_id", tenant.id)
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  const profile = profileRes.data;

  if (professionalsRes.error) {
    console.error("[PublicTenantPage] Erro ao carregar profissionais:", professionalsRes.error);
  }

  // 2.2.0 Tratamento Seguro dos Profissionais da Equipe + Roteamento de Orçamentos
  const quoteRoutingMap: Record<
    string,
    { receives_quotes?: boolean; is_primary_quote_contact?: boolean }
  > = (tenant?.theme_settings as any)?.quote_routing_professionals || {};

  const professionals: TenantProfessional[] = (professionalsRes.data || []).map((p: any) => {
    const routingFallback = quoteRoutingMap[p.id];
    const receivesQuotes =
      typeof p.receives_quotes === "boolean"
        ? p.receives_quotes
        : typeof routingFallback?.receives_quotes === "boolean"
        ? routingFallback.receives_quotes
        : true;
    const isPrimaryQuoteContact =
      typeof p.is_primary_quote_contact === "boolean"
        ? p.is_primary_quote_contact
        : typeof routingFallback?.is_primary_quote_contact === "boolean"
        ? routingFallback.is_primary_quote_contact
        : false;

    return {
      id: p.id,
      tenant_id: p.tenant_id,
      name: p.name,
      phone: p.phone,
      role_title: p.role_title || p.specialty || "Profissional",
      specialty: p.role_title || p.specialty || "Profissional",
      avatar_url: p.avatar_url || null,
      is_active: p.is_active ?? true,
      receives_quotes: receivesQuotes,
      is_primary_quote_contact: isPrimaryQuoteContact,
      created_at: p.created_at,
    };
  });

  // 2.2.1 Tratamento Seguro de Produtos Físicos
  const products: TenantProduct[] = (productsRes.data || []).map((p: any) => ({
    id: p.id,
    tenant_id: p.tenant_id,
    name: p.name,
    description: p.description || null,
    category: p.category || null,
    price: Number(p.price) || 0,
    promotional_price: p.promotional_price ? Number(p.promotional_price) : null,
    image_url: p.image_url || null,
    stock_quantity: p.stock_quantity !== undefined && p.stock_quantity !== null ? Number(p.stock_quantity) : null,
    is_available: p.is_available ?? true,
    is_featured: p.is_featured ?? false,
    display_order: p.display_order ?? 0,
    created_at: p.created_at,
    updated_at: p.updated_at,
  }));

  // 2.3 Tratamento Seguro e Tipagem dos Serviços
  if (servicesRes.error) {
    console.error("[PublicSlugPage] Erro ao carregar serviços públicos:", servicesRes.error);
  }
  const activeServices: Service[] = (servicesRes.data || [])
    .filter(Boolean)
    .map((s: any) => ({
      id: s?.id || "",
      tenant_id: s?.tenant_id || "",
      name: s?.name ?? "",
      description: s?.description ?? null,
      price: s?.price !== null && s?.price !== undefined ? Number(s.price) : null,
      duration_minutes:
        s?.duration_minutes !== null &&
        s?.duration_minutes !== undefined &&
        Number(s.duration_minutes) > 0
          ? Number(s.duration_minutes)
          : null,
      show_duration: Boolean(s?.show_duration),
      image_url: s?.image_url ?? null,
      eyebrow: s?.eyebrow ?? null,
      tags: Array.isArray(s?.tags)
        ? s.tags
        : typeof s?.tags === "string"
        ? s.tags.split(",").map((t: string) => t.trim()).filter(Boolean)
        : [],
      is_active: Boolean(s?.is_active),
      created_at: s?.created_at || new Date().toISOString(),
      updated_at: s?.updated_at || s?.created_at || new Date().toISOString(),
    }));

  // 2.4 Tratamento do Portfólio de Transformações (Apenas itens reais)
  const portfolioItems = (portfolioRes.data || []) as PortfolioItem[];

  // 2.5 Tratamento e Mapeamento Seguro de Avaliações Oficiais do Google Maps
  const { data: rawReviews, error: reviewsError } = reviewsRes;
  console.log('Reviews carregadas na vitrine:', rawReviews?.length, reviewsError);

  const reviews: TenantReview[] = (rawReviews || [])
    .filter((r: any) => r.is_visible !== false)
    .map((r: any) => ({
      id: r.id,
      tenant_id: r.tenant_id,
      author_name: r.author_name || r.author || "Cliente Google",
      author_photo_url: r.author_photo_url || r.profile_photo_url || r.photo_url || null,
      profile_photo_url: r.author_photo_url || r.profile_photo_url || null,
      author_url: r.author_url || null,
      rating: Number(r.rating) || 5,
      text: r.review_text || r.text || "",
      review_text: r.review_text || r.text || "",
      relative_time: r.relative_time_description || r.relative_time || "recentemente",
      relative_time_description: r.relative_time_description || r.relative_time || "recentemente",
      is_visible: r.is_visible ?? true,
      created_at: r.created_at,
      updated_at: r.updated_at,
    }));

  // 2.6 Tratamento e Filtragem de Posts / Artigos de SEO Ativos (suporta tenant_posts e fallback posts)
  let rawPostsList = postsRes.data || [];
  if (rawPostsList.length === 0) {
    try {
      const { data: legacyPosts } = await supabase
        .from("posts")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(6);
      if (Array.isArray(legacyPosts) && legacyPosts.length > 0) {
        rawPostsList = legacyPosts;
      }
    } catch {
      // prossegue se tabela posts não existir
    }
  }

  const posts: TenantPost[] = rawPostsList
    .filter(
      (p: any) =>
        p.is_active !== false &&
        p.show_on_site !== false &&
        p.is_published !== false &&
        (p.status === undefined || p.status === null || p.status === "published")
    )
    .slice(0, 6)
    .map((p: any) => ({
      id: p.id,
      tenant_id: p.tenant_id,
      title: p.title,
      content: p.content,
      image_url: p.image_url || p.cover_image || null,
      cta_type: p.cta_type || "booking",
      cta_label: p.cta_label || "Saiba mais",
      cta_url: p.cta_url || null,
      tags: Array.isArray(p.tags)
        ? p.tags
        : typeof p.tags === "string" && p.tags.trim()
        ? p.tags.split(",").map((t: string) => t.trim())
        : [],
      meta_description: p.meta_description || null,
      slug: p.slug || null,
      is_active: p.is_active ?? p.is_published ?? true,
      show_on_site: p.show_on_site !== false,
      published_at: p.published_at || p.created_at,
      created_at: p.created_at,
      updated_at: p.updated_at,
    }));

  // 2.7 Parsing Robusto de Fotos do Google Maps (place_photos)
  let cleanPlacePhotos: string[] = [];
  if (profile?.place_photos) {
    if (Array.isArray(profile.place_photos)) {
      cleanPlacePhotos = profile.place_photos.filter((p: any) => Boolean(p) && typeof p === "string");
    } else if (typeof profile.place_photos === "string") {
      try {
        const parsed = JSON.parse(profile.place_photos);
        if (Array.isArray(parsed)) {
          cleanPlacePhotos = parsed.filter((p: any) => Boolean(p) && typeof p === "string");
        }
      } catch {
        if (profile.place_photos.startsWith("http")) {
          cleanPlacePhotos = [profile.place_photos];
        }
      }
    }
  }

  // 2.8 Parsing Robusto de Horários de Funcionamento (opening_hours_json ou tenant.opening_hours)
  const rawHoursSource = profile?.opening_hours_json || (tenant as any)?.opening_hours || (profile as any)?.opening_hours;
  let cleanOpeningHours: string[] = [];
  if (rawHoursSource) {
    if (Array.isArray(rawHoursSource)) {
      cleanOpeningHours = rawHoursSource.filter((h: any) => Boolean(h) && typeof h === "string");
    } else if (typeof rawHoursSource === "string") {
      try {
        const parsed = JSON.parse(rawHoursSource);
        if (Array.isArray(parsed)) {
          cleanOpeningHours = parsed.filter((h: any) => Boolean(h) && typeof h === "string");
        }
      } catch {
        cleanOpeningHours = [rawHoursSource];
      }
    }
  }

  // 2.9 Objeto de Perfil Tipado com Todos os Campos Enriquecidos
  const fallbackLogo = profile?.logo_url || (cleanPlacePhotos.length > 0 ? cleanPlacePhotos[0] : null);
  const cleanDescription = sanitizeDescription(profile?.description, profile?.address);
  const typedProfile: TenantProfile | null = profile
    ? {
        id: profile.id,
        tenant_id: profile.tenant_id,
        name: profile.name || tenant.name,
        description: cleanDescription || null,
        editorial_summary: profile.editorial_summary || cleanDescription || null,
        phone_whatsapp: profile.phone_whatsapp || profile.phone || null,
        phone: profile.phone || profile.phone_whatsapp || null,
        address: profile.address || null,
        logo_url: fallbackLogo,
        template_id: profile.template_id || "default",
        primary_color: profile.primary_color || "#0d9488",
        google_maps_url: profile.google_maps_url || null,
        google_place_id: profile.google_place_id || null,
        place_id: profile.google_place_id || (profile as any).place_id || (tenant as any)?.google_place_id || (tenant as any)?.place_id || null,
        rating: profile.rating ?? profile.google_rating ?? null,
        google_rating: profile.google_rating ?? profile.rating ?? null,
        review_count: profile.review_count ?? profile.google_reviews_count ?? null,
        google_reviews_count: profile.google_reviews_count ?? profile.review_count ?? null,
        business_category: profile.business_category || null,
        opening_hours_json: cleanOpeningHours.length > 0 ? cleanOpeningHours : null,
        latitude: typeof profile.latitude === "number" ? profile.latitude : null,
        longitude: typeof profile.longitude === "number" ? profile.longitude : null,
        hero_image_url: profile.hero_image_url || (cleanPlacePhotos.length > 0 ? cleanPlacePhotos[0] : null),
        place_photos: cleanPlacePhotos,
        cover_image_url: profile.cover_image_url || profile.hero_image_url || (cleanPlacePhotos.length > 0 ? cleanPlacePhotos[0] : null),
        photos: cleanPlacePhotos,
        google_photo_url: profile.google_photo_url || (cleanPlacePhotos.length > 0 ? cleanPlacePhotos[0] : null),
        created_at: profile.created_at,
        updated_at: profile.updated_at,
      }
    : null;

  const resolvedPageNiche = extractTenantNiche(tenant, profile);
  const canonicalUrl = getTenantPublicUrl(tenant.slug, resolvedPageNiche, "", tenant.name);

  // Redirecionamento permanente (308) se o subdomínio não corresponder ao domínio oficial do nicho
  try {
    const headerList = await headers();
    const rawHost =
      headerList.get("x-forwarded-host") || headerList.get("host") || "";
    const host = rawHost.toLowerCase().split(":")[0];
    const isLocalOrPreview =
      !host ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".localhost") ||
      host.endsWith(".vercel.app");

    if (!isLocalOrPreview) {
      const expectedDomain = getTenantBaseDomain(resolvedPageNiche, tenant.name);
      if (
        (host.endsWith(".oficinatec.com.br") &&
          expectedDomain === "essmendes.com.br") ||
        (host.endsWith(".essmendes.com.br") &&
          expectedDomain === "oficinatec.com.br")
      ) {
        permanentRedirect(canonicalUrl);
      }
    }
  } catch (redirectErr: any) {
    // Re-lança o erro interno do Next.js permanentRedirect (NEXT_REDIRECT)
    if (
      redirectErr?.digest &&
      String(redirectErr.digest).startsWith("NEXT_REDIRECT")
    ) {
      throw redirectErr;
    }
  }

  const cleanPhone = profile?.phone_whatsapp || profile?.phone ? sanitizePhoneNumber(profile.phone_whatsapp || profile.phone) : null;
/**
 * Detecta dinamicamente a subclasse mais precisa de LocalBusiness do Schema.org
 */
function detectLocalBusinessSchemaType(
  niche?: string | null,
  category?: string | null,
  googleTypes?: string[] | null
): string {
  const combined = `${niche || ""} ${category || ""} ${(googleTypes || []).join(" ")}`.toLowerCase();

  // Pet Shop & Veterinária
  if (
    combined.includes("pet") ||
    combined.includes("veterin") ||
    combined.includes("canil") ||
    combined.includes("animal") ||
    combined.includes("cachorro") ||
    combined.includes("gato")
  ) {
    if (combined.includes("veterin") || combined.includes("clinica")) {
      return "VeterinaryCare";
    }
    return "PetStore";
  }

  // Automotivo & Oficinas
  if (
    combined.includes("auto") ||
    combined.includes("mecanic") ||
    combined.includes("oficina") ||
    combined.includes("funilaria") ||
    combined.includes("embreag") ||
    combined.includes("repair") ||
    combined.includes("car")
  ) {
    return "AutoRepair";
  }

  // Cabelo / Barbearia / Estética / Beleza
  if (
    combined.includes("barbea") ||
    combined.includes("barber") ||
    combined.includes("salao") ||
    combined.includes("cabel") ||
    combined.includes("estetica") ||
    combined.includes("beleza") ||
    combined.includes("beauty") ||
    combined.includes("spa") ||
    combined.includes("manicure")
  ) {
    return "BeautySalon";
  }

  // Odontologia
  if (combined.includes("dentis") || combined.includes("odonto") || combined.includes("dental")) {
    return "Dentist";
  }

  // Saúde / Medicina / Clínica
  if (
    combined.includes("medic") ||
    combined.includes("clinica") ||
    combined.includes("saude") ||
    combined.includes("terapia") ||
    combined.includes("fisioterap") ||
    combined.includes("health")
  ) {
    return "MedicalClinic";
  }

  // Gastronomia & Alimentação
  if (
    combined.includes("restauran") ||
    combined.includes("gastronom") ||
    combined.includes("pizz") ||
    combined.includes("hamburg") ||
    combined.includes("comida") ||
    combined.includes("food") ||
    combined.includes("cafe")
  ) {
    return "Restaurant";
  }

  // Fallback seguro conforme Schema.org
  return "LocalBusiness";
}

  const internationalPhone = cleanPhone ? `+55${cleanPhone}` : undefined;
  
  // Cálculo dinâmico do horário de funcionamento real do estabelecimento
  const businessStatus = getBusinessStatus(cleanOpeningHours);

  // 2.10 Schema.org JSON-LD Padronizado com @graph e Niche Detection
  const schemaAddress = (tenant as any)?.address || typedProfile?.address || "";
  const schemaCity = tenant?.city || extractNeighborhoodAndCity(typedProfile?.address) || "";
  const schemaState = (tenant as any)?.state || "SP";
  const schemaPhone = tenant?.phone || typedProfile?.phone_whatsapp || typedProfile?.phone || "";
  const schemaImage =
    (tenant as any)?.cover_url ||
    tenant?.cover_image_url ||
    (tenant as any)?.logo_url ||
    typedProfile?.cover_image_url ||
    typedProfile?.logo_url ||
    (cleanPlacePhotos.length > 0 ? cleanPlacePhotos[0] : undefined);
  const schemaLat = (tenant as any)?.latitude ?? typedProfile?.latitude ?? null;
  const schemaLng = (tenant as any)?.longitude ?? typedProfile?.longitude ?? null;
  
  const schemaType = detectLocalBusinessSchemaType(
    tenant?.theme_niche || (tenant?.theme_settings as any)?.niche,
    typedProfile?.business_category || (tenant as any)?.category,
    (tenant as any)?.google_types
  );

  // Cálculo de avaliações visíveis reais para aggregateRating (Zero Mock Data)
  const visibleReviews = reviews.filter((r) => r.is_visible !== false);
  const totalReviewsCount =
    typedProfile?.google_reviews_count ??
    typedProfile?.review_count ??
    tenant?.google_reviews_count ??
    visibleReviews.length;
  const averageRatingValue =
    visibleReviews.length > 0
      ? (
          visibleReviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) /
          visibleReviews.length
        ).toFixed(1)
      : (
          typedProfile?.google_rating ??
          typedProfile?.rating ??
          tenant?.google_rating ??
          5.0
        ).toFixed(1);

  const schemaCityName =
    typedProfile?.city ||
    (tenant as any)?.city ||
    (typedProfile?.address
      ? String(typedProfile.address)
          .split(/[-–,]/)
          .map((p: string) => p.trim())
          .filter((p: string) => p.length >= 2 && !/^\d{5}-?\d{3}$/.test(p) && !/^brasil$/i.test(p))
          .slice(-2)
          .join(" - ")
      : "");

  const offerCatalogItems = [
    ...activeServices.map((s) => {
      const hasNumericPrice =
        s.price !== null &&
        s.price !== undefined &&
        !isNaN(Number(s.price)) &&
        Number(s.price) > 0;

      return {
        "@type": "Offer",
        "itemOffered": {
          "@type": "Service",
          "name": s.name,
          "description": s.description || `Serviço prestado por ${tenant?.name || "estabelecimento"}`,
          ...(s.eyebrow ? { "serviceType": s.eyebrow } : {}),
          ...(s.image_url ? { "image": s.image_url } : {}),
          ...(schemaCityName
            ? {
                "areaServed": {
                  "@type": "City",
                  "name": schemaCityName,
                },
              }
            : {}),
        },
        ...(hasNumericPrice
          ? {
              "price": Number(s.price).toFixed(2),
              "priceCurrency": "BRL",
            }
          : {
              "priceSpecification": {
                "@type": "PriceSpecification",
                "priceCurrency": "BRL",
                "description": "Sob Consulta / Orçamento",
              },
            }),
      };
    }),
    ...products.map((p) => {
      const currentPrice =
        p.promotional_price && Number(p.promotional_price) > 0
          ? p.promotional_price
          : p.price;
      const hasNumericPrice =
        currentPrice !== null &&
        currentPrice !== undefined &&
        !isNaN(Number(currentPrice)) &&
        Number(currentPrice) > 0;

      return {
        "@type": "Offer",
        "itemOffered": {
          "@type": "Product",
          "name": p.name,
          "description": p.description || `Item/produto disponível em ${tenant?.name || "estabelecimento"}`,
          ...(p.image_url ? { "image": p.image_url } : {}),
        },
        "availability":
          p.stock_quantity === 0
            ? "https://schema.org/OutOfStock"
            : "https://schema.org/InStock",
        ...(hasNumericPrice
          ? {
              "price": Number(currentPrice).toFixed(2),
              "priceCurrency": "BRL",
            }
          : {
              "priceSpecification": {
                "@type": "PriceSpecification",
                "priceCurrency": "BRL",
                "description": "Sob Consulta / Orçamento",
              },
            }),
      };
    }),
  ];

  // Schemas Estruturados para Artigos e Posts de SEO Local (Schema.org BlogPosting)
  const articleJsonLdList = posts.map((post) => ({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.meta_description || post.content.substring(0, 160),
    articleBody: post.content,
    image: post.image_url || undefined,
    datePublished: post.published_at,
    dateModified: post.updated_at || post.published_at,
    author: {
      "@type": "Organization",
      name: typedProfile?.name || tenant?.name,
    },
    publisher: {
      "@type": "Organization",
      name: typedProfile?.name || tenant?.name,
    },
    keywords: post.tags && post.tags.length > 0 ? post.tags.join(", ") : undefined,
    mainEntityOfPage: `${canonicalUrl}#novidades`,
  }));

  // Schema.org JSON-LD Unificado com @graph (LocalBusiness, WebSite e Artigos)
  const schemaJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": schemaType,
        "@id": `${canonicalUrl}#business`,
        name: tenant?.name || typedProfile?.name || "Estabelecimento",
        url: canonicalUrl,
        description:
          typedProfile?.editorial_summary ||
          typedProfile?.description ||
          `Vitrine e serviços de ${tenant?.name || "estabelecimento local"}.`,
        telephone:
          internationalPhone ||
          (schemaPhone ? `+55${sanitizePhoneNumber(schemaPhone)}` : undefined),
        priceRange: "$$",
        image: schemaImage || undefined,
        address: schemaAddress
          ? {
              "@type": "PostalAddress",
              streetAddress: schemaAddress,
              addressLocality: schemaCity || undefined,
              addressRegion: schemaState || "SP",
              addressCountry: "BR",
            }
          : undefined,
        ...(schemaLat && schemaLng
          ? {
              geo: {
                "@type": "GeoCoordinates",
                latitude: Number(schemaLat),
                longitude: Number(schemaLng),
              },
            }
          : {}),
        ...(Number(totalReviewsCount) > 0
          ? {
              aggregateRating: {
                "@type": "AggregateRating",
                ratingValue: String(averageRatingValue),
                reviewCount: String(totalReviewsCount),
                bestRating: "5",
                worstRating: "1",
              },
            }
          : {}),
        ...(offerCatalogItems.length > 0
          ? {
              hasOfferCatalog: {
                "@type": "OfferCatalog",
                name: "Serviços e Produtos",
                itemListElement: offerCatalogItems,
              },
            }
          : {}),
      },
      {
        "@type": "WebSite",
        "@id": `${canonicalUrl}/#website`,
        url: canonicalUrl,
        name: "EssMendes Local",
      },
      ...articleJsonLdList,
    ],
  };

  let restaurantMenu: { categories: any[]; items: any[] } = {
    categories: [],
    items: [],
  };
  try {
    restaurantMenu = await getPublicRestaurantMenuAction(tenant.id);
  } catch (err) {
    console.error("[PublicTenantPage] Erro ao carregar cardápio:", err);
  }

  const templateId = tenant?.theme_settings?.template_id || typedProfile?.template_id || "premium";
  const primaryColor = tenant?.theme_settings?.primary_color || typedProfile?.primary_color || "#e11d48";

  const templateClasses: Record<string, string> = {
    premium: "template-premium font-serif-headings",
    modern: "template-modern bento-layout",
    minimal: "template-minimal font-mono-accents",
    conversion: "template-conversion cta-high-contrast",
  };
  const selectedTemplateClass = templateClasses[templateId] || templateClasses.premium;

  return (
    <div
      className={`bg-gradient-to-b from-[#18181b] via-[#121215] to-[#0d0d0f] text-zinc-100 min-h-screen flex flex-col w-full max-w-full overflow-x-hidden ${selectedTemplateClass}`}
      style={{ "--brand-primary": primaryColor } as React.CSSProperties}
    >
      {/* Injeção JSON-LD Estruturado com @graph para SEO Local (Rich Snippets Google) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(schemaJsonLd),
        }}
      />

      {/* Renderização do Local Business Hub */}
      <PublicTenantHub
        tenant={{
          ...tenant,
          services: activeServices,
          description:
            (tenant as any)?.description ||
            typedProfile?.description ||
            typedProfile?.editorial_summary ||
            null,
          headline:
            (tenant as any)?.headline ||
            typedProfile?.editorial_summary ||
            null,
          cta_text:
            (tenant as any)?.cta_text ||
            (tenant?.theme_settings as any)?.cta_text ||
            null,
          highlights:
            (tenant as any)?.highlights ||
            (tenant?.theme_settings as any)?.highlights ||
            null,
          tags:
            (tenant as any)?.tags ||
            (tenant?.theme_settings as any)?.tags ||
            null,
          category: profile?.business_category || (tenant as any)?.category || null,
          segment: tenant.theme_niche || (tenant.theme_settings as any)?.niche || null,
          template: profile?.template_id || (tenant.theme_settings as any)?.template || null,
          place_id: (tenant as any)?.place_id || (tenant as any)?.google_place_id || typedProfile?.place_id || typedProfile?.google_place_id || null,
          google_place_id: (tenant as any)?.google_place_id || (tenant as any)?.place_id || typedProfile?.google_place_id || null,
          address: typedProfile?.address || (tenant as any)?.address || null,
          cover_url:
            (tenant as any).cover_url ||
            tenant.cover_image_url ||
            typedProfile?.cover_image_url ||
            typedProfile?.hero_image_url ||
            (cleanPlacePhotos.length > 0 ? cleanPlacePhotos[0] : null),
          cover_image_url:
            (tenant as any).cover_url ||
            tenant.cover_image_url ||
            typedProfile?.cover_image_url ||
            typedProfile?.hero_image_url ||
            (cleanPlacePhotos.length > 0 ? cleanPlacePhotos[0] : null),
          photos:
            Array.isArray(tenant.photos) && tenant.photos.length > 0
              ? tenant.photos
              : cleanPlacePhotos,
          google_photo_url:
            tenant.google_photo_url ||
            (cleanPlacePhotos.length > 0 ? cleanPlacePhotos[0] : null),
        }}
        profile={typedProfile}
        services={activeServices}
        professionals={professionals}
        portfolioItems={portfolioItems}
        reviews={reviews}
        posts={posts}
        products={products}
        menuCategories={restaurantMenu.categories}
        menuItems={restaurantMenu.items}
        isOpenNow={businessStatus.isOpenNow}
        statusBadgeText={businessStatus.badgeText}
        statusDetailText={businessStatus.detailText}
      />
    </div>
  );
}

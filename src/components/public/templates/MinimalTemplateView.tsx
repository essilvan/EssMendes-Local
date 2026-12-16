"use client";

import React from "react";
import Image from "next/image";
import {
  MessageCircle,
  Phone,
  Clock,
  Clock as ClockIcon,
  MapPin,
  Calendar,
  ExternalLink,
  Star,
  Check,
  Camera,
  Eye,
  Dog,
  Cat,
  Bone,
  PawPrint,
  Cake,
  Cookie,
  Cherry,
  Sparkles,
  CarFront,
} from "lucide-react";
import type { TemplateViewProps } from "./ConversionTemplateView";
import { generateWhatsAppUrl, sanitizePhoneNumber, formatBrazilianPhone } from "@/utils/phone";
import { getContrastTextColor } from "@/utils/color";
import { getUnifiedEstablishmentPhotos } from "@/utils/establishment-photos";
import { PlacePhotoGallery } from "../PlacePhotoGallery";
import { PublicProfessionalsSection } from "../PublicProfessionalsSection";
import { PublicPostsSection } from "../PublicPostsSection";
import { PublicRestaurantMenuSection } from "../PublicRestaurantMenuSection";
import { PublicHeroSplit } from "../PublicHeroSplit";
import { GoogleReviewsCard } from "../GoogleReviewsCard";
import { ItemDetailModal, type ItemDetailData } from "../ItemDetailModal";
import {
  getHeroSubtitle,
  getHeroPills,
  getCtaButtonText,
  getServiceIcon,
  isAutomotiveNiche,
  isRestaurantNiche,
} from "@/utils/showcase";

export function MinimalTemplateView({
  tenant,
  profile,
  services,
  professionals = [],
  portfolioItems,
  reviews = [],
  posts = [],
  products = [],
  menuCategories = [],
  menuItems = [],
  isOpenNow,
  statusBadgeText,
  statusDetailText,
  brandColor,
  theme,
  heroImage: customHeroImage,
  galleryPhotos: customGalleryPhotos,
  onOpenBooking,
  onOpenVehicleQuote,
}: TemplateViewProps) {
  const [selectedDetailItem, setSelectedDetailItem] = React.useState<ItemDetailData | null>(null);
  const contrastText = getContrastTextColor(brandColor);
  const rawPhone =
    profile?.phone_whatsapp ||
    profile?.phone ||
    (tenant as any)?.whatsapp ||
    tenant.phone ||
    "";
  const cleanPhone = sanitizePhoneNumber(rawPhone);
  const formattedPhone = formatBrazilianPhone(rawPhone);
  const whatsappUrl = generateWhatsAppUrl(rawPhone, tenant.name);
  const isRestaurant =
    theme?.id === "restaurant" ||
    theme?.id === "gastronomia" ||
    theme?.id === "food" ||
    isRestaurantNiche(tenant, profile, theme?.id, menuCategories, menuItems);

  const heroSubtitle = getHeroSubtitle(
    tenant,
    profile,
    theme?.id,
    profile?.business_category || tenant.category
  );
  const heroPills = getHeroPills(
    tenant,
    services,
    theme?.id,
    profile?.business_category || tenant.category
  );

  const photosData = getUnifiedEstablishmentPhotos(tenant, profile);
  const effectiveHeroImage = customHeroImage || photosData.heroImage;
  const effectiveGalleryPhotos = (customGalleryPhotos && customGalleryPhotos.length > 0) ? customGalleryPhotos : photosData.galleryPhotos;
  const allEstablishmentPhotos = photosData.allPhotos;

  const visibleReviews = reviews.filter((r) => r.is_visible !== false);
  const rawRating = profile?.google_rating ?? profile?.rating ?? tenant.google_rating ?? null;
  const parsedRating = rawRating !== null && rawRating !== undefined ? Number(rawRating) : null;
  const realRating = parsedRating !== null && !Number.isNaN(parsedRating) && parsedRating > 0 ? parsedRating : null;
  const rawReviewCount =
    profile?.google_reviews_count ?? profile?.review_count ?? tenant.google_reviews_count ?? null;
  const parsedReviewCount =
    rawReviewCount !== null && rawReviewCount !== undefined ? Number(rawReviewCount) : 0;
  const realReviewCount =
    !Number.isNaN(parsedReviewCount) && parsedReviewCount > 0
      ? parsedReviewCount
      : visibleReviews.length;

  // Identificar segmento do tenant
  const isTimeBasedNiche = ['barbearia', 'salao', 'estetica', 'salao_beleza', 'beleza'].some(n => 
    (tenant.category || tenant.segment || tenant.template || tenant.theme_niche || profile?.business_category || profile?.template_id || '').toLowerCase().includes(n)
  );

  const placeId =
    tenant.place_id ||
    tenant.google_place_id ||
    profile?.place_id ||
    profile?.google_place_id ||
    null;

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${tenant.name}, ${profile?.address || ""}`
  )}${placeId ? `&destination_place_id=${placeId}` : ""}`;

  const googleMapsUrl = profile?.google_maps_url || directionsUrl;

  // Formatação de horários da semana
  const hoursList = tenant.opening_hours || profile?.opening_hours_json || [];

  return (
    <div
      className={`max-w-4xl mx-auto space-y-20 py-12 sm:py-16 px-4 sm:px-6 ${
        isRestaurant
          ? "bg-transparent text-zinc-100 overflow-x-hidden"
          : "bg-white dark:bg-neutral-950 text-neutral-900 dark:text-neutral-100"
      }`}
    >
      {isRestaurant ? (
        <>
          {/* 1º TOPO: Hero Principal */}
          <PublicHeroSplit
            tenant={tenant}
            services={services}
            tenantName={tenant.name}
            logoUrl={profile?.logo_url || (tenant as any)?.logo_url}
            coverUrl={effectiveHeroImage}
            description={tenant?.description || profile?.description}
            headline={tenant?.headline || profile?.editorial_summary}
            address={profile?.address || tenant.address}
            phoneWhatsapp={rawPhone}
            heroImageUrl={effectiveHeroImage}
            placePhotos={allEstablishmentPhotos}
            latitude={profile?.latitude}
            longitude={profile?.longitude}
            businessCategory={profile?.business_category}
            rating={realRating}
            reviewCount={realReviewCount}
            reviews={reviews.filter((r) => r.is_visible !== false)}
            googleMapsUrl={profile?.google_maps_url}
            isOpenNow={isOpenNow}
            statusBadgeText={statusBadgeText}
            brandColor={brandColor}
            theme={theme}
            ctaText={tenant?.cta_text || (tenant?.theme_settings as any)?.cta_text}
            onOpenBooking={() => onOpenBooking()}
            onOpenVehicleQuote={onOpenVehicleQuote}
          />

          {/* 2º SEÇÃO DO CARDÁPIO DIGITAL */}
          <PublicRestaurantMenuSection
            tenantId={tenant.id}
            tenantName={tenant.name}
            tenantSlug={tenant.slug}
            categories={menuCategories}
            items={menuItems}
            restaurantPhone={rawPhone}
            googleReviewUrl={(tenant as any)?.google_review_url || null}
            googlePlaceId={(tenant as any)?.google_place_id || profile?.google_place_id || null}
            tenantAddress={profile?.address || (tenant as any)?.address || null}
            serviceFeeEnabled={Boolean((tenant as any)?.service_fee_enabled)}
            serviceFeePercent={Number((tenant as any)?.service_fee_percent ?? 10)}
          />

          {/* 3º SEÇÕES COMPLEMENTARES */}
          <GoogleReviewsCard
            tenantName={tenant.name}
            rating={realRating}
            reviewCount={realReviewCount}
            reviews={reviews.filter((r) => r.is_visible !== false)}
            googleMapsUrl={profile?.google_maps_url}
            theme={theme}
          />
        </>
      ) : (
        <>
      {/* 1. HEADER MINIMALISTA & NOME DO NEGÓCIO */}
      <header className="space-y-5 border-b border-neutral-200 dark:border-neutral-800 pb-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
            {profile?.business_category || tenant.category || "Estabelecimento Local"}
          </span>

          <span
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-mono uppercase tracking-wider ${
              isOpenNow
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700"
            }`}
          >
            <span className="relative flex h-2 w-2">
              {isOpenNow && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  isOpenNow ? "bg-emerald-400" : "bg-zinc-400"
                }`}
              />
            </span>
            <span>{statusBadgeText || (isOpenNow ? "Aberto Agora" : "Fechado")}</span>
          </span>
        </div>

        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.08]">
          {tenant.name}
        </h1>

        {profile?.address && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400 font-normal">
            {profile.address}
          </p>
        )}

        {heroSubtitle && (
          <p className="text-base sm:text-lg text-neutral-700 dark:text-neutral-300 leading-relaxed max-w-2xl pt-2 font-normal">
            {heroSubtitle}
          </p>
        )}

        {/* Pills / Diferenciais Dinâmicos (Supabase) */}
        {heroPills && heroPills.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2">
            {heroPills.map((pill, idx) => {
              const Icon = getServiceIcon(pill, theme?.id);
              return (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-100 dark:bg-white/5 border border-neutral-200/60 dark:border-white/10 px-2.5 py-1 text-xs font-medium text-neutral-800 dark:text-neutral-200 font-mono"
                >
                  <Icon className="h-3.5 w-3.5 text-amber-500" />
                  <span>{pill}</span>
                </span>
              );
            })}
          </div>
        )}

        {/* Avaliação Discreta */}
        {realReviewCount > 0 && (
          <div className="flex items-center gap-2 pt-2 text-xs text-neutral-500 dark:text-neutral-400">
            <span className="font-bold text-neutral-950 dark:text-white">{Number(realRating).toFixed(1)} ★</span>
            <span>•</span>
            <span>{realReviewCount} avaliações no Google Maps</span>
            <span>•</span>
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-neutral-950 dark:text-white underline underline-offset-4 hover:text-neutral-600 dark:hover:text-neutral-300 transition"
            >
              Ver perfil oficial ↗
            </a>
          </div>
        )}
      </header>

      {/* Banner Fotográfico Panorâmico (Proporção 21:9 ou 16:9) */}
      <div className="relative w-full aspect-16/9 sm:aspect-21/9 overflow-hidden rounded-xl border border-neutral-200/80 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 shadow-sm group">
        <Image
          src={effectiveHeroImage}
          alt={`Ambiente de ${tenant.name}`}
          fill
          priority
          unoptimized
          referrerPolicy="no-referrer"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-102"
        />
      </div>

      {/* 2. SERVIÇOS & CARDÁPIO COM PREÇOS CLAROS */}
      {services.length > 0 && (
        <section className="space-y-8">
          <div className="flex items-baseline justify-between border-b border-neutral-900 dark:border-white pb-3">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-neutral-950 dark:text-white uppercase font-mono">
              Serviços & Especialidades
            </h2>
            <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
              {services.length} itens disponíveis
            </span>
          </div>

          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {services.map((service) => {
              const serviceWhatsappUrl = generateWhatsAppUrl(
                rawPhone,
                tenant.name,
                `Olá! Gostaria de agendar o serviço: ${service?.name ?? ""}.`
              );

              // Só exibir o badge de tempo se houver valor preenchido E (for nicho de agendamento OU o lojista definiu explicitamente com show_duration)
              const shouldShowDuration = service.duration_minutes && (isTimeBasedNiche || service.show_duration);

              return (
                <div
                  key={service.id}
                  onClick={() =>
                    setSelectedDetailItem({
                      title: service?.name ?? "",
                      description: service.description,
                      price: service.price,
                      duration_minutes: service.duration_minutes,
                      show_duration: service.show_duration,
                      isService: true,
                    })
                  }
                  className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 group transition-colors cursor-pointer"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 max-w-2xl">
                    {service.image_url && (
                      <div className="relative aspect-16/9 w-full sm:w-40 shrink-0 overflow-hidden rounded-xl bg-neutral-100 dark:bg-neutral-800 border border-neutral-200/70 dark:border-neutral-700">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={service.image_url}
                          alt={service?.name ?? "Foto do serviço"}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                    )}

                    <div className="space-y-1.5">
                    <div className="flex items-baseline gap-3">
                      <h3 className="text-lg md:text-xl font-bold text-neutral-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                        {service?.name ?? ""}
                      </h3>
                      {/* Badge de Tempo (Renderização condicional) */}
                      {shouldShowDuration && (
                        <span className="text-xs text-neutral-400 flex items-center gap-1 font-mono">
                          <ClockIcon className="w-3.5 h-3.5"/>
                          {service.duration_minutes} min
                        </span>
                      )}
                    </div>
                    {service.description && (
                      <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1 line-clamp-2 leading-relaxed">
                        {service.description}
                      </p>
                    )}
                    <div className="pt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 group-hover:underline">
                      <Eye className="h-3 w-3" />
                      <span>Ver detalhes</span>
                    </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-5 shrink-0 sm:self-center">
                    <div className="text-right">
                      {/* Badge de Preço com fundo neutro suave e texto nítido */}
                      <span className="font-extrabold text-xs text-zinc-900 dark:text-zinc-100 px-3 py-1 rounded-lg bg-zinc-100/90 dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60 shadow-2xs font-mono shrink-0">
                        {service.price ? `R$ ${Number(service.price).toFixed(2)}` : 'Sob Consulta'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenBooking(service.id);
                      }}
                      className="text-xs font-semibold px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-white text-zinc-900 dark:text-white hover:bg-zinc-950 hover:text-white dark:hover:bg-white dark:hover:text-zinc-950 transition-all duration-200 active:scale-[0.98] cursor-pointer"
                    >
                      Agendar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2.5 EQUIPE / PROFISSIONAIS */}
      {professionals && professionals.length > 0 && (
        <PublicProfessionalsSection
          professionals={professionals}
          tenantName={tenant.name}
          brandColor={brandColor}
          theme={theme}
          onSelectProfessional={(profId) => onOpenBooking(undefined, profId)}
        />
      )}

      {/* 3. PRODUTOS (SE HOUVER) */}
      {products.length > 0 && (
        <section className="space-y-8">
          <div className="flex items-baseline justify-between border-b border-neutral-900 dark:border-white pb-3">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-neutral-950 dark:text-white uppercase font-mono">
              Produtos & Itens
            </h2>
            <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
              {products.length} produtos
            </span>
          </div>

          <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {products.map((prod) => (
              <div
                key={prod.id}
                onClick={() =>
                  setSelectedDetailItem({
                    title: prod.name,
                    description: prod.description,
                    price: prod.price,
                    promotional_price: prod.promotional_price,
                    image_url: prod.image_url,
                    category: prod.category,
                    isService: false,
                  })
                }
                className="py-5 flex items-center justify-between gap-4 cursor-pointer group"
              >
                <div>
                  <h3 className="text-sm sm:text-base font-medium text-neutral-900 dark:text-white group-hover:text-neutral-600 dark:group-hover:text-neutral-300 transition-colors">
                    {prod.name}
                  </h3>
                  {prod.description && (
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2">
                      {prod.description}
                    </p>
                  )}
                  <div className="pt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 group-hover:underline">
                    <Eye className="h-3 w-3" />
                    <span>Ver detalhes</span>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-sm sm:text-base font-mono font-bold text-neutral-950 dark:text-white">
                    R$ {Number(prod.price).toFixed(2)}
                  </span>
                  <a
                    href={generateWhatsAppUrl(
                      rawPhone,
                      tenant.name,
                      `Olá! Tenho interesse no produto: ${prod.name}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-xs font-medium px-4 py-1.5 rounded-xl border border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white text-neutral-900 dark:text-white hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 transition-colors duration-200"
                  >
                    Pedir
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modal de Detalhes de Produtos/Serviços */}
      <ItemDetailModal
        isOpen={Boolean(selectedDetailItem)}
        onClose={() => setSelectedDetailItem(null)}
        item={selectedDetailItem}
        phone={rawPhone}
        tenantName={tenant.name}
        themeNiche={tenant.theme_niche || tenant.category}
      />
        </>
      )}

      {/* 3.1 SEÇÃO GLOBAL DE FOTOS DO ESTABELECIMENTO (AMBIENTE & ESTRUTURA COM LIGHTBOX) */}
      {effectiveGalleryPhotos.length > 0 && (
        <PlacePhotoGallery
          photos={allEstablishmentPhotos}
          tenantName={tenant.name}
          address={profile?.address}
          theme={theme}
          title="Fotos do Estabelecimento • Nosso Ambiente"
        />
      )}

      {/* 3.5 DICAS, ARTIGOS & NOVIDADES (SEO LOCAL) */}
      {posts && posts.length > 0 && (
        <PublicPostsSection
          posts={posts}
          tenantName={tenant.name}
          phoneWhatsapp={rawPhone}
          theme={theme}
          brandColor={brandColor}
          onOpenBooking={() =>
            isAutomotiveNiche(tenant, profile, theme?.id) && onOpenVehicleQuote
              ? onOpenVehicleQuote()
              : onOpenBooking()
          }
        />
      )}

      {/* 4. HORÁRIO E ENDEREÇO */}
      <section className="border-t border-neutral-200 dark:border-neutral-800 pt-12 grid grid-cols-1 md:grid-cols-2 gap-10">
        {/* Coluna 1: Horários */}
        <div className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900 dark:text-white font-mono flex items-center gap-2">
            <Clock className="h-4 w-4 text-neutral-500" />
            <span>Horário de Funcionamento</span>
          </h2>

          {hoursList.length > 0 ? (
            <div className="space-y-2 text-xs font-mono text-neutral-600 dark:text-neutral-400 divide-y divide-neutral-100 dark:divide-neutral-800">
              {hoursList.map((h: string, idx: number) => (
                <div key={idx} className="pt-2 first:pt-0 flex justify-between">
                  <span>{h}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-neutral-500 font-mono">
              Consulte horários diretamente via WhatsApp.
            </p>
          )}
        </div>

        {/* Coluna 2: Endereço & Localização */}
        <div className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-900 dark:text-white font-mono flex items-center gap-2">
            <MapPin className="h-4 w-4 text-neutral-500" />
            <span>Localização</span>
          </h2>

          <p className="text-xs sm:text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed font-mono">
            {profile?.address || "Atendimento presencial"}
          </p>

          <div className="pt-2">
            <a
              href={directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-xs font-medium text-neutral-950 dark:text-white hover:text-neutral-600 dark:hover:text-neutral-300 underline underline-offset-4 transition"
            >
              <span>🗺️ Como Chegar (Maps)</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </section>

      {/* 5. BOTÕES DE CONTATO OUTLINED DISCRETOS */}
      <footer className="border-t border-neutral-200 dark:border-neutral-800 pt-10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-5">
        <div className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
          © {new Date().getFullYear()} {tenant.name}. Todos os direitos reservados.
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {cleanPhone && (
            <a
              href={`tel:+55${cleanPhone}`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:border-neutral-900 dark:hover:border-white text-xs font-medium transition"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>{formattedPhone || "Ligar"}</span>
            </a>
          )}

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-neutral-900 dark:border-white bg-transparent hover:bg-neutral-950 hover:text-white dark:hover:bg-white dark:hover:text-neutral-950 text-neutral-900 dark:text-white text-xs font-medium transition"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Falar no WhatsApp</span>
          </a>

          {isAutomotiveNiche(tenant, profile, theme?.id) && onOpenVehicleQuote ? (
            <button
              type="button"
              onClick={onOpenVehicleQuote}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold transition cursor-pointer shadow-xs"
            >
              <CarFront className="h-3.5 w-3.5" />
              <span>Solicitar Orçamento do Veículo</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenBooking()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer shadow-xs"
              style={{ backgroundColor: brandColor, color: contrastText }}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Agendar Horário</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

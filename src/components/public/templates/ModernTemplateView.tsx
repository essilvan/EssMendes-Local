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
  Star,
  ShieldCheck,
  ExternalLink,
  Navigation,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Camera,
  Eye,
  Dog,
  Cat,
  Bone,
  PawPrint,
  Cake,
  Cookie,
  Cherry,
  CarFront,
} from "lucide-react";
import type { TemplateViewProps } from "./ConversionTemplateView";
import { generateWhatsAppUrl, sanitizePhoneNumber, formatBrazilianPhone } from "@/utils/phone";
import { getContrastTextColor } from "@/utils/color";
import { getUnifiedEstablishmentPhotos } from "@/utils/establishment-photos";
import { PublicProductsSection } from "../PublicProductsSection";
import { PublicProfessionalsSection } from "../PublicProfessionalsSection";
import { PublicPostsSection } from "../PublicPostsSection";
import { PublicRestaurantMenuSection } from "../PublicRestaurantMenuSection";
import { PublicHeroSplit } from "../PublicHeroSplit";
import { PlacePhotoGallery } from "../PlacePhotoGallery";
import { MapLocationCard } from "../MapLocationCard";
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

export function ModernTemplateView({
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
  const ctaButtonText = getCtaButtonText(
    tenant,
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
  const hasGoogleReviews =
    (realRating !== null && realRating > 0) ||
    realReviewCount > 0 ||
    visibleReviews.length > 0;

  // Identificar segmento do tenant
  const isTimeBasedNiche = ['barbearia', 'salao', 'estetica', 'salao_beleza', 'beleza'].some(n => 
    (tenant.category || tenant.segment || tenant.template || tenant.theme_niche || profile?.business_category || profile?.template_id || '').toLowerCase().includes(n)
  );

  const googleMapsUrl =
    profile?.google_maps_url ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      tenant.name + " " + (profile?.address || "")
    )}`;

  const heroImage = effectiveHeroImage;
  const hoursList = tenant.opening_hours || profile?.opening_hours_json || [];
  const latestReview = reviews.filter((r) => r.is_visible !== false)[0] || null;

  // Extrair atributos de comodidades para chips
  const amenitiesList: string[] = [
    ...(tenant.business_attributes?.amenities || []),
    ...(tenant.business_attributes?.dining_options || []),
    ...(tenant.business_attributes?.atmosphere || []),
  ].slice(0, 6);

  return (
    <div className="space-y-16 md:space-y-24 pb-20">
      {/* Para Restaurante/Bar: 1º TOPO (Hero Principal com Logo e Ações Rápidas) -> 2º SEÇÃO DO CARDÁPIO DIGITAL */}
      {isRestaurant ? (
        <>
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
        </>
      ) : (
        <>
      {/* 1. BENTO GRID PRINCIPAL (4 BLOCOS MODULARES ESTILO APPLE / LINEAR) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* BLOCO 1 (2 Cols no Desktop): Apresentação e Especialidades da Casa */}
        <div className="md:col-span-2 rounded-3xl border border-neutral-200/80 dark:border-white/10 bg-white/95 dark:bg-neutral-900/80 backdrop-blur-md p-7 sm:p-9 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Badge dinâmico de status com ponto pulsante verde suave */}
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border backdrop-blur-md shadow-xs transition-all ${
                  isOpenNow
                    ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                    : "bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400"
                }`}
              >
                <span className="relative flex h-2.5 w-2.5">
                  {isOpenNow && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                      isOpenNow ? "bg-emerald-500 shadow-[0_0_8px_rgba(52,211,153,0.8)]" : "bg-amber-400"
                    }`}
                  />
                </span>
                <span>{statusBadgeText || (isOpenNow ? "Aberto Agora" : "Fechado no momento")}</span>
              </div>

              <span
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider px-3.5 py-1 rounded-full shadow-2xs"
                style={{ backgroundColor: brandColor, color: contrastText }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{profile?.business_category || tenant.category || "Especialidades"}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 bg-zinc-100 dark:bg-white/5 border border-zinc-200/60 dark:border-white/10 px-3 py-1 rounded-full">
                <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                <span className="truncate max-w-[220px]">{profile?.address || "Atendimento Presencial"}</span>
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-zinc-950 dark:text-zinc-50 tracking-tight leading-[1.12]">
              {tenant.name}
            </h1>

            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-2xl font-normal">
              {heroSubtitle}
            </p>

            {/* Pills / Diferenciais Dinâmicos (Supabase) */}
            {heroPills && heroPills.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 pb-2">
                {heroPills.map((pill, idx) => {
                  const Icon = getServiceIcon(pill, theme?.id);
                  return (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-white/5 border border-zinc-200/60 dark:border-white/10 px-3 py-1 text-xs font-bold text-zinc-800 dark:text-zinc-200"
                    >
                      <Icon className="h-3.5 w-3.5 text-amber-500" />
                      <span>{pill}</span>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Bloco Maior da Grid: Card nobre com a heroImage em alta resolução, cantos arredondados (rounded-3xl), sombra suave e badge sobreposto ("Conheça Nosso Espaço") */}
            <div className="relative h-64 sm:h-80 lg:h-96 w-full rounded-3xl overflow-hidden border border-neutral-200/80 dark:border-white/10 shadow-lg group">
              <Image
                src={effectiveHeroImage}
                alt={`Conheça Nosso Espaço - ${tenant.name}`}
                fill
                priority
                unoptimized
                referrerPolicy="no-referrer"
                className="object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-neutral-950/70 via-neutral-950/15 to-transparent" />

              {/* Badge sobreposto obrigatório: "Conheça Nosso Espaço" */}
              <div className="absolute top-4 left-4 z-10 inline-flex items-center gap-2 rounded-full bg-neutral-950/85 backdrop-blur-md px-3.5 py-1.5 text-xs font-bold text-white border border-white/15 shadow-md">
                <Camera className="h-3.5 w-3.5 text-amber-400" />
                <span>Conheça Nosso Espaço</span>
              </div>
            </div>

            {/* Mini-cards fotográficos nos blocos menores exibindo detalhes do ambiente */}
            {effectiveGalleryPhotos.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider block">
                    Detalhes do Ambiente
                  </span>
                  <span className="text-[11px] text-neutral-400 font-mono">
                    {effectiveGalleryPhotos.length} fotos adicionais
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {effectiveGalleryPhotos.slice(0, 3).map((photoUrl, idx) => (
                    <div
                      key={idx}
                      className="group relative h-20 sm:h-24 overflow-hidden rounded-2xl border border-neutral-200/80 dark:border-white/10 shadow-xs bg-neutral-100 dark:bg-neutral-850"
                    >
                      <Image
                        src={photoUrl}
                        alt={`Detalhes do ambiente ${tenant.name} ${idx + 1}`}
                        fill
                        unoptimized
                        referrerPolicy="no-referrer"
                        className="object-cover transition duration-300 group-hover:scale-110"
                      />
                      <div className="absolute inset-0 bg-neutral-950/15 group-hover:opacity-0 transition-opacity" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Chips de Especialidades / Comodidades */}
            {amenitiesList.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-2">
                {amenitiesList.map((item, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-100 dark:bg-white/5 border border-neutral-200/50 dark:border-white/10 text-neutral-700 dark:text-neutral-300 px-3 py-1.5 text-xs font-medium"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{item}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* BLOCO 2 (1 Col no Desktop): Status e Horário de Funcionamento em Tempo Real */}
        <div className="md:col-span-1 rounded-3xl border border-neutral-200/80 dark:border-white/10 bg-white/95 dark:bg-neutral-900/80 backdrop-blur-md p-6 sm:p-7 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-neutral-100 dark:bg-white/10 text-neutral-800 dark:text-neutral-200">
                  <Clock className="h-5 w-5" />
                </div>
                <h2 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
                  Horário
                </h2>
              </div>

              {/* Status Aberto/Fechado em Tempo Real */}
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                  isOpenNow
                    ? "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-600/20"
                    : "bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-600/20"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    isOpenNow ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                  }`}
                />
                <span>{statusBadgeText || (isOpenNow ? "Aberto Agora" : "Fechado")}</span>
              </span>
            </div>

            <div className="rounded-2xl bg-neutral-50 dark:bg-white/5 border border-neutral-100 dark:border-white/5 p-4 space-y-1">
              <span className="text-[11px] font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider block">
                Atendimento Hoje
              </span>
              <p className="text-xs text-neutral-800 dark:text-neutral-200 font-semibold">
                {statusDetailText || (isOpenNow ? "Atendimento em andamento" : "Consulte os horários da semana")}
              </p>
            </div>

            {/* Lista dos dias da semana */}
            {hoursList.length > 0 && (
              <div className="space-y-2 text-xs text-neutral-600 dark:text-neutral-400 divide-y divide-neutral-100 dark:divide-white/5">
                {hoursList.slice(0, 5).map((line: string, i: number) => (
                  <div key={i} className="pt-2 first:pt-0 flex justify-between font-mono text-[11px]">
                    <span className="truncate">{line}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-neutral-100 dark:border-white/10">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white flex items-center justify-between group transition"
            >
              <span>Ver rota e mapa completo</span>
              <ExternalLink className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>
        </div>

        {/* BLOCO 3 (1 Col no Desktop): Resumo das Avaliações do Google — oculto sem ficha Google */}
        {hasGoogleReviews && (
          <div className="md:col-span-1 rounded-3xl border border-neutral-200/80 dark:border-white/10 bg-white/95 dark:bg-neutral-900/80 backdrop-blur-md p-6 sm:p-7 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-500">
                  <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-neutral-900 dark:text-white uppercase tracking-wider">
                    Avaliações Google
                  </h2>
                  <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                    {realReviewCount > 0
                      ? `${realReviewCount} clientes avaliaram`
                      : "Perfil verificado no Google"}
                  </span>
                </div>
              </div>

              <div className="flex items-baseline gap-2 pt-1">
                <span className="text-4xl sm:text-5xl font-extrabold text-neutral-900 dark:text-white tracking-tight">
                  {Number(realRating ?? 5.0).toFixed(1)}
                </span>
                <div className="flex items-center gap-0.5">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className="h-4 w-4 fill-amber-400 text-amber-400"
                    />
                  ))}
                </div>
              </div>

              {/* Destaque do depoimento real mais recente se houver */}
              {latestReview ? (
                <div className="rounded-2xl bg-neutral-50 dark:bg-white/5 border border-neutral-100 dark:border-white/5 p-4 space-y-2">
                  <p className="text-xs text-neutral-700 dark:text-neutral-300 italic line-clamp-3 leading-relaxed">
                    "{latestReview.text || latestReview.review_text}"
                  </p>
                  <div className="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400 flex items-center justify-between pt-1">
                    <span>{latestReview.author_name}</span>
                    <span className="text-amber-500 font-bold">{latestReview.rating}★</span>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Reconhecimento comprovado e alta pontuação por clientes locais.
                </p>
              )}
            </div>

            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white flex items-center justify-between group pt-3 border-t border-neutral-100 dark:border-white/10 transition"
            >
              <span>Ver todas as avaliações</span>
              <ExternalLink className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>
        )}

        {/* BLOCO 4 (2 Cols no Desktop, ou 3 Cols se não houver avaliações Google): Agendamento e Contato Rápido */}
        <div
          className={`${
            hasGoogleReviews ? "md:col-span-2" : "md:col-span-3"
          } rounded-3xl border border-white/10 bg-neutral-950 text-white p-7 sm:p-9 shadow-xl shadow-black/25 flex flex-col sm:flex-row items-center justify-between gap-6`}
        >
          <div className="space-y-2 text-center sm:text-left">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-3 py-1 text-xs font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Confirmação Imediata</span>
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Agendamento & Atendimento Rápido
            </h2>
            <p className="text-xs sm:text-sm text-neutral-300 max-w-md">
              Garanta seu horário em instantes ou fale com nossa equipe diretamente pelo WhatsApp.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto shrink-0">
            {isAutomotiveNiche(tenant, profile, theme?.id) && onOpenVehicleQuote ? (
              <button
                type="button"
                onClick={onOpenVehicleQuote}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 via-sky-600 to-blue-700 hover:from-blue-500 hover:to-sky-500 text-white px-6 py-4 text-sm font-extrabold shadow-xl shadow-blue-600/30 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
              >
                <CarFront className="h-4 w-4" />
                <span>Solicitar Orçamento do Veículo</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenBooking()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl px-7 py-4 text-sm font-bold shadow-xl transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                style={{ backgroundColor: brandColor, color: contrastText }}
              >
                <Calendar className="h-4 w-4" />
                <span>{ctaButtonText}</span>
              </button>
            )}

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-4 text-sm font-bold shadow-lg shadow-emerald-500/20 transition-all duration-200 active:scale-[0.98]"
            >
              <MessageCircle className="h-4 w-4 fill-white text-emerald-600" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>

      </section>

      {/* 2. CATÁLOGO DE SERVIÇOS EM BENTO CARDS */}
      {services.length > 0 && (
        <section className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-zinc-200/80 dark:border-white/10 pb-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                <span>Catálogo & Cardápio</span>
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-950 dark:text-zinc-50 tracking-tight">
                Serviços & Especialidades
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onOpenBooking()}
              className="text-xs font-bold text-zinc-800 dark:text-zinc-200 hover:text-zinc-950 dark:hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
            >
              <span>Ver todos & Agendar</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {services.map((service) => {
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
                  className="rounded-3xl border border-zinc-200/80 dark:border-white/10 bg-white/95 dark:bg-zinc-900/80 backdrop-blur-md p-6 shadow-sm hover:shadow-xl hover:shadow-zinc-200/50 dark:hover:shadow-zinc-950/50 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between space-y-5 group cursor-pointer"
                >
                  <div className="space-y-3">
                    {service.image_url && (
                      <div className="relative aspect-16/9 w-full overflow-hidden rounded-2xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/60 dark:border-white/10">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={service.image_url}
                          alt={service?.name ?? "Foto do serviço"}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-lg md:text-xl font-bold text-zinc-900 dark:text-zinc-50 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                        {service?.name ?? ""}
                      </h3>
                      {/* Badge de Preço com fundo neutro suave e texto nítido */}
                      <span className="font-extrabold text-xs text-zinc-900 dark:text-zinc-100 px-3 py-1 rounded-lg bg-zinc-100/90 dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60 shadow-2xs font-mono shrink-0">
                        {service.price ? `R$ ${Number(service.price).toFixed(2)}` : 'Sob Consulta'}
                      </span>
                    </div>

                    {service.description && (
                      <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-1 line-clamp-2 leading-relaxed">
                        {service.description}
                      </p>
                    )}

                    <div className="pt-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 group-hover:underline">
                      <Eye className="h-3 w-3" />
                      <span>Ver detalhes</span>
                    </div>
                  </div>

                  <div className={`flex items-center ${shouldShowDuration ? "justify-between" : "justify-end"} pt-4 border-t border-zinc-100 dark:border-white/10`}>
                    {/* Badge de Tempo (Renderização condicional) */}
                    {shouldShowDuration && (
                      <span className="text-xs text-zinc-400 dark:text-zinc-500 flex items-center gap-1 font-medium">
                        <ClockIcon className="w-3.5 h-3.5"/>
                        {service.duration_minutes} min
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenBooking(service.id);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-4 py-2 rounded-xl transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] cursor-pointer shadow-xs"
                      style={{ backgroundColor: brandColor, color: contrastText }}
                    >
                      <span>Agendar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Modal de Detalhes do Serviço */}
          <ItemDetailModal
            isOpen={Boolean(selectedDetailItem)}
            onClose={() => setSelectedDetailItem(null)}
            item={selectedDetailItem}
            phone={rawPhone}
            tenantName={tenant.name}
            themeNiche={tenant.theme_niche || tenant.category}
          />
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

      {/* 3. PRODUTOS EM GRID MODULAR (SE HOUVER) */}
      {products.length > 0 && (
        <PublicProductsSection
          products={products}
          tenantName={tenant.name}
          phoneWhatsapp={rawPhone}
          theme={theme}
        />
      )}
        </>
      )}

      {/* 3º SEÇÕES COMPLEMENTARES: Avaliações, Galeria de Fotos, Posts e Mapa/Endereço */}
      {hasGoogleReviews && (
        <GoogleReviewsCard
          tenantName={tenant.name}
          rating={realRating}
          reviewCount={realReviewCount}
          reviews={visibleReviews}
          googleMapsUrl={profile?.google_maps_url}
          theme={theme}
        />
      )}

      {/* SEÇÃO GLOBAL DE FOTOS DO ESTABELECIMENTO (AMBIENTE & ESTRUTURA COM LIGHTBOX) */}
      {allEstablishmentPhotos.length > 0 && (
        <PlacePhotoGallery
          photos={allEstablishmentPhotos}
          tenantName={tenant.name}
          address={profile?.address}
          theme={theme}
          title="Fotos do Estabelecimento • Nosso Ambiente"
        />
      )}

      {/* 5.5 DICAS, ARTIGOS & NOVIDADES (SEO LOCAL) */}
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

      {/* 6. LOCALIZAÇÃO E HORÁRIOS */}
      <MapLocationCard
        tenantId={tenant.id}
        tenantName={tenant.name}
        address={profile?.address || tenant.address}
        placeId={tenant.place_id || tenant.google_place_id || profile?.place_id || profile?.google_place_id}
        latitude={profile?.latitude}
        longitude={profile?.longitude}
        openingHours={tenant.opening_hours || profile?.opening_hours_json}
        googleMapsUrl={profile?.google_maps_url}
        isOpenNow={isOpenNow}
        statusDetailText={statusDetailText}
        statusBadgeText={statusBadgeText}
        theme={theme}
      />
    </div>
  );
}

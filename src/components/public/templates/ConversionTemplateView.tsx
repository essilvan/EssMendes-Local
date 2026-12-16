"use client";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import {
  MessageCircle,
  Phone,
  Star,
  ShieldCheck,
  Calendar,
  Clock,
  Clock as ClockIcon,
  MapPin,
  ExternalLink,
  ArrowRight,
  Zap,
  Camera,
  X,
  ChevronLeft,
  ChevronRight,
  Navigation,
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
  Wrench,
  Utensils,
} from "lucide-react";
import type {
  Service,
  TenantProfile,
  PortfolioItem,
  TenantReview,
  TenantPost,
  TenantProduct,
  TenantProfessional,
  MenuCategory,
  MenuItem,
  BusinessAttributes as BusinessAttributesType,
} from "@/types";
import type { NicheThemeConfig } from "@/config/tenant-themes";
import { generateWhatsAppUrl, sanitizePhoneNumber, formatBrazilianPhone } from "@/utils/phone";
import { getContrastTextColor } from "@/utils/color";
import { getUnifiedEstablishmentPhotos } from "@/utils/establishment-photos";
import { PublicProductsSection } from "../PublicProductsSection";
import { PublicProfessionalsSection } from "../PublicProfessionalsSection";
import { PublicPostsSection } from "../PublicPostsSection";
import { PublicRestaurantMenuSection } from "../PublicRestaurantMenuSection";
import { GoogleReviewsCard } from "../GoogleReviewsCard";
import { MapLocationCard } from "../MapLocationCard";
import { BusinessAttributes } from "../BusinessAttributes";
import { AboutBusinessSection } from "../AboutBusinessSection";
import { ItemDetailModal, type ItemDetailData } from "../ItemDetailModal";
import {
  getHeroSubtitle,
  getHeroPills,
  getCtaButtonText,
  getServiceIcon,
  isAutomotiveNiche,
  isRestaurantNiche,
} from "@/utils/showcase";

export interface TemplateViewProps {
  tenant: {
    id: string;
    name: string;
    slug: string;
    description?: string | null;
    headline?: string | null;
    cta_text?: string | null;
    highlights?: any[] | null;
    tags?: string[] | null;
    services?: Service[];
    place_id?: string | null;
    google_place_id?: string | null;
    address?: string | null;
    category?: string | null;
    google_types?: string[] | null;
    theme_niche?: string | null;
    theme_settings?: {
      template_id?: string;
      template?: string;
      niche?: string;
      primary_color?: string;
      cta_text?: string;
      [key: string]: any;
    } | null;
    google_rating?: number | null;
    google_reviews_count?: number | null;
    opening_hours?: string[] | null;
    business_attributes?: BusinessAttributesType | null;
    cover_image_url?: string | null;
    photos?: string[] | null;
    google_photo_url?: string | null;
    [key: string]: any;
  };
  profile: TenantProfile | null;
  services: Service[];
  professionals?: TenantProfessional[];
  portfolioItems: PortfolioItem[];
  reviews?: TenantReview[];
  posts?: TenantPost[];
  products?: TenantProduct[];
  menuCategories?: MenuCategory[];
  menuItems?: MenuItem[];
  isOpenNow: boolean;
  statusBadgeText?: string;
  statusDetailText?: string;
  brandColor: string;
  theme: NicheThemeConfig;
  onOpenBooking: (serviceId?: string, professionalId?: string) => void;
  onOpenVehicleQuote?: () => void;
  heroImage?: string;
  galleryPhotos?: string[];
}

export function ConversionTemplateView({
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
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [selectedDetailItem, setSelectedDetailItem] = useState<ItemDetailData | null>(null);

  const isRestaurant =
    theme?.id === "restaurant" ||
    theme?.id === "gastronomia" ||
    theme?.id === "food" ||
    isRestaurantNiche(tenant, profile, theme?.id, menuCategories, menuItems);
  const effectiveLogoUrl =
    profile?.logo_url ||
    (tenant as any)?.logo_url ||
    (tenant as any)?.tenant_profiles?.logo_url ||
    null;
  const displayAddress = profile?.address || tenant.address || null;

  const rawPhone =
    profile?.phone_whatsapp ||
    profile?.phone ||
    (tenant as any)?.whatsapp ||
    tenant.phone ||
    "";
  const cleanPhone = sanitizePhoneNumber(rawPhone);
  const whatsappUrl = generateWhatsAppUrl(
    rawPhone,
    tenant.name,
    isRestaurant
      ? `Olá! Estou vendo o cardápio de ${tenant.name} e gostaria de atendimento.`
      : `Olá! Gostaria de um atendimento imediato com ${tenant.name}.`
  );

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
  const effectiveGalleryPhotos =
    customGalleryPhotos && customGalleryPhotos.length > 0
      ? customGalleryPhotos
      : photosData.allPhotos;
  const allEstablishmentPhotos = photosData.allPhotos;

  // Navegação no lightbox
  const handleNextPhoto = useCallback(() => {
    if (allEstablishmentPhotos.length === 0) return;
    setSelectedPhotoIndex((prev) => (prev + 1) % allEstablishmentPhotos.length);
  }, [allEstablishmentPhotos.length]);

  const handlePrevPhoto = useCallback(() => {
    if (allEstablishmentPhotos.length === 0) return;
    setSelectedPhotoIndex((prev) =>
      (prev - 1 + allEstablishmentPhotos.length) % allEstablishmentPhotos.length
    );
  }, [allEstablishmentPhotos.length]);

  // Teclado: Escape fecha, Setas navegam
  useEffect(() => {
    if (!isLightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsLightboxOpen(false);
      if (e.key === "ArrowRight") handleNextPhoto();
      if (e.key === "ArrowLeft") handlePrevPhoto();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isLightboxOpen, handleNextPhoto, handlePrevPhoto]);

  // Trava scroll da página quando o modal estiver aberto
  useEffect(() => {
    if (isLightboxOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow || "";
      };
    } else {
      document.body.style.overflow = "";
    }
  }, [isLightboxOpen]);

  // Gestos touch / swipe no mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches && e.touches.length > 0) {
      setTouchStartX(e.touches[0].clientX);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null) return;
    if (e.changedTouches && e.changedTouches.length > 0) {
      const touchEndX = e.changedTouches[0].clientX;
      const diff = touchStartX - touchEndX;
      if (diff > 50) {
        handleNextPhoto();
      } else if (diff < -50) {
        handlePrevPhoto();
      }
    }
    setTouchStartX(null);
  };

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
    (tenant.category || (tenant as any).segment || (tenant as any).template || tenant.theme_niche || profile?.business_category || profile?.template_id || '').toLowerCase().includes(n)
  );

  const placeId =
    tenant.place_id ||
    tenant.google_place_id ||
    profile?.place_id ||
    profile?.google_place_id ||
    null;

  const heroBg =
    customHeroImage ||
    tenant.cover_image_url ||
    (tenant as any).tenant_profiles?.cover_image_url ||
    (tenant as any).tenant_profiles?.hero_image_url ||
    profile?.cover_image_url ||
    profile?.hero_image_url ||
    (Array.isArray(tenant.photos) && tenant.photos.length > 0 ? tenant.photos[0] : null) ||
    tenant.google_photo_url ||
    photosData.heroImage ||
    "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1600&q=80";

  return (
    <div className="space-y-16 md:space-y-24 pb-20">
      {/* 1. HERO DE ALTO IMPACTO (CONVERSION HERO - COM FOTO REAL DE FUNDO & ALTO CONTRASTE) */}
      <section className="relative overflow-hidden rounded-3xl bg-neutral-950 text-white p-7 sm:p-12 lg:p-16 border border-white/10 shadow-2xl shadow-black/40 min-h-[480px] flex items-center justify-center">
        {/* Container da Imagem de Fundo Geral */}
        <div className="absolute inset-0 w-full h-full overflow-hidden z-0 pointer-events-none">
          <img
            src={heroBg}
            alt={tenant.name || "Estabelecimento"}
            className="w-full h-full object-cover object-center brightness-95 contrast-100 blur-[1px] scale-105"
            referrerPolicy="no-referrer"
          />
          {/* Máscara escura (bg-black/60) para contraste nítido */}
          <div className="absolute inset-0 bg-black/60" />
        </div>

        {/* Efeitos de iluminação ambiente suaves */}
        <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl z-1" />
        <div
          className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full blur-3xl opacity-15 z-1"
          style={{ backgroundColor: brandColor }}
        />

        <div className="relative z-10 max-w-3xl mx-auto text-center space-y-5 sm:space-y-6">
          {/* Logo da Empresa no Topo do Hero */}
          {effectiveLogoUrl && (
            <div className="mx-auto h-20 w-20 sm:h-24 sm:w-24 rounded-2xl border-2 border-white/80 ring-4 ring-black/40 overflow-hidden shadow-2xl bg-zinc-900 flex items-center justify-center">
              <img
                src={effectiveLogoUrl}
                alt={tenant.name}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          {/* Badge superior: "⚡ Atendimento Rápido • Aberto Agora" (com ponto pulsante suave) */}
          <div className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide border border-emerald-500/30 bg-emerald-950/80 backdrop-blur-md text-emerald-400 shadow-xs">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
            </span>
            <span>⚡ {statusBadgeText || (isOpenNow ? "Aberto Agora" : "Fechado no momento")}</span>
          </div>

          {/* Título do negócio em caixa alta, branco e negrito (tracking-tight font-extrabold text-3xl md:text-5xl) */}
          <h1 className="uppercase tracking-tight font-extrabold text-3xl sm:text-5xl lg:text-6xl text-white leading-[1.1] sm:leading-[1.08] drop-shadow-md">
            {tenant.name}
          </h1>

          {/* Endereço no Hero */}
          {displayAddress && (
            <div className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm text-zinc-200">
              <MapPin className="h-4 w-4 text-amber-400 shrink-0" />
              <span>{displayAddress}</span>
            </div>
          )}

          {/* Frase de impacto / descrição curta logo abaixo em tom dourado/off-white */}
          <p className="text-base sm:text-lg text-amber-100/90 dark:text-amber-100/90 font-medium max-w-2xl mx-auto leading-relaxed drop-shadow-sm">
            {heroSubtitle}
          </p>

          {/* Prova social: Estrelas douradas (⭐⭐⭐⭐⭐), nota média e contagem de avaliações — oculto sem ficha Google */}
          {hasGoogleReviews && (
            <div className="inline-flex items-center justify-center gap-2 px-4 py-1.5 rounded-full bg-black/40 border border-white/10 backdrop-blur-xs">
              <div className="flex items-center gap-0.5 text-amber-400">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-amber-400 text-amber-400" />
                ))}
              </div>
              <span className="font-bold text-amber-400 text-sm">
                {Number(realRating ?? 5.0).toFixed(1)}
              </span>
              {realReviewCount > 0 && (
                <span className="text-white/80 text-xs font-medium">
                  ({realReviewCount} avaliações)
                </span>
              )}
            </div>
          )}

          {/* Pills / Diferenciais Dinâmicos (Supabase) */}
          {heroPills && heroPills.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {heroPills.map((pill, idx) => {
                const Icon = getServiceIcon(pill, theme?.id);
                return (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-3 py-1 text-xs font-bold text-white backdrop-blur-md"
                  >
                    <Icon className="h-3.5 w-3.5 text-amber-300" />
                    <span>{pill}</span>
                  </span>
                );
              })}
            </div>
          )}

          {/* Barra de botões de CTA horizontais modernizados e alinhados */}
          {isRestaurant ? (
            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 sm:gap-4 w-full max-w-2xl mx-auto mt-6">
              <a
                href="#cardapio"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-12 sm:h-14 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold shadow-lg shadow-amber-500/20 whitespace-nowrap text-sm sm:text-base transition-all duration-200 active:scale-95"
              >
                <Utensils className="h-4 w-4 text-zinc-950 shrink-0" />
                <span>Ver Cardápio</span>
              </a>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-12 sm:h-14 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-lg shadow-emerald-500/20 whitespace-nowrap text-sm sm:text-base transition-all duration-200 active:scale-95"
              >
                <MessageCircle className="h-4 w-4 fill-white text-emerald-600 shrink-0" />
                <span>Chamar Garçom / WhatsApp</span>
              </a>

              {cleanPhone && (
                <a
                  href={`tel:+55${cleanPhone}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-12 sm:h-14 px-6 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 backdrop-blur-sm whitespace-nowrap font-medium text-sm sm:text-base transition-all duration-200 active:scale-95"
                >
                  <Phone className="h-4 w-4 text-amber-400 shrink-0" />
                  <span>Ligar</span>
                </a>
              )}

              <a
                href={
                  profile?.google_maps_url ||
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${tenant.name} ${displayAddress || ""}`
                  )}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-12 sm:h-14 px-6 rounded-xl bg-zinc-900/80 hover:bg-zinc-800 text-zinc-200 border border-zinc-700/80 backdrop-blur-sm whitespace-nowrap font-medium text-sm sm:text-base transition-all duration-200 active:scale-95"
              >
                <MapPin className="h-4 w-4 text-amber-400 shrink-0" />
                <span>Como Chegar</span>
              </a>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 w-full max-w-2xl mx-auto mt-6">
                {isAutomotiveNiche(tenant, profile, theme?.id) && onOpenVehicleQuote && (
                  <button
                    type="button"
                    onClick={onOpenVehicleQuote}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-12 sm:h-14 px-6 rounded-xl bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/20 whitespace-nowrap font-medium text-sm sm:text-base transition-all duration-200 active:scale-95 cursor-pointer"
                  >
                    <Wrench className="h-4 w-4 text-white shrink-0" />
                    <span>Solicitar Orçamento por Placa</span>
                  </button>
                )}

                {/* BOTÃO 2 (WhatsApp) */}
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-12 sm:h-14 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-500/20 whitespace-nowrap font-medium text-sm sm:text-base transition-all duration-200 active:scale-95"
                >
                  <MessageCircle className="h-4 w-4 fill-white text-emerald-600 shrink-0" />
                  <span>Falar no WhatsApp</span>
                </a>

                {/* BOTÃO 3 (Ligar Agora / Opcional) */}
                {cleanPhone && (
                  <a
                    href={`tel:+55${cleanPhone}`}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 h-12 sm:h-14 px-6 rounded-xl bg-zinc-900/60 hover:bg-zinc-800 text-zinc-300 border border-zinc-700/60 backdrop-blur-sm whitespace-nowrap font-medium text-sm sm:text-base transition-all duration-200 active:scale-95"
                  >
                    <Phone className="h-4 w-4 text-zinc-300 shrink-0" />
                    <span>Ligar Agora</span>
                  </a>
                )}
              </div>

              {/* Link secundário inferior */}
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={() => onOpenBooking()}
                  className="inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm text-zinc-400 hover:text-white transition cursor-pointer group"
                >
                  <Calendar className="h-4 w-4 text-zinc-400 group-hover:text-emerald-400 transition shrink-0" />
                  <span className="underline underline-offset-4 decoration-white/20 group-hover:decoration-white">
                    Prefere escolher data e horário online? Clique aqui →
                  </span>
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 2º SEÇÃO DO CARDÁPIO DIGITAL (Logo abaixo do Hero para Restaurante / Bar) */}
      {isRestaurant && (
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
      )}

      {/* 2. GALERIA / FOTOS DO LOCAL */}
      {effectiveGalleryPhotos.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between border-b border-neutral-200/80 dark:border-white/10 pb-4">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-neutral-900 dark:text-white flex items-center gap-2.5">
                <span>📸</span>
                <span>GALERIA / FOTOS DO LOCAL</span>
              </h2>
              <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                Salão, Pratos, Fachada e ambiente real do estabelecimento
              </p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-neutral-100 dark:bg-white/10 text-neutral-700 dark:text-neutral-300">
              Fotos Reais
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-5">
            {effectiveGalleryPhotos.map((photoUrl: string, idx: number) => (
              <div
                key={idx}
                className="group relative overflow-hidden rounded-xl sm:rounded-2xl bg-neutral-100 dark:bg-neutral-900 aspect-4/3 border border-neutral-200/80 dark:border-white/10 shadow-sm transition-all duration-300 hover:shadow-xl hover:-translate-y-1 cursor-pointer"
                onClick={() => {
                  setSelectedPhotoIndex(idx);
                  setIsLightboxOpen(true);
                }}
              >
                <Image
                  src={photoUrl}
                  alt={`Foto ${idx + 1} - ${tenant.name}`}
                  fill
                  unoptimized
                  referrerPolicy="no-referrer"
                  className="object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-neutral-950/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. SERVIÇOS / CARDÁPIO COM PREÇOS (Para nichos não-restaurante) */}
      {!isRestaurant && services.length > 0 && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-neutral-200/80 dark:border-white/10 pb-4">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-neutral-900 dark:text-white flex items-center gap-2.5">
                <span>🍽️</span>
                <span>SERVIÇOS / CARDÁPIO COM PREÇOS</span>
              </h2>
              <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400">
                Lista de itens atualizados com preços transparentes
              </p>
            </div>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 self-start sm:self-auto">
              {services.length} Itens Disponíveis
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {services.map((service) => {
              const serviceWhatsappUrl = generateWhatsAppUrl(
                rawPhone,
                tenant.name,
                `Olá! Gostaria de pedir ou tirar dúvidas sobre o item: "${service?.name ?? ""}".`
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
                  className="rounded-2xl border border-zinc-200/80 dark:border-white/10 bg-white/95 dark:bg-zinc-900/80 backdrop-blur-md p-5 sm:p-6 shadow-xs hover:shadow-xl hover:shadow-zinc-200/50 dark:hover:shadow-zinc-950/50 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between group cursor-pointer"
                >
                  <div className="space-y-3">
                    {service.image_url && (
                      <div className="relative aspect-16/9 w-full overflow-hidden rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/60 dark:border-white/10">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={service.image_url}
                          alt={service?.name ?? "Foto do serviço"}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                    )}

                    <div className="space-y-2">
                      {/* Linha com Nome, Linha Pontilhada e Preço */}
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-lg md:text-xl font-bold text-zinc-900 dark:text-zinc-50 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                        {service?.name ?? ""}
                      </h3>
                      <div className="flex-1 mx-3 border-b-2 border-dotted border-zinc-300 dark:border-zinc-700 min-w-4 self-center" />
                      <div className="shrink-0 text-right">
                        {/* Badge de Preço com fundo neutro suave e texto nítido */}
                        <span className="font-extrabold text-xs text-zinc-900 dark:text-zinc-100 px-3 py-1 rounded-lg bg-zinc-100/90 dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60 shadow-2xs font-mono shrink-0">
                          {service.price ? `R$ ${Number(service.price).toFixed(2)}` : 'Sob Consulta'}
                        </span>
                      </div>
                    </div>

                    {service.description && (
                      <p className="text-sm text-zinc-600 dark:text-zinc-300 mt-1 line-clamp-2 leading-relaxed">
                        {service.description}
                      </p>
                    )}

                    <div className="pt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 group-hover:underline">
                      <Eye className="h-3 w-3" />
                      <span>Ver detalhes</span>
                    </div>

                    {/* Badge de Tempo (Renderização condicional) */}
                    {shouldShowDuration && (
                      <div className="flex items-center gap-1.5 text-xs text-zinc-400 dark:text-zinc-500 font-medium pt-1">
                        <ClockIcon className="w-3.5 h-3.5" />
                        <span>Duração: {service.duration_minutes} min</span>
                      </div>
                    )}
                    </div>
                  </div>

                  {/* Ações do Serviço com raios concêntricos e efeito tátil */}
                  <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-white/5 flex items-center justify-between gap-3">
                    <a
                      href={serviceWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-2 px-3.5 shadow-sm shadow-emerald-600/15 transition-all duration-200 hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <MessageCircle className="h-3.5 w-3.5 fill-white text-emerald-600 shrink-0" />
                      <span>Pedir no WhatsApp</span>
                    </a>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenBooking(service.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-white/5 transition-all duration-200 active:scale-[0.98] cursor-pointer"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Agendar Horário</span>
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

      {/* 3.5 EQUIPE / PROFISSIONAIS */}
      {!isRestaurant && professionals && professionals.length > 0 && (
        <PublicProfessionalsSection
          professionals={professionals}
          tenantName={tenant.name}
          brandColor={brandColor}
          theme={theme}
          onSelectProfessional={(profId) => onOpenBooking(undefined, profId)}
        />
      )}

      {/* 4. PRODUTOS FÍSICOS (SE HOUVER) */}
      {products.length > 0 && (
        <PublicProductsSection
          products={products}
          tenantName={tenant.name}
          phoneWhatsapp={rawPhone}
          theme={theme}
        />
      )}

      {/* 5. AVALIAÇÕES DO GOOGLE MAPS */}
      {reviews.filter((r) => r.is_visible !== false).length > 0 && (
        <GoogleReviewsCard
          tenantName={tenant.name}
          rating={realRating}
          reviewCount={realReviewCount}
          reviews={reviews.filter((r) => r.is_visible !== false)}
          googleMapsUrl={profile?.google_maps_url}
          theme={theme}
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

      {/* 6. SOBRE & COMODIDADES */}
      {profile?.description && (
        <AboutBusinessSection
          tenantName={tenant.name}
          description={profile?.description}
          editorialSummary={profile?.editorial_summary}
          address={profile?.address}
          phoneWhatsapp={rawPhone}
          businessCategory={profile?.business_category}
          theme={theme}
          onOpenBooking={() => onOpenBooking()}
        />
      )}

      {tenant.business_attributes && (
        <BusinessAttributes
          attributes={tenant.business_attributes}
          theme={theme}
        />
      )}

      {/* 7. HORÁRIOS & LOCALIZAÇÃO */}
      <MapLocationCard
        tenantId={tenant.id}
        tenantName={tenant.name}
        address={profile?.address || tenant.address}
        placeId={placeId}
        latitude={profile?.latitude}
        longitude={profile?.longitude}
        openingHours={tenant.opening_hours || profile?.opening_hours_json}
        googleMapsUrl={profile?.google_maps_url}
        isOpenNow={isOpenNow}
        statusDetailText={statusDetailText}
        statusBadgeText={statusBadgeText}
        theme={theme}
        title="📅 HORÁRIOS & LOCALIZAÇÃO"
      />

      {/* Modal Lightbox para fotos em tamanho real */}
      {isLightboxOpen && allEstablishmentPhotos.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Visualizador de foto ampliada de ${tenant.name}`}
          className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-md flex items-center justify-center p-4 select-none animate-in fade-in duration-200"
          onClick={() => setIsLightboxOpen(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Botão de Fechar Fixo e Destacado no Canto Superior Direito */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsLightboxOpen(false);
            }}
            aria-label="Fechar"
            className="fixed top-4 right-4 z-[10000] bg-zinc-800/90 hover:bg-zinc-700 text-white p-3 rounded-full shadow-xl border border-zinc-600 transition-transform active:scale-95 cursor-pointer pointer-events-auto"
          >
            <X className="w-6 h-6" />
          </button>

          {/* Botão Anterior na Lateral Esquerda */}
          {allEstablishmentPhotos.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePrevPhoto();
              }}
              aria-label="Foto anterior"
              className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-[10000] flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800/90 hover:bg-zinc-700 text-white shadow-xl border border-zinc-600 transition-transform active:scale-95 cursor-pointer pointer-events-auto"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}

          {/* Botão Próximo na Lateral Direita */}
          {allEstablishmentPhotos.length > 1 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNextPhoto();
              }}
              aria-label="Próxima foto"
              className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-[10000] flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800/90 hover:bg-zinc-700 text-white shadow-xl border border-zinc-600 transition-transform active:scale-95 cursor-pointer pointer-events-auto"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          )}

          {/* Container Central com a Imagem Ampliada */}
          <div
            className="relative max-w-5xl w-full max-h-[85vh] flex flex-col items-center justify-center pointer-events-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Foto Ampliada */}
            <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-zinc-700/80 bg-zinc-950 shadow-2xl max-h-[75vh] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  allEstablishmentPhotos[selectedPhotoIndex] ||
                  allEstablishmentPhotos[0]
                }
                alt={`Instalações ${tenant.name} - Foto ampliada ${
                  selectedPhotoIndex + 1
                }`}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] max-w-full w-auto object-contain rounded-xl sm:rounded-2xl shadow-inner pointer-events-auto"
                draggable={false}
              />
            </div>

            {/* Barra de Controles e Legenda Inferior */}
            <div className="flex items-center justify-center w-full max-w-md mt-4 px-2 text-white">
              <span className="text-xs sm:text-sm font-semibold text-zinc-200 bg-zinc-800/90 border border-zinc-700 px-4 py-1.5 rounded-full shadow-md">
                Foto {selectedPhotoIndex + 1} de {allEstablishmentPhotos.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

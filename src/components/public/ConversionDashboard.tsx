"use client";

import React from "react";
import type { Service, PortfolioItem, TenantProfile, TenantPost } from "@/types";
import { BeforeAfterShowcase } from "./BeforeAfterShowcase";
import { BookingWidgetCard } from "./BookingWidgetCard";
import { sanitizePhoneNumber } from "@/utils/phone";
import { trackStoreEvent } from "@/utils/track-store-event";
import {
  Sparkles,
  Clock,
  Clock as ClockIcon,
  Calendar,
  Gift,
  Copy,
  Check,
  ArrowRight,
  MessageCircle,
  Eye,
} from "lucide-react";
import type { NicheThemeConfig } from "@/config/tenant-themes";
import { NICHE_THEMES } from "@/config/tenant-themes";
import { ItemDetailModal, type ItemDetailData } from "./ItemDetailModal";

interface ConversionDashboardProps {
  tenant: {
    id: string;
    name: string;
    slug: string;
    category?: string | null;
    segment?: string | null;
    template?: string | null;
    theme_niche?: string | null;
    [key: string]: any;
  };
  profile: TenantProfile | null;
  services: Service[];
  portfolioItems: PortfolioItem[];
  posts?: TenantPost[];
  activeCoupon?: {
    code: string;
    title?: string;
    discountText?: string;
    description?: string;
  } | null;
  theme?: NicheThemeConfig;
  brandColor?: string;
  onOpenBookingModal: (serviceId?: string) => void;
}

export function ConversionDashboard({
  tenant,
  profile,
  services,
  portfolioItems,
  posts = [],
  activeCoupon,
  theme,
  brandColor,
  onOpenBookingModal,
}: ConversionDashboardProps) {
  const [copiedCoupon, setCopiedCoupon] = React.useState(false);
  const [selectedItem, setSelectedItem] = React.useState<ItemDetailData | null>(null);

  // Identifica se há algum cupom real ativo (via prop ou post promocional)
  const promoPostWithCoupon = posts.find(
    (p) =>
      p.is_active &&
      (p.title.toLowerCase().includes("cupom") ||
        p.content.toLowerCase().includes("cupom") ||
        p.title.toLowerCase().includes("off") ||
        p.content.toLowerCase().includes("desconto"))
  );

  const couponData =
    activeCoupon ||
    (promoPostWithCoupon
      ? {
          code:
            promoPostWithCoupon.content.match(/cupom\s+([A-Z0-9]+)/i)?.[1] ||
            promoPostWithCoupon.title.match(/([A-Z0-9]{5,})/)?.[1] ||
            "",
          title: promoPostWithCoupon.title,
          description: promoPostWithCoupon.content,
        }
      : null);

  const hasCoupon = Boolean(couponData && couponData.code);
  const hasPortfolio = portfolioItems && portfolioItems.length > 0;
  const hasMiddleColumn = hasPortfolio || hasCoupon;
  const hideBookingWidget = Boolean(
    tenant?.theme_settings?.hide_booking_widget ||
      tenant?.theme_settings?.whatsapp_direct_only ||
      tenant?.permissions?.bookings === false
  );
  const catalogColSpan = hideBookingWidget
    ? hasMiddleColumn
      ? "lg:col-span-8"
      : "lg:col-span-12"
    : hasMiddleColumn
    ? "lg:col-span-4"
    : "lg:col-span-7";

  const handleCopyCoupon = (code: string) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCoupon(true);
    setTimeout(() => setCopiedCoupon(false), 2500);
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val);
  };

  const currentTheme = theme || NICHE_THEMES.retail_default;

  const isTimeBasedNiche = ['barbearia', 'salao', 'estetica', 'salao_beleza', 'beleza'].some(n => 
    (tenant.category || tenant.segment || tenant.template || tenant.theme_niche || profile?.business_category || profile?.template_id || '').toLowerCase().includes(n)
  );

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      
      {/* =========================================================================
          COLUNA 1: Nossos Serviços (Catálogo Universal de Serviços)
         ========================================================================= */}
      <div
        id="servicos"
        className={`${catalogColSpan} rounded-3xl ${currentTheme.bgCard} border border-neutral-200/80 dark:border-white/10 p-6 sm:p-8 space-y-6 shadow-xl shadow-black/5`}
      >
        <div className={`flex items-center justify-between border-b border-neutral-200/80 dark:border-white/10 pb-4`}>
          <div>
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${currentTheme.badgeBg} ${currentTheme.badgeText}`}
            >
              <span>{currentTheme.icons?.services || "🛠️"}</span>
              <span>Nossos Serviços</span>
            </div>
            <h3 className={`mt-1.5 text-lg sm:text-xl font-extrabold ${currentTheme.textPrimary} tracking-tight`}>
              Catálogo & Preços
            </h3>
          </div>

          <span className={`text-xs font-semibold ${currentTheme.badgeText} ${currentTheme.badgeBg} px-3 py-1 rounded-full`}>
            {services.length} {services.length === 1 ? "opção" : "opções"}
          </span>
        </div>

        {/* Lista de Cards de Serviços Reais */}
        {services.length === 0 ? (
          <div className="text-center py-8 text-neutral-500 text-xs space-y-2">
            <p className={`font-semibold ${currentTheme.textPrimary}`}>Nenhum serviço cadastrado no momento.</p>
            <p className={currentTheme.textMuted}>
              Faça seu agendamento ou tire dúvidas diretamente pelo WhatsApp.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {services.map((service) => {
              const isDemoTenant = Boolean(
                (tenant as any)?.is_demo ||
                  String(tenant?.slug || "").startsWith("demo-")
              );
              const hasPrice =
                !isDemoTenant &&
                service.price !== null &&
                service.price !== undefined &&
                Number(service.price) > 0;
              const phone =
                profile?.phone_whatsapp ||
                profile?.phone ||
                (tenant as any)?.whatsapp ||
                (tenant as any)?.phone ||
                "";
              const cleanWaPhone = phone ? sanitizePhoneNumber(phone) : "";
              const priceSuffix = hasPrice
                ? ` (${formatCurrency(Number(service.price))})`
                : "";
              const whatsappOrderText = `Olá! Vi o site de vocês e gostaria de atendimento/orçamento para o serviço: *${service?.name ?? ""}*${priceSuffix}`;
              const serviceWhatsappUrl = cleanWaPhone
                ? `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(
                    whatsappOrderText
                  )}`
                : `https://wa.me/?text=${encodeURIComponent(whatsappOrderText)}`;

              // Só exibir o badge de tempo se houver valor preenchido E (for nicho de agendamento OU o lojista definiu explicitamente com show_duration)
              const shouldShowDuration =
                service.duration_minutes &&
                (isTimeBasedNiche || service.show_duration);

              return (
                <a
                  key={service.id}
                  href={serviceWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackStoreEvent(
                      tenant.id,
                      "whatsapp_click",
                      service?.name || "Serviço"
                    )
                  }
                  className="group relative overflow-hidden rounded-2xl border border-zinc-200/80 dark:border-white/10 bg-white dark:bg-zinc-900/90 p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-zinc-200/50 dark:hover:shadow-zinc-950/50 hover:border-emerald-300 dark:hover:border-emerald-500/40 flex flex-col justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-3">
                    {service.image_url && (
                      <div className="w-full aspect-video overflow-hidden rounded-t-xl rounded-b-lg bg-zinc-100 dark:bg-zinc-800 border border-zinc-200/60 dark:border-white/10">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={service.image_url}
                          alt={service?.name ?? "Foto do serviço"}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      </div>
                    )}

                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                      <h3 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-50 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                        {service?.name ?? ""}
                      </h3>
                      {/* Preço em destaque com fundo neutro suave e texto nítido */}
                      <span className="font-extrabold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 shrink-0 px-3 py-1 rounded-lg bg-zinc-100/90 dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/60 shadow-2xs font-mono">
                        {hasPrice
                          ? formatCurrency(Number(service.price))
                          : "Sob Consulta"}
                      </span>
                    </div>

                    {service.description && (
                      <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 line-clamp-2 leading-relaxed">
                        {service.description}
                      </p>
                    )}
                    </div>
                  </div>

                  {/* Rodapé do Card com indicação visual discreta "Pedir no WhatsApp" */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3.5 border-t border-zinc-100 dark:border-zinc-800">
                    {shouldShowDuration ? (
                      <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                        <ClockIcon className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500" />
                        <span>{service.duration_minutes} min</span>
                      </div>
                    ) : (
                      <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        Atendimento direto
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-[#25D366]/12 group-hover:bg-[#25D366] group-hover:text-white group-hover:border-[#25D366] px-3.5 py-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 transition-all duration-200 shadow-2xs">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 448 512"
                        className="h-3.5 w-3.5 shrink-0 fill-current"
                        aria-hidden="true"
                      >
                        <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7 .9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
                      </svg>
                      <span>Pedir no WhatsApp</span>
                      <ArrowRight className="h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de Detalhes do Serviço */}
      <ItemDetailModal
        isOpen={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        item={selectedItem}
        phone={profile?.phone_whatsapp || profile?.phone}
        tenantName={tenant.name}
        themeNiche={tenant.theme_niche || tenant.category}
      />

      {/* =========================================================================
          COLUNA 2: Antes & Depois + Banner de Cupom Real (se houver dados reais)
         ========================================================================= */}
      {hasMiddleColumn && (
        <div className="lg:col-span-4 space-y-6">
          {/* Card Antes & Depois (Apenas itens reais do banco) */}
          {hasPortfolio && <BeforeAfterShowcase items={portfolioItems} theme={currentTheme} />}

          {/* Banner Promocional Verde / Tema (Apenas se houver cupom ativo real) */}
          {hasCoupon && couponData && (
            <div
              className="relative overflow-hidden rounded-3xl p-6 text-white shadow-sm space-y-3.5 transition"
              style={{
                backgroundColor: "var(--primary-color, #0d9488)",
              }}
            >
              {/* Círculo decorativo */}
              <div className="pointer-events-none absolute -right-6 -bottom-6 h-28 w-28 rounded-full bg-white/10 blur-md" />

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-black tracking-wider uppercase backdrop-blur-xs ring-1 ring-white/30">
                  <Gift className="h-3 w-3 text-amber-300 fill-current" />
                  <span>Condição Especial</span>
                </span>
              </div>

              <div className="space-y-1">
                <h4 className="text-base font-black tracking-tight text-white leading-tight">
                  {couponData.title || "Oferta Promocional Ativa"}
                </h4>
                <p className="text-xs text-white/90 leading-relaxed font-normal">
                  {couponData.description ||
                    "Utilize o cupom de desconto abaixo ao realizar seu agendamento."}
                </p>
              </div>

              {/* Cupom e Botão Copiar */}
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-white/15 p-2 backdrop-blur-xs border border-white/20">
                <span className="font-mono text-xs font-black tracking-widest text-white px-2">
                  {couponData.code}
                </span>

                <button
                  type="button"
                  onClick={() => handleCopyCoupon(couponData.code)}
                  className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1 text-[11px] font-black text-slate-900 shadow-xs hover:bg-slate-50 transition cursor-pointer"
                >
                  {copiedCoupon ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600 stroke-[3]" />
                      <span className="text-emerald-700">Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 text-slate-500" />
                      <span>Copiar Cupom</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================================
          COLUNA 3: Widget de Agendamento em 3 Passos (oculto se atendimento direto via WhatsApp)
         ========================================================================= */}
      {!hideBookingWidget && (
        <div className={hasMiddleColumn ? "lg:col-span-4" : "lg:col-span-5"}>
          <BookingWidgetCard
            tenantId={tenant.id}
            tenantName={tenant.name}
            services={services}
            businessPhone={profile?.phone_whatsapp}
            theme={currentTheme}
            onSuccessOpenModal={() => {}}
          />
        </div>
      )}

    </section>
  );
}

"use client";

import React from "react";
import type {
  Service,
  PortfolioItem,
  TenantProfile,
  TenantPost,
  TenantProfessional,
} from "@/types";
import { BeforeAfterShowcase } from "./BeforeAfterShowcase";
import { BookingWidgetCard } from "./BookingWidgetCard";
import { sanitizePhoneNumber } from "@/utils/phone";
import { trackStoreEvent } from "@/utils/track-store-event";
import { resolveShowBookingWidget } from "@/utils/booking-widget";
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
import { EditorialServicesList } from "./EditorialServicesList";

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
  professionals?: TenantProfessional[];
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
  selectedServiceId?: string | null;
  selectedProfessionalId?: string | null;
  bookingTrigger?: number;
  onOpenBookingModal: (serviceId?: string, professionalId?: string) => void;
}

export function ConversionDashboard({
  tenant,
  profile,
  services,
  professionals = [],
  portfolioItems,
  posts = [],
  activeCoupon,
  theme,
  brandColor,
  selectedServiceId = null,
  selectedProfessionalId = null,
  bookingTrigger = 0,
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
  const showBookingWidget = resolveShowBookingWidget(tenant, profile);

  const handleScrollToBooking = () => {
    const el = document.getElementById("agendamento");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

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

  const rawNicheText = `${tenant.category || ""} ${tenant.segment || ""} ${tenant.template || ""} ${tenant.theme_niche || ""} ${profile?.business_category || ""} ${profile?.template_id || ""}`.toLowerCase();
  const isAutomotiveNiche =
    rawNicheText.includes("auto") ||
    rawNicheText.includes("oficina") ||
    rawNicheText.includes("mecanic") ||
    rawNicheText.includes("mecânic") ||
    rawNicheText.includes("embreagem") ||
    rawNicheText.includes("direc") ||
    rawNicheText.includes("veic") ||
    rawNicheText.includes("car") ||
    Boolean(currentTheme.isDark && !isTimeBasedNiche);

  const servicesSubtitle = isAutomotiveNiche
    ? "Cuidamos do seu veículo de ponta a ponta, com equipe experiente e diagnóstico preciso."
    : "Atendimento especializado de ponta a ponta, com equipe experiente e qualidade garantida.";

  return (
    <div className="w-full max-w-7xl mx-auto space-y-10">
      
      {/* =========================================================================
          BLOCO 1: Nossos Serviços (Grid Moderno em 4 Colunas)
         ========================================================================= */}
      <section
        id="servicos"
        aria-labelledby="servicos-heading"
        className={`w-full font-sans not-italic rounded-3xl ${currentTheme.bgCard} ${
          currentTheme.isDark
            ? "border border-slate-800/80"
            : "border border-neutral-200/80"
        } p-6 sm:p-10 space-y-8 shadow-xl shadow-black/5`}
      >
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="flex justify-center">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-widest ${currentTheme.badgeBg} ${currentTheme.badgeText}`}
              style={
                currentTheme.isDark
                  ? {
                      borderWidth: "1px",
                      borderColor: "color-mix(in srgb, var(--primary-color, #f59e0b) 40%, transparent)",
                    }
                  : undefined
              }
            >
              O QUE FAZEMOS
            </span>
          </div>

          <h2
            id="servicos-heading"
            className={`font-sans not-italic text-2xl sm:text-3xl md:text-4xl font-black uppercase tracking-tight ${currentTheme.textPrimary}`}
          >
            NOSSOS SERVIÇOS
          </h2>

          <p className={`font-sans not-italic text-sm sm:text-base leading-relaxed ${currentTheme.textMuted}`}>
            {servicesSubtitle}
          </p>

          {showBookingWidget && (
            <div className="pt-1 flex justify-center">
              <button
                type="button"
                onClick={handleScrollToBooking}
                className={`inline-flex items-center gap-1.5 font-sans not-italic text-xs font-bold px-4 py-2 rounded-full border transition cursor-pointer ${
                  currentTheme.isDark
                    ? "border-amber-400/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500 hover:text-slate-950"
                    : "border-slate-300 bg-slate-900 text-white hover:bg-slate-800"
                }`}
              >
                <span>Agendar Agora ↓</span>
              </button>
            </div>
          )}
        </div>

        {/* Grid de Cards em 4 Colunas de Serviços Reais */}
        {services.length === 0 ? (
          <div className="text-center py-8 text-neutral-500 text-xs space-y-2">
            <p className={`font-semibold ${currentTheme.textPrimary}`}>Nenhum serviço cadastrado no momento.</p>
            <p className={currentTheme.textMuted}>
              Faça seu agendamento ou tire dúvidas diretamente pelo WhatsApp.
            </p>
          </div>
        ) : (
          <EditorialServicesList
            tenantId={tenant.id}
            tenantSlug={tenant.slug}
            businessName={tenant.name}
            businessCity={profile?.city || (tenant as any)?.city || profile?.address || ""}
            whatsappPhone={
              profile?.phone_whatsapp ||
              profile?.phone ||
              (tenant as any)?.whatsapp ||
              (tenant as any)?.phone ||
              ""
            }
            services={services}
            isTimeBasedNiche={isTimeBasedNiche}
            isDark={Boolean(currentTheme.isDark)}
            isDemoTenant={Boolean(
              (tenant as any)?.is_demo || String(tenant?.slug || "").startsWith("demo-")
            )}
          />
        )}
      </section>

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
          BLOCO INTERMEDIÁRIO: Antes & Depois + Banner de Cupom Real (se houver)
         ========================================================================= */}
      {hasMiddleColumn && (
        <div className="w-full space-y-6">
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
          BLOCO 2: Widget de Agendamento Unificado (3 ou 4 Passos)
         ========================================================================= */}
      {showBookingWidget && (
        <section
          id="agendamento"
          aria-labelledby="agendamento-heading"
          className="max-w-3xl mx-auto w-full mt-12 md:mt-16 scroll-mt-24 font-sans not-italic space-y-5"
        >
          <div className="text-center space-y-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${currentTheme.badgeBg} ${currentTheme.badgeText}`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Agendamento Online</span>
            </div>
            <h2
              id="agendamento-heading"
              className={`font-sans not-italic text-2xl sm:text-3xl font-extrabold tracking-tight ${currentTheme.textPrimary}`}
            >
              Agende Online
            </h2>
            <p className={`font-sans not-italic text-sm ${currentTheme.textMuted}`}>
              {professionals.some((p) => p.is_active !== false)
                ? "Escolha o serviço, o profissional de sua preferência, o melhor dia e horário e confirme direto pelo WhatsApp."
                : "Escolha o serviço, o melhor dia e horário e confirme direto pelo WhatsApp."}
            </p>
          </div>

          <BookingWidgetCard
            tenantId={tenant.id}
            tenantName={tenant.name}
            services={services}
            professionals={professionals}
            businessPhone={profile?.phone_whatsapp}
            theme={currentTheme}
            preselectedServiceId={selectedServiceId}
            preselectedProfessionalId={selectedProfessionalId}
            preselectionTrigger={bookingTrigger}
            onSuccessOpenModal={() => {}}
          />
        </section>
      )}

    </div>
  );
}

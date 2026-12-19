"use client";

import React from "react";
import { ArrowRight, Clock, Wrench } from "lucide-react";
import type { Service } from "@/types";
import { resolveServiceEditorialFallback } from "@/utils/service-editorial";
import { trackStoreEvent } from "@/utils/track-store-event";

interface EditorialServicesListProps {
  tenantId: string;
  tenantSlug?: string;
  businessName: string;
  businessCity?: string | null;
  whatsappPhone?: string | null;
  services: Service[];
  isTimeBasedNiche?: boolean;
  isDemoTenant?: boolean;
  isDark?: boolean;
  onSelectService?: (service: Service) => void;
}

function sanitizePhoneNumber(phone?: string | null): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith("55") ? digits : `55${digits}`;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function EditorialServicesList({
  tenantId,
  businessName,
  businessCity,
  whatsappPhone,
  services,
  isTimeBasedNiche = false,
  isDemoTenant = false,
  isDark = true,
  onSelectService,
}: EditorialServicesListProps) {
  const cleanWaPhone = sanitizePhoneNumber(whatsappPhone);
  const cityLabel = (businessCity || "").trim();

  if (!services || services.length === 0) {
    return null;
  }

  return (
    <div
      className={`font-sans not-italic rounded-xl overflow-hidden border-t ${
        isDark ? "border-slate-700/70" : "border-slate-200"
      }`}
    >
      {services.map((service) => {
        const editorial = resolveServiceEditorialFallback(service);
        const hasPrice =
          !isDemoTenant &&
          service.price !== null &&
          service.price !== undefined &&
          Number(service.price) > 0;
        const shouldShowDuration = Boolean(
          service.duration_minutes && (isTimeBasedNiche || service.show_duration)
        );

        const waMessage = `Olá! Vim pelo site e gostaria de um orçamento para: ${service.name}`;
        const waHref = cleanWaPhone
          ? `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(waMessage)}`
          : `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

        const imgAlt = `${service.name} - ${businessName}${
          cityLabel ? ` em ${cityLabel}` : ""
        }`;

        return (
          <article
            key={service.id}
            onClick={onSelectService ? () => onSelectService(service) : undefined}
            className={`group font-sans not-italic transition-colors border-b ${
              isDark
                ? "bg-slate-900/60 hover:bg-slate-800/80 border-slate-700/70"
                : "bg-white hover:bg-slate-50 border-slate-200"
            } ${onSelectService ? "cursor-pointer" : ""}`}
          >
            <div className="grid grid-cols-1 md:grid-cols-[180px_minmax(220px,1fr)_minmax(0,1.6fr)_48px] gap-4 md:gap-8 items-center py-6 px-6">
              {/* Coluna 1 (Esquerda — Foto 16:9 ou Placeholder Técnico Elegante) */}
              <div
                className={`w-full aspect-video md:w-[180px] md:h-[112px] md:aspect-auto shrink-0 rounded-lg overflow-hidden border ${
                  isDark
                    ? "bg-slate-800/80 border-slate-700"
                    : "bg-slate-100 border-slate-200"
                }`}
              >
                {service.image_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={service.image_url}
                    alt={imgAlt}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div
                    className={`w-full h-full flex flex-col items-center justify-center gap-1.5 font-sans not-italic ${
                      isDark
                        ? "bg-slate-800/80 text-slate-300"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Wrench
                      className={`h-5 w-5 ${
                        isDark ? "text-amber-400/90" : "text-slate-500"
                      }`}
                    />
                    <span className="font-sans not-italic text-[11px] font-semibold tracking-wider uppercase">
                      SERVIÇO TÉCNICO
                    </span>
                  </div>
                )}
              </div>

              {/* Coluna 2 (Micro-título + Título Principal + Badge de Preço) */}
              <div className="min-w-0 space-y-2 font-sans not-italic">
                <p
                  className={`font-sans not-italic text-xs font-semibold uppercase tracking-wider ${
                    isDark ? "text-amber-400" : "text-amber-700"
                  }`}
                >
                  {editorial.eyebrow}
                </p>
                <h3
                  className={`font-sans not-italic text-lg md:text-xl font-bold uppercase tracking-tight leading-snug break-normal ${
                    isDark ? "text-white" : "text-slate-900"
                  }`}
                >
                  {service.name}
                </h3>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span
                    className={`inline-flex items-center font-sans not-italic text-xs font-semibold px-2.5 py-1 rounded-md border ${
                      isDark
                        ? "bg-amber-500/15 text-amber-300 border-amber-400/30"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {hasPrice ? formatCurrency(Number(service.price)) : "Sob Consulta"}
                  </span>
                  {shouldShowDuration && (
                    <span
                      className={`inline-flex items-center gap-1 font-sans not-italic text-xs font-medium ${
                        isDark ? "text-slate-300" : "text-slate-600"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>{service.duration_minutes} min</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Coluna 3 (Descrição + Chips Semânticos de Peças/Sub-serviços) */}
              <div className="min-w-0 space-y-3 font-sans not-italic">
                <p
                  className={`font-sans not-italic text-sm leading-relaxed ${
                    isDark ? "text-slate-200" : "text-slate-700"
                  }`}
                >
                  {editorial.description}
                </p>
                {editorial.tags.length > 0 && (
                  <ul
                    className="flex flex-wrap gap-2 font-sans not-italic"
                    aria-label={`Itens inclusos em ${service.name}`}
                  >
                    {editorial.tags.map((tag, idx) => (
                      <li
                        key={`${service.id}-tag-${idx}`}
                        className={`font-sans not-italic text-xs font-medium px-2.5 py-1 rounded-full border ${
                          isDark
                            ? "bg-slate-800 text-slate-100 border-slate-600/80"
                            : "bg-slate-100 text-slate-800 border-slate-200"
                        }`}
                      >
                        {tag}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Coluna 4 (Direita — Botão Circular Ação Direta WhatsApp) */}
              <div className="flex items-center justify-between md:justify-end gap-3 pt-1 md:pt-0 font-sans not-italic">
                <span
                  className={`font-sans not-italic text-xs font-semibold md:hidden ${
                    isDark ? "text-amber-400" : "text-amber-700"
                  }`}
                >
                  Solicitar orçamento no WhatsApp
                </span>
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Solicitar orçamento para ${service.name} no WhatsApp`}
                  title={`Pedir orçamento de ${service.name} no WhatsApp`}
                  onClick={(e) => {
                    e.stopPropagation();
                    trackStoreEvent(tenantId, "whatsapp_click", service.name || "Serviço");
                  }}
                  className={`w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center transition shrink-0 ${
                    isDark
                      ? "border border-slate-500 text-white hover:bg-amber-500 hover:border-amber-500 hover:text-slate-950"
                      : "border border-slate-300 text-slate-800 hover:bg-amber-500 hover:border-amber-500 hover:text-slate-950"
                  }`}
                >
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </a>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

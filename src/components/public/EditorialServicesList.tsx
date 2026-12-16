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
  onSelectService,
}: EditorialServicesListProps) {
  const cleanWaPhone = sanitizePhoneNumber(whatsappPhone);
  const cityLabel = (businessCity || "").trim();

  if (!services || services.length === 0) {
    return null;
  }

  return (
    <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800 border-t border-b border-zinc-200/80 dark:border-zinc-800">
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
            className={`group py-6 first:pt-5 last:pb-5 transition-colors hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 px-2 sm:px-3 -mx-2 sm:-mx-3 rounded-xl ${
              onSelectService ? "cursor-pointer" : ""
            }`}
          >
            <div className="grid grid-cols-1 lg:grid-cols-[11rem_minmax(0,1.05fr)_minmax(0,1.35fr)_auto] gap-4 lg:gap-6 items-start lg:items-center">
              {/* Coluna 1 (Esquerda — Foto 16:9 ou Placeholder Técnico Discreto) */}
              <div className="w-full aspect-video lg:w-44 lg:h-28 lg:aspect-auto shrink-0 rounded-md overflow-hidden bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200/70 dark:border-zinc-700/70">
                {service.image_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={service.image_url}
                    alt={imgAlt}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-zinc-100 via-zinc-50 to-zinc-200/70 dark:from-zinc-800 dark:via-zinc-900 dark:to-zinc-800 text-zinc-400 dark:text-zinc-500">
                    <Wrench className="h-5 w-5 opacity-60" />
                    <span className="text-[10px] font-semibold uppercase tracking-widest opacity-70">
                      Serviço Técnico
                    </span>
                  </div>
                )}
              </div>

              {/* Coluna 2 (Título Principal + Micro-título + Badge de Preço) */}
              <div className="min-w-0 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {editorial.eyebrow}
                </p>
                <h3 className="text-base sm:text-lg font-extrabold uppercase tracking-tight text-zinc-900 dark:text-zinc-50 leading-snug group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                  {service.name}
                </h3>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="inline-flex items-center rounded-md border border-zinc-200/80 dark:border-zinc-700 bg-zinc-100/90 dark:bg-zinc-800/80 px-2.5 py-0.5 text-xs font-extrabold font-mono text-zinc-900 dark:text-zinc-100">
                    {hasPrice ? formatCurrency(Number(service.price)) : "Sob Consulta"}
                  </span>
                  {shouldShowDuration && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                      <Clock className="h-3 w-3" />
                      <span>{service.duration_minutes} min</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Coluna 3 (Descrição + Chips Semânticos de Peças/Sub-serviços) */}
              <div className="min-w-0 space-y-2.5">
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-3">
                  {editorial.description}
                </p>
                {editorial.tags.length > 0 && (
                  <ul
                    className="flex flex-wrap gap-1.5"
                    aria-label={`Itens inclusos em ${service.name}`}
                  >
                    {editorial.tags.map((tag, idx) => (
                      <li
                        key={`${service.id}-tag-${idx}`}
                        className="rounded-full border border-zinc-200/90 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-800/70 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        {tag}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Coluna 4 (Direita — Botão Circular Ação Direta WhatsApp) */}
              <div className="flex items-center justify-between lg:justify-end gap-3 pt-1 lg:pt-0">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 lg:hidden">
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
                  className="w-10 h-10 rounded-full border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100 flex items-center justify-center hover:bg-emerald-600 hover:border-emerald-600 hover:text-white transition-all duration-200 shrink-0 shadow-2xs group-hover:border-emerald-500/60"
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

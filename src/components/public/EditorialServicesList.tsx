"use client";

import React from "react";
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

export function EditorialServicesList({
  tenantId,
  businessName,
  businessCity,
  whatsappPhone,
  services,
  isDark = true,
  onSelectService,
}: EditorialServicesListProps) {
  const cleanWaPhone = sanitizePhoneNumber(whatsappPhone);
  const cityLabel = (businessCity || "").trim();

  if (!services || services.length === 0) {
    return null;
  }

  return (
    <div className="font-sans not-italic grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      {services.map((service) => {
        const editorial = resolveServiceEditorialFallback(service);
        const hasPhoto = Boolean(service.image_url && service.image_url.trim());

        const waMessage = `Olá! Gostaria de solicitar um orçamento para: ${service.name}`;
        const waHref = cleanWaPhone
          ? `https://wa.me/${cleanWaPhone}?text=${encodeURIComponent(waMessage)}`
          : `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

        const imgAlt = `${service.name} - ${businessName}${
          cityLabel ? ` em ${cityLabel}` : ""
        }`;

        const cardBaseClass = `group font-sans not-italic rounded-2xl overflow-hidden transition-all duration-200 flex flex-col text-left cursor-pointer ${
          isDark
            ? "bg-slate-900/80 border border-slate-800 hover:border-amber-500/60 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-black/30"
            : "bg-white border border-slate-200 hover:border-slate-400 hover:-translate-y-0.5 hover:shadow-lg"
        }`;

        const cardContent = (
          <>
            {hasPhoto && (
              <div className="w-full h-40 overflow-hidden shrink-0 bg-slate-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={service.image_url!}
                  alt={imgAlt}
                  loading="lazy"
                  decoding="async"
                  className="h-40 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
            )}

            <div
              className={
                hasPhoto
                  ? "p-5 flex-1 flex flex-col"
                  : "p-6 flex-1 flex flex-col justify-center"
              }
            >
              <h3
                className={`font-sans not-italic text-base font-extrabold uppercase tracking-wide leading-snug break-normal ${
                  isDark ? "text-white" : "text-slate-900"
                }`}
              >
                {service.name}
              </h3>

              {editorial.description && (
                <p
                  className={`font-sans not-italic text-sm line-clamp-3 mt-2 leading-relaxed ${
                    isDark ? "text-slate-300" : "text-slate-600"
                  }`}
                >
                  {editorial.description}
                </p>
              )}
            </div>
          </>
        );

        if (onSelectService) {
          return (
            <button
              key={service.id}
              type="button"
              onClick={() => onSelectService(service)}
              className={cardBaseClass}
            >
              {cardContent}
            </button>
          );
        }

        return (
          <a
            key={service.id}
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Solicitar orçamento para ${service.name} no WhatsApp`}
            onClick={() =>
              trackStoreEvent(tenantId, "whatsapp_click", service.name || "Serviço")
            }
            className={cardBaseClass}
          >
            {cardContent}
          </a>
        );
      })}
    </div>
  );
}

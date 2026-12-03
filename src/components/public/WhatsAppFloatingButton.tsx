"use client";

import React, { useEffect, useState } from "react";
import { sanitizePhoneNumber } from "@/utils/phone";
import { recordAnalyticsEvent } from "@/actions/analytics";
import { trackStoreEvent } from "@/utils/track-store-event";

interface WhatsAppFloatingButtonProps {
  tenantId: string;
  tenantName: string;
  phoneWhatsapp?: string | null;
  customMessage?: string;
}

export function WhatsAppFloatingButton({
  tenantId,
  tenantName,
  phoneWhatsapp,
  customMessage,
}: WhatsAppFloatingButtonProps) {
  const [hasCartItems, setHasCartItems] = useState(false);

  useEffect(() => {
    const handleCartChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ count?: number }>;
      setHasCartItems(Number(customEvent.detail?.count || 0) > 0);
    };
    window.addEventListener("essmendes:cart-change", handleCartChange);
    return () => {
      window.removeEventListener("essmendes:cart-change", handleCartChange);
    };
  }, []);

  if (!phoneWhatsapp) return null;

  const cleanPhone = sanitizePhoneNumber(phoneWhatsapp);
  if (!cleanPhone) return null;

  const defaultMessage = `Olá, vi a vitrine de vocês e gostaria de agendar um atendimento/orçamento em ${tenantName}.`;
  const messageText = customMessage || defaultMessage;
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`;

  const handleClick = () => {
    trackStoreEvent(tenantId, "whatsapp_click", "Contato Geral");
    const isMobile =
      typeof navigator !== "undefined" &&
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    recordAnalyticsEvent(tenantId, "click_whatsapp", isMobile ? "mobile" : "desktop");
  };

  return (
    <aside
      aria-label="Atendimento via WhatsApp"
      className={`fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50 items-center ${
        hasCartItems ? "hidden md:flex" : "flex"
      }`}
    >
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleClick}
        className="group relative flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white shadow-lg shadow-[#25D366]/35 transition-all duration-200 hover:scale-105 active:scale-[0.98] cursor-pointer ring-4 ring-[#25D366]/25"
        title={`Falar com ${tenantName} no WhatsApp`}
        aria-label="Abrir conversa no WhatsApp"
      >
        {/* Anel de Pulso Radiante */}
        <span className="absolute -inset-1 rounded-full bg-[#25D366] opacity-35 animate-ping pointer-events-none" />

        {/* SVG Vetorial Oficial do WhatsApp */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 448 512"
          fill="#FFFFFF"
          aria-hidden="true"
          className="relative z-10 w-7 h-7 md:w-8 md:h-8 transition-transform group-hover:scale-110"
        >
          <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7.9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
        </svg>

        {/* Tooltip elegante em Desktop */}
        <span className="pointer-events-none absolute right-16 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 hidden md:inline-flex items-center px-3.5 py-1.5 rounded-xl bg-neutral-900/95 text-white text-xs font-bold whitespace-nowrap shadow-xl border border-white/10 backdrop-blur-md">
          Conversar no WhatsApp
        </span>
      </a>
    </aside>
  );
}

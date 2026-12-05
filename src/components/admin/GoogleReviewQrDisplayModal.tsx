"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Printer,
  X,
  Star,
  QrCode,
  Link2,
  Camera,
  AlertCircle,
} from "lucide-react";

interface GoogleReviewQrDisplayModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyName: string;
  logoUrl?: string | null;
  googlePlaceId?: string | null;
  googleReviewUrl?: string | null;
  googleMapsUrl?: string | null;
  primaryColor?: string | null;
}

function resolveDefaultReviewUrl(params: {
  googlePlaceId?: string | null;
  googleReviewUrl?: string | null;
  googleMapsUrl?: string | null;
}): string {
  const cleanPlaceId = String(params.googlePlaceId || "")
    .replace(/^places\//i, "")
    .trim();
  if (cleanPlaceId) {
    return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(
      cleanPlaceId
    )}`;
  }
  if (params.googleReviewUrl && params.googleReviewUrl.trim()) {
    return params.googleReviewUrl.trim();
  }
  if (params.googleMapsUrl && params.googleMapsUrl.trim()) {
    return params.googleMapsUrl.trim();
  }
  return "";
}

export function GoogleReviewQrDisplayModal({
  isOpen,
  onClose,
  companyName,
  logoUrl,
  googlePlaceId,
  googleReviewUrl,
  googleMapsUrl,
  primaryColor,
}: GoogleReviewQrDisplayModalProps) {
  const [mounted, setMounted] = useState(false);
  const [targetUrl, setTargetUrl] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setTargetUrl(
      resolveDefaultReviewUrl({
        googlePlaceId,
        googleReviewUrl,
        googleMapsUrl,
      })
    );
    document.body.setAttribute("data-printing-qr-display", "true");
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.removeAttribute("data-printing-qr-display");
      window.removeEventListener("keydown", handleKey);
    };
  }, [isOpen, googlePlaceId, googleReviewUrl, googleMapsUrl, onClose]);

  if (!isOpen || !mounted) return null;

  const cleanUrl = targetUrl.trim();
  const hasValidUrl = /^https?:\/\//i.test(cleanUrl);
  const qrImageSrc = hasValidUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=480x480&margin=12&ecc=H&data=${encodeURIComponent(
        cleanUrl
      )}`
    : "";

  const accentColor = primaryColor && /^#/.test(primaryColor) ? primaryColor : "#0f766e";

  const handlePrint = () => {
    window.print();
  };

  const content = (
    <div className="qr-display-portal fixed inset-0 z-[9999] bg-slate-900/75 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex flex-col items-center">
      {/* CSS nativo @media print: oculta todo o painel e imprime apenas a placa centralizada */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          body[data-printing-qr-display="true"] {
            background: #ffffff !important;
            overflow: visible !important;
            height: auto !important;
          }
          body[data-printing-qr-display="true"] > *:not(.qr-display-portal) {
            display: none !important;
          }
          .qr-display-portal {
            position: static !important;
            inset: auto !important;
            background: #ffffff !important;
            padding: 0 !important;
            overflow: visible !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            min-height: 100vh !important;
          }
          .qr-display-no-print {
            display: none !important;
          }
          .qr-display-sheet {
            box-shadow: none !important;
            margin: 0 auto !important;
            width: 100% !important;
            max-width: 180mm !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* Barra de Controles e Edição do Link (oculta na impressão) */}
      <div className="qr-display-no-print w-full max-w-[660px] mb-4 rounded-2xl bg-slate-900 border border-slate-700 p-4 text-white shadow-xl space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                Placa / Display de Avaliação no Google (A4)
              </p>
              <p className="text-[11px] text-slate-300">
                Pronta para imprimir em papel A4 ou colocar em display acrílico de balcão.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={!hasValidUrl}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-md transition cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir / Salvar PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 py-2 text-xs font-bold text-slate-200 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span>Fechar</span>
            </button>
          </div>
        </div>

        {/* Campo editável do link de avaliação do Google */}
        <div className="space-y-1">
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
            <Link2 className="h-3.5 w-3.5 text-amber-400" />
            <span>Link de Avaliação do Google (usado no QR Code):</span>
          </label>
          <input
            type="url"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://search.google.com/local/writereview?placeid=... ou https://g.page/r/.../review"
            className="w-full rounded-xl border border-slate-600 bg-slate-800 px-3.5 py-2 text-xs text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none"
          />
          {!hasValidUrl && (
            <p className="flex items-center gap-1 text-[11px] text-amber-300 font-medium">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>
                Cole acima o link direto de avaliação do Google da loja (começando com https://) para gerar o QR Code.
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Placa / Display Profissional (Proporção A4 / Balcão) */}
      <article className="qr-display-sheet w-full max-w-[660px] rounded-3xl border-2 border-slate-200 bg-white shadow-2xl overflow-hidden text-slate-900">
        {/* Faixa superior de cor da marca */}
        <div
          className="h-3.5 w-full"
          style={{ backgroundColor: accentColor }}
        />

        <div className="px-8 py-10 sm:px-12 sm:py-12 flex flex-col items-center text-center space-y-6">
          {/* Selo Google Oficial */}
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-4 py-1.5 shadow-2xs">
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.35 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
              />
            </svg>
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Avalie-nos no Google
            </span>
          </div>

          {/* Logo opcional + Nome da Empresa em Destaque */}
          <div className="space-y-3">
            {logoUrl && (
              <div className="mx-auto h-16 w-16 rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
                <img
                  src={logoUrl}
                  alt={companyName}
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>
            )}
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900 leading-tight">
              {companyName || "Sua Empresa"}
            </h1>
          </div>

          {/* Chamada Persuasiva e Amigável */}
          <p className="max-w-lg text-base sm:text-lg font-semibold text-slate-700 leading-relaxed">
            Gostou do atendimento e do serviço no seu veículo? Sua opinião ajuda muito nossa equipe!
          </p>

          {/* 5 Estrelas Douradas em Destaque */}
          <div
            className="inline-flex items-center gap-2 rounded-2xl bg-amber-50 border border-amber-200 px-6 py-3 shadow-2xs"
            aria-label="5 estrelas"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className="h-8 w-8 sm:h-9 sm:w-9 fill-amber-400 text-amber-400 drop-shadow-2xs"
              />
            ))}
          </div>

          {/* Moldura Central com QR Code Nítido e Grande */}
          <div className="w-full max-w-[300px] rounded-3xl border-4 border-slate-900 bg-white p-5 shadow-lg flex flex-col items-center justify-center">
            {hasValidUrl ? (
              <img
                src={qrImageSrc}
                alt={`QR Code para avaliar ${companyName} no Google`}
                className="h-60 w-60 sm:h-64 sm:w-64 object-contain"
              />
            ) : (
              <div className="h-60 w-60 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 p-4 text-center">
                <QrCode className="h-12 w-12" />
                <p className="text-xs font-semibold text-slate-500">
                  Informe o link de avaliação do Google acima para gerar o QR Code
                </p>
              </div>
            )}
          </div>

          {/* Instrução Clara abaixo do QR Code */}
          <div className="max-w-md space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1 text-xs font-extrabold text-emerald-800">
              <Camera className="h-3.5 w-3.5 text-emerald-600" />
              <span>Rápido e Fácil</span>
            </div>
            <p className="text-sm sm:text-base font-bold text-slate-800 leading-snug">
              Aponte a câmera do seu celular para o QR Code acima e deixe sua avaliação em 15 segundos!
            </p>
          </div>

          {/* Rodapé Discreto Institucional */}
          <div className="w-full pt-5 mt-2 border-t border-slate-200 flex items-center justify-center">
            <p className="text-[11px] font-semibold tracking-wide text-slate-400">
              Tecnologia por{" "}
              <span className="font-bold text-slate-600">EssMendes Local</span>
            </p>
          </div>
        </div>
      </article>
    </div>
  );

  return createPortal(content, document.body);
}

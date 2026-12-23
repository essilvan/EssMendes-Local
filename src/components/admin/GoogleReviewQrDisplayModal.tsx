"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import { toPng } from "html-to-image";
import {
  Printer,
  Download,
  X,
  Star,
  QrCode,
  Link2,
  AlertCircle,
  Loader2,
  Smartphone,
  Sun,
  Moon,
  Tag,
  Wrench,
  Cog,
  Car,
  Gauge,
  Utensils,
  Pizza,
  Flame,
  Coffee,
  Scissors,
  Sparkles,
  User,
  PawPrint,
  Heart,
  Stethoscope,
  Award,
  type LucideIcon,
} from "lucide-react";
import {
  getReviewCardTheme,
  type ReviewCardIconKey,
} from "@/utils/review-card-theme";

interface GoogleReviewQrDisplayModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyName: string;
  tenantSlug?: string | null;
  tenantNiche?: string | null;
  businessCategory?: string | null;
  logoUrl?: string | null;
  googlePlaceId?: string | null;
  googleReviewUrl?: string | null;
  googleMapsUrl?: string | null;
  primaryColor?: string | null;
}

const ICON_COMPONENTS: Record<ReviewCardIconKey, LucideIcon> = {
  Wrench,
  Cog,
  Car,
  Gauge,
  Utensils,
  Pizza,
  Flame,
  Coffee,
  Scissors,
  Sparkles,
  User,
  PawPrint,
  Heart,
  Stethoscope,
  Award,
  Star,
};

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

function slugifyFilePart(raw: string): string {
  return String(raw || "empresa")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function GoogleReviewQrDisplayModal({
  isOpen,
  onClose,
  companyName,
  tenantSlug,
  tenantNiche,
  businessCategory,
  logoUrl,
  googlePlaceId,
  googleReviewUrl,
  googleMapsUrl,
  primaryColor,
}: GoogleReviewQrDisplayModalProps) {
  const [mounted, setMounted] = useState(false);
  const [targetUrl, setTargetUrl] = useState("");
  const [cardMode, setCardMode] = useState<"dark" | "light">("dark");
  const [subtitleText, setSubtitleText] = useState("");
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [logoLoadError, setLogoLoadError] = useState(false);
  const cardRef = useRef<HTMLElement | null>(null);

  const cardTheme = useMemo(
    () =>
      getReviewCardTheme(
        tenantNiche,
        primaryColor,
        businessCategory,
        companyName
      ),
    [tenantNiche, primaryColor, businessCategory, companyName]
  );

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
    setSubtitleText(cardTheme.defaultSubtitle);
    setLogoLoadError(false);
    document.body.setAttribute("data-printing-qr-display", "true");
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.removeAttribute("data-printing-qr-display");
      window.removeEventListener("keydown", handleKey);
    };
  }, [
    isOpen,
    googlePlaceId,
    googleReviewUrl,
    googleMapsUrl,
    cardTheme.defaultSubtitle,
    onClose,
  ]);

  if (!isOpen || !mounted) return null;

  const cleanUrl = targetUrl.trim();
  const hasValidUrl = /^https?:\/\//i.test(cleanUrl);
  const displayCompanyName = (companyName || "Sua Empresa").trim();
  const displaySubtitle = subtitleText.trim();
  const isDarkMode = cardMode === "dark";

  const cleanLogoUrl = String(logoUrl || "").trim();
  const resolvedLogoSrc = cleanLogoUrl
    ? /^https?:\/\//i.test(cleanLogoUrl)
      ? `/api/image-proxy?url=${encodeURIComponent(cleanLogoUrl)}`
      : cleanLogoUrl
    : "";
  const shouldShowLogo = Boolean(resolvedLogoSrc && !logoLoadError);

  const surfaceBg = isDarkMode ? cardTheme.darkBg : cardTheme.lightBg;
  const primaryTextColor = isDarkMode ? "#FFFFFF" : "#0F172A";
  const secondaryTextColor = isDarkMode ? "#CBD5E1" : "#475569";
  const separatorLineColor = isDarkMode
    ? "rgba(255, 255, 255, 0.16)"
    : "rgba(15, 23, 42, 0.14)";
  const outerBorderColor = isDarkMode
    ? "rgba(255, 255, 255, 0.14)"
    : "rgba(15, 23, 42, 0.14)";

  const [TopLeftIcon, TopRightIcon, BottomLeftIcon, BottomRightIcon] =
    cardTheme.sideIcons.map((k) => ICON_COMPONENTS[k]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPng = async () => {
    if (!hasValidUrl || !cardRef.current || isExportingPng) return;
    setIsExportingPng(true);
    try {
      const exportWidth = 540;
      const exportHeight = 720;
      const dataUrl = await toPng(cardRef.current, {
        width: exportWidth,
        height: exportHeight,
        pixelRatio: 3,
        cacheBust: true,
        skipFonts: true,
        backgroundColor: surfaceBg,
        style: {
          transform: "none",
          margin: "0",
          width: `${exportWidth}px`,
          height: `${exportHeight}px`,
        },
      });
      const link = document.createElement("a");
      const safeSlug = slugifyFilePart(tenantSlug || displayCompanyName);
      link.download = `display-avaliacao-${safeSlug}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error("[GoogleReviewQrDisplayModal] Erro ao exportar PNG:", err);
      alert(
        "Não foi possível gerar o PNG neste navegador. Use o botão 'Imprimir / Salvar PDF' ou tente novamente."
      );
    } finally {
      setIsExportingPng(false);
    }
  };

  const content = (
    <div className="qr-display-portal fixed inset-0 z-[9999] bg-slate-950/80 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex flex-col items-center">
      {/* CSS nativo @media print: imprime apenas o display ocupando a página inteira (A5/A4) */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 8mm;
          }
          body[data-printing-qr-display="true"] {
            background: #ffffff !important;
            overflow: visible !important;
            height: auto !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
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
          .qr-display-sheet,
          .qr-display-sheet * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .qr-display-sheet {
            box-shadow: none !important;
            margin: 0 auto !important;
            width: 100% !important;
            max-width: 185mm !important;
            height: auto !important;
          }
        }
      `}</style>

      {/* Barra de Controles (oculta na impressão) */}
      <div className="qr-display-no-print w-full max-w-[640px] mb-5 rounded-2xl bg-slate-900 border border-slate-700 p-4 text-white shadow-xl space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{
                backgroundColor: `${cardTheme.accentColor}26`,
                color: cardTheme.accentColor,
              }}
            >
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                Display de Balcão 3:4 — Avalie-nos no Google
              </p>
              <p className="text-[11px] text-slate-300">
                Personalizado automaticamente para o nicho da empresa (pronto para acrílico A5/A4).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 py-2 text-xs font-bold text-slate-200 transition cursor-pointer"
          >
            <X className="h-4 w-4" />
            <span>Fechar</span>
          </button>
        </div>

        {/* Estilo (Escuro / Claro) + Subtítulo editável */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <span className="block text-[11px] font-bold text-slate-300">
              Estilo do Display:
            </span>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-800 p-1 border border-slate-700">
              <button
                type="button"
                onClick={() => setCardMode("dark")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                  isDarkMode
                    ? "bg-amber-400 text-slate-950 shadow-xs"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span>Escuro</span>
              </button>
              <button
                type="button"
                onClick={() => setCardMode("light")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer ${
                  !isDarkMode
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span>Claro (Economia)</span>
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
              <Tag className="h-3.5 w-3.5 text-amber-400" />
              <span>Subtítulo / Categoria (Opcional):</span>
            </label>
            <input
              type="text"
              value={subtitleText}
              onChange={(e) => setSubtitleText(e.target.value)}
              placeholder="Ex: OFICINA MECÂNICA, AUTO CENTER, PIZZARIA"
              className="w-full rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs text-white placeholder-slate-400 focus:border-amber-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Link de Avaliação do Google */}
        <div className="space-y-1">
          <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
            <Link2 className="h-3.5 w-3.5 text-amber-400" />
            <span>Link Real de Avaliação do Google (QR Code):</span>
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

      {/* =====================================================================
          DISPLAY VERTICAL 3:4 (540x720 fixo -> PNG 1620x2160 sem corte)
         ===================================================================== */}
      <div className="w-full flex justify-center overflow-x-auto py-1 shrink-0">
      <article
        ref={cardRef}
        className="qr-display-sheet relative shrink-0 font-sans not-italic w-[540px] h-[720px] min-h-[720px] rounded-[28px] shadow-2xl flex flex-col items-center justify-between p-6 gap-3"
        style={{
          backgroundColor: surfaceBg,
          border: `2px solid ${outerBorderColor}`,
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        }}
      >
        {/* Decoração Sutil nas Laterais (4 ícones do nicho em opacity-20 sem atrapalhar o QR) */}
        <TopLeftIcon
          aria-hidden="true"
          strokeWidth={1.4}
          className="pointer-events-none absolute left-4 top-28 h-11 w-11 opacity-20 -rotate-12"
          style={{ color: cardTheme.accentColor }}
        />
        <TopRightIcon
          aria-hidden="true"
          strokeWidth={1.4}
          className="pointer-events-none absolute right-4 top-28 h-11 w-11 opacity-20 rotate-12"
          style={{ color: cardTheme.accentColor }}
        />
        <BottomLeftIcon
          aria-hidden="true"
          strokeWidth={1.4}
          className="pointer-events-none absolute left-4 bottom-24 h-11 w-11 opacity-20 rotate-12"
          style={{ color: cardTheme.accentColor }}
        />
        <BottomRightIcon
          aria-hidden="true"
          strokeWidth={1.4}
          className="pointer-events-none absolute right-4 bottom-24 h-11 w-11 opacity-20 -rotate-12"
          style={{ color: cardTheme.accentColor }}
        />

        {/* 1. TOPO: Logo real do estabelecimento ou fallback limpo com nome + categoria */}
        <header className="relative z-10 w-full flex flex-col items-center text-center gap-1.5">
          {shouldShowLogo ? (
            <div className="rounded-2xl bg-white/95 px-3 py-1.5 shadow-md border border-slate-200/80 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolvedLogoSrc}
                alt={displayCompanyName}
                crossOrigin="anonymous"
                onError={() => setLogoLoadError(true)}
                className="h-20 w-auto max-w-[220px] object-contain rounded-lg"
              />
            </div>
          ) : null}

          <h1
            className={`font-black uppercase tracking-tight leading-tight max-w-[92%] ${
              shouldShowLogo ? "text-xl" : "text-2xl pt-2"
            }`}
            style={{ color: primaryTextColor }}
          >
            {displayCompanyName}
          </h1>

          {!shouldShowLogo && (displaySubtitle || cardTheme.defaultSubtitle) && (
            <p
              className="text-[11px] font-bold uppercase tracking-[0.22em]"
              style={{ color: cardTheme.accentColor }}
            >
              {displaySubtitle || cardTheme.defaultSubtitle}
            </p>
          )}
        </header>

        {/* 2. SEPARADOR: Linha fina horizontal com 5 estrelas douradas */}
        <div
          className="relative z-10 w-full flex items-center justify-center gap-3"
          aria-label="5 estrelas"
        >
          <span
            className="h-px flex-1"
            style={{ backgroundColor: separatorLineColor }}
          />
          <div className="inline-flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className="h-5 w-5 fill-amber-400 text-amber-400"
              />
            ))}
          </div>
          <span
            className="h-px flex-1"
            style={{ backgroundColor: separatorLineColor }}
          />
        </div>

        {/* 3. FAIXA DE DESTAQUE na cor do nicho */}
        <div
          className="relative z-10 w-full rounded-2xl px-5 py-3 text-center shadow-md space-y-0.5"
          style={{
            backgroundColor: cardTheme.accentColor,
            color: cardTheme.accentTextColor,
          }}
        >
          <p className="text-2xl font-black uppercase tracking-wide leading-tight">
            AVALIE-NOS NO GOOGLE
          </p>
          <p
            className="text-sm font-semibold"
            style={{ color: cardTheme.accentSubTextColor }}
          >
            Sua opinião é muito importante para nós
          </p>
        </div>

        {/* 4. CENTRO: QR Code Real (qrcode.react) dentro de moldura branca pura */}
        <div className="relative z-10 flex items-center justify-center">
          <div
            className="bg-white p-3 rounded-2xl border-4 shadow-xl flex items-center justify-center"
            style={{ borderColor: cardTheme.accentColor }}
          >
            {hasValidUrl ? (
              <QRCodeSVG
                value={cleanUrl}
                size={220}
                level="H"
                bgColor="#FFFFFF"
                fgColor="#0F172A"
                includeMargin={false}
              />
            ) : (
              <div className="h-[220px] w-[220px] flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 p-4 text-center">
                <QrCode className="h-10 w-10" />
                <p className="text-[11px] font-semibold text-slate-500">
                  Informe o link do Google acima
                </p>
              </div>
            )}
          </div>
        </div>

        {/* 5. INSTRUÇÃO VISUAL: Smartphone + traço vertical na cor de destaque + texto */}
        <div className="relative z-10 flex items-center justify-center gap-3.5 px-3">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: `${cardTheme.accentColor}20`,
              color: cardTheme.accentColor,
            }}
          >
            <Smartphone className="h-6 w-6" strokeWidth={2} />
          </div>
          <span
            className="h-9 w-1 rounded-full shrink-0"
            style={{ backgroundColor: cardTheme.accentColor }}
          />
          <div className="text-left leading-snug">
            <p
              className="text-sm font-extrabold"
              style={{ color: primaryTextColor }}
            >
              Aponte a câmera do celular para o QR Code
            </p>
            <p
              className="text-sm font-medium"
              style={{ color: secondaryTextColor }}
            >
              e deixe sua avaliação
            </p>
          </div>
        </div>

        {/* 6. RODAPÉ: Faixa arredondada na cor de destaque com "Google Avaliações ★★★★★" */}
        <footer
          className="relative z-10 w-full rounded-2xl px-5 py-2.5 flex items-center justify-center gap-2.5 shadow-sm"
          style={{
            backgroundColor: cardTheme.accentColor,
            color: cardTheme.accentTextColor,
          }}
        >
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-2xs shrink-0">
            <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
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
          </span>
          <span className="text-base font-black tracking-tight">
            Google Avaliações
          </span>
          <span className="text-base leading-none tracking-widest">
            ★★★★★
          </span>
        </footer>
      </article>
      </div>

      {/* Botões de Exportação abaixo do Preview (ocultos na impressão) */}
      <div className="qr-display-no-print w-full max-w-[540px] mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={!hasValidUrl || isExportingPng}
          className="flex-1 min-w-[220px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 px-5 py-3 text-xs sm:text-sm font-extrabold text-slate-950 shadow-lg transition cursor-pointer"
        >
          {isExportingPng ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          <span>
            {isExportingPng
              ? "Gerando PNG..."
              : "Baixar PNG (Alta Resolução)"}
          </span>
        </button>

        <button
          type="button"
          onClick={handlePrint}
          disabled={!hasValidUrl}
          className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-5 py-3 text-xs sm:text-sm font-extrabold text-slate-950 shadow-lg transition cursor-pointer"
        >
          <Printer className="h-4 w-4" />
          <span>Imprimir / Salvar PDF</span>
        </button>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}

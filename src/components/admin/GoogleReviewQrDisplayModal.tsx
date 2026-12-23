"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Printer,
  Download,
  X,
  Star,
  QrCode,
  Link2,
  AlertCircle,
  Loader2,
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

function isLightHexColor(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.58;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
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
  const [isExportingPng, setIsExportingPng] = useState(false);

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
    ? `https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=16&ecc=H&data=${encodeURIComponent(
        cleanUrl
      )}`
    : "";

  const accentColor =
    primaryColor && /^#[0-9a-fA-F]{6}$/.test(primaryColor.trim())
      ? primaryColor.trim()
      : "#f59e0b";
  const accentTextColor = isLightHexColor(accentColor) ? "#0f172a" : "#ffffff";
  const accentSubTextColor = isLightHexColor(accentColor)
    ? "rgba(15, 23, 42, 0.85)"
    : "rgba(255, 255, 255, 0.92)";
  const displayCompanyName = (companyName || "Sua Empresa").trim();

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPng = async () => {
    if (!hasValidUrl || isExportingPng) return;
    setIsExportingPng(true);
    try {
      const W = 1200;
      const H = 1680;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponível");

      // Fundo branco puro
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, W, H);

      // Borda externa sutil estilo acrílico
      drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 48);
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 4;
      ctx.stroke();

      // Faixa fina superior
      ctx.save();
      drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 48);
      ctx.clip();
      ctx.fillStyle = accentColor;
      ctx.fillRect(28, 28, W - 56, 20);

      // 1. TOPO: Logo centralizada (ou monograma) + Nome da empresa
      let cursorY = 120;
      let drewLogo = false;
      if (logoUrl) {
        try {
          const logoImg = await loadImage(logoUrl);
          const boxSize = 152;
          const bx = (W - boxSize) / 2;
          ctx.save();
          drawRoundedRect(ctx, bx, cursorY, boxSize, boxSize, 28);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.strokeStyle = "#e2e8f0";
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.clip();
          const scale = Math.min(boxSize / logoImg.width, boxSize / logoImg.height);
          const dw = logoImg.width * scale;
          const dh = logoImg.height * scale;
          ctx.drawImage(
            logoImg,
            bx + (boxSize - dw) / 2,
            cursorY + (boxSize - dh) / 2,
            dw,
            dh
          );
          ctx.restore();
          cursorY += boxSize + 44;
          drewLogo = true;
        } catch {
          drewLogo = false;
        }
      }

      if (!drewLogo) {
        cursorY += 24;
      }

      ctx.fillStyle = "#0f172a";
      ctx.font = `900 ${drewLogo ? 52 : 62}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(displayCompanyName.slice(0, 34), W / 2, cursorY, W - 160);
      cursorY += 68;

      // 2. SEPARADOR: Linha sutil + 5 estrelas douradas
      const starY = cursorY + 12;
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(120, starY);
      ctx.lineTo(W / 2 - 155, starY);
      ctx.moveTo(W / 2 + 155, starY);
      ctx.lineTo(W - 120, starY);
      ctx.stroke();

      for (let i = 0; i < 5; i++) {
        drawStar(ctx, W / 2 - 112 + i * 56, starY, 22, 9.5, "#f59e0b");
      }
      cursorY = starY + 64;

      // 3. FAIXA DE DESTAQUE com cor primária
      const bannerX = 100;
      const bannerW = W - 200;
      const bannerH = 186;
      drawRoundedRect(ctx, bannerX, cursorY, bannerW, bannerH, 32);
      ctx.fillStyle = accentColor;
      ctx.fill();

      ctx.fillStyle = accentTextColor;
      ctx.font = "900 50px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
      ctx.fillText("AVALIE-NOS NO GOOGLE", W / 2, cursorY + 72);

      ctx.fillStyle = accentSubTextColor;
      ctx.font = "600 28px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
      ctx.fillText("Sua opinião é muito importante para nós", W / 2, cursorY + 132);
      cursorY += bannerH + 64;

      // 4. CENTRO: QR Code grande em fundo branco puro com quiet zone
      const qrBoxSize = 560;
      const qrBoxX = (W - qrBoxSize) / 2;
      drawRoundedRect(ctx, qrBoxX, cursorY, qrBoxSize, qrBoxSize, 36);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 4;
      ctx.stroke();

      const qrImg = await loadImage(qrImageSrc);
      const qrInner = 472;
      ctx.drawImage(
        qrImg,
        qrBoxX + (qrBoxSize - qrInner) / 2,
        cursorY + (qrBoxSize - qrInner) / 2,
        qrInner,
        qrInner
      );
      cursorY += qrBoxSize + 62;

      // 5. INSTRUÇÃO VISUAL (ícone minimalista + texto)
      ctx.fillStyle = "#334155";
      ctx.font = "700 30px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
      ctx.fillText(
        "Aponte a câmera do celular para o QR Code",
        W / 2,
        cursorY
      );
      ctx.fillText("e deixe sua avaliação", W / 2, cursorY + 42);

      // 6. RODAPÉ: Faixa sutil da cor da marca na base + "Google Avaliações ★★★★★"
      const footerH = 128;
      const footerY = H - 28 - footerH;
      ctx.fillStyle = accentColor;
      ctx.globalAlpha = 0.14;
      ctx.fillRect(28, footerY, W - 56, footerH);
      ctx.globalAlpha = 1;

      ctx.fillStyle = "#0f172a";
      ctx.font = "800 34px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
      ctx.fillText("Google Avaliações  ★★★★★", W / 2, footerY + footerH / 2 + 2);

      ctx.restore();

      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      const slugSafe = displayCompanyName
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      link.download = `placa-avaliacao-google-${slugSafe || "empresa"}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error("[GoogleReviewQrDisplayModal] Erro ao gerar PNG:", err);
      alert(
        "Não foi possível gerar o PNG diretamente neste navegador. Use o botão 'Imprimir / Salvar PDF (A5/A4)'."
      );
    } finally {
      setIsExportingPng(false);
    }
  };

  const content = (
    <div className="qr-display-portal fixed inset-0 z-[9999] bg-slate-900/75 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex flex-col items-center">
      {/* CSS nativo @media print: oculta todo o painel e imprime apenas a placa centralizada com cores exatas */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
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
            max-width: 168mm !important;
            background: #ffffff !important;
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
                Display de Balcão — Avaliação no Google
              </p>
              <p className="text-[11px] text-slate-300">
                Formato pronto para display acrílico A5/A4 ou envio em PNG de alta resolução.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={!hasValidUrl || isExportingPng}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-md transition cursor-pointer"
            >
              {isExportingPng ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{isExportingPng ? "Gerando PNG..." : "Baixar Imagem (PNG)"}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!hasValidUrl}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-md transition cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir / Salvar PDF (A5/A4)</span>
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

      {/* Placa / Display Profissional Estilo Acrílico de Balcão */}
      <article
        className="qr-display-sheet font-sans not-italic w-full max-w-[580px] rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden text-slate-900"
        style={{
          WebkitPrintColorAdjust: "exact",
          printColorAdjust: "exact",
        }}
      >
        {/* Filete superior na cor da marca */}
        <div className="h-2.5 w-full" style={{ backgroundColor: accentColor }} />

        <div className="px-7 pt-8 pb-7 sm:px-10 sm:pt-10 sm:pb-8 flex flex-col items-center text-center space-y-6">
          {/* 1. TOPO: Logo centralizada (fallback nome em destaque) + Nome da empresa */}
          <div className="flex flex-col items-center space-y-3">
            {logoUrl ? (
              <div className="h-20 w-20 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm flex items-center justify-center overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt={displayCompanyName}
                  className="h-full w-full object-contain rounded-xl"
                  referrerPolicy="no-referrer"
                />
              </div>
            ) : null}
            <h1
              className={`font-black tracking-tight text-slate-900 leading-tight ${
                logoUrl ? "text-2xl sm:text-3xl" : "text-3xl sm:text-4xl pt-2"
              }`}
            >
              {displayCompanyName}
            </h1>
          </div>

          {/* 2. SEPARADOR: Linha sutil com 5 estrelas douradas */}
          <div
            className="w-full flex items-center justify-center gap-3"
            aria-label="5 estrelas"
          >
            <span className="h-px flex-1 bg-slate-200" />
            <div className="inline-flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className="h-5 w-5 sm:h-6 sm:w-6 fill-amber-400 text-amber-400"
                />
              ))}
            </div>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          {/* 3. FAIXA DE DESTAQUE com cor primária da empresa */}
          <div
            className="w-full rounded-2xl px-6 py-5 shadow-sm space-y-1"
            style={{
              backgroundColor: accentColor,
              color: accentTextColor,
            }}
          >
            <p className="text-xl sm:text-2xl font-black uppercase tracking-wide leading-tight">
              AVALIE-NOS NO GOOGLE
            </p>
            <p
              className="text-xs sm:text-sm font-semibold"
              style={{ color: accentSubTextColor }}
            >
              Sua opinião é muito importante para nós
            </p>
          </div>

          {/* 4. CENTRO: QR Code grande, alto contraste, fundo branco puro e quiet zone */}
          <div className="w-full max-w-[290px] rounded-2xl border border-slate-300 bg-white p-5 shadow-md flex items-center justify-center">
            {hasValidUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={qrImageSrc}
                alt={`QR Code para avaliar ${displayCompanyName} no Google`}
                className="h-56 w-56 sm:h-60 sm:w-60 object-contain bg-white"
              />
            ) : (
              <div className="h-56 w-56 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 p-4 text-center">
                <QrCode className="h-12 w-12" />
                <p className="text-xs font-semibold text-slate-500">
                  Informe o link de avaliação do Google acima para gerar o QR Code
                </p>
              </div>
            )}
          </div>

          {/* 5. INSTRUÇÃO VISUAL: Ícone minimalista de celular apontando para QR Code + texto */}
          <div className="flex items-center justify-center gap-3.5 max-w-md text-left rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <svg
              className="h-10 w-10 shrink-0 text-slate-700"
              viewBox="0 0 48 48"
              fill="none"
              aria-hidden="true"
            >
              {/* Celular minimalista */}
              <rect
                x="6"
                y="8"
                width="18"
                height="32"
                rx="3.5"
                stroke="currentColor"
                strokeWidth="2.4"
              />
              <line
                x1="12"
                y1="35"
                x2="18"
                y2="35"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              {/* Moldura de mira / QR Code */}
              <path
                d="M29 14h4v4M41 14h-4v4M29 30h4v-4M41 30h-4v-4"
                stroke={accentColor}
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect
                x="33"
                y="20"
                width="4"
                height="4"
                rx="0.8"
                fill="currentColor"
              />
            </svg>
            <p className="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
              Aponte a câmera do celular para o QR Code e deixe sua avaliação
            </p>
          </div>
        </div>

        {/* 6. RODAPÉ: Selo limpo "Google Avaliações ★★★★★" sobre faixa sutil da cor da marca */}
        <div
          className="w-full px-6 py-4 flex items-center justify-center gap-2.5 border-t border-slate-200/80"
          style={{
            backgroundColor: `${accentColor}1F`,
          }}
        >
          <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
          <span className="text-sm font-extrabold text-slate-900 tracking-tight">
            Google Avaliações
          </span>
          <span className="inline-flex items-center gap-0.5 text-amber-500 text-sm leading-none">
            ★★★★★
          </span>
        </div>
      </article>
    </div>
  );

  return createPortal(content, document.body);
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { SuperAdminLeadDiagnosticData } from "@/app/api/super-admin/lead-diagnostic/route";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  Search,
  Sparkles,
  Star,
  XCircle,
} from "lucide-react";

type CheckStatus = "ok" | "warning" | "critical";

interface DiagnosticChecklistItem {
  id: string;
  label: string;
  status: CheckStatus;
  valueLabel: string;
  detail: string;
  pitchPoint: string;
  priority: number; // menor = maior urgência de venda
  icon: "globe" | "star" | "camera" | "clock" | "phone" | "sparkles";
}

function sanitizePhoneForWhatsApp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length >= 10 && digits.length <= 11) return `55${digits}`;
  return digits;
}

export function SuperAdminLeadDiagnosticClient() {
  const [query, setQuery] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lead, setLead] = useState<SuperAdminLeadDiagnosticData | null>(null);

  // Checkboxes manuais rápidos para o Super Admin marcar durante a análise
  const [hasRecentPosts, setHasRecentPosts] = useState(false);
  const [repliesToReviews, setRepliesToReviews] = useState(false);
  const [hasQrDisplay, setHasQrDisplay] = useState(false);

  // Telefone e mensagem editável do WhatsApp
  const [targetPhone, setTargetPhone] = useState("");
  const [customMessage, setCustomMessage] = useState("");
  const [messageEditedManually, setMessageEditedManually] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      setError("Informe o nome do estabelecimento + cidade/bairro ou cole o link do Google Maps.");
      return;
    }

    setIsLoading(true);
    setError(null);
    setCopied(false);

    try {
      const res = await fetch("/api/super-admin/lead-diagnostic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: cleanQuery }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json?.data) {
        setError(json?.error || "Não foi possível consultar o perfil no Google Places.");
        setLead(null);
        return;
      }

      const data: SuperAdminLeadDiagnosticData = json.data;
      setLead(data);
      setHasRecentPosts(false);
      setRepliesToReviews(false);
      setHasQrDisplay(false);
      setTargetPhone(data.phone || "");
      setMessageEditedManually(false);
    } catch {
      setError("Erro de conexão ao consultar a Google Places API.");
      setLead(null);
    } finally {
      setIsLoading(false);
    }
  };

  const evaluation = useMemo(() => {
    if (!lead) return null;

    let score = 0;
    const items: DiagnosticChecklistItem[] = [];

    // 1. Site / Vitrine Profissional (25 pts)
    if (lead.websiteStatus === "ok") {
      score += 25;
      items.push({
        id: "website",
        label: "Site / Vitrine Profissional",
        status: "ok",
        valueLabel: "Possui site próprio",
        detail: lead.websiteUri || "Website configurado no perfil.",
        pitchPoint: "Site atual pode ser integrado com catálogo de serviços e botão direto de WhatsApp",
        priority: 9,
        icon: "globe",
      });
    } else if (lead.websiteStatus === "social_only") {
      score += 8;
      items.push({
        id: "website",
        label: "Site / Vitrine Profissional",
        status: "warning",
        valueLabel: "Apenas Rede Social / Linktree",
        detail: `Usa apenas ${lead.websiteUri} — não indexa serviços nem transmite autoridade no Google.`,
        pitchPoint: `criar um site profissional em ${lead.recommendedDomain} (hoje o perfil aponta apenas para rede social)`,
        priority: 2,
        icon: "globe",
      });
    } else {
      items.push({
        id: "website",
        label: "Site / Vitrine Profissional",
        status: "critical",
        valueLabel: "Sem site cadastrado",
        detail: "Crítico — perde cliques, credibilidade e relevância nas buscas locais do Google.",
        pitchPoint: `criar um site profissional em ${lead.recommendedDomain} (hoje a ficha está sem site e perde cliques no Google)`,
        priority: 1,
        icon: "globe",
      });
    }

    // 2. Nota e Quantidade de Avaliações (25 pts)
    const ratingVal = lead.rating ?? 0;
    const reviewsCount = lead.userRatingCount ?? 0;
    const meetsRatingGoal = ratingVal >= 4.5;
    const meetsCountGoal = reviewsCount >= 30;

    if (meetsRatingGoal && meetsCountGoal) {
      score += 25;
      items.push({
        id: "reviews",
        label: "Nota e Avaliações no Google",
        status: "ok",
        valueLabel: `${ratingVal.toFixed(1)} ★ (${reviewsCount} avaliações)`,
        detail: "Acima da meta recomendada para negócios locais (≥ 4.5★ e ≥ 30 avaliações).",
        pitchPoint: "manter o fluxo contínuo de novas avaliações 5★ via OS e QR Code",
        priority: 8,
        icon: "star",
      });
    } else if (ratingVal >= 4.2 && reviewsCount >= 10) {
      score += 14;
      items.push({
        id: "reviews",
        label: "Nota e Avaliações no Google",
        status: "warning",
        valueLabel: `${ratingVal.toFixed(1)} ★ (${reviewsCount} avaliações)`,
        detail: "Meta recomendada: ≥ 4.5★ e ≥ 30 avaliações reais para liderar o mapa local.",
        pitchPoint: `aumentar as avaliações 5★ (hoje ${ratingVal.toFixed(1)}★ com ${reviewsCount} avaliações — meta ideal acima de 30+)`,
        priority: 3,
        icon: "star",
      });
    } else {
      score += reviewsCount > 0 ? 5 : 0;
      items.push({
        id: "reviews",
        label: "Nota e Avaliações no Google",
        status: "critical",
        valueLabel:
          reviewsCount > 0
            ? `${ratingVal.toFixed(1)} ★ (${reviewsCount} avaliações)`
            : "Sem avaliações registradas",
        detail: "Baixa prova social no Google Maps — clientes tendem a escolher concorrentes mais avaliados.",
        pitchPoint: `turbinar as avaliações no Google com Display de QR Code no balcão e envio via OS (hoje com ${reviewsCount} avaliações)`,
        priority: 2,
        icon: "star",
      });
    }

    // 3. Fotos da Oficina / Estabelecimento (15 pts)
    if (lead.photosCount >= 10) {
      score += 15;
      items.push({
        id: "photos",
        label: "Fotos do Estabelecimento",
        status: "ok",
        valueLabel: `${lead.photosCount} fotos encontradas`,
        detail: "Boa galeria inicial. Recomendado manter atualização mensal/semanal para sinalizar atividade ao Google.",
        pitchPoint: "manter atualização frequente de fotos reais de serviços no perfil",
        priority: 10,
        icon: "camera",
      });
    } else if (lead.photosCount >= 4) {
      score += 8;
      items.push({
        id: "photos",
        label: "Fotos do Estabelecimento",
        status: "warning",
        valueLabel: `${lead.photosCount} fotos encontradas`,
        detail: "Quantidade intermediária — oportunidade de atualização mensal/semanal de fotos de serviços e fachada.",
        pitchPoint: `atualizar mensalmente a galeria de fotos reais dos serviços (hoje apenas ${lead.photosCount} fotos na ficha)`,
        priority: 4,
        icon: "camera",
      });
    } else {
      items.push({
        id: "photos",
        label: "Fotos do Estabelecimento",
        status: "critical",
        valueLabel: `${lead.photosCount} foto(s) encontrada(s)`,
        detail: "Pouquíssimas fotos — fichas com galeria completa recebem muito mais ligações e pedidos de rota.",
        pitchPoint: `completar e atualizar as fotos reais da fachada e serviços (atualmente apenas ${lead.photosCount} fotos)`,
        priority: 3,
        icon: "camera",
      });
    }

    // 4. Horário de Funcionamento (10 pts)
    if (lead.hasOpeningHours) {
      score += 10;
      items.push({
        id: "hours",
        label: "Horário de Funcionamento",
        status: "ok",
        valueLabel: "Preenchido corretamente",
        detail: lead.openingHoursText.slice(0, 2).join(" • "),
        pitchPoint: "manter horários e feriados sempre atualizados",
        priority: 11,
        icon: "clock",
      });
    } else {
      items.push({
        id: "hours",
        label: "Horário de Funcionamento",
        status: "critical",
        valueLabel: "Não informado",
        detail: "Sem horário cadastrado, o Google não exibe o selo 'Aberto agora' nas buscas urgentes.",
        pitchPoint: "configurar os horários completos de atendimento para aparecer como 'Aberto agora' no Maps",
        priority: 4,
        icon: "clock",
      });
    }

    // 5. Telefone / WhatsApp (10 pts)
    if (lead.phone) {
      score += 10;
      items.push({
        id: "phone",
        label: "Telefone / WhatsApp",
        status: "ok",
        valueLabel: lead.phone,
        detail: "Telefone válido cadastrado na ficha do Google.",
        pitchPoint: "conectar o número direto ao botão de WhatsApp da vitrine",
        priority: 12,
        icon: "phone",
      });
    } else {
      items.push({
        id: "phone",
        label: "Telefone / WhatsApp",
        status: "critical",
        valueLabel: "Telefone ausente",
        detail: "Sem telefone cadastrado, o cliente não consegue ligar ou chamar no WhatsApp com 1 toque.",
        pitchPoint: "cadastrar telefone/WhatsApp oficial na ficha para gerar contatos diretos",
        priority: 3,
        icon: "phone",
      });
    }

    // 6. Gestão Ativa (Checkboxes Manuais: 15 pts -> 5 pts cada)
    const manualScore =
      (hasRecentPosts ? 5 : 0) +
      (repliesToReviews ? 5 : 0) +
      (hasQrDisplay ? 5 : 0);
    score += manualScore;

    const missingManual: string[] = [];
    if (!hasRecentPosts) missingManual.push("Posts recentes no Google");
    if (!repliesToReviews) missingManual.push("Respostas às avaliações");
    if (!hasQrDisplay) missingManual.push("Display de QR Code no balcão");

    items.push({
      id: "active_management",
      label: "Categoria, Posts & Pós-Venda",
      status:
        missingManual.length === 0
          ? "ok"
          : missingManual.length <= 1
          ? "warning"
          : "critical",
      valueLabel:
        missingManual.length === 0
          ? "Gestão ativa completa"
          : `${missingManual.length} oportunidade(s) aberta(s)`,
      detail: [
        lead.primaryCategory ? `Categoria: ${lead.primaryCategory}.` : null,
        lead.editorialSummary ? `Descrição: ${lead.editorialSummary}` : null,
        missingManual.length > 0
          ? `Falta: ${missingManual.join(", ")}.`
          : "Ficha ativa com posts, respostas e QR Code.",
      ]
        .filter(Boolean)
        .join(" "),
      pitchPoint:
        !hasRecentPosts
          ? "ativar postagens recorrentes no Google e respostas às avaliações para subir no ranking local"
          : !repliesToReviews
          ? "responder todas as avaliações com palavras-chave locais para melhorar o posicionamento"
          : "colocar um Display de QR Code profissional no balcão e lembretes de revisão via OS",
      priority: missingManual.length >= 2 ? 4 : 6,
      icon: "sparkles",
    });

    // Top 3 pontos mais urgentes para a mensagem de vendas
    const topWeakPoints: string[] = [];
    const sortedCandidates = [...items]
      .filter((i) => i.status !== "ok")
      .sort((a, b) => a.priority - b.priority);

    for (const candidate of sortedCandidates) {
      if (topWeakPoints.length < 3) {
        topWeakPoints.push(candidate.pitchPoint);
      }
    }

    if (topWeakPoints.length < 3 && !hasRecentPosts) {
      const point = "publicar postagens mensais no Google para ganhar mais visibilidade na região";
      if (!topWeakPoints.includes(point)) topWeakPoints.push(point);
    }
    if (topWeakPoints.length < 3 && !hasQrDisplay) {
      const point = "instalar um Display de QR Code no balcão + lembretes automáticos de revisão via OS no WhatsApp";
      if (!topWeakPoints.includes(point)) topWeakPoints.push(point);
    }
    if (topWeakPoints.length < 3) {
      topWeakPoints.push("acompanhar visitas, cliques e ranking local com relatório mensal");
    }

    return {
      score: Math.max(0, Math.min(100, score)),
      items,
      top3: topWeakPoints.slice(0, 3),
    };
  }, [lead, hasRecentPosts, repliesToReviews, hasQrDisplay]);

  const generatedMessage = useMemo(() => {
    if (!lead || !evaluation) return "";
    const bullets = evaluation.top3
      .map((pt, idx) => `${idx + 1}. ${pt.charAt(0).toUpperCase()}${pt.slice(1)}`)
      .join("\n");

    const isAuto = lead.recommendedDomain === "oficinatec.com.br";
    const segmentLabel = isAuto ? "oficina" : "empresa";

    return [
      `Olá! Tudo bem? Fiz um diagnóstico rápido da ficha da *${lead.name}* no Google Maps (pontuação atual: *${evaluation.score}/100*) e identifiquei 3 pontos rápidos que podem trazer mais clientes da região direto para o seu WhatsApp:`,
      "",
      bullets,
      "",
      `Na *EssMendes Local*, montamos e gerenciamos tudo isso pra você sem dor de cabeça! No nosso *Plano Profissional (R$ 147/mês)*, sua ${segmentLabel} já conta com:`,
      `✅ Site profissional otimizado em *${lead.recommendedDomain}*`,
      `✅ Gestão do Google com *2 postagens por mês* + respostas às avaliações + atualização mensal de fotos`,
      `✅ *Display de QR Code* para avaliações 5★ + *Histórico de OS com lembretes automáticos de revisão* no WhatsApp`,
      "",
      `Posso te mostrar em 2 minutos como ficaria a vitrine da *${lead.name}* no ar?`,
    ].join("\n");
  }, [lead, evaluation]);

  useEffect(() => {
    if (!messageEditedManually) {
      setCustomMessage(generatedMessage);
    }
  }, [generatedMessage, messageEditedManually]);

  const handleCopyMessage = async () => {
    if (!customMessage) return;
    try {
      await navigator.clipboard.writeText(customMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback silencioso
    }
  };

  const whatsappHref = useMemo(() => {
    const cleanPhone = sanitizePhoneForWhatsApp(targetPhone);
    const encoded = encodeURIComponent(customMessage || "");
    if (cleanPhone) {
      return `https://wa.me/${cleanPhone}?text=${encoded}`;
    }
    return `https://wa.me/?text=${encoded}`;
  }, [targetPhone, customMessage]);

  const renderStatusBadge = (status: CheckStatus) => {
    if (status === "ok") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>OK</span>
        </span>
      );
    }
    if (status === "warning") {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5" />
          <span>Atenção</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
        <XCircle className="h-3.5 w-3.5" />
        <span>Oportunidade</span>
      </span>
    );
  };

  const renderIcon = (icon: DiagnosticChecklistItem["icon"]) => {
    switch (icon) {
      case "globe":
        return <Globe className="h-4 w-4" />;
      case "star":
        return <Star className="h-4 w-4" />;
      case "camera":
        return <Camera className="h-4 w-4" />;
      case "clock":
        return <Clock className="h-4 w-4" />;
      case "phone":
        return <Phone className="h-4 w-4" />;
      default:
        return <Sparkles className="h-4 w-4" />;
    }
  };

  const scoreColorClass =
    !evaluation
      ? "text-slate-900"
      : evaluation.score >= 75
      ? "text-emerald-600"
      : evaluation.score >= 45
      ? "text-amber-600"
      : "text-red-600";

  const scoreBarClass =
    !evaluation
      ? "bg-slate-400"
      : evaluation.score >= 75
      ? "bg-emerald-500"
      : evaluation.score >= 45
      ? "bg-amber-500"
      : "bg-red-500";

  const analysisDateLabel = useMemo(() => {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date());
  }, [lead]);

  const handlePrintPdf = () => {
    if (typeof window !== "undefined") {
      window.print();
    }
  };

  return (
    <div className="space-y-6 print:space-y-4">
      <style>{`
        @page {
          size: A4;
          margin: 12mm;
        }
        @media print {
          html, body {
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* Cabeçalho + Formulário de Busca (oculto na impressão) */}
      <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 sm:p-8 text-white shadow-xl space-y-5 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 px-3 py-1 text-[11px] font-bold text-indigo-200">
              <ClipboardCheck className="h-3.5 w-3.5 text-indigo-300" />
              <span>Ferramenta Comercial · Super Admin</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Diagnóstico de Lead no Google
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Busque qualquer estabelecimento pelo nome + cidade ou link do Google Maps para auditar a ficha em tempo real e gerar uma abordagem personalizada para o WhatsApp.
            </p>
          </div>
        </div>

        <form onSubmit={handleAnalyze} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ex: Auto Mecânica Silva, Taguatinga DF ou cole o link do Google Maps..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900/90 pl-10 pr-4 py-3.5 text-sm text-white placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/25 transition cursor-pointer whitespace-nowrap"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analisando Google...</span>
              </>
            ) : (
              <>
                <ClipboardCheck className="h-4 w-4" />
                <span>Gerar Diagnóstico</span>
              </>
            )}
          </button>
        </form>

        {error && (
          <div className="rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-xs text-red-100 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-300 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Resultado do Diagnóstico */}
      {lead && evaluation && (
        <div
          className="space-y-6 print:space-y-4"
          style={{
            WebkitPrintColorAdjust: "exact",
            printColorAdjust: "exact",
          }}
        >
          {/* Cabeçalho Profissional Exclusivo do PDF */}
          <div className="hidden print:flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3">
            <div className="flex items-center gap-3">
              <img
                src="/images/logo-essmendes.png"
                alt="EssMendes Tecnologia"
                className="h-11 w-auto object-contain rounded-md"
              />
              <div>
                <p className="text-base font-black text-slate-900 leading-tight">
                  Diagnóstico de Presença no Google Maps
                </p>
                <p className="text-[11px] font-semibold text-slate-500">
                  EssMendes Tecnologia · SEO Local &amp; Vitrines Inteligentes
                </p>
              </div>
            </div>

            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Data da análise
              </p>
              <p className="text-xs font-extrabold text-slate-900">
                {analysisDateLabel}
              </p>
            </div>
          </div>

          {/* Card Principal: Resumo + Pontuação 0 a 100 */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6 print:rounded-none print:border-0 print:p-0 print:shadow-none print:space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-slate-100 pb-6 print:flex-row print:items-center print:gap-4 print:pb-4">
              <div className="space-y-2 print:space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {lead.primaryCategory && (
                    <span className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 px-3 py-0.5 text-[11px] font-bold text-indigo-700">
                      {lead.primaryCategory}
                    </span>
                  )}
                  <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-0.5 text-[11px] font-bold text-slate-700">
                    Domínio recomendado: {lead.recommendedDomain}
                  </span>
                </div>

                <h2 className="text-2xl font-black text-slate-900 print:text-xl">
                  {lead.name}
                </h2>

                {lead.formattedAddress && (
                  <p className="text-xs sm:text-sm text-slate-500 flex items-center gap-1.5 print:text-xs">
                    <MapPin className="h-4 w-4 text-red-500 shrink-0" />
                    <span>{lead.formattedAddress}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1 print:hidden">
                  {lead.googleMapsUri && (
                    <a
                      href={lead.googleMapsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:underline"
                    >
                      <span>Abrir ficha no Google Maps</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {lead.websiteUri && (
                    <a
                      href={lead.websiteUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-indigo-600 hover:underline"
                    >
                      <span>Abrir site atual</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>

              {/* Placar de Pontuação 0 a 100 + Botão Gerar PDF / Imprimir */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-3 text-xs font-extrabold text-white shadow-md transition cursor-pointer whitespace-nowrap print:hidden"
                >
                  <Printer className="h-4 w-4" />
                  <span>Gerar PDF / Imprimir</span>
                </button>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 min-w-[220px] space-y-2 print:p-3.5 print:min-w-[190px] print:space-y-1.5 break-inside-avoid">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <span>Presença no Google</span>
                    <span>0–100</span>
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className={`text-4xl font-black print:text-3xl ${scoreColorClass}`}>
                      {evaluation.score}
                    </span>
                    <span className="text-sm font-bold text-slate-400">/ 100</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${scoreBarClass}`}
                      style={{ width: `${evaluation.score}%` }}
                    />
                  </div>
                  <p className="text-[11px] font-semibold text-slate-500">
                    {evaluation.score >= 75
                      ? "Boa base — foco em escala e pós-venda."
                      : evaluation.score >= 45
                      ? "Potencial alto de venda e otimização."
                      : "Alta urgência — perdendo clientes no Google."}
                  </p>
                </div>
              </div>
            </div>

            {/* Checklist Objetivo de 6 Critérios */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 print:grid-cols-2 print:gap-3">
              {evaluation.items.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-4 space-y-2.5 break-inside-avoid print:p-3 print:space-y-1.5 ${
                    item.status === "ok"
                      ? "border-emerald-200/80 bg-emerald-50/30"
                      : item.status === "warning"
                      ? "border-amber-200/90 bg-amber-50/40"
                      : "border-red-200/90 bg-red-50/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                          item.status === "ok"
                            ? "bg-emerald-100 text-emerald-700"
                            : item.status === "warning"
                            ? "bg-amber-100 text-amber-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {renderIcon(item.icon)}
                      </span>
                      <span>{item.label}</span>
                    </div>
                    {renderStatusBadge(item.status)}
                  </div>

                  <p className="text-sm font-extrabold text-slate-900 print:text-xs">
                    {item.valueLabel}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed break-words print:text-[11px] print:leading-snug">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>

            {/* Checkboxes Manuais Rápidos (oculto na impressão) */}
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 sm:p-5 space-y-3 print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                  Verificação Manual Rápida (atualiza a pontuação e a mensagem em tempo real)
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer hover:border-indigo-300 transition">
                  <input
                    type="checkbox"
                    checked={hasRecentPosts}
                    onChange={(e) => {
                      setHasRecentPosts(e.target.checked);
                      setMessageEditedManually(false);
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Tem Posts recentes no Google</span>
                </label>

                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer hover:border-indigo-300 transition">
                  <input
                    type="checkbox"
                    checked={repliesToReviews}
                    onChange={(e) => {
                      setRepliesToReviews(e.target.checked);
                      setMessageEditedManually(false);
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Responde às avaliações</span>
                </label>

                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 cursor-pointer hover:border-indigo-300 transition">
                  <input
                    type="checkbox"
                    checked={hasQrDisplay}
                    onChange={(e) => {
                      setHasQrDisplay(e.target.checked);
                      setMessageEditedManually(false);
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Possui Display de QR Code</span>
                </label>
              </div>
            </div>
          </div>

          {/* Rodapé de Conversão Exclusivo do PDF */}
          <div className="hidden print:block break-inside-avoid rounded-2xl border border-slate-800 bg-[#0F172A] text-white p-4 space-y-2">
            <p className="text-sm font-extrabold text-white">
              Quer colocar sua empresa no topo do Google e atrair mais clientes no WhatsApp?
            </p>
            <p className="text-xs font-bold text-[#60A5FA]">
              EssMendes Tecnologia · (61) 99968-5292 · app.essmendes.com.br
            </p>
            <p className="text-[11px] text-slate-300">
              Casos reais no DF: <strong>Matrix Auto Centro</strong> (oficinatec.com.br) e{" "}
              <strong>Novoh de Novo Embreagens e Direção</strong> (oficinatec.com.br).
            </p>
          </div>

          {/* Gerador de Mensagem Pronta para o WhatsApp (oculto na impressão) */}
          <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5 print:hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                  <MessageCircle className="h-5 w-5 text-emerald-600" />
                  <span>Mensagem Pronta para Abordagem no WhatsApp</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Gerada automaticamente com os 3 principais pontos de melhoria e ancorada no Plano Profissional (R$ 147/mês).
                </p>
              </div>

              <div className="flex items-center gap-2">
                <label
                  htmlFor="lead-whatsapp-phone"
                  className="text-xs font-bold text-slate-600 whitespace-nowrap"
                >
                  WhatsApp do Lead:
                </label>
                <input
                  id="lead-whatsapp-phone"
                  type="text"
                  value={targetPhone}
                  onChange={(e) => setTargetPhone(e.target.value)}
                  placeholder="(61) 99999-9999"
                  className="w-44 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <textarea
              rows={11}
              value={customMessage}
              onChange={(e) => {
                setCustomMessage(e.target.value);
                setMessageEditedManually(true);
              }}
              className="w-full rounded-2xl border border-slate-300 bg-slate-50/70 p-4 text-xs sm:text-sm text-slate-800 leading-relaxed focus:border-indigo-500 focus:bg-white focus:outline-none"
            />

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              {messageEditedManually ? (
                <button
                  type="button"
                  onClick={() => {
                    setMessageEditedManually(false);
                    setCustomMessage(generatedMessage);
                  }}
                  className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                >
                  Restaurar mensagem automática
                </button>
              ) : (
                <span className="text-[11px] text-slate-400">
                  Você pode editar o texto livremente antes de copiar ou enviar.
                </span>
              )}

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-5 py-3 text-xs font-extrabold text-slate-800 shadow-2xs transition cursor-pointer flex-1 sm:flex-none"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      <span className="text-emerald-700">Mensagem Copiada!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-slate-600" />
                      <span>Copiar Mensagem</span>
                    </>
                  )}
                </button>

                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-6 py-3 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 transition flex-1 sm:flex-none"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Abrir no WhatsApp</span>
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

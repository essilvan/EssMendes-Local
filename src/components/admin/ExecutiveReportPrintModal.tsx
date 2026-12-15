"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Printer,
  X,
  Star,
  Eye,
  MessageCircle,
  MapPin,
  Trophy,
  TrendingUp,
  CheckCircle2,
  Mail,
  Phone,
} from "lucide-react";
import type { StoreEventsSummary } from "@/services/store-events.service";
import type {
  GoogleRankingRecord,
  RankingCompetitor,
  RegionalDemandReport,
} from "@/app/api/check-ranking/route";

interface ExecutiveReportPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeName: string;
  defaultKeyword: string;
  summary: StoreEventsSummary;
  ranking: GoogleRankingRecord | null;
  demandReport?: RegionalDemandReport | null;
  previousPosition: number | null;
  hasPreviousMeasurement: boolean;
}

const RANGE_LABELS: Record<string, string> = {
  "7d": "Últimos 7 dias",
  "30d": "Últimos 30 dias",
  all: "Período Total",
};

export function ExecutiveReportPrintModal({
  isOpen,
  onClose,
  storeName,
  defaultKeyword,
  summary,
  ranking,
  demandReport = null,
  previousPosition,
  hasPreviousMeasurement,
}: ExecutiveReportPrintModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    document.body.setAttribute("data-printing-report", "true");
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.removeAttribute("data-printing-report");
      window.removeEventListener("keydown", handleKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !mounted) return null;

  const emittedAt = new Date().toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const monitoredKeyword = ranking?.keyword || defaultKeyword;
  const competitors: RankingCompetitor[] = Array.isArray(
    ranking?.top_competitors
  )
    ? ranking.top_competitors
    : [];

  const getEvolutionSummary = () => {
    if (!ranking) {
      return "Execute uma verificação no Rastreador de Posição Local para incluir a tabela completa de posicionamento no Google.";
    }
    if (ranking.position === null) {
      return `A empresa ainda não aparece no Top 20 para "${monitoredKeyword}". Recomendamos reforçar o envio de avaliações Google, atualização semanal de posts SEO e fotos reais da fachada/serviços.`;
    }
    if (hasPreviousMeasurement && previousPosition !== null) {
      const diff = previousPosition - ranking.position;
      if (diff > 0) {
        return `Evolução positiva: ${storeName} subiu ${diff} ${
          diff === 1 ? "posição" : "posições"
        } e hoje ocupa o #${ranking.position}º lugar para "${monitoredKeyword}".`;
      }
      if (diff < 0) {
        return `Oscilação monitorada: ${storeName} está em #${ranking.position}º lugar para "${monitoredKeyword}" (anterior: #${previousPosition}º). Recomendamos nova rodada de avaliações Google e posts locais.`;
      }
      return `Estabilidade mantida no #${ranking.position}º lugar para "${monitoredKeyword}". Continue coletando avaliações recentes para disputar o topo do Google Maps.`;
    }
    if (ranking.position <= 3) {
      return `Excelente posicionamento! ${storeName} já está no Top 3 (#${ranking.position}º lugar) para "${monitoredKeyword}", capturando alta demanda orgânica na região.`;
    }
    return `${storeName} aparece na posição #${ranking.position}º para "${monitoredKeyword}". O plano de ação contínuo foca em ultrapassar os concorrentes listados acima até alcançar o Top 3.`;
  };

  const handlePrint = () => {
    window.print();
  };

  const content = (
    <div className="executive-print-portal fixed inset-0 z-[9999] bg-slate-900/75 backdrop-blur-xs overflow-y-auto p-4 sm:p-6 flex flex-col items-center">
      {/* Regras nativas @media print — zero bibliotecas externas */}
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }
          body[data-printing-report="true"] {
            background: #ffffff !important;
            overflow: visible !important;
            height: auto !important;
          }
          body[data-printing-report="true"] > *:not(.executive-print-portal) {
            display: none !important;
          }
          .executive-print-portal {
            position: static !important;
            inset: auto !important;
            background: #ffffff !important;
            padding: 0 !important;
            overflow: visible !important;
            display: block !important;
          }
          .executive-print-no-print {
            display: none !important;
          }
          .executive-print-sheet {
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            max-width: none !important;
            width: 100% !important;
            padding: 0 !important;
            margin: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .executive-print-break-inside-avoid {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Barra superior de pré-visualização (oculta na impressão) */}
      <div className="executive-print-no-print w-full max-w-[820px] mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 border border-slate-700 px-4 py-3 text-white shadow-xl">
        <div>
          <p className="text-xs font-extrabold tracking-wide uppercase text-emerald-400">
            Pré-visualização do Relatório Executivo (A4)
          </p>
          <p className="text-[11px] text-slate-300">
            Clique em &ldquo;Imprimir / Salvar em PDF&rdquo; e selecione &ldquo;Salvar como PDF&rdquo; no navegador.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-md transition cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            <span>Imprimir / Salvar em PDF</span>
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

      {/* Folha A4 do Relatório Executivo */}
      <article className="executive-print-sheet w-full max-w-[820px] rounded-2xl border border-slate-200 bg-white p-7 sm:p-10 shadow-2xl text-slate-900 space-y-7">
        {/* CABEÇALHO EXECUTIVO */}
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-white">
              <span>EssMendes Tecnologia Local</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              Relatório Executivo de Presença &amp; Conversão Local
            </h1>
            <p className="text-sm font-bold text-teal-800">{storeName}</p>
          </div>

          <div className="text-left sm:text-right text-xs text-slate-600 space-y-1 shrink-0">
            <p>
              <strong className="text-slate-900">Emissão:</strong> {emittedAt}
            </p>
            <p>
              <strong className="text-slate-900">Período:</strong>{" "}
              {RANGE_LABELS[summary.range] || "Últimos 30 dias"}
            </p>
            <p>
              <strong className="text-slate-900">Palavra-chave:</strong>{" "}
              {monitoredKeyword}
            </p>
          </div>
        </header>

        {/* SEÇÃO 1 — DESEMPENHO & MOVIMENTAÇÕES */}
        <section className="space-y-4 executive-print-break-inside-avoid">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900">
              1. Desempenho &amp; Movimentações da Vitrine
            </h2>
            <span className="text-[11px] font-bold text-slate-500">
              {RANGE_LABELS[summary.range] || "Últimos 30 dias"}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-slate-600 text-[11px] font-bold uppercase">
                <span>Visualizações</span>
                <Eye className="h-4 w-4 text-teal-700" />
              </div>
              <p className="mt-1.5 text-2xl font-black text-slate-900">
                {summary.page_views}
              </p>
              <p className="text-[10px] text-slate-500">
                Visitas únicas na vitrine
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <div className="flex items-center justify-between text-emerald-800 text-[11px] font-bold uppercase">
                <span>Cliques WhatsApp</span>
                <MessageCircle className="h-4 w-4 text-emerald-700" />
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                <p className="text-2xl font-black text-emerald-950">
                  {summary.whatsapp_clicks}
                </p>
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                  {summary.conversion_rate}% conv.
                </span>
              </div>
              <p className="text-[10px] text-emerald-800">
                Pedidos de orçamento iniciados
              </p>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
              <div className="flex items-center justify-between text-blue-800 text-[11px] font-bold uppercase">
                <span>Cliques Rota / Mapa</span>
                <MapPin className="h-4 w-4 text-blue-700" />
              </div>
              <p className="mt-1.5 text-2xl font-black text-blue-950">
                {summary.map_clicks}
              </p>
              <p className="text-[10px] text-blue-800">
                Google Maps, Waze e endereço
              </p>
            </div>
          </div>

          {/* Ranking de serviços mais clicados no WhatsApp */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-600" />
              <span>Serviços mais clicados no WhatsApp</span>
            </h3>

            {summary.top_whatsapp_services.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhum clique registrado no WhatsApp neste período.
              </p>
            ) : (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-[10px] font-bold uppercase text-slate-500">
                    <th className="py-1.5 pr-3 w-10">#</th>
                    <th className="py-1.5 pr-3">Serviço / Origem do Clique</th>
                    <th className="py-1.5 text-right w-24">Cliques</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.top_whatsapp_services.map((item, idx) => (
                    <tr key={`${item.label}-${idx}`}>
                      <td className="py-1.5 pr-3 font-bold text-slate-500">
                        {idx + 1}º
                      </td>
                      <td className="py-1.5 pr-3 font-semibold text-slate-800">
                        {item.label}
                      </td>
                      <td className="py-1.5 text-right font-extrabold text-emerald-700">
                        {item.clicks}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* SEÇÃO 2 — POSICIONAMENTO NO GOOGLE */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-amber-500" />
              <span>2. Posicionamento Local no Google</span>
            </h2>
            {ranking && (
              <span className="rounded-full bg-slate-900 px-3 py-0.5 text-[11px] font-extrabold text-white">
                {ranking.position !== null
                  ? `Posição Atual: #${ranking.position}º lugar`
                  : "Fora do Top 20"}
              </span>
            )}
          </div>

          {/* Inteligência de Demanda & Volume de Busca Regional (apresentação comercial) */}
          {demandReport && (() => {
            const pdfOutsideTop3 =
              !ranking || ranking.position === null || ranking.position > 3;
            const pdfScore = Number.isFinite(demandReport.demandScore)
              ? Math.max(0, Math.min(100, demandReport.demandScore))
              : 55;
            const pdfDemandLabel =
              demandReport.demandLabel ||
              (demandReport.demandLevel === "Alta"
                ? "Alta Procura"
                : demandReport.demandLevel === "Média"
                ? "Procura Moderada"
                : "Nicho Específico");
            const pdfMissed =
              demandReport.missedOpportunitiesMonthly ||
              demandReport.top3TrafficShare;

            return (
              <div className="executive-print-break-inside-avoid rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-black uppercase tracking-wider text-indigo-950">
                    Inteligência de Demanda &amp; Volume de Busca — &ldquo;{monitoredKeyword}&rdquo;
                  </p>
                  <span className="rounded-full bg-indigo-100 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                    Estimativa Regional • Força {pdfScore}/100
                  </span>
                </div>

                {demandReport.ambiguityWarning && (
                  <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900">
                    ⚠ {demandReport.ambiguityWarning}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      Volume Estimado / Mês
                    </p>
                    <p className="text-sm font-black text-slate-900">
                      {demandReport.estimatedMonthlySearches}
                    </p>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-600"
                        style={{ width: `${pdfScore}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3">
                    <p className="text-[10px] font-bold uppercase text-slate-500">
                      Intenção &amp; Procura
                    </p>
                    <p className="mt-1 text-xs font-extrabold text-slate-900">
                      {pdfDemandLabel}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {demandReport.buyerIntent}
                    </p>
                  </div>

                  <div
                    className={`rounded-lg border p-3 ${
                      pdfOutsideTop3
                        ? "border-amber-300 bg-amber-50/90"
                        : "border-emerald-200 bg-emerald-50/80"
                    }`}
                  >
                    <p
                      className={`text-[10px] font-bold uppercase ${
                        pdfOutsideTop3 ? "text-amber-900" : "text-emerald-800"
                      }`}
                    >
                      Impacto Comercial
                    </p>
                    <p
                      className={`mt-1 text-xs font-black ${
                        pdfOutsideTop3 ? "text-amber-950" : "text-emerald-950"
                      }`}
                    >
                      {pdfMissed}
                    </p>
                  </div>
                </div>

                {demandReport.relatedKeywords &&
                  demandReport.relatedKeywords.length > 0 && (
                    <p className="text-[11px] text-slate-700">
                      <strong className="text-slate-900">
                        Buscas relacionadas na região:
                      </strong>{" "}
                      {demandReport.relatedKeywords.join(" • ")}
                    </p>
                  )}
              </div>
            );
          })()}

          {competitors.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
              Nenhuma consulta de ranking realizada ainda para esta loja. Clique em{" "}
              <strong>Verificar Posição Agora</strong> no painel para preencher a tabela completa do Google.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-left text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                    <th className="py-2.5 px-3 w-16">Posição</th>
                    <th className="py-2.5 px-3">Estabelecimento</th>
                    <th className="py-2.5 px-3 text-center w-24">Nota ★</th>
                    <th className="py-2.5 px-3 text-right w-32">Avaliações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {competitors.map((comp) => {
                    const isClient = Boolean(
                      comp.is_client ?? comp.is_current_store
                    );
                    const totalReviews =
                      comp.user_ratings_total ?? comp.reviews_count ?? 0;

                    return (
                      <tr
                        key={`${comp.position}-${comp.name}`}
                        className={
                          isClient
                            ? "bg-emerald-50 font-bold text-emerald-950"
                            : "bg-white text-slate-800"
                        }
                      >
                        <td className="py-2 px-3 font-black">
                          <span
                            className={`inline-flex h-6 min-w-7 items-center justify-center rounded-md px-1.5 text-[11px] ${
                              isClient
                                ? "bg-emerald-600 text-white"
                                : comp.position <= 3
                                ? "bg-amber-100 text-amber-900"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            #{comp.position}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-2">
                            <span className="font-bold">{comp.name}</span>
                            {isClient && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-extrabold text-white">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                <span>Empresa Monitorada</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-center font-extrabold">
                          <span className="inline-flex items-center gap-1">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                            <span>
                              {comp.rating !== null
                                ? comp.rating.toFixed(1)
                                : "--"}
                            </span>
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-slate-600">
                          {totalReviews} avaliações
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* RODAPÉ INSTITUCIONAL & RESUMO DE EVOLUÇÃO */}
        <footer className="executive-print-break-inside-avoid rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
          <div className="space-y-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
              Resumo Executivo &amp; Evolução Mensal
            </p>
            <p className="text-xs text-slate-700 leading-relaxed">
              {getEvolutionSummary()}
            </p>
          </div>

          <div className="border-t border-slate-200 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="font-extrabold text-slate-900">
              EssMendes Tecnologia Local
            </span>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-semibold">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5 text-teal-700" />
                <span>essmendestecnologia@gmail.com</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Phone className="h-3.5 w-3.5 text-emerald-700" />
                <span>WhatsApp (61) 99968-5292</span>
              </span>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );

  return createPortal(content, document.body);
}

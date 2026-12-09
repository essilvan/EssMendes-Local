"use client";

import React, { useCallback, useEffect, useState } from "react";
import { hasOpenAdminModal } from "@/hooks/useUnreadVehicleQuotesCount";
import {
  Eye,
  MessageCircle,
  MapPin,
  BarChart3,
  Loader2,
  AlertCircle,
  TrendingUp,
} from "lucide-react";
import type {
  StoreEventsRange,
  StoreEventsSummary,
} from "@/services/store-events.service";

interface StoreMetricsMovementsCardProps {
  storeId: string;
  initialSummary: StoreEventsSummary;
  onSummaryChange?: (summary: StoreEventsSummary) => void;
}

const RANGE_OPTIONS: Array<{ id: StoreEventsRange; label: string }> = [
  { id: "7d", label: "Últimos 7 dias" },
  { id: "30d", label: "Últimos 30 dias" },
  { id: "all", label: "Total" },
];

export function StoreMetricsMovementsCard({
  storeId,
  initialSummary,
  onSummaryChange,
}: StoreMetricsMovementsCardProps) {
  const [range, setRange] = useState<StoreEventsRange>(initialSummary.range);
  const [summary, setSummary] = useState<StoreEventsSummary>(initialSummary);
  const [isLoading, setIsLoading] = useState(false);

  const refreshSilently = useCallback(
    async (targetRange: StoreEventsRange) => {
      if (document.visibilityState !== "visible" || hasOpenAdminModal()) return;
      try {
        const res = await fetch(
          `/api/admin/store-events?store_id=${encodeURIComponent(
            storeId
          )}&range=${encodeURIComponent(targetRange)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const data = (await res.json()) as StoreEventsSummary;
          setSummary(data);
          onSummaryChange?.(data);
        }
      } catch {}
    },
    [storeId, onSummaryChange]
  );

  // Polling silencioso a cada 30s + atualização ao voltar para a aba (visibilitychange / focus)
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void refreshSilently(range);
    }, 30000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshSilently(range);
      }
    };
    const handleFocus = () => {
      void refreshSilently(range);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, [range, refreshSilently]);

  const handleRangeChange = async (nextRange: StoreEventsRange) => {
    if (nextRange === range && !isLoading) return;
    setRange(nextRange);
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/admin/store-events?store_id=${encodeURIComponent(
          storeId
        )}&range=${encodeURIComponent(nextRange)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = (await res.json()) as StoreEventsSummary;
        setSummary(data);
        onSummaryChange?.(data);
      }
    } catch (err) {
      console.warn("[StoreMetricsMovementsCard] Erro ao filtrar período:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const maxServiceClicks =
    summary.top_whatsapp_services.length > 0
      ? Math.max(...summary.top_whatsapp_services.map((s) => s.clicks), 1)
      : 1;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
      {/* Cabeçalho + Filtro Rápido */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
            <BarChart3 className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Desempenho &amp; Movimentações
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Atualizado em tempo real • a cada 30s</span>
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Visualizações da vitrine, cliques para orçamento no WhatsApp e rotas no mapa.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1 self-start sm:self-auto">
          {RANGE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleRangeChange(opt.id)}
              disabled={isLoading}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                range === opt.id
                  ? "bg-white text-slate-900 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {opt.label}
            </button>
          ))}
          {isLoading && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500 mx-1.5" />
          )}
        </div>
      </div>

      {summary.table_missing && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Execute a migração SQL{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
              20261203004000_create_store_events.sql
            </code>{" "}
            no Supabase para começar a registrar as movimentações da vitrine.
          </span>
        </div>
      )}

      {/* 3 Cards Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* Card 1: Visualizações na Vitrine */}
        <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Visualizações na Vitrine
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
              <Eye className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-slate-900">
            {summary.page_views}
          </p>
          <p className="text-[11px] text-slate-500 font-medium">
            Sessões únicas contabilizadas
          </p>
        </div>

        {/* Card 2: Cliques no WhatsApp + Taxa de Conversão */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-emerald-800">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Cliques p/ Orçamento (WhatsApp)
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <MessageCircle className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <p className="text-2xl sm:text-3xl font-black text-emerald-950">
              {summary.whatsapp_clicks}
            </p>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
              <TrendingUp className="h-3 w-3" />
              <span>{summary.conversion_rate}% conversão</span>
            </span>
          </div>
          <p className="text-[11px] text-emerald-700 font-medium">
            Visitantes que chamaram no WhatsApp
          </p>
        </div>

        {/* Card 3: Cliques em Rota / Mapa */}
        <div className="rounded-2xl border border-blue-200/80 bg-blue-50/50 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-blue-800">
            <span className="text-[11px] font-bold uppercase tracking-wider">
              Cliques em Rota / Mapa
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
              <MapPin className="h-4 w-4" />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-blue-950">
            {summary.map_clicks}
          </p>
          <p className="text-[11px] text-blue-700 font-medium">
            Google Maps, Waze ou endereço
          </p>
        </div>
      </div>

      {/* Mini-ranking: Serviços mais clicados no WhatsApp */}
      <div className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Serviços mais clicados no WhatsApp
          </h3>
          <span className="text-[11px] font-semibold text-slate-500">
            {summary.top_whatsapp_services.length} origem(ns)
          </span>
        </div>

        {summary.top_whatsapp_services.length === 0 ? (
          <p className="text-xs text-slate-500">
            Ainda não há cliques registrados no WhatsApp para o período selecionado.
          </p>
        ) : (
          <div className="space-y-2.5">
            {summary.top_whatsapp_services.map((item, idx) => {
              const pct = Math.max(
                8,
                Math.round((item.clicks / maxServiceClicks) * 100)
              );
              return (
                <div key={`${item.label}-${idx}`} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-800 truncate">
                      {idx + 1}. {item.label}
                    </span>
                    <span className="font-extrabold text-emerald-700 shrink-0">
                      {item.clicks} {item.clicks === 1 ? "clique" : "cliques"}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

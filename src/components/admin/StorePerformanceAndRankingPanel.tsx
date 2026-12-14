"use client";

import React, { useState } from "react";
import { FileText } from "lucide-react";
import { StoreMetricsMovementsCard } from "@/components/admin/StoreMetricsMovementsCard";
import { GoogleRankingTrackerCard } from "@/components/admin/GoogleRankingTrackerCard";
import { ExecutiveReportPrintModal } from "@/components/admin/ExecutiveReportPrintModal";
import type { StoreEventsSummary } from "@/services/store-events.service";
import type {
  GoogleRankingRecord,
  RegionalDemandReport,
} from "@/app/api/check-ranking/route";

interface StorePerformanceAndRankingPanelProps {
  storeId: string;
  storeName: string;
  googlePlaceId?: string | null;
  defaultKeyword: string;
  initialSummary: StoreEventsSummary;
  initialRankings: GoogleRankingRecord[];
  rankingsTableMissing?: boolean;
}

export function StorePerformanceAndRankingPanel({
  storeId,
  storeName,
  googlePlaceId,
  defaultKeyword,
  initialSummary,
  initialRankings,
  rankingsTableMissing = false,
}: StorePerformanceAndRankingPanelProps) {
  const [liveSummary, setLiveSummary] =
    useState<StoreEventsSummary>(initialSummary);
  const [liveRanking, setLiveRanking] = useState<GoogleRankingRecord | null>(
    initialRankings[0] || null
  );
  const [livePrevPosition, setLivePrevPosition] = useState<number | null>(
    initialRankings[1]?.position ?? null
  );
  const [liveHasPrev, setLiveHasPrev] = useState<boolean>(
    initialRankings.length >= 2
  );
  const [liveDemandReport, setLiveDemandReport] =
    useState<RegionalDemandReport | null>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);

  return (
    <div className="space-y-4">
      {/* Barra superior da seção de Métricas & Ranking com botão "Gerar Relatório PDF" */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-900 via-slate-800 to-teal-950 px-5 py-4 text-white shadow-sm">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
            Inteligência Comercial &amp; SEO Local
          </p>
          <h2 className="text-sm sm:text-base font-extrabold text-white">
            Métricas da Vitrine &amp; Posicionamento no Google
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setIsReportOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md shadow-emerald-500/20 transition active:scale-95 cursor-pointer shrink-0"
        >
          <FileText className="h-4 w-4" />
          <span>Gerar Relatório PDF</span>
        </button>
      </div>

      {/* Bloco 1: Desempenho & Movimentações (store_events) */}
      <StoreMetricsMovementsCard
        storeId={storeId}
        initialSummary={initialSummary}
        onSummaryChange={setLiveSummary}
      />

      {/* Bloco 2: Ranking Local no Google (#1 até a loja do cliente) */}
      <GoogleRankingTrackerCard
        storeId={storeId}
        storeName={storeName}
        googlePlaceId={googlePlaceId}
        defaultKeyword={defaultKeyword}
        initialRankings={initialRankings}
        tableMissingError={rankingsTableMissing}
        onRankingChange={(latest, prevPos, hasPrev, demandReport) => {
          setLiveRanking(latest);
          setLivePrevPosition(prevPos);
          setLiveHasPrev(hasPrev);
          if (demandReport !== undefined) {
            setLiveDemandReport(demandReport);
          }
        }}
      />

      {/* Modal de Pré-visualização e Impressão Nativa (@media print) */}
      <ExecutiveReportPrintModal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        storeName={storeName}
        defaultKeyword={defaultKeyword}
        summary={liveSummary}
        ranking={liveRanking}
        demandReport={liveDemandReport}
        previousPosition={livePrevPosition}
        hasPreviousMeasurement={liveHasPrev}
      />
    </div>
  );
}

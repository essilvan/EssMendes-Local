"use client";

import React, { useState } from "react";
import {
  MapPin,
  Search,
  Trophy,
  TrendingUp,
  TrendingDown,
  Minus,
  Star,
  Loader2,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Clock,
  CheckCircle2,
  BarChart3,
  Flame,
  Target,
  Sparkles,
} from "lucide-react";
import type {
  GoogleRankingRecord,
  RankingCompetitor,
  RegionalDemandReport,
} from "@/app/api/check-ranking/route";

interface GoogleRankingTrackerCardProps {
  storeId: string;
  storeName: string;
  googlePlaceId?: string | null;
  defaultKeyword: string;
  initialRankings: GoogleRankingRecord[];
  tableMissingError?: boolean;
  onRankingChange?: (
    latest: GoogleRankingRecord | null,
    previousPosition: number | null,
    hasPrevious: boolean,
    demandReport?: RegionalDemandReport | null
  ) => void;
}

function formatCheckedAt(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function GoogleRankingTrackerCard({
  storeId,
  storeName,
  googlePlaceId,
  defaultKeyword,
  initialRankings,
  tableMissingError = false,
  onRankingChange,
}: GoogleRankingTrackerCardProps) {
  const [latestRanking, setLatestRanking] = useState<GoogleRankingRecord | null>(
    initialRankings[0] || null
  );
  const [previousPosition, setPreviousPosition] = useState<number | null>(
    initialRankings[1]?.position ?? null
  );
  const [hasPreviousMeasurement, setHasPreviousMeasurement] = useState<boolean>(
    initialRankings.length >= 2
  );
  const [keyword, setKeyword] = useState<string>(
    initialRankings[0]?.keyword || defaultKeyword
  );
  const [demandReport, setDemandReport] = useState<RegionalDemandReport | null>(
    null
  );

  const [isChecking, setIsChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(
    tableMissingError
      ? "Execute a migração SQL 'google_rankings' no Supabase para salvar o histórico entre consultas."
      : null
  );

  const handleCheckRanking = async (
    e?: React.FormEvent,
    overrideKeyword?: string
  ) => {
    if (e) e.preventDefault();
    const cleanKeyword = (overrideKeyword ?? keyword).trim();
    if (overrideKeyword !== undefined) {
      setKeyword(overrideKeyword);
    }
    if (cleanKeyword.length < 3) {
      setErrorMsg("Digite uma palavra-chave com pelo menos 3 caracteres.");
      return;
    }

    setErrorMsg(null);
    setWarningMsg(null);
    setIsChecking(true);

    try {
      const res = await fetch("/api/check-ranking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: storeId,
          keyword: cleanKeyword,
          google_place_id: googlePlaceId || undefined,
          store_name: storeName,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !data?.ranking) {
        setErrorMsg(
          data?.error || "Não foi possível consultar a posição no Google."
        );
        return;
      }

      let nextPrevPos = previousPosition;
      let nextHasPrev = hasPreviousMeasurement;
      if (latestRanking) {
        nextPrevPos = latestRanking.position;
        nextHasPrev = true;
        setPreviousPosition(nextPrevPos);
        setHasPreviousMeasurement(true);
      } else if (data.previous_position !== undefined) {
        nextPrevPos = data.previous_position;
        nextHasPrev = data.previous_position !== null;
        setPreviousPosition(nextPrevPos);
        setHasPreviousMeasurement(nextHasPrev);
      }

      const nextRanking = data.ranking as GoogleRankingRecord;
      const nextDemand = (data.demand_report || null) as RegionalDemandReport | null;
      setLatestRanking(nextRanking);
      setDemandReport(nextDemand);
      onRankingChange?.(nextRanking, nextPrevPos, nextHasPrev, nextDemand);
      if (data.persistence_warning) {
        setWarningMsg(String(data.persistence_warning));
      }
    } catch (err) {
      console.error("[GoogleRankingTrackerCard] Erro:", err);
      setErrorMsg("Falha de conexão ao consultar o ranking no Google.");
    } finally {
      setIsChecking(false);
    }
  };

  // Calcula badge de comparação com a medição anterior
  const renderComparisonBadge = () => {
    if (!latestRanking || !hasPreviousMeasurement) return null;
    const curr = latestRanking.position;
    const prev = previousPosition;

    if (curr !== null && prev === null) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
          <TrendingUp className="h-3 w-3 text-emerald-600" />
          <span>Entrou no Top 20!</span>
        </span>
      );
    }

    if (curr === null && prev !== null) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800">
          <TrendingDown className="h-3 w-3 text-rose-600" />
          <span>Saiu do Top 20 (era #{prev}º)</span>
        </span>
      );
    }

    if (curr !== null && prev !== null) {
      const diff = prev - curr; // positivo = subiu
      if (diff > 0) {
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
            <TrendingUp className="h-3 w-3 text-emerald-600" />
            <span>
              ↑ Subiu {diff} {diff === 1 ? "posição" : "posições"}
            </span>
          </span>
        );
      }
      if (diff < 0) {
        const drop = Math.abs(diff);
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800">
            <TrendingDown className="h-3 w-3 text-rose-600" />
            <span>
              ↓ Caiu {drop} {drop === 1 ? "posição" : "posições"}
            </span>
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
          <Minus className="h-3 w-3 text-slate-500" />
          <span>Manteve a posição</span>
        </span>
      );
    }

    return null;
  };

  const competitors: RankingCompetitor[] = Array.isArray(
    latestRanking?.top_competitors
  )
    ? latestRanking.top_competitors
    : [];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
      {/* Header Compacto */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 border border-blue-200 text-blue-700">
            <MapPin className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Ranking Local no Google
              </h2>
              <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                Sob demanda
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Acompanhe a posição de <strong>{storeName}</strong> no Top 20 do Google Maps e todos os concorrentes acima dela.
            </p>
          </div>
        </div>

        {latestRanking?.checked_at && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 shrink-0">
            <Clock className="h-3.5 w-3.5" />
            <span>Verificado em {formatCheckedAt(latestRanking.checked_at)}</span>
          </span>
        )}
      </div>

      {/* Formulário de Palavra-chave + Botão "Verificar Posição Agora" */}
      <form
        onSubmit={handleCheckRanking}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            disabled={isChecking}
            placeholder="Ex: oficina mecânica em Taguatinga, Brasília - DF"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white pl-9 pr-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        <button
          type="submit"
          disabled={isChecking}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm disabled:opacity-50 transition cursor-pointer shrink-0"
        >
          {isChecking ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Consultando Google...</span>
            </>
          ) : (
            <>
              <Trophy className="h-4 w-4" />
              <span>Verificar Posição Agora</span>
            </>
          )}
        </button>
      </form>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {warningMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>{warningMsg}</span>
        </div>
      )}

      {/* Inteligência de Demanda & Volume de Busca */}
      {demandReport && (() => {
        const isOutsideTop3 =
          !latestRanking ||
          latestRanking.position === null ||
          latestRanking.position > 3;
        const score = Number.isFinite(demandReport.demandScore)
          ? Math.max(0, Math.min(100, demandReport.demandScore))
          : 55;
        const demandLabel =
          demandReport.demandLabel ||
          (demandReport.demandLevel === "Alta"
            ? "Alta Procura"
            : demandReport.demandLevel === "Média"
            ? "Procura Moderada"
            : "Nicho Específico");
        const missedOpportunities =
          demandReport.missedOpportunitiesMonthly ||
          demandReport.top3TrafficShare;
        const correctedQuery =
          demandReport.suggestedCorrectedQuery ||
          demandReport.ambiguityWarning?.match(/['"“]([^'"”]{4,80})['"”]/)?.[1] ||
          null;

        return (
          <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white to-emerald-50/40 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                    Inteligência de Demanda &amp; Volume de Busca
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="rounded-full bg-indigo-100 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-bold text-indigo-800">
                  Estimativa Regional
                </span>
                {demandReport.googleSuggestActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                    <Sparkles className="h-2.5 w-2.5" />
                    <span>
                      {demandReport.googleSuggestExactMatch
                        ? "Termo ativo no Google Suggest"
                        : "Sugestões ativas no Google"}
                    </span>
                  </span>
                )}
              </div>
            </div>

            {/* Alerta de Ambiguidade com botão de 1 clique para termo corrigido */}
            {demandReport.ambiguityWarning && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <span className="font-semibold leading-snug">
                    {demandReport.ambiguityWarning}
                  </span>
                </div>
                {correctedQuery && (
                  <button
                    type="button"
                    disabled={isChecking}
                    onClick={() => handleCheckRanking(undefined, correctedQuery)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3 py-1.5 text-[11px] font-extrabold text-white shadow-2xs transition cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <span>Pesquisar &ldquo;{correctedQuery}&rdquo;</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* 3 Indicadores Orientados a Vendas */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Card 1: Volume Estimado/Mês + Estimativa Regional + Barra do demandScore */}
              <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Volume Estimado / Mês
                  </span>
                  <span className="rounded-md bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-[9px] font-bold text-indigo-700">
                    Estimativa Regional
                  </span>
                </div>
                <p className="text-base sm:text-lg font-black text-slate-900 leading-tight">
                  {demandReport.estimatedMonthlySearches}
                </p>
                <div className="space-y-1 pt-0.5">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                    <span>Força da Demanda</span>
                    <span className="text-slate-800">{score}/100</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        score >= 68
                          ? "bg-emerald-500"
                          : score >= 42
                          ? "bg-amber-500"
                          : "bg-indigo-500"
                      }`}
                      style={{ width: `${score}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Card 2: Intenção de Compra & Nível de Procura */}
              <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Intenção &amp; Nível de Procura
                  </span>
                  <Flame
                    className={`h-3.5 w-3.5 shrink-0 ${
                      demandLabel === "Alta Procura"
                        ? "text-emerald-600"
                        : demandLabel === "Procura Moderada"
                        ? "text-amber-500"
                        : "text-indigo-500"
                    }`}
                  />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold border ${
                      demandLabel === "Alta Procura"
                        ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                        : demandLabel === "Procura Moderada"
                        ? "bg-amber-100 text-amber-800 border-amber-200"
                        : "bg-indigo-50 text-indigo-800 border-indigo-200"
                    }`}
                  >
                    {demandLabel}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-700 leading-snug">
                  {demandReport.buyerIntent}
                </p>
              </div>

              {/* Card 3: Impacto Comercial (destacado quando fora do Top 3) */}
              <div
                className={`rounded-xl border p-3.5 shadow-2xs space-y-1.5 ${
                  isOutsideTop3
                    ? "border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50/70 ring-1 ring-amber-300/60"
                    : "border-emerald-200 bg-emerald-50/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-wider ${
                      isOutsideTop3 ? "text-amber-900" : "text-emerald-800"
                    }`}
                  >
                    Impacto Comercial
                  </span>
                  <Target
                    className={`h-3.5 w-3.5 shrink-0 ${
                      isOutsideTop3 ? "text-amber-700" : "text-emerald-700"
                    }`}
                  />
                </div>
                <p
                  className={`text-sm sm:text-base font-black leading-snug ${
                    isOutsideTop3 ? "text-amber-950" : "text-emerald-950"
                  }`}
                >
                  {missedOpportunities}
                </p>
                <p
                  className={`text-[10px] font-bold ${
                    isOutsideTop3 ? "text-amber-800" : "text-emerald-700"
                  }`}
                >
                  {isOutsideTop3
                    ? "Oportunidade imediata: sua empresa está fora do Top 3"
                    : "Excelente: sua empresa já disputa os cliques do Top 3"}
                </p>
              </div>
            </div>

            {/* Pílulas clicáveis de Buscas Relacionadas na Região */}
            {demandReport.relatedKeywords &&
              demandReport.relatedKeywords.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-indigo-100">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Buscas Relacionadas na Região (clique para verificar posição):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {demandReport.relatedKeywords.map((term, idx) => (
                      <button
                        key={`${term}-${idx}`}
                        type="button"
                        disabled={isChecking}
                        onClick={() => handleCheckRanking(undefined, term)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white hover:bg-indigo-600 hover:text-white hover:border-indigo-600 px-3 py-1 text-[11px] font-bold text-indigo-900 shadow-2xs transition cursor-pointer disabled:opacity-50"
                      >
                        <Search className="h-3 w-3 opacity-70" />
                        <span>{term}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </div>
        );
      })()}

      {/* Resultado da Posição + Top 3 Concorrentes */}
      {latestRanking ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch pt-1">
          {/* Destaque da Posição Atual */}
          <div
            className={`lg:col-span-5 rounded-2xl border p-4 flex flex-col justify-between gap-2.5 ${
              latestRanking.position !== null && latestRanking.position <= 3
                ? "border-emerald-200 bg-emerald-50/60"
                : latestRanking.position !== null
                ? "border-blue-200 bg-blue-50/50"
                : "border-amber-200 bg-amber-50/60"
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Posição Atual
              </span>
              {renderComparisonBadge()}
            </div>

            <div>
              {latestRanking.position !== null ? (
                <p className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
                  #{latestRanking.position}º lugar{" "}
                  <span className="text-sm font-bold text-slate-600">
                    na região
                  </span>
                </p>
              ) : (
                <p className="text-xl sm:text-2xl font-black tracking-tight text-amber-950">
                  Fora do Top 20
                </p>
              )}
              <p className="mt-1 text-[11px] text-slate-600">
                Busca: <strong className="text-slate-800">&ldquo;{latestRanking.keyword}&rdquo;</strong>
              </p>
            </div>
          </div>

          {/* Lista completa de estabelecimentos do #1 até a loja do cliente (ou Top 20) */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-amber-500" />
                <span>
                  {latestRanking.position !== null
                    ? `Ranking Completo (#1 até #${latestRanking.position}º)`
                    : `Top ${competitors.length} do Google para esta busca`}
                </span>
              </p>
              <span className="text-[10px] font-semibold text-slate-500">
                {competitors.length}{" "}
                {competitors.length === 1 ? "listado" : "listados"}
              </span>
            </div>

            {competitors.length === 0 ? (
              <p className="text-xs text-slate-500">
                Nenhum estabelecimento retornado para esta busca.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
                {competitors.map((comp) => {
                  const isClientRow = Boolean(
                    comp.is_client ?? comp.is_current_store
                  );
                  const totalReviews =
                    comp.user_ratings_total ?? comp.reviews_count ?? 0;

                  return (
                    <div
                      key={`${comp.position}-${comp.name}`}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs ${
                        isClientRow
                          ? "border-emerald-400 bg-emerald-50 font-bold text-emerald-950 shadow-2xs ring-1 ring-emerald-400/40"
                          : "border-slate-200/80 bg-white text-slate-800"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-black ${
                            isClientRow
                              ? "bg-emerald-600 text-white"
                              : comp.position === 1
                              ? "bg-amber-100 text-amber-800"
                              : comp.position === 2
                              ? "bg-slate-200 text-slate-700"
                              : comp.position === 3
                              ? "bg-orange-100 text-orange-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          #{comp.position}
                        </span>
                        <span className="truncate font-bold">{comp.name}</span>
                        {isClientRow && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-extrabold text-white shrink-0">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            <span>Sua loja</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-600 shrink-0">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        <span className="text-slate-900">
                          {comp.rating !== null ? comp.rating.toFixed(1) : "--"}
                        </span>
                        <span className="text-slate-400 font-medium">
                          ({totalReviews})
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-500">
          Nenhuma verificação realizada ainda. Ajuste a palavra-chave acima e clique em{" "}
          <strong className="text-slate-700">Verificar Posição Agora</strong> para consultar o Google Places sob demanda.
        </div>
      )}
    </div>
  );
}

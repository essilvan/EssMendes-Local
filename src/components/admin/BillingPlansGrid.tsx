"use client";

import React from "react";
import { CheckCircle2, Minus, Info, Sparkles, ExternalLink } from "lucide-react";
import {
  PLAN_TIER_LIST,
  MERCADO_PAGO_RECURRING_LINKS,
  SETUP_FEE_NOTE,
  type PlanTier,
} from "@/utils/plan-tiers";

interface BillingPlansGridProps {
  tenantId: string;
  tenantName: string;
  userEmail?: string;
  activePlanTier: PlanTier | null;
}

export function BillingPlansGrid({
  tenantId,
  tenantName,
  userEmail,
  activePlanTier,
}: BillingPlansGridProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {PLAN_TIER_LIST.map((plan) => {
          const isCurrent = activePlanTier === plan.id;
          const isRecommended = Boolean(plan.recommended);

          return (
            <div
              key={plan.id}
              className={`relative rounded-2xl p-6 sm:p-7 flex flex-col justify-between space-y-6 transition ${
                isRecommended
                  ? "border-2 border-teal-600 bg-white shadow-xl ring-4 ring-teal-600/10"
                  : isCurrent
                  ? "border-2 border-emerald-500 bg-white shadow-md"
                  : "border border-slate-200 bg-white shadow-xs hover:border-slate-300"
              }`}
            >
              {isRecommended && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-800 px-3.5 py-1 text-xs font-bold text-white shadow-sm whitespace-nowrap">
                    <Sparkles className="h-3 w-3 text-amber-300" />
                    <span>{plan.badge || "Mais Recomendado"}</span>
                  </span>
                </div>
              )}

              <div className="space-y-4 pt-1">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-extrabold text-slate-900">
                      {plan.number}. {plan.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {plan.tagline}
                    </p>
                  </div>
                  {isCurrent && (
                    <span className="shrink-0 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      Ativo
                    </span>
                  )}
                </div>

                <div className="pt-1">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-black text-slate-900">
                      R$ {plan.defaultMonthlyPrice}
                    </span>
                    <span className="text-xs font-medium text-slate-500">
                      / mês
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-semibold text-slate-500">
                    Posts no Google:{" "}
                    <span className="text-slate-800">{plan.postsLabel}</span>
                  </p>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                    Recursos do plano:
                  </p>
                  <ul className="space-y-2.5 text-xs">
                    {plan.features.map((feat, idx) => (
                      <li
                        key={`${plan.id}-feat-${idx}`}
                        className={`flex items-start gap-2 leading-snug ${
                          feat.status === "excluded"
                            ? "text-slate-400"
                            : "text-slate-700"
                        }`}
                      >
                        {feat.status === "included" ? (
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 mt-0.5 ${
                              isRecommended ? "text-teal-600" : "text-emerald-600"
                            }`}
                          />
                        ) : feat.status === "excluded" ? (
                          <Minus className="h-4 w-4 shrink-0 mt-0.5 text-slate-300" />
                        ) : (
                          <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                        )}
                        <span>
                          {feat.text}
                          {feat.emphasis ? (
                            <>
                              {" "}
                              <strong className="text-slate-900">
                                {feat.emphasis}
                              </strong>
                            </>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-2">
                {isCurrent ? (
                  <button
                    type="button"
                    disabled
                    className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-extrabold text-emerald-800 cursor-not-allowed text-center"
                  >
                    ✓ Seu Plano Atual
                  </button>
                ) : (
                  <a
                    href={MERCADO_PAGO_RECURRING_LINKS[plan.id]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex w-full items-center justify-center gap-2 rounded-xl font-bold text-white shadow-md transition py-3.5 px-4 text-xs sm:text-sm active:scale-[0.99] cursor-pointer ${
                      isRecommended
                        ? "bg-teal-700 hover:bg-teal-800 ring-2 ring-teal-600/30"
                        : "bg-slate-900 hover:bg-slate-800"
                    }`}
                  >
                    <span>
                      Escolher {plan.name} (R$ {plan.defaultMonthlyPrice}/mês)
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 opacity-85 shrink-0" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Nota discreta sobre Taxa de Implantação (Setup) */}
      <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
        <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="leading-relaxed">{SETUP_FEE_NOTE}</p>
      </div>
    </div>
  );
}

export type PlanTier = "essencial" | "profissional" | "completo";

export interface PlanTierConfig {
  id: PlanTier;
  name: string;
  defaultMonthlyPrice: number;
  postsLabel: string;
  shortPostsBadge: string;
  postsPerMonth: number;
  recommended?: boolean;
  planBadgeClass: string;
  postsBadgeClass: string;
}

export const PLAN_TIERS: Record<PlanTier, PlanTierConfig> = {
  essencial: {
    id: "essencial",
    name: "Essencial",
    defaultMonthlyPrice: 97,
    postsLabel: "Nenhum (—)",
    shortPostsBadge: "Sem posts",
    postsPerMonth: 0,
    planBadgeClass: "bg-slate-100 text-slate-800 border-slate-200",
    postsBadgeClass: "bg-slate-100 text-slate-500 border-slate-200",
  },
  profissional: {
    id: "profissional",
    name: "Profissional",
    defaultMonthlyPrice: 147,
    postsLabel: "2x por mês",
    shortPostsBadge: "📅 2 posts/mês",
    postsPerMonth: 2,
    recommended: true,
    planBadgeClass: "bg-blue-50 text-blue-800 border-blue-200",
    postsBadgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  completo: {
    id: "completo",
    name: "Completo",
    defaultMonthlyPrice: 197,
    postsLabel: "1x por semana (4/mês)",
    shortPostsBadge: "🔥 1 post/semana",
    postsPerMonth: 4,
    planBadgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    postsBadgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
};

export const PLAN_TIER_LIST: PlanTierConfig[] = [
  PLAN_TIERS.essencial,
  PLAN_TIERS.profissional,
  PLAN_TIERS.completo,
];

/**
 * Normaliza o `plan_tier` do banco para um dos 3 planos padronizados.
 * Se o valor for legado (ex: 'pro', 'free', null), infere pelo valor da mensalidade.
 */
export function normalizePlanTier(
  rawTier?: string | null,
  monthlyFeeAmount?: number | null
): PlanTier {
  const norm = String(rawTier || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (norm === "essencial" || norm === "profissional" || norm === "completo") {
    return norm;
  }

  const fee = Number(monthlyFeeAmount);
  if (!isNaN(fee) && fee > 0) {
    if (fee >= 180) return "completo";
    if (fee >= 130) return "profissional";
  }

  return "essencial";
}

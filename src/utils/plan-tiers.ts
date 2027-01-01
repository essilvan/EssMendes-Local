export type PlanTier = "essencial" | "profissional" | "completo";

export interface PlanFeatureItem {
  status: "included" | "excluded" | "info";
  text: string;
  emphasis?: string;
}

export interface PlanTierConfig {
  id: PlanTier;
  number: number;
  name: string;
  defaultMonthlyPrice: number;
  postsLabel: string;
  shortPostsBadge: string;
  postsPerMonth: number;
  recommended?: boolean;
  badge?: string;
  tagline: string;
  planBadgeClass: string;
  postsBadgeClass: string;
  features: PlanFeatureItem[];
}

export const SETUP_FEE_NOTE =
  "Taxa única de implantação (Setup): R$ 197 a R$ 297 para montar o site, otimizar a ficha do Google e gerar o QR Code. Possibilidade de isenção/desconto no plano trimestral (Profissional ou Completo).";

export const PLAN_TIERS: Record<PlanTier, PlanTierConfig> = {
  essencial: {
    id: "essencial",
    number: 1,
    name: "Essencial",
    defaultMonthlyPrice: 97,
    postsLabel: "Nenhum (—)",
    shortPostsBadge: "Sem posts",
    postsPerMonth: 0,
    tagline: "Presença profissional no Google e vitrine oficial sempre atualizada.",
    planBadgeClass: "bg-slate-100 text-slate-800 border-slate-200",
    postsBadgeClass: "bg-slate-100 text-slate-500 border-slate-200",
    features: [
      {
        status: "included",
        text: "Site profissional (oficinatec.com.br ou essmendes.com.br)",
      },
      { status: "included", text: "Gestão e atualização do Google" },
      { status: "excluded", text: "Postagens no Google (não incluso)" },
      {
        status: "excluded",
        text: "Solicitação de avaliações via OS (não incluso)",
      },
      {
        status: "excluded",
        text: "Histórico de OS & Lembretes de Revisão (não incluso)",
      },
      { status: "excluded", text: "Responder às avaliações (não incluso)" },
      {
        status: "included",
        text: "Gerar QR Code de avaliações (arquivo digital)",
      },
      { status: "info", text: "Atualização de fotos:", emphasis: "Sob demanda" },
      { status: "info", text: "Relatório mensal:", emphasis: "Resumo simples" },
    ],
  },
  profissional: {
    id: "profissional",
    number: 2,
    name: "Profissional",
    defaultMonthlyPrice: 147,
    postsLabel: "2x por mês",
    shortPostsBadge: "📅 2 posts/mês",
    postsPerMonth: 2,
    recommended: true,
    badge: "Mais Recomendado",
    tagline: "Crescimento constante no Google Maps com posts e gestão de avaliações.",
    planBadgeClass: "bg-blue-50 text-blue-800 border-blue-200",
    postsBadgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    features: [
      {
        status: "included",
        text: "Site profissional (oficinatec.com.br ou essmendes.com.br)",
      },
      { status: "included", text: "Gestão e atualização do Google" },
      { status: "included", text: "Postagens no Google:", emphasis: "2 por mês" },
      {
        status: "included",
        text: "Solicitação de avaliações via OS (WhatsApp em 1 clique)",
      },
      {
        status: "included",
        text: "Histórico de OS & Lembretes de Revisão (troca de óleo, correia dentada e cálculo automático por KM/data)",
      },
      { status: "included", text: "Responder às avaliações" },
      {
        status: "included",
        text: "Gerar QR Code de avaliações (arquivo digital)",
      },
      { status: "info", text: "Atualização de fotos:", emphasis: "Mensal" },
      { status: "info", text: "Relatório mensal:", emphasis: "Visitas + cliques" },
    ],
  },
  completo: {
    id: "completo",
    number: 3,
    name: "Completo",
    defaultMonthlyPrice: 197,
    postsLabel: "1x por semana (4/mês)",
    shortPostsBadge: "🔥 1 post/semana",
    postsPerMonth: 4,
    tagline: "Máxima autoridade local com posts semanais e acompanhamento de ranking.",
    planBadgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    postsBadgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    features: [
      {
        status: "included",
        text: "Site profissional (oficinatec.com.br ou essmendes.com.br)",
      },
      { status: "included", text: "Gestão e atualização do Google" },
      {
        status: "included",
        text: "Postagens no Google:",
        emphasis: "1 por semana (4/mês)",
      },
      {
        status: "included",
        text: "Solicitação de avaliações via OS (WhatsApp em 1 clique)",
      },
      {
        status: "included",
        text: "Histórico de OS & Lembretes de Revisão (troca de óleo, correia dentada e cálculo automático por KM/data)",
      },
      { status: "included", text: "Responder às avaliações" },
      {
        status: "included",
        text: "Gerar QR Code de avaliações (arquivo digital)",
      },
      {
        status: "info",
        text: "Atualização de fotos:",
        emphasis: "Semanal / contínua",
      },
      {
        status: "info",
        text: "Relatório mensal:",
        emphasis: "Visitas, cliques + ranking",
      },
    ],
  },
};

export const PLAN_TIER_LIST: PlanTierConfig[] = [
  PLAN_TIERS.essencial,
  PLAN_TIERS.profissional,
  PLAN_TIERS.completo,
];

/**
 * Links oficiais de assinatura recorrente no cartão de crédito (Mercado Pago).
 */
export const MERCADO_PAGO_RECURRING_LINKS: Record<PlanTier, string> = {
  essencial: "https://mpago.la/1GuwKH2",
  profissional: "https://mpago.la/2t2w8EU",
  completo: "https://mpago.la/2Bsqd14",
};

/**
 * Retorna o link de recorrência no cartão do Mercado Pago de acordo com o valor mensal acordado.
 * - <= 97 -> Essencial (R$ 97/mês)
 * - > 97 e <= 147 -> Profissional (R$ 147/mês)
 * - > 147 (ex: >= 197) -> Completo (R$ 197/mês)
 */
export function getMercadoPagoRecurringLinkByAmount(monthlyAmount: number): string {
  const value = Number(monthlyAmount) || 97;
  if (value <= 97) {
    return MERCADO_PAGO_RECURRING_LINKS.essencial;
  }
  if (value <= 147) {
    return MERCADO_PAGO_RECURRING_LINKS.profissional;
  }
  return MERCADO_PAGO_RECURRING_LINKS.completo;
}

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

/**
 * Retorna o plano ativo real ou null se o tenant ainda estiver no plano gratuito sem assinatura.
 */
export function resolveActivePlanTier(
  rawTier?: string | null,
  monthlyFeeAmount?: number | null
): PlanTier | null {
  const norm = String(rawTier || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (norm === "essencial" || norm === "profissional" || norm === "completo") {
    return norm;
  }
  if (norm === "free" || norm === "gratuito") {
    return null;
  }
  if (norm === "pro") {
    return normalizePlanTier(null, monthlyFeeAmount);
  }
  return null;
}

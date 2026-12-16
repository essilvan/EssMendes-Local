/**
 * Utilitário compartilhado de enriquecimento editorial e fallback automático
 * para micro-título (eyebrow) e chips de peças/sub-serviços (tags) na vitrine pública.
 */

export function parseServiceTags(raw?: string[] | string | null): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => String(item || "").trim())
      .filter((item) => item.length >= 2)
      .slice(0, 6);
  }
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw
      .split(/[,;•|]+/)
      .map((item) => item.trim())
      .filter((item) => item.length >= 2)
      .slice(0, 6);
  }
  return [];
}

function normalizeStr(v?: string | null): string {
  return String(v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function resolveServiceEditorialFallback(service: {
  name?: string | null;
  description?: string | null;
  eyebrow?: string | null;
  tags?: string[] | string | null;
}): {
  eyebrow: string;
  tags: string[];
  description: string;
} {
  const name = String(service.name || "").trim();
  const description = String(service.description || "").trim();
  const combined = normalizeStr(`${name} ${description}`);

  const savedEyebrow = String(service.eyebrow || "").trim();
  const savedTags = parseServiceTags(service.tags);

  let fallbackEyebrow = "SERVIÇO ESPECIALIZADO";
  let fallbackTags: string[] = [];

  if (/(oleo|lubrific|filtro)/.test(combined)) {
    fallbackEyebrow = "PROTEÇÃO DO MOTOR";
    fallbackTags = ["Óleo do motor", "Filtro de óleo", "Filtro de ar", "Filtro de combustível"];
  } else if (/(freio|pastilha|disco|pinca|fluido)/.test(combined)) {
    fallbackEyebrow = "SEGURANÇA NA FRENAGEM";
    fallbackTags = ["Pastilhas de freio", "Discos de freio", "Pinças", "Fluido de freio"];
  } else if (/(alinhamento|balanceamento|geometria|cambagem|pneu)/.test(combined)) {
    fallbackEyebrow = "DIREÇÃO PRECISA";
    fallbackTags = ["Alinhamento 3D", "Balanceamento", "Geometria", "Desgaste de pneus"];
  } else if (/(suspens|amortecedor|bucha|pivo|bieleta|mola)/.test(combined)) {
    fallbackEyebrow = "ESTABILIDADE & CONFORTO";
    fallbackTags = ["Amortecedores", "Buchas e pivôs", "Bieletas", "Molas e bandejas"];
  } else if (/(embreagem|cambio|transmissao|plato)/.test(combined)) {
    fallbackEyebrow = "TRANSMISSÃO & TORQUE";
    fallbackTags = ["Kit embreagem", "Platô e disco", "Rolamento", "Fluido de câmbio"];
  } else if (/(revisao|preventiva|check.?up|inspecao)/.test(combined)) {
    fallbackEyebrow = "REVISÃO COMPLETA";
    fallbackTags = ["Check-up completo", "Fluidos e filtros", "Freios e suspensão", "Itens de segurança"];
  } else if (/(diagnostic|scanner|injecao|eletronic|modulo)/.test(combined)) {
    fallbackEyebrow = "DIAGNÓSTICO ELETRÔNICO";
    fallbackTags = ["Scanner automotivo", "Injeção eletrônica", "Sensores", "Leitura de falhas"];
  } else if (/(ar.?condicionado|climatiza|higieniza|cabine)/.test(combined)) {
    fallbackEyebrow = "CONFORTO TÉRMICO";
    fallbackTags = ["Carga de gás", "Filtro de cabine", "Higienização", "Compressor"];
  } else if (/(bateria|alternador|eletric|partida)/.test(combined)) {
    fallbackEyebrow = "SISTEMA ELÉTRICO";
    fallbackTags = ["Bateria automotiva", "Alternador", "Motor de partida", "Teste de carga"];
  } else if (/(motor|correia|radiador|arrefecimento|cabecote)/.test(combined)) {
    fallbackEyebrow = "DESEMPENHO DO MOTOR";
    fallbackTags = ["Correia dentada", "Arrefecimento", "Radiador", "Vedação e aditivo"];
  } else if (/(corte|barba|cabelo|degrade|fade)/.test(combined)) {
    fallbackEyebrow = "ESTILO & ACABAMENTO";
    fallbackTags = ["Corte personalizado", "Acabamento", "Visagismo"];
  } else if (/(banho|tosa|pet|veterinar|vacina)/.test(combined)) {
    fallbackEyebrow = "CUIDADO & BEM-ESTAR";
    fallbackTags = ["Higiene completa", "Produtos hipoalergênicos", "Atendimento carinhoso"];
  } else if (description.length > 0) {
    // Extrai frases/itens curtos separados por vírgula ou "e" da própria descrição
    const chunks = description
      .split(/[,;•]+/)
      .map((c) => c.trim().replace(/\.$/, ""))
      .filter((c) => c.length >= 4 && c.length <= 36)
      .slice(0, 4);
    fallbackTags = chunks.length >= 2 ? chunks : ["Atendimento especializado", "Peças de qualidade", "Garantia do serviço"];
  } else {
    fallbackTags = ["Atendimento especializado", "Diagnóstico técnico", "Garantia do serviço"];
  }

  return {
    eyebrow: (savedEyebrow || fallbackEyebrow).toUpperCase(),
    tags: savedTags.length > 0 ? savedTags : fallbackTags,
    description:
      description ||
      "Atendimento técnico especializado com peças de procedência e garantia para sua segurança.",
  };
}

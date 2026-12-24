"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant, resolveTenantNiche } from "@/lib/supabase/tenant";
import { CONTENT_PILLARS, type ContentPillar } from "@/lib/constants/pillars";
import {
  generateContentWithGemini,
  extractValidJson,
  sanitizeAiText,
} from "@/lib/gemini";

export type { ContentPillar };

export interface GeneratePostParams {
  businessName?: string;
  businessCategory?: string;
  niche?: string;
  servicesList?: string[];
  targetCity?: string;
  focusTopic?: string;
  customTitle?: string;
  pillarId?: string;
  excludeTitles?: string[];
  excludeImageUrls?: string[];
}

export interface GeneratedPostData {
  title: string;
  content: string;
  tags: string;
  metaDescription: string;
  ctaType: "booking" | "whatsapp" | "link";
  ctaLabel: string;
  ctaUrl?: string;
  imageUrl?: string;
  source: "gemini" | "fallback";
  pillar?: string;
}

export interface GeneratePostResult {
  success: boolean;
  data?: GeneratedPostData;
  error?: string;
}

const KNOWN_DF_REGIONS = [
  "Taguatinga",
  "Ceilândia",
  "Águas Claras",
  "Samambaia",
  "Vicente Pires",
  "Guará",
  "Gama",
  "Sobradinho",
  "Planaltina",
  "Asa Sul",
  "Asa Norte",
  "Sudoeste",
  "Octogonal",
  "Noroeste",
  "Lago Sul",
  "Lago Norte",
  "Recanto das Emas",
  "Riacho Fundo",
  "Santa Maria",
  "Núcleo Bandeirante",
  "Park Way",
  "Cruzeiro",
  "Brazlândia",
  "Paranoá",
  "São Sebastião",
  "Jardim Botânico",
  "Brasília",
];

function isPlaceholderCity(value?: string | null): boolean {
  const clean = String(value || "").trim().toLowerCase();
  if (!clean) return true;
  return (
    clean === "sua cidade" ||
    clean === "minha cidade" ||
    clean === "cidade" ||
    clean === "sua região" ||
    clean === "região" ||
    clean === "local"
  );
}

/**
 * Extrai a cidade/bairro real do tenant a partir do cadastro ou endereço formatado.
 * Nunca retorna "sua cidade".
 */
function extractRealCity(
  paramsCity?: string | null,
  tenantRow?: any,
  profileAddress?: string | null
): string {
  const candidates = [
    paramsCity,
    tenantRow?.city,
    tenantRow?.region,
    tenantRow?.theme_settings?.city,
    tenantRow?.theme_settings?.region,
  ];

  for (const cand of candidates) {
    if (cand && !isPlaceholderCity(cand)) {
      return String(cand).trim();
    }
  }

  const combinedAddress = [profileAddress, tenantRow?.address]
    .filter(Boolean)
    .join(" ")
    .trim();

  if (combinedAddress) {
    const lowerAddr = combinedAddress.toLowerCase();
    for (const region of KNOWN_DF_REGIONS) {
      if (lowerAddr.includes(region.toLowerCase())) {
        return region === "Brasília" ? "Brasília - DF" : `${region} - DF`;
      }
    }

    // Tenta extrair padrão "Cidade - UF" ou penúltimo segmento do endereço
    const cityUfMatch = combinedAddress.match(
      /([A-Za-zÀ-ÿ\s]{3,35})\s*[-–,]\s*([A-Z]{2})\b/
    );
    if (cityUfMatch && cityUfMatch[1] && !isPlaceholderCity(cityUfMatch[1])) {
      return `${cityUfMatch[1].trim()} - ${cityUfMatch[2].trim()}`;
    }

    const parts = combinedAddress
      .split(/[-–,]/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 3 && !/^\d{5}-?\d{3}$/.test(p));
    if (parts.length >= 2) {
      const candidate = parts[parts.length - 2];
      if (candidate && !isPlaceholderCity(candidate) && !/^\d+$/.test(candidate)) {
        return candidate;
      }
    }
  }

  return "Brasília - DF";
}

/**
 * Remove qualquer placeholder genérico ("sua cidade", "segmento de serviços") que a IA possa ter emitido.
 */
function enforceNoPlaceholders(
  text: string,
  realCity: string,
  nicheLabel: string
): string {
  if (!text) return "";
  return text
    .replace(/\b(em|na|da|de)\s+sua cidade\b/gi, `$1 ${realCity}`)
    .replace(/\bsua cidade\b/gi, realCity)
    .replace(/\bsegmento de serviços\b/gi, nicheLabel.toLowerCase())
    .trim();
}

/**
 * Resolve o bucket de nicho real combinando o campo niche/theme_niche com palavras-chave do nome/categoria do estabelecimento.
 */
function resolveBucketKeyForNiche(
  niche?: string | null,
  businessName?: string | null,
  businessCategory?: string | null
): string {
  const combined = `${niche || ""} ${businessCategory || ""} ${businessName || ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  // 1. Guincho & Socorro 24h (prioridade antes de automotive)
  if (
    combined.includes("towing") ||
    combined.includes("guincho") ||
    combined.includes("reboque") ||
    combined.includes("auto socorro") ||
    combined.includes("socorro veicular") ||
    combined.includes("resgate veicular")
  ) {
    return "towing";
  }

  // 2. Bares, Cervejarias, Espetarias e Restaurantes
  if (
    combined.includes("restaurant") ||
    combined.includes("gastronomia") ||
    combined.includes("cervejaria") ||
    combined.includes("choperia") ||
    combined.includes("petisc") ||
    combined.includes("espet") ||
    combined.includes("pizz") ||
    combined.includes("burger") ||
    combined.includes("hamburg") ||
    combined.includes("boteco") ||
    combined.includes("churrasc") ||
    combined.includes("lanchonete") ||
    combined.includes("bistro") ||
    combined.includes("sushi") ||
    /\bbar\b/.test(combined)
  ) {
    return "restaurant";
  }

  // 2.5 Revenda de Veículos & Multimarcas (PRIORIDADE antes de oficina mecânica!)
  if (
    combined.includes("car_dealership") ||
    combined.includes("veiculos") ||
    combined.includes("multimarcas") ||
    combined.includes("seminovos") ||
    combined.includes("semi-novos") ||
    combined.includes("automoveis") ||
    combined.includes("motors") ||
    combined.includes("carros") ||
    combined.includes("concessionaria") ||
    combined.includes("revenda")
  ) {
    return "car_dealership";
  }

  // 3. Oficina Mecânica / Automotivo
  if (
    combined.includes("automotive") ||
    combined.includes("mechanic") ||
    combined.includes("mecanic") ||
    combined.includes("oficina") ||
    combined.includes("auto center") ||
    combined.includes("funilaria") ||
    combined.includes("borracharia") ||
    combined.includes("lava jato") ||
    combined.includes("car_wash")
  ) {
    return "automotive";
  }

  // 4. Barbearia
  if (combined.includes("barbea") || combined.includes("barber")) {
    return "barbearia";
  }

  // 5. Pet Shop & Veterinária
  if (
    combined.includes("pet") ||
    combined.includes("veterin") ||
    combined.includes("bicho") ||
    combined.includes("animal")
  ) {
    return "petshop";
  }

  // 6. Confeitaria & Doceria
  if (
    combined.includes("confeit") ||
    combined.includes("bakery") ||
    combined.includes("bolo") ||
    combined.includes("doce") ||
    combined.includes("padaria")
  ) {
    return "confeitaria";
  }

  // 7. Estética, Salão e Beleza
  if (
    combined.includes("beauty") ||
    combined.includes("estetica") ||
    combined.includes("beleza") ||
    combined.includes("salao") ||
    combined.includes("cilios") ||
    combined.includes("lash") ||
    combined.includes("clinica")
  ) {
    return "estetica_saude";
  }

  return "default";
}

/**
 * Mapeamento de contexto, pilares e CTAs reais por nicho para calibrar o prompt da IA
 */
function getNichePromptInstructions(
  bucketKey: string,
  services: string[],
  targetCity: string,
  tenantSlug?: string
): {
  nicheLabel: string;
  domainGuidelines: string;
  defaultServices: string[];
  defaultCtaType: "booking" | "whatsapp" | "link";
  defaultCtaLabel: string;
  defaultCtaUrl?: string;
} {
  if (bucketKey === "restaurant") {
    return {
      nicheLabel: "Bar, Cervejaria, Petiscaria e Restaurante",
      domainGuidelines: `FOCO OBRIGATÓRIO DO NICHO GASTRONOMIA / BAR & CERVEJARIA:
- Escreva com linguagem convidativa, saborosa e descontraída de bar, cervejaria e petiscaria em ${targetCity}.
- Cite pratos, porções e bebidas REAIS da lista de produtos do cardápio (ex: "${services.slice(0, 4).join('", "') || "Carne de Sol, Picanha na Chapa, Porções e Cerveja Gelada"}").
- Explore os 3 pilares do segmento:
  1. Happy Hour & Cerveja Gelada: cerveja trincando, long necks e petiscos na brasa para reunir os amigos hoje em ${targetCity}.
  2. Destaque do Cardápio: dar água na boca destacando pratos reais servidos na casa.
  3. Fim de Semana / Confraternização: ambiente animado, porções fartas e atendimento rápido direto na mesa via QR Code.
- Palavras-chave SEO devem incluir termos como "bar e petiscaria em ${targetCity}", "cerveja gelada ${targetCity}", "onde comer em ${targetCity}" e nomes reais dos pratos.
- PROIBIDO usar termos de escritório, consultório ou "agende seu atendimento" / "materiais de alto padrão". Convide para abrir o cardápio digital ou vir curtir hoje!`,
      defaultServices:
        services.length > 0
          ? services
          : [
              "Carne de Sol na Chapa",
              "Picanha na Chapa",
              "Porções e Petiscos na Brasa",
              "Cervejas Long Neck e Chopp Trincando",
            ],
      defaultCtaType: "link",
      defaultCtaLabel: "Ver Cardápio & Pedir",
      defaultCtaUrl: tenantSlug ? `/${tenantSlug}#cardapio` : "#cardapio",
    };
  }

  if (bucketKey === "towing") {
    return {
      nicheLabel: "Guincho, Reboque e Socorro Veicular 24h",
      domainGuidelines: `FOCO OBRIGATÓRIO DO NICHO GUINCHO & SOCORRO 24H:
- Aborde exclusivamente situações reais de resgate e transporte veicular em ${targetCity}: atendimento rápido 24 horas, transporte seguro em caminhão plataforma sem danificar câmbio ou para-choque, socorro para pane elétrica, pane seca, bateria descarregada, pneu furado ou remoção de carros e motos.
- Destaque agilidade no envio de localização pelo WhatsApp, segurança no transporte e disponibilidade 24h em ${targetCity} e rodovias próximas.
- PROIBIDO mencionar agendamento de salão, barbearia ou "materiais de alto padrão".`,
      defaultServices:
        services.length > 0
          ? services
          : [
              "Guincho Plataforma 24 Horas",
              "Socorro para Pane Elétrica e Bateria",
              "Resgate de Carros, SUVs e Motos",
              "Transporte Seguro em Caminhão Plataforma",
            ],
      defaultCtaType: "whatsapp",
      defaultCtaLabel: "Solicitar Guincho 24h",
    };
  }

  if (bucketKey === "car_dealership") {
    return {
      nicheLabel: "Revenda de Veículos, Seminovos e Multimarcas",
      domainGuidelines: `FOCO OBRIGATÓRIO DO NICHO REVENDA DE VEÍCULOS & MULTIMARCAS:
- Aborde exclusivamente compra segura de carros seminovos em ${targetCity}: importância do laudo cautelar 100% aprovado, financiamento facilitado em até 60x, troca com troco e avaliação justa do usado, garantia de motor e câmbio e revisão pré-entrega.
- Destaque procedência, transparência na negociação e simulação rápida pelo WhatsApp em ${targetCity}.
- PROIBIDO falar de conserto mecânico de oficina, troca de óleo avulsa ou salão de beleza.`,
      defaultServices:
        services.length > 0
          ? services
          : [
              "Seminovos com Laudo Cautelar Aprovado",
              "Financiamento Facilitado em até 60x",
              "Troca com Troco e Avaliação do Usado",
              "Veículos Revisados com Garantia",
            ],
      defaultCtaType: "link",
      defaultCtaLabel: "Ver Estoque & Simular",
      defaultCtaUrl: tenantSlug ? `/${tenantSlug}#produtos` : "#produtos",
    };
  }

  if (bucketKey === "automotive") {
    return {
      nicheLabel: "Oficina Mecânica e Centro Automotivo",
      domainGuidelines: `FOCO OBRIGATÓRIO DO NICHO AUTOMOTIVO:
- Aborde dicas práticas e reais de manutenção preventiva e corretiva automotiva em ${targetCity}: troca de óleo e filtros no prazo correto, revisão do sistema de freios (pastilhas, discos e fluido), alinhamento, balanceamento e suspensão (amortecedores, buchas, pivôs), barulhos no motor, kit de embreagem, direção hidráulica/elétrica, correia dentada ou higienização de ar-condicionado automotivo.
- Destaque a segurança da família nas ruas e estradas, economia de combustível, prevenção de quebras inesperadas e diagnóstico técnico transparente por placa.
- NUNCA mencione serviços de salão, barbearia ou estética corporal.`,
      defaultServices:
        services.length > 0
          ? services
          : [
              "Troca de Óleo e Filtros",
              "Revisão de Freios e Suspensão",
              "Manutenção de Embreagem e Direção",
              "Diagnóstico Eletrônico por Scanner",
              "Revisão Preventiva por Quilometragem",
            ],
      defaultCtaType: "whatsapp",
      defaultCtaLabel: "Solicitar Orçamento por Placa",
    };
  }

  if (bucketKey === "barbearia") {
    return {
      nicheLabel: "Barbearia e Estética Masculina",
      domainGuidelines: `FOCO OBRIGATÓRIO DO NICHO BARBEARIA:
- Aborde exclusivamente cuidados masculinos em ${targetCity}: corte degradê (fade), corte social, alinhamento e hidratação de barba, barbaterapia com toalha quente, cuidados com o couro cabeludo e visual impecável para o dia a dia ou eventos.`,
      defaultServices:
        services.length > 0
          ? services
          : [
              "Corte Degradê e Social",
              "Barba Completa e Barbaterapia",
              "Acabamento e Sobrancelha",
              "Hidratação Capilar e de Barba",
            ],
      defaultCtaType: "booking",
      defaultCtaLabel: "Reservar Horário",
    };
  }

  if (bucketKey === "petshop") {
    return {
      nicheLabel: "Pet Shop e Clínica Veterinária",
      domainGuidelines: `FOCO OBRIGATÓRIO DO NICHO PET & VETERINÁRIA:
- Aborde exclusivamente saúde, higiene e bem-estar de cães e gatos em ${targetCity}: banho e tosa higiênica, hidratação de pelagem, vacinação em dia, check-up veterinário preventivo, controle de pulgas/carrapatos e alimentação saudável para pets.`,
      defaultServices:
        services.length > 0
          ? services
          : [
              "Banho e Tosa Especializada",
              "Consulta Veterinária e Check-up",
              "Vacinação e Vermifugação",
              "Hidratação e Cuidados para Pets",
            ],
      defaultCtaType: "booking",
      defaultCtaLabel: "Agendar Banho & Tosa",
    };
  }

  if (bucketKey === "confeitaria") {
    return {
      nicheLabel: "Confeitaria Artesanal e Doceria",
      domainGuidelines: `FOCO OBRIGATÓRIO DO NICHO CONFEITARIA:
- Aborde exclusivamente bolos artesanais, tortas especiais, doces finos para festas e aniversários, ingredientes selecionados e encomendas personalizadas em ${targetCity}.`,
      defaultServices:
        services.length > 0
          ? services
          : [
              "Bolos Decorados sob Encomenda",
              "Doces Finos e Brigadeiros Gourmet",
              "Tortas Artesanais e Kits Festa",
            ],
      defaultCtaType: "whatsapp",
      defaultCtaLabel: "Fazer Encomenda",
    };
  }

  if (bucketKey === "estetica_saude") {
    return {
      nicheLabel: "Estética, Beleza e Bem-Estar",
      domainGuidelines: `FOCO OBRIGATÓRIO DO NICHO ESTÉTICA & BELEZA:
- Aborde exclusivamente autoestima, cuidados estéticos faciais e corporais, durabilidade dos procedimentos, biossegurança, técnicas modernas e atendimento personalizado em ${targetCity}.`,
      defaultServices:
        services.length > 0
          ? services
          : [
              "Procedimentos Estéticos Personalizados",
              "Cuidados Faciais e Beleza",
              "Atendimento com Hora Marcada",
            ],
      defaultCtaType: "booking",
      defaultCtaLabel: "Reservar Horário",
    };
  }

  return {
    nicheLabel: "Serviços Especializados Locais",
    domainGuidelines: `FOCO OBRIGATÓRIO DO NICHO:
- Aborde exclusivamente os serviços reais da empresa em ${targetCity}, resolvendo dúvidas reais dos clientes da região e destacando atendimento ágil e transparente.`,
    defaultServices:
      services.length > 0
        ? services
        : ["Atendimento Especializado", "Orçamento Rápido no WhatsApp"],
    defaultCtaType: "whatsapp",
    defaultCtaLabel: "Falar no WhatsApp",
  };
}

/**
 * Subtemas rotativos por nicho para evitar qualquer repetição de ângulo nos posts gerados pela IA
 */
const NICHE_ROTATING_SUBTOPICS: Record<
  string,
  Array<{ angle: string; matchKeywords: string[] }>
> = {
  restaurant: [
    {
      angle:
        "Happy Hour & Cerveja Gelada: cerveja trincando, long necks e petiscos na brasa para reunir os amigos hoje",
      matchKeywords: ["happy hour", "cerveja", "gelada", "long neck", "amigos"],
    },
    {
      angle:
        "Destaque do Cardápio: porções caprichadas, carnes na chapa e pratos mais pedidos da casa para compartilhar na mesa",
      matchKeywords: ["cardápio", "cardapio", "porção", "porcao", "chapa", "destaque"],
    },
    {
      angle:
        "Fim de Semana e Confraternização: ambiente animado, porções fartas e pedido rápido direto na mesa via QR Code sem espera",
      matchKeywords: ["fim de semana", "confraterniza", "qr code", "mesa", "sábado"],
    },
    {
      angle:
        "Combinação perfeita de petiscos crocantes, entradas quentes e bebidas geladas para curtir o fim de tarde",
      matchKeywords: ["petisco", "entrada", "crocante", "fim de tarde"],
    },
    {
      angle:
        "Noite de sabores na brasa: cortes selecionados, acompanhamentos frescos e atendimento ágil no bar e petiscaria",
      matchKeywords: ["brasa", "corte", "carne", "noite"],
    },
  ],
  towing: [
    {
      angle:
        "Socorro Veicular e Guincho 24 Horas: atendimento rápido enviando sua localização pelo WhatsApp em qualquer horário",
      matchKeywords: ["24 horas", "24h", "localização", "socorro", "emergência"],
    },
    {
      angle:
        "Transporte seguro em caminhão plataforma: por que a plataforma protege câmbio automático, suspensão e para-choque",
      matchKeywords: ["plataforma", "câmbio", "cambio", "transporte", "seguro"],
    },
    {
      angle:
        "Pane elétrica, bateria descarregada ou pane seca: como agir com segurança no acostamento enquanto o guincho chega",
      matchKeywords: ["pane", "bateria", "elétrica", "acostamento", "seca"],
    },
    {
      angle:
        "Remoção segura de motos, carros baixos e utilitários com cintas certificadas e acompanhamento em tempo real",
      matchKeywords: ["moto", "utilitário", "cinta", "remoção"],
    },
  ],
  car_dealership: [
    {
      angle:
        "Compra segura de seminovos: por que exigir laudo cautelar aprovado e histórico transparente antes de fechar negócio",
      matchKeywords: ["laudo", "cautelar", "procedência", "segura"],
    },
    {
      angle:
        "Financiamento facilitado em até 60x: como simular parcelas que cabem no bolso com aprovação rápida",
      matchKeywords: ["financiamento", "parcela", "60x", "simular"],
    },
    {
      angle:
        "Troca com troco e avaliação justa do seu carro usado para sair de seminovo revisado no mesmo dia",
      matchKeywords: ["troca", "usado", "avaliação", "troco"],
    },
    {
      angle:
        "Revisão pré-entrega e garantia de motor e câmbio: a tranquilidade de comprar seu próximo carro em uma multimarcas de confiança",
      matchKeywords: ["revisão", "garantia", "motor", "câmbio", "pré-entrega"],
    },
  ],
  automotive: [
    {
      angle:
        "Troca de óleo do motor e substituição dos filtros (óleo, ar e combustível) no prazo correto para evitar borra e desgaste",
      matchKeywords: ["óleo", "oleo", "filtro", "lubrific"],
    },
    {
      angle:
        "Revisão do sistema de freios: sinais de desgaste nas pastilhas, discos, nível do fluido de freio e ruídos ao frear",
      matchKeywords: ["freio", "pastilha", "disco"],
    },
    {
      angle:
        "Suspensão automotiva e barulhos ao passar em buracos: amortecedores, buchas, pivôs, bieletas e estabilidade nas curvas",
      matchKeywords: ["suspensão", "suspensao", "amortecedor", "barulho"],
    },
    {
      angle:
        "Sistema de embreagem e câmbio: pedal duro, embreagem patinando em subidas e dificuldade para engatar marchas",
      matchKeywords: ["embreagem", "câmbio", "cambio", "pedal"],
    },
    {
      angle:
        "Ar-condicionado automotivo: higienização de dutos, troca do filtro de cabine (antipólen) e eficiência na refrigeração",
      matchKeywords: ["ar-condicionado", "ar condicionado", "cabine", "higieniza"],
    },
    {
      angle:
        "Sistema de arrefecimento e radiador: importância do aditivo, limpeza, válvula termostática e prevenção de superaquecimento",
      matchKeywords: ["arrefecimento", "radiador", "superaquecimento", "aditivo", "água"],
    },
    {
      angle:
        "Injeção eletrônica e diagnóstico computadorizado por scanner: luz da injeção acesa no painel, falhas e consumo elevado de combustível",
      matchKeywords: ["injeção", "injecao", "scanner", "consumo", "painel"],
    },
    {
      angle:
        "Correia dentada e correia de acessórios: quando inspecionar e substituir preventivamente para proteger as válvulas do motor",
      matchKeywords: ["correia", "dentada", "tensor"],
    },
    {
      angle:
        "Alinhamento de direção, balanceamento de rodas e rodízio de pneus: como evitar o desgaste irregular dos pneus",
      matchKeywords: ["alinhamento", "balanceamento", "pneu", "volante"],
    },
    {
      angle:
        "Bateria automotiva, alternador e sistema elétrico: sinais de partida pesada e teste preventivo de carga",
      matchKeywords: ["bateria", "alternador", "elétric", "partida"],
    },
  ],
  petshop: [
    {
      angle:
        "Alimentação saudável e nutrição equilibrada para cães e gatos em cada fase da vida",
      matchKeywords: ["alimentação", "alimentacao", "ração", "nutrição"],
    },
    {
      angle:
        "Banho e tosa higiênica regular: saúde da pele, pelagem macia, corte de unhas e prevenção de nós",
      matchKeywords: ["banho", "tosa", "pelagem"],
    },
    {
      angle:
        "Cuidados dentários em cães e gatos: prevenção de tártaro, mau hálito e saúde bucal veterinária",
      matchKeywords: ["dent", "tártaro", "tartaro", "bucal", "hálito"],
    },
    {
      angle:
        "Calendário de vacinação e vermifugação em dia: proteção essencial contra viroses e doenças graves",
      matchKeywords: ["vacina", "vermifug", "imuniza"],
    },
    {
      angle:
        "Controle e prevenção de parasitas: pulgas, carrapatos e dermatites alérgicas no seu pet",
      matchKeywords: ["pulga", "carrapato", "parasita", "coceira"],
    },
    {
      angle:
        "Cuidados especiais com pets idosos (sênior): check-up veterinário preventivo, articulações e qualidade de vida",
      matchKeywords: ["idoso", "sênior", "senior", "articula"],
    },
    {
      angle:
        "Exercícios diários, passeios seguros e enriquecimento ambiental para reduzir a ansiedade do pet",
      matchKeywords: ["exercício", "passeio", "ansiedade", "brinquedo"],
    },
  ],
  barbearia: [
    {
      angle:
        "Corte degradê (fade) e visagismo masculino: como escolher o acabamento ideal para o seu formato de rosto",
      matchKeywords: ["degradê", "degrade", "fade", "visagismo"],
    },
    {
      angle:
        "Hidratação e alinhamento de barba com óleos essenciais e balm para fios macios e sem frizz",
      matchKeywords: ["hidratação", "alinhamento de barba", "óleo", "balm"],
    },
    {
      angle:
        "Barbaterapia com toalha quente e navalha: relaxamento e cuidado com a pele do rosto sem irritação",
      matchKeywords: ["barbaterapia", "toalha quente", "navalha"],
    },
    {
      angle:
        "Cuidados com o couro cabeludo masculino: controle de oleosidade, caspa e fortalecimento dos fios",
      matchKeywords: ["couro cabeludo", "oleosidade", "caspa", "queda"],
    },
    {
      angle:
        "Design de sobrancelha masculina, acabamento do pezinho e contorno da barba para um visual limpo",
      matchKeywords: ["sobrancelha", "pezinho", "contorno"],
    },
    {
      angle:
        "Corte social e executivo moderno: praticidade para o dia a dia de trabalho e eventos",
      matchKeywords: ["social", "executivo", "trabalho"],
    },
  ],
  estetica_saude: [
    {
      angle:
        "Limpeza de pele profunda e renovação celular para manter o rosto saudável e iluminado",
      matchKeywords: ["limpeza de pele", "rosto", "poros"],
    },
    {
      angle:
        "Cuidados diários pós-procedimento para prolongar a durabilidade e o brilho do seu resultado",
      matchKeywords: ["durabilidade", "pós", "manutenção"],
    },
    {
      angle:
        "Biossegurança, materiais esterilizados e atendimento personalizado com hora marcada",
      matchKeywords: ["biossegurança", "esteriliza", "segurança"],
    },
    {
      angle:
        "Protocolo de hidratação e revitalização rápida para eventos e ocasiões especiais",
      matchKeywords: ["revitaliza", "evento", "hidrata"],
    },
  ],
  confeitaria: [
    {
      angle:
        "Bolos artesanais personalizados para aniversários e comemorações especiais em família",
      matchKeywords: ["aniversário", "bolo", "personalizado"],
    },
    {
      angle:
        "Doces finos e brigadeiros gourmet feitos com chocolate nobre e ingredientes frescos",
      matchKeywords: ["brigadeiro", "doce", "chocolate"],
    },
    {
      angle:
        "Como planejar e encomendar o kit festa ideal de acordo com o número de convidados",
      matchKeywords: ["kit festa", "convidado", "encomenda"],
    },
  ],
};

/**
 * Seleciona um subtema do nicho que ainda NÃO foi abordado nos títulos anteriores
 */
function pickFreshSubtopicForNiche(
  bucketKey: string,
  existingTitles: string[]
): string {
  const subtopics = NICHE_ROTATING_SUBTOPICS[bucketKey] || [];
  if (subtopics.length === 0) {
    return "Destaque um diferencial prático e responda uma dúvida comum dos clientes da região (variando completamente dos títulos anteriores)";
  }

  const joinedTitles = existingTitles.join(" | ").toLowerCase();

  // Filtra subtemas cujas palavras-chave NÃO aparecem nos títulos anteriores
  const unusedSubtopics = subtopics.filter(
    (item) => !item.matchKeywords.some((kw) => joinedTitles.includes(kw.toLowerCase()))
  );

  const pool = unusedSubtopics.length > 0 ? unusedSubtopics : subtopics;
  const randomIndex = Math.floor(Math.random() * pool.length);
  return pool[randomIndex].angle;
}

/**
 * Curadoria ampla de imagens de alta definição por nicho e palavras-chave do post,
 * com ID único (`id`) para rastrear e impedir repetição de fotos já utilizadas pelo tenant.
 */
const NICHE_ILLUSTRATIVE_IMAGES: Record<
  string,
  Array<{ id: string; keywords: string[]; url: string }>
> = {
  restaurant: [
    {
      id: "rest-beer-happyhour",
      keywords: ["cerveja", "chopp", "happy hour", "long neck", "gelada", "drink"],
      url: "https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "rest-grill-steak",
      keywords: ["carne", "picanha", "chapa", "brasa", "churrasco", "espeto"],
      url: "https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "rest-petiscos-table",
      keywords: ["petisco", "porção", "porcao", "mesa", "amigos", "confraterniza"],
      url: "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "rest-beer-glasses",
      keywords: ["brinde", "fim de semana", "noite", "cervejaria", "bar"],
      url: "https://images.unsplash.com/photo-1575037614876-c38a4d44f5b8?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "rest-fries-appetizer",
      keywords: ["frito", "batata", "entrada", "crocante", "cardápio"],
      url: "https://images.unsplash.com/photo-1561758033-d89a9ad46330?auto=format&fit=crop&w=1280&q=80",
    },
  ],
  towing: [
    {
      id: "tow-roadside-rescue",
      keywords: ["guincho", "reboque", "socorro", "plataforma", "24h"],
      url: "https://images.unsplash.com/photo-1580273916550-e323be2ae537?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "tow-highway-assist",
      keywords: ["rodovia", "estrada", "pane", "acostamento", "resgate"],
      url: "https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "tow-car-battery",
      keywords: ["bateria", "elétrica", "motor", "emergência"],
      url: "https://images.unsplash.com/photo-1632823471565-1ecdf5c6da35?auto=format&fit=crop&w=1280&q=80",
    },
  ],
  car_dealership: [
    {
      id: "dealer-suv-showroom",
      keywords: ["suv", "seminovo", "estoque", "laudo", "procedência"],
      url: "https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "dealer-sedan-exec",
      keywords: ["sedan", "financiamento", "parcela", "executivo"],
      url: "https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "dealer-sports-lot",
      keywords: ["troca", "usado", "multimarcas", "garantia"],
      url: "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "dealer-pickup-4x4",
      keywords: ["picape", "diesel", "4x4", "revisão"],
      url: "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1280&q=80",
    },
  ],
  automotive: [
    {
      id: "auto-oil-engine",
      keywords: ["oleo", "filtro", "lubrific", "troca de oleo"],
      url: "https://images.unsplash.com/photo-1487754180451-c456f719a1fc?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-brakes-wheel",
      keywords: ["freio", "pastilha", "disco", "pinca", "fluido de freio"],
      url: "https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-suspension-lift",
      keywords: ["suspens", "amortecedor", "buchas", "pivo", "bieleta", "mola", "bandeja", "barulho", "alinhamento"],
      url: "https://images.unsplash.com/photo-1625047509168-a7026f36de04?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-scanner-diag",
      keywords: ["scanner", "diagnostic", "eletronic", "injecao", "painel", "eletric"],
      url: "https://images.unsplash.com/photo-1530046339160-ce3e530c7d2f?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-clutch-gearbox",
      keywords: ["embreagem", "cambio", "marcha", "transmissao", "plato", "pedal duro"],
      url: "https://images.unsplash.com/photo-1625047509168-a7026f36de04?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-ac-cooling",
      keywords: ["ar-condicionado", "ar condicionado", "cabine", "higieniza", "climatiza"],
      url: "https://images.unsplash.com/photo-1530046339160-ce3e530c7d2f?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-radiator-engine",
      keywords: ["arrefecimento", "radiador", "superaquecimento", "aditivo", "motor", "correia", "dentada", "cabecote"],
      url: "https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-tires-align",
      keywords: ["alinhamento", "balanceamento", "pneu", "roda", "direcao", "geometria", "cambagem"],
      url: "https://images.unsplash.com/photo-1578844251758-2f71da64c96f?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-battery-elec",
      keywords: ["bateria", "alternador", "eletric", "partida", "farol", "fusivel"],
      url: "https://images.unsplash.com/photo-1632823471565-1ecdf5c6da35?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-workshop-bay",
      keywords: ["oficina", "revisao", "manutencao", "check-up"],
      url: "https://images.unsplash.com/photo-1597762470488-3877b1f538c6?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "auto-mechanic-tools",
      keywords: ["mecanico", "ferramenta", "preventiva", "seguranca"],
      url: "https://images.unsplash.com/photo-1517524008697-84bbe3c3fd98?auto=format&fit=crop&w=1280&q=80",
    },
  ],
  barbearia: [
    {
      id: "barber-beard-trim",
      keywords: ["barba", "toalha", "navalha", "barbaterapia"],
      url: "https://images.unsplash.com/photo-1621607512214-68297480165e?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "barber-fade-cut",
      keywords: ["corte", "degradê", "fade", "cabelo"],
      url: "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "barber-classic-chair",
      keywords: ["social", "executivo", "cadeira", "estilo"],
      url: "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "barber-clippers-detail",
      keywords: ["pezinho", "sobrancelha", "contorno", "acabamento"],
      url: "https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "barber-hair-care",
      keywords: ["hidratação", "couro cabeludo", "óleo", "pomada"],
      url: "https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=1280&q=80",
    },
  ],
  petshop: [
    {
      id: "pet-cat-care",
      keywords: ["gato", "felino"],
      url: "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "pet-grooming-bath",
      keywords: ["banho", "tosa", "higiene", "pelagem"],
      url: "https://images.unsplash.com/photo-1516734212186-a967f81ad0d7?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "pet-vet-vaccine",
      keywords: ["veterin", "vacina", "consulta", "saúde", "check-up"],
      url: "https://images.unsplash.com/photo-1628009368231-7bb7cfcb0def?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "pet-happy-dogs",
      keywords: ["passeio", "exercício", "brincadeira"],
      url: "https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "pet-nutrition-bowl",
      keywords: ["alimentação", "ração", "nutrição", "dent", "tártaro"],
      url: "https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "pet-senior-golden",
      keywords: ["idoso", "sênior", "pulga", "carrapato", "parasita"],
      url: "https://images.unsplash.com/photo-1537151608828-ea2b11777ee8?auto=format&fit=crop&w=1280&q=80",
    },
  ],
  confeitaria: [
    {
      id: "bakery-cake-party",
      keywords: ["bolo", "festa", "aniversário"],
      url: "https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "bakery-sweets-choco",
      keywords: ["doce", "brigadeiro", "chocolate"],
      url: "https://images.unsplash.com/photo-1558961363-fa8fdf82db35?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "bakery-pastry-tart",
      keywords: ["torta", "encomenda", "artesanal"],
      url: "https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=1280&q=80",
    },
  ],
  estetica_saude: [
    {
      id: "beauty-salon-care",
      keywords: ["beleza", "salão", "procedimento"],
      url: "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "beauty-facial-skin",
      keywords: ["pele", "rosto", "limpeza", "facial", "hidrata"],
      url: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "beauty-spa-wellness",
      keywords: ["autoestima", "bem-estar", "revitaliza"],
      url: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=1280&q=80",
    },
  ],
  default: [
    {
      id: "default-biz-1",
      keywords: ["promoção", "desconto"],
      url: "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "default-biz-2",
      keywords: ["atendimento", "equipe"],
      url: "https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=1280&q=80",
    },
    {
      id: "default-biz-3",
      keywords: ["serviço", "qualidade"],
      url: "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1280&q=80",
    },
  ],
};

/**
 * Verifica se um item de imagem já foi utilizado nas URLs anteriores do tenant
 */
function isImageCandidateAlreadyUsed(
  candidate: { id: string; url: string },
  existingImages: string[]
): boolean {
  if (!existingImages || existingImages.length === 0) return false;
  const basePhotoIdMatch = candidate.url.match(/photo-[a-z0-9-]+/i);
  const basePhotoId = basePhotoIdMatch ? basePhotoIdMatch[0].toLowerCase() : "";

  return existingImages.some((usedUrl) => {
    const normUsed = (usedUrl || "").toLowerCase();
    if (!normUsed) return false;
    if (normUsed === candidate.url.toLowerCase()) return true;
    if (normUsed.includes(candidate.id.toLowerCase())) return true;
    if (basePhotoId && normUsed.includes(basePhotoId)) return true;
    return false;
  });
}

function selectCuratedImageForNicheAndTitle(
  bucketKey: string,
  postDescription: string,
  existingImages: string[] = [],
  preferredRealPhotos: string[] = []
): { id: string; url: string } {
  const normDesc = (postDescription || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  // 0. Se o estabelecimento (ex: restaurante/bar) possui fotos reais de pratos/produtos ainda não usadas, prioriza-as!
  if (preferredRealPhotos && preferredRealPhotos.length > 0) {
    const validReal = preferredRealPhotos.filter(
      (u) => typeof u === "string" && /^https?:\/\//i.test(u.trim())
    );
    const unusedReal = validReal.filter(
      (u) => !isImageCandidateAlreadyUsed({ id: "tenant-real", url: u }, existingImages)
    );
    const realPool = unusedReal.length > 0 ? unusedReal : validReal;
    if (realPool.length > 0) {
      const pickedReal = realPool[Math.floor(Math.random() * realPool.length)];
      return { id: "tenant-catalog", url: pickedReal };
    }
  }

  const allCandidates =
    NICHE_ILLUSTRATIVE_IMAGES[bucketKey] || NICHE_ILLUSTRATIVE_IMAGES.default;

  // Filtra primeiro apenas imagens que NUNCA foram usadas nos últimos 10 posts do tenant
  const unusedCandidates = allCandidates.filter(
    (c) => !isImageCandidateAlreadyUsed(c, existingImages)
  );

  const pool = unusedCandidates.length > 0 ? unusedCandidates : allCandidates;

  // 1. Tenta encontrar candidatos não usados que batem com as palavras-chave da descrição do post
  const keywordMatches = pool.filter(
    (item) =>
      item.keywords.length > 0 &&
      item.keywords.some((kw) => {
        const normKw = kw
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        return normDesc.includes(normKw);
      })
  );

  if (keywordMatches.length > 0) {
    const picked =
      keywordMatches[Math.floor(Math.random() * keywordMatches.length)];
    const seed = Math.random().toString(36).substring(2, 8);
    const sep = picked.url.includes("?") ? "&" : "?";
    return {
      id: picked.id,
      url: `${picked.url}${sep}v=${Date.now()}-${seed}`,
    };
  }

  // 2. Caso contrário, sorteia aleatoriamente entre as opções inéditas do nicho
  const picked = pool[Math.floor(Math.random() * pool.length)];
  const seed = Math.random().toString(36).substring(2, 8);
  const sep = picked.url.includes("?") ? "&" : "?";
  return {
    id: picked.id,
    url: `${picked.url}${sep}v=${Date.now()}-${seed}`,
  };
}

/**
 * Consulta os últimos 10 posts do tenant (suportando tanto 'tenant_posts' quanto 'posts')
 * e retorna títulos e URLs de imagens já publicados para deduplicação estrita.
 */
async function fetchTenantRecentPostsHistory(
  supabase: any,
  tenantId: string,
  extraTitles: string[] = [],
  extraImages: string[] = []
): Promise<{ existingTitles: string[]; existingImages: string[] }> {
  const titlesSet = new Set<string>();
  const imagesSet = new Set<string>();

  for (const t of extraTitles || []) {
    if (t && t.trim()) titlesSet.add(t.trim());
  }
  for (const img of extraImages || []) {
    if (img && img.trim()) imagesSet.add(img.trim());
  }

  try {
    const { data: tenantPosts } = await supabase
      .from("tenant_posts")
      .select("title, tags, image_url")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(10);

    const safeTenantTitles = (tenantPosts || []).map((p: any) => p?.title);
    for (const title of safeTenantTitles) {
      if (title) titlesSet.add(String(title).trim());
    }
    for (const p of tenantPosts || []) {
      if (p?.image_url) imagesSet.add(String(p.image_url).trim());
    }
  } catch {
    // prossegue silenciosamente
  }

  try {
    const { data: existingPosts } = await supabase
      .from("posts")
      .select("title, category, cover_image")
      .eq("tenant_id", tenantId)
      .order("created_at", { ascending: false })
      .limit(10);

    const existingTitlesFromPosts = (existingPosts || []).map((p: any) => p?.title);
    for (const title of existingTitlesFromPosts) {
      if (title) titlesSet.add(String(title).trim());
    }
    for (const p of existingPosts || []) {
      if (p?.cover_image) imagesSet.add(String(p.cover_image).trim());
    }
  } catch {
    // prossegue caso a tabela 'posts' seja representada por 'tenant_posts'
  }

  return {
    existingTitles: Array.from(titlesSet),
    existingImages: Array.from(imagesSet),
  };
}

/**
 * Fallback estruturado e calibrado por nicho caso a API do Gemini falhe no parse ou atinja timeout.
 * Garante que a requisição NUNCA falhe sem resposta e NUNCA repita títulos anteriores.
 */
function buildStructuredNicheFallbackPost(params: {
  bucketKey: string;
  businessName: string;
  targetCity: string;
  catalogItems: string[];
  freshSubtopic: string;
  existingTitles: string[];
}): {
  title: string;
  content: string;
  keywords: string;
  meta_description: string;
} {
  const bucketKey = params.bucketKey;
  const city = params.targetCity || "Brasília - DF";
  const name = params.businessName || "Nosso Estabelecimento";
  const usedLower = (params.existingTitles || []).map((t) => t.toLowerCase());
  const item1 = params.catalogItems[0] || "Carne de Sol na Chapa";
  const item2 = params.catalogItems[1] || "Picanha na Chapa";
  const item3 = params.catalogItems[2] || "Cerveja Gelada";

  const fallbackTemplates: Record<
    string,
    Array<{
      title: string;
      content: string;
      keywords: string;
      meta_description: string;
    }>
  > = {
    restaurant: [
      {
        title: `Happy Hour e Cerveja Gelada em ${city}: Venha pro ${name}`,
        content: `Nada melhor do que encerrar o dia com cerveja trincando, long necks selecionadas e petiscos feitos na hora para reunir os amigos em ${city}.\n\nNo ${name}, você aproveita porções caprichadas como ${item1} e ${item2}, com atendimento rápido direto na mesa via QR Code. Confira nosso cardápio digital e venha curtir hoje mesmo!`,
        keywords: `${name}, bar e petiscaria em ${city}, cerveja gelada ${city}, onde comer em ${city}, ${item1}`,
        meta_description: `Happy hour com cerveja gelada, ${item1} e petiscos em ${city} no ${name}. Veja o cardápio digital!`,
      },
      {
        title: `Destaque do Cardápio em ${city}: Experimente ${item1} no ${name}`,
        content: `Está procurando onde comer bem em ${city}? Nosso cardápio reúne receitas caprichadas e porções generosas perfeitas para dividir na mesa com quem você gosta.\n\nExperimente nossa ${item1}, além de ${item2} e ${item3}, sempre servidos na temperatura ideal. Abra nosso cardápio digital agora e escolha seus favoritos!`,
        keywords: `${item1}, ${item2}, onde comer em ${city}, bar e petiscaria em ${city}, ${name}`,
        meta_description: `Experimente ${item1} e ${item2} no ${name} em ${city}. Porções fartas e pedido rápido na mesa!`,
      },
      {
        title: `Fim de Semana e Confraternização em ${city} é no ${name}`,
        content: `Reúna a galera ou a família para curtir um ambiente descontraído, comida saborosa e bebidas sempre geladas em ${city}.\n\nNo ${name}, você pede direto da mesa pelo cardápio digital com QR Code sem enfrentar demora e aproveita destaques como ${item1} e ${item2}. Acesse o cardápio e venha aproveitar!`,
        keywords: `confraternização ${city}, bar em ${city}, cerveja gelada ${city}, petiscaria ${city}, ${name}`,
        meta_description: `Curta o fim de semana no ${name} em ${city} com porções fartas, cerveja gelada e cardápio digital na mesa.`,
      },
    ],
    towing: [
      {
        title: `Guincho e Socorro Veicular 24h em ${city}: Chegada Rápida`,
        content: `Ficou na mão com pane elétrica, bateria descarregada ou pneu furado em ${city}? Conte com o atendimento rápido 24 horas da ${name}.\n\nBasta enviar sua localização pelo WhatsApp para acionar nosso caminhão plataforma com total segurança para carros, SUVs e motos. Salve nosso contato e chame sempre que precisar!`,
        keywords: `guincho 24h ${city}, reboque ${city}, auto socorro ${city}, caminhão plataforma, ${name}`,
        meta_description: `Precisa de guincho 24h em ${city}? A ${name} oferece resgate veicular rápido em caminhão plataforma.`,
      },
      {
        title: `Transporte em Caminhão Plataforma em ${city}: Proteja seu Veículo`,
        content: `Em caso de pane mecânica ou acidente, o transporte em caminhão plataforma evita danos ao câmbio automático, suspensão e para-choque do seu carro.\n\nA ${name} atende ${city} e região 24 horas com cintas certificadas, agilidade e preço justo combinado antes da saída. Solicite seu guincho agora pelo WhatsApp!`,
        keywords: `caminhão plataforma ${city}, guincho para carro automático, socorro veicular ${city}, ${name}`,
        meta_description: `Transporte seguro em caminhão plataforma 24h em ${city}. Chame a ${name} no WhatsApp!`,
      },
    ],
    car_dealership: [
      {
        title: `Seminovos com Laudo Cautelar Aprovado em ${city}: Compre com Segurança`,
        content: `Comprar um carro seminovo exige tranquilidade e procedência comprovada. O laudo cautelar verifica a estrutura, histórico de leilão e documentação completa do veículo antes da entrega.\n\nNa ${name}, em ${city}, todos os veículos do estoque passam por revisão pré-entrega e contam com garantia de motor e câmbio. Confira nosso estoque online e simule seu financiamento agora!`,
        keywords: `seminovos ${city}, loja de carros ${city}, laudo cautelar aprovado, multimarcas ${city}, ${name}`,
        meta_description: `Compre seminovos com laudo cautelar aprovado e garantia em ${city} na ${name}. Veja o estoque e simule!`,
      },
      {
        title: `Financiamento em até 60x e Troca com Troco em ${city}`,
        content: `Quer trocar de carro sem burocracia? Avaliamos seu usado com transparência na troca e oferecemos financiamento facilitado com as melhores taxas e parcelas que cabem no seu orçamento.\n\nAcesse o estoque selecionado da ${name} em ${city} e faça uma simulação rápida pelo WhatsApp sem compromisso!`,
        keywords: `financiamento de carros ${city}, troca com troco ${city}, revenda de veículos ${city}, carros seminovos, ${name}`,
        meta_description: `Simule seu financiamento em até 60x e avalie seu usado na troca na ${name} em ${city}.`,
      },
    ],
    automotive: [
      {
        title: `Troca de Óleo e Filtros em ${city}: Proteja o Motor do Seu Carro`,
        content: `Manter a troca de óleo lubrificante e dos filtros de óleo, ar e combustível rigorosamente no prazo é o cuidado mais importante para evitar a formação de borra e o superaquecimento do motor.\n\nNa ${name}, em ${city}, utilizamos lubrificantes na especificação exata da montadora e realizamos uma checagem preventiva completa. Solicite seu orçamento rápido pela placa ou fale com nossa equipe no WhatsApp!`,
        keywords: `troca de óleo, revisão automotiva, filtro de óleo, oficina mecânica, ${city}`,
        meta_description: `Saiba quando trocar o óleo e os filtros do seu veículo em ${city} com a equipe da ${name}.`,
      },
      {
        title: `Sinais de Desgaste nos Freios: Faça sua Revisão em ${city}`,
        content: `Notou ruído metálico ao pisar no freio, pedal mais baixo ou trepidação no volante em frenagens? Esses sintomas indicam desgaste nas pastilhas, discos ou necessidade de substituição do fluido de freio.\n\nGaranta a segurança da sua família nas ruas e estradas: traga seu veículo até a ${name} em ${city} para uma inspeção técnica transparente do sistema de freios.`,
        keywords: `revisão de freios, pastilha de freio, disco de freio, segurança automotiva, ${city}`,
        meta_description: `Identifique sinais de desgaste nas pastilhas e discos de freio e agende uma avaliação em ${city}.`,
      },
      {
        title: `Barulho na Suspensão ao Passar em Buracos? Avaliação em ${city}`,
        content: `Estalos, batidas secas ou carro puxando para o lado são sinais de folga em amortecedores, buchas, bieletas ou pivôs da suspensão. Rodar com a suspensão comprometida acelera o desgaste dos pneus e reduz a estabilidade.\n\nNa ${name}, em ${city}, fazemos o diagnóstico completo de suspensão e direção para devolver o conforto e a segurança ao seu veículo.`,
        keywords: `suspensão automotiva, amortecedores, alinhamento, direção, ${city}`,
        meta_description: `Barulhos na suspensão ou direção instável? Confira como cuidar dos amortecedores e buchas em ${city}.`,
      },
      {
        title: `Sistema de Arrefecimento e Radiador: Evite Superaquecimento`,
        content: `O controle da temperatura do motor depende diretamente da água desmineralizada com aditivo na proporção correta, além de mangueiras e válvula termostática em perfeito estado.\n\nPrevina panes graves na estrada! A equipe da ${name} em ${city} realiza a limpeza e revisão completa do sistema de arrefecimento do seu carro com garantia e precisão.`,
        keywords: `arrefecimento, limpeza de radiador, aditivo de radiador, revisão preventiva, ${city}`,
        meta_description: `Evite o superaquecimento do motor com a revisão do sistema de arrefecimento e radiador em ${city}.`,
      },
      {
        title: `Embreagem Dura ou Patinando? Diagnóstico Especializado em ${city}`,
        content: `Se o pedal da embreagem está pesado, alto demais ou o motor sobe de giro sem ganhar velocidade nas subidas, o kit de embreagem pode estar no fim da vida útil.\n\nConte com a ${name} em ${city} para avaliar o sistema de transmissão e embreagem do seu veículo com orçamento transparente por placa.`,
        keywords: `kit de embreagem, câmbio automotivo, pedal duro, mecânica especializada, ${city}`,
        meta_description: `Pedal de embreagem duro ou patinando? Solicite um diagnóstico mecânico em ${city} com a ${name}.`,
      },
    ],
    petshop: [
      {
        title: `Banho e Tosa Higiênica em ${city}: Saúde e Bem-Estar para seu Pet`,
        content: `A higiene regular com produtos específicos para cães e gatos previne dermatites, elimina nós na pelagem e mantém seu melhor amigo sempre confortável e cheiroso.\n\nNa ${name}, em ${city}, cuidamos do seu pet com carinho, toalhas esterilizadas e profissionais apaixonados por animais. Agende o horário do seu pet!`,
        keywords: `banho e tosa, pet shop, higiene pet, cuidados com cães e gatos, ${city}`,
        meta_description: `Banho e tosa com carinho e segurança para cães e gatos em ${city} é na ${name}.`,
      },
      {
        title: `Cuidados Preventivos e Vacinação Pet em ${city}: Proteja quem Você Ama`,
        content: `Manter o calendário de vacinação, vermifugação e controle de pulgas e carrapatos em dia é essencial para garantir uma vida longa e saudável ao seu cão ou gato.\n\nConte com a equipe da ${name} em ${city} para orientar a rotina de saúde e nutrição ideal para o seu pet em todas as fases da vida.`,
        keywords: `saúde pet, vacinação animal, prevenção de pulgas, clínica pet, ${city}`,
        meta_description: `Mantenha a saúde, vacinação e prevenção do seu pet em dia com a ${name} em ${city}.`,
      },
    ],
    barbearia: [
      {
        title: `Corte Degradê e Barba Alinhada em ${city}: Estilo Impecável`,
        content: `Um corte bem executado e a barba hidratada com toalha quente fazem toda a diferença na sua apresentação pessoal no trabalho e nos momentos de lazer.\n\nNa ${name}, em ${city}, unimos técnicas modernas de visagismo e produtos premium. Reserve seu horário online sem filas!`,
        keywords: `barbearia, corte degradê, barba com toalha quente, estilo masculino, ${city}`,
        meta_description: `Agende seu corte degradê e alinhamento de barba com toalha quente na ${name} em ${city}.`,
      },
    ],
    default: [
      {
        title: `Atendimento Especializado em ${city}: Qualidade e Confiança`,
        content: `Cuidar de cada detalhe com transparência, pontualidade e materiais de alto padrão é o nosso compromisso diário com você.\n\nEntre em contato com a equipe da ${name} em ${city} e agende seu atendimento com praticidade pelo site ou WhatsApp!`,
        keywords: `atendimento especializado, serviços de qualidade, agendamento rápido, ${name}, ${city}`,
        meta_description: `Conheça os serviços especializados da ${name} em ${city} e agende seu atendimento.`,
      },
    ],
  };

  const candidates =
    fallbackTemplates[bucketKey] || fallbackTemplates.default;
  const unused = candidates.filter(
    (c) => !usedLower.includes(c.title.toLowerCase())
  );
  const pool = unused.length > 0 ? unused : candidates;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Server Action: Gera Post Semanal Otimizado para SEO Local com IA
 * Calibrado estritamente pelo nicho do tenant (tenant.name, tenant.niche, tenant.city e services)
 * com deduplicação estrita dos últimos 10 posts e imagens.
 */
export async function generateLocalSeoPost(
  params?: GeneratePostParams
): Promise<GeneratePostResult> {
  try {
    const { data: tenantContext, error: tenantError } =
      await getAuthenticatedTenant();
    if (tenantError || !tenantContext) {
      return {
        success: false,
        error: tenantError || "Sessão expirada. Faça login novamente.",
      };
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return {
        success: false,
        error: "GEMINI_API_KEY não configurada no servidor.",
      };
    }

    const tenantId = tenantContext.tenantId;
    const supabase = createAdminClient();

    // 1. Buscar dados completos do tenant, perfil, cardápio/serviços/produtos e histórico dos últimos 10 posts
    const [tenantRes, profileRes, servicesRes, menuItemsRes, productsRes, historyData] =
      await Promise.all([
        supabase
          .from("tenants")
          .select("*")
          .eq("id", tenantId)
          .maybeSingle(),
        supabase
          .from("tenant_profiles")
          .select("name, business_category, address, phone_whatsapp")
          .eq("tenant_id", tenantId)
          .maybeSingle(),
        supabase
          .from("services")
          .select("name")
          .eq("tenant_id", tenantId)
          .eq("is_active", true)
          .limit(10),
        supabase
          .from("menu_items")
          .select("name, image_url, category")
          .eq("tenant_id", tenantId)
          .order("created_at", { ascending: false })
          .limit(25),
        supabase
          .from("tenant_products")
          .select("name, image_url")
          .eq("tenant_id", tenantId)
          .limit(10),
        fetchTenantRecentPostsHistory(
          supabase,
          tenantId,
          params?.excludeTitles || [],
          params?.excludeImageUrls || []
        ),
      ]);

    const tenantRow = tenantRes.data || tenantContext.tenant;
    const profile = profileRes.data;
    const servicesData = servicesRes.data || [];
    const menuItemsData = menuItemsRes.data || [];
    const productsData = productsRes.data || [];
    const { existingTitles, existingImages } = historyData;

    const existingTitlesFormatted =
      existingTitles.length > 0
        ? existingTitles.map((t, idx) => `${idx + 1}. "${t}"`).join("\n")
        : "Nenhum post anterior registrado.";

    const selectedPillar =
      CONTENT_PILLARS.find((p) => p.id === params?.pillarId) ||
      CONTENT_PILLARS[Math.floor(Math.random() * CONTENT_PILLARS.length)];

    // 2. Captura dinâmica de tenant.name, nicho efetivo, cidade real e top 5 produtos/serviços
    const businessName =
      params?.businessName ||
      tenantRow?.name ||
      profile?.name ||
      "Nosso Estabelecimento";

    const resolvedNiche =
      params?.niche ||
      resolveTenantNiche(tenantRow) ||
      params?.businessCategory ||
      profile?.business_category ||
      "general";

    const bucketKey = resolveBucketKeyForNiche(
      resolvedNiche,
      businessName,
      profile?.business_category || params?.businessCategory
    );

    const targetCity = extractRealCity(
      params?.targetCity,
      tenantRow,
      profile?.address
    );

    const catalogNames = Array.from(
      new Set([
        ...(params?.servicesList || []),
        ...menuItemsData.map((m: any) => m?.name).filter(Boolean),
        ...productsData.map((p: any) => p?.name).filter(Boolean),
        ...servicesData.map((s: any) => s?.name).filter(Boolean),
      ])
    ).slice(0, 8);

    const top5CatalogItems = catalogNames.slice(0, 5);

    const realCatalogImageUrls = [
      ...menuItemsData.map((m: any) => m?.image_url).filter(Boolean),
      ...productsData.map((p: any) => p?.image_url).filter(Boolean),
    ].filter((u: string) => /^https?:\/\//i.test(String(u)));

    const nicheContext = getNichePromptInstructions(
      bucketKey,
      top5CatalogItems,
      targetCity,
      tenantRow?.slug
    );

    const customTitle =
      typeof params?.customTitle === "string" ? params.customTitle.trim() : "";
    const hasCustomTitle = customTitle.length > 0;

    // 3. Sorteia um subtema específico do nicho que ainda NÃO aparece nos existingTitles (quando não houver título manual)
    const freshSubtopic =
      customTitle ||
      params?.focusTopic ||
      pickFreshSubtopicForNiche(bucketKey, existingTitles);

    const randomGenerationSeed = `${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 8)}`;

    // 4. Prompt estrito em PT-BR (modo título manual vs. pilares automáticos)
    const prompt = hasCustomTitle
      ? `Gere uma publicação otimizada para SEO Local no Google ESTRITAMENTE sobre o título definido manualmente pelo usuário.
Semente de variação única: ${randomGenerationSeed}

TÍTULO OBRIGATÓRIO DEFINIDO PELO USUÁRIO (NÃO ALTERE O TEMA):
"${customTitle}"

DADOS REAIS DO ESTABELECIMENTO:
- Nome do Estabelecimento: ${businessName}
- Nicho Real: ${nicheContext.nicheLabel} (bucket: ${bucketKey})
- Cidade / Região Real: ${targetCity}
- Top Produtos / Pratos / Serviços Reais: ${nicheContext.defaultServices.join(", ")}

${nicheContext.domainGuidelines}

REGRAS ESTRITAS E OBRIGATÓRIAS DE SAÍDA:
1. Retorne APENAS um objeto JSON puro e válido, sem blocos markdown (\`\`\`json) e sem nenhuma frase antes ou depois do JSON.
2. O conteúdo deve ser 100% em Português do Brasil (PT-BR), com linguagem técnica e acessível adequada ao nicho ${nicheContext.nicheLabel}.
3. PROIBIDO desviar do tema "${customTitle}" ou usar placeholders genéricos como "sua cidade", "segmento de serviços", "[insira aqui]" ou textos em inglês. Sempre cite "${businessName}" e "${targetCity}".
4. O campo "title" deve repetir exatamente "${customTitle}".
5. O campo "content" deve ter entre 110 e 170 palavras divididas em 2 ou 3 parágrafos claros, explicando detalhadamente o assunto "${customTitle}", citando "${businessName}" em "${targetCity}" e chamando para "${nicheContext.defaultCtaLabel}".
6. O campo "keywords" deve conter 5 palavras-chave locais separadas por vírgula em PT-BR diretamente ligadas a "${customTitle}" e "${targetCity}".
7. O campo "meta_description" deve ter até 155 caracteres em PT-BR resumindo o artigo sobre "${customTitle}" em "${targetCity}" para o Google.

FORMATO EXATO DO JSON:
{
  "title": "${customTitle.replace(/"/g, '\\"')}",
  "content": "...",
  "keywords": "...",
  "meta_description": "..."
}`
      : `Gere uma publicação inédita e persuasiva de novidades/artigo otimizada para SEO Local no Google.
Semente de variação única: ${randomGenerationSeed}

DADOS REAIS DO ESTABELECIMENTO:
- Nome do Estabelecimento: ${businessName}
- Nicho Real: ${nicheContext.nicheLabel} (bucket: ${bucketKey})
- Cidade / Região Real: ${targetCity}
- Top Produtos / Pratos / Serviços Reais: ${nicheContext.defaultServices.join(", ")}
- Pilar Editorial: ${selectedPillar.name} (${selectedPillar.angleDescription})
- PAUTA / ÂNGULO OBRIGATÓRIO DESTE NOVO POST: ${freshSubtopic}

${nicheContext.domainGuidelines}

TEMAS JÁ PUBLICADOS (PROIBIDO REPETIR QUALQUER UM DELES):
${existingTitlesFormatted}

INSTRUÇÃO DE DIVERSIFICAÇÃO OBRIGATÓRIA:
- Escolha um ângulo e título 100% DIFERENTES de todos os itens listados em "TEMAS JÁ PUBLICADOS".
- Desenvolva especificamente a pauta "${freshSubtopic}", citando naturalmente os itens reais do estabelecimento quando pertinente.

REGRAS ESTRITAS E OBRIGATÓRIAS DE SAÍDA:
1. Retorne APENAS um objeto JSON puro e válido, sem blocos markdown (\`\`\`json) e sem nenhuma frase antes ou depois do JSON.
2. O conteúdo deve ser 100% em Português do Brasil (PT-BR) natural, humano e persuasivo.
3. PROIBIDO usar strings genéricas ou placeholders como "sua cidade", "segmento de serviços", "SEO Specialist", "Copywriter", "[insira aqui]" ou textos em inglês. Sempre escreva "${targetCity}" e "${businessName}".
4. O campo "title" deve ter entre 35 e 70 caracteres, em PT-BR, inédito e atrativo para clientes de ${targetCity}.
5. O campo "content" deve ter entre 110 e 170 palavras divididas em 2 ou 3 parágrafos claros, alinhados ao tom real de ${nicheContext.nicheLabel} e chamando para "${nicheContext.defaultCtaLabel}".
6. O campo "keywords" deve conter 5 palavras-chave locais separadas por vírgula em PT-BR (incluindo ${targetCity} e termos reais do nicho).
7. O campo "meta_description" deve ter até 155 caracteres em PT-BR resumindo o benefício do artigo para o Google.

FORMATO EXATO DO JSON:
{
  "title": "...",
  "content": "...",
  "keywords": "...",
  "meta_description": "..."
}`;

    const fallbackTemplate = hasCustomTitle
      ? {
          title: customTitle,
          content: `Se você busca atendimento especializado sobre ${customTitle} em ${targetCity}, a equipe da ${businessName} está preparada para oferecer diagnóstico preciso, transparência e alto padrão técnico em cada etapa.\n\nAtuando com foco em qualidade e agilidade no segmento de ${nicheContext.nicheLabel}, cuidamos de todos os detalhes com excelência para garantir segurança, durabilidade e tranquilidade para clientes de ${targetCity} e região.\n\nFale agora mesmo com a ${businessName} e solicite seu atendimento: ${nicheContext.defaultCtaLabel}.`,
          keywords: `${customTitle.toLowerCase()}, ${businessName.toLowerCase()}, ${nicheContext.nicheLabel.toLowerCase()} ${targetCity.toLowerCase()}, atendimento especializado ${targetCity.toLowerCase()}, orçamento ${targetCity.toLowerCase()}`,
          meta_description: `${customTitle} em ${targetCity} com a ${businessName}. Atendimento especializado, qualidade e agilidade para você.`,
        }
      : buildStructuredNicheFallbackPost({
          bucketKey,
          businessName,
          targetCity,
          catalogItems: top5CatalogItems,
          freshSubtopic,
          existingTitles,
        });

    let postData: Record<string, any> = fallbackTemplate;
    let sourceUsed: "gemini" | "fallback" = "gemini";

    try {
      const responseText = await generateContentWithGemini(prompt, {
        apiKey,
        temperature: 0.8,
        maxOutputTokens: 2048,
        responseMimeType: "application/json",
        timeoutMs: 11500,
      });

      // Limpeza obrigatória de delimitadores markdown antes do parse
      let cleanJson = (responseText || "")
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim();

      const firstBrace = cleanJson.indexOf("{");
      const lastBrace = cleanJson.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleanJson = cleanJson.substring(firstBrace, lastBrace + 1);
      }

      try {
        const parsed = JSON.parse(cleanJson);
        if (parsed && typeof parsed === "object" && parsed.title && parsed.content) {
          postData = parsed;
        } else {
          postData = extractValidJson(responseText, fallbackTemplate);
        }
      } catch (parseErr) {
        console.warn("[generateLocalSeoPost] JSON.parse falhou, usando parser/fallback:", parseErr);
        postData = extractValidJson(responseText, fallbackTemplate);
      }
    } catch (aiErr) {
      console.warn(
        "[generateLocalSeoPost] Timeout ou falha na API Gemini, utilizando fallback estruturado do nicho:",
        aiErr
      );
      postData = fallbackTemplate;
      sourceUsed = "fallback";
    }

    const parsedTitle = hasCustomTitle
      ? customTitle
      : enforceNoPlaceholders(
          sanitizeAiText(postData.title) || fallbackTemplate.title,
          targetCity,
          nicheContext.nicheLabel
        );

    const parsedContent = enforceNoPlaceholders(
      sanitizeAiText(postData.content) || fallbackTemplate.content,
      targetCity,
      nicheContext.nicheLabel
    );
    const rawKeywords =
      postData.keywords || postData.tags || fallbackTemplate.keywords;
    const parsedTags = enforceNoPlaceholders(
      typeof rawKeywords === "string"
        ? sanitizeAiText(rawKeywords)
        : Array.isArray(rawKeywords)
        ? rawKeywords.map((k: string) => sanitizeAiText(k)).join(", ")
        : fallbackTemplate.keywords,
      targetCity,
      nicheContext.nicheLabel
    );
    const parsedMetaDesc = enforceNoPlaceholders(
      sanitizeAiText(
        postData.meta_description ||
          postData.metaDescription ||
          fallbackTemplate.meta_description
      ),
      targetCity,
      nicheContext.nicheLabel
    ).slice(0, 160);

    // 5. Gera a imagem de capa usando a função centralizada generatePostCoverImage (mesmo fluxo de "Gerar/Trocar Imagem com IA")
    const coverResult = await generatePostCoverImage({
      title: parsedTitle,
      content: parsedContent,
      keywords: parsedTags,
      businessCategory: bucketKey,
      tenantId,
      tenantName: businessName,
      excludeImageUrls: existingImages,
      realCatalogImageUrls:
        bucketKey === "restaurant" ? realCatalogImageUrls : [],
      variationNonce: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    });

    const finalImageUrl =
      coverResult.imageUrl ||
      selectCuratedImageForNicheAndTitle(
        bucketKey,
        `${parsedTitle} ${parsedContent} ${freshSubtopic}`,
        existingImages,
        bucketKey === "restaurant" ? realCatalogImageUrls : []
      ).url;

    return {
      success: true,
      data: {
        title: parsedTitle,
        content: parsedContent,
        tags: parsedTags,
        metaDescription: parsedMetaDesc,
        ctaType: nicheContext.defaultCtaType,
        ctaLabel: nicheContext.defaultCtaLabel,
        ctaUrl: nicheContext.defaultCtaUrl,
        imageUrl: finalImageUrl,
        source: sourceUsed,
        pillar: hasCustomTitle ? undefined : selectedPillar.name,
      },
    };
  } catch (err: any) {
    const message =
      err instanceof Error
        ? err.message
        : "Erro inesperado ao gerar post de SEO.";
    console.error("[generateLocalSeoPost] Exceção:", err);
    return { success: false, error: message };
  }
}

/**
 * Server Action: Gera uma imagem ilustrativa com IA condizente com a descrição exata do novo post,
 * utilizando semente randômica e verificando o histórico de posts para NUNCA repetir foto.
 */
const VISUAL_PROMPT_NEGATIVE_RULES =
  "realistic editorial commercial photography, sharp focus, natural bright daylight, horizontal 16:9 aspect ratio, single cohesive real photograph, no text, no letters, no words, no numbers, no watermarks, no fake logos, no smartphones, no cell phones, no electronics, no abstract art, no collages, no split-screen, no artificial montages";

/**
 * Fallback determinístico em inglês que extrai o objeto/cena exata do artigo
 * quando a chamada de texto da LLM demorar ou falhar.
 */
function buildFallbackVisualPrompt(params: {
  title: string;
  content: string;
  tags: string;
  niche: string;
  chosenAngle: string;
}): string {
  const combined = `${params.title} ${params.content} ${params.tags}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (
    combined.includes("suspensao") ||
    combined.includes("amortecedor") ||
    combined.includes("mola") ||
    combined.includes("bandeja") ||
    combined.includes("bucha") ||
    combined.includes("pivo") ||
    combined.includes("bieleta") ||
    combined.includes("alinhamento") ||
    combined.includes("balanceamento") ||
    combined.includes("geometria")
  ) {
    return `Close-up realistic workshop photo of a car wheel suspension strut, coil spring, shock absorber and control arm bushings being inspected on a hydraulic lift in an auto repair shop, bright lighting, sharp focus, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (
    combined.includes("freio") ||
    combined.includes("pastilha") ||
    combined.includes("disco") ||
    combined.includes("pinça") ||
    combined.includes("pinca")
  ) {
    return `Close-up realistic workshop photo of a mechanic inspecting a car brake rotor disc and brake caliper on a lifted vehicle in a clean modern auto repair shop, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (
    combined.includes("embreagem") ||
    combined.includes("plato") ||
    combined.includes("pedal duro") ||
    combined.includes("cambio") ||
    combined.includes("transmissao")
  ) {
    return `Close-up realistic workshop photo of an automotive clutch pressure plate, friction disc and gearbox components on a workbench in an auto repair shop, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (
    combined.includes("oleo") ||
    combined.includes("lubrificante") ||
    combined.includes("filtro") ||
    combined.includes("motor")
  ) {
    return `Close-up realistic workshop photo of golden synthetic motor oil being poured into a car engine bay with new oil filter in a bright modern auto repair shop, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (
    combined.includes("correia") ||
    combined.includes("dentada") ||
    combined.includes("tensor") ||
    combined.includes("polia")
  ) {
    return `Close-up realistic workshop photo of an automotive mechanic inspecting an open car engine timing belt, tensioner pulleys and camshaft gears with precision tools in a bright auto repair shop, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (
    combined.includes("bateria") ||
    combined.includes("alternador") ||
    combined.includes("eletrica") ||
    combined.includes("scanner") ||
    combined.includes("injecao")
  ) {
    return `Close-up realistic workshop photo of an automotive technician using a digital diagnostic scanner and multimeter connected to an open car engine bay and battery terminals in a bright modern auto repair shop, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (
    combined.includes("ar-condicionado") ||
    combined.includes("ar condicionado") ||
    combined.includes("higienizacao") ||
    combined.includes("cabine")
  ) {
    return `Close-up realistic workshop photo of an automotive technician servicing a car air conditioning compressor, manifold pressure gauges and cabin filter connected to an open engine bay in an auto repair shop, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (
    combined.includes("arrefecimento") ||
    combined.includes("radiador") ||
    combined.includes("superaquecimento") ||
    combined.includes("aditivo")
  ) {
    return `Close-up realistic workshop photo of a mechanic inspecting an open car engine radiator cooling system, coolant reservoir and hoses in a bright modern auto repair shop, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (params.niche === "towing") {
    return `Realistic editorial photograph of a modern flatbed tow truck safely loading a passenger car on a city avenue during daylight, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (params.niche === "car_dealership") {
    return `Realistic editorial photograph of a polished modern pre-owned SUV parked in a bright contemporary automotive showroom, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (params.niche === "restaurant") {
    return `Close-up appetizing editorial food photography of freshly grilled Brazilian meat platter and cold draft beer on a warm wooden restaurant table, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  if (params.niche === "petshop") {
    return `Warm bright editorial photograph of a happy healthy dog receiving gentle grooming care from a professional veterinarian or groomer in a clean modern pet clinic, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
  }

  return `Realistic editorial commercial photograph directly illustrating "${params.title || "professional local service"}" for a ${params.niche} business, ${params.chosenAngle}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
}

const NICHE_VISUAL_CONTEXT: Record<string, string> = {
  automotive: "car, mechanic, auto repair shop, workshop, service",
  towing: "flatbed tow truck, roadside vehicle rescue, car towing service",
  car_dealership: "automotive dealership showroom, pre-owned car, vehicle sales",
  restaurant: "Brazilian restaurant and gastropub, freshly prepared dish, cold beverage",
  petshop: "veterinary clinic and pet shop, dog or cat care and grooming",
  barbearia: "modern barbershop, barber grooming, haircut and beard",
  confeitaria: "artisan bakery and patisserie, handmade cake and sweets",
  estetica_saude: "modern aesthetics and wellness clinic, professional skincare",
  general: "clean modern local service business, professional specialist",
};

/**
 * Remove termos fora do tema (celulares, eletrônicos, abstratos, montagens) e garante
 * que o prompt contenha palavras-chave obrigatórias do nicho (ex: car, mechanic, auto repair shop, workshop, service).
 */
function enforceNicheVisualContext(prompt: string, niche: string): string {
  const base = prompt
    .replace(/\b(smartphone|cell\s?phone|mobile\s?phone|iphone|laptop|abstract|collage|montage)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const lower = base.toLowerCase();
  const nicheContext = NICHE_VISUAL_CONTEXT[niche] || NICHE_VISUAL_CONTEXT.general;

  let withContext = base;
  if (niche === "automotive") {
    const requiredTokens = ["car", "mechanic", "auto repair shop", "workshop", "service"];
    const missingTokens = requiredTokens.filter((token) => !lower.includes(token));
    if (missingTokens.length > 0) {
      withContext = `${base}, ${missingTokens.join(", ")}`;
    }
  } else if (niche === "towing" && !/\b(tow|truck|car|vehicle|roadside)\b/i.test(lower)) {
    withContext = `Flatbed tow truck roadside car rescue: ${base}`;
  } else if (
    niche === "car_dealership" &&
    !/\b(car|suv|sedan|vehicle|automotive|showroom)\b/i.test(lower)
  ) {
    withContext = `Modern automotive dealership showroom pre-owned car: ${base}`;
  } else if (!lower.includes(nicheContext.split(",")[0].toLowerCase())) {
    withContext = `${base}, ${nicheContext}`;
  }

  const hasNoTextRule = /no text/i.test(withContext);
  return hasNoTextRule
    ? `${withContext}, realistic photo, horizontal 16:9, no watermarks, no fake logos, no smartphones, no abstract art, no collages`
    : `${withContext}, ${VISUAL_PROMPT_NEGATIVE_RULES}`;
}

/**
 * Visual Prompt & Search Query Builder: traduz Título + Conteúdo (500 chars) + Palavras-chave + Nicho
 * em uma única chamada Gemini retornando:
 *  - `visualPrompt`: prompt fotográfico 16:9 fiel para Google Imagen / Gemini Image API
 *  - `searchQuery`: termo exato em inglês com contexto obrigatório (ex: "car brake disc rotor replacement repair auto workshop")
 */
async function buildFaithfulVisualPromptWithGemini(params: {
  title: string;
  content: string;
  tags: string;
  niche: string;
  chosenAngle: string;
  variationNonce: string;
}): Promise<{ visualPrompt: string; searchQuery: string }> {
  const fallbackPrompt = buildFallbackVisualPrompt(params);
  const fallbackSearchQuery = buildStockPhotoSearchQuery(
    params.niche,
    params.title,
    params.content,
    params.tags
  );
  const contentSnippet = params.content.slice(0, 500);
  const mandatoryNicheContext =
    NICHE_VISUAL_CONTEXT[params.niche] || NICHE_VISUAL_CONTEXT.general;

  const builderInstruction = `You are an expert automotive & commercial photography art director.
Convert the following Portuguese blog post into a STRICT JSON object with two English fields:
1. "visualPrompt": ONE single, hyper-specific English close-up technical photography prompt (50 to 80 words) for Google Imagen / Gemini Image API showing the EXACT mechanical part open or the technical repair service being actively performed.
2. "searchQuery": ONE concise English photo search query (5 to 9 words) for stock photography APIs (Unsplash / Pexels).

POST DATA:
- Business Category / Niche: ${params.niche} (mandatory keywords: ${mandatoryNicheContext})
- Article Title: ${params.title || "(not provided)"}
- Article Content (first 700 chars): ${contentSnippet || "(not provided)"}
- SEO Keywords: ${params.tags || "(not provided)"}
- Composition & Lighting Direction (variation ${params.variationNonce}): ${params.chosenAngle}

MANDATORY TECHNICAL COMPONENT RULES (CRITICAL):
- NEVER describe an exterior parked car front view, car exterior bodywork, empty showroom, or idle parked car. ALWAYS focus tightly on the EXPOSED MECHANICAL PART or the MECHANIC PERFORMING THE TECHNICAL SERVICE.
- If the post mentions suspensão / amortecedores / buchas / pivôs / bieletas / alinhamento:
  MUST describe: "Close-up realistic workshop photo of a car wheel suspension strut, coil spring, shock absorber and control arm bushings being inspected on a hydraulic lift in an auto repair shop, bright lighting, sharp focus, 16:9, no text" (adapted with the requested camera angle/lighting variation).
- If the post mentions freios / pastilha / disco:
  MUST describe: "Close-up realistic workshop photo of a mechanic inspecting a car brake rotor disc and brake caliper on a lifted vehicle" (with workshop lighting and angle variation).
- If the post mentions embreagem / câmbio:
  MUST describe: "Close-up realistic workshop photo of an automotive clutch pressure plate, friction disc and gearbox components on a workbench".
- If the post mentions troca de óleo / motor / filtros:
  MUST describe: "Close-up realistic workshop photo of golden synthetic motor oil being poured into a car engine bay with new oil filter".
- If the post mentions ar-condicionado / bateria / injeção / outros temas:
  MUST describe the specific exposed component or diagnostic scanner/manifold equipment connected to an open car engine bay.

STRICT NEGATIVE RULES:
- Include mandatory niche keywords (${mandatoryNicheContext}).
- NO parked car front view, NO exterior car beauty shot, NO smartphones, NO cell phones, NO electronics, NO abstract art, NO collages, NO text, NO letters, NO watermarks, NO fake logos.
- Return ONLY valid JSON with keys "visualPrompt" and "searchQuery" in English.`;

  try {
    const rawResponse = await generateContentWithGemini(builderInstruction, {
      responseMimeType: "application/json",
      temperature: 0.65,
      maxOutputTokens: 320,
      timeoutMs: 8500,
    });

    const parsed = extractValidJson(rawResponse, {});
    const cleanedPrompt = String(parsed?.visualPrompt || "")
      .replace(/```[a-z]*\n?/gi, "")
      .replace(/```/g, "")
      .replace(/^["'\s]+|["'\s]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();

    const rawSearch = String(parsed?.searchQuery || "")
      .replace(/[^a-zA-Z0-9\s-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const finalSearchQuery =
      rawSearch.length >= 8
        ? params.niche === "automotive" &&
          !/\b(car|mechanic|auto|workshop|garage)\b/i.test(rawSearch)
          ? `car mechanic ${rawSearch} auto repair workshop`
          : rawSearch
        : fallbackSearchQuery;

    if (cleanedPrompt.length >= 25) {
      return {
        visualPrompt: enforceNicheVisualContext(cleanedPrompt, params.niche),
        searchQuery: finalSearchQuery,
      };
    }

    return {
      visualPrompt: enforceNicheVisualContext(fallbackPrompt, params.niche),
      searchQuery: finalSearchQuery,
    };
  } catch (err) {
    console.warn(
      "[buildFaithfulVisualPromptWithGemini] Usando fallback semântico em inglês:",
      err
    );
  }

  return {
    visualPrompt: enforceNicheVisualContext(fallbackPrompt, params.niche),
    searchQuery: fallbackSearchQuery,
  };
}

/**
 * Faz upload de uma imagem gerada para o Supabase Storage com nome único timestampado
 * (`post-image-${Date.now()}.jpg`) e query de cache-busting para nunca exibir imagem em cache.
 */
async function uploadGeneratedPostImageBuffer(params: {
  buffer: Buffer;
  contentType: string;
  tenantId: string;
  prefix: string;
  randomToken: string;
}): Promise<string | null> {
  const adminSupabase = createAdminClient();
  const timestamp = Date.now();
  const ext = params.contentType.includes("webp")
    ? "webp"
    : params.contentType.includes("png")
    ? "png"
    : "jpg";
  const filePath = `posts/${params.tenantId}/post-image-${timestamp}-${params.prefix}-${params.randomToken}.${ext}`;

  const { error: upErr } = await adminSupabase.storage
    .from("establishment-photos")
    .upload(filePath, params.buffer, {
      contentType: params.contentType,
      cacheControl: "0",
      upsert: true,
    });

  if (upErr) {
    console.warn("[uploadGeneratedPostImageBuffer] Falha no upload:", upErr);
    return null;
  }

  const { data: pubData } = adminSupabase.storage
    .from("establishment-photos")
    .getPublicUrl(filePath);

  if (!pubData?.publicUrl) return null;

  const sep = pubData.publicUrl.includes("?") ? "&" : "?";
  return `${pubData.publicUrl}${sep}v=${timestamp}`;
}

/**
 * Gera uma imagem fotográfica usando a API oficial do Google (Imagen 3/4 `:predict`
 * ou Gemini Image `:generateContent` com `responseModalities: ["IMAGE"]`) usando `GEMINI_API_KEY`.
 */
async function generateImageWithGoogleOfficialApi(params: {
  apiKey: string;
  visualPrompt: string;
  tenantId: string;
  randomToken: string;
  totalBudgetMs?: number;
}): Promise<string | null> {
  const { apiKey, visualPrompt, tenantId, randomToken } = params;
  const totalBudgetMs = params.totalBudgetMs ?? 28000;
  const startedAt = Date.now();

  // Tentativa 1: Google Imagen API (:predict)
  const imagenModels = ["imagen-3.0-generate-002", "imagen-4.0-generate-001"];
  for (const imagenModel of imagenModels) {
    const remainingMs = totalBudgetMs - (Date.now() - startedAt);
    if (remainingMs <= 3000) break;

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Math.min(remainingMs, 11000)
    );
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${imagenModel}:predict?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            instances: [{ prompt: visualPrompt }],
            parameters: {
              sampleCount: 1,
              aspectRatio: "16:9",
              outputOptions: { mimeType: "image/jpeg" },
            },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json().catch(() => null);
        const b64 =
          data?.predictions?.[0]?.bytesBase64Encoded ||
          data?.predictions?.[0]?.bytesBase64;

        if (typeof b64 === "string" && b64.length > 1000) {
          const buffer = Buffer.from(b64, "base64");
          const uploadedUrl = await uploadGeneratedPostImageBuffer({
            buffer,
            contentType: "image/jpeg",
            tenantId,
            prefix: "ai-imagen",
            randomToken,
          });
          if (uploadedUrl) {
            return uploadedUrl;
          }
        }
      } else {
        const errBody = await res.text().catch(() => "");
        console.warn(
          `[generateImageWithGoogleOfficialApi] ${imagenModel} retornou HTTP ${res.status}:`,
          errBody.slice(0, 220)
        );
      }
    } catch (err) {
      console.warn(
        `[generateImageWithGoogleOfficialApi] ${imagenModel} indisponível:`,
        err
      );
    } finally {
      clearTimeout(timer);
    }
  }

  // Tentativa 2: Google Gemini Image Generation (:generateContent com responseModalities: ["IMAGE"])
  const geminiImageModels = [
    "gemini-2.5-flash-image",
    "gemini-2.0-flash-exp-image-generation",
    "gemini-2.0-flash-exp",
  ];
  const geminiPrompt = `Generate a single bright, sharp, realistic horizontal 16:9 close-up technical workshop photograph focusing on the exposed mechanical part or service being performed (never a parked car exterior front view). Natural bright lighting, high detail, no text, no letters, no watermarks, no logos. Scene: ${visualPrompt}`;

  for (const geminiModel of geminiImageModels) {
    const remainingMs = totalBudgetMs - (Date.now() - startedAt);
    if (remainingMs <= 3000) break;

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      Math.min(remainingMs, 13000)
    );
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: geminiPrompt }] }],
            generationConfig: {
              responseModalities: ["TEXT", "IMAGE"],
            },
          }),
        }
      );

      if (res.ok) {
        const data = await res.json().catch(() => null);
        const parts: any[] = data?.candidates?.[0]?.content?.parts || [];
        const imagePart = parts.find(
          (p) =>
            (typeof p?.inlineData?.data === "string" && p.inlineData.data.length > 1000) ||
            (typeof p?.inline_data?.data === "string" && p.inline_data.data.length > 1000)
        );

        const b64: string | undefined =
          imagePart?.inlineData?.data || imagePart?.inline_data?.data;
        const mimeType: string =
          imagePart?.inlineData?.mimeType ||
          imagePart?.inline_data?.mime_type ||
          "image/png";

        if (b64) {
          const buffer = Buffer.from(b64, "base64");
          const uploadedUrl = await uploadGeneratedPostImageBuffer({
            buffer,
            contentType: mimeType,
            tenantId,
            prefix: "ai-gemini",
            randomToken,
          });
          if (uploadedUrl) {
            return uploadedUrl;
          }
        }
      } else {
        const errBody = await res.text().catch(() => "");
        console.warn(
          `[generateImageWithGoogleOfficialApi] ${geminiModel} retornou HTTP ${res.status}:`,
          errBody.slice(0, 220)
        );
      }
    } catch (err) {
      console.warn(
        `[generateImageWithGoogleOfficialApi] ${geminiModel} indisponível:`,
        err
      );
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

/**
 * Busca uma foto real em alta resolução nas APIs Pexels ou Unsplash caso haja chave configurada no .env.
 */
async function fetchRealStockPhotoFromEnvApis(params: {
  query: string;
  excludeImageUrls: string[];
}): Promise<{ id: string; url: string } | null> {
  const cleanQuery = params.query.replace(/[^a-zA-Z0-9\s-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!cleanQuery) return null;

  const pexelsKey = process.env.PEXELS_API_KEY;
  if (pexelsKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(
        `https://api.pexels.com/v1/search?query=${encodeURIComponent(cleanQuery)}&orientation=landscape&per_page=8`,
        {
          headers: { Authorization: pexelsKey },
          signal: controller.signal,
        }
      );
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const photos: any[] = Array.isArray(data?.photos) ? data.photos : [];
        const unused = photos.filter((p) => {
          const url = String(p?.src?.large2x || p?.src?.large || "");
          return (
            url &&
            !isImageCandidateAlreadyUsed({ id: `pexels-${p.id}`, url }, params.excludeImageUrls)
          );
        });
        const pool = unused.length > 0 ? unused : photos;
        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)];
          const url = String(picked?.src?.large2x || picked?.src?.large || "");
          if (url) {
            return { id: `pexels-${picked.id || Date.now()}`, url };
          }
        }
      }
    } catch (err) {
      console.warn("[fetchRealStockPhotoFromEnvApis] Pexels indisponível:", err);
    } finally {
      clearTimeout(timer);
    }
  }

  const unsplashKey = process.env.UNSPLASH_ACCESS_KEY;
  if (unsplashKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(
        `https://api.unsplash.com/search/photos?query=${encodeURIComponent(cleanQuery)}&orientation=landscape&per_page=8`,
        {
          headers: { Authorization: `Client-ID ${unsplashKey}` },
          signal: controller.signal,
        }
      );
      if (res.ok) {
        const data = await res.json().catch(() => null);
        const results: any[] = Array.isArray(data?.results) ? data.results : [];
        const unused = results.filter((p) => {
          const url = String(p?.urls?.regular || p?.urls?.full || "");
          return (
            url &&
            !isImageCandidateAlreadyUsed({ id: `unsplash-${p.id}`, url }, params.excludeImageUrls)
          );
        });
        const pool = unused.length > 0 ? unused : results;
        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)];
          const url = String(picked?.urls?.regular || picked?.urls?.full || "");
          if (url) {
            return { id: `unsplash-${picked.id || Date.now()}`, url };
          }
        }
      }
    } catch (err) {
      console.warn("[fetchRealStockPhotoFromEnvApis] Unsplash indisponível:", err);
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

/**
 * Monta uma consulta curta em inglês para busca de foto real (Pexels/Unsplash) baseada no tema do post.
 */
function buildStockPhotoSearchQuery(
  niche: string,
  title: string,
  content: string,
  tags: string
): string {
  const combined = `${title} ${content} ${tags}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (niche === "automotive") {
    if (/(freio|pastilha|disco|pinca)/.test(combined)) return "car brake disc mechanic workshop";
    if (/(embreagem|cambio|transmissao|plato)/.test(combined)) return "car gearbox clutch mechanic repair";
    if (/(suspens|amortecedor|mola|pivo|bandeja)/.test(combined)) return "car suspension mechanic lift workshop";
    if (/(oleo|filtro|lubrific)/.test(combined)) return "car engine oil change mechanic";
    if (/(ar-condicionado|ar condicionado|cabine|higieniza)/.test(combined)) return "car interior air conditioning service";
    if (/(alinhamento|balanceamento|pneu|roda|geometria)/.test(combined)) return "car tire wheel alignment workshop";
    if (/(bateria|alternador|eletric|scanner|injecao)/.test(combined)) return "car battery diagnostic scanner mechanic";
    if (/(motor|radiador|arrefecimento|correia)/.test(combined)) return "car engine repair mechanic workshop";
    return "automotive mechanic repair workshop";
  }

  if (niche === "towing") return "flatbed tow truck roadside car";
  if (niche === "car_dealership") return "modern car dealership showroom";
  if (niche === "restaurant") return "brazilian restaurant grilled food";
  if (niche === "petshop") return "dog grooming veterinary clinic";
  if (niche === "barbearia") return "modern barbershop haircut";
  return "modern local business service";
}

export interface GeneratePostCoverImageInput {
  title?: string;
  content?: string;
  keywords?: string;
  tags?: string;
  businessCategory?: string;
  niche?: string;
  tenantId: string;
  tenantName?: string;
  excludeImageUrls?: string[];
  realCatalogImageUrls?: string[];
  variationNonce?: string | number;
  angleVariation?: string;
}

/**
 * Função centralizada ÚNICA de geração de imagem de capa para Posts & SEO.
 * Utilizada por "Criar Post Semanal com IA", "Preencher Campos com IA",
 * "Gerar Imagem com IA" e "Trocar com IA".
 */
export async function generatePostCoverImage(
  input: GeneratePostCoverImageInput
): Promise<{
  success: boolean;
  imageUrl?: string;
  visualPrompt?: string;
  error?: string;
}> {
  try {
    const postTitle = (input.title || "").trim();
    const postContent = (input.content || "").trim().slice(0, 700);
    const postKeywords = (input.keywords || input.tags || "").trim();

    if (!postTitle && !postContent) {
      return {
        success: false,
        error:
          "Preencha o título ou o conteúdo da publicação (ou gere o texto com IA) antes de gerar a imagem.",
      };
    }

    const tenantId = input.tenantId;
    const supabase = createAdminClient();
    const bucketKey = resolveBucketKeyForNiche(
      input.businessCategory || input.niche || "general",
      input.tenantName
    );

    const randomToken = Math.random().toString(36).substring(2, 8);
    const variationNonce = String(input.variationNonce || Date.now());

    const visualAngles = [
      "macro close-up technical shot focusing tightly on the exposed mechanical component, bright LED workshop lighting, shallow depth of field",
      "over-the-shoulder mechanic hands-on repair shot with wrench/inspection tools on the exact part, crisp clean natural workshop light",
      "low-angle under-lift inspection close-up showing the mechanical assembly in sharp focus, bright even overhead bay lighting",
      "45-degree workbench/engine-bay technical photography angle highlighting metallic texture and precision details, crisp daylight contrast",
      "side-profile documentary close-up of the technician testing the component with diagnostic tools, bright clean service bay background blur",
    ];
    const chosenAngle =
      (input.angleVariation && input.angleVariation.trim()) ||
      visualAngles[Math.floor(Math.random() * visualAngles.length)];

    // 1. Tradução Semântica para Prompt Fotográfico + Termo de Busca Real em Inglês com contexto automotivo obrigatório
    const { visualPrompt, searchQuery: geminiSearchQuery } =
      await buildFaithfulVisualPromptWithGemini({
        title: postTitle,
        content: postContent,
        tags: postKeywords,
        niche: bucketKey,
        chosenAngle,
        variationNonce,
      });

    const apiKey = process.env.GEMINI_API_KEY;

    // 2. Motor Principal: Google Imagen (imagen-3.0-generate-002 / 4.0) + Gemini Image API (responseModalities: ["IMAGE"])
    if (apiKey) {
      const googleImageUrl = await generateImageWithGoogleOfficialApi({
        apiKey,
        visualPrompt,
        tenantId,
        randomToken,
      });

      if (googleImageUrl) {
        return {
          success: true,
          imageUrl: googleImageUrl,
          visualPrompt,
        };
      }
    }

    // 3. Fallback Seguro com Fotos Reais (sem marcas d'água externas):
    //    (a) API real Pexels/Unsplash se houver chave no .env
    //    (b) Dicionário interno curado mapeado por tema automotivo/nicho sem repetir imagens anteriores
    let existingImages = input.excludeImageUrls || [];
    let realMenuPhotos = input.realCatalogImageUrls || [];

    if (existingImages.length === 0 || (bucketKey === "restaurant" && realMenuPhotos.length === 0)) {
      const [historyRes, menuPhotosRes] = await Promise.all([
        fetchTenantRecentPostsHistory(supabase, tenantId, [], existingImages),
        bucketKey === "restaurant"
          ? supabase
              .from("menu_items")
              .select("image_url")
              .eq("tenant_id", tenantId)
              .not("image_url", "is", null)
              .limit(20)
          : Promise.resolve({ data: [] as any[] }),
      ]);
      existingImages = historyRes.existingImages;
      if (bucketKey === "restaurant" && realMenuPhotos.length === 0) {
        realMenuPhotos = ((menuPhotosRes as any)?.data || [])
          .map((m: any) => m?.image_url)
          .filter((u: any) => typeof u === "string" && /^https?:\/\//i.test(u));
      }
    }

    const stockQuery =
      geminiSearchQuery ||
      buildStockPhotoSearchQuery(
        bucketKey,
        postTitle,
        postContent,
        postKeywords
      );
    const stockApiCandidate = await fetchRealStockPhotoFromEnvApis({
      query: stockQuery,
      excludeImageUrls: existingImages,
    });

    const exactPostDescription = [postTitle, postContent, postKeywords]
      .filter(Boolean)
      .join(" — ")
      .slice(0, 500);

    const selectedCandidate =
      stockApiCandidate ||
      selectCuratedImageForNicheAndTitle(
        bucketKey,
        exactPostDescription || bucketKey,
        existingImages,
        bucketKey === "restaurant" ? realMenuPhotos : []
      );

    const dlController = new AbortController();
    const dlTimer = setTimeout(() => dlController.abort(), 5000);
    try {
      const imgResponse = await fetch(selectedCandidate.url, {
        signal: dlController.signal,
      });
      if (imgResponse.ok) {
        const arrayBuffer = await imgResponse.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const uploadedUrl = await uploadGeneratedPostImageBuffer({
          buffer,
          contentType: "image/jpeg",
          tenantId,
          prefix: selectedCandidate.id,
          randomToken,
        });
        if (uploadedUrl) {
          clearTimeout(dlTimer);
          return {
            success: true,
            imageUrl: uploadedUrl,
            visualPrompt,
          };
        }
      }
    } catch (storageErr) {
      console.warn(
        "[generatePostCoverImage] Retornando URL direta com cache busting:",
        storageErr
      );
    } finally {
      clearTimeout(dlTimer);
    }

    const cacheBust = Date.now();
    const sep = selectedCandidate.url.includes("?") ? "&" : "?";
    return {
      success: true,
      imageUrl: `${selectedCandidate.url}${sep}v=${cacheBust}`,
      visualPrompt,
    };
  } catch (err: any) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Não foi possível gerar a imagem com IA.",
    };
  }
}

/**
 * Server Action autenticada que delega para a função centralizada `generatePostCoverImage`.
 */
export async function generatePostCoverImageAction(input?: {
  title?: string;
  content?: string;
  keywords?: string;
  tags?: string;
  businessCategory?: string;
  niche?: string;
  excludeImageUrls?: string[];
  variationNonce?: string | number;
  angleVariation?: string;
}): Promise<{
  success: boolean;
  imageUrl?: string;
  visualPrompt?: string;
  error?: string;
}> {
  const { data: tenantContext, error: tenantError } =
    await getAuthenticatedTenant();
  if (tenantError || !tenantContext) {
    return {
      success: false,
      error: tenantError || "Sessão expirada. Faça login novamente.",
    };
  }

  return generatePostCoverImage({
    title: input?.title,
    content: input?.content,
    keywords: input?.keywords || input?.tags,
    businessCategory:
      input?.businessCategory ||
      input?.niche ||
      resolveTenantNiche(tenantContext.tenant) ||
      "general",
    tenantId: tenantContext.tenantId,
    tenantName: tenantContext.tenant?.name,
    excludeImageUrls: input?.excludeImageUrls,
    variationNonce: input?.variationNonce,
    angleVariation: input?.angleVariation,
  });
}

/**
 * Server Action: Faz upload da foto de capa do post (comprimida no cliente via Canvas)
 * diretamente para o bucket 'establishment-photos' dentro da pasta 'posts/'.
 */
export async function uploadPostCoverPhotoAction(
  formData: FormData
): Promise<{
  success: boolean;
  imageUrl?: string;
  error?: string;
}> {
  try {
    const { data: tenantContext, error: tenantError } =
      await getAuthenticatedTenant();
    if (tenantError || !tenantContext?.tenantId) {
      return {
        success: false,
        error: tenantError || "Sessão expirada. Faça login novamente.",
      };
    }

    const file = formData.get("file") as File | null;
    if (!file || typeof file.arrayBuffer !== "function") {
      return { success: false, error: "Arquivo de imagem inválido." };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const ext = file.type === "image/webp" ? "webp" : "jpg";
    const randomSuffix = Math.random().toString(36).slice(2, 8);
    const filePath = `posts/${tenantContext.tenantId}-${Date.now()}-${randomSuffix}.${ext}`;

    const adminSupabase = createAdminClient();
    const { error: uploadErr } = await adminSupabase.storage
      .from("establishment-photos")
      .upload(filePath, buffer, {
        contentType: file.type || "image/jpeg",
        upsert: true,
      });

    if (uploadErr) {
      console.error("[uploadPostCoverPhotoAction] Erro storage:", uploadErr);
      return {
        success: false,
        error: "Falha ao salvar imagem no bucket establishment-photos.",
      };
    }

    const { data: publicUrlData } = adminSupabase.storage
      .from("establishment-photos")
      .getPublicUrl(filePath);

    return {
      success: true,
      imageUrl: publicUrlData.publicUrl,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao enviar foto do post.",
    };
  }
}

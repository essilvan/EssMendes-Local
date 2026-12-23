import { isAutomotiveDomainNiche } from "@/utils/tenant-url";

export type ReviewCardIconKey =
  | "Wrench"
  | "Cog"
  | "Car"
  | "Gauge"
  | "Utensils"
  | "Pizza"
  | "Flame"
  | "Coffee"
  | "Scissors"
  | "Sparkles"
  | "User"
  | "PawPrint"
  | "Heart"
  | "Stethoscope"
  | "Award"
  | "Star";

export interface ReviewCardTheme {
  nicheKey: "automotive" | "restaurant" | "barbearia" | "petshop" | "default";
  darkBg: string;
  lightBg: string;
  accentColor: string;
  accentTextColor: string;
  accentSubTextColor: string;
  defaultSubtitle: string;
  sideIcons: [
    ReviewCardIconKey,
    ReviewCardIconKey,
    ReviewCardIconKey,
    ReviewCardIconKey
  ];
}

function normalizeText(raw?: string | null): string {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function isLightHexColor(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.56;
}

/**
 * Dicionário dinâmico de tema, cores e ícones laterais por nicho para o Display de Avaliação no Google.
 */
export function getReviewCardTheme(
  niche?: string | null,
  primaryColor?: string | null,
  businessCategory?: string | null,
  companyName?: string | null
): ReviewCardTheme {
  const normNiche = normalizeText(niche);
  const normCat = normalizeText(businessCategory);
  const combined = `${normNiche} ${normCat}`.trim();
  const cleanCategory =
    businessCategory &&
    businessCategory.trim() &&
    !/^(servicos locais|servicos|general|default)$/i.test(businessCategory.trim())
      ? businessCategory.trim().toUpperCase()
      : "";

  // 1. Automotivo / Oficina / Auto Center
  if (isAutomotiveDomainNiche(combined, companyName)) {
    const isDealership = /(dealership|concessionaria|multimarcas|seminov|veiculo)/.test(
      combined
    );
    return {
      nicheKey: "automotive",
      darkBg: "#0F172A",
      lightBg: "#FFFFFF",
      accentColor: "#F59E0B",
      accentTextColor: "#0F172A",
      accentSubTextColor: "rgba(15, 23, 42, 0.85)",
      defaultSubtitle:
        cleanCategory || (isDealership ? "VEÍCULOS & MULTIMARCAS" : "OFICINA MECÂNICA"),
      sideIcons: ["Wrench", "Cog", "Car", "Gauge"],
    };
  }

  // 2. Restaurante / Pizzaria / Bar / Gastronomia
  if (
    /(restaur|pizz|bar\b|burger|hamburg|churrasc|espet|gastron|lanchon|food|bistro|padaria|confeit|cafe)/.test(
      combined
    )
  ) {
    const isPizza = /pizz/.test(combined);
    const accent = isPizza ? "#DC2626" : "#EA580C";
    return {
      nicheKey: "restaurant",
      darkBg: "#1C1917",
      lightBg: "#FFFFFF",
      accentColor: accent,
      accentTextColor: "#FFFFFF",
      accentSubTextColor: "rgba(255, 255, 255, 0.92)",
      defaultSubtitle:
        cleanCategory || (isPizza ? "PIZZARIA" : "RESTAURANTE & GASTRONOMIA"),
      sideIcons: ["Utensils", "Pizza", "Flame", "Coffee"],
    };
  }

  // 3. Barbearia / Salão / Estética / Beleza
  if (/(barbear|barber|salao|cabel|estetica|beleza|spa|manicur)/.test(combined)) {
    return {
      nicheKey: "barbearia",
      darkBg: "#111827",
      lightBg: "#FFFFFF",
      accentColor: "#D97706",
      accentTextColor: "#0F172A",
      accentSubTextColor: "rgba(15, 23, 42, 0.85)",
      defaultSubtitle:
        cleanCategory ||
        (/(barbear|barber)/.test(combined) ? "BARBEARIA" : "SALÃO & ESTÉTICA"),
      sideIcons: ["Scissors", "Sparkles", "User", "Sparkles"],
    };
  }

  // 4. Pet Shop / Clínica Veterinária
  if (/(pet|veterin|banho|tosa|cao|gato|animal)/.test(combined)) {
    return {
      nicheKey: "petshop",
      darkBg: "#0F172A",
      lightBg: "#F8FAFC",
      accentColor: "#0D9488",
      accentTextColor: "#FFFFFF",
      accentSubTextColor: "rgba(255, 255, 255, 0.92)",
      defaultSubtitle: cleanCategory || "PET SHOP & VETERINÁRIA",
      sideIcons: ["PawPrint", "Heart", "Stethoscope", "PawPrint"],
    };
  }

  // 5. Padrão (outros nichos) — usa primary_color configurada do tenant ou #F59E0B
  const fallbackAccent =
    primaryColor && /^#[0-9a-fA-F]{6}$/.test(primaryColor.trim())
      ? primaryColor.trim()
      : "#F59E0B";
  const lightAccent = isLightHexColor(fallbackAccent);

  return {
    nicheKey: "default",
    darkBg: "#0F172A",
    lightBg: "#FFFFFF",
    accentColor: fallbackAccent,
    accentTextColor: lightAccent ? "#0F172A" : "#FFFFFF",
    accentSubTextColor: lightAccent
      ? "rgba(15, 23, 42, 0.85)"
      : "rgba(255, 255, 255, 0.92)",
    defaultSubtitle: cleanCategory || "ATENDIMENTO ESPECIALIZADO",
    sideIcons: ["Sparkles", "Award", "Heart", "Star"],
  };
}

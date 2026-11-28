import type { TenantProduct } from "@/types";

export interface ParsedVehicleData {
  brandModel: string;
  version: string;
  category: string;
  categoryNorm: "SUVs" | "Sedans" | "Hatches" | "Picapes" | "Utilitários" | "Outros";
  year: string;
  km: string;
  transmission: "Automático" | "Manual" | "CVT";
  fuel: string;
  notes: string;
  cleanDescription: string;
  galleryImages: string[];
}

const GALLERY_TAG_REGEX = /\n?<!--GALLERY:(\[[\s\S]*?\])-->/i;

/**
 * Serializa os dados técnicos e a galeria de múltiplas fotos dentro da coluna nativa `description`,
 * mantendo o texto 100% legível e preservando até 10 URLs de fotos sem depender de colunas extras no schema.
 */
export function serializeVehicleDescription(params: {
  year?: string;
  km?: string;
  transmission?: string;
  fuel?: string;
  notes?: string;
  galleryImages?: string[];
}): string {
  const cleanKm = String(params.km || "")
    .replace(/km/gi, "")
    .trim();

  const readableParts = [
    (params.year || "").trim() || "2023/2024",
    cleanKm ? `${cleanKm} km` : "Baixa KM",
    (params.transmission || "").trim() || "Automático",
    (params.fuel || "").trim() || "Flex",
    (params.notes || "").trim() || null,
  ].filter(Boolean);

  const readableText = readableParts.join(" • ");

  const validPhotos = Array.from(
    new Set(
      (params.galleryImages || [])
        .map((u) => String(u || "").trim())
        .filter((u) => /^https?:\/\//i.test(u))
    )
  ).slice(0, 10);

  if (validPhotos.length > 1) {
    return `${readableText}\n<!--GALLERY:${JSON.stringify(validPhotos)}-->`;
  }

  return readableText;
}

/**
 * Remove o marcador interno de galeria para exibição limpa em texto.
 */
export function stripVehicleGalleryTag(description?: string | null): string {
  if (!description) return "";
  return description.replace(GALLERY_TAG_REGEX, "").trim();
}

/**
 * Extrai especificações técnicas e galeria completa de fotos de um registro de `tenant_products`.
 */
export function parseVehicleProduct(product: TenantProduct): ParsedVehicleData {
  const rawName = (product.name || "Veículo Seminovo").trim();
  const rawDesc = (product.description || "").trim();

  // 1. Extrai galeria de fotos embutida + image_url principal
  const gallerySet: string[] = [];
  const pushUrl = (u?: string | null) => {
    if (!u || typeof u !== "string") return;
    const t = u.trim();
    if (!/^https?:\/\//i.test(t)) return;
    if (!gallerySet.includes(t)) gallerySet.push(t);
  };

  pushUrl(product.image_url);
  const galleryMatch = rawDesc.match(GALLERY_TAG_REGEX);
  if (galleryMatch?.[1]) {
    try {
      const parsedUrls = JSON.parse(galleryMatch[1]);
      if (Array.isArray(parsedUrls)) {
        parsedUrls.forEach((u) => pushUrl(typeof u === "string" ? u : null));
      }
    } catch {
      // Ignora JSON inválido
    }
  }

  const cleanDesc = stripVehicleGalleryTag(rawDesc);
  const combined = `${rawName} ${cleanDesc} ${product.category || ""}`.toLowerCase();

  let brandModel = rawName;
  let version = "";
  if (rawName.includes("|")) {
    const [left, ...rest] = rawName.split("|");
    brandModel = left.trim();
    version = rest.join("|").trim();
  } else if (rawName.includes("•")) {
    const [left, ...rest] = rawName.split("•");
    brandModel = left.trim();
    version = rest.join(" • ").trim();
  } else {
    const words = rawName.split(/\s+/);
    if (words.length > 2) {
      brandModel = words.slice(0, 2).join(" ");
      version = words.slice(2).join(" ");
    }
  }

  const yearMatch = cleanDesc.match(/\b(20\d{2}\s*\/\s*20\d{2}|20\d{2})\b/);
  const year = yearMatch ? yearMatch[1].replace(/\s+/g, "") : "2023/2024";

  const kmMatch = cleanDesc.match(/\b(\d{1,3}(?:\.\d{3})*\s*km)\b/i);
  const km = kmMatch ? kmMatch[1].replace(/\s+/g, " ") : "Baixa KM";

  let transmission: "Automático" | "Manual" | "CVT" = "Automático";
  if (/\bcvt\b/i.test(combined) && !/\bmanual\b/i.test(combined)) {
    transmission = "CVT";
  } else if (
    /\bmanual\b/i.test(combined) &&
    !/autom[aá]tic|cvt|at\d|dsg|tiptronic/i.test(combined)
  ) {
    transmission = "Manual";
  }

  let fuel = "Flex";
  if (/\bdiesel\b/i.test(combined)) fuel = "Diesel";
  else if (/\bh[ií]brid|el[eé]tric/i.test(combined)) fuel = "Híbrido/Elétrico";
  else if (/\bgasolina\b/i.test(combined) && !/\bflex\b/i.test(combined))
    fuel = "Gasolina";

  let categoryNorm: ParsedVehicleData["categoryNorm"] = "Outros";
  if (/\butilit[aá]ri|furg[aã]o|fiorino|doblo|kangoo|van\b/i.test(combined)) {
    categoryNorm = "Utilitários";
  } else if (
    /\bsuv|nivus|compass|t-cross|creta|tracker|hr-v|kicks|renegade\b/i.test(
      combined
    )
  ) {
    categoryNorm = "SUVs";
  } else if (
    /\bsedan|corolla|civic|virtus|cronos|sentra|jetta|onix plus\b/i.test(
      combined
    )
  ) {
    categoryNorm = "Sedans";
  } else if (
    /\bhatch|onix|hb20|polo|argo|mobi|kwid|gol|yaris\b/i.test(combined)
  ) {
    categoryNorm = "Hatches";
  } else if (
    /\bpicape|pickup|toro|hilux|s10|ranger|strada|saveiro|amarok|4x4\b/i.test(
      combined
    )
  ) {
    categoryNorm = "Picapes";
  }

  const descParts = cleanDesc
    .split("•")
    .map((s) => s.trim())
    .filter(Boolean);

  const notes = descParts
    .filter(
      (part) =>
        !/^20\d{2}(\/20\d{2})?$/.test(part) &&
        !/km$/i.test(part) &&
        !/^baixa km$/i.test(part) &&
        !/^(autom[aá]tico|manual|cvt)$/i.test(part) &&
        !/^(flex|gasolina|diesel|h[ií]brido\/el[eé]trico|h[ií]brido|el[eé]trico)$/i.test(
          part
        )
    )
    .join(" • ");

  return {
    brandModel: brandModel.toUpperCase(),
    version: version || notes || "Completo • Revisado",
    category: product.category || categoryNorm,
    categoryNorm,
    year,
    km,
    transmission,
    fuel,
    notes,
    cleanDescription: cleanDesc,
    galleryImages: gallerySet.slice(0, 10),
  };
}

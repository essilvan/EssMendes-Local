export type LeadWebsiteKind = "website" | "social_only" | "none";

export interface ClassifiedLeadWebsite {
  kind: LeadWebsiteKind;
  hasWebsite: boolean;
  url: string | null;
  hostname: string | null;
  label: string;
}

const SOCIAL_OR_LINK_HOSTS = [
  "instagram.com",
  "instagr.am",
  "facebook.com",
  "fb.com",
  "fb.me",
  "m.facebook.com",
  "wa.me",
  "api.whatsapp.com",
  "chat.whatsapp.com",
  "whatsapp.com",
  "linktr.ee",
  "linktree.com",
  "bio.link",
  "beacons.ai",
  "taplink.cc",
  "tiktok.com",
  "youtube.com",
  "youtu.be",
];

export function normalizeWebsiteUrl(raw?: string | null): string | null {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function classifyLeadWebsite(
  raw?: string | null
): ClassifiedLeadWebsite {
  const url = normalizeWebsiteUrl(raw);
  if (!url) {
    return {
      kind: "none",
      hasWebsite: false,
      url: null,
      hostname: null,
      label: "Sem Site — Oportunidade",
    };
  }

  let hostname = "";
  try {
    hostname = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    hostname = url
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .split("/")[0]
      .toLowerCase();
  }

  const isSocialOnly = SOCIAL_OR_LINK_HOSTS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
  );

  if (isSocialOnly) {
    return {
      kind: "social_only",
      hasWebsite: true,
      url,
      hostname: hostname || null,
      label: "Apenas Rede Social — Oportunidade",
    };
  }

  return {
    kind: "website",
    hasWebsite: true,
    url,
    hostname: hostname || null,
    label: "Possui Site",
  };
}

export interface LeadFallbackMeta {
  website?: string | null;
  has_website?: boolean;
  region?: string | null;
  photo_url?: string | null;
  photo_urls?: string[];
  place_types?: string[];
  primary_type?: string | null;
  detected_niche?: string | null;
}

const META_ROLE = "__lead_meta__";

/**
 * Mescla metadados do lead (website, has_website, region, etc.) em chat_history
 * como fallback resiliente caso as colunas opcionais ainda não existam no banco remoto.
 */
export function mergeLeadMetaIntoChatHistory(
  chatHistory: any,
  meta: LeadFallbackMeta
): any[] {
  const list = Array.isArray(chatHistory) ? chatHistory : [];
  const filtered = list.filter((entry: any) => entry?.role !== META_ROLE);
  const existingMeta =
    list.find((entry: any) => entry?.role === META_ROLE)?.meta || {};

  const mergedMeta: LeadFallbackMeta = {
    ...existingMeta,
    ...meta,
    has_website: Boolean(
      (meta.website !== undefined ? meta.website : existingMeta.website) &&
        String(
          meta.website !== undefined ? meta.website : existingMeta.website
        ).trim().length > 0
    ),
  };

  return [
    ...filtered,
    {
      role: META_ROLE,
      meta: mergedMeta,
      updated_at: new Date().toISOString(),
    },
  ];
}

/**
 * Extrai website/metadados priorizando as colunas reais da tabela e, se ausentes,
 * lendo o fallback salvo em chat_history.
 */
export function hydrateLeadFromRow<T extends Record<string, any>>(
  row: T,
  freshOverride?: Partial<LeadFallbackMeta> | null
): T & { website: string | null; has_website: boolean } {
  const historyList = Array.isArray(row?.chat_history) ? row.chat_history : [];
  const storedMeta: LeadFallbackMeta =
    historyList.find((entry: any) => entry?.role === META_ROLE)?.meta || {};

  const website =
    (row.website !== undefined && row.website !== null
      ? String(row.website).trim() || null
      : null) ??
    (freshOverride?.website !== undefined && freshOverride.website !== null
      ? String(freshOverride.website).trim() || null
      : null) ??
    (storedMeta.website ? String(storedMeta.website).trim() || null : null);

  const hasWebsite = Boolean(website && website.trim().length > 0);

  return {
    ...row,
    website,
    has_website: hasWebsite,
    region: row.region ?? freshOverride?.region ?? storedMeta.region ?? null,
    photo_url:
      row.photo_url ?? freshOverride?.photo_url ?? storedMeta.photo_url ?? null,
    place_types:
      row.place_types ??
      freshOverride?.place_types ??
      storedMeta.place_types ??
      [],
    primary_type:
      row.primary_type ??
      freshOverride?.primary_type ??
      storedMeta.primary_type ??
      null,
    detected_niche:
      row.detected_niche ??
      freshOverride?.detected_niche ??
      storedMeta.detected_niche ??
      null,
  };
}

import type { Metadata } from "next";

export interface TenantFaviconInput {
  logoUrl?: string | null;
  niche?: string | null;
  primaryColor?: string | null;
}

function resolveValidLogoUrl(raw?: string | null): string | null {
  const value = String(raw || "").trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value) || value.startsWith("/")) {
    return value;
  }
  return null;
}

export function buildTenantFaviconUrl({
  logoUrl,
  niche,
  primaryColor,
}: TenantFaviconInput): { url: string; isSvgRoute: boolean } {
  const validLogo = resolveValidLogoUrl(logoUrl);
  if (validLogo) {
    return { url: validLogo, isSvgRoute: false };
  }

  const normalizedNiche = String(niche || "automotive").trim() || "automotive";
  const cleanColor = String(primaryColor || "").trim();
  const colorQuery = /^#[0-9a-fA-F]{6}$/.test(cleanColor)
    ? `&color=${encodeURIComponent(cleanColor)}`
    : "";

  return {
    url: `/api/favicon?niche=${encodeURIComponent(normalizedNiche)}${colorQuery}`,
    isSvgRoute: true,
  };
}

export function buildTenantIconsMetadata(
  input: TenantFaviconInput
): NonNullable<Metadata["icons"]> {
  const { url, isSvgRoute } = buildTenantFaviconUrl(input);

  return {
    icon: [
      {
        url,
        ...(isSvgRoute ? { type: "image/svg+xml" } : {}),
      },
    ],
    shortcut: url,
    apple: url,
  };
}

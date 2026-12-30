import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/supabase/super-admin";
import { classifyLeadWebsite } from "@/utils/prospecting-website";
import { getTenantBaseDomain } from "@/utils/tenant-url";

export const dynamic = "force-dynamic";

export interface SuperAdminLeadDiagnosticData {
  placeId: string | null;
  name: string;
  formattedAddress: string | null;
  phone: string | null;
  websiteUri: string | null;
  websiteStatus: "ok" | "social_only" | "missing";
  rating: number | null;
  userRatingCount: number;
  photosCount: number;
  hasOpeningHours: boolean;
  openingHoursText: string[];
  primaryCategory: string | null;
  editorialSummary: string | null;
  googleMapsUri: string | null;
  recommendedDomain: string;
}

const PLACE_DETAILS_FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "nationalPhoneNumber",
  "internationalPhoneNumber",
  "websiteUri",
  "rating",
  "userRatingCount",
  "photos",
  "regularOpeningHours",
  "currentOpeningHours",
  "primaryTypeDisplayName",
  "editorialSummary",
  "googleMapsUri",
];

async function resolveGoogleMapsUrl(rawUrl: string): Promise<{
  placeId?: string;
  textQuery?: string;
  lat?: number;
  lng?: number;
}> {
  let finalUrl = rawUrl.trim();

  // Resolve links curtos (maps.app.goo.gl, goo.gl/maps)
  if (/goo\.gl|g\.page|maps\.app/i.test(finalUrl)) {
    try {
      const res = await fetch(finalUrl, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(8000),
      });
      if (res.url) {
        finalUrl = res.url;
      }
    } catch {
      // Continua com a URL original
    }
  }

  const placeIdMatch = finalUrl.match(/(ChIJ[a-zA-Z0-9_-]{10,})/);
  const coordsMatch = finalUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  const placeNameMatch = finalUrl.match(/\/maps\/place\/([^/?@]+)/i);
  const queryParamMatch = (() => {
    try {
      const parsed = new URL(finalUrl);
      return parsed.searchParams.get("q") || parsed.searchParams.get("query") || null;
    } catch {
      return null;
    }
  })();

  const decodedName = placeNameMatch?.[1]
    ? decodeURIComponent(placeNameMatch[1].replace(/\+/g, " ")).trim()
    : queryParamMatch?.trim() || undefined;

  return {
    placeId: placeIdMatch?.[1],
    textQuery: decodedName,
    lat: coordsMatch ? Number(coordsMatch[1]) : undefined,
    lng: coordsMatch ? Number(coordsMatch[2]) : undefined,
  };
}

function normalizePlaceResult(place: any): SuperAdminLeadDiagnosticData {
  const name = String(place?.displayName?.text || "Estabelecimento").trim();
  const websiteUri = place?.websiteUri ? String(place.websiteUri).trim() : null;
  const classifiedWebsite = classifyLeadWebsite(websiteUri);
  const websiteStatus: "ok" | "social_only" | "missing" =
    classifiedWebsite.kind === "website"
      ? "ok"
      : classifiedWebsite.kind === "social_only"
      ? "social_only"
      : "missing";

  const openingHoursText: string[] =
    place?.regularOpeningHours?.weekdayDescriptions ||
    place?.currentOpeningHours?.weekdayDescriptions ||
    [];

  const primaryCategory = place?.primaryTypeDisplayName?.text
    ? String(place.primaryTypeDisplayName.text).trim()
    : null;

  const recommendedDomain = getTenantBaseDomain(primaryCategory, name);

  return {
    placeId: place?.id ? String(place.id) : null,
    name,
    formattedAddress: place?.formattedAddress
      ? String(place.formattedAddress).trim()
      : null,
    phone:
      (place?.nationalPhoneNumber && String(place.nationalPhoneNumber).trim()) ||
      (place?.internationalPhoneNumber &&
        String(place.internationalPhoneNumber).trim()) ||
      null,
    websiteUri,
    websiteStatus,
    rating: typeof place?.rating === "number" ? place.rating : null,
    userRatingCount:
      typeof place?.userRatingCount === "number" ? place.userRatingCount : 0,
    photosCount: Array.isArray(place?.photos) ? place.photos.length : 0,
    hasOpeningHours: openingHoursText.length > 0,
    openingHoursText,
    primaryCategory,
    editorialSummary: place?.editorialSummary?.text
      ? String(place.editorialSummary.text).trim()
      : null,
    googleMapsUri: place?.googleMapsUri
      ? String(place.googleMapsUri).trim()
      : null,
    recommendedDomain,
  };
}

export async function POST(req: Request) {
  try {
    const authCheck = await requireSuperAdmin();
    if (!authCheck.authorized) {
      return NextResponse.json(
        { success: false, error: authCheck.error || "Acesso não autorizado." },
        { status: authCheck.status }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawQuery = typeof body?.query === "string" ? body.query.trim() : "";

    if (!rawQuery || rawQuery.length < 3) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Informe o nome do estabelecimento com cidade/bairro ou um link do Google Maps.",
        },
        { status: 400 }
      );
    }

    const apiKey =
      process.env.GOOGLE_PLACES_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: "Chave GOOGLE_PLACES_API_KEY não configurada no servidor.",
        },
        { status: 500 }
      );
    }

    const isUrl = /^https?:\/\//i.test(rawQuery);
    let placeData: any = null;

    if (isUrl) {
      const parsed = await resolveGoogleMapsUrl(rawQuery);

      if (parsed.placeId) {
        const detailsRes = await fetch(
          `https://places.googleapis.com/v1/places/${encodeURIComponent(
            parsed.placeId
          )}?languageCode=pt-BR`,
          {
            headers: {
              "Content-Type": "application/json",
              "X-Goog-Api-Key": apiKey,
              "X-Goog-FieldMask": PLACE_DETAILS_FIELDS.join(","),
            },
            signal: AbortSignal.timeout(10000),
          }
        );

        if (detailsRes.ok) {
          placeData = await detailsRes.json();
        }
      }

      if (!placeData && parsed.textQuery) {
        const searchBody: Record<string, any> = {
          textQuery: parsed.textQuery,
          languageCode: "pt-BR",
          maxResultCount: 1,
        };
        if (
          typeof parsed.lat === "number" &&
          typeof parsed.lng === "number" &&
          !Number.isNaN(parsed.lat) &&
          !Number.isNaN(parsed.lng)
        ) {
          searchBody.locationBias = {
            circle: {
              center: { latitude: parsed.lat, longitude: parsed.lng },
              radius: 2000.0,
            },
          };
        }

        const searchRes = await fetch(
          "https://places.googleapis.com/v1/places:searchText",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Goog-Api-Key": apiKey,
              "X-Goog-FieldMask": PLACE_DETAILS_FIELDS.map(
                (f) => `places.${f}`
              ).join(","),
            },
            body: JSON.stringify(searchBody),
            signal: AbortSignal.timeout(10000),
          }
        );

        if (searchRes.ok) {
          const json = await searchRes.json();
          if (Array.isArray(json?.places) && json.places.length > 0) {
            placeData = json.places[0];
          }
        }
      }
    } else {
      const searchRes = await fetch(
        "https://places.googleapis.com/v1/places:searchText",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": PLACE_DETAILS_FIELDS.map(
              (f) => `places.${f}`
            ).join(","),
          },
          body: JSON.stringify({
            textQuery: rawQuery,
            languageCode: "pt-BR",
            maxResultCount: 1,
          }),
          signal: AbortSignal.timeout(10000),
        }
      );

      if (!searchRes.ok) {
        const errJson = await searchRes.json().catch(() => null);
        return NextResponse.json(
          {
            success: false,
            error:
              errJson?.error?.message ||
              `Erro na Google Places API (HTTP ${searchRes.status}).`,
          },
          { status: 502 }
        );
      }

      const json = await searchRes.json();
      if (Array.isArray(json?.places) && json.places.length > 0) {
        placeData = json.places[0];
      }
    }

    if (!placeData) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Nenhum estabelecimento encontrado no Google Maps para essa busca. Tente incluir o nome completo + cidade/bairro.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: normalizePlaceResult(placeData),
    });
  } catch (err: any) {
    console.error("[SuperAdmin LeadDiagnostic] Erro:", err);
    return NextResponse.json(
      {
        success: false,
        error:
          err?.message || "Erro interno ao consultar perfil no Google Places.",
      },
      { status: 500 }
    );
  }
}

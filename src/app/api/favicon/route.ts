import { NextRequest } from "next/server";

export const runtime = "edge";

function normalizeNiche(raw?: string | null): string {
  const norm = String(raw || "automotive")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (
    !norm ||
    /(auto|oficina|mecan|motor|freio|pneu|funilar|estetica autom|auto_center|automotive)/.test(
      norm
    )
  ) {
    return "automotive";
  }
  if (/(guincho|reboque|socorro|towing)/.test(norm)) return "towing";
  if (
    /(concession|seminov|veicul|dealership|revenda|loja de carro)/.test(norm)
  ) {
    return "car_dealership";
  }
  if (
    /(restaur|bar|pizza|burger|churrasc|gastron|lanchon|food)/.test(norm)
  ) {
    return "restaurant";
  }
  if (/(barbear|barber|cabel|salao)/.test(norm)) return "barbearia";
  if (/(pet|veterin|banho|tosa|cao|gato)/.test(norm)) return "petshop";
  if (/(confeit|padaria|bolo|doce|bakery)/.test(norm)) return "confeitaria";
  if (/(estetica|clinica|saude|odonto|dentist|spa|beleza)/.test(norm)) {
    return "estetica_saude";
  }
  return "general";
}

function getRelativeLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function sanitizeHexColor(raw?: string | null, fallback = "#0f172a"): string {
  const val = String(raw || "").trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(val)) return fallback;
  // Evita fundos excessivamente claros que prejudicam o contraste do ícone em 16x16px
  if (getRelativeLuminance(val) > 0.72) return fallback;
  return val;
}

function buildFaviconSvg(niche: string, bgColor: string): string {
  switch (niche) {
    case "automotive":
      // Fundo escuro arredondado + engrenagem âmbar cruzada com chave fixa branca (alta legibilidade em 16x16px)
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${bgColor}"/>
  <g transform="translate(32 32)">
    <g fill="#f59e0b">
      <rect x="-4.5" y="-24" width="9" height="10" rx="2.2"/>
      <rect x="-4.5" y="14" width="9" height="10" rx="2.2"/>
      <rect x="-24" y="-4.5" width="10" height="9" rx="2.2"/>
      <rect x="14" y="-4.5" width="10" height="9" rx="2.2"/>
      <rect x="-4.5" y="-24" width="9" height="10" rx="2.2" transform="rotate(45)"/>
      <rect x="-4.5" y="14" width="9" height="10" rx="2.2" transform="rotate(45)"/>
      <rect x="-24" y="-4.5" width="10" height="9" rx="2.2" transform="rotate(45)"/>
      <rect x="14" y="-4.5" width="10" height="9" rx="2.2" transform="rotate(45)"/>
    </g>
    <circle r="16.2" fill="#f59e0b"/>
    <circle r="8.5" fill="${bgColor}"/>
  </g>
  <g transform="translate(32 32) rotate(-45)">
    <path d="M-21,-3.8 L8.5,-3.8 C10.8,-7.8 15.8,-9.8 20.6,-8.2 C22.2,-7.6 23.4,-6.4 24,-5 L15.5,-5 L15.5,5 L24,5 C23.4,6.4 22.2,7.6 20.6,8.2 C15.8,9.8 10.8,7.8 8.5,3.8 L-21,3.8 A3.8,3.8 0 0,1 -21,-3.8 Z" fill="#ffffff" stroke="${bgColor}" stroke-width="3.2" stroke-linejoin="round" paint-order="stroke"/>
    <circle cx="-19" cy="0" r="1.9" fill="${bgColor}"/>
  </g>
</svg>`;

    case "towing":
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${bgColor}"/>
  <path d="M12 40h40v6H12z" fill="#f59e0b"/>
  <path d="M36 22h11l6 9v9H36z" fill="#ffffff"/>
  <path d="M14 38l16-14 4 4-14 12z" fill="#f59e0b"/>
  <circle cx="21" cy="46" r="5" fill="#ffffff"/>
  <circle cx="45" cy="46" r="5" fill="#ffffff"/>
</svg>`;

    case "car_dealership":
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${bgColor}"/>
  <path d="M12 36l5-12c1.2-2.6 3.5-4 6.5-4h17c3 0 5.3 1.4 6.5 4l5 12v10h-6v-4H18v4h-6V36z" fill="#ffffff"/>
  <circle cx="20" cy="36" r="3.5" fill="#f59e0b"/>
  <circle cx="44" cy="36" r="3.5" fill="#f59e0b"/>
</svg>`;

    case "restaurant":
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${bgColor}"/>
  <path d="M22 14v16a5 5 0 0 1-4 4.9V50h-4V34.9A5 5 0 0 1 10 30V14h3v13h2V14h3v13h1V14h3z" fill="#ffffff" transform="translate(5 0)"/>
  <path d="M41 14c4 0 7 4.5 7 11v9h-4v16h-4V14h1z" fill="#f59e0b"/>
</svg>`;

    case "barbearia":
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${bgColor}"/>
  <circle cx="20" cy="20" r="6" fill="none" stroke="#f59e0b" stroke-width="4"/>
  <circle cx="20" cy="44" r="6" fill="none" stroke="#f59e0b" stroke-width="4"/>
  <path d="M25 23l24 19M25 41l24-19" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round"/>
</svg>`;

    case "petshop":
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${bgColor}"/>
  <circle cx="20" cy="24" r="5" fill="#f59e0b"/>
  <circle cx="32" cy="18" r="5" fill="#f59e0b"/>
  <circle cx="44" cy="24" r="5" fill="#f59e0b"/>
  <path d="M32 28c-8 0-14 6.5-14 13 0 4.5 3.5 7 8 7 2.5 0 4-.8 6-.8s3.5.8 6 .8c4.5 0 8-2.5 8-7 0-6.5-6-13-14-13z" fill="#ffffff"/>
</svg>`;

    case "confeitaria":
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${bgColor}"/>
  <path d="M18 35h28l-3.5 15h-21L18 35z" fill="#f59e0b"/>
  <path d="M17 34c0-5 4-8 8.5-8 1.5-5 5.5-8 10.5-8 5.5 0 9.5 3.5 10 8.5 3.5.8 5.5 3.5 5.5 7.5H17z" fill="#ffffff" transform="translate(-2 0)"/>
  <circle cx="32" cy="15" r="4" fill="#f59e0b"/>
</svg>`;

    case "estetica_saude":
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${bgColor}"/>
  <rect x="26" y="14" width="12" height="36" rx="3" fill="#ffffff"/>
  <rect x="14" y="26" width="36" height="12" rx="3" fill="#ffffff"/>
  <circle cx="32" cy="32" r="4.5" fill="#f59e0b"/>
</svg>`;

    default:
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect width="64" height="64" rx="14" fill="${bgColor}"/>
  <path d="M32 13l5.5 13.5L51 32l-13.5 5.5L32 51l-5.5-13.5L13 32l13.5-5.5z" fill="#f59e0b"/>
  <circle cx="32" cy="32" r="5" fill="#ffffff"/>
</svg>`;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const niche = normalizeNiche(searchParams.get("niche"));
  const bgColor = sanitizeHexColor(searchParams.get("color"), "#0f172a");

  const svg = buildFaviconSvg(niche, bgColor);

  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
    },
  });
}

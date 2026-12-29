import { NextRequest } from "next/server";

const ALLOWED_HOST_SUFFIXES = [
  "supabase.co",
  "googleapis.com",
  "googleusercontent.com",
  "gstatic.com",
  "unsplash.com",
  "cloudinary.com",
  "oficinatec.com.br",
  "essmendes.com.br",
];

function isAllowedImageUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    const allowed = ALLOWED_HOST_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`)
    );
    return allowed ? parsed : null;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const rawUrl = request.nextUrl.searchParams.get("url")?.trim() || "";
  const parsed = isAllowedImageUrl(rawUrl);

  if (!parsed) {
    return new Response("URL de imagem inválida ou não permitida.", {
      status: 400,
    });
  }

  try {
    const upstream = await fetch(parsed.toString(), {
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
      headers: {
        Accept: "image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8",
      },
    });

    if (!upstream.ok) {
      return new Response("Falha ao carregar imagem remota.", {
        status: upstream.status,
      });
    }

    const contentType =
      upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.toLowerCase().startsWith("image/")) {
      return new Response("O recurso remoto não é uma imagem válida.", {
        status: 415,
      });
    }

    const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
    const contentLength = Number(upstream.headers.get("content-length") || 0);
    if (contentLength > MAX_BYTES) {
      return new Response("Imagem excede o tamanho máximo permitido.", {
        status: 413,
      });
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength > MAX_BYTES) {
      return new Response("Imagem excede o tamanho máximo permitido.", {
        status: 413,
      });
    }

    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch {
    return new Response("Erro ao buscar imagem remota.", { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const ALLOWED_EVENTS = new Set(["page_view", "whatsapp_click", "map_click"]);

const BOT_USER_AGENT_REGEX =
  /googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|applebot|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|bytespider|facebookexternalhit|twitterbot|linkedinbot|embedly|quora link preview|showyoubot|outbrain|pinterest|slackbot|w3c_validator|lighthouse|pagespeed|uptimerobot|pingdom/i;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonWithCors(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, { status, headers: CORS_HEADERS });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function POST(request: Request) {
  try {
    const userAgent = request.headers.get("user-agent") || "";
    if (userAgent && BOT_USER_AGENT_REGEX.test(userAgent)) {
      return jsonWithCors({ ok: true, ignored: true }, 200);
    }

    const body = await request.json().catch(() => ({}));
    const storeId =
      typeof body?.store_id === "string" ? body.store_id.trim() : "";
    const eventType =
      typeof body?.event_type === "string" ? body.event_type.trim() : "";
    const rawMetadata =
      typeof body?.metadata === "string" ? body.metadata.trim() : "";
    const metadata = rawMetadata ? rawMetadata.slice(0, 200) : null;

    if (!UUID_REGEX.test(storeId)) {
      console.error("[/api/track] store_id inválido recebido:", {
        store_id: body?.store_id,
        event_type: eventType,
      });
      return jsonWithCors({ ok: false, error: "store_id inválido." }, 400);
    }

    if (!ALLOWED_EVENTS.has(eventType)) {
      console.error("[/api/track] event_type inválido recebido:", {
        store_id: storeId,
        event_type: eventType,
      });
      return jsonWithCors({ ok: false, error: "event_type inválido." }, 400);
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
      console.error(
        "[/api/track] Variáveis NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY/NEXT_PUBLIC_SUPABASE_ANON_KEY ausentes."
      );
      return jsonWithCors(
        { ok: false, error: "Configuração do Supabase ausente no servidor." },
        500
      );
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const { error } = await supabase.from("store_events").insert({
      store_id: storeId,
      event_type: eventType,
      metadata,
    });

    if (error) {
      console.error("[/api/track] Falha ao inserir em store_events:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
        store_id: storeId,
        event_type: eventType,
        metadata,
      });
      return jsonWithCors(
        { ok: false, error: error.message, code: error.code },
        500
      );
    }

    return jsonWithCors({ ok: true }, 200);
  } catch (err) {
    console.error("[/api/track] Exceção ao processar evento:", err);
    return jsonWithCors(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Erro interno em /api/track",
      },
      500
    );
  }
}

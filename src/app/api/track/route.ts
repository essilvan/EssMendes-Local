import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const ALLOWED_EVENTS = new Set(["page_view", "whatsapp_click", "map_click"]);

const BOT_USER_AGENT_REGEX =
  /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|whatsapp|twitterbot|linkedinbot|embedly|quora link preview|showyoubot|outbrain|pinterest|slackbot|vkshare|w3c_validator|bingpreview|duckduckbot|baiduspider|yandex|applebot|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|headlesschrome|lighthouse|pagespeed|uptimerobot|pingdom|curl|wget|python-requests/i;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const userAgent = request.headers.get("user-agent") || "";
    if (!userAgent || BOT_USER_AGENT_REGEX.test(userAgent)) {
      return NextResponse.json({ ok: true, ignored: true }, { status: 200 });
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
      return NextResponse.json(
        { ok: false, error: "store_id inválido." },
        { status: 400 }
      );
    }

    if (!ALLOWED_EVENTS.has(eventType)) {
      return NextResponse.json(
        { ok: false, error: "event_type inválido." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { error } = await supabase.from("store_events").insert({
      store_id: storeId,
      event_type: eventType,
      metadata,
    });

    if (error) {
      // Ignora silenciosamente se a tabela ainda não foi migrada para não impactar a vitrine
      if (error.code !== "42P01") {
        console.warn("[/api/track] Aviso ao gravar store_events:", error.message);
      }
      return NextResponse.json({ ok: false }, { status: 200 });
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    console.warn("[/api/track] Exceção:", err);
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}

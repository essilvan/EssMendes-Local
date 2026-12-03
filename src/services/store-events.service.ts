import { createAdminClient } from "@/lib/supabase/admin";

export type StoreEventsRange = "7d" | "30d" | "all";

export interface TopWhatsAppServiceItem {
  label: string;
  clicks: number;
}

export interface StoreEventsSummary {
  range: StoreEventsRange;
  page_views: number;
  whatsapp_clicks: number;
  map_clicks: number;
  conversion_rate: number;
  top_whatsapp_services: TopWhatsAppServiceItem[];
  table_missing?: boolean;
}

export async function getStoreEventsSummary(
  storeId: string,
  range: StoreEventsRange = "30d"
): Promise<StoreEventsSummary> {
  const supabase = createAdminClient();

  let query = supabase
    .from("store_events")
    .select("event_type, metadata")
    .eq("store_id", storeId);

  if (range === "7d" || range === "30d") {
    const days = range === "7d" ? 7 : 30;
    const since = new Date(
      Date.now() - days * 24 * 60 * 60 * 1000
    ).toISOString();
    query = query.gte("created_at", since);
  }

  const { data, error } = await query;

  if (error) {
    if (error.code === "42P01") {
      return {
        range,
        page_views: 0,
        whatsapp_clicks: 0,
        map_clicks: 0,
        conversion_rate: 0,
        top_whatsapp_services: [],
        table_missing: true,
      };
    }
    console.warn("[getStoreEventsSummary] Erro:", error.message);
    return {
      range,
      page_views: 0,
      whatsapp_clicks: 0,
      map_clicks: 0,
      conversion_rate: 0,
      top_whatsapp_services: [],
    };
  }

  const rows = Array.isArray(data) ? data : [];
  let pageViews = 0;
  let whatsappClicks = 0;
  let mapClicks = 0;
  const serviceMap = new Map<string, number>();

  for (const row of rows) {
    if (row.event_type === "page_view") {
      pageViews++;
    } else if (row.event_type === "whatsapp_click") {
      whatsappClicks++;
      const label =
        typeof row.metadata === "string" && row.metadata.trim().length > 0
          ? row.metadata.trim()
          : "Contato Geral";
      serviceMap.set(label, (serviceMap.get(label) || 0) + 1);
    } else if (row.event_type === "map_click") {
      mapClicks++;
    }
  }

  const topWhatsappServices: TopWhatsAppServiceItem[] = Array.from(
    serviceMap.entries()
  )
    .map(([label, clicks]) => ({ label, clicks }))
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 8);

  const conversionRate =
    pageViews > 0
      ? Number(((whatsappClicks / pageViews) * 100).toFixed(1))
      : 0;

  return {
    range,
    page_views: pageViews,
    whatsapp_clicks: whatsappClicks,
    map_clicks: mapClicks,
    conversion_rate: conversionRate,
    top_whatsapp_services: topWhatsappServices,
  };
}

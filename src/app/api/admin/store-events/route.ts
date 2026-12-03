import { NextResponse } from "next/server";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import {
  getStoreEventsSummary,
  type StoreEventsRange,
} from "@/services/store-events.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx?.tenantId) {
      return NextResponse.json(
        { error: authError || "Não autenticado." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const requestedStoreId = searchParams.get("store_id")?.trim() || "";
    const rawRange = searchParams.get("range")?.trim() || "30d";
    const range: StoreEventsRange =
      rawRange === "7d" || rawRange === "30d" || rawRange === "all"
        ? rawRange
        : "30d";

    const storeId =
      tenantCtx.isSuperAdmin && requestedStoreId
        ? requestedStoreId
        : tenantCtx.tenantId;

    const summary = await getStoreEventsSummary(storeId, range);
    return NextResponse.json(summary, { status: 200 });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Erro ao consultar métricas da loja.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

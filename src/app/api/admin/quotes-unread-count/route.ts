import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx?.tenantId) {
      return NextResponse.json({ count: 0 }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const requestedTenantId = searchParams.get("tenantId")?.trim() || "";
    const tenantId =
      tenantCtx.isSuperAdmin && requestedTenantId
        ? requestedTenantId
        : tenantCtx.tenantId;

    const supabase = createAdminClient();

    // Conta exatamente em vehicle_quotes pelo tenant_id onde is_read é false OU null
    const { count, error } = await supabase
      .from("vehicle_quotes")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .or("is_read.is.false,is_read.is.null");

    if (!error) {
      return NextResponse.json({ count: count || 0 }, { status: 200 });
    }

    // Fallback gracioso caso a coluna is_read ainda não tenha sido migrada no banco
    if (error.code === "42703" || error.code === "PGRST204") {
      const fallback = await supabase
        .from("vehicle_quotes")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .eq("status", "pending");

      return NextResponse.json(
        { count: fallback.count || 0 },
        { status: 200 }
      );
    }

    console.warn("[/api/admin/quotes-unread-count] Aviso:", error.message);
    return NextResponse.json({ count: 0 }, { status: 200 });
  } catch (err) {
    console.warn("[/api/admin/quotes-unread-count] Exceção:", err);
    return NextResponse.json({ count: 0 }, { status: 200 });
  }
}

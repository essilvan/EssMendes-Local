import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx?.tenantId) {
      return NextResponse.json({ count: 0 }, { status: 401 });
    }

    const supabase = createAdminClient();
    const tenantId = tenantCtx.tenantId;

    // 1. Tenta contar orçamentos não lidos e pendentes (is_read = false AND status = 'pending')
    const { count, error } = await supabase
      .from("vehicle_quotes")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenantId)
      .eq("is_read", false)
      .eq("status", "pending");

    if (!error) {
      return NextResponse.json({ count: count || 0 }, { status: 200 });
    }

    // 2. Fallback gracioso caso a coluna is_read ainda não tenha sido migrada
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

    return NextResponse.json({ count: 0 }, { status: 200 });
  } catch {
    return NextResponse.json({ count: 0 }, { status: 200 });
  }
}

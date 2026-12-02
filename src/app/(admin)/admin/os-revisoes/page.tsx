import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { AlertCircle } from "lucide-react";
import { ServiceOrdersClient } from "@/components/admin/ServiceOrdersClient";
import type { ServiceOrder } from "@/services/service-order.actions";

export const dynamic = "force-dynamic";

export default async function AdminServiceOrdersPage() {
  const { data: tenantData, error: tenantErr } = await getAuthenticatedTenant();

  if (tenantErr || !tenantData?.tenantId) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-xl text-red-700">
        <p className="font-bold flex items-center gap-2">
          <AlertCircle className="h-5 w-5" /> Erro de autorização
        </p>
        <p className="text-sm mt-1">
          {tenantErr || "Estabelecimento não identificado."}
        </p>
      </div>
    );
  }

  const tenantId = tenantData.tenantId;
  const supabase = createAdminClient();

  const [ordersRes, tenantRes, profileRes] = await Promise.all([
    supabase
      .from("service_orders")
      .select("*")
      .eq("store_id", tenantId)
      .order("reminder_date", { ascending: true }),
    supabase
      .from("tenants")
      .select("id, name, google_review_url, google_place_id")
      .eq("id", tenantId)
      .maybeSingle(),
    supabase
      .from("tenant_profiles")
      .select("name, google_maps_url, google_place_id")
      .eq("tenant_id", tenantId)
      .maybeSingle(),
  ]);

  const tableMissingError = ordersRes.error?.code === "42P01";
  if (ordersRes.error && !tableMissingError) {
    console.error(
      "[AdminServiceOrdersPage] Erro ao carregar service_orders:",
      ordersRes.error
    );
  }

  const orders = (ordersRes.data || []) as ServiceOrder[];
  const tenantName =
    tenantRes.data?.name ||
    profileRes.data?.name ||
    tenantData.tenant?.name ||
    "Nossa Oficina";

  const placeId =
    tenantRes.data?.google_place_id || profileRes.data?.google_place_id || null;
  const googleReviewUrl =
    tenantRes.data?.google_review_url ||
    (placeId
      ? `https://search.google.com/local/writereview?placeid=${placeId}`
      : profileRes.data?.google_maps_url || null);

  return (
    <ServiceOrdersClient
      initialOrders={orders}
      tenantName={tenantName}
      googleReviewUrl={googleReviewUrl}
      tableMissingError={tableMissingError}
    />
  );
}

import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { ProductsManager } from "@/components/admin/ProductsManager";
import { VehicleInventoryManager } from "@/components/admin/VehicleInventoryManager";
import { resolvePublicSubniche } from "@/utils/prospecting-niche";
import { redirect } from "next/navigation";
import { ShoppingBag, CarFront, AlertCircle } from "lucide-react";
import type { TenantProduct } from "@/types";

export const dynamic = "force-dynamic";

export default async function AdminProdutosPage() {
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();

  if (tenantError || !tenantContext) {
    if (!tenantContext && !tenantError) {
      redirect("/login");
    }
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        <div className="flex items-center gap-2 font-bold text-red-900">
          <AlertCircle className="h-5 w-5 text-red-600" />
          <span>Erro ao carregar catálogo</span>
        </div>
        <p className="mt-1 text-xs text-red-700">
          {tenantError || "Estabelecimento não localizado."}
        </p>
      </div>
    );
  }

  if (!tenantContext.isSuperAdmin && tenantContext.tenant?.permissions?.showcase === false) {
    redirect("/admin/dashboard?error=recurso_indisponivel");
  }

  const supabase = createAdminClient();

  // Busca dados de perfil (para obter telefone de WhatsApp e categoria)
  const { data: profile } = await supabase
    .from("tenant_profiles")
    .select("phone_whatsapp, phone, business_category")
    .eq("tenant_id", tenantContext.tenantId)
    .maybeSingle();

  // Busca produtos/veículos do tenant com tratamento resiliente
  let products: TenantProduct[] = [];
  try {
    const { data: rawProducts, error } = await supabase
      .from("tenant_products")
      .select("*")
      .eq("tenant_id", tenantContext.tenantId)
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: false });

    if (!error && rawProducts) {
      products = rawProducts as TenantProduct[];
    }
  } catch (err) {
    console.warn("[AdminProdutosPage] Falha ao consultar tenant_products:", err);
  }

  const slug = tenantContext.tenant?.slug || "meu-negocio";
  const phoneWhatsapp = profile?.phone_whatsapp || profile?.phone;
  const subniche = resolvePublicSubniche(tenantContext.tenant, profile);
  const isCarDealership = subniche === "car_dealership";

  if (isCarDealership) {
    return (
      <div className="space-y-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800 ring-1 ring-slate-300">
            <CarFront className="h-3.5 w-3.5 text-blue-700" />
            <span>Revenda & Multimarcas</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            🚘 Estoque de Veículos
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cadastre seus veículos com fotos, ano, quilometragem, câmbio e combustível. Todos os carros cadastrados aparecem automaticamente na sua vitrine automotiva com busca e simulador no WhatsApp.
          </p>
        </div>

        <VehicleInventoryManager initialVehicles={products} slug={slug} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700 ring-1 ring-teal-600/20">
          <ShoppingBag className="h-3.5 w-3.5" />
          <span>Catálogo Físico & Peças</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Vitrine de Produtos & SEO Orgânico
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Cadastre produtos físicos, peças e acessórios para serem indexados no Google por buscas locais e recebidos diretamente no WhatsApp.
        </p>
      </div>

      {/* Gerenciador */}
      <ProductsManager
        initialProducts={products}
        slug={slug}
        tenantNiche={
          (tenantContext.tenant as any)?.niche ||
          (tenantContext.tenant as any)?.theme_niche ||
          (tenantContext.tenant as any)?.theme_settings?.niche ||
          null
        }
        phoneWhatsapp={phoneWhatsapp}
      />
    </div>
  );
}

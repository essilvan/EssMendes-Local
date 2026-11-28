"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { revalidatePath } from "next/cache";
import { ProductSchema, type ProductInput } from "@/lib/validations/product.schema";
import { getNicheDemoConfig } from "@/utils/prospecting-niche";
import type { TenantProduct } from "@/types";

export interface ActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

/**
 * Cria um novo produto para o tenant autenticado
 */
export async function createProductAction(
  input: ProductInput
): Promise<ActionResult<TenantProduct>> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx) {
      return { success: false, error: authError || "Não autenticado" };
    }

    const validation = ProductSchema.safeParse(input);
    if (!validation.success) {
      return {
        success: false,
        error: "Dados do produto inválidos",
        fieldErrors: validation.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }

    const supabase = createAdminClient();
    const payload: Record<string, any> = {
      tenant_id: tenantCtx.tenantId,
      name: validation.data.name,
      description: validation.data.description || null,
      category: validation.data.category || null,
      price: validation.data.price,
      promotional_price: validation.data.promotional_price || null,
      image_url: validation.data.image_url || null,
      stock_quantity: validation.data.stock_quantity ?? null,
      is_available: validation.data.is_available ?? true,
      is_featured: validation.data.is_featured ?? false,
      display_order: validation.data.display_order ?? 0,
      updated_at: new Date().toISOString(),
    };

    let { data, error: dbError } = await supabase
      .from("tenant_products")
      .insert(payload)
      .select()
      .maybeSingle();

    // Fallback resiliente se a coluna stock_quantity não existir no schema remoto (PGRST204 ou 42703)
    if (
      dbError &&
      (dbError.code === "42703" ||
        dbError.code === "PGRST204" ||
        /stock_quantity/i.test(dbError.message || ""))
    ) {
      delete payload.stock_quantity;
      const retry = await supabase
        .from("tenant_products")
        .insert(payload)
        .select()
        .maybeSingle();
      data = retry.data;
      dbError = retry.error;
    }

    if (dbError) {
      console.error("[createProductAction] Erro no banco:", dbError);
      return {
        success: false,
        error: `Erro ao cadastrar: ${dbError.message}`,
      };
    }

    revalidatePath("/admin/produtos");
    revalidatePath("/admin/dashboard");
    if (tenantCtx.tenant?.slug) {
      revalidatePath(`/${tenantCtx.tenant.slug}`);
      revalidatePath(`/${tenantCtx.tenant.slug}`, "page");
    }
    revalidatePath("/[slug]", "page");

    return { success: true, data: data as TenantProduct };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro inesperado ao criar produto.";
    return { success: false, error: msg };
  }
}

/**
 * Atualiza um produto existente
 */
export async function updateProductAction(
  productId: string,
  input: ProductInput
): Promise<ActionResult<TenantProduct>> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx) {
      return { success: false, error: authError || "Não autenticado" };
    }

    const validation = ProductSchema.safeParse(input);
    if (!validation.success) {
      return {
        success: false,
        error: "Dados do produto inválidos",
        fieldErrors: validation.error.flatten().fieldErrors as Record<string, string[]>,
      };
    }

    const supabase = createAdminClient();
    const updatePayload: Record<string, any> = {
      name: validation.data.name,
      description: validation.data.description || null,
      category: validation.data.category || null,
      price: validation.data.price,
      promotional_price: validation.data.promotional_price || null,
      image_url: validation.data.image_url || null,
      stock_quantity: validation.data.stock_quantity ?? null,
      is_available: validation.data.is_available,
      is_featured: validation.data.is_featured,
      display_order: validation.data.display_order,
      updated_at: new Date().toISOString(),
    };

    let { data, error: dbError } = await supabase
      .from("tenant_products")
      .update(updatePayload)
      .eq("id", productId)
      .eq("tenant_id", tenantCtx.tenantId)
      .select()
      .maybeSingle();

    // Fallback resiliente se a coluna stock_quantity não existir no schema remoto (PGRST204 ou 42703)
    if (
      dbError &&
      (dbError.code === "42703" ||
        dbError.code === "PGRST204" ||
        /stock_quantity/i.test(dbError.message || ""))
    ) {
      delete updatePayload.stock_quantity;
      const retry = await supabase
        .from("tenant_products")
        .update(updatePayload)
        .eq("id", productId)
        .eq("tenant_id", tenantCtx.tenantId)
        .select()
        .maybeSingle();
      data = retry.data;
      dbError = retry.error;
    }

    if (dbError) {
      console.error("[updateProductAction] Erro no banco:", dbError);
      return {
        success: false,
        error: `Erro ao atualizar: ${dbError.message}`,
      };
    }

    revalidatePath("/admin/produtos");
    revalidatePath("/admin/dashboard");
    if (tenantCtx.tenant?.slug) {
      revalidatePath(`/${tenantCtx.tenant.slug}`);
      revalidatePath(`/${tenantCtx.tenant.slug}`, "page");
    }
    revalidatePath("/[slug]", "page");

    return { success: true, data: data as TenantProduct };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro inesperado ao atualizar produto.";
    return { success: false, error: msg };
  }
}

/**
 * Alterna a disponibilidade do produto (ativo / inativo)
 */
export async function toggleProductAvailabilityAction(
  productId: string,
  currentStatus: boolean
): Promise<ActionResult> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx) {
      return { success: false, error: authError || "Não autenticado" };
    }

    const supabase = createAdminClient();
    const { error: dbError } = await supabase
      .from("tenant_products")
      .update({
        is_available: !currentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", productId)
      .eq("tenant_id", tenantCtx.tenantId);

    if (dbError) {
      return { success: false, error: "Falha ao alterar disponibilidade do produto." };
    }

    revalidatePath("/admin/produtos");
    if (tenantCtx.tenant?.slug) {
      revalidatePath(`/${tenantCtx.tenant.slug}`);
    }

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro inesperado.";
    return { success: false, error: msg };
  }
}

/**
 * Remove um produto
 */
export async function deleteProductAction(productId: string): Promise<ActionResult> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx) {
      return { success: false, error: authError || "Não autenticado" };
    }

    const supabase = createAdminClient();
    const { error: dbError } = await supabase
      .from("tenant_products")
      .delete()
      .eq("id", productId)
      .eq("tenant_id", tenantCtx.tenantId);

    if (dbError) {
      console.error("[deleteProductAction] Erro no banco:", dbError);
      return { success: false, error: "Falha ao excluir produto." };
    }

    revalidatePath("/admin/produtos");
    revalidatePath("/admin/dashboard");
    if (tenantCtx.tenant?.slug) {
      revalidatePath(`/${tenantCtx.tenant.slug}`);
    }

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro inesperado ao excluir produto.";
    return { success: false, error: msg };
  }
}

/**
 * Atualiza rapidamente a quantidade de estoque de um produto (com edição inline e botões +/-)
 */
export async function updateProductStockAction(
  productId: string,
  stockQuantity: number | null
): Promise<ActionResult<{ id: string; stock_quantity: number | null }>> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx) {
      return { success: false, error: authError || "Não autenticado" };
    }

    if (stockQuantity !== null && (isNaN(stockQuantity) || stockQuantity < 0)) {
      return { success: false, error: "Quantidade em estoque inválida." };
    }

    const cleanStock = stockQuantity !== null ? Math.floor(stockQuantity) : null;
    const supabase = createAdminClient();

    const { data, error: dbError } = await supabase
      .from("tenant_products")
      .update({
        stock_quantity: cleanStock,
        updated_at: new Date().toISOString(),
      })
      .eq("id", productId)
      .eq("tenant_id", tenantCtx.tenantId)
      .select("id, stock_quantity")
      .maybeSingle();

    if (dbError) {
      console.error("[updateProductStockAction] Erro no banco:", dbError);
      return { success: false, error: "Falha ao atualizar estoque no banco de dados." };
    }

    revalidatePath("/admin/produtos");
    revalidatePath("/admin/dashboard");
    if (tenantCtx.tenant?.slug) {
      revalidatePath(`/${tenantCtx.tenant.slug}`);
      revalidatePath(`/${tenantCtx.tenant.slug}`, "page");
    }
    revalidatePath("/[slug]", "page");

    return {
      success: true,
      data: {
        id: productId,
        stock_quantity: cleanStock,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro inesperado ao atualizar estoque.";
    return { success: false, error: msg };
  }
}

/**
 * Popula 6 veículos demonstrativos realistas (com price = 0 / Sob Consulta) no estoque do tenant
 */
export async function seedDemoVehiclesAction(): Promise<
  ActionResult<TenantProduct[]>
> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx) {
      return { success: false, error: authError || "Não autenticado" };
    }

    const supabase = createAdminClient();
    const tenantName = tenantCtx.tenant?.name || "Revenda Multimarcas";
    const demoConfig = getNicheDemoConfig(
      "car_dealership",
      tenantName,
      null,
      "Brasília - DF"
    );

    const rows = demoConfig.items.map((item, idx) => ({
      tenant_id: tenantCtx.tenantId,
      name: item.name,
      description: item.description,
      category: item.category,
      price: 0,
      image_url: item.image_url,
      is_available: true,
      is_featured: idx === 0,
      display_order: idx + 1,
    }));

    let { data, error: dbError } = await supabase
      .from("tenant_products")
      .insert(rows)
      .select("*");

    if (
      dbError &&
      (dbError.code === "PGRST204" ||
        dbError.code === "42703" ||
        /column/i.test(dbError.message))
    ) {
      const minimalRows = demoConfig.items.map((item) => ({
        tenant_id: tenantCtx.tenantId,
        name: item.name,
        description: item.description,
        category: item.category,
        price: 0,
        image_url: item.image_url,
        is_available: true,
      }));
      const retry = await supabase
        .from("tenant_products")
        .insert(minimalRows)
        .select("*");
      data = retry.data;
      dbError = retry.error;
    }

    if (dbError) {
      console.error("[seedDemoVehiclesAction] Erro ao inserir veículos:", dbError);
      return {
        success: false,
        error: `Falha ao gerar veículos de exemplo: ${dbError.message}`,
      };
    }

    revalidatePath("/admin/produtos");
    revalidatePath("/admin/dashboard");
    if (tenantCtx.tenant?.slug) {
      revalidatePath(`/${tenantCtx.tenant.slug}`, "layout");
    }
    revalidatePath("/[slug]", "page");

    return {
      success: true,
      data: (data || []) as TenantProduct[],
    };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Erro inesperado ao gerar veículos de exemplo.";
    return { success: false, error: msg };
  }
}

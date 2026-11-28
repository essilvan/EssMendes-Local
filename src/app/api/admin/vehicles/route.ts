import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { getNicheDemoConfig } from "@/utils/prospecting-niche";
import { serializeVehicleDescription } from "@/utils/vehicle-specs";

export const dynamic = "force-dynamic";

const DEMO_EXTRA_GALLERY_PHOTOS: string[][] = [
  [
    "https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1000&q=80",
  ],
  [
    "https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1542362567-b07e54358753?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&w=1000&q=80",
  ],
  [
    "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1511919884226-fd3cad34687c?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=1000&q=80",
  ],
  [
    "https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=80",
  ],
  [
    "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1542362567-b07e54358753?auto=format&fit=crop&w=1000&q=80",
  ],
  [
    "https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1000&q=80",
    "https://images.unsplash.com/photo-1502877338535-766e1452684a?auto=format&fit=crop&w=1000&q=80",
  ],
];

function revalidateVehiclePaths(slug?: string | null) {
  revalidatePath("/admin/produtos");
  revalidatePath("/admin/dashboard");
  if (slug) {
    revalidatePath(`/${slug}`, "layout");
    revalidatePath(`/${slug}`, "page");
  }
  revalidatePath("/[slug]", "page");
}

function buildSafeProductRow(tenantId: string, body: Record<string, any>) {
  const brandModel = String(body.brandModel || body.name || "").trim();
  const version = String(body.version || "").trim();
  const name =
    body.brandModel && version
      ? `${brandModel.toUpperCase()} | ${version}`
      : brandModel
      ? brandModel.toUpperCase()
      : String(body.name || "").trim();

  const galleryImages: string[] = Array.isArray(body.galleryImages)
    ? body.galleryImages
        .map((u: any) => String(u || "").trim())
        .filter((u: string) => /^https?:\/\//i.test(u))
        .slice(0, 10)
    : body.image_url && /^https?:\/\//i.test(String(body.image_url).trim())
    ? [String(body.image_url).trim()]
    : [];

  const description =
    typeof body.description === "string" && !body.year && !body.transmission
      ? body.description
      : serializeVehicleDescription({
          year: body.year,
          km: body.km,
          transmission: body.transmission,
          fuel: body.fuel,
          notes: body.notes,
          galleryImages,
        });

  const parsedPrice = Number(
    String(body.price ?? "0")
      .replace(/[^\d.,]/g, "")
      .replace(/\./g, "")
      .replace(",", ".")
  );
  const safePrice = isNaN(parsedPrice) || parsedPrice < 0 ? 0 : parsedPrice;

  // Apenas colunas reais confirmadas no schema live de `tenant_products`
  return {
    tenant_id: tenantId,
    name,
    description,
    category: String(body.category || "SUVs").trim().slice(0, 100),
    price: safePrice,
    promotional_price: null,
    image_url: galleryImages[0] || null,
    is_available: body.is_available !== false,
    is_featured: Boolean(body.is_featured),
    display_order: Number(body.display_order ?? 0) || 0,
    updated_at: new Date().toISOString(),
  };
}

export async function POST(request: Request) {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx) {
      return NextResponse.json(
        { success: false, error: authError || "Não autenticado." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const supabase = createAdminClient();
    const tenantId = tenantCtx.tenantId;

    // Ação especial: Gerar 6 veículos de exemplo com galeria múltipla
    if (body?.action === "seed_demo") {
      const demoConfig = getNicheDemoConfig(
        "car_dealership",
        tenantCtx.tenant?.name || "Revenda Multimarcas",
        null,
        "Brasília - DF"
      );

      const rows = demoConfig.items.map((item, idx) => {
        const photos = DEMO_EXTRA_GALLERY_PHOTOS[idx] || [item.image_url];
        const descriptionWithGallery = `${item.description}\n<!--GALLERY:${JSON.stringify(
          photos
        )}-->`;
        return {
          tenant_id: tenantId,
          name: item.name,
          description: descriptionWithGallery,
          category: item.category,
          price: 0,
          promotional_price: null,
          image_url: photos[0] || item.image_url,
          is_available: true,
          is_featured: idx === 0,
          display_order: idx + 1,
          updated_at: new Date().toISOString(),
        };
      });

      const { data, error } = await supabase
        .from("tenant_products")
        .insert(rows)
        .select("*");

      if (error) {
        return NextResponse.json(
          { success: false, error: `Erro Supabase: ${error.message}` },
          { status: 400 }
        );
      }

      revalidateVehiclePaths(tenantCtx.tenant?.slug);
      return NextResponse.json({ success: true, data: data || [] });
    }

    // Cadastro individual de veículo
    const row = buildSafeProductRow(tenantId, body);
    if (!row.name || row.name.length < 2) {
      return NextResponse.json(
        { success: false, error: "Informe a Marca / Modelo do veículo." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("tenant_products")
      .insert(row)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { success: false, error: `Erro Supabase: ${error.message}` },
        { status: 400 }
      );
    }

    revalidateVehiclePaths(tenantCtx.tenant?.slug);
    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err?.message || "Erro interno ao cadastrar veículo.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx) {
      return NextResponse.json(
        { success: false, error: authError || "Não autenticado." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const id = String(body?.id || "").trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID do veículo não informado." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const tenantId = tenantCtx.tenantId;

    if (body?.action === "toggle_availability") {
      const { data, error } = await supabase
        .from("tenant_products")
        .update({
          is_available: Boolean(body.is_available),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("tenant_id", tenantId)
        .select("*")
        .single();

      if (error) {
        return NextResponse.json(
          { success: false, error: `Erro Supabase: ${error.message}` },
          { status: 400 }
        );
      }

      revalidateVehiclePaths(tenantCtx.tenant?.slug);
      return NextResponse.json({ success: true, data });
    }

    const { tenant_id: _ignored, ...updateRow } = buildSafeProductRow(
      tenantId,
      body
    );

    const { data, error } = await supabase
      .from("tenant_products")
      .update(updateRow)
      .eq("id", id)
      .eq("tenant_id", tenantId)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json(
        { success: false, error: `Erro Supabase: ${error.message}` },
        { status: 400 }
      );
    }

    revalidateVehiclePaths(tenantCtx.tenant?.slug);
    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err?.message || "Erro interno ao atualizar veículo.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx) {
      return NextResponse.json(
        { success: false, error: authError || "Não autenticado." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") || "").trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID do veículo não informado." },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const { error } = await supabase
      .from("tenant_products")
      .delete()
      .eq("id", id)
      .eq("tenant_id", tenantCtx.tenantId);

    if (error) {
      return NextResponse.json(
        { success: false, error: `Erro Supabase: ${error.message}` },
        { status: 400 }
      );
    }

    revalidateVehiclePaths(tenantCtx.tenant?.slug);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      {
        success: false,
        error: err?.message || "Erro interno ao excluir veículo.",
      },
      { status: 500 }
    );
  }
}

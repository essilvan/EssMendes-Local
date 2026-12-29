import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";

export async function POST(request: Request) {
  try {
    const secretHeader = request.headers.get("x-revalidate-secret");
    const envSecret = process.env.REVALIDATE_SECRET;
    const hasValidSecret = Boolean(envSecret && secretHeader && secretHeader === envSecret);

    if (!hasValidSecret) {
      const { data: authContext, error: authError } = await getAuthenticatedTenant();
      if (authError || !authContext?.user) {
        return NextResponse.json(
          { revalidated: false, error: "Acesso não autorizado." },
          { status: 401 }
        );
      }
    }

    const body = await request.json().catch(() => ({}));
    const rawSlug = typeof body?.slug === "string" ? body.slug.trim() : "";

    if (!rawSlug) {
      return NextResponse.json(
        { revalidated: false, error: "Slug não informado." },
        { status: 400 }
      );
    }

    const cleanSlug = rawSlug.replace(/^\/+/, "");
    revalidatePath(`/${cleanSlug}`);
    revalidatePath(`/${cleanSlug}`, "layout");

    return NextResponse.json({
      revalidated: true,
      slug: cleanSlug,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json(
      { revalidated: false, error: err?.message || "Erro ao revalidar cache." },
      { status: 500 }
    );
  }
}


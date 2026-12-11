"use server";

import { createClient } from "@/lib/supabase/server";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { revalidatePath } from "next/cache";
import type { TenantPost } from "@/types";

export interface PostActionState {
  success?: boolean;
  error?: string;
  message?: string;
  post?: TenantPost;
}

function revalidatePostPaths(slug?: string | null) {
  revalidatePath("/admin/posts");
  revalidatePath("/admin/posts-seo");
  revalidatePath("/admin/dashboard");
  revalidatePath("/[slug]", "page");
  if (slug) {
    revalidatePath(`/${slug}`);
    revalidatePath(`/${slug}`, "page");
  }
}

export async function createPostAction(
  prevState: PostActionState,
  formData: FormData
): Promise<PostActionState> {
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
  if (tenantError || !tenantContext) {
    return { error: "Sessão expirada. Faça login novamente." };
  }

  const title = (formData.get("title") as string)?.trim();
  const content = (formData.get("content") as string)?.trim();
  const imageUrl = (formData.get("imageUrl") as string)?.trim() || null;
  const ctaType = (formData.get("ctaType") as string)?.trim() || "booking";
  const ctaLabel = (formData.get("ctaLabel") as string)?.trim() || "Agendar Horário";
  const ctaUrl = (formData.get("ctaUrl") as string)?.trim() || null;
  const rawTags = (formData.get("tags") as string)?.trim() || "";
  const metaDescription = (formData.get("metaDescription") as string)?.trim() || null;
  const rawShowOnSite = formData.get("showOnSite");
  const showOnSite = rawShowOnSite === null ? true : rawShowOnSite !== "false";

  if (!title) {
    return { error: "O título da publicação é obrigatório." };
  }
  if (!content) {
    return { error: "O texto da publicação é obrigatório." };
  }

  // Processa tags separadas por vírgula em array de strings limpas
  const tags = rawTags
    ? rawTags
        .split(",")
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
    : [];

  const slug = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .substring(0, 100);

  const supabase = await createClient();
  const tenantId = tenantContext.tenantId;
  const nowIso = new Date().toISOString();

  const insertPayload: Record<string, any> = {
    tenant_id: tenantId,
    title,
    content,
    image_url: imageUrl,
    cta_type: ctaType,
    cta_label: ctaLabel,
    cta_url: ctaUrl,
    tags: tags.length > 0 ? tags : [],
    meta_description: metaDescription,
    slug: slug || null,
    is_active: true,
    show_on_site: showOnSite,
    published_at: nowIso,
  };

  let { data: insertedRow, error } = await supabase
    .from("tenant_posts")
    .insert(insertPayload)
    .select("*")
    .single();

  // Fallback caso show_on_site ou colunas de SEO ainda não existam no banco remoto
  if (error && error.code === "PGRST204") {
    const fallbackWithSeo: Record<string, any> = {
      tenant_id: tenantId,
      title,
      content,
      image_url: imageUrl,
      cta_type: ctaType,
      cta_label: ctaLabel,
      cta_url: ctaUrl,
      tags: tags.length > 0 ? tags : [],
      meta_description: metaDescription,
      slug: slug || null,
      is_active: showOnSite,
      published_at: nowIso,
    };
    const res1 = await supabase
      .from("tenant_posts")
      .insert(fallbackWithSeo)
      .select("*")
      .single();
    insertedRow = res1.data;
    error = res1.error;

    if (error && error.code === "PGRST204") {
      const minimalFallback = {
        tenant_id: tenantId,
        title,
        content,
        image_url: imageUrl,
        cta_type: ctaType,
        cta_label: ctaLabel,
        cta_url: ctaUrl,
        is_active: showOnSite,
        published_at: nowIso,
      };
      const res2 = await supabase
        .from("tenant_posts")
        .insert(minimalFallback)
        .select("*")
        .single();
      insertedRow = res2.data;
      error = res2.error;
    }
  }

  if (error) {
    console.error("[createPostAction] Erro ao cadastrar post:", error);
    return { error: `Erro ao criar publicação: ${error.message}` };
  }

  revalidatePostPaths(tenantContext.tenant?.slug);

  const normalizedPost: TenantPost | undefined = insertedRow
    ? ({
        ...insertedRow,
        show_on_site:
          typeof (insertedRow as any).show_on_site === "boolean"
            ? (insertedRow as any).show_on_site
            : showOnSite,
      } as TenantPost)
    : undefined;

  return {
    success: true,
    message: showOnSite
      ? "Publicação cadastrada e exibida na vitrine!"
      : "Publicação salva no painel (oculta na vitrine, pronta para o Google Meu Negócio)!",
    post: normalizedPost,
  };
}

export async function updatePostAction(
  postId: string,
  formData: FormData
): Promise<PostActionState> {
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
  if (tenantError || !tenantContext) {
    return { error: "Sessão expirada. Faça login novamente." };
  }

  const title = (formData.get("title") as string)?.trim();
  const content = (formData.get("content") as string)?.trim();
  const imageUrl = (formData.get("imageUrl") as string)?.trim() || null;
  const ctaType = (formData.get("ctaType") as string)?.trim() || "booking";
  const ctaLabel = (formData.get("ctaLabel") as string)?.trim() || "Agendar Horário";
  const ctaUrl = (formData.get("ctaUrl") as string)?.trim() || null;
  const rawTags = (formData.get("tags") as string)?.trim() || "";
  const metaDescription = (formData.get("metaDescription") as string)?.trim() || null;
  const rawShowOnSite = formData.get("showOnSite");
  const showOnSite = rawShowOnSite === null ? true : rawShowOnSite !== "false";

  if (!title) {
    return { error: "O título da publicação é obrigatório." };
  }
  if (!content) {
    return { error: "O texto da publicação é obrigatório." };
  }

  const tags = rawTags
    ? rawTags
        .split(",")
        .map((t) => t.trim())
        .filter((t) => t.length > 0)
    : [];

  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  const updatePayload: Record<string, any> = {
    title,
    content,
    image_url: imageUrl,
    cta_type: ctaType,
    cta_label: ctaLabel,
    cta_url: ctaUrl,
    tags: tags.length > 0 ? tags : [],
    meta_description: metaDescription,
    show_on_site: showOnSite,
    is_active: true,
    updated_at: nowIso,
  };

  let { data: updatedRow, error } = await supabase
    .from("tenant_posts")
    .update(updatePayload)
    .eq("id", postId)
    .eq("tenant_id", tenantContext.tenantId)
    .select("*")
    .single();

  if (error && error.code === "PGRST204") {
    const fallbackPayload: Record<string, any> = {
      title,
      content,
      image_url: imageUrl,
      cta_type: ctaType,
      cta_label: ctaLabel,
      cta_url: ctaUrl,
      tags: tags.length > 0 ? tags : [],
      meta_description: metaDescription,
      is_active: showOnSite,
      updated_at: nowIso,
    };
    const res1 = await supabase
      .from("tenant_posts")
      .update(fallbackPayload)
      .eq("id", postId)
      .eq("tenant_id", tenantContext.tenantId)
      .select("*")
      .single();
    updatedRow = res1.data;
    error = res1.error;
  }

  if (error) {
    console.error("[updatePostAction] Erro ao atualizar post:", error);
    return { error: `Erro ao atualizar publicação: ${error.message}` };
  }

  revalidatePostPaths(tenantContext.tenant?.slug);

  const normalizedPost: TenantPost | undefined = updatedRow
    ? ({
        ...updatedRow,
        show_on_site:
          typeof (updatedRow as any).show_on_site === "boolean"
            ? (updatedRow as any).show_on_site
            : showOnSite,
      } as TenantPost)
    : undefined;

  return {
    success: true,
    message: "Publicação atualizada com sucesso!",
    post: normalizedPost,
  };
}

export async function deletePostAction(postId: string): Promise<PostActionState> {
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
  if (tenantError || !tenantContext) {
    return { error: "Sessão expirada." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("tenant_posts")
    .delete()
    .eq("id", postId)
    .eq("tenant_id", tenantContext.tenantId);

  if (error) {
    return { error: "Erro ao excluir publicação." };
  }

  revalidatePostPaths(tenantContext.tenant?.slug);

  return { success: true, message: "Publicação excluída com sucesso." };
}

export async function togglePostShowOnSiteAction(
  postId: string,
  currentShowOnSite: boolean
): Promise<PostActionState> {
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
  if (tenantError || !tenantContext) {
    return { error: "Sessão expirada." };
  }

  const nextValue = !currentShowOnSite;
  const supabase = await createClient();
  const nowIso = new Date().toISOString();

  let { error } = await supabase
    .from("tenant_posts")
    .update({
      show_on_site: nextValue,
      is_active: true,
      updated_at: nowIso,
    })
    .eq("id", postId)
    .eq("tenant_id", tenantContext.tenantId);

  // Fallback caso a coluna show_on_site ainda não tenha sido aplicada no banco remoto
  if (error && error.code === "PGRST204") {
    const fallbackRes = await supabase
      .from("tenant_posts")
      .update({
        is_active: nextValue,
        updated_at: nowIso,
      })
      .eq("id", postId)
      .eq("tenant_id", tenantContext.tenantId);
    error = fallbackRes.error;
  }

  if (error) {
    console.error("[togglePostShowOnSiteAction] Erro:", error);
    return { error: "Erro ao alterar visibilidade da publicação na vitrine." };
  }

  revalidatePostPaths(tenantContext.tenant?.slug);

  return {
    success: true,
    message: nextValue
      ? "Post ativado na vitrine pública."
      : "Post oculto na vitrine (mantido no painel para o Google Meu Negócio).",
  };
}

export async function togglePostStatusAction(
  postId: string,
  currentStatus: boolean
): Promise<PostActionState> {
  return togglePostShowOnSiteAction(postId, currentStatus);
}

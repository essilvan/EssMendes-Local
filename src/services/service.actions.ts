"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { serviceSchema } from "@/lib/validations/service.schema";
import { validateServiceLimit } from "@/config/plans";
import { generateContentWithGemini, extractValidJson } from "@/lib/gemini";
import { resolveServiceEditorialFallback, parseServiceTags } from "@/utils/service-editorial";
import { revalidatePath } from "next/cache";

export interface ServiceActionState {
  success?: boolean;
  error?: string;
  message?: string;
  data?: any;
}

/**
 * 1. Criação de Serviço com Injeção Segura de tenant_id, RLS e Enforcing de Limites de Plano
 */
export async function createServiceAction(
  _prevState: ServiceActionState,
  formData: FormData
): Promise<ServiceActionState> {
  const rawPrice = formData.get("price")?.toString().trim();
  const parsedPrice = rawPrice && rawPrice !== "" ? rawPrice.replace(",", ".") : null;

  const rawDuration = formData.get("durationMinutes")?.toString().trim();

  const rawImageUrl =
    formData.get("imageUrl")?.toString().trim() ??
    formData.get("image_url")?.toString().trim() ??
    "";

  const rawData = {
    name: formData.get("name")?.toString().trim() || "",
    description: formData.get("description")?.toString().trim() || "",
    price: parsedPrice,
    durationMinutes: rawDuration && rawDuration !== "" ? rawDuration : null,
    showDuration: formData.get("showDuration") === "true" || formData.get("showDuration") === "on",
    imageUrl: rawImageUrl || null,
    eyebrow: formData.get("eyebrow")?.toString().trim() || null,
    tags: formData.get("tags")?.toString().trim() || "",
    isActive: formData.get("isActive") === "true" || formData.get("isActive") === "on",
  };

  // Validação Zod dos dados
  const validation = serviceSchema.safeParse(rawData);
  if (!validation.success) {
    const errorMsg = validation.error.issues[0]?.message || "Dados inválidos.";
    console.error("[createServiceAction] Erro de validação:", errorMsg, rawData);
    return { error: errorMsg };
  }

  // Obter tenant_id do usuário logado
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
  if (tenantError || !tenantContext) {
    console.error("[createServiceAction] Erro ao recuperar tenant do usuário:", tenantError);
    return { error: tenantError || "Nenhum estabelecimento associado a esta conta." };
  }

  const supabase = await createClient();

  // Enforcing de Limites de Plano
  const planTier = tenantContext.tenant?.plan_tier || "free";
  const { count: currentServicesCount } = await supabase
    .from("services")
    .select("*", { count: "exact", head: true })
    .eq("tenant_id", tenantContext.tenantId);

  const limitCheck = validateServiceLimit(currentServicesCount || 0, planTier);
  if (!limitCheck.allowed) {
    return {
      error: `Limite de ${limitCheck.limit} serviços atingido no Plano Gratuito. Faça upgrade para o Plano Pro para cadastrar serviços ilimitados.`,
    };
  }

  const { name, description, price, durationMinutes, showDuration, imageUrl, eyebrow, tags, isActive } = validation.data;

  // Inserção com tenant_id garantido e fallbacks seguros
  let insertPayload: Record<string, any> = {
    tenant_id: tenantContext.tenantId,
    name,
    description: description || null,
    price: price ?? null,
    duration_minutes: durationMinutes ?? null,
    show_duration: Boolean(showDuration),
    image_url: imageUrl || null,
    eyebrow: eyebrow ? eyebrow.toUpperCase() : null,
    tags: tags && tags.length > 0 ? tags : null,
    is_active: isActive,
  };

  let insertRes = await supabase
    .from("services")
    .insert(insertPayload)
    .select()
    .single();

  // Caso as colunas opcionais eyebrow/tags ainda não tenham sido migradas no banco remoto
  if (
    insertRes.error &&
    (insertRes.error.message.includes("eyebrow") || insertRes.error.message.includes("tags"))
  ) {
    console.warn("[createServiceAction] Colunas eyebrow/tags ainda não migradas:", insertRes.error.message);
    delete insertPayload.eyebrow;
    delete insertPayload.tags;
    insertRes = await supabase
      .from("services")
      .insert(insertPayload)
      .select()
      .single();
  }

  if (insertRes.error && insertRes.error.message.includes("image_url")) {
    console.error("[createServiceAction] Coluna image_url ausente na tabela services:", insertRes.error);
    return {
      error:
        "A coluna 'image_url' ainda não existe na tabela 'services' do Supabase. Execute a migration SQL: ALTER TABLE public.services ADD COLUMN IF NOT EXISTS image_url TEXT NULL;",
    };
  }

  if (insertRes.error && insertRes.error.message.includes("show_duration")) {
    delete insertPayload.show_duration;
    insertRes = await supabase
      .from("services")
      .insert(insertPayload)
      .select()
      .single();
  }

  if (insertRes.error && insertRes.error.message.includes("duration_minutes") && insertRes.error.message.includes("not-null")) {
    insertPayload.duration_minutes = 0;
    insertRes = await supabase
      .from("services")
      .insert(insertPayload)
      .select()
      .single();
  }

  if (insertRes.error && insertRes.error.message.includes("price") && insertRes.error.message.includes("not-null")) {
    insertPayload.price = 0.00;
    insertRes = await supabase
      .from("services")
      .insert(insertPayload)
      .select()
      .single();
  }

  const { data, error } = insertRes;

  if (error) {
    console.error("[createServiceAction] Erro no Supabase ao inserir serviço:", error);
    return { error: `Erro ao cadastrar serviço no banco: ${error.message}` };
  }

  // Revalidação de cache das páginas afetadas (admin e vitrine pública)
  revalidatePath("/admin/servicos");
  revalidatePath("/admin/dashboard");
  revalidatePath("/", "layout");
  if (tenantContext.tenant?.slug) {
    revalidatePath(`/${tenantContext.tenant.slug}`);
  }

  return {
    success: true,
    message: `Serviço "${data?.name ?? name ?? 'Serviço'}" cadastrado com sucesso!`,
    data,
  };
}

/**
 * 2. Atualização de Serviço com Validação de Propriedade por tenant_id
 */
export async function updateServiceAction(
  _prevState: ServiceActionState,
  formData: FormData
): Promise<ServiceActionState> {
  const id = formData.get("id")?.toString();
  if (!id) {
    return { error: "ID do serviço não fornecido." };
  }

  const rawPrice = formData.get("price")?.toString().trim();
  const parsedPrice = rawPrice && rawPrice !== "" ? rawPrice.replace(",", ".") : null;

  const rawDuration = formData.get("durationMinutes")?.toString().trim();

  const rawImageUrl =
    formData.get("imageUrl")?.toString().trim() ??
    formData.get("image_url")?.toString().trim() ??
    "";

  const rawData = {
    id,
    name: formData.get("name")?.toString().trim() || "",
    description: formData.get("description")?.toString().trim() || "",
    price: parsedPrice,
    durationMinutes: rawDuration && rawDuration !== "" ? rawDuration : null,
    showDuration: formData.get("showDuration") === "true" || formData.get("showDuration") === "on",
    imageUrl: rawImageUrl || null,
    eyebrow: formData.get("eyebrow")?.toString().trim() || null,
    tags: formData.get("tags")?.toString().trim() || "",
    isActive: formData.get("isActive") === "true" || formData.get("isActive") === "on",
  };

  const validation = serviceSchema.safeParse(rawData);
  if (!validation.success) {
    const errorMsg = validation.error.issues[0]?.message || "Dados inválidos.";
    console.error("[updateServiceAction] Erro de validação:", errorMsg, rawData);
    return { error: errorMsg };
  }

  // Obter tenant_id do usuário logado
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
  if (tenantError || !tenantContext) {
    console.error("[updateServiceAction] Erro ao recuperar tenant do usuário:", tenantError);
    return { error: tenantError || "Nenhum estabelecimento associado." };
  }

  const { name, description, price, durationMinutes, showDuration, imageUrl, eyebrow, tags, isActive } = validation.data;
  const supabase = await createClient();

  // Atualização restrita pelo ID do serviço E pelo tenant_id (SEM updated_at para evitar erro no schema cache)
  let updatePayload: Record<string, any> = {
    name,
    description: description || null,
    price: price !== null && price !== undefined ? Number(price) : null,
    duration_minutes: durationMinutes !== null && durationMinutes !== undefined && Number(durationMinutes) > 0 ? Number(durationMinutes) : null,
    show_duration: Boolean(showDuration),
    image_url: imageUrl || null,
    eyebrow: eyebrow ? eyebrow.toUpperCase() : null,
    tags: tags && tags.length > 0 ? tags : null,
    is_active: isActive,
  };

  let updateRes = await supabase
    .from("services")
    .update(updatePayload)
    .eq("id", id)
    .eq("tenant_id", tenantContext.tenantId)
    .select()
    .single();

  if (
    updateRes.error &&
    (updateRes.error.message.includes("eyebrow") || updateRes.error.message.includes("tags"))
  ) {
    console.warn("[updateServiceAction] Colunas eyebrow/tags ainda não migradas:", updateRes.error.message);
    delete updatePayload.eyebrow;
    delete updatePayload.tags;
    updateRes = await supabase
      .from("services")
      .update(updatePayload)
      .eq("id", id)
      .eq("tenant_id", tenantContext.tenantId)
      .select()
      .single();
  }

  if (updateRes.error && updateRes.error.message.includes("image_url")) {
    console.error("[updateServiceAction] Coluna image_url ausente na tabela services:", updateRes.error);
    return {
      error:
        "A coluna 'image_url' ainda não existe na tabela 'services' do Supabase. Execute a migration SQL: ALTER TABLE public.services ADD COLUMN IF NOT EXISTS image_url TEXT NULL;",
    };
  }

  if (updateRes.error && updateRes.error.message.includes("show_duration")) {
    delete updatePayload.show_duration;
    updateRes = await supabase
      .from("services")
      .update(updatePayload)
      .eq("id", id)
      .eq("tenant_id", tenantContext.tenantId)
      .select()
      .single();
  }

  if (updateRes.error && updateRes.error.message.includes("duration_minutes") && updateRes.error.message.includes("not-null")) {
    updatePayload.duration_minutes = 0;
    updateRes = await supabase
      .from("services")
      .update(updatePayload)
      .eq("id", id)
      .eq("tenant_id", tenantContext.tenantId)
      .select()
      .single();
  }

  if (updateRes.error && updateRes.error.message.includes("price") && updateRes.error.message.includes("not-null")) {
    updatePayload.price = 0.00;
    updateRes = await supabase
      .from("services")
      .update(updatePayload)
      .eq("id", id)
      .eq("tenant_id", tenantContext.tenantId)
      .select()
      .single();
  }

  const { data, error } = updateRes;

  if (error) {
    console.error("[updateServiceAction] Erro no Supabase ao atualizar serviço:", error);
    return { error: `Erro ao atualizar serviço no banco: ${error.message}` };
  }

  // Revalidação de cache (admin e vitrine pública)
  revalidatePath("/admin/servicos");
  revalidatePath("/admin/dashboard");
  revalidatePath("/", "layout");
  if (tenantContext.tenant?.slug) {
    revalidatePath(`/${tenantContext.tenant.slug}`);
  }

  return {
    success: true,
    message: `Serviço "${data?.name ?? name ?? 'Serviço'}" atualizado com sucesso!`,
    data,
  };
}

/**
 * 3. Alternância Rápida de Status Ativo/Inativo
 */
export async function toggleServiceStatusAction(
  serviceId: string,
  currentStatus: boolean
): Promise<{ success?: boolean; error?: string }> {
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
  if (tenantError || !tenantContext) {
    console.error("[toggleServiceStatusAction] Usuário sem tenant:", tenantError);
    return { error: tenantError || "Estabelecimento não autenticado." };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("services")
    .update({
      is_active: !currentStatus,
    })
    .eq("id", serviceId)
    .eq("tenant_id", tenantContext.tenantId);

  if (error) {
    console.error("[toggleServiceStatusAction] Erro no Supabase:", error);
    return { error: `Erro ao alterar status: ${error.message}` };
  }

  revalidatePath("/admin/servicos");
  revalidatePath("/admin/dashboard");
  revalidatePath("/", "layout");
  if (tenantContext.tenant?.slug) {
    revalidatePath(`/${tenantContext.tenant.slug}`);
  }

  return { success: true };
}

/**
 * 4. Exclusão de Serviço com Restrição por tenant_id
 */
export async function deleteServiceAction(
  serviceId: string
): Promise<{ success?: boolean; error?: string }> {
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
  if (tenantError || !tenantContext) {
    console.error("[deleteServiceAction] Usuário sem tenant:", tenantError);
    return { error: tenantError || "Estabelecimento não autenticado." };
  }

  const supabase = await createClient();

  const { error } = await supabase
    .from("services")
    .delete()
    .eq("id", serviceId)
    .eq("tenant_id", tenantContext.tenantId);

  if (error) {
    console.error("[deleteServiceAction] Erro no Supabase ao excluir:", error);
    return { error: `Erro ao excluir serviço: ${error.message}` };
  }

  revalidatePath("/admin/servicos");
  revalidatePath("/admin/dashboard");
  revalidatePath("/", "layout");
  if (tenantContext.tenant?.slug) {
    revalidatePath(`/${tenantContext.tenant.slug}`);
  }

  return { success: true };
}

/**
 * 5. Upload de Foto Ilustrativa do Serviço para o bucket público 'establishment-photos'
 *    na pasta `services/{tenantId}/service-${Date.now()}.webp`
 */
export async function uploadServicePhotoAction(
  formData: FormData
): Promise<{ success: boolean; imageUrl?: string; error?: string }> {
  try {
    const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
    if (tenantError || !tenantContext?.tenantId) {
      return {
        success: false,
        error: tenantError || "Sessão expirada. Faça login novamente.",
      };
    }

    const file = formData.get("file") as File | null;
    if (!file || typeof file.arrayBuffer !== "function") {
      return { success: false, error: "Arquivo de imagem inválido." };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const ext = file.type === "image/webp" ? "webp" : file.type === "image/png" ? "png" : "jpg";
    const filePath = `services/${tenantContext.tenantId}/service-${Date.now()}.${ext}`;

    const adminSupabase = createAdminClient();
    const { error: uploadErr } = await adminSupabase.storage
      .from("establishment-photos")
      .upload(filePath, buffer, {
        contentType: file.type || "image/webp",
        cacheControl: "3600",
        upsert: true,
      });

    if (uploadErr) {
      console.error("[uploadServicePhotoAction] Erro storage:", uploadErr);
      return {
        success: false,
        error: "Falha ao salvar foto do serviço no bucket establishment-photos.",
      };
    }

    const { data: publicUrlData } = adminSupabase.storage
      .from("establishment-photos")
      .getPublicUrl(filePath);

    return {
      success: true,
      imageUrl: publicUrlData.publicUrl,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao enviar foto do serviço.",
    };
  }
}

/**
 * 6. Geração de Detalhes SEO com IA (Gemini) para o serviço:
 *    gera eyebrow (micro-título em caixa alta), descrição técnica clara para SEO local
 *    e 3 a 5 tags de peças/sub-serviços a partir do nome do serviço.
 */
export async function generateServiceSeoDetailsAction(input: {
  name: string;
  description?: string;
  businessCategory?: string | null;
  tenantName?: string | null;
}): Promise<{
  success: boolean;
  data?: {
    eyebrow: string;
    description: string;
    tags: string[];
  };
  error?: string;
}> {
  const { data: tenantContext, error: tenantError } = await getAuthenticatedTenant();
  if (tenantError || !tenantContext?.tenantId) {
    return {
      success: false,
      error: tenantError || "Sessão expirada. Faça login novamente.",
    };
  }

  const cleanName = String(input?.name || "").trim();
  if (cleanName.length < 2) {
    return {
      success: false,
      error: "Digite o Nome do Serviço antes de gerar os detalhes SEO com IA.",
    };
  }

  const fallback = resolveServiceEditorialFallback({
    name: cleanName,
    description: input.description,
  });

  if (!process.env.GEMINI_API_KEY) {
    return { success: true, data: fallback };
  }

  const niche = input.businessCategory || "Oficina Mecânica / Auto Center";
  const prompt = `Você é um especialista em SEO Local e copywriting técnico para vitrines de negócios no Brasil.
A partir do serviço informado, gere ESTRITAMENTE um JSON válido em Português do Brasil (PT-BR) com:
1. "eyebrow": micro-título editorial curto em CAIXA ALTA (2 a 4 palavras, ex: "PROTEÇÃO DO MOTOR", "DIREÇÃO PRECISA", "SEGURANÇA NA FRENAGEM").
2. "description": descrição técnica clara, persuasiva e otimizada para SEO local (máximo 220 caracteres, 1 a 2 frases diretas, sem exageros e sem placeholders).
3. "tags": array com 3 a 5 nomes curtos de peças ou sub-serviços incluídos (ex: ["Óleo do motor", "Filtro de óleo", "Filtro de ar", "Filtro de combustível"]).

DADOS DO SERVIÇO:
- Nome do serviço: "${cleanName}"
- Descrição atual (se houver): "${(input.description || "").trim()}"
- Segmento/Nicho: "${niche}"
- Empresa: "${input.tenantName || tenantContext.tenant?.name || "Estabelecimento"}"

FORMATO EXATO DO JSON:
{
  "eyebrow": "PROTEÇÃO DO MOTOR",
  "description": "...",
  "tags": ["...", "...", "...", "..."]
}`;

  try {
    const raw = await generateContentWithGemini(prompt, {
      temperature: 0.35,
      maxOutputTokens: 400,
      responseMimeType: "application/json",
      timeoutMs: 9000,
    });

    const parsed = extractValidJson(raw, {});
    const eyebrow =
      typeof parsed?.eyebrow === "string" && parsed.eyebrow.trim().length >= 3
        ? parsed.eyebrow.trim().toUpperCase().slice(0, 60)
        : fallback.eyebrow;

    const description =
      typeof parsed?.description === "string" && parsed.description.trim().length >= 15
        ? parsed.description.trim().slice(0, 320)
        : fallback.description;

    const parsedTags = parseServiceTags(parsed?.tags);
    const tags = parsedTags.length >= 2 ? parsedTags.slice(0, 5) : fallback.tags;

    return {
      success: true,
      data: { eyebrow, description, tags },
    };
  } catch (err) {
    console.warn("[generateServiceSeoDetailsAction] Fallback editorial ativado:", err);
    return { success: true, data: fallback };
  }
}

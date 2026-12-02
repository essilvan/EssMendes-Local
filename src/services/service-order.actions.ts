"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";

export interface ServiceOrder {
  id: string;
  store_id: string;
  client_name: string;
  client_whatsapp: string;
  vehicle_model: string;
  vehicle_plate: string;
  service_performed: string;
  current_km: number;
  interval_km: number;
  next_review_km: number;
  service_date: string;
  reminder_date: string;
  review_reminder_sent: boolean;
  google_review_sent: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceOrderActionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

const createServiceOrderSchema = z.object({
  client_name: z
    .string()
    .trim()
    .min(2, "Informe o nome do cliente (mínimo 2 caracteres).")
    .max(120),
  client_whatsapp: z
    .string()
    .trim()
    .min(10, "Informe o WhatsApp do cliente com DDD.")
    .max(30),
  vehicle_model: z
    .string()
    .trim()
    .min(2, "Informe o modelo do veículo.")
    .max(120),
  vehicle_plate: z
    .string()
    .trim()
    .min(6, "Informe a placa do veículo.")
    .max(12),
  service_performed: z
    .string()
    .trim()
    .min(2, "Informe o serviço realizado.")
    .max(250),
  current_km: z.coerce
    .number()
    .int("O KM atual deve ser um número inteiro.")
    .min(0, "O KM atual não pode ser negativo.")
    .max(9999999),
  interval_km: z.coerce
    .number()
    .int("O intervalo de KM deve ser um número inteiro.")
    .min(500, "O intervalo de KM deve ser de pelo menos 500 km.")
    .max(500000),
  interval_months: z.coerce
    .number()
    .int("O intervalo em meses deve ser um número inteiro.")
    .min(1, "O intervalo deve ser de pelo menos 1 mês.")
    .max(120),
  service_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Data da OS inválida (use AAAA-MM-DD)."),
});

const markFlagSchema = z.object({
  id: z.string().uuid("ID da Ordem de Serviço inválido."),
  flag: z.enum(["google_review_sent", "review_reminder_sent"]),
  value: z.boolean().default(true),
});

function addMonthsToDateString(dateStr: string, months: number): string {
  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr) - 1;
  const day = Number(dayStr);

  const targetMonthIndex = month + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;

  // Garante dia válido no mês de destino (ex: 31 jan + 1 mês -> 28/29 fev)
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, normalizedMonth + 1, 0)
  ).getUTCDate();
  const safeDay = Math.min(day, lastDayOfTargetMonth);

  const yyyy = String(targetYear).padStart(4, "0");
  const mm = String(normalizedMonth + 1).padStart(2, "0");
  const dd = String(safeDay).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export async function createServiceOrderAction(
  input: z.input<typeof createServiceOrderSchema>
): Promise<ServiceOrderActionResult<ServiceOrder>> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx?.tenantId) {
      return {
        success: false,
        error: authError || "Sessão expirada. Faça login novamente.",
      };
    }

    const parsed = createServiceOrderSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados da OS inválidos.",
      };
    }

    const v = parsed.data;
    const normalizedPlate = v.vehicle_plate
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, "");
    const nextReviewKm = v.current_km + v.interval_km;
    const reminderDate = addMonthsToDateString(
      v.service_date,
      v.interval_months
    );

    const supabase = createAdminClient();
    const { data, error: dbError } = await supabase
      .from("service_orders")
      .insert({
        store_id: tenantCtx.tenantId,
        client_name: v.client_name,
        client_whatsapp: v.client_whatsapp,
        vehicle_model: v.vehicle_model,
        vehicle_plate: normalizedPlate,
        service_performed: v.service_performed,
        current_km: v.current_km,
        interval_km: v.interval_km,
        next_review_km: nextReviewKm,
        service_date: v.service_date,
        reminder_date: reminderDate,
        review_reminder_sent: false,
        google_review_sent: false,
      })
      .select("*")
      .single();

    if (dbError || !data) {
      console.error("[createServiceOrderAction] Erro Supabase:", dbError);
      if (dbError?.code === "42P01") {
        return {
          success: false,
          error:
            "A tabela 'service_orders' ainda não foi criada no Supabase. Execute a migração SQL no painel do Supabase.",
        };
      }
      return {
        success: false,
        error: dbError?.message || "Não foi possível registrar a Ordem de Serviço.",
      };
    }

    revalidatePath("/admin/os-revisoes");
    return { success: true, data: data as ServiceOrder };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Erro inesperado ao registrar OS.";
    console.error("[createServiceOrderAction] Exceção:", err);
    return { success: false, error: msg };
  }
}

export async function markServiceOrderFlagAction(
  input: z.input<typeof markFlagSchema>
): Promise<ServiceOrderActionResult<ServiceOrder>> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx?.tenantId) {
      return {
        success: false,
        error: authError || "Sessão expirada. Faça login novamente.",
      };
    }

    const parsed = markFlagSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Parâmetros inválidos.",
      };
    }

    const { id, flag, value } = parsed.data;
    const supabase = createAdminClient();

    const { data, error: dbError } = await supabase
      .from("service_orders")
      .update({
        [flag]: value,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("store_id", tenantCtx.tenantId)
      .select("*")
      .single();

    if (dbError || !data) {
      console.error("[markServiceOrderFlagAction] Erro Supabase:", dbError);
      return {
        success: false,
        error: "Falha ao atualizar status de envio da OS.",
      };
    }

    revalidatePath("/admin/os-revisoes");
    return { success: true, data: data as ServiceOrder };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Erro ao atualizar status da OS.";
    return { success: false, error: msg };
  }
}

export async function deleteServiceOrderAction(
  id: string
): Promise<ServiceOrderActionResult<{ id: string }>> {
  try {
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx?.tenantId) {
      return {
        success: false,
        error: authError || "Sessão expirada. Faça login novamente.",
      };
    }

    const idCheck = z.string().uuid().safeParse(id);
    if (!idCheck.success) {
      return { success: false, error: "ID de OS inválido." };
    }

    const supabase = createAdminClient();
    const { error: dbError } = await supabase
      .from("service_orders")
      .delete()
      .eq("id", idCheck.data)
      .eq("store_id", tenantCtx.tenantId);

    if (dbError) {
      console.error("[deleteServiceOrderAction] Erro Supabase:", dbError);
      return { success: false, error: "Falha ao excluir a OS." };
    }

    revalidatePath("/admin/os-revisoes");
    return { success: true, data: { id: idCheck.data } };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Erro ao excluir a OS.";
    return { success: false, error: msg };
  }
}

import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PublicVehicleHistoryItem {
  id: string;
  vehicle_model: string;
  vehicle_plate: string;
  service_performed: string;
  service_date: string;
  current_km: number;
  next_review_km: number;
  reminder_date: string;
}

function jsonWithCors(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(payload, { status, headers: CORS_HEADERS });
}

function normalizePlate(raw: unknown): string {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function formatPlateWithHyphen(normalized: string): string {
  if (normalized.length === 7) {
    return `${normalized.slice(0, 3)}-${normalized.slice(3)}`;
  }
  return normalized;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const storeId =
      typeof body?.store_id === "string" ? body.store_id.trim() : "";
    const normalizedPlate = normalizePlate(body?.plate);
    const phoneLast4 = String(body?.phone_last4 || "").replace(/\D/g, "");

    if (!UUID_REGEX.test(storeId)) {
      return jsonWithCors(
        { success: false, error: "Oficina não identificada." },
        400
      );
    }

    if (normalizedPlate.length < 6 || normalizedPlate.length > 8) {
      return jsonWithCors(
        { success: false, error: "Informe uma placa válida (ex: ABC-1D23)." },
        400
      );
    }

    if (phoneLast4.length !== 4) {
      return jsonWithCors(
        {
          success: false,
          error: "Informe exatamente os 4 últimos dígitos do WhatsApp.",
        },
        400
      );
    }

    const hyphenatedPlate = formatPlateWithHyphen(normalizedPlate);
    const supabase = createAdminClient();

    // Consulta segura filtrada pela oficina atual e possíveis formatos de placa (com/sem hífen)
    const { data, error } = await supabase
      .from("service_orders")
      .select(
        "id, vehicle_model, vehicle_plate, service_performed, service_date, current_km, next_review_km, reminder_date, client_whatsapp"
      )
      .eq("store_id", storeId)
      .or(
        `vehicle_plate.ilike.${normalizedPlate},vehicle_plate.ilike.${hyphenatedPlate}`
      )
      .order("service_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      console.error("[/api/vehicle-history] Erro ao consultar service_orders:", error);
      if (error.code === "42P01") {
        return jsonWithCors({ success: true, records: [] }, 200);
      }
      return jsonWithCors(
        {
          success: false,
          error: "Não foi possível consultar o histórico no momento.",
        },
        500
      );
    }

    const rows = Array.isArray(data) ? data : [];

    // Confirma placa normalizada e 4 últimos dígitos do WhatsApp sem expor PII (LGPD)
    const matchedRecords: PublicVehicleHistoryItem[] = rows
      .filter((row: any) => {
        const rowPlate = normalizePlate(row?.vehicle_plate);
        const rowPhoneDigits = String(row?.client_whatsapp || "").replace(
          /\D/g,
          ""
        );
        return (
          rowPlate === normalizedPlate &&
          rowPhoneDigits.length >= 4 &&
          rowPhoneDigits.endsWith(phoneLast4)
        );
      })
      .map((row: any) => ({
        id: String(row.id),
        vehicle_model: String(row.vehicle_model || "Veículo"),
        vehicle_plate: formatPlateWithHyphen(normalizePlate(row.vehicle_plate)),
        service_performed: String(row.service_performed || ""),
        service_date: String(row.service_date || ""),
        current_km: Number(row.current_km || 0),
        next_review_km: Number(row.next_review_km || 0),
        reminder_date: String(row.reminder_date || ""),
      }));

    return jsonWithCors(
      {
        success: true,
        records: matchedRecords,
      },
      { status: 200 }.status
    );
  } catch (err) {
    console.error("[/api/vehicle-history] Exceção:", err);
    return jsonWithCors(
      {
        success: false,
        error: "Erro interno ao consultar o histórico do veículo.",
      },
      500
    );
  }
}

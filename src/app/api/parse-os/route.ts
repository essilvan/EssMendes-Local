import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface ParsedOsPayload {
  client_name: string;
  client_whatsapp: string;
  vehicle_model: string;
  vehicle_plate: string;
  service_performed: string;
  current_km: number | null;
  suggested_interval_km: number;
  suggested_interval_months: number;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB

function formatPlate(raw: unknown): string {
  const cleaned = String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (cleaned.length === 7) {
    return `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`;
  }
  return cleaned.slice(0, 10);
}

function normalizeWhatsappDigits(raw: unknown): string {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 11);
}

function normalizeKm(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return Math.round(raw);
  }
  const digits = String(raw).replace(/\D/g, "");
  if (!digits) return null;
  const parsed = parseInt(digits, 10);
  return Number.isNaN(parsed) ? null : parsed;
}

function normalizeInterval(
  rawKm: unknown,
  rawMonths: unknown,
  serviceText: string
): { km: number; months: number } {
  const lower = serviceText.toLowerCase();
  const parsedKm = normalizeKm(rawKm);
  const parsedMonths = normalizeKm(rawMonths);

  if (parsedKm && parsedKm >= 500 && parsedMonths && parsedMonths >= 1) {
    return { km: parsedKm, months: parsedMonths };
  }

  if (/correia\s*dentada|kit\s*distribui/i.test(lower)) {
    return { km: 50000, months: 36 };
  }
  if (/mineral|20w50|15w40/i.test(lower)) {
    return { km: 5000, months: 5 };
  }
  return { km: 10000, months: 5 };
}

export async function POST(request: Request) {
  try {
    // 1. Garante que apenas usuários autenticados no painel podem consumir a IA
    const { data: tenantCtx, error: authError } = await getAuthenticatedTenant();
    if (authError || !tenantCtx?.tenantId) {
      return NextResponse.json(
        { error: authError || "Sessão expirada. Faça login novamente." },
        { status: 401 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY não configurada no servidor." },
        { status: 500 }
      );
    }

    // 2. Lê a imagem via multipart/form-data (upload/Ctrl+V) ou JSON base64
    let base64Data = "";
    let mimeType = "image/jpeg";
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;

      if (!file || typeof file !== "object" || !("arrayBuffer" in file)) {
        return NextResponse.json(
          { error: "Nenhuma imagem enviada para leitura." },
          { status: 400 }
        );
      }

      if (file.size === 0) {
        return NextResponse.json(
          { error: "O arquivo de imagem está vazio." },
          { status: 400 }
        );
      }

      if (file.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "A imagem deve ter no máximo 10MB." },
          { status: 400 }
        );
      }

      mimeType = file.type || "image/jpeg";
      if (!mimeType.startsWith("image/")) {
        return NextResponse.json(
          { error: "Envie um arquivo de imagem válido (JPG, PNG ou WEBP)." },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      base64Data = buffer.toString("base64");
    } else {
      const body = await request.json().catch(() => ({}));
      const rawImage = String(body?.imageBase64 || body?.image || "").trim();
      if (!rawImage) {
        return NextResponse.json(
          { error: "Imagem da Ordem de Serviço não informada." },
          { status: 400 }
        );
      }

      const dataUrlMatch = rawImage.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (dataUrlMatch) {
        mimeType = dataUrlMatch[1];
        base64Data = dataUrlMatch[2];
      } else {
        mimeType = String(body?.mimeType || "image/jpeg");
        base64Data = rawImage;
      }
    }

    // 3. Chama Gemini 3.5 Flash Lite com saída estritamente JSON
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-3.5-flash-lite",
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    });

    const prompt = `Você é um especialista em oficinas mecânicas brasileiras e leitura de Ordens de Serviço (OS), orçamentos e notas de manutenção automotiva (impressas ou manuscritas).

Analise cuidadosamente a imagem da Ordem de Serviço fornecida e extraia os dados solicitados.
Retorne ESTRITAMENTE um objeto JSON válido com exatamente estas chaves:
{
  "client_name": "string ou vazio",
  "client_whatsapp": "apenas dígitos com DDD ou vazio",
  "vehicle_model": "marca/modelo/ano ou vazio",
  "vehicle_plate": "placa formatada ou vazio",
  "service_performed": "resumo técnico claro dos serviços realizados",
  "current_km": numero_inteiro_ou_null,
  "suggested_interval_km": numero_inteiro,
  "suggested_interval_months": numero_inteiro
}

Regras obrigatórias:
- Se algum campo não estiver legível ou não existir na imagem, retorne "" (string vazia) ou null para current_km. Nunca invente dados.
- client_whatsapp: somente números com DDD (ex: "61999998888"), sem espaços, parênteses ou traços.
- vehicle_plate: placa brasileira em maiúsculas (ex: "ABC-1D23" ou "ABC-1234").
- current_km: apenas número inteiro da quilometragem atual do veículo (ex: 85400), ou null se não constar.
- service_performed: resumo técnico objetivo em português dos principais serviços realizados na OS (ex: "Troca de óleo sintético 5W30, filtro de óleo e alinhamento").
- suggested_interval_km: escolha 5000 se envolver óleo mineral (ex: 20W50/15W40), 50000 se envolver correia dentada/kit distribuição, ou 10000 para óleo sintético/revisão geral/alinhamento.
- suggested_interval_months: 36 para correia dentada, ou 5 para troca de óleo/revisão/alinhamento.`;

    const result = await model.generateContent([
      { text: prompt },
      {
        inlineData: {
          mimeType,
          data: base64Data,
        },
      },
    ]);

    const rawText = result.response.text()?.trim() || "";
    if (!rawText) {
      return NextResponse.json(
        { error: "A IA não conseguiu extrair texto desta imagem. Tente uma foto mais nítida." },
        { status: 422 }
      );
    }

    let parsedRaw: Record<string, unknown> = {};
    try {
      const cleaned = rawText
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```\s*$/i, "")
        .trim();
      parsedRaw = JSON.parse(cleaned);
    } catch {
      return NextResponse.json(
        { error: "Não foi possível interpretar o retorno da IA. Tente novamente com outra foto." },
        { status: 422 }
      );
    }

    const servicePerformed = String(parsedRaw.service_performed || "").trim();
    const interval = normalizeInterval(
      parsedRaw.suggested_interval_km,
      parsedRaw.suggested_interval_months,
      servicePerformed
    );

    const responsePayload: ParsedOsPayload = {
      client_name: String(parsedRaw.client_name || "").trim(),
      client_whatsapp: normalizeWhatsappDigits(parsedRaw.client_whatsapp),
      vehicle_model: String(parsedRaw.vehicle_model || "").trim(),
      vehicle_plate: formatPlate(parsedRaw.vehicle_plate),
      service_performed: servicePerformed,
      current_km: normalizeKm(parsedRaw.current_km),
      suggested_interval_km: interval.km,
      suggested_interval_months: interval.months,
    };

    return NextResponse.json(responsePayload, { status: 200 });
  } catch (err) {
    console.error("[/api/parse-os] Erro ao ler foto da OS com IA:", err);
    const msg =
      err instanceof Error
        ? err.message
        : "Falha ao processar a foto da Ordem de Serviço.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

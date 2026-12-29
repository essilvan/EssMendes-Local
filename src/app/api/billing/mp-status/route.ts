import { NextResponse } from "next/server";
import { MercadoPagoConfig, Payment } from "mercadopago";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const client = new MercadoPagoConfig({
  accessToken: process.env.MERCADO_PAGO_ACCESS_TOKEN || "",
});

export async function GET(req: Request) {
  return handleStatusCheck(req);
}

export async function POST(req: Request) {
  return handleStatusCheck(req);
}

function resolveChargeInfo(payment: any): {
  tenantId: string | null;
  chargeType: "setup" | "monthly";
  planTier: string | null;
  offerType: string | null;
  period: string | null;
  days: number;
  amount: number | null;
} {
  let tenantId: string | null =
    payment?.metadata?.tenant_id ? String(payment.metadata.tenant_id) : null;
  let offerType: string | null =
    payment?.metadata?.offer_type ? String(payment.metadata.offer_type) : null;
  let metaChargeType: string | null =
    payment?.metadata?.charge_type ? String(payment.metadata.charge_type) : null;
  let planTier: string | null =
    payment?.metadata?.plan_tier ? String(payment.metadata.plan_tier) : null;
  let period: string | null =
    payment?.metadata?.period ? String(payment.metadata.period) : null;
  let days = period === "yearly" ? 365 : 30;
  let amount: number | null =
    payment?.transaction_amount ? Number(payment.transaction_amount) : null;

  if (payment?.external_reference) {
    try {
      const parsed = JSON.parse(payment.external_reference);
      if (parsed && typeof parsed === "object") {
        tenantId = tenantId || parsed.tenantId || null;
        offerType = offerType || parsed.offerType || parsed.type || null;
        metaChargeType = metaChargeType || parsed.charge_type || null;
        planTier = planTier || parsed.plan_tier || null;
        period = period || parsed.period || null;
        if (!amount && parsed.amount) amount = Number(parsed.amount);
        days =
          Number(parsed.days) ||
          (period === "yearly" || offerType === "yearly" ? 365 : 30);
      } else if (!tenantId) {
        tenantId = String(payment.external_reference);
      }
    } catch {
      if (!tenantId) {
        tenantId = String(payment.external_reference);
      }
    }
  }

  const isSetupCharge =
    metaChargeType === "setup" ||
    (!metaChargeType &&
      (offerType === "setup" ||
        offerType === "setup_monthly" ||
        offerType === "semiannual"));

  return {
    tenantId,
    chargeType: isSetupCharge ? "setup" : "monthly",
    planTier,
    offerType,
    period,
    days,
    amount,
  };
}

async function handleStatusCheck(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    let paymentId = searchParams.get("paymentId") || searchParams.get("id");
    let queryTenantId = searchParams.get("tenantId");

    if (req.method === "POST") {
      try {
        const body = await req.json();
        paymentId = paymentId || body.paymentId || body.id;
        queryTenantId = queryTenantId || body.tenantId;
      } catch {
        // Ignora erro de parse de body
      }
    }

    const cleanPaymentId = String(paymentId || "").trim();
    if (!cleanPaymentId) {
      return NextResponse.json(
        {
          success: false,
          approved: false,
          status: "invalid_request",
          error: "paymentId é obrigatório para verificar o status da transação Pix.",
        },
        { status: 400 }
      );
    }

    // Consulta EXCLUSIVAMENTE o status deste paymentId específico diretamente no Mercado Pago.
    // NUNCA aprova com base em tenant.setup_paid ou em pagamentos anteriores do banco.
    // Confia APENAS no tenantId retornado nos metadados/external_reference oficiais do pagamento.
    const paymentInstance = new Payment(client);
    const payment = await paymentInstance.get({ id: cleanPaymentId });
    const mpStatus = String(payment?.status || "pending").toLowerCase();
    const info = resolveChargeInfo(payment);
    const effectiveTenantId = info.tenantId || null;

    if (mpStatus !== "approved") {
      return NextResponse.json({
        success: true,
        approved: false,
        status: mpStatus,
        paymentId: cleanPaymentId,
        chargeType: info.chargeType,
        offerType: info.offerType,
      });
    }

    // Pagamento REALMENTE aprovado no Mercado Pago para este paymentId específico
    if (effectiveTenantId) {
      const supabaseKey =
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        supabaseKey
      );

      const isYearly =
        info.period === "yearly" ||
        info.offerType === "yearly" ||
        info.days >= 365;
      const effectiveDays = isYearly ? 365 : info.days || 30;

      const now = new Date();
      const expirationDate = new Date();
      if (isYearly) {
        expirationDate.setFullYear(expirationDate.getFullYear() + 1);
      } else {
        expirationDate.setDate(expirationDate.getDate() + effectiveDays);
      }

      const updatePayload: Record<string, any> = {
        subscription_status: "active",
        mp_payment_id: cleanPaymentId,
        current_period_end: expirationDate.toISOString(),
        subscription_expires_at: expirationDate.toISOString(),
        next_billing_date: expirationDate.toISOString(),
        updated_at: now.toISOString(),
      };

      if (info.planTier) {
        updatePayload.plan_tier = info.planTier;
      }

      if (info.chargeType === "monthly") {
        updatePayload.last_monthly_payment_at = now.toISOString();
        if (info.amount && info.amount > 0) {
          updatePayload.monthly_fee_amount = info.amount;
        }
      }

      if (info.offerType) {
        updatePayload.subscription_plan = info.offerType;
      }

      if (info.chargeType === "setup") {
        updatePayload.setup_paid = true;
        updatePayload.setup_fee_paid = true;
        updatePayload.setup_paid_at = now.toISOString();
        updatePayload.subscription_starts_at = now.toISOString();
      }

      let { error: updateError } = await supabase
        .from("tenants")
        .update(updatePayload)
        .eq("id", effectiveTenantId);

      if (
        updateError &&
        (updateError.message?.includes("next_billing_date") ||
          updateError.message?.includes("last_monthly_payment_at"))
      ) {
        if (updateError.message.includes("next_billing_date")) {
          delete updatePayload.next_billing_date;
        }
        if (updateError.message.includes("last_monthly_payment_at")) {
          delete updatePayload.last_monthly_payment_at;
        }
        await supabase
          .from("tenants")
          .update(updatePayload)
          .eq("id", effectiveTenantId);
      }
    }

    return NextResponse.json({
      success: true,
      approved: true,
      status: "approved",
      paymentId: cleanPaymentId,
      chargeType: info.chargeType,
      offerType: info.offerType,
      isSetupPaid: info.chargeType === "setup",
    });
  } catch (err: any) {
    console.error("[MP-Status] Erro ao consultar paymentId no Mercado Pago:", err);
    return NextResponse.json(
      {
        success: false,
        approved: false,
        status: "pending",
        error: err?.message || "Erro ao consultar status no Mercado Pago.",
      },
      { status: 502 }
    );
  }
}

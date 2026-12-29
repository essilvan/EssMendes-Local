import { NextResponse } from "next/server";
import { MercadoPagoConfig, Payment } from "mercadopago";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const client = new MercadoPagoConfig({
  accessToken: process.env.MERCADO_PAGO_ACCESS_TOKEN || "",
});

export async function GET() {
  return NextResponse.json({ status: "ok", message: "Billing Webhook Endpoint Active" }, { status: 200 });
}

export async function POST(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    let topic = searchParams.get("topic") || searchParams.get("type");
    let id = searchParams.get("id") || searchParams.get("data.id");

    // Mercado Pago pode enviar notificação via Webhooks v2 no corpo JSON
    if (!id || !topic) {
      try {
        const body = await req.json();
        topic = topic || body?.type || body?.topic || (body?.action?.startsWith("payment") ? "payment" : null);
        id = id || body?.data?.id || body?.id;
      } catch {
        // Corpo não é JSON ou vazio
      }
    }

    if (topic === "payment" && id) {
      const paymentInstance = new Payment(client);
      const payment = await paymentInstance.get({ id: String(id) });

      if (payment.status === "approved" && (payment.external_reference || payment.metadata)) {
        let tenantId = payment.metadata?.tenant_id ? String(payment.metadata.tenant_id) : "";
        let offerType: string | null = payment.metadata?.offer_type ? String(payment.metadata.offer_type) : null;
        let metaChargeType: string | null = payment.metadata?.charge_type ? String(payment.metadata.charge_type) : null;
        let planTier: string | null = payment.metadata?.plan_tier ? String(payment.metadata.plan_tier) : null;
        let period: string | null = payment.metadata?.period ? String(payment.metadata.period) : null;
        let days = period === "yearly" ? 365 : 30;

        if (payment.external_reference) {
          try {
            const parsed = JSON.parse(payment.external_reference);
            if (parsed && typeof parsed === "object" && parsed.tenantId) {
              tenantId = tenantId || parsed.tenantId;
              offerType = offerType || parsed.offerType || parsed.type || null;
              metaChargeType = metaChargeType || parsed.charge_type || null;
              planTier = planTier || parsed.plan_tier || null;
              period = period || parsed.period || null;
              days = Number(parsed.days) || (period === "yearly" || offerType === "yearly" ? 365 : 30);
            } else if (!tenantId) {
              tenantId = String(payment.external_reference);
            }
          } catch {
            if (!tenantId) {
              tenantId = String(payment.external_reference);
            }
          }
        }

        if (tenantId) {
          const supabaseKey =
            process.env.SUPABASE_SERVICE_ROLE_KEY ||
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

          const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            supabaseKey
          );

          // Se o pagamento for do ciclo anual: 365 dias à frente (+ 1 year). Se for mensal: 30 dias à frente (+ 30 days).
          const isYearly = period === "yearly" || offerType === "yearly" || days >= 365;
          const effectiveDays = isYearly ? 365 : days;

          const now = new Date();
          const expirationDate = new Date();
          if (isYearly) {
            expirationDate.setFullYear(expirationDate.getFullYear() + 1);
          } else {
            expirationDate.setDate(expirationDate.getDate() + effectiveDays);
          }

          const updatePayload: Record<string, any> = {
            subscription_status: "active",
            mp_payment_id: String(id),
            current_period_end: expirationDate.toISOString(),
            subscription_expires_at: expirationDate.toISOString(),
            next_billing_date: expirationDate.toISOString(),
            updated_at: now.toISOString(),
          };

          if (planTier) {
            updatePayload.plan_tier = planTier;
          }

          if (offerType) {
            updatePayload.subscription_plan = offerType;
          }

          const isSetupOffer =
            metaChargeType === "setup" ||
            (!metaChargeType &&
              (offerType === "setup" ||
                offerType === "setup_monthly" ||
                offerType === "semiannual"));

          if (isSetupOffer) {
            updatePayload.setup_paid = true;
            updatePayload.setup_fee_paid = true;
            updatePayload.setup_paid_at = now.toISOString();
            updatePayload.subscription_starts_at = now.toISOString();
          } else {
            updatePayload.last_monthly_payment_at = now.toISOString();
            if (payment.transaction_amount && Number(payment.transaction_amount) > 0) {
              updatePayload.monthly_fee_amount = Number(payment.transaction_amount);
            }
          }

          let { error: updateError } = await supabase
            .from("tenants")
            .update(updatePayload)
            .eq("id", tenantId);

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
            const retryResult = await supabase
              .from("tenants")
              .update(updatePayload)
              .eq("id", tenantId);
            updateError = retryResult.error;
          }

          if (updateError) {
            console.error("[Webhook Billing] Erro ao atualizar tenant:", updateError);
          } else {
            console.log(
              `[Webhook Billing] Assinatura (${offerType || "mensal"}) ativada para tenant ${tenantId} até ${expirationDate.toISOString()}`
            );
          }
        }
      }
    }

    return NextResponse.json({ status: "ok" }, { status: 200 });
  } catch (error: any) {
    console.error("[Webhook Billing] Erro no processamento:", error);
    // Sempre retornar 200 para o Mercado Pago não reenviar em loop caso ocorra falha transitória
    return NextResponse.json({ status: "ok", error: error?.message }, { status: 200 });
  }
}

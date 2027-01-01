import { NextResponse } from "next/server";
import { MercadoPagoConfig, Payment, Preference } from "mercadopago";
import { getAuthenticatedTenant } from "@/lib/supabase/tenant";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import type { OfferType } from "@/types";

export const dynamic = "force-dynamic";

interface OfferConfig {
  unitPrice: number;
  getTitle: (name: string) => string;
  days: number;
  itemId: string;
}

const OFFERS_MAP: Record<OfferType, OfferConfig> = {
  setup: {
    unitPrice: 197.00,
    getTitle: (name) => `Taxa de Implantação e Setup - ${name}`,
    days: 30,
    itemId: "taxa-setup-implantacao",
  },
  setup_monthly: {
    unitPrice: 297.00,
    getTitle: (name) => `Setup Profissional + 1º Mês Vitrine EssMendes - ${name}`,
    days: 30,
    itemId: "setup-profissional-1mes",
  },
  semiannual: {
    unitPrice: 497.00,
    getTitle: (name) => `Plano Semestral (Setup Grátis + 6 Meses) - ${name}`,
    days: 180,
    itemId: "plano-semestral-setup-gratis",
  },
  monthly_renewal: {
    unitPrice: 97.00,
    getTitle: (name) => `Mensalidade Vitrine EssMendes - ${name}`,
    days: 30,
    itemId: "mensalidade-vitrine-essmendes",
  },
  yearly: {
    unitPrice: 970.00,
    getTitle: (name) => `Plano Anual Vitrine EssMendes - ${name}`,
    days: 365,
    itemId: "plano-anual-vitrine-essmendes",
  },
};

const SUPER_ADMIN_BLOCKED_PAYER_EMAILS = new Set([
  "essmendestecnologia@gmail.com",
  "essilvanmendes@gmail.com",
  "admin@essmendes.com",
  "superadmin@essmendes.com",
  "contato@essmendes.com.br",
  "financeiro@essmendes.com.br",
]);

function isValidClientEmail(raw?: string | null): boolean {
  const clean = String(raw || "").trim().toLowerCase();
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return false;
  if (SUPER_ADMIN_BLOCKED_PAYER_EMAILS.has(clean)) return false;
  return true;
}

function buildNeutralPayerEmail(tenantSlug?: string | null, tenantId?: string | null): string {
  const safeSlug = String(tenantSlug || tenantId || "cliente")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return `pagamentos+${safeSlug || "cliente"}@clientes.oficinatec.com.br`;
}

export async function POST(req: Request) {
  try {
    const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
    if (!accessToken) {
      console.error("[MP-Checkout] MERCADO_PAGO_ACCESS_TOKEN não configurado no servidor.");
      return NextResponse.json(
        { error: "Configuração do Mercado Pago ausente no servidor." },
        { status: 500 }
      );
    }

    const client = new MercadoPagoConfig({ accessToken });

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }

    let tenantId = body.tenantId;
    let tenantName = body.tenantName;
    let tenantSlug = body.tenantSlug || "";
    let email = body.clientEmail || body.payerEmail || body.email || "";
    let payerCpf = body.payerCpf || body.cpf || body.cnpj || body.identification;
    let payerName = body.payerName || body.name || body.fullName;
    const method = body.method || "pix";

    // Se estiver autenticado, complementa com os dados da sessão do tenant
    // IMPORTANTE: Nunca usar o e-mail do Super Admin logado como payer.email no Mercado Pago
    const { data: authContext } = await getAuthenticatedTenant();
    if (authContext?.tenant) {
      if (authContext.isSuperAdmin && body.tenantId) {
        tenantId = body.tenantId;
        tenantName = body.tenantName || tenantName;
      } else {
        tenantId = authContext.tenantId || tenantId;
        tenantName = tenantName || authContext.tenant.name;
        tenantSlug = tenantSlug || authContext.tenant.slug || "";
        if (!isValidClientEmail(email) && !authContext.isSuperAdmin && isValidClientEmail(authContext.user.email)) {
          email = authContext.user.email;
        }
        payerName =
          payerName ||
          (!authContext.isSuperAdmin
            ? (authContext.user.user_metadata?.full_name as string) ||
              (authContext.user.user_metadata?.name as string)
            : "") ||
          authContext.tenant.name;
        payerCpf =
          payerCpf ||
          (!authContext.isSuperAdmin
            ? (authContext.user.user_metadata?.cpf as string) ||
              (authContext.user.user_metadata?.cnpj as string)
            : "") ||
          (authContext.tenant as any)?.document;
      }
    }

    if (!tenantId) {
      return NextResponse.json(
        { error: "Identificador do estabelecimento (tenantId) não fornecido." },
        { status: 400 }
      );
    }

    // Busca dados oficiais do estabelecimento (contact_email, slug, nome) para garantir que payer.email seja do cliente
    try {
      const supabaseKey =
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
      const supabaseAdmin = createAdminClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        supabaseKey
      );
      const { data: tenantInfo } = await supabaseAdmin
        .from("tenants")
        .select("name, slug, contact_email")
        .eq("id", tenantId)
        .maybeSingle();

      if (tenantInfo) {
        if (!tenantName && tenantInfo.name) tenantName = tenantInfo.name;
        if (!tenantSlug && tenantInfo.slug) tenantSlug = tenantInfo.slug;
        if (!isValidClientEmail(email) && isValidClientEmail(tenantInfo.contact_email)) {
          email = tenantInfo.contact_email;
        }
      }
    } catch (err) {
      console.warn("[MP-Checkout] Aviso ao consultar dados do tenant para payer.email:", err);
    }

    // Se ainda não houver e-mail válido do cliente (ou se for e-mail do Super Admin), usa fallback neutro
    const resolvedPayerEmail = isValidClientEmail(email)
      ? String(email).trim().toLowerCase()
      : buildNeutralPayerEmail(tenantSlug, tenantId);

    tenantName = tenantName || "Estabelecimento";

    const period =
      body.period ||
      (body.offerType === "yearly" || body.type === "yearly" ? "yearly" : "monthly");
    const isYearly =
      period === "yearly" || body.offerType === "yearly" || body.type === "yearly";

    // Resolução da oferta selecionada (suporta offerType, type ou period)
    const rawOfferType: string = isYearly ? "yearly" : (body.type || body.offerType);
    const offerType: OfferType = OFFERS_MAP[rawOfferType as OfferType]
      ? (rawOfferType as OfferType)
      : isYearly
      ? "yearly"
      : "monthly_renewal";
    const selectedOffer = OFFERS_MAP[offerType];

    const isSuperAdminCaller = Boolean(authContext?.isSuperAdmin);
    const superAdminCustomAmount =
      isSuperAdminCaller && (Number(body.amount) > 0 || Number(body.customAmount) > 0)
        ? Number(body.amount) || Number(body.customAmount)
        : null;

    let itemPrice = superAdminCustomAmount ?? selectedOffer.unitPrice;
    let itemTitle = body.description || selectedOffer.getTitle(tenantName);
    const diasVigencia = isYearly ? 365 : selectedOffer.days;

    // Se for cobrança de setup exclusiva
    if (offerType === "setup") {
      let tenantSetupFee =
        authContext?.tenant && (!authContext.isSuperAdmin || body.tenantId === authContext.tenantId)
          ? ((authContext.tenant as any)?.setup_fee_amount ?? (authContext.tenant as any)?.setup_fee)
          : undefined;

      if (tenantSetupFee === undefined || tenantSetupFee === null) {
        try {
          const supabaseKey =
            process.env.SUPABASE_SERVICE_ROLE_KEY ||
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
          const supabaseAdmin = createAdminClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            supabaseKey
          );

          const { data: tenantRow } = await supabaseAdmin
            .from("tenants")
            .select("setup_fee_amount, name, contact_email")
            .eq("id", tenantId)
            .maybeSingle();

          if (tenantRow) {
            tenantSetupFee = tenantRow.setup_fee_amount;
            if (tenantRow.name) {
              tenantName = tenantRow.name;
            }
            if (!email && tenantRow.contact_email) {
              email = tenantRow.contact_email;
            }
          }
        } catch (err) {
          console.warn("[MP-Checkout] Erro ao consultar setup_fee_amount no banco:", err);
        }
      }

      const amount =
        superAdminCustomAmount ??
        (tenantSetupFee !== null && tenantSetupFee !== undefined && Number(tenantSetupFee) > 0
          ? Number(tenantSetupFee)
          : 197.00);
      itemPrice = amount;
      if (!body.description) {
        itemTitle = `Taxa de Implantação e Otimização - ${tenantName}`;
      } else {
        itemTitle = body.description;
      }
    }

    const requestedPlanTier =
      body.planTier === "essencial" ||
      body.planTier === "profissional" ||
      body.planTier === "completo"
        ? (body.planTier as "essencial" | "profissional" | "completo")
        : null;

    const planDefaultPrices: Record<string, number> = {
      essencial: 97,
      profissional: 147,
      completo: 197,
    };

    // Se for cobrança do Plano Anual (com desconto de 2 meses)
    if (offerType === "yearly" || isYearly) {
      let tenantMonthlyFee = (authContext?.tenant as any)?.monthly_fee_amount;

      if (!requestedPlanTier && (tenantMonthlyFee === undefined || tenantMonthlyFee === null)) {
        try {
          const supabaseKey =
            process.env.SUPABASE_SERVICE_ROLE_KEY ||
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
          const supabaseAdmin = createAdminClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            supabaseKey
          );

          const { data: tenantRow } = await supabaseAdmin
            .from("tenants")
            .select("monthly_fee_amount, name")
            .eq("id", tenantId)
            .maybeSingle();

          if (tenantRow) {
            tenantMonthlyFee = tenantRow.monthly_fee_amount;
            if (tenantRow.name) {
              tenantName = tenantRow.name;
            }
          }
        } catch (err) {
          console.warn("[MP-Checkout] Erro ao consultar monthly_fee_amount no banco:", err);
        }
      }

      const monthlyBase = requestedPlanTier
        ? planDefaultPrices[requestedPlanTier]
        : Number(tenantMonthlyFee) || 97.00;
      const defaultYearly = monthlyBase * 10;
      const amount = superAdminCustomAmount ?? defaultYearly;
      itemPrice = amount;
      if (!body.description) {
        itemTitle = `Plano Anual Vitrine EssMendes (R$ ${amount.toFixed(2).replace(".", ",")}) - ${tenantName}`;
      }
    }

    // Integração Dinâmica: Ao gerar a cobrança (Pix/Cartão) para renovação da mensalidade do tenant,
    // buscar o valor dinâmico do banco (const amount = Number(tenant.monthly_fee_amount) || 97.00)
    // e não utilizar valores estáticos fixos no código.
    if (offerType === "monthly_renewal" && !isYearly) {
      let tenantMonthlyFee = (authContext?.tenant as any)?.monthly_fee_amount;

      if (!requestedPlanTier && (tenantMonthlyFee === undefined || tenantMonthlyFee === null)) {
        try {
          const supabaseKey =
            process.env.SUPABASE_SERVICE_ROLE_KEY ||
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
          const supabaseAdmin = createAdminClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            supabaseKey
          );

          const { data: tenantRow } = await supabaseAdmin
            .from("tenants")
            .select("monthly_fee_amount, name")
            .eq("id", tenantId)
            .maybeSingle();

          if (tenantRow) {
            tenantMonthlyFee = tenantRow.monthly_fee_amount;
            if (tenantRow.name) {
              tenantName = tenantRow.name;
            }
          }
        } catch (err) {
          console.warn("[MP-Checkout] Erro ao consultar monthly_fee_amount no banco:", err);
        }
      }

      const amount = requestedPlanTier
        ? superAdminCustomAmount ?? planDefaultPrices[requestedPlanTier]
        : superAdminCustomAmount ?? (Number(tenantMonthlyFee) > 0 ? Number(tenantMonthlyFee) : 97.00);
      itemPrice = amount;
      if (!body.description) {
        const planNameLabel = requestedPlanTier
          ? `Plano ${requestedPlanTier.charAt(0).toUpperCase() + requestedPlanTier.slice(1)}`
          : "Mensalidade Vitrine EssMendes";
        itemTitle = `${planNameLabel} (R$ ${amount.toFixed(2).replace(".", ",")}) - ${tenantName}`;
      }
    }

    if (!Number.isFinite(itemPrice) || itemPrice < 1) {
      return NextResponse.json(
        { error: "Valor da cobrança inválido." },
        { status: 400 }
      );
    }

    const isSetupOffer =
      offerType === "setup" ||
      offerType === "setup_monthly" ||
      offerType === "semiannual";
    const chargeType: "setup" | "monthly" = isSetupOffer ? "setup" : "monthly";

    // Embutir na external_reference o tenantId, charge_type, plan_tier, offerType, type, period e dias
    const externalReference = JSON.stringify({
      tenantId,
      charge_type: chargeType,
      ...(requestedPlanTier ? { plan_tier: requestedPlanTier } : {}),
      offerType,
      type: offerType,
      period: isYearly ? "yearly" : "monthly",
      days: diasVigencia,
      amount: itemPrice,
    });

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://local.essmendes.com.br").replace(/\/$/, "");
    const isLocalhost = appUrl.includes("localhost") || appUrl.includes("127.0.0.1");

    // 1. Meio de pagamento: Cartão de Crédito via Preference (com parcelamento em até 12x)
    if (method === "card") {
      const preference = new Preference(client);
      const prefResult = await preference.create({
        body: {
          items: [
            {
              id: selectedOffer.itemId,
              title: itemTitle,
              quantity: 1,
              unit_price: itemPrice,
              currency_id: "BRL",
            },
          ],
          payment_methods: {
            // Exclui boleto e pix nesta preferência para abrir diretamente o checkout de cartão
            excluded_payment_types: [
              { id: "ticket" }, // exclui boleto
              { id: "bank_transfer" }, // exclui pix
            ],
            installments: 12,
          },
          payer: {
            email: resolvedPayerEmail,
          },
          external_reference: externalReference,
          metadata: {
            tenant_id: tenantId,
            charge_type: chargeType,
            ...(requestedPlanTier ? { plan_tier: requestedPlanTier } : {}),
            offer_type: offerType,
            period: isYearly ? "yearly" : "monthly",
          },
          back_urls: {
            success: `${appUrl}/admin/assinatura?status=success`,
            pending: `${appUrl}/admin/assinatura?status=pending`,
            failure: `${appUrl}/admin/assinatura?status=failure`,
          },
          ...(isLocalhost ? {} : { auto_return: "approved" as const }),
          ...(appUrl.startsWith("https://")
            ? { notification_url: `${appUrl}/api/billing/webhook` }
            : {}),
        },
      });

      return NextResponse.json({
        success: true,
        method: "card",
        checkoutUrl: prefResult.init_point,
        offerType,
        type: offerType,
        period: isYearly ? "yearly" : "monthly",
        amount: itemPrice,
      });
    }

    // 2. Meio de pagamento: Pix Instantâneo Transparente via Payment
    const payment = new Payment(client);

    const result = await payment.create({
      body: {
        transaction_amount: itemPrice,
        description: itemTitle,
        payment_method_id: "pix",
        payer: {
          email: resolvedPayerEmail,
          first_name: payerName ? payerName.split(" ")[0] : (tenantName ? tenantName.split(" ")[0] : "Cliente"),
          last_name: payerName ? payerName.split(" ").slice(1).join(" ") || "Local" : "EssMendes",
          identification: {
            type: payerCpf && payerCpf.replace(/\D/g, "").length > 11 ? "CNPJ" : "CPF",
            number: payerCpf ? payerCpf.replace(/\D/g, "") : "00000000000",
          },
        },
        external_reference: externalReference,
        metadata: {
          tenant_id: tenantId,
          charge_type: chargeType,
          ...(requestedPlanTier ? { plan_tier: requestedPlanTier } : {}),
          offer_type: offerType,
          period: isYearly ? "yearly" : "monthly",
        },
        ...(appUrl.startsWith("https://")
          ? { notification_url: `${appUrl}/api/billing/webhook` }
          : {}),
      },
    });

    const pointOfInteraction = result.point_of_interaction?.transaction_data;

    return NextResponse.json({
      success: true,
      method: "pix",
      paymentId: result.id,
      chargeType,
      offerType,
      type: offerType,
      period: isYearly ? "yearly" : "monthly",
      amount: itemPrice,
      qrCode: pointOfInteraction?.qr_code, // Código copia e cola
      qrCodeBase64: pointOfInteraction?.qr_code_base64, // Imagem do QR Code em base64
      ticketUrl: pointOfInteraction?.ticket_url,
    });
  } catch (error: any) {
    console.error("[MP-Checkout] Erro ao processar pagamento:", error);
    return NextResponse.json(
      { error: error?.message || "Falha ao processar pagamento no Mercado Pago." },
      { status: 500 }
    );
  }
}

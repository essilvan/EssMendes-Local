"use client";

import React, { useState, useEffect, useRef } from "react";
import type { SuperAdminTenantItem } from "@/types";
import {
  updateTenantPricingAction,
  confirmTenantSetupPaymentAction,
  confirmTenantMonthlyPaymentAction,
} from "@/services/platform-settings.actions";
import {
  PLAN_TIERS,
  PLAN_TIER_LIST,
  normalizePlanTier,
  type PlanTier,
} from "@/utils/plan-tiers";
import {
  Wrench,
  X,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Check,
  Clock,
  Store,
  Calendar,
  Save,
  QrCode,
  Copy,
  MessageCircle,
  Mail,
  RefreshCw,
  Layers,
} from "lucide-react";

interface TenantSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: SuperAdminTenantItem | null;
  onSuccess?: (
    tenantId: string,
    updatedSetupFee: number,
    updatedMonthlyFee: number,
    isPaid: boolean,
    expiresAt?: string,
    updatedPlanTier?: PlanTier
  ) => void;
}

interface GeneratedMonthlyPix {
  paymentId: string;
  qrCode: string;
  qrCodeBase64?: string;
  ticketUrl?: string;
  amount: number;
}

function formatBrazilianPhoneDigits(raw?: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  return `55${digits}`;
}

export function TenantSetupModal({
  isOpen,
  onClose,
  tenant,
  onSuccess,
}: TenantSetupModalProps) {
  const [setupFee, setSetupFee] = useState<number>(197);
  const [monthlyFee, setMonthlyFee] = useState<number>(97);
  const [planTier, setPlanTier] = useState<PlanTier>("essencial");
  const [firstBillingDays, setFirstBillingDays] = useState<number>(30);
  const [clientEmail, setClientEmail] = useState<string>("");

  const [isLoadingConfirm, setIsLoadingConfirm] = useState(false);
  const [isLoadingMonthlyConfirm, setIsLoadingMonthlyConfirm] = useState(false);
  const [isGeneratingMonthlyPix, setIsGeneratingMonthlyPix] = useState(false);
  const [isCheckingMonthlyPix, setIsCheckingMonthlyPix] = useState(false);
  const [isLoadingPricing, setIsLoadingPricing] = useState(false);

  const [monthlyPix, setMonthlyPix] = useState<GeneratedMonthlyPix | null>(null);
  const [isMonthlyPixApproved, setIsMonthlyPixApproved] = useState(false);
  const [copiedPix, setCopiedPix] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [pixStatusMessage, setPixStatusMessage] = useState<string | null>(null);

  const pollingRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isOpen && tenant) {
      setSetupFee(
        tenant.setup_fee_amount !== null && tenant.setup_fee_amount !== undefined
          ? Number(tenant.setup_fee_amount)
          : 197
      );
      setMonthlyFee(
        tenant.monthly_fee_amount !== null && tenant.monthly_fee_amount !== undefined
          ? Number(tenant.monthly_fee_amount)
          : 97
      );
      setPlanTier(normalizePlanTier(tenant.plan_tier, tenant.monthly_fee_amount));
      setFirstBillingDays(30);
      setClientEmail(tenant.contact_email || "");
      setMonthlyPix(null);
      setIsMonthlyPixApproved(false);
      setCopiedPix(false);
      setErrorMessage(null);
      setSuccessMessage(null);
      setPixStatusMessage(null);
    } else if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  }, [isOpen, tenant]);

  // Polling exclusivo pelo paymentId da cobrança mensal gerada
  useEffect(() => {
    const currentPaymentId = monthlyPix?.paymentId
      ? String(monthlyPix.paymentId).trim()
      : "";
    if (!isOpen || !currentPaymentId || !tenant || isMonthlyPixApproved) {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      return;
    }

    const interval = setInterval(async () => {
      try {
        const res = await fetch(
          `/api/billing/mp-status?paymentId=${encodeURIComponent(currentPaymentId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const json = await res.json();

        if (
          json.approved === true &&
          json.status === "approved" &&
          String(json.paymentId) === currentPaymentId
        ) {
          setIsMonthlyPixApproved(true);
          setPixStatusMessage(null);
          setSuccessMessage("Mensalidade Paga com Sucesso! Vencimento renovado.");
          clearInterval(interval);
          pollingRef.current = null;
          onSuccess?.(
            tenant.id,
            Number(setupFee),
            Number(monthlyFee),
            Boolean(tenant.setup_fee_paid)
          );
        }
      } catch {
        // ignora erro transitório de polling
      }
    }, 3500);

    pollingRef.current = interval;
    return () => {
      clearInterval(interval);
      pollingRef.current = null;
    };
  }, [isOpen, monthlyPix?.paymentId, tenant, isMonthlyPixApproved, setupFee, monthlyFee, onSuccess]);

  if (!isOpen || !tenant) return null;

  const isAlreadyPaid = Boolean(tenant.setup_fee_paid);
  const anyBusy =
    isLoadingConfirm ||
    isLoadingMonthlyConfirm ||
    isGeneratingMonthlyPix ||
    isLoadingPricing;

  // Ação 1: Confirmar Pagamento de Setup (Pix Manual)
  const handleConfirmSetupPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAlreadyPaid) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    const numSetup = Number(setupFee);
    const numMonthly = Number(monthlyFee);

    if (isNaN(numSetup) || numSetup < 0) {
      setErrorMessage("Por favor, insira um valor válido para a Taxa de Setup.");
      return;
    }

    if (isNaN(numMonthly) || numMonthly < 0) {
      setErrorMessage("Por favor, insira um valor válido para a Mensalidade Recorrente.");
      return;
    }

    setIsLoadingConfirm(true);
    try {
      const res = await confirmTenantSetupPaymentAction({
        tenantId: tenant.id,
        setupFeeAmount: numSetup,
        monthlyFeeAmount: numMonthly,
        planTier,
        firstBillingDays,
      });

      if (res.success && res.data) {
        setSuccessMessage(
          `Setup Concluído com Sucesso (R$ ${numSetup.toFixed(2).replace(".", ",")})! Plano ${PLAN_TIERS[planTier].name} (R$ ${numMonthly.toFixed(2).replace(".", ",")}/mês) agendado para ${firstBillingDays} dias.`
        );
        onSuccess?.(
          tenant.id,
          numSetup,
          numMonthly,
          true,
          res.data.subscriptionExpiresAt,
          planTier
        );
        setTimeout(() => {
          onClose();
        }, 1800);
      } else {
        setErrorMessage(res.error || "Erro ao confirmar pagamento de setup.");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Falha de conexão com o servidor.");
    } finally {
      setIsLoadingConfirm(false);
    }
  };

  // Ação 2: Confirmar Pagamento da Mensalidade (Pix Manual) -> +30 dias (ou período selecionado)
  const handleConfirmMonthlyPayment = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const numSetup = Number(setupFee);
    const numMonthly = Number(monthlyFee);

    if (isNaN(numMonthly) || numMonthly < 0) {
      setErrorMessage("Por favor, insira um valor válido para a Mensalidade Recorrente.");
      return;
    }

    setIsLoadingMonthlyConfirm(true);
    try {
      const res = await confirmTenantMonthlyPaymentAction({
        tenantId: tenant.id,
        monthlyFeeAmount: numMonthly,
        planTier,
        billingDays: firstBillingDays,
      });

      if (res.success && res.data) {
        const nextDueFormatted = new Date(
          res.data.subscriptionExpiresAt
        ).toLocaleDateString("pt-BR");
        setSuccessMessage(
          `Mensalidade Paga com Sucesso (R$ ${numMonthly.toFixed(2).replace(".", ",")})! Próximo vencimento avançado em +${firstBillingDays} dias (${nextDueFormatted}).`
        );
        onSuccess?.(
          tenant.id,
          numSetup,
          numMonthly,
          isAlreadyPaid,
          res.data.subscriptionExpiresAt,
          planTier
        );
        setTimeout(() => {
          onClose();
        }, 1800);
      } else {
        setErrorMessage(res.error || "Erro ao confirmar pagamento da mensalidade.");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Falha de conexão com o servidor.");
    } finally {
      setIsLoadingMonthlyConfirm(false);
    }
  };

  // Ação 3: Gerar Cobrança Mensal (Pix / Link) no Mercado Pago
  const handleGenerateMonthlyPix = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setPixStatusMessage(null);
    setIsMonthlyPixApproved(false);
    setMonthlyPix(null);

    const numMonthly = Number(monthlyFee);
    if (isNaN(numMonthly) || numMonthly <= 0) {
      setErrorMessage("Informe um valor maior que zero para gerar o Pix da mensalidade.");
      return;
    }

    setIsGeneratingMonthlyPix(true);
    try {
      const res = await fetch("/api/billing/mp-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenantId: tenant.id,
          tenantName: tenant.name,
          tenantSlug: tenant.slug,
          clientEmail: clientEmail.trim() || undefined,
          method: "pix",
          offerType: "monthly_renewal",
          type: "monthly_renewal",
          period: "monthly",
          amount: numMonthly,
          customAmount: numMonthly,
          description: `Mensalidade Vitrine EssMendes (R$ ${numMonthly
            .toFixed(2)
            .replace(".", ",")}) - ${tenant.name}`,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Não foi possível gerar o Pix da mensalidade.");
      }

      if (!data.paymentId || (!data.qrCode && !data.qrCodeBase64)) {
        throw new Error("Mercado Pago não retornou os dados do Pix.");
      }

      setMonthlyPix({
        paymentId: String(data.paymentId),
        qrCode: data.qrCode || "",
        qrCodeBase64: data.qrCodeBase64,
        ticketUrl: data.ticketUrl,
        amount: Number(data.amount) || numMonthly,
      });
    } catch (err: any) {
      setErrorMessage(err?.message || "Erro ao gerar cobrança Pix mensal.");
    } finally {
      setIsGeneratingMonthlyPix(false);
    }
  };

  const handleCheckMonthlyPixStatus = async () => {
    if (!monthlyPix?.paymentId) return;
    const currentPaymentId = String(monthlyPix.paymentId).trim();
    setIsCheckingMonthlyPix(true);
    setPixStatusMessage(null);
    try {
      const res = await fetch(
        `/api/billing/mp-status?paymentId=${encodeURIComponent(currentPaymentId)}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const json = await res.json();
        if (
          json.approved === true &&
          json.status === "approved" &&
          String(json.paymentId) === currentPaymentId
        ) {
          setIsMonthlyPixApproved(true);
          setSuccessMessage("Mensalidade Paga com Sucesso! Vencimento renovado.");
          onSuccess?.(
            tenant.id,
            Number(setupFee),
            Number(monthlyFee),
            isAlreadyPaid
          );
          return;
        }
        setPixStatusMessage("Pagamento ainda pendente no Mercado Pago.");
      }
    } catch {
      setPixStatusMessage("Erro ao consultar status no Mercado Pago.");
    } finally {
      setIsCheckingMonthlyPix(false);
    }
  };

  const handleCopyMonthlyPix = async () => {
    if (!monthlyPix?.qrCode) return;
    try {
      await navigator.clipboard.writeText(monthlyPix.qrCode);
      setCopiedPix(true);
      setTimeout(() => setCopiedPix(false), 2500);
    } catch {}
  };

  const handleSendMonthlyPixWhatsApp = () => {
    if (!monthlyPix) return;
    const formattedAmount = `R$ ${monthlyPix.amount.toFixed(2).replace(".", ",")}`;
    const phoneWithDdi = formatBrazilianPhoneDigits(tenant.phone);
    const lines = [
      `Olá! Tudo bem? Segue a cobrança da mensalidade da vitrine *${tenant.name}* no valor de *${formattedAmount}*:`,
      "",
      ...(monthlyPix.qrCode ? [`*Pix Copia e Cola:*`, monthlyPix.qrCode, ""] : []),
      ...(monthlyPix.ticketUrl ? [`*Link de Pagamento:* ${monthlyPix.ticketUrl}`, ""] : []),
      "Assim que o pagamento for realizado, a renovação é confirmada automaticamente. Qualquer dúvida estou à disposição!",
    ];
    const waUrl = phoneWithDdi
      ? `https://wa.me/${phoneWithDdi}?text=${encodeURIComponent(lines.join("\n"))}`
      : `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  // Ação 4: Salvar Apenas Valores Customizados (Taxa de Setup e Mensalidade)
  const handleSavePricingOnly = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const numSetup = Number(setupFee);
    const numMonthly = Number(monthlyFee);

    if (isNaN(numSetup) || numSetup < 0) {
      setErrorMessage("Por favor, insira um valor válido para a Taxa de Setup.");
      return;
    }

    if (isNaN(numMonthly) || numMonthly < 0) {
      setErrorMessage("Por favor, insira um valor válido para a Mensalidade Recorrente.");
      return;
    }

    setIsLoadingPricing(true);
    try {
      const res = await updateTenantPricingAction({
        tenantId: tenant.id,
        setupFeeAmount: numSetup,
        monthlyFeeAmount: numMonthly,
        planTier,
      });

      if (res.success) {
        setSuccessMessage(
          `Plano ${PLAN_TIERS[planTier].name} atualizado: Setup R$ ${numSetup.toFixed(2).replace(".", ",")} e Mensalidade R$ ${numMonthly.toFixed(2).replace(".", ",")}/mês!`
        );
        onSuccess?.(tenant.id, numSetup, numMonthly, isAlreadyPaid, undefined, planTier);
        setTimeout(() => {
          onClose();
        }, 1500);
      } else {
        setErrorMessage(res.error || "Erro ao salvar valores de precificação.");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "Falha na requisição ao servidor.");
    } finally {
      setIsLoadingPricing(false);
    }
  };

  const monthlySection = (
    <div
      className={`rounded-xl border p-3.5 space-y-2.5 ${
        isAlreadyPaid
          ? "border-emerald-200 bg-emerald-50/60"
          : "border-slate-200 bg-slate-50/70"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
          Mensalidade Recorrente (R$ {Number(monthlyFee || 0).toFixed(2).replace(".", ",")}/mês)
        </p>
        {isAlreadyPaid && (
          <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
            Ação Principal
          </span>
        )}
      </div>

      <div className="space-y-2">
        {/* Botão 1: Confirmar Pagamento da Mensalidade (Pix Manual) */}
        <button
          type="button"
          onClick={handleConfirmMonthlyPayment}
          disabled={anyBusy}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer ${
            isAlreadyPaid
              ? "bg-emerald-600 hover:bg-emerald-500 text-white"
              : "bg-teal-700 hover:bg-teal-800 text-white"
          }`}
        >
          {isLoadingMonthlyConfirm ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Confirmando Mensalidade (+{firstBillingDays} dias)...</span>
            </>
          ) : (
            <>
              <Check className="h-4 w-4" />
              <span>Confirmar Pagamento da Mensalidade (Pix Manual)</span>
            </>
          )}
        </button>

        {/* Botão 2: Gerar Cobrança Mensal (Pix / Link) */}
        <button
          type="button"
          onClick={handleGenerateMonthlyPix}
          disabled={anyBusy}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-teal-300 bg-white hover:bg-teal-50 px-4 py-2.5 text-xs font-bold text-teal-800 transition disabled:opacity-50 cursor-pointer"
        >
          {isGeneratingMonthlyPix ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              <span>Gerando Pix da Mensalidade...</span>
            </>
          ) : (
            <>
              <QrCode className="h-4 w-4 text-teal-600" />
              <span>Gerar Cobrança Mensal (Pix / Link)</span>
            </>
          )}
        </button>
      </div>

      {/* Preview do Pix Mensal Gerado */}
      {monthlyPix && (
        <div className="rounded-xl border border-teal-200 bg-white p-3.5 space-y-3 mt-2">
          {isMonthlyPixApproved ? (
            <div className="text-center py-2 space-y-1">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
              <p className="text-sm font-black text-emerald-900">
                Mensalidade Paga com Sucesso!
              </p>
              <p className="text-[11px] text-emerald-700">
                Pagamento confirmado no Mercado Pago (ID {monthlyPix.paymentId}).
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  Pix Mensalidade — R$ {monthlyPix.amount.toFixed(2).replace(".", ",")}
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  ID: {monthlyPix.paymentId}
                </span>
              </div>

              {monthlyPix.qrCodeBase64 && (
                <div className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`data:image/png;base64,${monthlyPix.qrCodeBase64}`}
                    alt="QR Code Pix Mensalidade"
                    className="h-40 w-40 rounded-xl border border-slate-200 p-1.5 bg-white"
                  />
                </div>
              )}

              {pixStatusMessage && (
                <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-center">
                  {pixStatusMessage}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyMonthlyPix}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 px-3 py-2 text-[11px] font-bold text-slate-800 transition cursor-pointer"
                >
                  {copiedPix ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-700">Pix Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-slate-500" />
                      <span>Copiar Código Pix</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleSendMonthlyPixWhatsApp}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#25D366] hover:bg-[#1EBE5D] px-3 py-2 text-[11px] font-bold text-white transition cursor-pointer"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Enviar no WhatsApp</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleCheckMonthlyPixStatus}
                disabled={isCheckingMonthlyPix}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 hover:bg-teal-100/70 px-3 py-1.5 text-[11px] font-bold text-teal-800 transition cursor-pointer disabled:opacity-50"
              >
                {isCheckingMonthlyPix ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Já fiz o pagamento / Atualizar status</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  const setupButtonBlock = (
    <button
      type="submit"
      disabled={anyBusy || isAlreadyPaid}
      className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
        isAlreadyPaid
          ? "border border-emerald-200 bg-emerald-50/70 text-emerald-700 cursor-not-allowed opacity-80"
          : "bg-emerald-600 hover:bg-emerald-500 text-white shadow-md cursor-pointer"
      }`}
    >
      {isLoadingConfirm ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin text-emerald-100" />
          <span>Confirmando Pagamento e Liberando Vitrine...</span>
        </>
      ) : isAlreadyPaid ? (
        <>
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>Setup já quitado</span>
        </>
      ) : (
        <>
          <Check className="h-4 w-4" />
          <span>Confirmar Pagamento de Setup (Pix Manual)</span>
        </>
      )}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 border border-teal-200 text-teal-700">
              <Wrench className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                Precificação &amp; Setup do Cliente
              </h3>
              <p className="text-xs text-slate-500">
                Configure valores customizados, confirme mensalidades ou gere Pix
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Resumo do Estabelecimento */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-500">Empresa:</span>
            <span className="font-bold text-slate-900 flex items-center gap-1.5">
              <Store className="h-3.5 w-3.5 text-teal-600" />
              {tenant.name}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-500">Status do Setup:</span>
            {isAlreadyPaid ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <Check className="h-3 w-3 text-emerald-600" />
                Setup Quitado (R$ {Number(tenant.setup_fee_amount || 197).toFixed(2).replace(".", ",")})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                <Clock className="h-3 w-3 text-amber-700" />
                Setup Pendente (R$ {Number(tenant.setup_fee_amount || 197).toFixed(2).replace(".", ",")})
              </span>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-500">Mensalidade Atual:</span>
            <span className="font-bold text-slate-800">
              R$ {Number(tenant.monthly_fee_amount || 97).toFixed(2).replace(".", ",")}/mês
            </span>
          </div>

          {tenant.setup_paid_at && (
            <div className="flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-200/60 pt-1.5 mt-1">
              <span>Data de Quitação do Setup:</span>
              <span className="font-medium text-slate-700">
                {new Date(tenant.setup_paid_at).toLocaleDateString("pt-BR")} às{" "}
                {new Date(tenant.setup_paid_at).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          )}

          {tenant.subscription_expires_at && (
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Vencimento da Mensalidade:</span>
              <span className="font-bold text-teal-700">
                {new Date(tenant.subscription_expires_at).toLocaleDateString("pt-BR")}
              </span>
            </div>
          )}
        </div>

        {/* Formulário de Configuração */}
        <form onSubmit={handleConfirmSetupPayment} className="space-y-4">
          {/* Seletor de Plano Contratado */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-teal-600" />
              <span>Plano Contratado:</span>
            </label>
            <select
              value={planTier}
              onChange={(e) => {
                const nextTier = e.target.value as PlanTier;
                setPlanTier(nextTier);
                setMonthlyFee(PLAN_TIERS[nextTier].defaultMonthlyPrice);
              }}
              disabled={anyBusy}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-900 shadow-2xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 cursor-pointer"
            >
              {PLAN_TIER_LIST.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.name} (R$ {plan.defaultMonthlyPrice}/mês)
                  {plan.recommended ? " ★ Recomendado" : ""} — Posts Google: {plan.postsLabel}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400">
              Ao selecionar o plano, o valor da mensalidade é preenchido automaticamente (você ainda pode editar manualmente abaixo).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* 1. Taxa de Setup (R$) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Taxa de Setup (R$) *
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <span className="text-xs font-bold">R$</span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={setupFee}
                  onChange={(e) => setSetupFee(Number(e.target.value))}
                  disabled={anyBusy}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm font-bold text-slate-900 placeholder-slate-400 shadow-2xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Ex: 197,00 (padrão) ou negociado
              </p>
            </div>

            {/* 2. Mensalidade Recorrente (R$) */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Mensalidade Recorrente (R$) *
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <span className="text-xs font-bold">R$</span>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={monthlyFee}
                  onChange={(e) => setMonthlyFee(Number(e.target.value))}
                  disabled={anyBusy}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs sm:text-sm font-bold text-slate-900 placeholder-slate-400 shadow-2xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Ex: 97,00 (padrão) ou customizado
              </p>
            </div>
          </div>

          {/* Período de Vigência / Avanço de Vencimento */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-teal-600" />
              <span>Período de Vigência / Avanço do Vencimento:</span>
            </label>
            <select
              value={firstBillingDays}
              onChange={(e) => setFirstBillingDays(Number(e.target.value))}
              disabled={anyBusy}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 shadow-2xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 cursor-pointer"
            >
              <option value={30}>30 dias [Padrão - Vigência de 1 mês]</option>
              <option value={45}>45 dias [Carência especial de 15 dias]</option>
              <option value={60}>60 dias [Carência especial de 2 meses]</option>
            </select>
          </div>

          {/* E-mail do cliente (opcional) para envio do comprovante no Mercado Pago */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-teal-600" />
              <span>E-mail do cliente (opcional):</span>
            </label>
            <input
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              disabled={anyBusy}
              placeholder="cliente@empresa.com.br (se vazio, usa e-mail neutro)"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 shadow-2xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
            />
          </div>

          {/* Feedback */}
          {errorMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 animate-in fade-in">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 animate-in fade-in">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Botões de Ação (destaque principal na Mensalidade quando Setup já estiver quitado) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            {isAlreadyPaid ? (
              <>
                {monthlySection}
                {setupButtonBlock}
              </>
            ) : (
              <>
                {setupButtonBlock}
                {monthlySection}
              </>
            )}

            {/* Salvar Apenas Valores Customizados */}
            <button
              type="button"
              onClick={handleSavePricingOnly}
              disabled={anyBusy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-700 transition disabled:opacity-50 cursor-pointer"
            >
              {isLoadingPricing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />
                  <span>Salvando Precificação...</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5 text-slate-500" />
                  <span>Salvar Valores de Precificação (Sem marcar como pago)</span>
                </>
              )}
            </button>
          </div>
        </form>

        <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[11px] text-slate-400">
          <span>Controle de Setup &amp; Mensalidade EssMendes</span>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

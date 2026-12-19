"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  selectManagedTenantAction,
  createTenantFromGoogleMapsAction,
  clearManagedTenantAction,
  syncTenantGoogleHoursAction,
} from "@/services/super-admin.actions";
import type { SuperAdminTenantItem, TenantPermissions, PlatformPixSettings } from "@/types";
import { PlatformPixSettingsCard } from "@/components/admin/PlatformPixSettingsCard";
import { NewTenantModal } from "@/components/admin/NewTenantModal";
import { ManualTenantModal } from "@/components/admin/ManualTenantModal";
import { TenantSlugEditor } from "@/components/admin/TenantSlugEditor";
import { TenantAccessModal } from "@/components/admin/TenantAccessModal";
import { TenantDeleteModal } from "@/components/admin/TenantDeleteModal";
import { TenantPermissionsModal } from "@/components/admin/TenantPermissionsModal";
import { SuperAdminUsersModal } from "@/components/admin/SuperAdminUsersModal";
import { TenantSetupModal } from "@/components/admin/TenantSetupModal";
import { AdminPixBillingModal } from "@/components/admin/AdminPixBillingModal";
import {
  Building2,
  Plus,
  Search,
  Star,
  ShoppingBag,
  ExternalLink,
  ShieldCheck,
  Globe,
  Loader2,
  MapPin,
  Zap,
  Sparkles,
  Phone,
  ArrowRight,
  TrendingUp,
  FileText,
  CheckCircle2,
  AlertCircle,
  X,
  Store,
  Copy,
  Check,
  RefreshCw,
  Key,
  Trash2,
  Shield,
  Wrench,
  Clock,
  Pencil,
} from "lucide-react";
import {
  extractTenantNiche,
  getTenantPublicUrl,
  getTenantDisplayDomain,
} from "@/utils/tenant-url";

interface SuperAdminDashboardProps {
  initialTenants: SuperAdminTenantItem[];
  currentUserEmail?: string;
  currentUserId?: string;
  activeTenantId?: string;
  initialPixSettings?: PlatformPixSettings;
}

export function SuperAdminDashboard({
  initialTenants,
  currentUserEmail,
  currentUserId,
  activeTenantId,
  initialPixSettings,
}: SuperAdminDashboardProps) {
  const router = useRouter();
  const [tenants, setTenants] = useState<SuperAdminTenantItem[]>(initialTenants);
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isAdminUsersModalOpen, setIsAdminUsersModalOpen] = useState(false);

  // Transitions
  const [isSelecting, startSelectTransition] = useTransition();
  const [selectedTenantId, setSelectedTenantId] = useState<string | null>(null);
  const [copiedSlugId, setCopiedSlugId] = useState<string | null>(null);
  const [syncingTenantId, setSyncingTenantId] = useState<string | null>(null);
  const [syncStatusMsg, setSyncStatusMsg] = useState<{ id: string; text: string; isError?: boolean } | null>(null);

  // Modais de Acesso Master, Exclusão e Permissões
  const [accessModalTenant, setAccessModalTenant] = useState<SuperAdminTenantItem | null>(null);
  const [setupModalTenant, setSetupModalTenant] = useState<SuperAdminTenantItem | null>(null);
  const [billingModalTenant, setBillingModalTenant] = useState<SuperAdminTenantItem | null>(null);
  const [deleteModalTenant, setDeleteModalTenant] = useState<SuperAdminTenantItem | null>(null);
  const [permissionsModalTenant, setPermissionsModalTenant] = useState<SuperAdminTenantItem | null>(null);
  const [slugModalTenant, setSlugModalTenant] = useState<SuperAdminTenantItem | null>(null);
  const [isDeletingTenant, setIsDeletingTenant] = useState(false);
  const [feedbackNotification, setFeedbackNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handlePixSetupPaid = (paidTenantId: string) => {
    setTenants((prev) =>
      prev.map((t) =>
        t.id === paidTenantId
          ? {
              ...t,
              setup_fee_paid: true,
              setup_paid_at: new Date().toISOString(),
            }
          : t
      )
    );
    const paidTenant = tenants.find((t) => t.id === paidTenantId);
    setFeedbackNotification({
      type: "success",
      message: `🎉 Taxa de Setup de "${paidTenant?.name || "Estabelecimento"}" validada e quitada com sucesso via Pix Mercado Pago!`,
    });
    router.refresh();
  };

  const handleConfirmDelete = async (tenantId: string) => {
    setIsDeletingTenant(true);
    try {
      const res = await fetch("/api/super-admin/tenants/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId }),
      });
      const data = await res.json();
      if (data.success) {
        const deletedName = deleteModalTenant?.name || "Estabelecimento";
        setTenants((prev) => prev.filter((item) => item.id !== tenantId));
        setDeleteModalTenant(null);
        setFeedbackNotification({
          type: "success",
          message: `Estabelecimento "${deletedName}" foi excluído com sucesso!`,
        });
        router.refresh();
      } else {
        alert(data.error || "Erro ao excluir estabelecimento.");
      }
    } catch (err: any) {
      alert(err?.message || "Erro na comunicação com o servidor ao excluir.");
    } finally {
      setIsDeletingTenant(false);
    }
  };

  const handleCredentialsSuccess = (
    tenantId: string,
    updatedEmail: string,
    updatedPermissions?: TenantPermissions
  ) => {
    setTenants((prev) =>
      prev.map((t) =>
        t.id === tenantId
          ? {
              ...t,
              contact_email: updatedEmail,
              permissions: updatedPermissions || t.permissions,
            }
          : t
      )
    );
    setFeedbackNotification({
      type: "success",
      message: `Acesso ativado com sucesso para "${updatedEmail}"!`,
    });
  };

  const handlePermissionsSuccess = (
    tenantId: string,
    updatedPermissions: TenantPermissions
  ) => {
    setTenants((prev) =>
      prev.map((t) =>
        t.id === tenantId ? { ...t, permissions: updatedPermissions } : t
      )
    );
    setFeedbackNotification({
      type: "success",
      message: "Permissões de menus do estabelecimento atualizadas com sucesso!",
    });
  };

  const handleSetupSuccess = (
    tenantId: string,
    updatedSetupFee: number,
    updatedMonthlyFee: number,
    isPaid: boolean,
    expiresAt?: string
  ) => {
    setTenants((prev) =>
      prev.map((t) =>
        t.id === tenantId
          ? {
              ...t,
              setup_fee_amount: updatedSetupFee,
              monthly_fee_amount: updatedMonthlyFee,
              setup_fee_paid: isPaid,
              subscription_status: isPaid ? "active" : t.subscription_status,
              subscription_expires_at: expiresAt || t.subscription_expires_at,
            }
          : t
      )
    );
    setFeedbackNotification({
      type: "success",
      message: isPaid
        ? `Setup quitado e vigência de 30 dias ativada com sucesso!`
        : `Precificação atualizada para Setup R$ ${updatedSetupFee.toFixed(2).replace(".", ",")} e Mensalidade R$ ${updatedMonthlyFee.toFixed(2).replace(".", ",")}/mês.`,
    });
    router.refresh();
  };

  const handleSyncGoogleHours = async (tenantId: string, googlePlaceId?: string | null, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setSyncingTenantId(tenantId);
    setSyncStatusMsg(null);
    try {
      const res = await syncTenantGoogleHoursAction(tenantId, googlePlaceId || undefined);
      if (res.success) {
        setSyncStatusMsg({
          id: tenantId,
          text: `✅ ${res.opening_hours?.length || 0} dias de horários sincronizados com sucesso!`,
        });
        setTenants((prev) =>
          prev.map((t) =>
            t.id === tenantId
              ? { ...t, opening_hours: res.opening_hours || t.opening_hours }
              : t
          )
        );
        router.refresh();
      } else {
        setSyncStatusMsg({
          id: tenantId,
          text: `❌ ${res.error || "Erro ao sincronizar"}`,
          isError: true,
        });
      }
    } catch (err: any) {
      setSyncStatusMsg({
        id: tenantId,
        text: `❌ ${err?.message || "Falha na requisição"}`,
        isError: true,
      });
    } finally {
      setSyncingTenantId(null);
      setTimeout(() => {
        setSyncStatusMsg((curr) => (curr?.id === tenantId ? null : curr));
      }, 5000);
    }
  };

  const handleCopyLink = async (
    slug: string,
    id: string,
    niche: string | null | undefined,
    name: string | null | undefined,
    e: React.MouseEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const url = getTenantPublicUrl(slug, niche, "", name);
    try {
      if (navigator?.clipboard) {
        await navigator.clipboard.writeText(url);
      } else {
        const textArea = document.createElement("textarea");
        textArea.value = url;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand("copy");
        document.body.removeChild(textArea);
      }
      setCopiedSlugId(id);
      setTimeout(() => {
        setCopiedSlugId((current) => (current === id ? null : current));
      }, 2000);
    } catch (err) {
      console.error("Falha ao copiar link:", err);
    }
  };

  // Métricas do Topo
  const totalEmpresas = tenants.length;
  const tenantsComGoogle = tenants.filter(
    (t) => t.google_rating !== null && t.google_rating !== undefined && t.google_rating > 0
  );
  const mediaAvaliacoesGoogle =
    tenantsComGoogle.length > 0
      ? (
          tenantsComGoogle.reduce((acc, t) => acc + (Number(t.google_rating) || 0), 0) /
          tenantsComGoogle.length
        ).toFixed(1)
      : "0.0";
  const totalProdutosCatalogo = tenants.reduce(
    (acc, t) => acc + (t.total_products || 0),
    0
  );

  const activeTenant = tenants.find((t) => t.id === activeTenantId);

  const filteredTenants = tenants.filter((t) => {
    const term = searchTerm.toLowerCase();
    return (
      t.name.toLowerCase().includes(term) ||
      t.slug.toLowerCase().includes(term) ||
      (t.city && t.city.toLowerCase().includes(term))
    );
  });

  const handleGerenciarEmpresa = (
    tenantId: string,
    targetUrl: string = `/admin?tenantId=${tenantId}`
  ) => {
    setSelectedTenantId(tenantId);
    startSelectTransition(async () => {
      const res = await selectManagedTenantAction(tenantId, targetUrl);
      if (res.success && res.redirectUrl) {
        router.push(res.redirectUrl);
      } else {
        router.push(targetUrl);
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* 1. Topo: Título "Painel de Controle EssMendes (Super Admin)" com resumo */}
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-teal-950 p-6 text-white shadow-xl sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/10 px-3 py-1 text-xs font-semibold text-teal-300 ring-1 ring-teal-500/30">
              <ShieldCheck className="h-4 w-4 text-teal-400" />
              <span>Gestão Central da Plataforma</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl text-white">
              Painel de Controle EssMendes (Super Admin)
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Gerencie centralmente todos os estabelecimentos cadastrados, acesse qualquer painel administrativo e configure novas empresas instantaneamente via Google Maps.
            </p>
          </div>

          {/* 2. Botão de Ação Rápida: Cadastrar Nova Empresa & Logoff */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={async () => {
                const { createClient } = await import('@/lib/supabase/client');
                const supabase = createClient();
                await supabase.auth.signOut();
                document.cookie = 'active_tenant_id=; path=/; max-age=0';
                document.cookie = 'sb-access-token=; path=/; max-age=0';
                document.cookie = 'em_active_tenant_id=; path=/; max-age=0';
                window.location.href = '/login';
              }}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-rose-300 bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/60 rounded-xl transition-all cursor-pointer shadow-sm"
            >
              🚪 Sair da Conta (Logoff)
            </button>

            <button
              type="button"
              onClick={() => setIsAdminUsersModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-3 text-xs font-bold text-white shadow-md transition hover:scale-102 cursor-pointer"
            >
              <Shield className="h-4 w-4" />
              <span>🛡️ Gerenciar Administradores</span>
            </button>

            <button
              type="button"
              onClick={() => setIsManualModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 hover:bg-emerald-400 transition hover:scale-102 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>+ Nova Vitrine Manual</span>
            </button>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-xs font-bold text-white shadow-md hover:bg-teal-500 transition hover:scale-102 cursor-pointer"
            >
              <MapPin className="h-4 w-4" />
              <span>Importar do Google Maps</span>
            </button>
          </div>
        </div>

        {/* Resumo no Topo */}
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3 border-t border-slate-800 pt-6">
          <div className="flex items-center gap-4 rounded-xl bg-slate-900/50 p-4 ring-1 ring-white/5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-500/10 text-teal-400">
              <Store className="h-6 w-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total de Empresas</span>
              <p className="text-2xl font-black text-white">{totalEmpresas}</p>
              <span className="text-[11px] text-teal-400 font-medium">{tenantsComGoogle.length} com Google Places</span>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl bg-slate-900/50 p-4 ring-1 ring-white/5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400">
              <Star className="h-6 w-6 fill-amber-400" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Média de Avaliações Google</span>
              <p className="text-2xl font-black text-amber-300">
                ⭐ {mediaAvaliacoesGoogle}
              </p>
              <span className="text-[11px] text-slate-400">Baseado em notas oficiais</span>
            </div>
          </div>

          <div className="flex items-center gap-4 rounded-xl bg-slate-900/50 p-4 ring-1 ring-white/5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Total de Produtos no Catálogo</span>
              <p className="text-2xl font-black text-blue-400">{totalProdutosCatalogo}</p>
              <span className="text-[11px] text-slate-400">Distribuídos nas vitrines locais</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bloco Global: ⚙️ Dados de Cobrança da Agência (Chave Pix Manual) */}
      <PlatformPixSettingsCard initialSettings={initialPixSettings} />

      {/* Alerta se houver tenant ativo sendo gerenciado */}
      {activeTenantId && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 shadow-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-700 shrink-0" />
            <div>
              <span>
                Você possui uma empresa em gerenciamento ativo:{" "}
                <strong>{activeTenant?.name || "Empresa Ativa"}</strong>
              </span>
              {activeTenant && !activeTenant.setup_fee_paid && (
                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                  <Clock className="h-3 w-3 text-amber-800" />
                  Setup Pendente
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {activeTenant && !activeTenant.setup_fee_paid && (
              <button
                type="button"
                onClick={() => setBillingModalTenant(activeTenant)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-black text-white hover:bg-emerald-500 transition shadow-xs cursor-pointer animate-pulse hover:animate-none"
              >
                <Zap className="h-3.5 w-3.5 fill-white" />
                <span>⚡ Cobrar Setup via Pix (R$ {Number(activeTenant.setup_fee_amount || 197).toFixed(0)},00)</span>
              </button>
            )}
            <form action={clearManagedTenantAction}>
              <button
                type="submit"
                className="rounded-lg bg-amber-200/80 px-3 py-1.5 font-bold text-amber-950 hover:bg-amber-300 transition cursor-pointer"
              >
                Desconectar Empresa Ativa
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Feedback de Notificação (Exclusão / Geração de Acesso) */}
      {feedbackNotification && (
        <div
          className={`flex items-center justify-between rounded-xl p-4 text-xs shadow-xs animate-in fade-in slide-in-from-top-1 ${
            feedbackNotification.type === "success"
              ? "border border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border border-rose-300 bg-rose-50 text-rose-900"
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{feedbackNotification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotification(null)}
            className="rounded-lg p-1 text-slate-500 hover:bg-emerald-100 hover:text-emerald-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Barra de Busca e Filtro */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por nome da empresa, slug ou cidade..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-4 text-xs text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 shadow-xs"
          />
        </div>
        <span className="text-xs font-semibold text-slate-500">
          Exibindo {filteredTenants.length} de {tenants.length} estabelecimentos
        </span>
      </div>

      {/* 3. Tabela / Grid de Estabelecimentos */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider">
              <tr>
                <th scope="col" className="px-5 py-3.5">Logo / Nome da Empresa e Cidade</th>
                <th scope="col" className="px-5 py-3.5">Slug Público</th>
                <th scope="col" className="px-5 py-3.5">Nota do Google</th>
                <th scope="col" className="px-5 py-3.5">Total de Produtos</th>
                <th scope="col" className="px-5 py-3.5 text-right">Ação Master</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filteredTenants.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    <Store className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-700">Nenhum estabelecimento localizado.</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Utilize o botão acima para cadastrar via link do Google Maps.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredTenants.map((t) => {
                  const isCurrent = activeTenantId === t.id;
                  const isRowSelecting = isSelecting && selectedTenantId === t.id;
                  const adminUrl = `/admin?tenantId=${t.id}`;

                  return (
                    <tr
                      key={t.id}
                      className={`hover:bg-slate-50/80 transition ${
                        isCurrent ? "bg-teal-50/40" : ""
                      }`}
                    >
                      {/* Logo / Nome da Empresa e Cidade */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          {t.logo_url ? (
                            <img
                              src={t.logo_url}
                              alt={t.name}
                              className="h-10 w-10 shrink-0 rounded-lg object-cover border border-slate-200 shadow-xs"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-700 font-bold text-white shadow-xs text-xs">
                              {t.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-900 text-sm">{t.name}</span>
                              {isCurrent && (
                                <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                                  Gerenciando
                                </span>
                              )}
                              {t.setup_fee_paid ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  Setup Quitado (R$ {Number(t.setup_fee_amount || 197).toFixed(0)}) • R$ {Number(t.monthly_fee_amount || 97).toFixed(0)}/mês
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                  <Clock className="h-3 w-3 text-amber-700" />
                                  Setup Pendente (R$ {Number(t.setup_fee_amount || 197).toFixed(0)}) • R$ {Number(t.monthly_fee_amount || 97).toFixed(0)}/mês
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5 text-slate-500">
                              <span className="flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                                <span>{t.city || "Cidade não informada"}</span>
                              </span>
                              {t.phone && (
                                <span className="flex items-center gap-1 text-[11px] text-slate-400">
                                  • <Phone className="h-2.5 w-2.5 text-slate-400" />
                                  {t.phone}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Slug público com link direto para vitrine oficial no subdomínio */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1.5">
                          <a
                            href={getTenantPublicUrl(t.slug, extractTenantNiche(t), "", t.name)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/60 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100 hover:border-teal-300 transition shadow-2xs max-w-[210px]"
                            title={`Abrir ${getTenantPublicUrl(t.slug, extractTenantNiche(t), "", t.name)}`}
                          >
                            <Globe className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                            <span className="font-mono text-[11px] truncate">
                              {getTenantDisplayDomain(t.slug, extractTenantNiche(t), t.name)}
                            </span>
                            <ExternalLink className="h-3 w-3 text-teal-600 shrink-0" />
                          </a>

                          <button
                            type="button"
                            onClick={(e) => handleCopyLink(t.slug, t.id, extractTenantNiche(t), t.name, e)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition shadow-2xs cursor-pointer"
                            title={copiedSlugId === t.id ? "Link copiado!" : "Copiar link do subdomínio"}
                          >
                            {copiedSlugId === t.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => setSlugModalTenant(t)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-300 transition shadow-2xs cursor-pointer"
                            title="Editar Endereço da Vitrine (Slug)"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>

                      {/* Badge com Nota do Google (ex: ⭐ 5.0 (12 reviews)) */}
                      <td className="px-5 py-4">
                        {t.google_rating !== null && t.google_rating !== undefined ? (
                          <div className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 shadow-2xs">
                            <span>⭐ {Number(t.google_rating).toFixed(1)}</span>
                            <span className="font-normal text-amber-700 text-[11px]">
                              ({t.google_reviews_count || 0} reviews)
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 italic">
                            Sem avaliações
                          </span>
                        )}
                      </td>

                      {/* Total de Produtos cadastrados */}
                      <td className="px-5 py-4">
                        <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 font-semibold">
                          <ShoppingBag className="h-3.5 w-3.5 text-slate-500" />
                          <span>
                            {t.total_products} {t.total_products === 1 ? "produto" : "produtos"}
                          </span>
                        </div>
                      </td>

                      {/* Botão de Destaque: "🏢 Gerenciar" & Ações */}
                      <td className="px-5 py-4 text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                            {/* Botão Cobrar Setup via Pix (Mercado Pago Instantâneo + WhatsApp) */}
                            {!t.setup_fee_paid ? (
                              <button
                                type="button"
                                onClick={() => setBillingModalTenant(t)}
                                title="⚡ Gerar Cobrança Pix de Setup no Mercado Pago e Enviar no WhatsApp"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500 bg-emerald-600 px-2.5 py-1.5 text-[11px] font-black text-white hover:bg-emerald-700 transition shadow-xs cursor-pointer animate-pulse hover:animate-none"
                              >
                                <Zap className="h-3.5 w-3.5 fill-white" />
                                <span>⚡ Cobrar Setup via Pix (R$ {Number(t.setup_fee_amount || 197).toFixed(0)})</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setBillingModalTenant(t)}
                                title="⚡ Visualizar ou Reenviar Pix de Setup (Já Quitado)"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 transition shadow-2xs cursor-pointer"
                              >
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span>Pix Setup</span>
                              </button>
                            )}

                            {/* Botão Gerenciar Setup Customizado / Mensalidade e Confirmar Pagamento Pix */}
                            <button
                              type="button"
                              onClick={() => setSetupModalTenant(t)}
                              title="⚙️ Configurar Taxa de Setup, Mensalidade Recorrente e Confirmar Recebimento (Pix Manual)"
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition shadow-2xs cursor-pointer ${
                                t.setup_fee_paid
                                  ? "border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                                  : "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                              }`}
                            >
                              <Wrench className="h-3.5 w-3.5 text-teal-700" />
                              <span>⚙️ Setup & Mensalidade (R$ {Number(t.setup_fee_amount || 197).toFixed(0)} / R$ {Number(t.monthly_fee_amount || 97).toFixed(0)})</span>
                            </button>

                            {/* Botão Gerar Acesso do Lojista */}
                            <button
                              type="button"
                              onClick={() => setAccessModalTenant(t)}
                              title="🔑 Gerar ou Redefinir Credenciais de Acesso do Lojista"
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 hover:border-amber-400 transition shadow-2xs cursor-pointer"
                            >
                              <Key className="h-3.5 w-3.5 text-amber-700" />
                              <span>🔑 Gerar Acesso</span>
                            </button>

                            {/* Botão Privilégios & Permissões */}
                            <button
                              type="button"
                              onClick={() => setPermissionsModalTenant(t)}
                              title="🛡️ Gerenciar Permissões e Menus deste Estabelecimento"
                              className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-purple-50 px-2.5 py-1.5 text-[11px] font-bold text-purple-900 hover:bg-purple-100 hover:border-purple-300 transition shadow-2xs cursor-pointer"
                            >
                              <Shield className="h-3.5 w-3.5 text-purple-700" />
                              <span>🛡️ Permissões</span>
                            </button>

                            {/* Botão Ressincronizar Horários Google Places */}
                            <button
                              type="button"
                              onClick={(e) => handleSyncGoogleHours(t.id, t.google_place_id, e)}
                              disabled={syncingTenantId === t.id}
                              title="🔄 Sincronizar Horários Oficiais do Google Places"
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 transition shadow-2xs disabled:opacity-50"
                            >
                              {syncingTenantId === t.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-700" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5 text-amber-700" />
                              )}
                              <span>🔄 Atualizar Google</span>
                            </button>

                            <Link
                              href={adminUrl}
                              onClick={(e) => {
                                e.preventDefault();
                                handleGerenciarEmpresa(t.id, adminUrl);
                              }}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-800 disabled:opacity-50 transition hover:scale-102"
                            >
                              {isRowSelecting ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Building2 className="h-3.5 w-3.5" />
                              )}
                              <span>🏢 Gerenciar</span>
                            </Link>

                            {/* Acesso rápido específico solicitado */}
                            <Link
                              href={`/admin/produtos?tenantId=${t.id}`}
                              onClick={(e) => {
                                e.preventDefault();
                                handleGerenciarEmpresa(t.id, `/admin/produtos?tenantId=${t.id}`);
                              }}
                              title="Editar Produtos da Empresa"
                              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
                            >
                              <ShoppingBag className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              href={`/admin/avaliacoes?tenantId=${t.id}`}
                              onClick={(e) => {
                                e.preventDefault();
                                handleGerenciarEmpresa(t.id, `/admin/avaliacoes?tenantId=${t.id}`);
                              }}
                              title="Gerenciar Reviews Google & IA"
                              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
                            >
                              <Star className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              href={`/admin/posts?tenantId=${t.id}`}
                              onClick={(e) => {
                                e.preventDefault();
                                handleGerenciarEmpresa(t.id, `/admin/posts?tenantId=${t.id}`);
                              }}
                              title="Gerar Posts de IA & SEO"
                              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </Link>

                            {/* Botão Excluir Estabelecimento */}
                            <button
                              type="button"
                              onClick={() => setDeleteModalTenant(t)}
                              title="🗑️ Excluir permanentemente este estabelecimento"
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-900 hover:text-white hover:border-rose-900 transition shadow-2xs cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>🗑️ Excluir</span>
                            </button>
                          </div>

                          {syncStatusMsg?.id === t.id && (
                            <span
                              className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                syncStatusMsg.isError
                                   ? "bg-rose-50 text-rose-700 border border-rose-200"
                                   : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              }`}
                            >
                              {syncStatusMsg.text}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: 🔑 Gerenciar Acesso do Lojista */}
      <TenantAccessModal
        isOpen={Boolean(accessModalTenant)}
        onClose={() => setAccessModalTenant(null)}
        tenant={accessModalTenant}
        onSuccess={handleCredentialsSuccess}
      />

      {/* Modal: 🗑️ Confirmação de Exclusão Master */}
      <TenantDeleteModal
        isOpen={Boolean(deleteModalTenant)}
        onClose={() => setDeleteModalTenant(null)}
        tenant={deleteModalTenant}
        onConfirmDelete={handleConfirmDelete}
        isDeleting={isDeletingTenant}
      />

      {/* Modal: 🛡️ Controle de Privilégios & Permissões */}
      <TenantPermissionsModal
        isOpen={Boolean(permissionsModalTenant)}
        onClose={() => setPermissionsModalTenant(null)}
        tenant={permissionsModalTenant}
        onSuccess={handlePermissionsSuccess}
      />

      {/* Modal / Formulário: ➕ Setup Rápido com Busca Instantânea */}
      <NewTenantModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={() => router.refresh()}
      />

      {/* Modal / Formulário: + Nova Vitrine Manual (sem Google Meu Negócio) */}
      <ManualTenantModal
        isOpen={isManualModalOpen}
        onClose={() => setIsManualModalOpen(false)}
      />

      {/* Modal: Editar Endereço da Vitrine (Slug em oficinatec.com.br) */}
      {slugModalTenant && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs"
          onClick={() => setSlugModalTenant(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Editar Endereço da Vitrine (Slug)
                </h3>
                <p className="text-xs text-slate-500">
                  {slugModalTenant.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSlugModalTenant(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <TenantSlugEditor
              tenantId={slugModalTenant.id}
              initialSlug={slugModalTenant.slug}
              niche={extractTenantNiche(slugModalTenant)}
              compact
              onSaved={(newSlug) => {
                setTenants((prev) =>
                  prev.map((item) =>
                    item.id === slugModalTenant.id
                      ? { ...item, slug: newSlug }
                      : item
                  )
                );
                setTimeout(() => setSlugModalTenant(null), 900);
              }}
            />
          </div>
        </div>
      )}

      {/* Modal: 🛡️ Gestão de Super Administradores */}
      <SuperAdminUsersModal
        isOpen={isAdminUsersModalOpen}
        onClose={() => setIsAdminUsersModalOpen(false)}
        currentUserEmail={currentUserEmail}
        currentUserId={currentUserId}
      />

      {/* Modal: ⚙️ Gerenciar Setup & Confirmação Pix */}
      <TenantSetupModal
        isOpen={Boolean(setupModalTenant)}
        onClose={() => setSetupModalTenant(null)}
        tenant={setupModalTenant}
        onSuccess={handleSetupSuccess}
      />

      {/* Modal: ⚡ Cobrança Pix de Setup via Mercado Pago + WhatsApp */}
      <AdminPixBillingModal
        isOpen={Boolean(billingModalTenant)}
        onClose={() => setBillingModalTenant(null)}
        tenant={billingModalTenant}
        onPaymentApproved={handlePixSetupPaid}
      />
    </div>
  );
}

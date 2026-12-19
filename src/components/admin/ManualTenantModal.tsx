"use client";

import React, { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createTenantAction } from "@/services/super-admin.actions";
import { slugify } from "@/utils/slugify";
import { getTenantBaseDomain } from "@/utils/tenant-url";
import {
  Plus,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  Store,
  Link2,
  Layers,
  Phone,
  MapPin,
  FileText,
  ArrowRight,
} from "lucide-react";

interface ManualTenantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (tenant: { id: string; name: string; slug: string }) => void;
}

const MANUAL_NICHE_OPTIONS = [
  { id: "automotive", label: "🚗 Oficina Mecânica" },
  { id: "moveis", label: "🛋️ Móveis & Decoração" },
  { id: "restaurant", label: "🍽️ Restaurante / Bar" },
  { id: "petshop", label: "🐾 Pet Shop & Veterinária" },
  { id: "retail_default", label: "🏪 Comércio Local" },
  { id: "servicos", label: "💼 Serviços" },
  { id: "barbearia", label: "✂️ Barbearia" },
  { id: "estetica_saude", label: "🌿 Saúde & Estética" },
  { id: "confeitaria", label: "🎂 Confeitaria & Bolos" },
  { id: "car_dealership", label: "🚘 Revenda & Multimarcas" },
  { id: "towing", label: "🚨 Guincho & Socorro 24h" },
];

/**
 * Formata telefone/WhatsApp brasileiro em tempo real: (DD) 99999-9999 ou (DD) 9999-9999
 */
function formatWhatsAppMask(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function ManualTenantModal({
  isOpen,
  onClose,
  onSuccess,
}: ManualTenantModalProps) {
  const router = useRouter();

  const [companyName, setCompanyName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [niche, setNiche] = useState("servicos");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");

  const [isCreating, startCreateTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Limpa estados ao fechar o modal
  useEffect(() => {
    if (!isOpen) {
      setCompanyName("");
      setSlug("");
      setSlugTouched(false);
      setNiche("servicos");
      setWhatsapp("");
      setAddress("");
      setDescription("");
      setFormError(null);
      setFormSuccess(null);
    }
  }, [isOpen]);

  const handleCompanyNameChange = (value: string) => {
    setCompanyName(value);
    setFormError(null);
    if (!slugTouched) {
      setSlug(slugify(value));
    }
  };

  const handleSlugChange = (value: string) => {
    setSlugTouched(true);
    setSlug(
      value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9-]/g, "-")
        .replace(/-+/g, "-")
    );
  };

  const handleWhatsAppChange = (value: string) => {
    setWhatsapp(formatWhatsAppMask(value));
    setFormError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const trimmedName = companyName.trim();
    const cleanedSlug = slugify(slug.trim() || trimmedName);
    const digitsOnly = whatsapp.replace(/\D/g, "");

    if (trimmedName.length < 2) {
      setFormError("Informe o nome da empresa ou loja (mínimo 2 caracteres).");
      return;
    }

    if (digitsOnly.length < 10) {
      setFormError("Informe um WhatsApp comercial válido com DDD + número.");
      return;
    }

    startCreateTransition(async () => {
      const res = await createTenantAction({
        companyName: trimmedName,
        customSlug: cleanedSlug || undefined,
        niche,
        whatsapp: whatsapp.trim(),
        address: address.trim() || undefined,
        description: description.trim() || undefined,
        activateAfterCreate: true,
      });

      if (!res.success || !res.tenant) {
        setFormError(res.error || "Não foi possível criar a vitrine manual.");
        return;
      }

      setFormSuccess(
        `Vitrine "${res.tenant.name}" criada! Abrindo tela de edição...`
      );
      onSuccess?.(res.tenant);
      router.push("/admin/configuracoes");
      router.refresh();
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Nova Vitrine Manual
              </h3>
              <p className="text-xs text-slate-500">
                Crie uma loja sem precisar de ficha ou link do Google Meu Negócio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isCreating}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            aria-label="Fechar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Formulário Limpo */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nome da Empresa / Loja */}
          <div className="space-y-1">
            <label
              htmlFor="manual-company-name"
              className="block text-xs font-bold text-slate-700"
            >
              Nome da Empresa / Loja *
            </label>
            <div className="relative">
              <input
                id="manual-company-name"
                type="text"
                placeholder="Ex: Oficina Auto Center Taguatinga"
                value={companyName}
                onChange={(e) => handleCompanyNameChange(e.target.value)}
                disabled={isCreating}
                required
                autoFocus
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs sm:text-sm text-slate-900 placeholder-slate-400 shadow-2xs focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
              <Store className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
            </div>
          </div>

          {/* Slug gerado automaticamente e editável */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="manual-slug"
                className="flex items-center gap-1 text-xs font-bold text-slate-700"
              >
                <Link2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Endereço da Vitrine (Slug)</span>
              </label>
              <span className="text-[10px] text-slate-400">
                Gerado automaticamente • editável
              </span>
            </div>
            <div className="flex items-center rounded-xl border border-slate-300 bg-slate-50 overflow-hidden focus-within:border-emerald-600 focus-within:ring-1 focus-within:ring-emerald-600">
              <span className="px-3 py-2.5 text-[11px] font-semibold text-slate-500 border-r border-slate-200 select-none">
                https://
              </span>
              <input
                id="manual-slug"
                type="text"
                placeholder="nome-da-loja"
                value={slug}
                onChange={(e) => handleSlugChange(e.target.value)}
                disabled={isCreating}
                className="flex-1 bg-white px-3 py-2.5 text-xs font-mono font-semibold text-slate-900 placeholder-slate-400 focus:outline-none"
              />
              <span className="px-3 py-2.5 text-[11px] font-semibold text-slate-500 border-l border-slate-200 select-none">
                .{getTenantBaseDomain(niche)}
              </span>
            </div>
          </div>

          {/* Nicho / Tema Visual + WhatsApp Comercial */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label
                htmlFor="manual-niche"
                className="flex items-center gap-1 text-xs font-bold text-slate-700"
              >
                <Layers className="h-3.5 w-3.5 text-emerald-600" />
                <span>Nicho / Tema Visual *</span>
              </label>
              <select
                id="manual-niche"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                disabled={isCreating}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 shadow-2xs focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              >
                {MANUAL_NICHE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="manual-whatsapp"
                className="block text-xs font-bold text-slate-700"
              >
                WhatsApp Comercial *
              </label>
              <div className="relative">
                <input
                  id="manual-whatsapp"
                  type="tel"
                  inputMode="numeric"
                  placeholder="(61) 99999-9999"
                  value={whatsapp}
                  onChange={(e) => handleWhatsAppChange(e.target.value)}
                  disabled={isCreating}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs text-slate-900 placeholder-slate-400 shadow-2xs focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
                <Phone className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
              </div>
            </div>
          </div>

          {/* Endereço ou Bairro / Cidade */}
          <div className="space-y-1">
            <label
              htmlFor="manual-address"
              className="block text-xs font-bold text-slate-700"
            >
              Endereço ou Bairro / Cidade
            </label>
            <div className="relative">
              <input
                id="manual-address"
                type="text"
                placeholder="Ex: Taguatinga, Brasília - DF"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                disabled={isCreating}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs text-slate-900 placeholder-slate-400 shadow-2xs focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
              <MapPin className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
            </div>
          </div>

          {/* Descrição curta do negócio */}
          <div className="space-y-1">
            <label
              htmlFor="manual-description"
              className="flex items-center gap-1 text-xs font-bold text-slate-700"
            >
              <FileText className="h-3.5 w-3.5 text-emerald-600" />
              <span>Descrição Curta do Negócio</span>
            </label>
            <textarea
              id="manual-description"
              rows={3}
              maxLength={400}
              placeholder="Conte em poucas linhas o que o estabelecimento faz, diferenciais e região atendida..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isCreating}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400 shadow-2xs focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          {/* Nota informativa */}
          <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/60 px-3.5 py-2.5 text-[11px] text-emerald-900">
            A vitrine será salva sem vínculo com o Google (selos e avaliações do Google ocultos automaticamente). Após criar, você será levado direto para a tela de edição para enviar fotos, serviços e horários.
          </div>

          {/* Mensagens de erro / sucesso */}
          {formError && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{formError}</span>
            </div>
          )}

          {formSuccess && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{formSuccess}</span>
            </div>
          )}

          {/* Ações */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isCreating}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-500 disabled:opacity-50 transition cursor-pointer"
            >
              {isCreating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Criando Vitrine...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>Criar e Editar Vitrine</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

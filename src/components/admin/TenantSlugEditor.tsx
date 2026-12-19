"use client";

import React, { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Globe,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  ExternalLink,
  Copy,
  Check,
} from "lucide-react";
import {
  checkSlugAvailabilityAction,
  updateTenantSlugAction,
} from "@/services/super-admin.actions";
import { getTenantBaseDomain, getTenantPublicUrl } from "@/utils/tenant-url";

interface TenantSlugEditorProps {
  tenantId: string;
  initialSlug: string;
  niche?: string | null;
  compact?: boolean;
  onSaved?: (newSlug: string) => void;
}

function sanitizeSlugTyping(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-");
}

export function TenantSlugEditor({
  tenantId,
  initialSlug,
  niche,
  compact = false,
  onSaved,
}: TenantSlugEditorProps) {
  const router = useRouter();
  const [slugInput, setSlugInput] = useState(initialSlug || "");
  const [savedSlug, setSavedSlug] = useState(initialSlug || "");
  const [availability, setAvailability] = useState<{
    status: "idle" | "checking" | "available" | "unavailable";
    message?: string;
  }>({ status: "idle" });

  const [isSaving, startSaveTransition] = useTransition();
  const [saveFeedback, setSaveFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const debounceRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    setSlugInput(initialSlug || "");
    setSavedSlug(initialSlug || "");
    setAvailability({ status: "idle" });
    setSaveFeedback(null);
  }, [initialSlug, tenantId]);

  const baseDomain = getTenantBaseDomain(niche);
  const cleanPreviewSlug = slugInput.replace(/^-+|-+$/g, "");
  const previewUrl = cleanPreviewSlug
    ? getTenantPublicUrl(cleanPreviewSlug, niche)
    : `https://seu-negocio.${baseDomain}`;
  const isDirty = cleanPreviewSlug !== savedSlug;

  const handleSlugChange = (value: string) => {
    const sanitized = sanitizeSlugTyping(value);
    setSlugInput(sanitized);
    setSaveFeedback(null);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = sanitized.replace(/^-+|-+$/g, "");
    if (!trimmed || trimmed === savedSlug) {
      setAvailability({ status: "idle" });
      return;
    }

    setAvailability({ status: "checking" });
    debounceRef.current = setTimeout(async () => {
      const res = await checkSlugAvailabilityAction(trimmed, tenantId);
      if (res.available) {
        setAvailability({
          status: "available",
          message: "Endereço disponível!",
        });
      } else {
        setAvailability({
          status: "unavailable",
          message: res.error || "Endereço já em uso.",
        });
      }
    }, 350);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveFeedback(null);

    if (!cleanPreviewSlug || cleanPreviewSlug.length < 3) {
      setSaveFeedback({
        type: "error",
        text: "Digite um endereço válido com pelo menos 3 caracteres.",
      });
      return;
    }

    startSaveTransition(async () => {
      const res = await updateTenantSlugAction({
        tenantId,
        newSlug: cleanPreviewSlug,
      });

      if (!res.success || !res.slug) {
        setSaveFeedback({
          type: "error",
          text: res.error || "Não foi possível atualizar o endereço.",
        });
        return;
      }

      setSlugInput(res.slug);
      setSavedSlug(res.slug);
      setAvailability({ status: "idle" });
      setSaveFeedback({
        type: "success",
        text: `Endereço atualizado para ${getTenantPublicUrl(res.slug, niche)}`,
      });
      onSaved?.(res.slug);
      router.refresh();
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(previewUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <form
      onSubmit={handleSave}
      className={
        compact
          ? "space-y-3"
          : "rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4"
      }
    >
      {!compact && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 border border-teal-200 text-teal-700">
              <Globe className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Endereço da Vitrine (Slug)
              </h2>
              <p className="text-xs text-slate-500">
                Personalize o subdomínio oficial da loja em{" "}
                <strong className="text-slate-700">{baseDomain}</strong> com verificação instantânea.
              </p>
            </div>
          </div>

          {savedSlug && (
            <a
              href={getTenantPublicUrl(savedSlug, niche)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition self-start sm:self-auto"
            >
              <span>Abrir Vitrine</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="flex flex-1 items-center rounded-xl border border-slate-300 bg-slate-50 overflow-hidden focus-within:border-teal-600 focus-within:ring-1 focus-within:ring-teal-600">
          <span className="px-3 py-2.5 text-xs font-semibold text-slate-500 border-r border-slate-200 select-none">
            https://
          </span>
          <input
            type="text"
            value={slugInput}
            onChange={(e) => handleSlugChange(e.target.value)}
            disabled={isSaving}
            placeholder="nome-da-loja"
            className="flex-1 min-w-0 bg-white px-3 py-2.5 text-xs sm:text-sm font-mono font-bold text-slate-900 placeholder-slate-400 focus:outline-none"
          />
          <span className="px-3 py-2.5 text-xs font-semibold text-slate-500 border-l border-slate-200 select-none">
            .{baseDomain}
          </span>
        </div>

        <button
          type="submit"
          disabled={
            isSaving ||
            !isDirty ||
            availability.status === "checking" ||
            availability.status === "unavailable"
          }
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm disabled:opacity-45 transition cursor-pointer shrink-0"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Salvando...</span>
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              <span>Salvar Endereço</span>
            </>
          )}
        </button>
      </div>

      {/* Preview ao vivo + Status de Disponibilidade */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold text-slate-500">
            Preview ao vivo:
          </span>
          <code className="truncate rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-teal-800">
            {previewUrl}
          </code>
          <button
            type="button"
            onClick={handleCopy}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
            title="Copiar endereço"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <div>
          {availability.status === "checking" && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>Verificando disponibilidade...</span>
            </span>
          )}
          {availability.status === "available" && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              <span>{availability.message}</span>
            </span>
          )}
          {availability.status === "unavailable" && (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
              <AlertCircle className="h-3.5 w-3.5 text-rose-600" />
              <span>{availability.message}</span>
            </span>
          )}
        </div>
      </div>

      {saveFeedback && (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3 text-xs font-semibold ${
            saveFeedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {saveFeedback.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{saveFeedback.text}</span>
        </div>
      )}
    </form>
  );
}

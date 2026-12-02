"use client";

import React, { useState, useEffect, useRef, useTransition } from "react";
import { fetchPlacePreview, type PlacePreviewResult } from "@/services/google-preview.actions";
import { createTenantAction } from "@/services/super-admin.actions";
import { uploadTenantPhotoAction } from "@/services/tenant-storage.actions";
import { NICHE_OPTIONS } from "@/components/admin/ProfileForm";
import {
  Plus,
  Loader2,
  CheckCircle2,
  AlertCircle,
  X,
  MapPin,
  Phone,
  Store,
  Tag,
  Upload,
  Image as ImageIcon,
  Trash2,
  FileText,
  Briefcase,
  Layers,
} from "lucide-react";

interface NewTenantModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (tenant: any) => void;
}

interface DraftService {
  name: string;
  price: string;
}

interface DraftPhoto {
  file: File;
  previewUrl: string;
}

export function NewTenantModal({ isOpen, onClose, onSuccess }: NewTenantModalProps) {
  const [mapsUrl, setMapsUrl] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [niche, setNiche] = useState("default");
  const [whatsapp, setWhatsapp] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");

  // Serviços iniciais opcionais
  const [services, setServices] = useState<DraftService[]>([]);
  const [newServiceName, setNewServiceName] = useState("");
  const [newServicePrice, setNewServicePrice] = useState("");

  // Upload de fotos direto para o Supabase Storage
  const [draftPhotos, setDraftPhotos] = useState<DraftPhoto[]>([]);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [previewData, setPreviewData] = useState<PlacePreviewResult | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [isCreating, startCreateTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastQueriedUrlRef = useRef<string>("");

  // Limpa estados e ObjectURLs ao fechar
  useEffect(() => {
    if (!isOpen) {
      draftPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
      setMapsUrl("");
      setCompanyName("");
      setNiche("default");
      setWhatsapp("");
      setAddress("");
      setDescription("");
      setServices([]);
      setNewServiceName("");
      setNewServicePrice("");
      setDraftPhotos([]);
      setUploadProgressText(null);
      setPreviewData(null);
      setIsLoadingPreview(false);
      setPreviewError(null);
      setFormError(null);
      setFormSuccess(null);
      lastQueriedUrlRef.current = "";
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  /**
   * Executa a busca opcional da ficha na Google Places API
   */
  const triggerPreview = async (urlToFetch: string) => {
    const cleanUrl = urlToFetch.trim();
    if (!cleanUrl) {
      setPreviewData(null);
      setPreviewError(null);
      return;
    }

    if (cleanUrl === lastQueriedUrlRef.current && previewData) {
      return;
    }

    lastQueriedUrlRef.current = cleanUrl;
    setIsLoadingPreview(true);
    setPreviewError(null);

    const res = await fetchPlacePreview(cleanUrl);
    setIsLoadingPreview(false);

    if (res.success && res.data) {
      setPreviewData(res.data);
      if (res.data.phone && !whatsapp) {
        setWhatsapp(res.data.phone);
      }
      if (res.data.name && !companyName) {
        setCompanyName(res.data.name);
      }
      if (res.data.address && !address) {
        setAddress(res.data.address);
      }
      setPreviewError(null);
    } else {
      setPreviewError(
        res.error ||
          "Não foi possível carregar os dados automáticos desta ficha. Você pode preencher manualmente abaixo."
      );
    }
  };

  const handleMapsUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setMapsUrl(value);
    setFormError(null);

    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    if (!value.trim()) {
      setPreviewData(null);
      setPreviewError(null);
      lastQueriedUrlRef.current = "";
      return;
    }

    if (
      value.includes("maps") ||
      value.includes("goo.gl") ||
      value.startsWith("http") ||
      value.startsWith("ChIJ")
    ) {
      debounceTimeoutRef.current = setTimeout(() => {
        triggerPreview(value);
      }, 500);
    }
  };

  const handleMapsUrlBlur = () => {
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }
    if (mapsUrl.trim() && mapsUrl.trim() !== lastQueriedUrlRef.current) {
      triggerPreview(mapsUrl);
    }
  };

  const handleAddService = () => {
    const trimmedName = newServiceName.trim();
    if (!trimmedName) return;
    setServices((prev) => [
      ...prev,
      { name: trimmedName, price: newServicePrice.trim() },
    ]);
    setNewServiceName("");
    setNewServicePrice("");
  };

  const handleRemoveService = (idx: number) => {
    setServices((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePhotosSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 6 - draftPhotos.length);
    const validFiles = files
      .filter((f) => f.type.startsWith("image/") && f.size <= 10 * 1024 * 1024)
      .slice(0, remainingSlots);

    const nextPhotos: DraftPhoto[] = validFiles.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));

    setDraftPhotos((prev) => [...prev, ...nextPhotos]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemovePhoto = (idx: number) => {
    setDraftPhotos((prev) => {
      const target = prev[idx];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const finalCompanyName = companyName.trim();
    const finalMapsUrl = mapsUrl.trim();

    if (!finalCompanyName && !finalMapsUrl) {
      setFormError("Informe o nome do negócio (ou cole o link do Google Maps).");
      return;
    }

    if (!whatsapp.trim()) {
      setFormError("Informe o WhatsApp comercial da empresa.");
      return;
    }

    // Inclui serviço digitado no input mesmo se o usuário esqueceu de clicar em "+ Adicionar"
    const mergedServices = [...services];
    if (newServiceName.trim()) {
      mergedServices.push({
        name: newServiceName.trim(),
        price: newServicePrice.trim(),
      });
    }

    const parsedServices = mergedServices
      .filter((s) => s.name.trim().length > 0)
      .map((s) => {
        const numericPrice = s.price
          ? Number(s.price.replace(/[^\d.,]/g, "").replace(",", "."))
          : null;
        return {
          name: s.name.trim(),
          price:
            numericPrice !== null && !Number.isNaN(numericPrice) && numericPrice > 0
              ? numericPrice
              : null,
        };
      });

    startCreateTransition(async () => {
      const res = await createTenantAction({
        mapsUrl: finalMapsUrl || undefined,
        companyName: finalCompanyName || undefined,
        niche,
        whatsapp: whatsapp.trim(),
        address: address.trim() || undefined,
        description: description.trim() || undefined,
        services: parsedServices.length > 0 ? parsedServices : undefined,
      });

      if (!res.success || !res.tenant) {
        setFormError(res.error || "Falha ao cadastrar empresa.");
        return;
      }

      // Upload direto das fotos selecionadas para o Supabase Storage (isolado por tenant_id)
      if (draftPhotos.length > 0) {
        for (let i = 0; i < draftPhotos.length; i++) {
          setUploadProgressText(
            `Enviando foto ${i + 1} de ${draftPhotos.length} para o Supabase Storage...`
          );
          const fd = new FormData();
          fd.append("file", draftPhotos[i].file);
          fd.append("tenantId", res.tenant.id);
          fd.append("photoType", i === 0 ? "cover" : `gallery_${i + 1}`);
          fd.append("targetColumn", i === 0 ? "cover_image_url" : "place_photos");
          await uploadTenantPhotoAction(fd);
        }
        setUploadProgressText(null);
      }

      setFormSuccess(
        finalMapsUrl
          ? `Empresa "${res.tenant.name}" cadastrada e sincronizada com sucesso!`
          : `Vitrine "${res.tenant.name}" criada manualmente com sucesso!`
      );
      onSuccess?.(res.tenant);
      setTimeout(() => {
        onClose();
      }, 1500);
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
        {/* Header Modal */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
              <Plus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Cadastrar Nova Empresa
              </h3>
              <p className="text-xs text-slate-500">
                Preencha os dados manualmente ou cole o link do Google Maps (opcional)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Formulário */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Input Opcional: Link do Google Maps ou Place ID */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700">
                Link do Google Maps ou Place ID{" "}
                <span className="font-normal text-slate-500">(Opcional)</span>
              </label>
              {isLoadingPreview && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 animate-pulse">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Buscando dados da ficha...
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                placeholder="https://maps.app.goo.gl/... ou deixe vazio se não tiver Google Meu Negócio"
                value={mapsUrl}
                onChange={handleMapsUrlChange}
                onBlur={handleMapsUrlBlur}
                disabled={isCreating}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400 shadow-xs focus:outline-none focus:ring-1 ${
                  isLoadingPreview
                    ? "border-teal-500 bg-teal-50/20 focus:ring-teal-600"
                    : previewData
                    ? "border-emerald-500 bg-emerald-50/10 focus:ring-emerald-600"
                    : "border-slate-300 bg-white focus:border-teal-600 focus:ring-teal-600"
                }`}
              />
              {isLoadingPreview && (
                <div className="absolute right-3 top-2.5">
                  <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                </div>
              )}
            </div>

            <span className="block text-[10px] text-slate-500">
              Se o negócio ainda não tem ficha no Google, deixe em branco — a vitrine será criada sem selos ou avaliações do Google.
            </span>

            {previewData && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs text-emerald-900 animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="flex items-center gap-2 font-bold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Ficha encontrada: {previewData.name}</span>
                </div>
                <div className="mt-1.5 space-y-0.5 text-[11px] text-emerald-700 pl-6">
                  {previewData.address && (
                    <p className="flex items-center gap-1">
                      <MapPin className="h-3 w-3 shrink-0 text-emerald-600" />
                      <span>{previewData.address}</span>
                    </p>
                  )}
                  {previewData.suggestedCategory && (
                    <p className="flex items-center gap-1">
                      <Tag className="h-3 w-3 shrink-0 text-emerald-600" />
                      <span>Segmento: {previewData.suggestedCategory}</span>
                    </p>
                  )}
                </div>
              </div>
            )}

            {previewError && !isLoadingPreview && (
              <p className="text-[11px] text-amber-700 font-medium">
                ⚠️ {previewError}
              </p>
            )}
          </div>

          {/* Grid Dados Básicos: Nome + WhatsApp */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Nome do Negócio *
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ex: Studio Bela Forma"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  disabled={isCreating}
                  required={!mapsUrl.trim()}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs text-slate-900 placeholder-slate-400 shadow-xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
                <Store className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-700">
                  WhatsApp Comercial *
                </label>
                {previewData?.phone && (
                  <span className="text-[10px] font-semibold text-emerald-700">
                    Via Google Places
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type="text"
                  placeholder="(61) 99999-9999"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  disabled={isCreating}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs text-slate-900 placeholder-slate-400 shadow-xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
                <Phone className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
              </div>
            </div>
          </div>

          {/* Grid Nicho/Tema + Endereço/Bairro */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                <Layers className="h-3.5 w-3.5 text-teal-600" />
                <span>Nicho / Tema da Vitrine *</span>
              </label>
              <select
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                disabled={isCreating}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-900 shadow-xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
              >
                {NICHE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.icon} {opt.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Endereço / Bairro
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ex: Taguatinga Norte, Brasília - DF"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  disabled={isCreating}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs text-slate-900 placeholder-slate-400 shadow-xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
                />
                <MapPin className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
              </div>
            </div>
          </div>

          {/* Descrição do Negócio */}
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
              <FileText className="h-3.5 w-3.5 text-teal-600" />
              <span>Descrição do Negócio</span>
            </label>
            <textarea
              rows={2}
              placeholder="Descreva os diferenciais, especialidades e atendimento do estabelecimento..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isCreating}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 shadow-xs focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600"
            />
          </div>

          {/* Serviços Iniciais */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Briefcase className="h-3.5 w-3.5 text-teal-600" />
                <span>Serviços Iniciais (Opcional)</span>
              </label>
              <span className="text-[10px] text-slate-400">
                {services.length} adicionado(s)
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Nome do serviço (ex: Corte Masculino)"
                value={newServiceName}
                onChange={(e) => setNewServiceName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddService();
                  }
                }}
                disabled={isCreating}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none"
              />
              <input
                type="text"
                placeholder="Preço R$ (opcional)"
                value={newServicePrice}
                onChange={(e) => setNewServicePrice(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddService();
                  }
                }}
                disabled={isCreating}
                className="w-full sm:w-32 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddService}
                disabled={isCreating || !newServiceName.trim()}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Adicionar</span>
              </button>
            </div>

            {services.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {services.map((srv, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                  >
                    <span>
                      {srv.name}
                      {srv.price ? ` • R$ ${srv.price}` : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveService(idx)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label="Remover serviço"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Upload de Fotos Direto para o Supabase Storage */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <ImageIcon className="h-3.5 w-3.5 text-teal-600" />
                <span>Fotos da Loja — Supabase Storage (Opcional)</span>
              </label>
              <span className="text-[10px] text-slate-400">
                {draftPhotos.length}/6 fotos
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handlePhotosSelected}
                disabled={isCreating || draftPhotos.length >= 6}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isCreating || draftPhotos.length >= 6}
                className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-teal-400 bg-teal-50/50 hover:bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 disabled:opacity-50 transition cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Selecionar Fotos do Computador/Celular</span>
              </button>
              <span className="text-[10px] text-slate-400">
                A 1ª foto será a capa principal do Hero.
              </span>
            </div>

            {draftPhotos.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                {draftPhotos.map((photo, idx) => (
                  <div
                    key={photo.previewUrl}
                    className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-100 group"
                  >
                    <img
                      src={photo.previewUrl}
                      alt={`Foto ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 rounded bg-teal-700/90 px-1.5 py-0.5 text-[9px] font-bold text-white">
                        Capa
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      disabled={isCreating}
                      className="absolute top-1 right-1 rounded-full bg-black/70 p-1 text-white hover:bg-rose-600 transition cursor-pointer"
                      aria-label="Remover foto"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {uploadProgressText && (
            <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs text-teal-800">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-teal-600" />
              <span>{uploadProgressText}</span>
            </div>
          )}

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
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white shadow-md hover:bg-teal-800 disabled:opacity-50 transition cursor-pointer"
            >
              {isCreating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {uploadProgressText
                      ? "Enviando Fotos..."
                      : mapsUrl.trim()
                      ? "Cadastrando e Sincronizando..."
                      : "Criando Vitrine..."}
                  </span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>Cadastrar Empresa Agora</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

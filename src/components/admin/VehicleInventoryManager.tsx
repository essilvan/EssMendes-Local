"use client";

import React, { useState, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import type { TenantProduct } from "@/types";
import { parseVehicleProduct } from "@/utils/vehicle-specs";
import { getTenantPublicUrl } from "@/utils/tenant-url";
import {
  CarFront,
  Plus,
  Sparkles,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Calendar,
  Gauge,
  Settings2,
  Fuel,
  ExternalLink,
  X,
  Star,
  Camera,
  Upload,
  Link2,
} from "lucide-react";

interface VehicleInventoryManagerProps {
  initialVehicles: TenantProduct[];
  slug: string;
}

const VEHICLE_CATEGORIES = [
  "SUVs",
  "Sedans",
  "Hatches",
  "Picapes",
  "Utilitários",
];

const TRANSMISSION_OPTIONS = ["Automático", "Manual", "CVT"];
const FUEL_OPTIONS = ["Flex", "Gasolina", "Diesel", "Híbrido/Elétrico"];
const MAX_PHOTOS = 10;

/**
 * Comprime a foto no navegador via HTML5 Canvas (máx 1200px largura, qualidade 0.78 WebP/JPEG)
 * antes do envio ao Supabase Storage para manter o plano gratuito leve e rápido.
 */
async function compressVehicleImageClient(file: File): Promise<{
  blob: Blob;
  ext: string;
  contentType: string;
}> {
  const fallbackExt = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const fallbackType = file.type || "image/jpeg";

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      try {
        const maxWidth = 1200;
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ blob: file, ext: fallbackExt, contentType: fallbackType });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (webpBlob) => {
            if (webpBlob && webpBlob.type === "image/webp") {
              resolve({ blob: webpBlob, ext: "webp", contentType: "image/webp" });
              return;
            }
            canvas.toBlob(
              (jpegBlob) => {
                if (jpegBlob) {
                  resolve({ blob: jpegBlob, ext: "jpg", contentType: "image/jpeg" });
                } else {
                  resolve({ blob: file, ext: fallbackExt, contentType: fallbackType });
                }
              },
              "image/jpeg",
              0.78
            );
          },
          "image/webp",
          0.78
        );
      } catch {
        resolve({ blob: file, ext: fallbackExt, contentType: fallbackType });
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ blob: file, ext: fallbackExt, contentType: fallbackType });
    };

    img.src = objectUrl;
  });
}

export function VehicleInventoryManager({
  initialVehicles,
  slug,
}: VehicleInventoryManagerProps) {
  const [vehicles, setVehicles] = useState<TenantProduct[]>(initialVehicles);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<TenantProduct | null>(
    null
  );

  // Campos específicos do veículo
  const [brandModel, setBrandModel] = useState("");
  const [version, setVersion] = useState("");
  const [category, setCategory] = useState("SUVs");
  const [year, setYear] = useState("2023/2024");
  const [km, setKm] = useState("");
  const [transmission, setTransmission] = useState("Automático");
  const [fuel, setFuel] = useState("Flex");
  const [price, setPrice] = useState("");
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [manualPhotoUrl, setManualPhotoUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const multiFileInputRef = useRef<HTMLInputElement | null>(null);
  const publicUrl = getTenantPublicUrl(slug);

  const openCreateForm = () => {
    setEditingVehicle(null);
    setBrandModel("");
    setVersion("");
    setCategory("SUVs");
    setYear("2023/2024");
    setKm("");
    setTransmission("Automático");
    setFuel("Flex");
    setPrice("");
    setGalleryImages([]);
    setManualPhotoUrl("");
    setNotes("Laudo cautelar aprovado, revisado com garantia de motor e câmbio.");
    setIsFeatured(false);
    setIsFormOpen(true);
    setFeedback(null);
  };

  const openEditForm = (vehicle: TenantProduct) => {
    const parsed = parseVehicleProduct(vehicle);
    setEditingVehicle(vehicle);
    setBrandModel(parsed.brandModel);
    setVersion(parsed.version);
    setCategory(
      VEHICLE_CATEGORIES.includes(parsed.category) ? parsed.category : "SUVs"
    );
    setYear(parsed.year);
    setKm(parsed.km.replace(/km/gi, "").trim());
    setTransmission(parsed.transmission);
    setFuel(parsed.fuel);
    setPrice(Number(vehicle.price) > 0 ? String(vehicle.price) : "");
    setGalleryImages(parsed.galleryImages);
    setManualPhotoUrl("");
    setNotes(parsed.notes);
    setIsFeatured(Boolean(vehicle.is_featured));
    setIsFormOpen(true);
    setFeedback(null);
  };

  const handleMultipleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remainingSlots = MAX_PHOTOS - galleryImages.length;
    if (remainingSlots <= 0) {
      setFeedback({
        type: "error",
        message: `Limite máximo de ${MAX_PHOTOS} fotos por veículo atingido.`,
      });
      e.target.value = "";
      return;
    }

    const filesToUpload = files.slice(0, remainingSlots);
    setIsUploadingPhotos(true);
    setFeedback(null);

    try {
      const supabase = createClient();
      const uploadedUrls: string[] = [];
      const safeSlug = (slug || "loja").replace(/[^a-zA-Z0-9_-]/g, "_");

      for (const file of filesToUpload) {
        if (!file.type.startsWith("image/")) continue;
        const { blob, ext, contentType } = await compressVehicleImageClient(file);
        const rand = Math.random().toString(36).slice(2, 8);
        const filePath = `vehicles/${safeSlug}-${Date.now()}-${rand}.${ext}`;

        let publicUrlResult: string | null = null;

        // Tenta bucket establishment-photos; fallback para menu-items caso necessário
        const { error: upErr } = await supabase.storage
          .from("establishment-photos")
          .upload(filePath, blob, {
            contentType,
            cacheControl: "3600",
            upsert: true,
          });

        if (!upErr) {
          const { data } = supabase.storage
            .from("establishment-photos")
            .getPublicUrl(filePath);
          publicUrlResult = data?.publicUrl || null;
        } else {
          const { error: fbErr } = await supabase.storage
            .from("menu-items")
            .upload(filePath, blob, {
              contentType,
              cacheControl: "3600",
              upsert: true,
            });
          if (!fbErr) {
            const { data } = supabase.storage
              .from("menu-items")
              .getPublicUrl(filePath);
            publicUrlResult = data?.publicUrl || null;
          } else {
            throw new Error(upErr.message || fbErr.message);
          }
        }

        if (publicUrlResult) {
          uploadedUrls.push(publicUrlResult);
        }
      }

      if (uploadedUrls.length > 0) {
        setGalleryImages((prev) =>
          Array.from(new Set([...prev, ...uploadedUrls])).slice(0, MAX_PHOTOS)
        );
        setFeedback({
          type: "success",
          message: `${uploadedUrls.length} foto(s) enviada(s) com compressão automática!`,
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: `Erro ao enviar foto(s): ${err?.message || "Falha no upload."}`,
      });
    } finally {
      setIsUploadingPhotos(false);
      e.target.value = "";
    }
  };

  const handleAddManualPhotoUrl = () => {
    const clean = manualPhotoUrl.trim();
    if (!clean) return;
    if (!/^https?:\/\//i.test(clean)) {
      setFeedback({
        type: "error",
        message: "Informe uma URL válida começando com http:// ou https://",
      });
      return;
    }
    if (galleryImages.length >= MAX_PHOTOS) {
      setFeedback({
        type: "error",
        message: `Limite máximo de ${MAX_PHOTOS} fotos por veículo atingido.`,
      });
      return;
    }
    if (!galleryImages.includes(clean)) {
      setGalleryImages((prev) => [...prev, clean]);
    }
    setManualPhotoUrl("");
    setFeedback(null);
  };

  const handleSetPrimaryPhoto = (idx: number) => {
    if (idx <= 0 || idx >= galleryImages.length) return;
    setGalleryImages((prev) => {
      const selected = prev[idx];
      return [selected, ...prev.filter((_, i) => i !== idx)];
    });
  };

  const handleRemovePhoto = (idx: number) => {
    setGalleryImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSeedDemoVehicles = async () => {
    setIsSeeding(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "seed_demo" }),
      });
      const res = await response.json().catch(() => null);

      if (response.ok && res?.success && Array.isArray(res.data)) {
        setVehicles((prev) => [...res.data, ...prev]);
        setFeedback({
          type: "success",
          message: `⚡ ${res.data.length} veículos de exemplo (com múltiplas fotos cada) adicionados ao estoque!`,
        });
      } else {
        setFeedback({
          type: "error",
          message:
            res?.error ||
            `Falha ao gerar veículos de exemplo (HTTP ${response.status}).`,
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err?.message || "Erro de rede ao gerar veículos de exemplo.",
      });
    } finally {
      setIsSeeding(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandModel.trim()) {
      setFeedback({
        type: "error",
        message: "Informe a Marca / Modelo do veículo (ex: Honda Civic).",
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);

    try {
      const payload = {
        id: editingVehicle?.id,
        brandModel: brandModel.trim(),
        version: version.trim(),
        category,
        year: year.trim(),
        km: km.trim(),
        transmission,
        fuel,
        price: price.trim() || "0",
        notes: notes.trim(),
        galleryImages,
        is_featured: isFeatured,
        is_available: true,
        display_order: editingVehicle?.display_order ?? 0,
      };

      const response = await fetch("/api/admin/vehicles", {
        method: editingVehicle ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const res = await response.json().catch(() => null);

      if (response.ok && res?.success && res.data) {
        if (editingVehicle) {
          setVehicles((prev) =>
            prev.map((v) => (v.id === editingVehicle.id ? res.data : v))
          );
          setFeedback({
            type: "success",
            message: `Veículo "${brandModel.trim()}" atualizado no estoque!`,
          });
        } else {
          setVehicles((prev) => [res.data, ...prev]);
          setFeedback({
            type: "success",
            message: `Veículo "${brandModel.trim()}" cadastrado e publicado na vitrine!`,
          });
        }
        setIsFormOpen(false);
        setEditingVehicle(null);
      } else {
        setFeedback({
          type: "error",
          message:
            res?.error ||
            `Erro ao salvar veículo no banco de dados (HTTP ${response.status}).`,
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err?.message || "Erro de rede ao salvar veículo.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleAvailable = async (vehicle: TenantProduct) => {
    setTogglingId(vehicle.id);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/vehicles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: vehicle.id,
          action: "toggle_availability",
          is_available: !vehicle.is_available,
        }),
      });
      const res = await response.json().catch(() => null);
      if (response.ok && res?.success) {
        setVehicles((prev) =>
          prev.map((v) =>
            v.id === vehicle.id ? { ...v, is_available: !v.is_available } : v
          )
        );
      } else {
        setFeedback({
          type: "error",
          message: res?.error || "Erro ao alterar disponibilidade.",
        });
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (vehicle: TenantProduct) => {
    if (!confirm(`Deseja remover "${vehicle.name}" do estoque?`)) return;
    setDeletingId(vehicle.id);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/admin/vehicles?id=${encodeURIComponent(vehicle.id)}`,
        { method: "DELETE" }
      );
      const res = await response.json().catch(() => null);
      if (response.ok && res?.success) {
        setVehicles((prev) => prev.filter((v) => v.id !== vehicle.id));
        setFeedback({
          type: "success",
          message: "Veículo removido do estoque.",
        });
      } else {
        setFeedback({
          type: "error",
          message: res?.error || "Erro ao excluir veículo.",
        });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const formatBRL = (val: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 0,
    }).format(val);

  return (
    <div className="space-y-6">
      {/* Barra de Ações */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-sm transition cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>+ Cadastrar Veículo</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSeedDemoVehicles()}
            disabled={isSeeding || isSaving}
            className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-bold text-blue-800 transition cursor-pointer"
          >
            {isSeeding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4 text-blue-600" />
            )}
            <span>⚡ Gerar 6 Veículos de Exemplo</span>
          </button>
        </div>

        <a
          href={`${publicUrl}#estoque`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 transition"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Ver Estoque na Vitrine</span>
        </a>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-xs sm:text-sm font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Formulário de Cadastro / Edição de Veículo */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border-2 border-slate-900/15 bg-white p-6 shadow-md space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                {editingVehicle
                  ? "Editar Veículo do Estoque"
                  : "Cadastrar Novo Veículo"}
              </h2>
              <p className="text-xs text-slate-500">
                Preencha as especificações e adicione até {MAX_PHOTOS} fotos (frente, interior, painel, traseira).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setEditingVehicle(null);
              }}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Marca / Modelo *
              </label>
              <input
                type="text"
                required
                value={brandModel}
                onChange={(e) => setBrandModel(e.target.value)}
                placeholder="Ex: Fiat Mobi, Honda Civic, VW Nivus"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Versão / Motorização
              </label>
              <input
                type="text"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="Ex: 1.0 Like Flex ou 2.0 EXL CVT"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Categoria *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {VEHICLE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ano Fab/Mod
              </label>
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="Ex: 2022/2023"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Quilometragem (km)
              </label>
              <input
                type="text"
                value={km}
                onChange={(e) => setKm(e.target.value)}
                placeholder="Ex: 34.500"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Câmbio
              </label>
              <select
                value={transmission}
                onChange={(e) => setTransmission(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {TRANSMISSION_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Combustível
              </label>
              <select
                value={fuel}
                onChange={(e) => setFuel(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {FUEL_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Valor (R$) — vazio ou 0 = Sob Consulta
              </label>
              <input
                type="text"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Deixe vazio para Sob Consulta"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-800 cursor-pointer w-full">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                <span>Destacar no topo do estoque</span>
              </label>
            </div>
          </div>

          {/* GALERIA DE MÚLTIPLAS FOTOS DO VEÍCULO (ATÉ 10 FOTOS) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Camera className="h-4 w-4 text-blue-700" />
                  <span>
                    Galeria de Fotos do Veículo ({galleryImages.length}/{MAX_PHOTOS})
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Selecione várias fotos de uma vez (frente, traseira, interior, painel). A primeira foto será a capa do anúncio.
                </p>
              </div>

              <button
                type="button"
                disabled={isUploadingPhotos || galleryImages.length >= MAX_PHOTOS}
                onClick={() => multiFileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition cursor-pointer"
              >
                {isUploadingPhotos ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Enviando fotos...</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    <span>Selecionar Múltiplas Fotos</span>
                  </>
                )}
              </button>
              <input
                ref={multiFileInputRef}
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={handleMultipleFileUpload}
              />
            </div>

            {/* Adicionar foto por URL opcional */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Link2 className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="url"
                  value={manualPhotoUrl}
                  onChange={(e) => setManualPhotoUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddManualPhotoUrl();
                    }
                  }}
                  placeholder="Ou cole a URL de uma foto (https://...) e clique em Adicionar"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleAddManualPhotoUrl}
                disabled={!manualPhotoUrl.trim() || galleryImages.length >= MAX_PHOTOS}
                className="rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 px-3.5 py-2 text-xs font-bold text-slate-800 cursor-pointer"
              >
                + Adicionar URL
              </button>
            </div>

            {/* Grade de Miniaturas com "Definir Principal" e Remover */}
            {galleryImages.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {galleryImages.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className={`group relative rounded-xl overflow-hidden border-2 bg-white shadow-2xs ${
                      idx === 0 ? "border-blue-600 ring-2 ring-blue-600/20" : "border-slate-200"
                    }`}
                  >
                    <div className="aspect-[16/10] w-full bg-slate-100">
                      <img
                        src={url}
                        alt={`Foto ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </div>

                    {idx === 0 ? (
                      <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        Principal
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSetPrimaryPhoto(idx)}
                        className="absolute bottom-1.5 left-1.5 rounded-md bg-slate-900/85 hover:bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white transition cursor-pointer"
                      >
                        Definir Capa
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRemovePhoto(idx)}
                      title="Remover foto"
                      className="absolute top-1.5 right-1.5 rounded-full bg-black/70 hover:bg-red-600 p-1 text-white transition cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-xs text-slate-500">
                Nenhuma foto adicionada ainda. Clique em <strong>Selecionar Múltiplas Fotos</strong> ou cole uma URL acima.
              </div>
            )}
          </div>

          {/* Observações / Opcionais */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Observações / Opcionais
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Laudo cautelar aprovado, único dono, bancos em couro, manual e chave reserva."
              className="w-full rounded-xl border border-slate-300 p-3 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setEditingVehicle(null);
              }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSaving || isUploadingPhotos}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-sm cursor-pointer"
            >
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {editingVehicle
                  ? "Salvar Alterações"
                  : "Publicar Veículo no Estoque"}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Lista de Veículos Cadastrados */}
      {vehicles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center space-y-3">
          <CarFront className="mx-auto h-12 w-12 text-slate-300" />
          <div className="space-y-1">
            <h3 className="text-base font-extrabold text-slate-800">
              Nenhum veículo cadastrado no estoque ainda
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              Cadastre seus veículos manualmente ou clique em{" "}
              <strong>⚡ Gerar 6 Veículos de Exemplo</strong> para popular a vitrine instantaneamente.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Cadastrar Primeiro Veículo</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSeedDemoVehicles()}
              disabled={isSeeding}
              className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-4 py-2.5 text-xs font-bold text-blue-800 cursor-pointer"
            >
              {isSeeding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>⚡ Gerar 6 Veículos de Exemplo</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {vehicles.map((vehicle) => {
            const parsed = parseVehicleProduct(vehicle);
            const hasPrice = Number(vehicle.price) > 0;
            const photoCount = parsed.galleryImages.length;

            return (
              <div
                key={vehicle.id}
                className={`rounded-2xl border bg-white overflow-hidden shadow-xs flex flex-col justify-between transition ${
                  vehicle.is_available
                    ? "border-slate-200"
                    : "border-slate-200 opacity-65"
                }`}
              >
                <div>
                  <div className="relative aspect-[16/10] w-full bg-slate-100 overflow-hidden">
                    {parsed.galleryImages[0] ? (
                      <img
                        src={parsed.galleryImages[0]}
                        alt={vehicle.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-slate-300">
                        <CarFront className="h-10 w-10" />
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="rounded-lg bg-slate-900/80 px-2.5 py-0.5 text-[10px] font-bold text-white">
                        {parsed.category}
                      </span>
                      {vehicle.is_featured && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          Destaque
                        </span>
                      )}
                    </div>
                    {photoCount > 1 && (
                      <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white">
                        <Camera className="h-3 w-3" />
                        {photoCount} fotos
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-2.5">
                    <div>
                      <h3 className="text-sm sm:text-base font-black text-slate-900 leading-tight">
                        {parsed.brandModel}
                      </h3>
                      {parsed.version && (
                        <p className="text-xs font-medium text-slate-500 line-clamp-1">
                          {parsed.version}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5">
                        <Calendar className="h-3 w-3 text-blue-600" />
                        {parsed.year}
                      </span>
                      {parsed.km && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5">
                          <Gauge className="h-3 w-3 text-blue-600" />
                          {parsed.km}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5">
                        <Settings2 className="h-3 w-3 text-blue-600" />
                        {parsed.transmission}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5">
                        <Fuel className="h-3 w-3 text-blue-600" />
                        {parsed.fuel}
                      </span>
                    </div>

                    <p className="text-base font-black text-slate-900 pt-1">
                      {hasPrice ? formatBRL(Number(vehicle.price)) : "Sob Consulta"}
                    </p>
                  </div>
                </div>

                <div className="border-t border-slate-100 px-4 py-3 flex items-center justify-between gap-2 bg-slate-50/60">
                  <button
                    type="button"
                    disabled={togglingId === vehicle.id}
                    onClick={() => void handleToggleAvailable(vehicle)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      vehicle.is_available
                        ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                    }`}
                  >
                    {vehicle.is_available ? (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Disponível</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Oculto / Vendido</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(vehicle)}
                      className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 p-1.5 text-slate-700 cursor-pointer"
                      title="Editar veículo"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === vehicle.id}
                      onClick={() => void handleDelete(vehicle)}
                      className="rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 p-1.5 text-red-600 cursor-pointer"
                      title="Excluir veículo"
                    >
                      {deletingId === vehicle.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

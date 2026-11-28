"use client";

import React, { useState, useTransition } from "react";
import {
  createProductAction,
  updateProductAction,
  deleteProductAction,
  toggleProductAvailabilityAction,
  seedDemoVehiclesAction,
} from "@/services/product.actions";
import type { TenantProduct } from "@/types";
import { ImageUpload } from "@/components/ui/ImageUpload";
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

function parseExistingVehicle(p: TenantProduct) {
  const rawName = (p.name || "").trim();
  const rawDesc = (p.description || "").trim();

  let brandModel = rawName;
  let version = "";
  if (rawName.includes("|")) {
    const [left, ...rest] = rawName.split("|");
    brandModel = left.trim();
    version = rest.join("|").trim();
  } else if (rawName.includes("•")) {
    const [left, ...rest] = rawName.split("•");
    brandModel = left.trim();
    version = rest.join(" • ").trim();
  }

  const descParts = rawDesc
    .split("•")
    .map((s) => s.trim())
    .filter(Boolean);

  const yearMatch = rawDesc.match(/\b(20\d{2}\s*\/\s*20\d{2}|20\d{2})\b/);
  const year = yearMatch ? yearMatch[1].replace(/\s+/g, "") : "2023/2024";

  const kmMatch = rawDesc.match(/\b(\d{1,3}(?:\.\d{3})*)\s*km\b/i);
  const km = kmMatch ? kmMatch[1] : "";

  let transmission = "Automático";
  if (/\bcvt\b/i.test(rawDesc)) transmission = "CVT";
  else if (/\bmanual\b/i.test(rawDesc) && !/autom[aá]tic/i.test(rawDesc))
    transmission = "Manual";

  let fuel = "Flex";
  if (/\bdiesel\b/i.test(rawDesc)) fuel = "Diesel";
  else if (/\bh[ií]brid|el[eé]tric/i.test(rawDesc)) fuel = "Híbrido/Elétrico";
  else if (/\bgasolina\b/i.test(rawDesc) && !/\bflex\b/i.test(rawDesc))
    fuel = "Gasolina";

  const notes = descParts
    .filter(
      (part) =>
        !/^20\d{2}(\/20\d{2})?$/.test(part) &&
        !/km$/i.test(part) &&
        !/^(autom[aá]tico|manual|cvt)$/i.test(part) &&
        !/^(flex|gasolina|diesel|h[ií]brido\/el[eé]trico|h[ií]brido|el[eé]trico)$/i.test(
          part
        )
    )
    .join(" • ");

  return {
    brandModel,
    version,
    category: p.category || "SUVs",
    year,
    km,
    transmission,
    fuel,
    notes,
  };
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

  // Campos específicos de veículo
  const [brandModel, setBrandModel] = useState("");
  const [version, setVersion] = useState("");
  const [category, setCategory] = useState("SUVs");
  const [year, setYear] = useState("2023/2024");
  const [km, setKm] = useState("");
  const [transmission, setTransmission] = useState("Automático");
  const [fuel, setFuel] = useState("Flex");
  const [price, setPrice] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isSeeding, setIsSeeding] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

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
    setImageUrl("");
    setNotes("Laudo cautelar aprovado, revisado com garantia de motor e câmbio.");
    setIsFeatured(false);
    setIsFormOpen(true);
    setFeedback(null);
  };

  const openEditForm = (vehicle: TenantProduct) => {
    const parsed = parseExistingVehicle(vehicle);
    setEditingVehicle(vehicle);
    setBrandModel(parsed.brandModel);
    setVersion(parsed.version);
    setCategory(
      VEHICLE_CATEGORIES.includes(parsed.category) ? parsed.category : "SUVs"
    );
    setYear(parsed.year);
    setKm(parsed.km);
    setTransmission(parsed.transmission);
    setFuel(parsed.fuel);
    setPrice(Number(vehicle.price) > 0 ? String(vehicle.price) : "");
    setImageUrl(vehicle.image_url || "");
    setNotes(parsed.notes);
    setIsFeatured(Boolean(vehicle.is_featured));
    setIsFormOpen(true);
    setFeedback(null);
  };

  const handleSeedDemoVehicles = async () => {
    setIsSeeding(true);
    setFeedback(null);
    try {
      const res = await seedDemoVehiclesAction();
      if (res.success && res.data) {
        setVehicles((prev) => [...res.data!, ...prev]);
        setFeedback({
          type: "success",
          message: `⚡ ${res.data.length} veículos de exemplo adicionados ao estoque! Já estão visíveis na sua vitrine automotiva.`,
        });
      } else {
        setFeedback({
          type: "error",
          message: res.error || "Não foi possível gerar os veículos de exemplo.",
        });
      }
    } finally {
      setIsSeeding(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandModel.trim()) {
      setFeedback({
        type: "error",
        message: "Informe a Marca / Modelo do veículo (ex: Honda Civic).",
      });
      return;
    }

    const combinedName = version.trim()
      ? `${brandModel.trim().toUpperCase()} | ${version.trim()}`
      : brandModel.trim().toUpperCase();

    const cleanKm = km.trim().replace(/km/gi, "").trim();
    const structuredDescription = [
      year.trim() || "2023/2024",
      cleanKm ? `${cleanKm} km` : "Baixa KM",
      transmission,
      fuel,
      notes.trim() || null,
    ]
      .filter(Boolean)
      .join(" • ");

    const numericPrice = price.trim()
      ? Number(price.replace(/\./g, "").replace(",", "."))
      : 0;
    const safePrice =
      isNaN(numericPrice) || numericPrice < 0 ? 0 : numericPrice;

    const payload = {
      name: combinedName,
      description: structuredDescription,
      category,
      price: safePrice,
      promotional_price: null,
      image_url: imageUrl.trim() || "",
      stock_quantity: 1,
      is_available: true,
      is_featured: isFeatured,
      display_order: editingVehicle?.display_order ?? 0,
    };

    startTransition(async () => {
      setFeedback(null);
      if (editingVehicle) {
        const res = await updateProductAction(editingVehicle.id, payload);
        if (res.success && res.data) {
          setVehicles((prev) =>
            prev.map((v) => (v.id === editingVehicle.id ? res.data! : v))
          );
          setIsFormOpen(false);
          setEditingVehicle(null);
          setFeedback({
            type: "success",
            message: `Veículo "${brandModel.trim()}" atualizado no estoque!`,
          });
        } else {
          setFeedback({
            type: "error",
            message: res.error || "Erro ao atualizar veículo.",
          });
        }
      } else {
        const res = await createProductAction(payload);
        if (res.success && res.data) {
          setVehicles((prev) => [res.data!, ...prev]);
          setIsFormOpen(false);
          setFeedback({
            type: "success",
            message: `Veículo "${brandModel.trim()}" cadastrado e publicado na vitrine!`,
          });
        } else {
          setFeedback({
            type: "error",
            message: res.error || "Erro ao cadastrar veículo.",
          });
        }
      }
    });
  };

  const handleToggleAvailable = (vehicle: TenantProduct) => {
    setTogglingId(vehicle.id);
    startTransition(async () => {
      const res = await toggleProductAvailabilityAction(
        vehicle.id,
        vehicle.is_available
      );
      if (res.success) {
        setVehicles((prev) =>
          prev.map((v) =>
            v.id === vehicle.id ? { ...v, is_available: !v.is_available } : v
          )
        );
      }
      setTogglingId(null);
    });
  };

  const handleDelete = (vehicle: TenantProduct) => {
    if (!confirm(`Deseja remover "${vehicle.name}" do estoque?`)) return;
    setDeletingId(vehicle.id);
    startTransition(async () => {
      const res = await deleteProductAction(vehicle.id);
      if (res.success) {
        setVehicles((prev) => prev.filter((v) => v.id !== vehicle.id));
        setFeedback({
          type: "success",
          message: "Veículo removido do estoque.",
        });
      } else {
        setFeedback({
          type: "error",
          message: res.error || "Erro ao excluir veículo.",
        });
      }
      setDeletingId(null);
    });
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
            disabled={isSeeding || isPending}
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
                {editingVehicle ? "Editar Veículo do Estoque" : "Cadastrar Novo Veículo"}
              </h2>
              <p className="text-xs text-slate-500">
                Preencha as especificações abaixo. O veículo aparecerá automaticamente na grade de estoque com busca e filtros.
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
                placeholder="Ex: Honda Civic, VW Nivus"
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
                placeholder="Ex: 2.0 EXL Flex Automático"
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

          {/* Foto do Veículo */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Foto Principal do Veículo (Upload)
              </label>
              <ImageUpload
                value={imageUrl}
                onChange={(url) => setImageUrl(url)}
              />
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Ou cole a URL da Foto
                </label>
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Observações / Opcionais
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: Laudo cautelar aprovado, único dono, bancos em couro, manual e chave reserva."
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>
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
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-sm cursor-pointer"
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{editingVehicle ? "Salvar Alterações" : "Publicar Veículo no Estoque"}</span>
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
            const parsed = parseExistingVehicle(vehicle);
            const hasPrice = Number(vehicle.price) > 0;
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
                    {vehicle.image_url ? (
                      <img
                        src={vehicle.image_url}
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
                          {parsed.km} km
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
                    onClick={() => handleToggleAvailable(vehicle)}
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
                      onClick={() => handleDelete(vehicle)}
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

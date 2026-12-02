"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  Plus,
  Search,
  Wrench,
  CarFront,
  Gauge,
  Calendar,
  Star,
  BellRing,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Trash2,
  X,
  Loader2,
  User,
  Phone,
  ClipboardList,
  AlertCircle,
  Sparkles,
  Camera,
} from "lucide-react";
import {
  createServiceOrderAction,
  markServiceOrderFlagAction,
  deleteServiceOrderAction,
  type ServiceOrder,
} from "@/services/service-order.actions";

interface ServiceOrdersClientProps {
  initialOrders: ServiceOrder[];
  tenantName: string;
  googleReviewUrl: string | null;
  tableMissingError?: boolean;
}

interface IntervalPreset {
  id: string;
  label: string;
  defaultService: string;
  km: number;
  months: number;
  isCustom?: boolean;
}

const INTERVAL_PRESETS: IntervalPreset[] = [
  {
    id: "oleo_mineral",
    label: "Troca de Óleo Mineral (5.000 km / 5 meses)",
    defaultService: "Troca de Óleo Mineral e Filtro",
    km: 5000,
    months: 5,
  },
  {
    id: "oleo_sintetico",
    label: "Troca de Óleo Sintético / Revisão (10.000 km / 5 meses)",
    defaultService: "Troca de Óleo Sintético / Revisão",
    km: 10000,
    months: 5,
  },
  {
    id: "alinhamento",
    label: "Alinhamento e Balanceamento (10.000 km / 5 meses)",
    defaultService: "Alinhamento e Balanceamento",
    km: 10000,
    months: 5,
  },
  {
    id: "correia_dentada",
    label: "Correia Dentada (50.000 km / 36 meses)",
    defaultService: "Troca de Correia Dentada e Tensor",
    km: 50000,
    months: 36,
  },
  {
    id: "personalizado",
    label: "Personalizado (digitar KM e meses)",
    defaultService: "",
    km: 10000,
    months: 6,
    isCustom: true,
  },
];

function WhatsAppIconSvg({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 448 512"
      className={`${className} shrink-0 fill-current`}
      aria-hidden="true"
    >
      <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7 .9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
    </svg>
  );
}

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

function formatBrazilianWaDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
}

function addMonthsIso(dateStr: string, months: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  const totalMonths = m - 1 + months;
  const targetYear = y + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const safeDay = Math.min(d, maxDay);
  return `${String(targetYear).padStart(4, "0")}-${String(
    targetMonth + 1
  ).padStart(2, "0")}-${String(safeDay).padStart(2, "0")}`;
}

function formatDateBR(isoDate?: string | null): string {
  if (!isoDate) return "--/--/----";
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function formatKm(km: number): string {
  return `${new Intl.NumberFormat("pt-BR").format(km)} km`;
}

function getDaysUntil(isoDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 999;
  return Math.ceil((target.getTime() - today.getTime()) / 86400000);
}

export function ServiceOrdersClient({
  initialOrders,
  tenantName,
  googleReviewUrl,
  tableMissingError = false,
}: ServiceOrdersClientProps) {
  const [orders, setOrders] = useState<ServiceOrder[]>(initialOrders);
  const [activeTab, setActiveTab] = useState<
    "queue" | "urgent" | "pending_google" | "history"
  >("queue");
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Estados do formulário "+ Registrar OS"
  const [clientName, setClientName] = useState("");
  const [clientWhatsapp, setClientWhatsapp] = useState("");
  const [vehicleModel, setVehicleModel] = useState("");
  const [vehiclePlate, setVehiclePlate] = useState("");
  const [selectedPresetId, setSelectedPresetId] = useState("oleo_sintetico");
  const [servicePerformed, setServicePerformed] = useState(
    "Troca de Óleo Sintético / Revisão"
  );
  const [serviceEditedManually, setServiceEditedManually] = useState(false);
  const [currentKmInput, setCurrentKmInput] = useState("");
  const [customIntervalKm, setCustomIntervalKm] = useState("10000");
  const [customIntervalMonths, setCustomIntervalMonths] = useState("6");
  const [serviceDate, setServiceDate] = useState(
    () => new Date().toISOString().split("T")[0]
  );

  const [isSubmitting, startSubmitTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);

  // Estados da Leitura Inteligente de Foto da OS com IA
  const [isParsingAi, setIsParsingAi] = useState(false);
  const [aiPreviewUrl, setAiPreviewUrl] = useState<string | null>(null);
  const [aiSuccessNote, setAiSuccessNote] = useState<string | null>(null);
  const [aiErrorNote, setAiErrorNote] = useState<string | null>(null);
  const aiFileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedPreset = useMemo(
    () =>
      INTERVAL_PRESETS.find((p) => p.id === selectedPresetId) ||
      INTERVAL_PRESETS[1],
    [selectedPresetId]
  );

  const effectiveIntervalKm = selectedPreset.isCustom
    ? Math.max(0, parseInt(customIntervalKm.replace(/\D/g, ""), 10) || 0)
    : selectedPreset.km;

  const effectiveIntervalMonths = selectedPreset.isCustom
    ? Math.max(1, parseInt(customIntervalMonths.replace(/\D/g, ""), 10) || 1)
    : selectedPreset.months;

  const parsedCurrentKm = useMemo(() => {
    const clean = currentKmInput.replace(/\D/g, "");
    return clean ? parseInt(clean, 10) : null;
  }, [currentKmInput]);

  const previewNextReviewKm =
    parsedCurrentKm !== null && effectiveIntervalKm > 0
      ? parsedCurrentKm + effectiveIntervalKm
      : null;

  const previewReminderDate = useMemo(
    () => addMonthsIso(serviceDate, effectiveIntervalMonths),
    [serviceDate, effectiveIntervalMonths]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const resetForm = () => {
    if (aiPreviewUrl) {
      URL.revokeObjectURL(aiPreviewUrl);
    }
    setClientName("");
    setClientWhatsapp("");
    setVehicleModel("");
    setVehiclePlate("");
    setSelectedPresetId("oleo_sintetico");
    setServicePerformed("Troca de Óleo Sintético / Revisão");
    setServiceEditedManually(false);
    setCurrentKmInput("");
    setCustomIntervalKm("10000");
    setCustomIntervalMonths("6");
    setServiceDate(new Date().toISOString().split("T")[0]);
    setFormError(null);
    setIsParsingAi(false);
    setAiPreviewUrl(null);
    setAiSuccessNote(null);
    setAiErrorNote(null);
    if (aiFileInputRef.current) {
      aiFileInputRef.current.value = "";
    }
  };

  /**
   * Envia a foto da OS (selecionada, arrastada ou colada via Ctrl+V) para /api/parse-os
   * e preenche automaticamente todos os campos do formulário.
   */
  const handleParseOsImage = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setAiErrorNote("Selecione ou cole uma imagem válida (JPG, PNG ou WEBP).");
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setAiErrorNote("A imagem deve ter no máximo 10MB.");
        return;
      }

      setAiErrorNote(null);
      setAiSuccessNote(null);
      setFormError(null);

      setAiPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });

      setIsParsingAi(true);
      try {
        const fd = new FormData();
        fd.append("file", file);

        const res = await fetch("/api/parse-os", {
          method: "POST",
          body: fd,
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setAiErrorNote(
            data?.error || "Não foi possível ler a foto da Ordem de Serviço."
          );
          return;
        }

        if (data.client_name) setClientName(String(data.client_name));
        if (data.client_whatsapp) {
          setClientWhatsapp(formatWhatsAppMask(String(data.client_whatsapp)));
        }
        if (data.vehicle_model) setVehicleModel(String(data.vehicle_model));
        if (data.vehicle_plate) {
          setVehiclePlate(
            String(data.vehicle_plate)
              .toUpperCase()
              .replace(/[^A-Z0-9-]/g, "")
          );
        }
        if (data.service_performed) {
          setServicePerformed(String(data.service_performed));
          setServiceEditedManually(true);
        }
        if (
          data.current_km !== null &&
          data.current_km !== undefined &&
          !Number.isNaN(Number(data.current_km))
        ) {
          setCurrentKmInput(String(Math.round(Number(data.current_km))));
        }

        // Seleciona o preset de intervalo correspondente (ou Personalizado) para recalcular na hora
        const sugKm = Number(data.suggested_interval_km) || 10000;
        const sugMonths = Number(data.suggested_interval_months) || 5;
        const serviceLower = String(data.service_performed || "").toLowerCase();

        if (sugKm === 5000 && sugMonths === 5) {
          setSelectedPresetId("oleo_mineral");
        } else if (sugKm === 50000 && sugMonths === 36) {
          setSelectedPresetId("correia_dentada");
        } else if (sugKm === 10000 && sugMonths === 5) {
          setSelectedPresetId(
            serviceLower.includes("alinhamento")
              ? "alinhamento"
              : "oleo_sintetico"
          );
        } else {
          setSelectedPresetId("personalizado");
          setCustomIntervalKm(String(sugKm));
          setCustomIntervalMonths(String(sugMonths));
        }

        setAiSuccessNote(
          "OS lida com sucesso pela IA! Confira os campos abaixo e o cálculo da próxima revisão antes de salvar."
        );
      } catch (err) {
        console.error("[ServiceOrdersClient] Erro ao ler OS com IA:", err);
        setAiErrorNote(
          "Falha de conexão ao ler a imagem com IA. Tente novamente."
        );
      } finally {
        setIsParsingAi(false);
        if (aiFileInputRef.current) {
          aiFileInputRef.current.value = "";
        }
      }
    },
    []
  );

  // Suporte nativo a colar imagem (Ctrl+V) enquanto o modal "+ Registrar OS" estiver aberto
  useEffect(() => {
    if (!isModalOpen) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            e.preventDefault();
            void handleParseOsImage(pastedFile);
            break;
          }
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [isModalOpen, handleParseOsImage]);

  const handlePresetChange = (presetId: string) => {
    setSelectedPresetId(presetId);
    const preset = INTERVAL_PRESETS.find((p) => p.id === presetId);
    if (preset && !preset.isCustom && !serviceEditedManually) {
      setServicePerformed(preset.defaultService);
    }
  };

  const handleRegisterOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (parsedCurrentKm === null) {
      setFormError("Informe o KM atual do veículo.");
      return;
    }

    if (effectiveIntervalKm < 500) {
      setFormError("Informe um intervalo de KM válido (mínimo 500 km).");
      return;
    }

    startSubmitTransition(async () => {
      const res = await createServiceOrderAction({
        client_name: clientName.trim(),
        client_whatsapp: clientWhatsapp.trim(),
        vehicle_model: vehicleModel.trim(),
        vehicle_plate: vehiclePlate.trim().toUpperCase(),
        service_performed: servicePerformed.trim(),
        current_km: parsedCurrentKm,
        interval_km: effectiveIntervalKm,
        interval_months: effectiveIntervalMonths,
        service_date: serviceDate,
      });

      if (!res.success || !res.data) {
        setFormError(res.error || "Não foi possível registrar a OS.");
        return;
      }

      setOrders((prev) => [res.data!, ...prev]);
      setIsModalOpen(false);
      resetForm();
      showToast(
        `OS registrada! Próxima revisão prevista em ${formatKm(
          res.data.next_review_km
        )} (${formatDateBR(res.data.reminder_date)}).`
      );
    });
  };

  // Disparo 1-clique: Pedir Avaliação Google
  const handleSendGoogleReview = async (order: ServiceOrder) => {
    const waDigits = formatBrazilianWaDigits(order.client_whatsapp);
    const firstName = order.client_name.trim().split(/\s+/)[0] || order.client_name;
    const reviewLinkLine = googleReviewUrl
      ? `\n\n⭐ Se puder nos ajudar avaliando seu atendimento no Google, leva menos de 1 minuto:\n${googleReviewUrl}`
      : `\n\n⭐ Se puder nos deixar uma avaliação no Google sobre o nosso atendimento, agradecemos muito!`;

    const msg = `Olá, ${firstName}! Tudo bem? Aqui é da *${tenantName}*.\n\nObrigado por confiar o seu *${order.vehicle_model}* (placa *${order.vehicle_plate}*) aos nossos cuidados para *${order.service_performed}*! Esperamos que esteja rodando 100%.${reviewLinkLine}\n\nConte sempre conosco! 🚗🔧`;

    const waUrl = waDigits
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;

    window.open(waUrl, "_blank", "noopener,noreferrer");

    if (!order.google_review_sent) {
      const key = `${order.id}:google`;
      setUpdatingKey(key);
      // Atualização otimista imediata
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, google_review_sent: true } : o
        )
      );
      const res = await markServiceOrderFlagAction({
        id: order.id,
        flag: "google_review_sent",
        value: true,
      });
      setUpdatingKey(null);
      if (!res.success) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === order.id ? { ...o, google_review_sent: false } : o
          )
        );
      } else {
        showToast(`Pedido de avaliação marcado como enviado para ${firstName}.`);
      }
    }
  };

  // Disparo 1-clique: Avisar Próxima Revisão
  const handleSendReviewReminder = async (order: ServiceOrder) => {
    const waDigits = formatBrazilianWaDigits(order.client_whatsapp);
    const firstName = order.client_name.trim().split(/\s+/)[0] || order.client_name;

    const msg = `Olá, ${firstName}! Aqui é da *${tenantName}* 🔧🚗\n\nPassando para lembrar da revisão preventiva do seu *${order.vehicle_model}* (placa *${order.vehicle_plate}*).\n\n📌 Último serviço: *${order.service_performed}* em ${formatDateBR(
      order.service_date
    )} com *${formatKm(order.current_km)}*.\n🎯 Meta da próxima revisão: *${formatKm(
      order.next_review_km
    )}* (ou a partir de *${formatDateBR(
      order.reminder_date
    )}*).\n\nQuer que a gente reserve um horário na oficina para deixar seu carro 100% seguro?`;

    const waUrl = waDigits
      ? `https://wa.me/${waDigits}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;

    window.open(waUrl, "_blank", "noopener,noreferrer");

    if (!order.review_reminder_sent) {
      const key = `${order.id}:reminder`;
      setUpdatingKey(key);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, review_reminder_sent: true } : o
        )
      );
      const res = await markServiceOrderFlagAction({
        id: order.id,
        flag: "review_reminder_sent",
        value: true,
      });
      setUpdatingKey(null);
      if (!res.success) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === order.id ? { ...o, review_reminder_sent: false } : o
          )
        );
      } else {
        showToast(`Lembrete de revisão marcado como enviado para ${firstName}.`);
      }
    }
  };

  const handleDeleteOrder = async (order: ServiceOrder) => {
    const confirmed = window.confirm(
      `Excluir a OS de ${order.client_name} (${order.vehicle_model} - ${order.vehicle_plate})?`
    );
    if (!confirmed) return;

    const res = await deleteServiceOrderAction(order.id);
    if (res.success) {
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      showToast("OS removida do histórico.");
    }
  };

  // Métricas e ordenação da fila
  const enrichedOrders = useMemo(() => {
    return orders.map((order) => {
      const daysUntil = getDaysUntil(order.reminder_date);
      const isOverdue = daysUntil < 0;
      const isDueSoon = daysUntil >= 0 && daysUntil <= 15;
      const isPriority = isOverdue || isDueSoon;
      return { ...order, daysUntil, isOverdue, isDueSoon, isPriority };
    });
  }, [orders]);

  const urgentCount = useMemo(
    () =>
      enrichedOrders.filter((o) => o.isPriority && !o.review_reminder_sent)
        .length,
    [enrichedOrders]
  );

  const googleSentCount = useMemo(
    () => orders.filter((o) => o.google_review_sent).length,
    [orders]
  );

  const reminderSentCount = useMemo(
    () => orders.filter((o) => o.review_reminder_sent).length,
    [orders]
  );

  const displayedOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    let list = enrichedOrders.filter((o) => {
      if (!q) return true;
      return (
        o.client_name.toLowerCase().includes(q) ||
        o.vehicle_model.toLowerCase().includes(q) ||
        o.vehicle_plate.toLowerCase().includes(q) ||
        o.service_performed.toLowerCase().includes(q) ||
        o.client_whatsapp.toLowerCase().includes(q)
      );
    });

    if (activeTab === "urgent") {
      list = list.filter((o) => o.isPriority);
    } else if (activeTab === "pending_google") {
      list = list.filter((o) => !o.google_review_sent);
    }

    if (activeTab === "history") {
      return [...list].sort((a, b) =>
        b.service_date.localeCompare(a.service_date)
      );
    }

    // Fila de Lembretes & Pós-Venda: vencidas e próximas (<=15d) sempre no topo
    return [...list].sort((a, b) => {
      const aUrgent = a.isPriority && !a.review_reminder_sent ? 0 : a.isPriority ? 1 : 2;
      const bUrgent = b.isPriority && !b.review_reminder_sent ? 0 : b.isPriority ? 1 : 2;
      if (aUrgent !== bUrgent) return aUrgent - bUrgent;
      return a.daysUntil - b.daysUntil;
    });
  }, [enrichedOrders, searchTerm, activeTab]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-bold text-blue-700">
            <Wrench className="h-3.5 w-3.5" />
            <span>Pós-Venda Automotivo • Custo Zero de API</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Histórico de OS &amp; Lembrete de Revisão
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Registre serviços com cálculo automático da próxima revisão por KM/data e dispare mensagens pelo WhatsApp em 1 clique.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            resetForm();
            setIsModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-5 py-3 text-xs sm:text-sm font-extrabold text-white shadow-md shadow-blue-600/20 transition active:scale-95 cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>+ Registrar OS</span>
        </button>
      </div>

      {/* Aviso se a tabela ainda não foi migrada no Supabase */}
      {tableMissingError && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              Migração pendente no Supabase (`service_orders`)
            </p>
            <p>
              Execute o arquivo{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">
                supabase/migrations/20261202004500_create_service_orders.sql
              </code>{" "}
              no SQL Editor do seu projeto Supabase para ativar o salvamento das Ordens de Serviço.
            </p>
          </div>
        </div>
      )}

      {/* Toast */}
      {toastMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 shadow-xs">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Cards de KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
            <BellRing className="h-3.5 w-3.5 text-amber-600" />
            Próximas / Vencidas (15d)
          </span>
          <p className="text-2xl font-black text-amber-950">{urgentCount}</p>
          <p className="text-[11px] text-amber-700">Prontas para avisar</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <ClipboardList className="h-3.5 w-3.5 text-blue-600" />
            Total de OSs
          </span>
          <p className="text-2xl font-black text-slate-900">{orders.length}</p>
          <p className="text-[11px] text-slate-500">Histórico da oficina</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Star className="h-3.5 w-3.5 text-amber-500" />
            Avaliações Pedidas
          </span>
          <p className="text-2xl font-black text-slate-900">{googleSentCount}</p>
          <p className="text-[11px] text-slate-500">Disparos Google feitos</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Lembretes Enviados
          </span>
          <p className="text-2xl font-black text-slate-900">
            {reminderSentCount}
          </p>
          <p className="text-[11px] text-slate-500">Clientes reativados</p>
        </div>
      </div>

      {/* Seção: Lembretes & Pós-Venda (Fila de Disparos em 1 Clique) */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <BellRing className="h-4 w-4 text-blue-600" />
              <span>Lembretes &amp; Pós-Venda — Fila de Disparos em 1 Clique</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              OSs com revisão vencida ou nos próximos 15 dias ficam destacadas no topo.
            </p>
          </div>

          {/* Busca */}
          <div className="relative w-full lg:w-72">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar cliente, placa ou veículo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {/* Abas de Filtro */}
        <div className="px-4 sm:px-5 pt-3 border-b border-slate-100 flex items-center gap-2 overflow-x-auto">
          {[
            { id: "queue", label: `Fila Prioritária (${orders.length})` },
            {
              id: "urgent",
              label: `Próximas / Vencidas 15d (${
                enrichedOrders.filter((o) => o.isPriority).length
              })`,
            },
            {
              id: "pending_google",
              label: `Pendentes Google (${
                orders.filter((o) => !o.google_review_sent).length
              })`,
            },
            { id: "history", label: "Mais Recentes" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap transition cursor-pointer ${
                activeTab === tab.id
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Lista de OSs */}
        {displayedOrders.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <CarFront className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">
                Nenhuma Ordem de Serviço encontrada
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Clique em <strong>+ Registrar OS</strong> para cadastrar o primeiro serviço e gerar lembretes automáticos.
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {displayedOrders.map((order) => {
              const isOverdue = order.isOverdue;
              const isDueSoon = order.isDueSoon;
              const rowHighlightClass =
                isOverdue && !order.review_reminder_sent
                  ? "bg-rose-50/60"
                  : isDueSoon && !order.review_reminder_sent
                  ? "bg-amber-50/55"
                  : "bg-white hover:bg-slate-50/70";

              return (
                <div
                  key={order.id}
                  className={`p-4 sm:p-5 transition ${rowHighlightClass}`}
                >
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    {/* Dados do Cliente, Veículo e Serviço */}
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Badge de Urgência */}
                        {isOverdue ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-800">
                            <AlertTriangle className="h-3 w-3 text-rose-600" />
                            <span>
                              Vencida há {Math.abs(order.daysUntil)}{" "}
                              {Math.abs(order.daysUntil) === 1 ? "dia" : "dias"}
                            </span>
                          </span>
                        ) : isDueSoon ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                            <Clock className="h-3 w-3 text-amber-700" />
                            <span>
                              {order.daysUntil === 0
                                ? "Vence hoje"
                                : `Próxima em ${order.daysUntil} ${
                                    order.daysUntil === 1 ? "dia" : "dias"
                                  }`}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                            <Calendar className="h-3 w-3 text-slate-500" />
                            <span>Em dia ({order.daysUntil}d)</span>
                          </span>
                        )}

                        <span className="text-sm font-extrabold text-slate-900">
                          {order.client_name}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          {order.client_whatsapp}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white tracking-wider">
                          {order.vehicle_plate}
                        </span>
                        <span className="font-bold text-slate-800">
                          {order.vehicle_model}
                        </span>
                        <span className="text-slate-400">•</span>
                        <span className="font-semibold text-blue-700">
                          {order.service_performed}
                        </span>
                      </div>

                      {/* Linha de KM e Datas */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          OS: <strong>{formatDateBR(order.service_date)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Gauge className="h-3.5 w-3.5 text-slate-400" />
                          KM na OS: <strong>{formatKm(order.current_km)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 text-blue-800">
                          <Gauge className="h-3.5 w-3.5 text-blue-600" />
                          Próxima Revisão:{" "}
                          <strong>{formatKm(order.next_review_km)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 text-amber-800">
                          <BellRing className="h-3.5 w-3.5 text-amber-600" />
                          Lembrete:{" "}
                          <strong>{formatDateBR(order.reminder_date)}</strong>
                        </span>
                      </div>
                    </div>

                    {/* Botões de Disparo em 1 Clique (WhatsApp) */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/* a) Pedir Avaliação Google */}
                      <button
                        type="button"
                        onClick={() => handleSendGoogleReview(order)}
                        disabled={updatingKey === `${order.id}:google`}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition cursor-pointer ${
                          order.google_review_sent
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                            : "bg-amber-500 hover:bg-amber-400 border-amber-500 text-slate-950 shadow-xs"
                        }`}
                        title="Abrir WhatsApp pedindo avaliação no Google"
                      >
                        {order.google_review_sent ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <WhatsAppIconSvg className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {order.google_review_sent
                            ? "Avaliação Pedida ✓"
                            : "Pedir Avaliação Google"}
                        </span>
                      </button>

                      {/* b) Avisar Próxima Revisão */}
                      <button
                        type="button"
                        onClick={() => handleSendReviewReminder(order)}
                        disabled={updatingKey === `${order.id}:reminder`}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition cursor-pointer ${
                          order.review_reminder_sent
                            ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                            : "bg-[#25D366] hover:bg-[#1ebe5d] border-[#25D366] text-white shadow-xs"
                        }`}
                        title="Abrir WhatsApp avisando sobre a próxima revisão"
                      >
                        {order.review_reminder_sent ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <WhatsAppIconSvg className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {order.review_reminder_sent
                            ? "Lembrete Enviado ✓"
                            : "Avisar Próxima Revisão"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteOrder(order)}
                        className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                        title="Excluir OS"
                        aria-label="Excluir OS"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: + Registrar OS */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                  <Wrench className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Registrar Ordem de Serviço (OS)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Cálculo automático do próximo KM e data de lembrete
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                disabled={isSubmitting}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterOrder} className="space-y-4">
              {/* Leitura Inteligente de Foto da OS com IA (Upload, Arrastar ou Ctrl+V) */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedFile = e.dataTransfer.files?.[0];
                  if (droppedFile) void handleParseOsImage(droppedFile);
                }}
                className="rounded-2xl border-2 border-dashed border-blue-300 bg-gradient-to-br from-blue-50/80 via-white to-indigo-50/60 p-4 space-y-2.5 transition hover:border-blue-400"
              >
                <input
                  ref={aiFileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleParseOsImage(f);
                  }}
                  disabled={isParsingAi || isSubmitting}
                  className="hidden"
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                      {isParsingAi ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900">
                        Ler Foto da OS com IA
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {isParsingAi
                          ? "Lendo Ordem de Serviço..."
                          : "Selecione uma foto, arraste aqui ou pressione Ctrl+V para preencher os campos automaticamente."}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => aiFileInputRef.current?.click()}
                    disabled={isParsingAi || isSubmitting}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-bold text-white shadow-xs disabled:opacity-50 transition cursor-pointer shrink-0"
                  >
                    {isParsingAi ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Lendo Ordem de Serviço...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="h-3.5 w-3.5" />
                        <span>Enviar / Tirar Foto</span>
                      </>
                    )}
                  </button>
                </div>

                {aiPreviewUrl && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={aiPreviewUrl}
                      alt="Prévia da foto da OS"
                      className="h-12 w-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      {isParsingAi ? (
                        <p className="text-xs font-bold text-blue-700 animate-pulse">
                          Lendo Ordem de Serviço... Extraindo cliente, placa, KM e serviços.
                        </p>
                      ) : aiSuccessNote ? (
                        <p className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>{aiSuccessNote}</span>
                        </p>
                      ) : aiErrorNote ? (
                        <p className="text-[11px] font-semibold text-rose-700">
                          {aiErrorNote}
                        </p>
                      ) : null}
                    </div>
                  </div>
                )}

                {!aiPreviewUrl && aiErrorNote && (
                  <p className="text-[11px] font-semibold text-rose-700">
                    {aiErrorNote}
                  </p>
                )}
              </div>

              {/* Cliente + WhatsApp */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Nome do Cliente *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder="Ex: Carlos Eduardo"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    <User className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    WhatsApp *
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      inputMode="numeric"
                      required
                      placeholder="(61) 99999-9999"
                      value={clientWhatsapp}
                      onChange={(e) =>
                        setClientWhatsapp(formatWhatsAppMask(e.target.value))
                      }
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    <Phone className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                  </div>
                </div>
              </div>

              {/* Veículo + Placa */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Veículo *
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      placeholder="Ex: Honda Civic 2.0 2021"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    <CarFront className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Placa *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={8}
                    placeholder="ABC-1D23"
                    value={vehiclePlate}
                    onChange={(e) =>
                      setVehiclePlate(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "")
                      )
                    }
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs font-bold uppercase text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Seletor de Intervalo Padrão */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Intervalo de Revisão Padrão *
                </label>
                <select
                  value={selectedPresetId}
                  onChange={(e) => handlePresetChange(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                >
                  {INTERVAL_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Inputs Extras quando Personalizado */}
              {selectedPreset.isCustom && (
                <div className="grid grid-cols-2 gap-3.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-blue-900">
                      Intervalo em KM *
                    </label>
                    <input
                      type="number"
                      min={500}
                      step={500}
                      required
                      value={customIntervalKm}
                      onChange={(e) => setCustomIntervalKm(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-bold text-blue-900">
                      Intervalo em Meses *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      required
                      value={customIntervalMonths}
                      onChange={(e) => setCustomIntervalMonths(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Serviço Realizado */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Serviço Realizado *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Troca de óleo 5W30 sintético + filtro de óleo e ar"
                  value={servicePerformed}
                  onChange={(e) => {
                    setServiceEditedManually(true);
                    setServicePerformed(e.target.value);
                  }}
                  disabled={isSubmitting}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              {/* KM Atual + Data da OS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    KM Atual do Veículo *
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      required
                      placeholder="Ex: 85000"
                      value={currentKmInput}
                      onChange={(e) => setCurrentKmInput(e.target.value)}
                      disabled={isSubmitting}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-9 text-xs font-bold text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                    <Gauge className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Data da OS *
                  </label>
                  <input
                    type="date"
                    required
                    value={serviceDate}
                    onChange={(e) => setServiceDate(e.target.value)}
                    disabled={isSubmitting}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Cálculo Automático em Tempo Real */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4 space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                  <BellRing className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Cálculo Automático da Próxima Revisão</span>
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white border border-emerald-200/80 p-3">
                    <span className="block text-[10px] font-bold uppercase text-slate-500">
                      Próximo KM (next_review_km)
                    </span>
                    <span className="mt-0.5 block text-base font-black text-slate-900">
                      {previewNextReviewKm !== null
                        ? formatKm(previewNextReviewKm)
                        : "Digite o KM atual"}
                    </span>
                  </div>
                  <div className="rounded-xl bg-white border border-emerald-200/80 p-3">
                    <span className="block text-[10px] font-bold uppercase text-slate-500">
                      Data do Lembrete (+{effectiveIntervalMonths}m)
                    </span>
                    <span className="mt-0.5 block text-base font-black text-emerald-800">
                      {formatDateBR(previewReminderDate)}
                    </span>
                  </div>
                </div>
              </div>

              {formError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmitting}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-5 py-2.5 text-xs font-extrabold text-white shadow-md disabled:opacity-50 transition cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Salvando OS...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Salvar OS e Agendar Lembrete</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState, useEffect, useMemo, useTransition } from "react";
import {
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  Check,
  User,
  Users,
} from "lucide-react";
import {
  getAvailableSlotsAction,
  createAppointmentAction,
} from "@/services/appointment.actions";
import { recordAnalyticsEvent } from "@/actions/analytics";
import type {
  Service,
  AvailableSlot,
  Appointment,
  TenantProfessional,
} from "@/types";
import type { NicheThemeConfig } from "@/config/tenant-themes";
import { NICHE_THEMES } from "@/config/tenant-themes";

interface BookingWidgetCardProps {
  tenantId: string;
  tenantName: string;
  services: Service[];
  professionals?: TenantProfessional[];
  businessPhone?: string | null;
  theme?: NicheThemeConfig;
  preselectedServiceId?: string | null;
  preselectedProfessionalId?: string | null;
  preselectionTrigger?: number;
  onSuccessOpenModal?: (appointment: Appointment) => void;
}

type BookingStepKey = "service" | "professional" | "datetime" | "details";

function formatLocalDateISO(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildQuickDays(count = 7): Array<{
  iso: string;
  topLabel: string;
  dateLabel: string;
}> {
  const today = new Date();
  const weekdayFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
  const days: Array<{ iso: string; topLabel: string; dateLabel: string }> = [];

  for (let i = 0; i < count; i++) {
    const d = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() + i
    );
    const iso = formatLocalDateISO(d);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    let topLabel = weekdayFmt.format(d).replace(".", "");
    topLabel = topLabel.charAt(0).toUpperCase() + topLabel.slice(1);
    if (i === 0) topLabel = "Hoje";
    else if (i === 1) topLabel = "Amanhã";

    days.push({ iso, topLabel, dateLabel: `${dd}/${mm}` });
  }

  return days;
}

export function BookingWidgetCard({
  tenantId,
  tenantName,
  services,
  professionals = [],
  businessPhone,
  theme,
  preselectedServiceId = null,
  preselectedProfessionalId = null,
  preselectionTrigger = 0,
  onSuccessOpenModal,
}: BookingWidgetCardProps) {
  const currentTheme = theme || NICHE_THEMES.retail_default;
  const isDark = Boolean(currentTheme.isDark);

  const activeProfessionals = useMemo(
    () => (professionals || []).filter((p) => p.is_active !== false),
    [professionals]
  );

  const showProfessionalStep = activeProfessionals.length > 0;

  const steps: Array<{ key: BookingStepKey; number: number; label: string }> =
    useMemo(() => {
      if (showProfessionalStep) {
        return [
          { key: "service", number: 1, label: "1. Serviço" },
          { key: "professional", number: 2, label: "2. Profissional" },
          { key: "datetime", number: 3, label: "3. Data & Hora" },
          { key: "details", number: 4, label: "4. Seus Dados" },
        ];
      }
      return [
        { key: "service", number: 1, label: "1. Serviço" },
        { key: "datetime", number: 2, label: "2. Data & Hora" },
        { key: "details", number: 3, label: "3. Seus Dados" },
      ];
    }, [showProfessionalStep]);

  const totalSteps = steps.length;
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const currentStep = steps[currentStepIndex] || steps[0];

  // Form states
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    preselectedServiceId || (services.length > 0 ? services[0].id : "")
  );
  const [hasExplicitServiceChoice, setHasExplicitServiceChoice] =
    useState<boolean>(Boolean(preselectedServiceId));
  const [selectedProfessionalId, setSelectedProfessionalId] = useState<
    string | null
  >(preselectedProfessionalId || null);

  const quickDays = useMemo(() => buildQuickDays(7), []);
  const todayStr = quickDays[0]?.iso || formatLocalDateISO(new Date());

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [selectedTime, setSelectedTime] = useState<string>("");

  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [customerEmail, setCustomerEmail] = useState<string>("");
  const [notes, setNotes] = useState<string>("");

  // Slots
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState<boolean>(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  // Submission
  const [isPending, startTransition] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedAppointment, setConfirmedAppointment] =
    useState<Appointment | null>(null);

  const selectedService =
    services.find((s) => s.id === selectedServiceId) || null;
  const selectedProfessional =
    activeProfessionals.find((p) => p.id === selectedProfessionalId) || null;

  // Mantém índice válido caso o número de passos mude
  useEffect(() => {
    if (currentStepIndex >= steps.length) {
      setCurrentStepIndex(0);
    }
  }, [currentStepIndex, steps.length]);

  // Mantém seleção de serviço válida caso a lista mude
  useEffect(() => {
    if (
      services.length > 0 &&
      selectedServiceId &&
      !services.some((s) => s.id === selectedServiceId)
    ) {
      setSelectedServiceId(services[0].id);
    }
  }, [services, selectedServiceId]);

  // Integração direta com "Nossa Equipe" ("Agendar com este profissional") ou seleção externa
  useEffect(() => {
    if (!preselectionTrigger) return;

    setConfirmedAppointment(null);
    setSubmitError(null);

    if (preselectedServiceId) {
      setSelectedServiceId(preselectedServiceId);
      setHasExplicitServiceChoice(true);
    }

    if (preselectedProfessionalId) {
      setSelectedProfessionalId(preselectedProfessionalId);
      setSelectedTime("");

      // Se o cliente já havia escolhido um serviço antes, vai direto para Data & Hora;
      // caso contrário, abre em 1. Serviço com o profissional já pré-selecionado.
      if (hasExplicitServiceChoice || Boolean(preselectedServiceId)) {
        const dtIdx = steps.findIndex((s) => s.key === "datetime");
        setCurrentStepIndex(dtIdx >= 0 ? dtIdx : 0);
      } else {
        setCurrentStepIndex(0);
      }
    } else if (preselectedServiceId) {
      setCurrentStepIndex(showProfessionalStep ? 1 : 1);
    } else {
      setCurrentStepIndex(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectionTrigger, preselectedProfessionalId, preselectedServiceId]);

  // Load available slots filtered by selected professional + service + date
  useEffect(() => {
    if (!selectedService || !selectedDate) return;

    let isMounted = true;
    setIsLoadingSlots(true);
    setSlotsError(null);

    getAvailableSlotsAction({
      tenantId,
      date: selectedDate,
      totalDuration: selectedService.duration_minutes || 30,
      professionalId: showProfessionalStep ? selectedProfessionalId : null,
    })
      .then((res) => {
        if (!isMounted) return;
        if (res.error) {
          setSlotsError(res.error);
          setSlots([]);
        } else if (res.data) {
          setSlots(res.data);
          const stillValid = res.data.some(
            (s) => s.time === selectedTime && s.available
          );
          if (!stillValid) {
            const firstAvail = res.data.find((s) => s.available);
            setSelectedTime(firstAvail ? firstAvail.time : "");
          }
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setSlotsError("Erro ao consultar horários disponíveis.");
      })
      .finally(() => {
        if (isMounted) setIsLoadingSlots(false);
      });

    return () => {
      isMounted = false;
    };
  }, [
    selectedDate,
    selectedService,
    selectedProfessionalId,
    showProfessionalStep,
    tenantId,
  ]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val);
  };

  const formatBrDate = (iso: string) => {
    const parts = iso.split("-");
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return iso;
  };

  const handleNext = () => {
    setSubmitError(null);
    if (currentStep.key === "service") {
      if (!selectedServiceId) {
        setSubmitError("Selecione um serviço para continuar.");
        return;
      }
      setHasExplicitServiceChoice(true);
      setCurrentStepIndex((idx) => Math.min(idx + 1, totalSteps - 1));
    } else if (currentStep.key === "professional") {
      setCurrentStepIndex((idx) => Math.min(idx + 1, totalSteps - 1));
    } else if (currentStep.key === "datetime") {
      if (!selectedDate || !selectedTime) {
        setSubmitError("Selecione a data e o horário desejado.");
        return;
      }
      setCurrentStepIndex((idx) => Math.min(idx + 1, totalSteps - 1));
    }
  };

  const handleBack = () => {
    setSubmitError(null);
    setCurrentStepIndex((idx) => Math.max(idx - 1, 0));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService || !selectedDate || !selectedTime) {
      setSubmitError("Preencha todos os passos do agendamento.");
      return;
    }

    if (!customerName.trim()) {
      setSubmitError("Por favor, informe seu nome completo.");
      return;
    }

    if (!customerPhone.trim() || customerPhone.replace(/\D/g, "").length < 10) {
      setSubmitError("Informe um número de WhatsApp válido com DDD.");
      return;
    }

    setSubmitError(null);

    startTransition(async () => {
      const res = await createAppointmentAction({
        tenantId,
        serviceId: selectedService.id,
        serviceName: selectedService?.name ?? "",
        professionalId: showProfessionalStep ? selectedProfessionalId : null,
        price: selectedService.price ? Number(selectedService.price) : 0,
        durationMinutes: selectedService.duration_minutes || 30,
        date: selectedDate,
        time: selectedTime,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      if (res.error) {
        setSubmitError(res.error);
      } else if (res.data) {
        const isMobile =
          typeof navigator !== "undefined" &&
          /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
        recordAnalyticsEvent(
          tenantId,
          "booking_completed",
          isMobile ? "mobile" : "desktop"
        );
        setConfirmedAppointment(res.data);
        if (onSuccessOpenModal) {
          onSuccessOpenModal(res.data);
        }
      }
    });
  };

  const canContinue =
    currentStep.key === "service"
      ? Boolean(selectedServiceId)
      : currentStep.key === "datetime"
      ? Boolean(selectedDate && selectedTime)
      : true;

  const professionalSummaryLabel = selectedProfessional
    ? selectedProfessional.name
    : "Qualquer Profissional (Primeiro disponível)";

  const confirmationWhatsAppHref = useMemo(() => {
    if (!businessPhone || !confirmedAppointment) return null;
    const digits = businessPhone.replace(/\D/g, "");
    const cleanPhone = digits.startsWith("55") ? digits : `55${digits}`;
    const lines = [
      `Olá! Gostaria de confirmar meu agendamento em *${tenantName}*:`,
      `• Serviço: ${confirmedAppointment.service_name}`,
      ...(showProfessionalStep
        ? [`• Profissional: ${professionalSummaryLabel}`]
        : []),
      `• Data e Hora: ${formatBrDate(selectedDate)} às ${selectedTime}`,
      `• Cliente: ${customerName} (${customerPhone})`,
      ...(notes.trim() ? [`• Observações: ${notes.trim()}`] : []),
    ];
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
      lines.join("\n")
    )}`;
  }, [
    businessPhone,
    confirmedAppointment,
    tenantName,
    showProfessionalStep,
    professionalSummaryLabel,
    selectedDate,
    selectedTime,
    customerName,
    customerPhone,
    notes,
  ]);

  return (
    <div
      className={`relative z-10 font-sans not-italic ${currentTheme.roundedClass} border ${
        isDark
          ? "border-slate-700/80 bg-slate-900/90"
          : `${currentTheme.borderClass} ${currentTheme.bgCard}`
      } p-6 sm:p-7 shadow-lg space-y-5 flex flex-col justify-between h-full`}
    >
      {/* Header do Widget */}
      <div>
        <div
          className={`flex items-center justify-between gap-2 border-b ${
            isDark ? "border-slate-700/70" : currentTheme.borderClass
          } pb-4`}
        >
          <div className="space-y-0.5">
            <h3
              className={`font-sans not-italic text-base font-bold flex items-center gap-2 ${
                isDark ? "text-white" : currentTheme.textPrimary
              }`}
            >
              <CalendarIcon
                className={`h-4 w-4 ${
                  isDark ? "text-amber-400" : "text-teal-600"
                }`}
              />
              <span>Faça seu Agendamento</span>
            </h3>
            <p
              className={`font-sans not-italic text-xs ${
                isDark ? "text-slate-300" : currentTheme.textMuted
              }`}
            >
              Reserve seu horário em {totalSteps} etapas simples.
            </p>
          </div>

          <span
            className={`font-sans not-italic text-xs font-semibold px-3 py-1 rounded-full shrink-0 ${
              isDark
                ? "bg-amber-500/15 text-amber-300 border border-amber-400/30"
                : `${currentTheme.badgeBg} ${currentTheme.badgeText}`
            }`}
          >
            Passo {currentStep.number} de {totalSteps}
          </span>
        </div>

        {/* Barra de Abas (3 ou 4 Passos) */}
        <div
          className={`grid gap-2 pt-4 ${
            showProfessionalStep
              ? "grid-cols-2 sm:grid-cols-4"
              : "grid-cols-3"
          }`}
        >
          {steps.map((item, idx) => {
            const isCompleted = currentStepIndex > idx;
            const isCurrent = currentStepIndex === idx;
            const isClickable = idx < currentStepIndex;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  if (isClickable) {
                    setSubmitError(null);
                    setCurrentStepIndex(idx);
                  }
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-full text-xs transition text-center ${
                  isDark
                    ? isCurrent
                      ? "bg-amber-500 text-slate-950 font-semibold shadow-sm cursor-default"
                      : isCompleted
                      ? "bg-slate-800 text-white border border-amber-400/50 hover:bg-slate-700 font-semibold cursor-pointer"
                      : "bg-slate-800 text-slate-300 border border-slate-700 font-medium cursor-not-allowed"
                    : isCurrent
                    ? "bg-slate-900 text-white font-semibold shadow-sm cursor-default"
                    : isCompleted
                    ? "bg-slate-100 text-slate-800 border border-slate-300 hover:bg-slate-200 font-semibold cursor-pointer"
                    : "bg-slate-100 text-slate-500 border border-slate-200 font-medium cursor-not-allowed"
                }`}
              >
                {isCompleted && (
                  <Check
                    className={`h-3.5 w-3.5 stroke-[3] shrink-0 ${
                      isDark ? "text-amber-400" : "text-emerald-600"
                    }`}
                  />
                )}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Conteúdo dos Passos */}
      {confirmedAppointment ? (
        /* Sucesso */
        <div className="text-center space-y-4 py-4">
          <div
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
              isDark
                ? "bg-emerald-500/15 text-emerald-400 ring-4 ring-emerald-500/10"
                : "bg-emerald-50 text-emerald-600 ring-4 ring-emerald-50"
            }`}
          >
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div className="space-y-1">
            <h4
              className={`font-bold text-base ${
                isDark ? "text-white" : "text-slate-900"
              }`}
            >
              Agendamento Confirmado!
            </h4>
            <p
              className={`text-xs ${
                isDark ? "text-slate-300" : "text-slate-600"
              }`}
            >
              {confirmedAppointment.service_name}
              {showProfessionalStep && selectedProfessional
                ? ` • ${selectedProfessional.name}`
                : ""}{" "}
              • {formatBrDate(selectedDate)} às {selectedTime}
            </p>
          </div>
          {confirmationWhatsAppHref && (
            <a
              href={confirmationWhatsAppHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-lg font-semibold text-white bg-[#25D366] hover:bg-[#1EBE5D] transition-all text-xs shadow-xs"
            >
              <span>Confirmar no WhatsApp</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              setConfirmedAppointment(null);
              setCurrentStepIndex(0);
            }}
            className={`w-full rounded-lg border py-2.5 text-xs font-semibold transition cursor-pointer ${
              isDark
                ? "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            Realizar Novo Agendamento
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 flex-1 flex flex-col justify-between"
        >
          {submitError && (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
                isDark
                  ? "border-red-500/40 bg-red-500/15 text-red-200"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              <AlertCircle
                className={`h-4 w-4 shrink-0 mt-0.5 ${
                  isDark ? "text-red-400" : "text-red-600"
                }`}
              />
              <span>{submitError}</span>
            </div>
          )}

          {/* STEP: 1. Serviço */}
          {currentStep.key === "service" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  className={`font-sans not-italic text-xs font-semibold uppercase tracking-wider ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  1. Escolha o Serviço
                </p>
                {showProfessionalStep && selectedProfessional && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isDark
                        ? "bg-amber-500/15 text-amber-300 border border-amber-400/30"
                        : "bg-teal-50 text-teal-800 border border-teal-200"
                    }`}
                  >
                    <User className="h-3 w-3" />
                    <span>Profissional: {selectedProfessional.name}</span>
                  </span>
                )}
              </div>

              <div className="space-y-2.5 max-h-72 overflow-y-auto p-1">
                {services.map((service) => {
                  const isSelected = selectedServiceId === service.id;
                  const hasPrice =
                    service.price !== null && Number(service.price) > 0;
                  const cardStateClasses = isDark
                    ? isSelected
                      ? "bg-amber-500/20 border-2 border-amber-400 ring-2 ring-amber-400/50 text-white shadow-lg shadow-amber-500/10"
                      : "bg-slate-800/80 border border-slate-600/70 hover:bg-slate-700/80 hover:border-amber-400/50 text-white"
                    : isSelected
                    ? "bg-amber-50 border-2 border-amber-500 ring-2 ring-amber-400/40 text-slate-900 shadow-sm"
                    : "bg-white border border-slate-200 hover:bg-slate-50 hover:border-amber-400/60 text-slate-900";

                  return (
                    <button
                      key={service.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedServiceId(service.id);
                        setHasExplicitServiceChoice(true);
                        setSubmitError(null);
                      }}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl p-3.5 text-left transition cursor-pointer select-none ${cardStateClasses}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          aria-hidden="true"
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition ${
                            isSelected
                              ? "bg-amber-400 text-slate-950 border-2 border-amber-300"
                              : isDark
                              ? "border border-slate-500 bg-slate-900/60 text-transparent"
                              : "border border-slate-300 bg-white text-transparent"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>

                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={`font-sans not-italic text-sm font-semibold leading-snug ${
                                isDark
                                  ? isSelected
                                    ? "text-amber-200"
                                    : "text-white"
                                  : "text-slate-900"
                              }`}
                            >
                              {service?.name ?? ""}
                            </p>
                            {isSelected && (
                              <span className="inline-flex items-center rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950">
                                Selecionado
                              </span>
                            )}
                          </div>
                          {service?.duration_minutes &&
                          Number(service.duration_minutes) > 0 ? (
                            <p
                              className={`font-sans not-italic text-xs flex items-center gap-1 ${
                                isDark ? "text-slate-300" : "text-slate-600"
                              }`}
                            >
                              <Clock className="h-3 w-3 shrink-0" />
                              <span>{service.duration_minutes} min</span>
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {hasPrice ? (
                          <span
                            className={`inline-flex items-center font-sans not-italic text-xs font-semibold px-2.5 py-1 rounded-md border ${
                              isDark
                                ? "bg-amber-500/20 text-amber-300 border-amber-400/40"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {formatCurrency(Number(service.price))}
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center font-sans not-italic text-xs font-semibold px-2.5 py-1 rounded-md border ${
                              isDark
                                ? "bg-amber-500/20 text-amber-300 border-amber-400/40"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            Sob Consulta
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP: 2. Profissional (apenas quando há equipe cadastrada) */}
          {currentStep.key === "professional" && showProfessionalStep && (
            <div className="space-y-3">
              <p
                className={`font-sans not-italic text-xs font-semibold uppercase tracking-wider ${
                  isDark ? "text-slate-300" : "text-slate-700"
                }`}
              >
                2. Escolha o Profissional
              </p>

              <div className="space-y-2.5 max-h-72 overflow-y-auto p-1">
                {/* Opção Qualquer Profissional */}
                {(() => {
                  const isSelected = selectedProfessionalId === null;
                  const cardStateClasses = isDark
                    ? isSelected
                      ? "bg-amber-500/20 border-2 border-amber-400 ring-2 ring-amber-400/50 text-white shadow-lg shadow-amber-500/10"
                      : "bg-slate-800/80 border border-slate-600/70 hover:bg-slate-700/80 hover:border-amber-400/50 text-white"
                    : isSelected
                    ? "bg-amber-50 border-2 border-amber-500 ring-2 ring-amber-400/40 text-slate-900 shadow-sm"
                    : "bg-white border border-slate-200 hover:bg-slate-50 hover:border-amber-400/60 text-slate-900";

                  return (
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedProfessionalId(null);
                        setSelectedTime("");
                        setSubmitError(null);
                      }}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl p-3.5 text-left transition cursor-pointer select-none ${cardStateClasses}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                            isDark
                              ? "bg-slate-700 text-amber-300"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          <Users className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-semibold ${
                              isDark
                                ? isSelected
                                  ? "text-amber-200"
                                  : "text-white"
                                : "text-slate-900"
                            }`}
                          >
                            Qualquer Profissional
                          </p>
                          <p
                            className={`text-xs ${
                              isDark ? "text-slate-300" : "text-slate-500"
                            }`}
                          >
                            Primeiro disponível no horário escolhido
                          </p>
                        </div>
                      </div>
                      <span
                        aria-hidden="true"
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition ${
                          isSelected
                            ? "bg-amber-400 text-slate-950 border-2 border-amber-300"
                            : isDark
                            ? "border border-slate-500 bg-slate-900/60 text-transparent"
                            : "border border-slate-300 bg-white text-transparent"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    </button>
                  );
                })()}

                {/* Profissionais da Equipe */}
                {activeProfessionals.map((prof) => {
                  const isSelected = selectedProfessionalId === prof.id;
                  const role = prof.role_title || prof.specialty || "Profissional";
                  const initials = prof.name
                    .split(" ")
                    .map((n) => n[0])
                    .slice(0, 2)
                    .join("")
                    .toUpperCase();

                  const cardStateClasses = isDark
                    ? isSelected
                      ? "bg-amber-500/20 border-2 border-amber-400 ring-2 ring-amber-400/50 text-white shadow-lg shadow-amber-500/10"
                      : "bg-slate-800/80 border border-slate-600/70 hover:bg-slate-700/80 hover:border-amber-400/50 text-white"
                    : isSelected
                    ? "bg-amber-50 border-2 border-amber-500 ring-2 ring-amber-400/40 text-slate-900 shadow-sm"
                    : "bg-white border border-slate-200 hover:bg-slate-50 hover:border-amber-400/60 text-slate-900";

                  return (
                    <button
                      key={prof.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedProfessionalId(prof.id);
                        setSelectedTime("");
                        setSubmitError(null);
                      }}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl p-3.5 text-left transition cursor-pointer select-none ${cardStateClasses}`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`h-10 w-10 shrink-0 rounded-full overflow-hidden flex items-center justify-center font-bold text-xs ${
                            isDark
                              ? "bg-slate-700 text-white border border-slate-600"
                              : "bg-slate-100 text-slate-800 border border-slate-200"
                          }`}
                        >
                          {prof.avatar_url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={prof.avatar_url}
                              alt={prof.name}
                              loading="lazy"
                              className="h-full w-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <span>{initials || <User className="h-4 w-4" />}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={`text-sm font-semibold truncate ${
                                isDark
                                  ? isSelected
                                    ? "text-amber-200"
                                    : "text-white"
                                  : "text-slate-900"
                              }`}
                            >
                              {prof.name}
                            </p>
                            {isSelected && (
                              <span className="inline-flex items-center rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950">
                                Selecionado
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-xs truncate ${
                              isDark ? "text-slate-300" : "text-slate-500"
                            }`}
                          >
                            {role}
                          </p>
                        </div>
                      </div>

                      <span
                        aria-hidden="true"
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition ${
                          isSelected
                            ? "bg-amber-400 text-slate-950 border-2 border-amber-300"
                            : isDark
                            ? "border border-slate-500 bg-slate-900/60 text-transparent"
                            : "border border-slate-300 bg-white text-transparent"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP: Data & Hora */}
          {currentStep.key === "datetime" && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="booking-date-input"
                  className={`block text-xs font-semibold uppercase tracking-wider ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  {currentStep.number}. Selecione a Data e Horário
                </label>
                <input
                  id="booking-date-input"
                  type="date"
                  min={todayStr}
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    setSelectedTime("");
                  }}
                  className={`text-xs rounded-lg border px-2.5 py-1.5 font-medium focus:outline-none ${
                    isDark
                      ? "border-slate-600 bg-slate-800 text-white"
                      : "border-slate-300 bg-white text-slate-900"
                  }`}
                />
              </div>

              {/* Seletor Horizontal de Dias (Hoje, Amanhã, etc.) */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {quickDays.map((day) => {
                  const isDaySelected = selectedDate === day.iso;
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => {
                        setSelectedDate(day.iso);
                        setSelectedTime("");
                        setSubmitError(null);
                      }}
                      className={`flex flex-col items-center justify-center min-w-[74px] rounded-xl px-3 py-2 text-xs font-semibold border transition shrink-0 cursor-pointer ${
                        isDaySelected
                          ? isDark
                            ? "bg-amber-500 text-slate-950 border-amber-400 shadow-sm"
                            : "bg-slate-900 text-white border-slate-900 shadow-sm"
                          : isDark
                          ? "bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-700"
                          : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                      }`}
                    >
                      <span className="text-[11px] font-bold">
                        {day.topLabel}
                      </span>
                      <span
                        className={`text-[10px] ${
                          isDaySelected
                            ? isDark
                              ? "text-slate-900/80"
                              : "text-slate-200"
                            : isDark
                            ? "text-slate-400"
                            : "text-slate-500"
                        }`}
                      >
                        {day.dateLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {slotsError && (
                <p className="text-xs text-red-400">{slotsError}</p>
              )}

              {isLoadingSlots ? (
                <div
                  className={`flex items-center justify-center py-6 text-xs gap-2 ${
                    isDark ? "text-slate-300" : "text-slate-500"
                  }`}
                >
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Consultando horários disponíveis...</span>
                </div>
              ) : slots.length === 0 ? (
                <p
                  className={`text-center py-6 text-xs ${
                    isDark ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  Nenhum horário disponível nesta data.
                </p>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-52 overflow-y-auto pr-1">
                  {slots.map((slot) => {
                    const isSelected = selectedTime === slot.time;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => {
                          setSelectedTime(slot.time);
                          setSubmitError(null);
                        }}
                        className={`rounded-lg py-2 px-2 text-xs font-semibold transition text-center ${
                          !slot.available
                            ? isDark
                              ? "bg-slate-800/40 text-slate-600 cursor-not-allowed line-through border border-slate-800"
                              : "bg-slate-100 text-slate-300 cursor-not-allowed line-through"
                            : isSelected
                            ? isDark
                              ? "bg-amber-500 text-slate-950 border border-amber-400 shadow-sm cursor-pointer"
                              : "bg-slate-900 text-white border border-slate-900 shadow-sm cursor-pointer"
                            : isDark
                            ? "border border-slate-600/80 bg-slate-800 text-slate-100 hover:bg-slate-700 cursor-pointer"
                            : "border border-slate-200 bg-white text-slate-800 hover:border-slate-400 cursor-pointer"
                        }`}
                      >
                        {slot.time}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* STEP: Seus Dados */}
          {currentStep.key === "details" && (
            <div className="space-y-3">
              <p
                className={`block text-xs font-semibold uppercase tracking-wider ${
                  isDark ? "text-slate-300" : "text-slate-700"
                }`}
              >
                {currentStep.number}. Seus Dados de Contato
              </p>

              {/* Resumo do Agendamento */}
              <div
                className={`rounded-xl border p-3 text-xs space-y-1 ${
                  isDark
                    ? "border-slate-700 bg-slate-800/70 text-slate-200"
                    : "border-slate-200 bg-slate-50 text-slate-700"
                }`}
              >
                <p>
                  <strong>Serviço:</strong> {selectedService?.name}
                </p>
                {showProfessionalStep && (
                  <p>
                    <strong>Profissional:</strong> {professionalSummaryLabel}
                  </p>
                )}
                <p>
                  <strong>Data e Hora:</strong> {formatBrDate(selectedDate)} às{" "}
                  {selectedTime}
                </p>
              </div>

              <div>
                <input
                  type="text"
                  required
                  placeholder="Nome Completo *"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={`w-full rounded-lg border p-2.5 text-sm focus:outline-none ${
                    isDark
                      ? "border-slate-600 bg-slate-800 text-white placeholder:text-slate-400 focus:border-amber-400"
                      : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-slate-900"
                  }`}
                />
              </div>

              <div>
                <input
                  type="tel"
                  required
                  placeholder="WhatsApp / Telefone *"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className={`w-full rounded-lg border p-2.5 text-sm focus:outline-none ${
                    isDark
                      ? "border-slate-600 bg-slate-800 text-white placeholder:text-slate-400 focus:border-amber-400"
                      : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-slate-900"
                  }`}
                />
              </div>

              <div>
                <input
                  type="email"
                  placeholder="E-mail (opcional)"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className={`w-full rounded-lg border p-2.5 text-sm focus:outline-none ${
                    isDark
                      ? "border-slate-600 bg-slate-800 text-white placeholder:text-slate-400 focus:border-amber-400"
                      : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-slate-900"
                  }`}
                />
              </div>

              <div>
                <textarea
                  rows={2}
                  placeholder="Observações (opcional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className={`w-full rounded-lg border p-2.5 text-sm focus:outline-none ${
                    isDark
                      ? "border-slate-600 bg-slate-800 text-white placeholder:text-slate-400 focus:border-amber-400"
                      : "border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:border-slate-900"
                  }`}
                />
              </div>
            </div>
          )}

          {/* Botões de Navegação do Widget */}
          <div
            className={`flex items-center gap-2.5 pt-3 border-t ${
              isDark ? "border-slate-700/70" : "border-slate-200"
            }`}
          >
            {currentStepIndex > 0 && (
              <button
                type="button"
                onClick={handleBack}
                className={`rounded-lg border px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                  isDark
                    ? "border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Voltar
              </button>
            )}

            {currentStep.key !== "details" ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={!canContinue}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isDark
                    ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
                    : "bg-slate-900 hover:bg-slate-800 text-white"
                }`}
              >
                <span>Continuar</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={isPending}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  isDark
                    ? "bg-amber-500 hover:bg-amber-400 text-slate-950"
                    : "bg-slate-900 hover:bg-slate-800 text-white"
                }`}
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Concluindo...</span>
                  </>
                ) : (
                  <>
                    <span>Concluir Agendamento</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}

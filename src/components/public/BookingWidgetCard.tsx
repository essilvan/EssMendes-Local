"use client";

import React, { useState, useEffect, useTransition } from "react";
import {
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  Check,
} from "lucide-react";
import {
  getAvailableSlotsAction,
  createAppointmentAction,
} from "@/services/appointment.actions";
import { recordAnalyticsEvent } from "@/actions/analytics";
import type { Service, AvailableSlot, Appointment } from "@/types";
import type { NicheThemeConfig } from "@/config/tenant-themes";
import { NICHE_THEMES } from "@/config/tenant-themes";

interface BookingWidgetCardProps {
  tenantId: string;
  tenantName: string;
  services: Service[];
  businessPhone?: string | null;
  theme?: NicheThemeConfig;
  onSuccessOpenModal?: (appointment: Appointment) => void;
}

export function BookingWidgetCard({
  tenantId,
  tenantName,
  services,
  businessPhone,
  theme,
  onSuccessOpenModal,
}: BookingWidgetCardProps) {
  const currentTheme = theme || NICHE_THEMES.retail_default;
  const isDark = Boolean(currentTheme.isDark);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Form states
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    services.length > 0 ? services[0].id : ""
  );

  const getTodayStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const [selectedDate, setSelectedDate] = useState<string>(getTodayStr());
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

  // Mantém seleção válida caso a lista de serviços mude
  useEffect(() => {
    if (
      services.length > 0 &&
      selectedServiceId &&
      !services.some((s) => s.id === selectedServiceId)
    ) {
      setSelectedServiceId(services[0].id);
    }
  }, [services, selectedServiceId]);

  // Load available slots
  useEffect(() => {
    if (!selectedService || !selectedDate) return;

    let isMounted = true;
    setIsLoadingSlots(true);
    setSlotsError(null);

    getAvailableSlotsAction({
      tenantId,
      date: selectedDate,
      totalDuration: selectedService.duration_minutes || 30,
      professionalId: null,
    })
      .then((res) => {
        if (!isMounted) return;
        if (res.error) {
          setSlotsError(res.error);
          setSlots([]);
        } else if (res.data) {
          setSlots(res.data);
          const firstAvail = res.data.find((s) => s.available);
          if (firstAvail && !selectedTime) {
            setSelectedTime(firstAvail.time);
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
  }, [selectedDate, selectedService, tenantId, selectedTime]);

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val);
  };

  const handleNext = () => {
    setSubmitError(null);
    if (currentStep === 1) {
      if (!selectedServiceId) {
        setSubmitError("Selecione um serviço para continuar.");
        return;
      }
      setCurrentStep(2);
    } else if (currentStep === 2) {
      if (!selectedDate || !selectedTime) {
        setSubmitError("Selecione a data e o horário desejado.");
        return;
      }
      setCurrentStep(3);
    }
  };

  const handleBack = () => {
    setSubmitError(null);
    if (currentStep === 3) setCurrentStep(2);
    else if (currentStep === 2) setCurrentStep(1);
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
        professionalId: null,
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
    currentStep === 1
      ? Boolean(selectedServiceId)
      : currentStep === 2
      ? Boolean(selectedDate && selectedTime)
      : true;

  return (
    <div
      className={`relative z-10 font-sans not-italic ${currentTheme.roundedClass} border ${
        isDark ? "border-slate-700/80 bg-slate-900/90" : `${currentTheme.borderClass} ${currentTheme.bgCard}`
      } p-6 sm:p-7 shadow-lg space-y-5 flex flex-col justify-between h-full`}
    >
      {/* Header do Widget */}
      <div>
        <div
          className={`flex items-center justify-between border-b ${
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
                className={`h-4 w-4 ${isDark ? "text-amber-400" : "text-teal-600"}`}
              />
              <span>Faça seu Agendamento</span>
            </h3>
            <p
              className={`font-sans not-italic text-xs ${
                isDark ? "text-slate-300" : currentTheme.textMuted
              }`}
            >
              Reserve seu horário em 3 etapas simples.
            </p>
          </div>

          <span
            className={`font-sans not-italic text-xs font-semibold px-3 py-1 rounded-full ${
              isDark
                ? "bg-amber-500/15 text-amber-300 border border-amber-400/30"
                : `${currentTheme.badgeBg} ${currentTheme.badgeText}`
            }`}
          >
            Passo {currentStep} de 3
          </span>
        </div>

        {/* 3 Progress Steps Bar */}
        <div className="grid grid-cols-3 gap-2 pt-4">
          {[
            { step: 1, label: "1. Serviço" },
            { step: 2, label: "2. Data & Hora" },
            { step: 3, label: "3. Seus Dados" },
          ].map((item) => {
            const isCompleted = currentStep > item.step;
            const isCurrent = currentStep === item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => {
                  if (item.step < currentStep) {
                    setSubmitError(null);
                    setCurrentStep(item.step as 1 | 2 | 3);
                  }
                }}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-full text-xs transition text-center ${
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
                    className={`h-3.5 w-3.5 stroke-[3] ${
                      isDark ? "text-amber-400" : "text-emerald-600"
                    }`}
                  />
                )}
                <span>{item.label}</span>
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
              {confirmedAppointment.service_name} • {selectedDate} às{" "}
              {selectedTime}
            </p>
          </div>
          {businessPhone && (
            <a
              href={`https://wa.me/55${businessPhone.replace(
                /\D/g,
                ""
              )}?text=${encodeURIComponent(
                `Olá! Gostaria de confirmar meu agendamento de ${confirmedAppointment.service_name} para ${selectedDate} às ${selectedTime}. Cliente: ${customerName} (${customerPhone})`
              )}`}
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
              setCurrentStep(1);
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

          {/* STEP 1: Seleção de Serviço */}
          {currentStep === 1 && (
            <div className="space-y-3">
              <p
                className={`font-sans not-italic text-xs font-semibold uppercase tracking-wider ${
                  isDark ? "text-slate-300" : "text-slate-700"
                }`}
              >
                1. Escolha o Serviço
              </p>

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

          {/* STEP 2: Seleção de Data e Hora */}
          {currentStep === 2 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="booking-date-input"
                  className={`block text-xs font-semibold uppercase tracking-wider ${
                    isDark ? "text-slate-300" : "text-slate-700"
                  }`}
                >
                  2. Selecione a Data e Horário
                </label>
                <input
                  id="booking-date-input"
                  type="date"
                  min={getTodayStr()}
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

          {/* STEP 3: Dados de Contato */}
          {currentStep === 3 && (
            <div className="space-y-3">
              <p
                className={`block text-xs font-semibold uppercase tracking-wider ${
                  isDark ? "text-slate-300" : "text-slate-700"
                }`}
              >
                3. Seus Dados de Contato
              </p>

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
                  placeholder="WhatsApp / Telefone com DDD *"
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
            {currentStep > 1 && (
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

            {currentStep < 3 ? (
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
                    <span>Confirmando...</span>
                  </>
                ) : (
                  <>
                    <span>Confirmar Agendamento</span>
                    <Check className="h-4 w-4 stroke-[3]" />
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

"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  CarFront,
  ClipboardList,
  Search,
  Loader2,
  Calendar,
  Gauge,
  BellRing,
  AlertCircle,
  ShieldCheck,
  RotateCcw,
  Wrench,
} from "lucide-react";
import { sanitizePhoneNumber } from "@/utils/phone";
import { trackStoreEvent } from "@/utils/track-store-event";
import type { PublicVehicleHistoryItem } from "@/app/api/vehicle-history/route";

interface VehicleHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  tenantName: string;
  phoneWhatsapp?: string | null;
}

/**
 * Máscara automática para placa brasileira (ABC-1234 ou Mercosul ABC-1D23)
 */
function formatPlateMask(raw: string): string {
  const clean = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 7);
  if (clean.length <= 3) return clean;
  return `${clean.slice(0, 3)}-${clean.slice(3)}`;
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

export function VehicleHistoryModal({
  isOpen,
  onClose,
  storeId,
  tenantName,
  phoneWhatsapp,
}: VehicleHistoryModalProps) {
  const [plate, setPlate] = useState("");
  const [phoneLast4, setPhoneLast4] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [records, setRecords] = useState<PublicVehicleHistoryItem[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  const handleReset = () => {
    setHasSearched(false);
    setRecords([]);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const normalizedPlate = plate.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const cleanLast4 = phoneLast4.replace(/\D/g, "");

    if (normalizedPlate.length < 7) {
      setErrorMsg("Digite a placa completa do veículo (7 caracteres).");
      return;
    }

    if (cleanLast4.length !== 4) {
      setErrorMsg("Digite exatamente os 4 últimos dígitos do seu WhatsApp.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/vehicle-history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_id: storeId,
          plate: normalizedPlate,
          phone_last4: cleanLast4,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setErrorMsg(
          data?.error || "Não foi possível consultar o histórico no momento."
        );
        return;
      }

      setRecords(Array.isArray(data.records) ? data.records : []);
      setHasSearched(true);
    } catch (err) {
      console.error("[VehicleHistoryModal] Erro:", err);
      setErrorMsg("Falha de conexão ao consultar o histórico. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const latestRecord = records[0] || null;
  const cleanWaPhone = phoneWhatsapp ? sanitizePhoneNumber(phoneWhatsapp) : "";
  const waDigits = cleanWaPhone
    ? cleanWaPhone.startsWith("55")
      ? cleanWaPhone
      : `55${cleanWaPhone}`
    : "";

  const scheduleWaMessage = latestRecord
    ? `Olá, equipe da *${tenantName}*! Consultei o histórico do meu *${latestRecord.vehicle_model}* (placa *${latestRecord.vehicle_plate}*) pelo site e gostaria de agendar a próxima revisão.`
    : `Olá, equipe da *${tenantName}*! Gostaria de agendar uma revisão para o meu veículo${
        plate ? ` (placa *${plate}*)` : ""
      }.`;

  const scheduleWaUrl = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(scheduleWaMessage)}`
    : `https://wa.me/?text=${encodeURIComponent(scheduleWaMessage)}`;

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-5 text-slate-900 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 border border-blue-200 text-blue-700">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                Histórico de Revisões do Meu Veículo
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{tenantName}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            aria-label="Fechar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Formulário de Consulta */}
        {!hasSearched ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Consulte as manutenções realizadas na nossa oficina, quilometragem registrada e a previsão da próxima revisão do seu carro.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="vh-plate"
                  className="block text-xs font-bold text-slate-700"
                >
                  Placa do Veículo *
                </label>
                <input
                  id="vh-plate"
                  type="text"
                  required
                  maxLength={8}
                  placeholder="ABC-1D23"
                  value={plate}
                  onChange={(e) => {
                    setPlate(formatPlateMask(e.target.value));
                    setErrorMsg(null);
                  }}
                  disabled={isLoading}
                  autoFocus
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2.5 font-mono text-sm font-extrabold uppercase tracking-wider text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vh-phone-last4"
                  className="block text-xs font-bold text-slate-700"
                >
                  4 últimos dígitos do WhatsApp *
                </label>
                <input
                  id="vh-phone-last4"
                  type="tel"
                  inputMode="numeric"
                  required
                  maxLength={4}
                  placeholder="Ex: 5292"
                  value={phoneLast4}
                  onChange={(e) => {
                    setPhoneLast4(e.target.value.replace(/\D/g, "").slice(0, 4));
                    setErrorMsg(null);
                  }}
                  disabled={isLoading}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 py-2.5 font-mono text-sm font-extrabold tracking-widest text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2.5 text-[11px] text-slate-600">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Consulta protegida (LGPD): exibimos apenas os dados técnicos de manutenção do veículo mediante validação dos 4 últimos dígitos do WhatsApp cadastrado.
              </span>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-5 py-3 text-sm font-extrabold text-white shadow-md shadow-blue-600/20 disabled:opacity-50 transition cursor-pointer"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Consultando Histórico...</span>
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  <span>Ver Histórico</span>
                </>
              )}
            </button>
          </form>
        ) : (
          /* Resultado / Timeline de Manutenções */
          <div className="space-y-5">
            {records.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-200/70 text-slate-500">
                  <CarFront className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-slate-900">
                    Nenhuma revisão encontrada para esta placa
                  </p>
                  <p className="text-xs text-slate-500">
                    Verifique se a placa <strong>{plate}</strong> e os 4 últimos dígitos do WhatsApp (<strong>{phoneLast4}</strong>) conferem com o cadastro feito na oficina.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Tentar outra placa</span>
                </button>
              </div>
            ) : (
              <>
                {/* Banner do Veículo no Topo */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                      <CarFront className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black text-slate-900">
                        {latestRecord?.vehicle_model}
                      </p>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white tracking-wider">
                          {latestRecord?.vehicle_plate}
                        </span>
                        <span className="text-[11px] font-semibold text-blue-800">
                          {records.length}{" "}
                          {records.length === 1
                            ? "manutenção registrada"
                            : "manutenções registradas"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-50 transition cursor-pointer shrink-0"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Nova</span>
                  </button>
                </div>

                {/* Timeline Vertical das Manutenções */}
                <div className="relative pl-6 space-y-4 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                  {records.map((item, idx) => {
                    const daysUntil = getDaysUntil(item.reminder_date);
                    const isOverdue = daysUntil < 0;
                    const isDueSoon = daysUntil >= 0 && daysUntil <= 15;

                    return (
                      <div
                        key={item.id}
                        className="relative rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5"
                      >
                        {/* Ponto da Timeline */}
                        <span
                          className={`absolute -left-[22px] top-4 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white ${
                            idx === 0 ? "bg-blue-600" : "bg-slate-400"
                          }`}
                        />

                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                            <Wrench className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                            <span>{item.service_performed}</span>
                          </h4>
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 shrink-0">
                            <Calendar className="h-3 w-3 text-slate-500" />
                            <span>{formatDateBR(item.service_date)}</span>
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
                            <span className="block text-[10px] font-bold uppercase text-slate-500">
                              KM Registrado
                            </span>
                            <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-extrabold text-slate-900">
                              <Gauge className="h-3.5 w-3.5 text-slate-500" />
                              <span>{formatKm(item.current_km)}</span>
                            </span>
                          </div>

                          <div
                            className={`rounded-xl border px-3 py-2 ${
                              idx === 0 && isOverdue
                                ? "bg-rose-50 border-rose-200"
                                : idx === 0 && isDueSoon
                                ? "bg-amber-50 border-amber-200"
                                : "bg-emerald-50/70 border-emerald-200"
                            }`}
                          >
                            <span className="block text-[10px] font-bold uppercase text-slate-600">
                              Próxima Revisão
                            </span>
                            <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-extrabold text-slate-900">
                              <BellRing className="h-3.5 w-3.5 text-emerald-600" />
                              <span>{formatKm(item.next_review_km)}</span>
                            </span>
                            <span className="block text-[10px] font-semibold text-slate-600">
                              ou em {formatDateBR(item.reminder_date)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* Rodapé do Modal: Agendar Próxima Revisão no WhatsApp */}
            <div className="pt-3 border-t border-slate-100">
              <a
                href={scheduleWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackStoreEvent(
                    storeId,
                    "whatsapp_click",
                    "Agendar Revisão (Histórico Veículo)"
                  )
                }
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] px-5 py-3 text-xs sm:text-sm font-extrabold text-white shadow-md shadow-[#25D366]/25 transition active:scale-[0.98]"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 448 512"
                  className="h-4 w-4 shrink-0 fill-current"
                  aria-hidden="true"
                >
                  <path d="M380.9 97.1C339 55.1 283.2 32 223.9 32c-122.4 0-222 99.6-222 222 0 39.1 10.2 77.3 29.6 111L0 480l117.7-30.9c32.4 17.7 68.9 27 106.1 27h.1c122.3 0 224.1-99.6 224.1-222 0-59.3-25.2-115-67.1-157zm-157 341.6c-33.2 0-65.7-8.9-94-25.7l-6.7-4-69.8 18.3L72 359.2l-4.4-7c-18.5-29.4-28.2-63.3-28.2-98.2 0-101.7 82.8-184.5 184.6-184.5 49.3 0 95.6 19.2 130.4 54.1 34.8 34.9 56.2 81.2 56.1 130.5 0 101.8-84.9 184.6-186.6 184.6zm101.2-138.2c-5.5-2.8-32.8-16.2-37.9-18-5.1-1.9-8.8-2.8-12.5 2.8-3.7 5.6-14.3 18-17.6 21.8-3.2 3.7-6.5 4.2-12 1.4-32.6-16.3-54-29.1-75.5-66-5.7-9.8 5.7-9.1 16.3-30.3 1.8-3.7 .9-6.9-.5-9.7-1.4-2.8-12.5-30.1-17.1-41.2-4.5-10.8-9.1-9.3-12.5-9.5-3.2-.2-6.9-.2-10.6-.2-3.7 0-9.7 1.4-14.8 6.9-5.1 5.6-19.4 19-19.4 46.3 0 27.3 19.9 53.7 22.6 57.4 2.8 3.7 39.1 59.7 94.8 83.8 35.2 15.2 49 16.5 66.6 13.9 10.7-1.6 32.8-13.4 37.4-26.4 4.6-13 4.6-24.1 3.2-26.4-1.3-2.5-5-3.9-10.5-6.6z" />
                </svg>
                <span>Agendar Próxima Revisão no WhatsApp</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

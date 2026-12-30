"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Sparkles,
  X,
} from "lucide-react";

const WHATSAPP_TARGET_NUMBER = "5561999685292";

interface PlanContractButtonProps {
  planName: string;
  monthlyPrice: number;
  isRecommended?: boolean;
}

export function PlanContractButton({
  planName,
  monthlyPrice,
  isRecommended = false,
}: PlanContractButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [location, setLocation] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);

  const selectedPlanLabel = `Plano ${planName} (R$ ${monthlyPrice}/mês)`;

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleOpen = () => {
    setErrorMessage(null);
    setWhatsappUrl(null);
    setIsOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedOwner = ownerName.trim();
    const trimmedBusiness = businessName.trim();
    const trimmedLocation = location.trim();
    const trimmedWhatsapp = whatsapp.trim();
    const trimmedEmail = email.trim();

    if (
      !trimmedOwner ||
      !trimmedBusiness ||
      !trimmedLocation ||
      !trimmedWhatsapp ||
      !trimmedEmail
    ) {
      setErrorMessage(
        "Por favor, preencha todos os 5 campos obrigatórios para contratar pelo WhatsApp."
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage("Por favor, informe um endereço de e-mail válido.");
      return;
    }

    const mensagem = [
      `Olá! Quero contratar o *${selectedPlanLabel}* do EssMendes Local para a minha empresa:`,
      "",
      `👤 Proprietário: ${trimmedOwner}`,
      `🏢 Estabelecimento: ${trimmedBusiness}`,
      `📍 Local: ${trimmedLocation}`,
      `📱 WhatsApp: ${trimmedWhatsapp}`,
      `📧 E-mail: ${trimmedEmail}`,
    ].join("\n");

    const url = `https://wa.me/${WHATSAPP_TARGET_NUMBER}?text=${encodeURIComponent(
      mensagem
    )}`;

    setWhatsappUrl(url);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className={`flex items-center justify-center gap-2 w-full text-center rounded-xl py-3.5 px-4 text-sm font-bold shadow-md active:scale-[0.99] transition cursor-pointer ${
          isRecommended
            ? "bg-[#1A73E8] hover:bg-[#1557B0] text-white"
            : "bg-[#0F172A] hover:bg-slate-800 text-white"
        }`}
      >
        <span>
          Escolher {planName} (R$ {monthlyPrice}/mês)
        </span>
        <ArrowRight className="h-4 w-4" />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`contract-modal-title-${planName}`}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsOpen(false);
            }
          }}
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl space-y-5 my-auto text-left">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Fechar modal"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="space-y-2 pr-8">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-bold text-[#1A73E8]">
                <Sparkles className="h-3.5 w-3.5 text-[#FBBC04]" />
                <span>
                  Plano selecionado: {planName} (R$ {monthlyPrice}/mês)
                </span>
              </div>
              <h3
                id={`contract-modal-title-${planName}`}
                className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight"
              >
                Preencha seus dados para contratar
              </h3>
              <p className="text-xs sm:text-sm text-slate-500">
                Enviaremos tudo pronto para o WhatsApp da EssMendes Tecnologia — sem precisar criar senha agora.
              </p>
            </div>

            {errorMessage && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {whatsappUrl && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 space-y-2.5">
                <div className="flex items-start gap-2 text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <p className="text-xs font-semibold leading-relaxed">
                    Redirecionando para o WhatsApp da EssMendes Tecnologia... Se não abriu automaticamente, clique abaixo:
                  </p>
                </div>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Abrir WhatsApp da EssMendes Tecnologia</span>
                  <ExternalLink className="h-3.5 w-3.5 opacity-80" />
                </a>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={`ownerName-${planName}`}
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Nome do Proprietário *
                  </label>
                  <input
                    id={`ownerName-${planName}`}
                    name="ownerName"
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Ex: Carlos Silva"
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-[#1A73E8] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`businessName-${planName}`}
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    Nome do Estabelecimento *
                  </label>
                  <input
                    id={`businessName-${planName}`}
                    name="businessName"
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Ex: Auto Mecânica Silva"
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-[#1A73E8] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={`location-${planName}`}
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                >
                  Cidade / Bairro (Local) *
                </label>
                <input
                  id={`location-${planName}`}
                  name="location"
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Ex: Taguatinga - DF"
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-[#1A73E8] focus:outline-none"
                />
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={`whatsapp-${planName}`}
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    WhatsApp com DDD *
                  </label>
                  <input
                    id={`whatsapp-${planName}`}
                    name="whatsapp"
                    type="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="Ex: (61) 99999-9999"
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-[#1A73E8] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`email-${planName}`}
                    className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
                  >
                    E-mail para acesso *
                  </label>
                  <input
                    id={`email-${planName}`}
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Ex: seuemail@empresa.com.br"
                    className="w-full rounded-xl border border-slate-300 p-2.5 text-sm text-slate-900 focus:border-[#1A73E8] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="flex items-center justify-center gap-2 w-full rounded-xl bg-[#1A73E8] hover:bg-[#1557B0] active:scale-[0.99] py-3.5 px-4 text-sm font-bold text-white shadow-md transition cursor-pointer mt-2"
              >
                <span>Enviar e Contratar pelo WhatsApp</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

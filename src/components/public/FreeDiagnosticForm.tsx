"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  MessageCircle,
  Sparkles,
} from "lucide-react";

const WHATSAPP_TARGET_NUMBER = "5561999685292";

export function FreeDiagnosticForm() {
  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [location, setLocation] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);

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
        "Por favor, preencha todos os 5 campos obrigatórios para solicitar seu diagnóstico gratuito."
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage("Por favor, informe um endereço de e-mail válido.");
      return;
    }

    const mensagem = [
      "Olá! Gostaria de solicitar um Diagnóstico Grátis no Google para a minha empresa:",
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
    <div className="mx-auto max-w-2xl space-y-8">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-lg space-y-6"
      >
        <div className="space-y-2 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3.5 py-1 text-xs font-bold text-teal-800 border border-teal-200">
            <Sparkles className="h-3.5 w-3.5 text-teal-600" />
            <span>Diagnóstico Gratuito via WhatsApp</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            Descubra como sua empresa aparece no Google
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Preencha os dados abaixo para falar direto com a equipe da EssMendes Tecnologia no WhatsApp — sem precisar criar conta ou senha.
          </p>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {whatsappUrl && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 space-y-3">
            <div className="flex items-start gap-2.5 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-sm font-bold">
                  Redirecionando para o WhatsApp da EssMendes Tecnologia...
                </p>
                <p className="text-xs text-emerald-800/90">
                  Se o WhatsApp não abriu automaticamente no seu navegador, clique no botão abaixo para enviar sua solicitação:
                </p>
              </div>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-3 text-xs sm:text-sm font-bold text-white shadow-sm transition"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Abrir WhatsApp da EssMendes Tecnologia</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-80" />
            </a>
          </div>
        )}

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ownerName"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Nome do Proprietário *
              </label>
              <input
                id="ownerName"
                name="ownerName"
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="Ex: Carlos Silva"
                className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="businessName"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                Nome do Estabelecimento *
              </label>
              <input
                id="businessName"
                name="businessName"
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Ex: Auto Mecânica Silva"
                className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="location"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
            >
              Cidade / Bairro (Local) *
            </label>
            <input
              id="location"
              name="location"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Ex: Taguatinga - DF"
              className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="whatsapp"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                WhatsApp com DDD *
              </label>
              <input
                id="whatsapp"
                name="whatsapp"
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="Ex: (61) 99999-9999"
                className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1"
              >
                E-mail *
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Ex: seuemail@empresa.com.br"
                className="w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          className="flex items-center justify-center gap-2 w-full rounded-2xl bg-teal-800 hover:bg-teal-900 active:scale-[0.99] py-3.5 px-4 text-sm font-bold text-white shadow-md transition cursor-pointer"
        >
          <span>Enviar e Solicitar Diagnóstico Grátis</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

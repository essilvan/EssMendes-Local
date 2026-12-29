import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import {
  Sparkles,
  CalendarCheck,
  MessageCircle,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Clock,
  Globe,
  ExternalLink,
  HelpCircle,
  CreditCard,
  QrCode,
  Palette,
  Layers,
  MapPin,
  Check,
  Zap,
  Store,
  Minus,
  Info,
  Wrench,
} from "lucide-react";
import { PLAN_TIER_LIST, SETUP_FEE_NOTE } from "@/utils/plan-tiers";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let loggedUser = null;

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    loggedUser = user;
  } catch {
    loggedUser = null;
  }

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val);
  };

  const faqItems = [
    {
      q: "Como funciona a implantação (Setup)?",
      a: "Realizamos uma taxa única de R$ 197 a R$ 297 para montar seu site profissional, otimizar toda a sua ficha no Google Maps e gerar o display de QR Code. No fechamento trimestral dos planos Profissional ou Completo, há possibilidade de desconto ou isenção do setup.",
    },
    {
      q: "Como funcionam os lembretes de revisão (troca de óleo, correia dentada)?",
      a: "No painel dos planos Profissional e Completo, você registra a OS com o serviço realizado e o sistema calcula a próxima revisão por KM ou data, deixando a mensagem pronta para enviar no WhatsApp do cliente em 1 clique — sem custo extra de API.",
    },
    {
      q: "Vocês fazem o envio das postagens e atualizações no Google?",
      a: "Sim! No plano Profissional fazemos 2 postagens por mês e no Completo fazemos 1 postagem por semana (4/mês), além de responder avaliações e atualizar fotos conforme o seu plano.",
    },
    {
      q: "Quais são as formas de pagamento aceitas?",
      a: "Você pode pagar via Pix Instantâneo (QR Code / Copia e Cola) ou Cartão de Crédito com a segurança do Mercado Pago.",
    },
    {
      q: "O sistema funciona apenas para oficinas mecânicas?",
      a: "Nosso foco principal é no setor automotivo (oficinas mecânicas, auto centers e centros de direção/embreagem via oficinatec.com.br), mas também atendemos outros negócios locais como gastronomia, estética, clínicas e comércio via essmendes.com.br.",
    },
    {
      q: "Posso usar meu próprio domínio personalizado (.com.br)?",
      a: "Sim! Você pode usar o endereço otimizado (oficinatec.com.br ou essmendes.com.br) ou conectar seu próprio domínio personalizado.",
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-teal-700 selection:text-white">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-800 font-extrabold text-white shadow-xs">
              EM
            </div>
            <div className="leading-none">
              <span className="text-base font-extrabold tracking-tight text-slate-900">
                EssMendes <span className="text-teal-700">Local</span>
              </span>
              <span className="block text-[10px] font-semibold text-slate-500">
                SEO Local & Vitrines Inteligentes
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600">
            <Link href="/diagnostico" className="text-teal-700 font-bold hover:underline flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-amber-500" />
              <span>Diagnóstico Grátis</span>
            </Link>
            <a href="#recursos" className="hover:text-teal-700 transition">
              Recursos
            </a>
            <a href="#como-funciona" className="hover:text-teal-700 transition">
              Como Funciona
            </a>
            <a href="#planos" className="hover:text-teal-700 transition">
              Planos & Preços
            </a>
            <a href="#faq" className="hover:text-teal-700 transition">
              Dúvidas Frequentes
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {loggedUser ? (
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-800 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-900 transition"
              >
                <span>Acessar Painel</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                >
                  Entrar
                </Link>
                <Link
                  href="/diagnostico"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-800 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-900 transition"
                >
                  <span>Diagnóstico Grátis</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-teal-950 via-teal-900 to-teal-800 text-white pt-16 pb-24 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl text-center space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-teal-800/80 px-4 py-1.5 text-xs font-semibold text-teal-200 ring-1 ring-white/15 backdrop-blur-xs">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>Presença no Google Maps • Site Profissional • Pós-Venda via OS</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-tight">
            Coloque sua empresa no topo do Google e{" "}
            <span className="text-teal-300 underline decoration-teal-500 underline-offset-8">
              faça os clientes voltarem
            </span>
          </h1>

          <p className="mx-auto max-w-2xl text-sm sm:text-base text-teal-100/90 leading-relaxed">
            Unimos site profissional (oficinatec.com.br ou essmendes.com.br), otimização da ficha do Google, QR Code de avaliações e controle de OS com lembretes automáticos de revisão (troca de óleo, correia dentada e mais).
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-4">
            <Link
              href="/diagnostico"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-white px-7 py-4 text-sm font-extrabold text-teal-950 shadow-xl hover:bg-teal-50 active:scale-[0.99] transition cursor-pointer"
            >
              <span>Solicitar Diagnóstico Grátis</span>
              <ArrowRight className="h-4 w-4 text-teal-800" />
            </Link>

            <a
              href="#planos"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-teal-300/40 bg-teal-800/60 px-5 py-4 text-sm font-bold text-teal-100 backdrop-blur-xs hover:bg-teal-700 transition"
            >
              <Zap className="h-4 w-4 text-amber-300" />
              <span>Ver Planos &amp; Preços</span>
            </a>

            <Link
              href="https://matrixautocenter.oficinatec.com.br"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-4 text-sm font-bold text-white backdrop-blur-xs hover:bg-white/20 transition"
            >
              <Globe className="h-4 w-4 text-teal-300" />
              <span>Ver Vitrine ao Vivo</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-70" />
            </Link>
          </div>

          {/* Trust Badges */}
          <div className="pt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-teal-200/90 border-t border-white/10">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Site profissional pronto para o Google</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Display de QR Code para Avaliações 5★</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Posts e SEO Local otimizados</span>
            </div>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              <span>Lembretes de Revisão via OS no WhatsApp</span>
            </div>
          </div>
        </div>
      </section>

      {/* Seção de Recursos - 4 Cards */}
      <section id="recursos" className="mx-auto max-w-6xl -mt-10 px-4 sm:px-6">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Site Profissional & SEO Local */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-teal-400 hover:shadow-md transition space-y-3.5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                <Globe className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 leading-snug">
                Site Profissional &amp; SEO Local
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Vitrine rápida e otimizada (<strong>oficinatec.com.br</strong> ou <strong>essmendes.com.br</strong>) com seus serviços, endereço, avaliações reais do Google e botão direto para o WhatsApp.
              </p>
            </div>
            <div className="pt-2 text-[11px] font-semibold text-teal-700 flex items-center gap-1">
              <span>Pronto para o Google</span>
              <Check className="h-3 w-3" />
            </div>
          </div>

          {/* Card 2: Histórico de OS & Lembretes de Revisão */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-teal-400 hover:shadow-md transition space-y-3.5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <Wrench className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 leading-snug">
                Histórico de OS &amp; Lembretes de Revisão
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Registre ordens de serviço com cálculo automático por <strong>KM ou data</strong> (troca de óleo, correia dentada, freios) e dispare lembretes no WhatsApp em 1 clique.
              </p>
            </div>
            <div className="pt-2 text-[11px] font-semibold text-amber-700 flex items-center gap-1">
              <span>Retenção de Clientes</span>
              <Check className="h-3 w-3" />
            </div>
          </div>

          {/* Card 3: Display de QR Code & Avaliações Google */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-teal-400 hover:shadow-md transition space-y-3.5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <QrCode className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 leading-snug">
                Display de QR Code &amp; Avaliações Google
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Gere plaquinhas/displays profissionais com <strong>QR Code real e a logo da sua empresa</strong> para o balcão, além de mensagens prontas para pedir avaliações via OS.
              </p>
            </div>
            <div className="pt-2 text-[11px] font-semibold text-blue-700 flex items-center gap-1">
              <span>Mais Avaliações 5★</span>
              <Check className="h-3 w-3" />
            </div>
          </div>

          {/* Card 4: Posts & Gestão do Perfil no Google */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-teal-400 hover:shadow-md transition space-y-3.5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <MapPin className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 leading-snug">
                Posts &amp; Gestão do Perfil no Google
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Mantenha sua ficha sempre ativa com <strong>postagens otimizadas por palavra-chave</strong>, atualização de fotos, respostas às avaliações e relatório mensal.
              </p>
            </div>
            <div className="pt-2 text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <span>Ranking Local</span>
              <Check className="h-3 w-3" />
            </div>
          </div>
        </div>
      </section>

      {/* Como Funciona */}
      <section id="como-funciona" className="py-20 px-4 sm:px-6 bg-slate-50 mt-16 border-y border-slate-200/60">
        <div className="mx-auto max-w-5xl space-y-12">
          <div className="text-center space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Passo a Passo Descomplicado
            </h2>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Sua presença digital no ar sem dor de cabeça
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 max-w-xl mx-auto">
              Você foca no atendimento da sua empresa enquanto a nossa equipe monta e mantém tudo atualizado.
            </p>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-800 text-xs font-black text-white">
                1
              </span>
              <h4 className="text-sm font-bold text-slate-900">Diagnóstico e Implantação</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Analisamos sua ficha no Google Maps, montamos seu site profissional e configuramos seus serviços e palavras-chave.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-800 text-xs font-black text-white">
                2
              </span>
              <h4 className="text-sm font-bold text-slate-900">QR Code e Pós-Venda</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Entregamos o display digital com QR Code para seu balcão e liberamos o painel de OS para pedir avaliações e lembrar revisões.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-800 text-xs font-black text-white">
                3
              </span>
              <h4 className="text-sm font-bold text-slate-900">Crescimento Contínuo</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Mantemos sua ficha atualizada com fotos, posts e relatórios mensais para você receber mais ligações e orçamentos no WhatsApp.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Planos e Preços */}
      <section id="planos" className="py-20 px-4 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-10">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800 border border-teal-200/60">
              <Zap className="h-3.5 w-3.5 text-amber-500" />
              <span>Planos Sob Medida para Negócios Locais</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 pt-1">
              Planos Transparentes para o seu Negócio Local
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl mx-auto">
              Escolha o plano ideal para manter seu site profissional, sua ficha do Google otimizada e suas avaliações em alta.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            {PLAN_TIER_LIST.map((plan) => {
              const isRecommended = Boolean(plan.recommended);
              return (
                <div
                  key={plan.id}
                  className={`relative rounded-2xl p-7 space-y-6 flex flex-col justify-between transition ${
                    isRecommended
                      ? "border-2 border-teal-600 bg-white shadow-xl ring-4 ring-teal-600/10"
                      : "border border-slate-200 bg-white shadow-md"
                  }`}
                >
                  {isRecommended && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-800 px-3.5 py-1 text-xs font-bold text-white shadow-sm whitespace-nowrap">
                        <Sparkles className="h-3 w-3 text-amber-300" />
                        <span>{plan.badge || "Mais Recomendado"}</span>
                      </span>
                    </div>
                  )}

                  <div className="space-y-4 pt-1">
                    <div>
                      <h3 className="text-xl font-extrabold text-slate-900">
                        {plan.number}. {plan.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                        {plan.tagline}
                      </p>
                    </div>

                    <div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-4xl font-black text-slate-900">
                          R$ {plan.defaultMonthlyPrice}
                        </span>
                        <span className="text-xs text-slate-500"> / mês</span>
                      </div>
                      <p className="text-[11px] text-teal-700 font-semibold mt-1">
                        Posts no Google: {plan.postsLabel}
                      </p>
                    </div>

                    <div className="space-y-2.5 pt-4 border-t border-slate-100">
                      <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Recursos do plano:
                      </p>
                      <ul className="space-y-2.5 text-xs">
                        {plan.features.map((feat, idx) => (
                          <li
                            key={`${plan.id}-lp-feat-${idx}`}
                            className={`flex items-start gap-2 leading-snug ${
                              feat.status === "excluded"
                                ? "text-slate-400"
                                : "text-slate-700"
                            }`}
                          >
                            {feat.status === "included" ? (
                              <CheckCircle2
                                className={`h-4 w-4 shrink-0 mt-0.5 ${
                                  isRecommended ? "text-teal-600" : "text-emerald-600"
                                }`}
                              />
                            ) : feat.status === "excluded" ? (
                              <Minus className="h-4 w-4 shrink-0 mt-0.5 text-slate-300" />
                            ) : (
                              <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                            )}
                            <span>
                              {feat.text}
                              {feat.emphasis ? (
                                <>
                                  {" "}
                                  <strong className="text-slate-900">
                                    {feat.emphasis}
                                  </strong>
                                </>
                              ) : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-2">
                    <Link
                      href={`/register?plan=${plan.id}`}
                      className={`flex items-center justify-center gap-2 w-full text-center rounded-xl py-3.5 px-4 text-sm font-bold shadow-md active:scale-[0.99] transition cursor-pointer ${
                        isRecommended
                          ? "bg-teal-800 hover:bg-teal-900 text-white"
                          : "bg-slate-900 hover:bg-slate-800 text-white"
                      }`}
                    >
                      <span>
                        Escolher {plan.name} (R$ {plan.defaultMonthlyPrice}/mês)
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="max-w-4xl mx-auto rounded-xl border border-amber-200/80 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 flex items-start gap-2.5">
            <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{SETUP_FEE_NOTE}</p>
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="py-20 px-4 sm:px-6 bg-slate-50 border-t border-slate-200/60">
        <div className="mx-auto max-w-4xl space-y-10">
          <div className="text-center space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Tire Suas Dúvidas
            </h2>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Perguntas Frequentes
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Tudo o que você precisa saber sobre a implantação, planos, controle de OS e gestão do Google.
            </p>
          </div>

          <div className="space-y-4">
            {faqItems.map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-2"
              >
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-teal-700 shrink-0" />
                  <span>{item.q}</span>
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed pl-6">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="bg-gradient-to-r from-teal-950 via-teal-900 to-teal-800 text-white py-16 px-4 sm:px-6 text-center">
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold text-teal-200">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>Sem burocracia • Atendimento direto no WhatsApp</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold">
            Pronto para colocar sua empresa no topo do Google?
          </h2>
          <p className="text-xs sm:text-sm text-teal-100/90 max-w-xl mx-auto">
            Solicite um diagnóstico gratuito da sua ficha e descubra o que falta para atrair mais clientes na sua região.
          </p>
          <div className="pt-2">
            <Link
              href="/diagnostico"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-8 py-4 text-sm font-extrabold text-teal-950 shadow-xl hover:bg-teal-50 active:scale-[0.99] transition cursor-pointer"
            >
              <span>Solicitar Diagnóstico Grátis</span>
              <ArrowRight className="h-4 w-4 text-teal-800" />
            </Link>
          </div>
        </div>
      </section>

      {/* Rodapé Institucional */}
      <footer className="border-t border-slate-200 bg-slate-900 text-slate-400 py-12 px-4 sm:px-6 text-xs">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="space-y-1 text-center sm:text-left">
            <span className="text-sm font-bold text-white block">
              EssMendes Local
            </span>
            <p className="text-slate-400 text-[11px]">
              Plataforma de presença digital, SEO local e agendamentos inteligentes para negócios locais.
            </p>
          </div>

          <div className="text-center sm:text-right text-[11px] text-slate-400 space-y-1">
            <p>© {new Date().getFullYear()} EssMendes Tecnologia. Todos os direitos reservados.</p>
            <p>Desenvolvido com foco em alta performance, SEO Schema.org e conversão.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

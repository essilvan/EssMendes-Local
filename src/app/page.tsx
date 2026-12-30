import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import Link from "next/link";
import Image from "next/image";
import {
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Globe,
  ExternalLink,
  HelpCircle,
  QrCode,
  MapPin,
  Check,
  Zap,
  Minus,
  Info,
  Wrench,
  Star,
  TrendingUp,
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

  // Busca fotos reais (logo e capa/fachada) dos casos reais no Supabase
  type CaseMedia = { logoUrl: string | null; coverUrl: string | null };
  const caseMediaMap: Record<"matrix" | "novoh", CaseMedia> = {
    matrix: { logoUrl: null, coverUrl: null },
    novoh: { logoUrl: null, coverUrl: null },
  };

  try {
    const adminSupabase = createAdminClient();
    const { data: showcaseTenants } = await adminSupabase
      .from("tenants")
      .select("*")
      .or(
        "slug.ilike.%novoh%,name.ilike.%novoh%,slug.ilike.%matrix%,name.ilike.%matrix%"
      );

    if (showcaseTenants && showcaseTenants.length > 0) {
      const tenantIds = showcaseTenants.map((t) => t.id);
      const { data: showcaseProfiles } = await adminSupabase
        .from("tenant_profiles")
        .select("*")
        .in("tenant_id", tenantIds);

      const profileByTenant = new Map<string, any>();
      for (const p of showcaseProfiles || []) {
        profileByTenant.set(p.tenant_id, p);
      }

      const extractPlacePhotos = (raw: unknown): string[] => {
        if (!raw) return [];
        if (Array.isArray(raw)) {
          return raw.filter(
            (item): item is string =>
              typeof item === "string" && item.startsWith("http")
          );
        }
        if (typeof raw === "string") {
          try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              return parsed.filter(
                (item): item is string =>
                  typeof item === "string" && item.startsWith("http")
              );
            }
          } catch {
            if (raw.startsWith("http")) return [raw];
          }
        }
        return [];
      };

      for (const t of showcaseTenants) {
        const profile = profileByTenant.get(t.id);
        const placePhotos = extractPlacePhotos(
          profile?.place_photos ||
            (t as any)?.photos ||
            (t as any)?.google_photos
        );
        const logoUrl =
          profile?.logo_url ||
          (t as any)?.logo_url ||
          (t as any)?.avatar_url ||
          profile?.avatar_url ||
          null;
        const explicitCover =
          (t as any)?.cover_image_url ||
          (t as any)?.cover_url ||
          (t as any)?.image_url ||
          profile?.cover_image_url ||
          profile?.cover_url ||
          profile?.hero_image_url ||
          null;
        const fallbackPhoto =
          placePhotos.find((p) => p !== logoUrl) || placePhotos[0] || null;
        const coverUrl = explicitCover || fallbackPhoto || logoUrl || null;

        const identifier = `${t.slug || ""} ${t.name || ""}`.toLowerCase();
        if (identifier.includes("matrix")) {
          caseMediaMap.matrix = {
            logoUrl: logoUrl || caseMediaMap.matrix.logoUrl,
            coverUrl: coverUrl || caseMediaMap.matrix.coverUrl,
          };
        } else if (identifier.includes("novoh")) {
          caseMediaMap.novoh = {
            logoUrl: logoUrl || caseMediaMap.novoh.logoUrl,
            coverUrl: coverUrl || caseMediaMap.novoh.coverUrl,
          };
        }
      }
    }
  } catch {
    // Mantém fallback elegante com iniciais caso o banco não esteja acessível
  }

  const realCases = [
    {
      key: "matrix" as const,
      name: "Matrix Auto Centro",
      initials: "MA",
      badge: "Oficina Mecânica · Núcleo Bandeirante, DF",
      status: "✓ Perfil Otimizado (Informações Completas)",
      description:
        "Gestão da ficha no Google, site profissional em oficinatec.com.br, otimização de serviços e posicionamento local no Núcleo Bandeirante.",
      interactions: "370",
      rating: "4,3",
      reviews: "32",
      domainLabel: "matrixautocentro.oficinatec.com.br",
      url: "https://matrixautocentro.oficinatec.com.br/",
      media: caseMediaMap.matrix,
    },
    {
      key: "novoh" as const,
      name: "Novoh de Novo Embreagens e Direção",
      initials: "NN",
      badge: "Especializada · Taguatinga Norte, DF",
      status: "✓ Perfil Otimizado (Informações Completas)",
      description:
        "Otimização completa para buscas de embreagem e direção, site oficial em oficinatec.com.br e gestão contínua de presença no Google.",
      interactions: "647",
      rating: "4,3",
      reviews: "51",
      domainLabel: "novohdenovo.oficinatec.com.br",
      url: "https://novohdenovo.oficinatec.com.br/",
      media: caseMediaMap.novoh,
    },
  ];

  const growthBars = [
    { label: "Mês 1", height: "30%", value: "48" },
    { label: "Mês 2", height: "42%", value: "74" },
    { label: "Mês 3", height: "54%", value: "102" },
    { label: "Mês 4", height: "68%", value: "139" },
    { label: "Mês 5", height: "84%", value: "186" },
    { label: "Mês 6", height: "100%", value: "248" },
  ];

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
    <div className="min-h-screen bg-white text-slate-900 selection:bg-[#1A73E8] selection:text-white">
      {/* Top Navigation */}
      <header className="sticky top-0 z-50 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/images/logo-essmendes.png"
              alt="EssMendes Tecnologia"
              width={120}
              height={40}
              priority
              className="h-10 w-auto object-contain rounded-md shadow-xs"
            />
            <div className="leading-none">
              <span className="text-base font-extrabold tracking-tight text-slate-900">
                EssMendes <span className="text-[#1A73E8]">Local</span>
              </span>
              <span className="block text-[10px] font-semibold text-slate-500 mt-0.5">
                SEO Local &amp; Vitrines Inteligentes
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-700">
            <Link
              href="/diagnostico"
              className="text-[#1A73E8] font-bold hover:underline flex items-center gap-1"
            >
              <Sparkles className="h-3 w-3 text-[#FBBC04]" />
              <span>Diagnóstico Grátis</span>
            </Link>
            <a href="#recursos" className="hover:text-[#1A73E8] transition">
              Recursos
            </a>
            <a href="#como-funciona" className="hover:text-[#1A73E8] transition">
              Como Funciona
            </a>
            <a href="#planos" className="hover:text-[#1A73E8] transition">
              Planos &amp; Preços
            </a>
            <a href="#faq" className="hover:text-[#1A73E8] transition">
              Dúvidas Frequentes
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {loggedUser ? (
              <Link
                href="/admin/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-[#1A73E8] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1557B0] transition"
              >
                <span>Acessar Painel</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:text-[#1A73E8] transition"
                >
                  Entrar
                </Link>
                <Link
                  href="/diagnostico"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1A73E8] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1557B0] transition"
                >
                  <span>Diagnóstico Grátis</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section (2 Colunas no Desktop + Mini-Dashboard Google) */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#132038] to-[#0B192C] text-white pt-14 pb-24 lg:pt-20 lg:pb-28 px-4 sm:px-6 lg:px-8">
        {/* Pontos sutis de brilho no fundo (Azul Google + Verde Google) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#4285F4]/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-0 h-96 w-96 rounded-full bg-[#34A853]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/3 right-1/4 h-64 w-64 rounded-full bg-[#4285F4]/10 blur-3xl"
        />

        <div className="relative mx-auto max-w-6xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Coluna Esquerda (7 colunas): Mensagem + CTAs + Selos */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#4285F4]/15 px-4 py-1.5 text-xs font-semibold text-blue-100 ring-1 ring-[#4285F4]/35 backdrop-blur-xs">
                <Sparkles className="h-3.5 w-3.5 text-[#FBBC04]" />
                <span>Presença no Google Maps • Site Profissional • Pós-Venda via OS</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.12]">
                Coloque sua empresa no topo do Google e{" "}
                <span className="bg-gradient-to-r from-[#4285F4] via-[#60A5FA] to-[#34A853] bg-clip-text text-transparent">
                  faça os clientes voltarem
                </span>
              </h1>

              <p className="mx-auto lg:mx-0 max-w-2xl text-sm sm:text-base text-slate-300 leading-relaxed">
                Unimos site profissional (oficinatec.com.br ou essmendes.com.br), otimização da ficha do Google, QR Code de avaliações e controle de OS com lembretes automáticos de revisão (troca de óleo, correia dentada e mais).
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center lg:justify-start gap-3 pt-2">
                <Link
                  href="/diagnostico"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-extrabold text-[#0F172A] shadow-xl hover:bg-blue-50 active:scale-[0.99] transition cursor-pointer"
                >
                  <span>Solicitar Diagnóstico Grátis</span>
                  <ArrowRight className="h-4 w-4 text-[#1A73E8]" />
                </Link>

                <a
                  href="#planos"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3.5 text-sm font-bold text-white backdrop-blur-xs hover:bg-white/20 transition"
                >
                  <Zap className="h-4 w-4 text-[#FBBC04]" />
                  <span>Ver Planos &amp; Preços</span>
                </a>

                <Link
                  href="https://matrixautocenter.oficinatec.com.br"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#4285F4]/35 bg-[#4285F4]/15 px-5 py-3.5 text-sm font-bold text-blue-100 backdrop-blur-xs hover:bg-[#4285F4]/25 transition"
                >
                  <Globe className="h-4 w-4 text-[#60A5FA]" />
                  <span>Ver Vitrine ao Vivo</span>
                  <ExternalLink className="h-3.5 w-3.5 opacity-75" />
                </Link>
              </div>

              {/* 4 Selos Curtos */}
              <div className="pt-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-200 border-t border-white/10">
                <div className="flex items-center justify-center lg:justify-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#34A853] shrink-0" />
                  <span>Site profissional pronto para o Google</span>
                </div>
                <div className="flex items-center justify-center lg:justify-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#34A853] shrink-0" />
                  <span>Display de QR Code para Avaliações 5★</span>
                </div>
                <div className="flex items-center justify-center lg:justify-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#34A853] shrink-0" />
                  <span>Posts e SEO Local otimizados</span>
                </div>
                <div className="flex items-center justify-center lg:justify-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#34A853] shrink-0" />
                  <span>Lembretes de Revisão via OS no WhatsApp</span>
                </div>
              </div>
            </div>

            {/* Coluna Direita (5 colunas): Mini-Dashboard de Resultado Google */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-slate-900/80 border border-slate-700/80 p-5 sm:p-6 shadow-2xl backdrop-blur-md space-y-5">
                {/* Topo do Card */}
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EA4335]/15 border border-[#EA4335]/30 shrink-0">
                      <MapPin className="h-4 w-4 text-[#EA4335]" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">
                        Desempenho Local
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Últimos 30 dias · Google Maps
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#34A853]/15 border border-[#34A853]/35 px-2.5 py-1 text-[11px] font-bold text-[#34A853] whitespace-nowrap shrink-0">
                    <TrendingUp className="h-3 w-3" />
                    <span>↑ Top 3 no Maps</span>
                  </span>
                </div>

                {/* Gráfico de Barras de Crescimento */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">
                      Cliques no WhatsApp &amp; Visitas
                    </span>
                    <span className="text-xs font-extrabold text-[#34A853]">
                      +142% crescimento
                    </span>
                  </div>

                  <div className="relative rounded-xl bg-slate-950/60 border border-slate-800/80 p-4 pt-6">
                    {/* Linhas de grade sutis */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-4 top-6 bottom-8 flex flex-col justify-between"
                    >
                      <div className="border-t border-dashed border-slate-800/90" />
                      <div className="border-t border-dashed border-slate-800/90" />
                      <div className="border-t border-dashed border-slate-800/90" />
                    </div>

                    {/* 6 Barras Crescentes em Gradiente Azul -> Verde */}
                    <div className="relative grid grid-cols-6 gap-2.5 items-end h-36">
                      {growthBars.map((bar, index) => (
                        <div
                          key={bar.label}
                          className="flex flex-col items-center justify-end h-full gap-1.5"
                        >
                          <span className="text-[10px] font-bold text-slate-300">
                            {bar.value}
                          </span>
                          <div className="w-full flex-1 flex items-end">
                            <div
                              style={{ height: bar.height }}
                              className={`w-full rounded-t-lg transition-all ${
                                index === growthBars.length - 1
                                  ? "bg-gradient-to-t from-[#4285F4] via-[#34A853] to-[#4ADE80] shadow-lg shadow-[#34A853]/25 ring-1 ring-[#34A853]/50"
                                  : "bg-gradient-to-t from-[#4285F4] to-[#34A853]/90 opacity-90"
                              }`}
                            />
                          </div>
                          <span className="text-[10px] font-medium text-slate-400">
                            {bar.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 3 Mini-KPIs na Base do Card */}
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  <div className="rounded-xl bg-slate-800/70 border border-slate-700/70 p-3 text-center space-y-1">
                    <div className="flex items-center justify-center gap-1">
                      <span className="text-lg font-black text-white leading-none">
                        4.9
                      </span>
                      <Star className="h-4 w-4 fill-[#FBBC04] text-[#FBBC04]" />
                    </div>
                    <div className="flex items-center justify-center gap-0.5 text-[9px] text-[#FBBC04]">
                      <span>★★★★★</span>
                    </div>
                    <p className="text-[10px] font-semibold text-slate-300">
                      Avaliações
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-800/70 border border-slate-700/70 p-3 text-center space-y-1">
                    <p className="text-lg font-black text-[#34A853] leading-none">
                      +184%
                    </p>
                    <p className="text-[9px] font-semibold text-emerald-300/80">
                      Google Maps
                    </p>
                    <p className="text-[10px] font-semibold text-slate-300">
                      Visitas no Perfil
                    </p>
                  </div>

                  <div className="rounded-xl bg-slate-800/70 border border-slate-700/70 p-3 text-center space-y-1">
                    <p className="text-lg font-black text-[#60A5FA] leading-none">
                      28
                    </p>
                    <p className="text-[9px] font-semibold text-blue-300/80">
                      Via WhatsApp
                    </p>
                    <p className="text-[10px] font-semibold text-slate-300">
                      Lembretes de OS
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Seção de Recursos - 4 Cards */}
      <section id="recursos" className="relative z-10 mx-auto max-w-6xl -mt-10 px-4 sm:px-6">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {/* Card 1: Site Profissional & SEO Local */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-[#4285F4] hover:shadow-md transition space-y-3.5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-[#1A73E8]">
                <Globe className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 leading-snug">
                Site Profissional &amp; SEO Local
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Vitrine rápida e otimizada (<strong>oficinatec.com.br</strong> ou <strong>essmendes.com.br</strong>) com seus serviços, endereço, avaliações reais do Google e botão direto para o WhatsApp.
              </p>
            </div>
            <div className="pt-2 text-[11px] font-semibold text-[#1A73E8] flex items-center gap-1">
              <span>Pronto para o Google</span>
              <Check className="h-3 w-3" />
            </div>
          </div>

          {/* Card 2: Histórico de OS & Lembretes de Revisão */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-[#FBBC04] hover:shadow-md transition space-y-3.5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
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
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-[#34A853] hover:shadow-md transition space-y-3.5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-[#34A853]">
                <QrCode className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 leading-snug">
                Display de QR Code &amp; Avaliações Google
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Gere plaquinhas/displays profissionais com <strong>QR Code real e a logo da sua empresa</strong> para o balcão, além de mensagens prontas para pedir avaliações via OS.
              </p>
            </div>
            <div className="pt-2 text-[11px] font-semibold text-[#34A853] flex items-center gap-1">
              <span>Mais Avaliações 5★</span>
              <Check className="h-3 w-3" />
            </div>
          </div>

          {/* Card 4: Posts & Gestão do Perfil no Google */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-[#EA4335]/60 hover:shadow-md transition space-y-3.5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-[#EA4335]">
                <MapPin className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 leading-snug">
                Posts &amp; Gestão do Perfil no Google
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Mantenha sua ficha sempre ativa com <strong>postagens otimizadas por palavra-chave</strong>, atualização de fotos, respostas às avaliações e relatório mensal.
              </p>
            </div>
            <div className="pt-2 text-[11px] font-semibold text-[#EA4335] flex items-center gap-1">
              <span>Ranking Local</span>
              <Check className="h-3 w-3" />
            </div>
          </div>
        </div>
      </section>

      {/* Casos Reais - Prova Social */}
      <section id="casos-reais" className="mx-auto max-w-6xl pt-20 pb-4 px-4 sm:px-6">
        <div className="space-y-10">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-bold text-[#34A853] border border-emerald-200/80">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#34A853]" />
              <span>Resultados Comprovados no Google</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight pt-1">
              Casos Reais: Clientes que já confiam na EssMendes Local
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl mx-auto">
              Veja como empresas reais no Distrito Federal estão fortalecendo sua presença no Google Maps com vitrines profissionais e gestão contínua.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {realCases.map((client) => {
              const avatarSrc = client.media.logoUrl || client.media.coverUrl;
              const bannerSrc = client.media.coverUrl;

              return (
                <div
                  key={client.key}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:border-[#4285F4]/60 hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    {/* Banner de Capa Real da Fachada/Oficina */}
                    <div className="relative h-36 w-full bg-gradient-to-r from-[#0F172A] via-[#132038] to-[#1E3A5F] overflow-hidden">
                      {bannerSrc ? (
                        <img
                          src={bannerSrc}
                          alt={`Fachada ${client.name}`}
                          className="h-36 w-full object-cover"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(66,133,244,0.28),transparent_60%)]"
                        />
                      )}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/20 to-transparent"
                      />
                      <div className="absolute top-3 left-3">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/75 backdrop-blur-xs px-3 py-1 text-[11px] font-bold text-white border border-white/15">
                          <MapPin className="h-3 w-3 text-[#EA4335]" />
                          <span>{client.badge}</span>
                        </span>
                      </div>
                    </div>

                    {/* Conteúdo do Card com Logo Sobreposta */}
                    <div className="p-6 sm:p-7 pt-0 space-y-4">
                      <div className="flex items-end justify-between gap-3 -mt-7 relative z-10">
                        <div className="flex items-end gap-3.5 min-w-0">
                          {avatarSrc ? (
                            <img
                              src={avatarSrc}
                              alt={`Logo ${client.name}`}
                              className="w-14 h-14 bg-white p-1 rounded-xl shadow-md border border-slate-200 object-contain shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-[#0F172A] text-white font-black text-base flex items-center justify-center border border-slate-200 shadow-md shrink-0 ring-2 ring-white">
                              {client.initials}
                            </div>
                          )}
                        </div>

                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-bold text-[#34A853] shrink-0">
                          <span>{client.status}</span>
                        </span>
                      </div>

                      <div>
                        <h3 className="text-xl font-extrabold text-slate-900 leading-snug">
                          {client.name}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-1.5">
                          {client.description}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-3 pt-1">
                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-center space-y-1">
                          <p className="text-xl sm:text-2xl font-black text-[#1A73E8] leading-none">
                            {client.interactions}
                          </p>
                          <p className="text-[11px] font-medium text-slate-600 leading-tight">
                            Interações no Google
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-center space-y-1">
                          <div className="flex items-center justify-center gap-1">
                            <span className="text-xl sm:text-2xl font-black text-slate-900 leading-none">
                              {client.rating}
                            </span>
                            <Star className="h-4 w-4 fill-[#FBBC04] text-[#FBBC04]" />
                          </div>
                          <p className="text-[10px] tracking-tight text-[#FBBC04] leading-none">
                            ★★★★★
                          </p>
                          <p className="text-[11px] font-medium text-slate-600 leading-tight">
                            Nota no Google
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3 text-center space-y-1">
                          <p className="text-xl sm:text-2xl font-black text-[#34A853] leading-none">
                            {client.reviews}
                          </p>
                          <p className="text-[11px] font-medium text-slate-600 leading-tight">
                            Avaliações reais
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="px-6 sm:px-7 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/40">
                    <span className="text-[11px] font-semibold text-slate-400 truncate">
                      {client.domainLabel}
                    </span>
                    <a
                      href={client.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 hover:bg-[#1A73E8] px-3.5 py-2 text-xs font-bold text-[#1A73E8] hover:text-white transition shrink-0"
                    >
                      <span>Ver Vitrine ao Vivo</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span>
              Dados reais extraídos diretamente dos painéis do Google Meu Negócio gerenciados pela EssMendes Tecnologia no Distrito Federal.
            </span>
          </p>
        </div>
      </section>

      {/* Como Funciona */}
      <section id="como-funciona" className="py-20 px-4 sm:px-6 bg-slate-50 mt-16 border-y border-slate-200/60">
        <div className="mx-auto max-w-5xl space-y-12">
          <div className="text-center space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1A73E8]">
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
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1A73E8] text-xs font-black text-white">
                1
              </span>
              <h4 className="text-sm font-bold text-slate-900">Diagnóstico e Implantação</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Analisamos sua ficha no Google Maps, montamos seu site profissional e configuramos seus serviços e palavras-chave.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#34A853] text-xs font-black text-white">
                2
              </span>
              <h4 className="text-sm font-bold text-slate-900">QR Code e Pós-Venda</h4>
              <p className="text-xs text-slate-600 leading-relaxed">
                Entregamos o display digital com QR Code para seu balcão e liberamos o painel de OS para pedir avaliações e lembrar revisões.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F172A] text-xs font-black text-[#FBBC04]">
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
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-[#1A73E8] border border-blue-200/70">
              <Zap className="h-3.5 w-3.5 text-[#FBBC04]" />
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
                      ? "border-2 border-[#1A73E8] bg-white shadow-xl ring-4 ring-[#1A73E8]/10"
                      : "border border-slate-200 bg-white shadow-md"
                  }`}
                >
                  {isRecommended && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#1A73E8] px-3.5 py-1 text-xs font-bold text-white shadow-sm whitespace-nowrap">
                        <Sparkles className="h-3 w-3 text-[#FBBC04]" />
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
                      <p className="text-[11px] text-[#1A73E8] font-semibold mt-1">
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
                                  isRecommended ? "text-[#1A73E8]" : "text-[#34A853]"
                                }`}
                              />
                            ) : feat.status === "excluded" ? (
                              <Minus className="h-4 w-4 shrink-0 mt-0.5 text-slate-300" />
                            ) : (
                              <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#FBBC04]" />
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
                    <a
                      href={`https://wa.me/5561999685292?text=${encodeURIComponent(
                        `Olá! Quero contratar o *Plano ${plan.name} (R$ ${plan.defaultMonthlyPrice}/mês)* do EssMendes Local para minha empresa.\n\nNome do responsável:\nNome da empresa:\nCidade/Bairro:\nE-mail para acesso:`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex items-center justify-center gap-2 w-full text-center rounded-xl py-3.5 px-4 text-sm font-bold shadow-md active:scale-[0.99] transition cursor-pointer ${
                        isRecommended
                          ? "bg-[#1A73E8] hover:bg-[#1557B0] text-white"
                          : "bg-[#0F172A] hover:bg-slate-800 text-white"
                      }`}
                    >
                      <span>
                        Escolher {plan.name} (R$ {plan.defaultMonthlyPrice}/mês)
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </a>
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
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1A73E8]">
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
                  <HelpCircle className="h-4 w-4 text-[#1A73E8] shrink-0" />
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
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0F172A] via-[#132038] to-[#0B192C] text-white py-16 px-4 sm:px-6 text-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 right-1/4 h-72 w-72 rounded-full bg-[#4285F4]/15 blur-3xl"
        />
        <div className="relative mx-auto max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#4285F4]/15 border border-[#4285F4]/35 px-3.5 py-1 text-xs font-semibold text-blue-100">
            <Sparkles className="h-3.5 w-3.5 text-[#FBBC04]" />
            <span>Sem burocracia • Atendimento direto no WhatsApp</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold">
            Pronto para colocar sua empresa no topo do Google?
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
            Solicite um diagnóstico gratuito da sua ficha e descubra o que falta para atrair mais clientes na sua região.
          </p>
          <div className="pt-2">
            <Link
              href="/diagnostico"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-8 py-4 text-sm font-extrabold text-[#0F172A] shadow-xl hover:bg-blue-50 active:scale-[0.99] transition cursor-pointer"
            >
              <span>Solicitar Diagnóstico Grátis</span>
              <ArrowRight className="h-4 w-4 text-[#1A73E8]" />
            </Link>
          </div>
        </div>
      </section>

      {/* Rodapé Institucional */}
      <footer className="border-t border-slate-800 bg-[#0B1120] text-slate-400 py-12 px-4 sm:px-6 text-xs">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
            <Image
              src="/images/logo-essmendes.png"
              alt="EssMendes Tecnologia"
              width={120}
              height={40}
              className="h-10 w-auto object-contain rounded-md"
            />
            <div className="space-y-0.5">
              <span className="text-sm font-bold text-white block">
                EssMendes <span className="text-[#60A5FA]">Local</span>
              </span>
              <p className="text-slate-400 text-[11px]">
                SEO Local, Vitrines Profissionais e Pós-Venda via OS para negócios locais.
              </p>
            </div>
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

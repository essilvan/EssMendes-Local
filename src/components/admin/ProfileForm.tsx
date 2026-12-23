"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import {
  updateTenantProfileAction,
  type ProfileActionState,
} from "@/services/profile.actions";
import { syncGooglePlacesAction } from "@/lib/actions/google-places.actions";
import { createClient } from "@/lib/supabase/client";
import {
  Building2,
  Phone,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  Palette,
  Sparkles,
  Calendar,
  Star,
  RefreshCw,
  Search,
  ArrowRight,
  Image as ImageIcon,
  Trash2,
  Plus,
  Crown,
  LayoutGrid,
  Feather,
  Target,
  Scissors,
  DollarSign,
  Clock,
  FileText,
  HelpCircle,
  Layers,
  Utensils,
  Coffee,
  Heart,
  Wifi,
  Check,
  Dog,
  Cat,
  Bone,
  PawPrint,
  Cake,
  Cookie,
  Cherry,
  CarFront,
  Wrench,
  Gauge,
  Cog,
  Disc,
  UtensilsCrossed,
  Flame,
  Wine,
  Soup,
  QrCode,
} from "lucide-react";
import { ImageUpload } from "@/components/ui/ImageUpload";
import { CoverImageUploader } from "@/components/admin/CoverImageUploader";
import { GoogleReviewQrDisplayModal } from "@/components/admin/GoogleReviewQrDisplayModal";
import { COLOR_PRESETS } from "@/utils/color";
import { NICHE_THEMES, type ThemeNiche } from "@/config/tenant-themes";
import type { BusinessAttributes } from "@/types";

interface ServiceSummary {
  id: string;
  name: string;
  description?: string | null;
  price?: number | null;
  duration_minutes: number | null;
  show_duration?: boolean;
  is_active: boolean;
}

const ATTRIBUTE_CATEGORIES = [
  {
    key: "menu_options" as const,
    title: "Opções de Cardápio & Produtos",
    subtitle: "Destaque bebidas, comidas e opções do menu ou catálogo",
    icon: Coffee,
    presets: [
      "Bebidas alcoólicas",
      "Café",
      "Cerveja",
      "Coquetéis",
      "Vinho",
      "Porções pequenas",
      "Pratos vegetarianos",
      "Pratos veganos",
      "Pratos saudáveis",
      "Sobremesas",
    ],
  },
  {
    key: "dining_options" as const,
    title: "Refeições & Atendimento",
    subtitle: "Turnos, refeições e formas de atendimento",
    icon: Utensils,
    presets: [
      "Café da manhã",
      "Brunch",
      "Almoço",
      "Jantar",
      "Serviço de buffet",
      "Sobremesa",
      "Consumo no local",
      "Para viagem",
      "Entrega / Delivery",
    ],
  },
  {
    key: "amenities" as const,
    title: "Comodidades & Conforto",
    subtitle: "Estrutura física, acessibilidade e facilidades",
    icon: Wifi,
    presets: [
      "Banheiro",
      "Wi-Fi gratuito",
      "Ar-condicionado",
      "Estacionamento no local",
      "Estacionamento gratuito",
      "Acessível a cadeirantes",
      "Banheiro acessível",
      "Entrada acessível",
      "Aceita cartões de crédito",
      "Aceita cartões de débito",
      "Pagamentos via NFC / Pix",
    ],
  },
  {
    key: "atmosphere" as const,
    title: "Ambiente & Experiência",
    subtitle: "Sensação, estilo e perfil do local",
    icon: Heart,
    presets: [
      "Casual",
      "Aconchegante",
      "Familiar",
      "Romântico",
      "Tranquilo",
      "Descontraído",
      "Música ao vivo",
      "Bom para crianças",
      "Bom para grupos",
      "Área ao ar livre",
      "Pet Friendly",
    ],
  },
];

export const TEMPLATE_OPTIONS = [
  {
    id: "premium",
    title: "Vitrine Elegance",
    tagline: "Elegance",
    icon: Crown,
    description: "Sofisticação, autoridade e posicionamento de alto valor",
    badges: ["Layout Imersivo", "Tipografia Nobre", "Alto Padrão"],
    idealFor: "Clínicas, estética, confeitarias finas e alta gastronomia.",
  },
  {
    id: "modern",
    title: "Modern Bento Grid",
    tagline: "Bento Grid",
    icon: LayoutGrid,
    description: "Visual dinâmico, modular e contemporâneo",
    badges: ["Blocos Bento Box", "Navegação Visual", "Versatilidade"],
    idealFor: "Pet shops completos, barbearias e lojas modernas.",
  },
  {
    id: "minimal",
    title: "Clean Express",
    tagline: "Clean Express",
    icon: Feather,
    description: "Leveza máxima, leitura direta e carregamento instantâneo",
    badges: ["Ultra Rápido", "Sem Distrações", "Leitura Fácil"],
    idealFor: "Oficinas, autopeças, serviços de reparo e catálogos diretos.",
  },
  {
    id: "conversion",
    title: "Foco em Conversão",
    tagline: "Conversão",
    icon: Target,
    description: "Gatilhos rápidos, chamadas diretas e vendas no WhatsApp",
    badges: ["WhatsApp em 1 Toque", "Sticky CTA", "Prova Social"],
    idealFor: "Agendamentos, encomendas de bolos, orçamentos e delivery local.",
  },
];

export const NICHE_OPTIONS = [
  {
    id: "car_dealership",
    name: "Revenda & Multimarcas",
    icon: "🚘",
    badgeText: "Seminovos & Estoque | Simulador",
    desc: "Vitrine de estoque seminovo, simulação de financiamento e avaliação de troca",
    isNew: true,
  },
  {
    id: "towing",
    name: "Guincho & Socorro 24h",
    icon: "🚨",
    badgeText: "Resgate & Reboque 24h | Chamado GPS",
    desc: "Chamado imediato com localização GPS e resgate 24 horas",
    isNew: true,
  },
  {
    id: "automotive",
    name: "Automotivo & Mecânica",
    icon: "🚗",
    badgeText: "Oficinas & Autopeças | Linhas Técnicas",
    desc: "Fundo técnico/neutro com acentos em azul automotivo, detalhes metálicos/grafite e engrenagens",
    isNew: true,
  },
  {
    id: "restaurant",
    name: "Restaurantes & Gastronomia",
    icon: "🍽️",
    badgeText: "Bares & Restaurantes | Apetite & Experiência",
    desc: "Fundo em linho/creme aconchegante (#FAF7F2), botões em vermelho brasa e cards cardápio moderno",
    isNew: true,
  },
  {
    id: "confeitaria",
    name: "Confeitaria & Bolos",
    icon: "🎂",
    badgeText: "Doces Artesanais & Bolos",
    desc: "Tons de rosa doce, calda de chocolate e baunilha (#fffdf9), com confeitos e ícones temáticos",
    isNew: true,
  },
  {
    id: "petshop",
    name: "Pet Shop & Veterinária",
    icon: "🐾",
    badgeText: "Cuidado Pet & Veterinária",
    desc: "Tons quentes de âmbar, ícones temáticos (Cão, Gato, Osso, Patinhas) e microanimações",
  },
  {
    id: "default",
    name: "Padrão / Serviços Gerais",
    icon: "💼",
    badgeText: "Serviços & Negócios",
    desc: "Comércio, consultoria e serviços especializados",
  },
  {
    id: "barbearia",
    name: "Barbearia",
    icon: "✂️",
    badgeText: "Barbearia Clássica",
    desc: "Barbearias tradicionais e studios masculinos",
  },
  {
    id: "estetica_saude",
    name: "Saúde / Estética",
    icon: "🌿",
    badgeText: "Saúde & Beleza",
    desc: "Clínicas, consultórios, salões e estética",
  },
];

export const BRAND_COLOR_PRESETS = [
  { name: "Azul Automotivo", hex: "#2563eb" },
  { name: "Vermelho Brasa", hex: "#dc2626" },
  { name: "Rosa Doce / Confeitaria", hex: "#f43f5e" },
  { name: "Laranja Âmbar", hex: "#ea580c" },
  { name: "Âmbar Dourado", hex: "#f59e0b" },
  { name: "Dourado Mel", hex: "#d97706" },
  { name: "Esmeralda", hex: "#059669" },
  { name: "Grafite Metálico", hex: "#1e293b" },
  { name: "Vinho Nobre", hex: "#881337" },
];

interface ProfileFormProps {
  initialData: {
    tenantId?: string;
    companyName: string;
    description: string;
    editorialSummary?: string;
    phoneWhatsapp: string;
    address: string;
    logoUrl: string;
    coverImageUrl?: string;
    placePhotos?: string[];
    primaryColor?: string;
    themeNiche?: string;
    themeSettings?: {
      template_id?: string;
      template?: string;
      niche?: string;
      primary_color?: string;
      [key: string]: any;
    } | null;
    googlePlaceId?: string;
    googleMapsUrl?: string;
    googleReviewUrl?: string;
    serviceFeeEnabled?: boolean;
    serviceFeePercent?: number;
    showBookingWidget?: boolean;
    rating?: number | null;
    reviewCount?: number | null;
    slug: string;
    businessAttributes?: BusinessAttributes | null;
    services?: ServiceSummary[];
  };
}

const initialState: ProfileActionState = {};

export function ProfileForm({ initialData }: ProfileFormProps) {
  const [state, formAction, isPending] = useActionState(
    updateTenantProfileAction,
    initialState
  );

  // Controlled form states
  const [companyName, setCompanyName] = useState(initialData.companyName || "");
  const [phoneWhatsapp, setPhoneWhatsapp] = useState(initialData.phoneWhatsapp || "");
  const [selectedTemplate, setSelectedTemplate] = useState<string>(
    initialData.themeSettings?.template_id || "premium"
  );
  const [selectedNiche, setSelectedNiche] = useState<string>(
    initialData.themeSettings?.niche || initialData.themeNiche || "servicos"
  );
  const [address, setAddress] = useState(initialData.address || "");
  const [description, setDescription] = useState(initialData.description || "");
  const [editorialSummary, setEditorialSummary] = useState(
    initialData.editorialSummary || initialData.description || ""
  );
  const [logoUrl, setLogoUrl] = useState(initialData.logoUrl || "");
  const [coverImageUrl, setCoverImageUrl] = useState(initialData.coverImageUrl || "");
  const [placePhotos, setPlacePhotos] = useState<string[]>(
    initialData.placePhotos || []
  );
  const [services, setServices] = useState<ServiceSummary[]>(
    initialData.services || []
  );
  const [newPhotoUrl, setNewPhotoUrl] = useState("");
  const [showAddPhotoInput, setShowAddPhotoInput] = useState(false);

  const [primaryColor, setPrimaryColor] = useState<string>(
    initialData.themeSettings?.primary_color || initialData.primaryColor || "#0d9488"
  );
  const [rating, setRating] = useState<string>(
    initialData.rating && Number(initialData.rating) > 0
      ? String(initialData.rating)
      : ""
  );
  const [reviewCount, setReviewCount] = useState<string>(
    initialData.reviewCount && Number(initialData.reviewCount) > 0
      ? String(initialData.reviewCount)
      : ""
  );

  // Google Maps Sync State
  const [googleInput, setGoogleInput] = useState(initialData.googleMapsUrl || "");
  const [googleReviewUrl, setGoogleReviewUrl] = useState(
    initialData.googleReviewUrl || ""
  );
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [serviceFeeEnabled, setServiceFeeEnabled] = useState<boolean>(
    Boolean(initialData.serviceFeeEnabled)
  );
  const [serviceFeePercent, setServiceFeePercent] = useState<number>(
    initialData.serviceFeePercent ?? 10
  );
  const [showBookingWidget, setShowBookingWidget] = useState<boolean>(
    Boolean(initialData.showBookingWidget)
  );
  const [isSyncingGoogle, startGoogleSync] = useTransition();
  const [googleSyncFeedback, setGoogleSyncFeedback] = useState<{
    type: "success" | "error";
    message: string;
    badges?: string[];
  } | null>(null);

  // Estado das Comodidades & Atributos do Google Maps
  const [businessAttributes, setBusinessAttributes] = useState<BusinessAttributes>(
    initialData.businessAttributes || {
      menu_options: [],
      dining_options: [],
      amenities: [],
      atmosphere: [],
    }
  );
  const [customAttributeInputs, setCustomAttributeInputs] = useState<Record<string, string>>({});

  const handleToggleAttribute = (categoryKey: string, item: string) => {
    setBusinessAttributes((prev) => {
      const currentList = Array.isArray(prev[categoryKey])
        ? [...(prev[categoryKey] as string[])]
        : [];
      const index = currentList.indexOf(item);
      if (index >= 0) {
        currentList.splice(index, 1);
      } else {
        currentList.push(item);
      }
      return {
        ...prev,
        [categoryKey]: currentList,
      };
    });
  };

  const handleAddCustomAttribute = (categoryKey: string) => {
    const inputVal = (customAttributeInputs[categoryKey] || "").trim();
    if (!inputVal) return;

    setBusinessAttributes((prev) => {
      const currentList = Array.isArray(prev[categoryKey])
        ? [...(prev[categoryKey] as string[])]
        : [];
      if (!currentList.includes(inputVal)) {
        currentList.push(inputVal);
      }
      return {
        ...prev,
        [categoryKey]: currentList,
      };
    });

    setCustomAttributeInputs((prev) => ({
      ...prev,
      [categoryKey]: "",
    }));
  };

  useEffect(() => {
    if (state?.error) {
      console.error("[ProfileForm] Erro ao salvar dados do perfil:", state.error);
    }
    if (state?.success && initialData.slug) {
      fetch("/api/revalidate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: initialData.slug }),
      }).catch(() => {});
    }
  }, [state, initialData.slug]);

  const handleColorChange = (newColor: string) => {
    setPrimaryColor(newColor);
  };

  const handleNicheChange = (nicheId: string) => {
    setSelectedNiche(nicheId);
    if (nicheId === "car_dealership") {
      setPrimaryColor("#1E293B");
    } else if (nicheId === "towing") {
      setPrimaryColor("#dc2626");
    } else if (nicheId === "petshop" && (primaryColor === "#0d9488" || primaryColor === "#2563eb" || !primaryColor)) {
      setPrimaryColor("#ea580c");
    } else if (nicheId === "confeitaria" && (primaryColor === "#0d9488" || primaryColor === "#2563eb" || !primaryColor)) {
      setPrimaryColor("#f43f5e");
    } else if ((nicheId === "automotive" || nicheId === "automotivo") && (primaryColor === "#0d9488" || primaryColor === "#ea580c" || !primaryColor)) {
      setPrimaryColor("#2563eb");
    } else if ((nicheId === "restaurant" || nicheId === "gastronomia") && (primaryColor === "#0d9488" || primaryColor === "#2563eb" || !primaryColor)) {
      setPrimaryColor("#dc2626");
    }
  };

  // Sincronização automática com o Google Meu Negócio
  const handleSyncGoogle = () => {
    if (!googleInput.trim()) {
      setGoogleSyncFeedback({
        type: "error",
        message: "Digite o link do Google Maps ou o nome do seu estabelecimento.",
      });
      return;
    }

    setGoogleSyncFeedback(null);

    startGoogleSync(async () => {
      const res = await syncGooglePlacesAction(googleInput);
      if (res.error) {
        setGoogleSyncFeedback({
          type: "error",
          message: res.error,
        });
      } else if (res.data) {
        if (res.data.companyName) setCompanyName(res.data.companyName);
        if (res.data.phoneWhatsapp) setPhoneWhatsapp(res.data.phoneWhatsapp);
        if (res.data.address) setAddress(res.data.address);
        if (res.data.rating) setRating(String(res.data.rating));
        if (res.data.reviewCount) setReviewCount(String(res.data.reviewCount));
        if (res.data.googleMapsUrl) setGoogleInput(res.data.googleMapsUrl);
        if (res.data.description) setDescription(res.data.description);
        if (res.data.editorialSummary) setEditorialSummary(res.data.editorialSummary);

        // Atualização dos serviços sugeridos gerados automaticamente
        if (res.data.services && res.data.services.length > 0) {
          setServices(res.data.services);
        }

        // Preenchimento de fotos e auto-definição de logotipo
        if (res.data.placePhotos && res.data.placePhotos.length > 0) {
          setPlacePhotos(res.data.placePhotos);
          if (!logoUrl || logoUrl.trim() === "") {
            setLogoUrl(res.data.logoUrl || res.data.placePhotos[0]);
          }
        }

        const badges: string[] = [];
        badges.push("✓ Headline & Sobre a Empresa gerados");
        if (res.data.servicesCountImported) {
          badges.push(`✓ ${res.data.servicesCountImported} Serviços essenciais sugeridos`);
        }
        if (res.data.photosCountImported) {
          badges.push(`✓ ${res.data.photosCountImported} Fotos importadas`);
        }
        if (res.data.reviewsCountImported) {
          badges.push(`✓ ${res.data.reviewsCountImported} Avaliações vinculadas`);
        }
        if (res.data.weeklyHours && res.data.weeklyHours.length > 0) {
          badges.push("✓ Horários atualizados");
        }
        if (res.data.businessCategory) {
          badges.push(`✓ Categoria: ${res.data.businessCategory}`);
        }
        if (res.data.latitude && res.data.longitude) {
          badges.push("✓ Coordenadas GPS sincronizadas");
        }

        setGoogleSyncFeedback({
          type: "success",
          message: `Sincronização com o Google concluída com sucesso! Informações da empresa, headline inteligente, catálogo de serviços sugeridos e nota ${res.data.rating}★ vinculadas.`,
          badges,
        });
      }
    });
  };

  // Ações da galeria de fotos
  const handleSetAsLogo = (photoUrl: string) => {
    setLogoUrl(photoUrl);
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    const photoToRemove = placePhotos[indexToRemove];
    setPlacePhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    if (logoUrl === photoToRemove) {
      const remaining = placePhotos.filter((_, idx) => idx !== indexToRemove);
      setLogoUrl(remaining.length > 0 ? remaining[0] : "");
    }
  };

  const handleAddCustomPhoto = () => {
    const trimmed = newPhotoUrl.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith("http")) {
      alert("Por favor, insira uma URL de imagem válida (iniciando com http:// ou https://).");
      return;
    }
    setPlacePhotos((prev) => [...prev, trimmed]);
    if (!logoUrl) {
      setLogoUrl(trimmed);
    }
    setNewPhotoUrl("");
    setShowAddPhotoInput(false);
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val);
  };

  return (
    <div className="space-y-6">
      
      {/* Bloco 0: Sincronizador Google Meu Negócio */}
      <div className="rounded-2xl border-2 border-emerald-500/30 bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/40 p-6 sm:p-7 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-extrabold text-emerald-900">
              <Sparkles className="h-3.5 w-3.5 text-emerald-700" />
              <span>Sincronizador Google Meu Negócio</span>
            </div>
            <h3 className="text-base font-extrabold text-slate-900">
              Sincronização Total com o Google Places
            </h3>
            <p className="text-xs text-slate-600">
              Cole o link do seu estabelecimento no Google Maps ou digite o nome da empresa para preencher nome, endereço, telefone, fotos oficiais e avaliações automaticamente.
            </p>
          </div>

          <div className="flex items-center gap-1 text-slate-400">
            {/* Google Logo */}
            <svg className="h-6 w-6" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.35 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
              />
            </svg>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch gap-2.5">
          <div className="relative flex-1">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
              <Search className="h-4 w-4" />
            </div>
            <input
              type="text"
              value={googleInput}
              onChange={(e) => setGoogleInput(e.target.value)}
              placeholder="Ex: https://maps.app.goo.gl/... ou Nome do Estabelecimento + Bairro"
              className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600 shadow-2xs"
            />
          </div>

          <button
            type="button"
            disabled={isSyncingGoogle}
            onClick={handleSyncGoogle}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed transition"
          >
            {isSyncingGoogle ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sincronizando dados e fotos...</span>
              </>
            ) : (
              <>
                <RefreshCw className="h-4 w-4" />
                <span>Sincronizar Google Meu Negócio</span>
              </>
            )}
          </button>
        </div>

        {/* Feedback da sincronização com badges visuais */}
        {googleSyncFeedback && (
          <div
            className={`flex flex-col gap-2.5 rounded-xl p-3.5 text-xs border ${
              googleSyncFeedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {googleSyncFeedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <span className="font-semibold">{googleSyncFeedback.message}</span>
            </div>

            {googleSyncFeedback.badges && googleSyncFeedback.badges.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 pl-6">
                {googleSyncFeedback.badges.map((badge, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center rounded-lg bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 shadow-2xs"
                  >
                    {badge}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Formulário Principal de Edição */}
      <form
        action={formAction}
        onSubmit={async () => {
          console.log("Salvando configurações de tema no Supabase:", {
            template_id: selectedTemplate,
            niche: selectedNiche,
            primary_color: primaryColor,
          });

          if (initialData.tenantId) {
            try {
              const supabase = createClient();
              await supabase.from("tenants").update({
                theme_niche: selectedNiche,
                theme_settings: {
                  ...(initialData.themeSettings || {}),
                  template_id: selectedTemplate,
                  niche: selectedNiche,
                  primary_color: primaryColor,
                  show_booking_widget: showBookingWidget,
                  hide_booking_widget: !showBookingWidget,
                },
              }).eq("id", initialData.tenantId);
            } catch (err) {
              console.error("[ProfileForm] Erro ao sincronizar theme_settings no cliente:", err);
            }
          }
        }}
        className="space-y-6"
      >
        {/* Campos ocultos do motor de temas */}
        <input type="hidden" name="templateId" value={selectedTemplate} />
        <input type="hidden" name="themeNiche" value={selectedNiche} />
        <input type="hidden" name="primaryColor" value={primaryColor} />

        {/* Campo oculto com array de fotos atualizado */}
        <input
          type="hidden"
          name="placePhotos"
          value={JSON.stringify(placePhotos)}
        />

        {/* Campo oculto com atributos e comodidades */}
        <input
          type="hidden"
          name="businessAttributes"
          value={JSON.stringify(businessAttributes)}
        />

        {/* Mensagem de Erro Vermelha com detalhes */}
        {state?.error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 shadow-xs">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div className="flex-1">
              <p className="font-bold text-red-900">Falha ao salvar configurações:</p>
              <p className="mt-0.5 text-xs text-red-700 leading-relaxed">{state.error}</p>
            </div>
          </div>
        )}

        {/* Mensagem de Sucesso Verde */}
        {state?.message && (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 shadow-xs">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div className="flex-1">
              <p className="font-bold text-emerald-900">Atualização concluída com sucesso!</p>
              <p className="mt-0.5 text-xs text-emerald-700">{state.message}</p>
            </div>
          </div>
        )}

        {/* Bloco 1: Dados Principais & Logotipo & Galeria Visual */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="border-b border-slate-100 pb-5">
            <h3 className="text-base font-bold text-slate-900">
              Dados Principais do Estabelecimento
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Estas informações serão exibidas na sua página pública e no catálogo online.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            {/* Nome da Empresa */}
            <div>
              <label
                htmlFor="companyName"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Nome do Estabelecimento *
              </label>
              <div className="relative mt-1.5">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <Building2 className="h-4 w-4" />
                </div>
                <input
                  id="companyName"
                  name="companyName"
                  type="text"
                  required
                  disabled={isPending}
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Ex: Studio Beauty & Auto Care"
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* Telefone / WhatsApp */}
            <div>
              <label
                htmlFor="phoneWhatsapp"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                WhatsApp / Telefone de Contato
              </label>
              <div className="relative mt-1.5">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <Phone className="h-4 w-4" />
                </div>
                <input
                  id="phoneWhatsapp"
                  name="phoneWhatsapp"
                  type="text"
                  disabled={isPending}
                  value={phoneWhatsapp}
                  onChange={(e) => setPhoneWhatsapp(e.target.value)}
                  placeholder="Ex: (11) 98765-4321"
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* Endereço */}
            <div className="sm:col-span-2">
              <label
                htmlFor="address"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Endereço Completo
              </label>
              <div className="relative mt-1.5">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <MapPin className="h-4 w-4" />
                </div>
                <input
                  id="address"
                  name="address"
                  type="text"
                  disabled={isPending}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Ex: Av. Paulista, 1000 - Sala 42, Bela Vista - São Paulo / SP"
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* 🖼️ Foto de Capa da Vitrine (Hero) */}
            <div className="sm:col-span-2">
              <CoverImageUploader
                tenantId={initialData.tenantId}
                initialCoverUrl={coverImageUrl}
                onCoverChange={(newUrl) => setCoverImageUrl(newUrl)}
              />
              <input type="hidden" name="coverImageUrl" value={coverImageUrl} />
            </div>

            {/* Logotipo / Imagem de Perfil */}
            <div className="sm:col-span-2 space-y-4">
              <ImageUpload
                name="logoUrl"
                value={logoUrl}
                label="Logotipo / Imagem de Perfil do Negócio"
                description="Esta imagem aparecerá em destaque no topo da sua página pública e nos links de compartilhamento."
                folder="logos"
                aspectRatio="square"
                disabled={isPending}
              />

              {/* Galeria Visual de Fotos Importadas do Google (place_photos) */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-100 text-teal-800">
                      <ImageIcon className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        Galeria de Fotos do Local ({placePhotos.length} fotos)
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Clique em qualquer imagem para defini-la como logotipo principal da sua página.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddPhotoInput(!showAddPhotoInput)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition shadow-2xs self-start sm:self-auto"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Adicionar Foto por URL</span>
                  </button>
                </div>

                {/* Input para adicionar nova foto por URL */}
                {showAddPhotoInput && (
                  <div className="flex items-center gap-2 p-3 bg-white rounded-xl border border-slate-200 shadow-2xs animate-in fade-in duration-150">
                    <input
                      type="url"
                      value={newPhotoUrl}
                      onChange={(e) => setNewPhotoUrl(e.target.value)}
                      placeholder="Cole o link da foto (https://...)"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomPhoto}
                      className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 transition"
                    >
                      Inserir
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAddPhotoInput(false)}
                      className="rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                    >
                      Cancelar
                    </button>
                  </div>
                )}

                {/* Grid Visual de Miniaturas */}
                {placePhotos.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400 italic">
                    Nenhuma foto importada ainda. Sincronize com o Google Meu Negócio acima para carregar as fotos oficiais.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                    {placePhotos.map((photo, idx) => {
                      const isCurrentLogo = logoUrl === photo;
                      const isCurrentCover = coverImageUrl === photo;
                      return (
                        <div
                          key={idx}
                          className={`group relative overflow-hidden rounded-xl border-2 transition ${
                            isCurrentLogo || isCurrentCover
                              ? "border-teal-600 ring-2 ring-teal-600/30 shadow-sm"
                              : "border-slate-200 hover:border-slate-300"
                          } bg-white aspect-square`}
                        >
                          {/* Imagem */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo}
                            alt={`Foto ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />

                          {/* Badges */}
                          <div className="absolute top-1.5 left-1.5 flex flex-col gap-1">
                            {isCurrentLogo && (
                              <div className="rounded-md bg-teal-700 px-2 py-0.5 text-[9px] font-black uppercase text-white shadow-xs flex items-center gap-1">
                                <Crown className="h-3 w-3" />
                                <span>Logo</span>
                              </div>
                            )}
                            {isCurrentCover && (
                              <div className="rounded-md bg-amber-600 px-2 py-0.5 text-[9px] font-black uppercase text-white shadow-xs flex items-center gap-1">
                                <Sparkles className="h-3 w-3" />
                                <span>Capa</span>
                              </div>
                            )}
                          </div>

                          {/* Overlay com Ações */}
                          <div className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 transition flex flex-col items-center justify-center gap-1.5 p-2 backdrop-blur-2xs">
                            {!isCurrentLogo && (
                              <button
                                type="button"
                                onClick={() => handleSetAsLogo(photo)}
                                className="w-full rounded-lg bg-white/95 py-1 text-[10px] font-bold text-slate-900 shadow-2xs hover:bg-white transition"
                              >
                                Usar como Logo
                              </button>
                            )}
                            {!isCurrentCover && (
                              <button
                                type="button"
                                onClick={() => setCoverImageUrl(photo)}
                                className="w-full rounded-lg bg-teal-600/95 py-1 text-[10px] font-bold text-white shadow-2xs hover:bg-teal-700 transition"
                              >
                                Usar como Capa
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemovePhoto(idx)}
                              className="w-full rounded-lg bg-red-600/90 py-1 text-[10px] font-bold text-white shadow-2xs hover:bg-red-700 transition flex items-center justify-center gap-1"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Remover</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 1. Descrição Curta / Headline do Topo */}
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="description"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  Headline / Chamada do Topo (Hero)
                </label>
                <span className="text-[11px] text-slate-400">
                  {description.length}/500 caracteres
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Frase de destaque exibida logo abaixo do título principal no topo da sua vitrine pública.
              </p>
              <div className="relative mt-1.5">
                <textarea
                  id="description"
                  name="description"
                  rows={2}
                  maxLength={500}
                  disabled={isPending}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex: Especialistas em Câmbio, Direção Hidráulica e Embreagens com garantia e qualidade comprovada."
                  className="block w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
              </div>
            </div>

            {/* 2. Sobre a Empresa / Apresentação Completa */}
            <div className="sm:col-span-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="editorialSummary"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700 flex items-center gap-1.5"
                >
                  <FileText className="h-3.5 w-3.5 text-teal-700" />
                  <span>Sobre a Empresa & Apresentação Detalhada</span>
                </label>
                <span className="text-[11px] text-slate-400">
                  {editorialSummary.length}/3000 caracteres
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Texto institucional completo exibido na seção &ldquo;Sobre o Estabelecimento&rdquo;. Pré-preenchido pelo resumo editorial do Google Maps.
              </p>
              <div className="relative mt-1.5">
                <textarea
                  id="editorialSummary"
                  name="editorialSummary"
                  rows={4}
                  maxLength={3000}
                  disabled={isPending}
                  value={editorialSummary}
                  onChange={(e) => setEditorialSummary(e.target.value)}
                  placeholder="Conte a história do estabelecimento, diferenciais, tradição na região, equipamentos e atendimento..."
                  className="block w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bloco 2: Catálogo de Serviços do Estabelecimento */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800 ring-1 ring-teal-600/20">
                <Scissors className="h-3 w-3 text-teal-700" />
                <span>Catálogo de Serviços</span>
              </div>
              <h3 className="mt-1.5 text-base font-bold text-slate-900">
                Serviços Cadastrados no Estabelecimento
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Os serviços abaixo aparecem no catálogo e no formulário de agendamento online da sua vitrine pública.
              </p>
            </div>

            <Link
              href="/admin/servicos"
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 shadow-sm transition"
            >
              <span>Gerenciar / Criar Serviços</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Listagem Rápida de Serviços */}
          {services && services.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((srv) => (
                <div
                  key={srv.id}
                  className={`rounded-xl border p-4 transition ${
                    srv.is_active
                      ? "border-slate-200 bg-slate-50/70"
                      : "border-slate-200 bg-slate-100/60 opacity-60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 truncate">
                      {srv.name}
                    </h4>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold ${
                        srv.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {srv.is_active ? "Ativo" : "Inativo"}
                    </span>
                  </div>

                  {srv.description && (
                    <p className="mt-1 text-[11px] text-slate-500 line-clamp-2">
                      {srv.description}
                    </p>
                  )}

                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2.5 text-xs">
                    {srv.price !== null && srv.price !== undefined && Number(srv.price) > 0 ? (
                      <span className="font-extrabold text-teal-800 flex items-center gap-1">
                        <DollarSign className="h-3.5 w-3.5 text-teal-600" />
                        {formatCurrency(Number(srv.price))}
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        Sob Consulta
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500 font-medium flex items-center gap-1">
                      <Clock className="h-3 w-3 text-slate-400" />
                      {srv.duration_minutes} min
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border-2 border-dashed border-slate-200 p-8 text-center space-y-2">
              <Scissors className="mx-auto h-8 w-8 text-slate-400" />
              <p className="text-xs font-bold text-slate-700">
                Nenhum serviço cadastrado no momento
              </p>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                Adicione serviços com valores e duração para que os clientes possam agendar diretamente pela vitrine pública.
              </p>
              <Link
                href="/admin/servicos"
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-800 transition shadow-2xs mt-2"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Cadastrar Primeiro Serviço</span>
              </Link>
            </div>
          )}
        </div>

        {/* Bloco 3: Google Reviews & Prova Social */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-600/20">
                <Star className="h-3 w-3 fill-current text-amber-500" />
                <span>Google Business Profile & Avaliações</span>
              </div>
              <h3 className="mt-1.5 text-base font-bold text-slate-900">
                Configurações da Nota & Prova Social
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ajuste a nota e quantidade de avaliações exibidas no card oficial do Google Maps.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsQrModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-xs transition cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>Gerar Placa QR Code (Avaliação Google)</span>
              </button>

              <Link
                href="/admin/avaliacoes"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition"
              >
                <span>Gerenciar Comentários</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <GoogleReviewQrDisplayModal
            isOpen={isQrModalOpen}
            onClose={() => setIsQrModalOpen(false)}
            companyName={companyName || initialData.companyName}
            tenantSlug={initialData.slug}
            tenantNiche={selectedNiche || initialData.themeNiche}
            logoUrl={logoUrl || initialData.logoUrl}
            googlePlaceId={initialData.googlePlaceId}
            googleReviewUrl={googleReviewUrl}
            googleMapsUrl={googleInput}
            primaryColor={primaryColor}
          />

          <div className="grid gap-6 sm:grid-cols-3">
            {/* Link Google Maps */}
            <div className="sm:col-span-3">
              <label
                htmlFor="googleMapsUrl"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                URL Completa do Google Maps (Opcional)
              </label>
              <input
                id="googleMapsUrl"
                name="googleMapsUrl"
                type="text"
                value={googleInput}
                onChange={(e) => setGoogleInput(e.target.value)}
                placeholder="Ex: https://maps.app.goo.gl/..."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            {/* Link Direto de Avaliação Google */}
            <div className="sm:col-span-3">
              <label
                htmlFor="googleReviewUrl"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Link Direto de Avaliação Google (g.page/r/.../review)
              </label>
              <input
                id="googleReviewUrl"
                name="googleReviewUrl"
                type="url"
                value={googleReviewUrl}
                onChange={(e) => setGoogleReviewUrl(e.target.value)}
                placeholder="Ex: https://g.page/r/.../review ou https://search.google.com/local/writereview?placeid=..."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Usado automaticamente na tela de confirmação da comanda do cliente e no disparo de avaliação pelo WhatsApp no monitor de pedidos.
              </p>
            </div>

            {/* Bloco "Faça seu Agendamento" na Vitrine Pública */}
            <div className="sm:col-span-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-teal-600 shrink-0" />
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-800">
                      Exibir bloco &apos;Faça seu Agendamento&apos; na vitrine pública
                    </p>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Recomendado para barbearias e clínicas. Para oficinas automotivas, recomenda-se deixar desativado para priorizar orçamentos via WhatsApp e expandir o Catálogo de Serviços.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0 pt-0.5">
                  <input
                    type="hidden"
                    name="showBookingWidget"
                    value={showBookingWidget ? "true" : "false"}
                  />
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showBookingWidget}
                    onClick={() => setShowBookingWidget((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 ${
                      showBookingWidget ? "bg-teal-600" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        showBookingWidget ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                  <span className="text-xs font-bold text-slate-800">
                    {showBookingWidget ? "Ativado" : "Desativado"}
                  </span>
                </label>
              </div>
            </div>

            {/* Taxa de Serviço (Garçom - 10% Opcional) */}
            <div className="sm:col-span-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Taxa de Serviço (Garçom)
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Exibe a taxa opcional no extrato da conta da mesa e pré-marca o cálculo no fechamento.
                  </p>
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="hidden"
                    name="serviceFeeEnabled"
                    value={serviceFeeEnabled ? "true" : "false"}
                  />
                  <input
                    type="checkbox"
                    checked={serviceFeeEnabled}
                    onChange={(e) => setServiceFeeEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span className="text-xs font-bold text-slate-800">
                    Cobrar Taxa de Serviço (Garçom)
                  </span>
                </label>
              </div>

              <div className="max-w-xs">
                <label
                  htmlFor="serviceFeePercent"
                  className="block text-[11px] font-semibold text-slate-700"
                >
                  Percentual da Taxa (%)
                </label>
                <input
                  id="serviceFeePercent"
                  name="serviceFeePercent"
                  type="number"
                  min={0}
                  max={50}
                  step={1}
                  value={serviceFeePercent}
                  onChange={(e) => setServiceFeePercent(Number(e.target.value))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Nota do Google */}
            <div>
              <label
                htmlFor="rating"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Nota Média no Google (Opcional)
              </label>
              <input
                id="rating"
                name="rating"
                type="number"
                step="0.1"
                min="0"
                max="5"
                placeholder="Deixe vazio se não tiver ficha"
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            {/* Quantidade de Avaliações */}
            <div>
              <label
                htmlFor="reviewCount"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
              >
                Total de Avaliações Google (Opcional)
              </label>
              <input
                id="reviewCount"
                name="reviewCount"
                type="number"
                min="0"
                placeholder="0"
                value={reviewCount}
                onChange={(e) => setReviewCount(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            {/* Badge Preview */}
            <div className="flex flex-col justify-end">
              {Number(rating) > 0 || Number(reviewCount) > 0 ? (
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-700">
                  <span className="font-black text-slate-900 text-sm">
                    {Number(rating) > 0 ? Number(rating).toFixed(1) : "5.0"}★
                  </span>
                  <span className="text-[11px] text-slate-500 font-medium">
                    ({Number(reviewCount) || 0} avaliações no site)
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 border border-dashed border-slate-300 p-2.5 text-[11px] text-slate-500 font-medium">
                  <span>Sem ficha Google — selos de avaliações ficam ocultos na vitrine</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bloco 4: Motor de Templates & Identidade Visual */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-8">
          <div className="border-b border-slate-100 pb-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800 ring-1 ring-teal-600/20">
              <Layers className="h-3 w-3" />
              <span>Motor de Templates & Identidade Visual</span>
            </div>
            <h3 className="mt-1.5 text-base font-bold text-slate-900">
              Configuração Visual da Vitrine Pública
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalize a experiência do seu cliente definindo a estrutura arquitetônica do site, o nicho de mercado e a cor principal de destaque da sua marca.
            </p>
          </div>

          {/* ETAPA A - SELEÇÃO DE TEMPLATE (ESTILO VISUAL DO SITE) */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                  <span>Etapa A</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 mt-1">
                  Seleção de Template (Estilo Visual do Site)
                </h4>
                <p className="text-xs text-slate-500">
                  Escolha um dos 4 designs base para estruturar a vitrine pública do seu negócio.
                </p>
              </div>
              <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200/60 self-start sm:self-auto">
                Template Ativo: {selectedTemplate.toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {TEMPLATE_OPTIONS.map((tmpl) => {
                const isSelected = selectedTemplate === tmpl.id;
                const Icon = tmpl.icon;
                return (
                  <div
                    key={tmpl.id}
                    onClick={() => setSelectedTemplate(tmpl.id)}
                    className={`relative flex flex-col justify-between rounded-2xl border-2 p-5 cursor-pointer transition-all text-left ${
                      isSelected
                        ? "border-teal-600 bg-teal-50/40 ring-2 ring-teal-600/20 shadow-md scale-[1.01]"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70 shadow-xs"
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Top Header do Card */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span
                            className={`p-2.5 rounded-xl transition shadow-2xs flex items-center justify-center shrink-0 ${
                              isSelected
                                ? "bg-teal-600 text-white"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            <Icon className="h-5 w-5" />
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <h5 className="text-sm font-extrabold tracking-tight text-slate-900">
                                {tmpl.title}
                              </h5>
                              <span className="rounded-md bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 uppercase">
                                {tmpl.tagline}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Botão de rádio / check visível */}
                        <div
                          className={`h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                            isSelected
                              ? "border-teal-600 bg-teal-600 text-white"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {isSelected && <Check className="h-3.5 w-3.5 stroke-[3] text-white" />}
                        </div>
                      </div>

                      {/* Descrição / Subtítulo */}
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {tmpl.description}
                      </p>

                      {/* Badges de Atributos */}
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {tmpl.badges.map((b) => (
                          <span
                            key={b}
                            className="text-[10px] font-medium text-slate-600 bg-slate-100/80 border border-slate-200/60 rounded-md px-2 py-0.5"
                          >
                            {b}
                          </span>
                        ))}
                      </div>

                      {/* Linha sutil: Ideal para */}
                      <div className="pt-2.5 border-t border-slate-100 flex items-start gap-1.5 text-[11px] leading-relaxed">
                        <span className="font-bold text-slate-700 shrink-0">Ideal para:</span>
                        <span className="text-slate-600">{tmpl.idealFor}</span>
                      </div>
                    </div>

                    {isSelected && (
                      <div className="mt-4 pt-2.5 border-t border-teal-200/60 flex items-center gap-1.5 text-[11px] font-bold text-teal-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Selecionado para a Vitrine</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* ETAPA B - NICHO & PALETA DE CORES */}
          <div className="border-t border-slate-100 pt-7 space-y-7">
            <div className="border-b border-slate-100 pb-4">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-700">
                <span>Etapa B</span>
              </div>
              <h4 className="text-sm font-bold text-slate-900 mt-1">
                Nicho & Paleta de Cores
              </h4>
              <p className="text-xs text-slate-500">
                Ajuste o nicho operacional do negócio e selecione a cor primária de destaque.
              </p>
            </div>

            {/* B.1: Nicho do Negócio */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Tema da Vitrine por Nicho
                </label>
                <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                  Tema Selecionado: {NICHE_OPTIONS.find((n) => n.id === selectedNiche)?.name || "Padrão"}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {NICHE_OPTIONS.map((niche) => {
                  const isSelected =
                    selectedNiche === niche.id ||
                    (selectedNiche === "automotive" && niche.id === "automotivo") ||
                    (selectedNiche === "automotivo" && niche.id === "automotive") ||
                    (selectedNiche === "restaurant" && niche.id === "gastronomia") ||
                    (selectedNiche === "gastronomia" && niche.id === "restaurant");
                  const isPet = niche.id === "petshop";
                  const isSweet = niche.id === "confeitaria";
                  const isAuto = niche.id === "automotive" || niche.id === "automotivo";
                  const isRest = niche.id === "restaurant" || niche.id === "gastronomia";
                  return (
                    <button
                      key={niche.id}
                      type="button"
                      onClick={() => handleNicheChange(niche.id)}
                      className={`group relative flex flex-col items-center justify-between p-4 rounded-2xl border-2 text-center transition cursor-pointer ${
                        isSelected
                          ? isAuto
                            ? "border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/30 shadow-md scale-[1.02]"
                            : isRest
                            ? "border-red-600 bg-orange-50/70 ring-2 ring-red-500/30 shadow-md scale-[1.02]"
                            : isPet
                            ? "border-amber-500 bg-amber-50/70 ring-2 ring-amber-500/30 shadow-md scale-[1.02]"
                            : isSweet
                            ? "border-rose-500 bg-rose-50/70 ring-2 ring-rose-500/30 shadow-md scale-[1.02]"
                            : "border-teal-600 bg-teal-50/40 ring-2 ring-teal-600/20 shadow-sm"
                          : isAuto
                          ? "border-slate-200 bg-slate-50/50 hover:border-blue-300 hover:bg-blue-50/30"
                          : isRest
                          ? "border-amber-200/80 bg-[#FAF7F2]/80 hover:border-orange-300 hover:bg-[#FAF7F2]"
                          : isPet
                          ? "border-amber-200 bg-amber-50/20 hover:border-amber-300 hover:bg-amber-50/40"
                          : isSweet
                          ? "border-rose-200 bg-rose-50/20 hover:border-rose-300 hover:bg-rose-50/40"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50"
                      }`}
                    >
                      {niche.isNew && (
                        <span className={`absolute -top-2.5 right-2 rounded-full text-white text-[9px] font-black px-2 py-0.5 shadow-xs uppercase tracking-wider ${
                          isAuto
                            ? "bg-gradient-to-r from-blue-600 to-sky-600"
                            : isRest
                            ? "bg-gradient-to-r from-red-600 to-orange-500"
                            : isSweet
                            ? "bg-gradient-to-r from-rose-500 to-pink-500"
                            : "bg-gradient-to-r from-amber-500 to-orange-500"
                        }`}>
                          Destaque
                        </span>
                      )}

                      <div className="flex flex-col items-center gap-2">
                        <span className="text-3xl p-2 rounded-xl bg-slate-100 group-hover:scale-105 transition-transform flex items-center justify-center">
                          {isAuto ? (
                            <span className="relative flex items-center justify-center">
                              {niche.icon}
                              <Cog className="h-4 w-4 absolute -bottom-1 -right-1 text-blue-600 animate-gear-spin" />
                            </span>
                          ) : isRest ? (
                            <span className="relative flex items-center justify-center">
                              {niche.icon}
                              <Flame className="h-4 w-4 absolute -bottom-1 -right-1 text-red-500 animate-flame-flicker" />
                            </span>
                          ) : isPet ? (
                            <span className="relative flex items-center justify-center">
                              {niche.icon}
                              <Dog className="h-4 w-4 absolute -bottom-1 -right-1 text-amber-600 animate-tail-wag" />
                            </span>
                          ) : isSweet ? (
                            <span className="relative flex items-center justify-center">
                              {niche.icon}
                              <Cake className="h-4 w-4 absolute -bottom-1 -right-1 text-rose-500 animate-sweet-float" />
                            </span>
                          ) : (
                            niche.icon
                          )}
                        </span>
                        <span className="text-xs font-bold text-slate-900">
                          {niche.name}
                        </span>
                        <span className="text-[10px] text-slate-500 line-clamp-2 leading-tight">
                          {niche.desc}
                        </span>
                      </div>

                      <div
                        className={`mt-3 h-4 w-4 rounded-full border-2 flex items-center justify-center transition ${
                          isSelected
                            ? isAuto
                              ? "border-blue-600 bg-blue-600 text-white"
                              : isRest
                              ? "border-red-600 bg-red-600 text-white"
                              : isPet
                              ? "border-amber-600 bg-amber-600 text-white"
                              : isSweet
                              ? "border-rose-600 bg-rose-600 text-white"
                              : "border-teal-600 bg-teal-600 text-white"
                            : "border-slate-300 bg-white"
                        }`}
                      >
                        {isSelected && <Check className="h-2.5 w-2.5 stroke-[3] text-white" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Banner Interativo de Destaque quando o tema Automotivo & Mecânica está ativo */}
              {(selectedNiche === "automotive" || selectedNiche === "automotivo") && (
                <div className="rounded-2xl border border-blue-300/80 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-slate-100 p-4 shadow-md space-y-2 mt-3 animate-fadeIn">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                        <CarFront className="h-4 w-4" />
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-white flex items-center gap-1.5">
                          <span>Tema Automotivo & Mecânica Ativado com Sucesso!</span>
                          <span className="inline-flex items-center rounded-full bg-blue-500/20 border border-blue-400/30 px-2 py-0.5 text-[10px] font-extrabold text-blue-300">
                            Oficinas & Autopeças | Linhas Técnicas
                          </span>
                        </h5>
                        <p className="text-[11px] text-slate-300/90">
                          Fundo técnico/neutro com acentos em azul automotivo (#2563eb) e detalhes metálicos/grafite, ícones de CarFront, Wrench, Gauge, Cog e Disc, com engrenagens em rotação suave nas margens.
                        </p>
                      </div>
                    </div>

                    {/* 5 Ícones Lucide com Microanimações */}
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700 shadow-2xs">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-200" title="Veículo & Linhas Técnicas">
                        <CarFront className="h-4 w-4 text-blue-400" />
                        <span>Carro</span>
                      </div>
                      <span className="text-slate-600">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-200" title="Chave & Ferramentas">
                        <Wrench className="h-4 w-4 text-orange-400 animate-wrench-tilt" />
                        <span>Chave</span>
                      </div>
                      <span className="text-slate-600">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-200" title="Diagnóstico Computadorizado">
                        <Gauge className="h-4 w-4 text-sky-400 animate-gauge-needle" />
                        <span>Gauge</span>
                      </div>
                      <span className="text-slate-600">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-200" title="Engrenagem Industrial">
                        <Cog className="h-4 w-4 text-blue-400 animate-gear-spin" />
                        <span>Engrenagem</span>
                      </div>
                      <span className="text-slate-600">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-200" title="Disco de Freio">
                        <Disc className="h-4 w-4 text-slate-300 animate-disc-spin" />
                        <span>Disco</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Banner Interativo de Destaque quando o tema Restaurantes & Gastronomia está ativo */}
              {(selectedNiche === "restaurant" || selectedNiche === "gastronomia") && (
                <div className="rounded-2xl border border-orange-300/80 bg-gradient-to-r from-[#FAF7F2] via-orange-50/80 to-[#FAF7F2] p-4 shadow-xs space-y-2 mt-3 animate-fadeIn">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600 text-white shadow-xs">
                        <UtensilsCrossed className="h-4 w-4 animate-culinary-float" />
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                          <span>Tema Restaurantes & Gastronomia Ativado com Sucesso!</span>
                          <span className="inline-flex items-center rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-extrabold text-orange-950 border border-orange-200">
                            Bares & Restaurantes | Apetite & Experiência
                          </span>
                        </h5>
                        <p className="text-[11px] text-stone-700/90">
                          Fundo em linho/creme aconchegante (#FAF7F2), botões em vermelho brasa / âmbar quente, cards estilo cardápio moderno, talheres cruzados, chamas sutis e faíscas gastronômicas.
                        </p>
                      </div>
                    </div>

                    {/* 5 Ícones Lucide com Microanimações */}
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/90 border border-amber-200/80 shadow-2xs">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-stone-900" title="Talheres Cruzados">
                        <UtensilsCrossed className="h-4 w-4 text-stone-800 animate-culinary-float" />
                        <span>Talheres</span>
                      </div>
                      <span className="text-amber-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-stone-900" title="Fogo de Brasa">
                        <Flame className="h-4 w-4 text-red-600 animate-flame-flicker" />
                        <span>Chama</span>
                      </div>
                      <span className="text-amber-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-stone-900" title="Carta de Vinhos">
                        <Wine className="h-4 w-4 text-red-800 animate-culinary-float" />
                        <span>Vinho</span>
                      </div>
                      <span className="text-amber-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-stone-900" title="Prato Quente / Sopa">
                        <Soup className="h-4 w-4 text-orange-700 animate-steam-drift" />
                        <span>Sopa</span>
                      </div>
                      <span className="text-amber-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-stone-900" title="Cafeteria & Sobremesa">
                        <Coffee className="h-4 w-4 text-stone-800 animate-steam-drift" />
                        <span>Café</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Banner Interativo de Destaque quando o tema Pet Shop está ativo */}
              {selectedNiche === "petshop" && (
                <div className="rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 via-orange-50/70 to-amber-50 p-4 shadow-xs space-y-2 mt-3 animate-fadeIn">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                        <Dog className="h-4 w-4 animate-tail-wag" />
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                          <span>Tema Pet Shop Ativado com Sucesso!</span>
                          <span className="inline-flex items-center rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                            Aconchegante & Lúdico
                          </span>
                        </h5>
                        <p className="text-[11px] text-amber-800/90">
                          Paleta quente em tons de âmbar e laranja suave, fundo claro aconchegante, ícones temáticos da Lucide e microanimações sutis na vitrine pública.
                        </p>
                      </div>
                    </div>

                    {/* 4 Ícones Lucide com Microanimações */}
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 border border-amber-200/80 shadow-2xs">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-amber-900" title="Balanço estilo rabo abanando">
                        <Dog className="h-4 w-4 text-amber-600 animate-tail-wag" />
                        <span>Cão</span>
                      </div>
                      <span className="text-amber-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-amber-900" title="Patinha flutuante">
                        <Cat className="h-4 w-4 text-amber-700 animate-paw-float" />
                        <span>Gato</span>
                      </div>
                      <span className="text-amber-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-amber-900" title="Petisco / Mimo">
                        <Bone className="h-4 w-4 text-amber-600 animate-tail-wag" />
                        <span>Osso</span>
                      </div>
                      <span className="text-amber-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-amber-900" title="Pegadinhas suaves decorativas">
                        <PawPrint className="h-4 w-4 text-amber-700 animate-paw-pulse" />
                        <span>Patinhas</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Banner Interativo de Destaque quando o tema Confeitaria & Bolos está ativo */}
              {selectedNiche === "confeitaria" && (
                <div className="rounded-2xl border border-rose-300/80 bg-gradient-to-r from-rose-50 via-pink-50/70 to-rose-50 p-4 shadow-xs space-y-2 mt-3 animate-fadeIn">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-rose-500 text-white shadow-xs">
                        <Cake className="h-4 w-4 animate-sweet-float" />
                      </div>
                      <div>
                        <h5 className="text-xs font-bold text-rose-950 flex items-center gap-1.5">
                          <span>Tema Confeitaria & Bolos Ativado com Sucesso!</span>
                          <span className="inline-flex items-center rounded-full bg-rose-200/80 px-2 py-0.5 text-[10px] font-extrabold text-rose-900">
                            Doce & Apetitoso
                          </span>
                        </h5>
                        <p className="text-[11px] text-rose-800/90">
                          Paleta apetitosa em rosa doce (#f43f5e), calda de chocolate e baunilha (#fffdf9), botões arredondados e confeitos flutuantes na vitrine.
                        </p>
                      </div>
                    </div>

                    {/* 4 Ícones Lucide com Microanimações */}
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/80 border border-rose-200/80 shadow-2xs">
                      <div className="flex items-center gap-1 text-[11px] font-bold text-rose-900" title="Bolo de Festa Decorado">
                        <Cake className="h-4 w-4 text-rose-600 animate-sweet-float" />
                        <span>Bolo</span>
                      </div>
                      <span className="text-rose-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-rose-900" title="Cookie & Doces Gourmet">
                        <Cookie className="h-4 w-4 text-amber-700 animate-sparkle-twinkle" />
                        <span>Cookie</span>
                      </div>
                      <span className="text-rose-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-rose-900" title="Cereja / Frutas Nobres">
                        <Cherry className="h-4 w-4 text-rose-600 animate-sweet-float" />
                        <span>Cereja</span>
                      </div>
                      <span className="text-rose-300">•</span>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-rose-900" title="Toque Especial / Brilho">
                        <Sparkles className="h-4 w-4 text-amber-500 animate-sparkle-twinkle" />
                        <span>Brilho</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* B.2: Seletor de Cor Principal */}
            <div className="space-y-4 pt-4 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Seletor de Cor Principal
                </label>
                <p className="text-xs text-slate-500 mt-0.5">
                  Botões circulares com paletas pré-definidas ou escolha qualquer tom no seletor nativo.
                </p>
              </div>

              {/* Botões Circulares de Presets */}
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                {BRAND_COLOR_PRESETS.map((preset) => {
                  const isSelected =
                    primaryColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => handleColorChange(preset.hex)}
                      className={`group flex items-center gap-2.5 px-3 py-2 rounded-xl border transition cursor-pointer ${
                        isSelected
                          ? "border-slate-900 bg-slate-900/5 ring-2 ring-slate-900/20 shadow-xs"
                          : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      <div
                        className="h-7 w-7 rounded-full shadow-inner ring-1 ring-black/10 flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: preset.hex }}
                      >
                        {isSelected && <Check className="h-4 w-4 stroke-[3] drop-shadow-xs" />}
                      </div>
                      <span className="text-xs font-bold text-slate-800">
                        {preset.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Input Nativo de Cor + Código HEX */}
              <div className="grid gap-6 sm:grid-cols-2 pt-2">
                <div>
                  <label
                    htmlFor="primaryColor"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                  >
                    Seletor de Cor Nativo & Código HEX
                  </label>
                  <div className="mt-1.5 flex items-center gap-3">
                    <div className="relative flex h-11 w-14 shrink-0 items-center justify-center rounded-xl border border-slate-300 overflow-hidden shadow-xs cursor-pointer">
                      <input
                        type="color"
                        value={primaryColor}
                        onChange={(e) => handleColorChange(e.target.value)}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        title="Clique para abrir o seletor nativo de cores"
                      />
                      <div
                        className="h-full w-full"
                        style={{ backgroundColor: primaryColor }}
                      />
                    </div>

                    <input
                      id="primaryColor"
                      name="primaryColor"
                      type="text"
                      value={primaryColor}
                      onChange={(e) => handleColorChange(e.target.value)}
                      maxLength={7}
                      placeholder="#0d9488"
                      className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 shadow-2xs"
                    />
                  </div>
                </div>

                {/* Pré-visualização dos Elementos com a cor */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Pré-visualização da Cor Ativa
                  </span>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-white shadow-2xs"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <Sparkles className="h-3 w-3" />
                      Destaque
                    </span>

                    <div
                      className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold text-white shadow-sm"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Agendar Horário
                    </div>

                    <div className="flex items-center gap-0.5" style={{ color: primaryColor }}>
                      <Star className="h-4 w-4 fill-current" />
                      <Star className="h-4 w-4 fill-current" />
                      <Star className="h-4 w-4 fill-current" />
                      <Star className="h-4 w-4 fill-current" />
                      <Star className="h-4 w-4 fill-current" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bloco 5: Comodidades & Atributos do Google Maps */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-8">
          <div className="border-b border-slate-100 pb-5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-600/20">
              <Sparkles className="h-3 w-3 text-emerald-600" />
              <span>Google Maps — Sobre o Espaço</span>
            </div>
            <h3 className="mt-1.5 text-base font-bold text-slate-900">
              Comodidades, Atributos & Diferenciais
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Destaque comodidades, opções de atendimento, cardápio e estilo do seu espaço. Esses itens aparecem na vitrine pública com badges modernos e otimizam sua relevância para SEO Local.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {ATTRIBUTE_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const currentValues = (businessAttributes[cat.key as keyof BusinessAttributes] || []) as string[];
              const allItems = Array.from(new Set([...cat.presets, ...currentValues]));

              return (
                <div
                  key={cat.key}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-slate-50/50 p-5 hover:border-slate-300 transition"
                >
                  <div className="space-y-4">
                    {/* Cabeçalho da Categoria */}
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-emerald-700 shadow-xs border border-slate-200">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-slate-900">
                          {cat.title}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {cat.subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Chips / Toggles Grid */}
                    <div className="flex flex-wrap gap-2 pt-1">
                      {allItems.map((item) => {
                        const isSelected = currentValues.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => handleToggleAttribute(cat.key, item)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition cursor-pointer border ${
                              isSelected
                                ? "bg-emerald-600 text-white border-emerald-700 shadow-xs font-semibold"
                                : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-100/80"
                            }`}
                          >
                            {isSelected ? (
                              <Check className="h-3.5 w-3.5 text-white stroke-[2.5]" />
                            ) : (
                              <span className="h-2 w-2 rounded-full bg-slate-300 mr-0.5" />
                            )}
                            <span>{item}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Campo para adicionar atributo customizado */}
                  <div className="mt-5 pt-4 border-t border-slate-200/70">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={customAttributeInputs[cat.key] || ""}
                        onChange={(e) =>
                          setCustomAttributeInputs((prev) => ({
                            ...prev,
                            [cat.key]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomAttribute(cat.key);
                          }
                        }}
                        placeholder={`Adicionar outro em "${cat.title.split("/")[0].trim()}"...`}
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600 shadow-2xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCustomAttribute(cat.key)}
                        className="inline-flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 transition cursor-pointer shrink-0 shadow-2xs"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Adicionar</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Botão de Ação com Feedback de Loading */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-bold text-white shadow-md hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 transition"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Salvando configurações...</span>
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                <span>Salvar Todas as Alterações</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

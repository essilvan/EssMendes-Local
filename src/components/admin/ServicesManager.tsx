"use client";

import { useState, useEffect, useTransition, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  createServiceAction,
  updateServiceAction,
  toggleServiceStatusAction,
  deleteServiceAction,
  uploadServicePhotoAction,
  generateServiceSeoDetailsAction,
} from "@/services/service.actions";
import { parseServiceTags } from "@/utils/service-editorial";
import { createClient } from "@/lib/supabase/client";
import {
  Scissors,
  Plus,
  Edit2,
  Trash2,
  Clock as ClockIcon,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  ToggleLeft,
  ToggleRight,
  Image as ImageIcon,
  Camera,
  ClipboardPaste,
  Copy,
  Check,
  Sparkles,
  Tag,
} from "lucide-react";

/**
 * Comprime imagem client-side via Canvas (máx 1280px, WebP com fallback JPEG)
 * antes do envio para o bucket `establishment-photos` na pasta `services/{tenantId}/`.
 */
async function compressServiceImageViaCanvas(
  file: File,
  maxWidth = 1280,
  quality = 0.78
): Promise<{ blob: Blob; ext: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler arquivo de imagem."));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Arquivo de imagem inválido."));
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ blob: file, ext: "jpg", mimeType: file.type || "image/jpeg" });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (webpBlob) => {
            if (webpBlob && webpBlob.type === "image/webp") {
              resolve({ blob: webpBlob, ext: "webp", mimeType: "image/webp" });
              return;
            }
            canvas.toBlob(
              (jpegBlob) => {
                if (!jpegBlob) {
                  resolve({ blob: file, ext: "jpg", mimeType: file.type || "image/jpeg" });
                  return;
                }
                resolve({ blob: jpegBlob, ext: "jpg", mimeType: "image/jpeg" });
              },
              "image/jpeg",
              quality
            );
          },
          "image/webp",
          quality
        );
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export interface ServiceItem {
  id: string;
  name: string;
  description: string | null;
  price: number | null;
  duration_minutes: number | null;
  show_duration?: boolean;
  image_url?: string | null;
  eyebrow?: string | null;
  tags?: string[] | null;
  is_active: boolean;
  created_at: string;
  professional?: { name?: string | null } | null;
  professionals?: { name?: string | null } | null;
  category?: { name?: string | null } | null;
  tenant?: { name?: string | null } | null;
}

interface ServicesManagerProps {
  initialServices: ServiceItem[];
  tenant?: {
    id?: string | null;
    slug?: string | null;
    name?: string | null;
    category?: string | null;
    segment?: string | null;
    template?: string | null;
    theme_niche?: string | null;
    [key: string]: any;
  } | null;
}

export function ServicesManager({ initialServices, tenant }: ServicesManagerProps) {
  const router = useRouter();
  const tenantName = tenant?.name || "Meu Negócio";
  const [services, setServices] = useState<ServiceItem[]>(initialServices);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  
  // Feedback global da página
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Erro específico dentro do modal
  const [modalError, setModalError] = useState<string | null>(null);

  // Estados da Foto Ilustrativa, Eyebrow, Tags & IA dentro do modal
  const [serviceNameInput, setServiceNameInput] = useState("");
  const [serviceEyebrowInput, setServiceEyebrowInput] = useState("");
  const [serviceDescInput, setServiceDescInput] = useState("");
  const [serviceTagsInput, setServiceTagsInput] = useState("");
  const [serviceImageUrl, setServiceImageUrl] = useState("");
  const [isGeneratingSeo, setIsGeneratingSeo] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const isUploadingPhotoRef = useRef(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [copiedPhotoPrompt, setCopiedPhotoPrompt] = useState(false);

  const serviceGalleryInputRef = useRef<HTMLInputElement>(null);
  const serviceCameraInputRef = useRef<HTMLInputElement>(null);
  const photoAreaRef = useRef<HTMLDivElement>(null);

  // Estado de carregamento geral e por item
  const [isPending, startTransition] = useTransition();
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);

  // Sincroniza initialServices caso o Server Component recarregue (ex: via router.refresh)
  useEffect(() => {
    setServices(initialServices);
  }, [initialServices]);

  // Abre modal para novo serviço
  const handleOpenCreateModal = () => {
    setEditingService(null);
    setServiceNameInput("");
    setServiceEyebrowInput("");
    setServiceDescInput("");
    setServiceTagsInput("");
    setServiceImageUrl("");
    setPhotoError(null);
    setCopiedPhotoPrompt(false);
    setModalError(null);
    setIsModalOpen(true);
  };

  // Abre modal para edição
  const handleOpenEditModal = (service: ServiceItem) => {
    setEditingService(service);
    setServiceNameInput(service.name || "");
    setServiceEyebrowInput(service.eyebrow || "");
    setServiceDescInput(service.description || "");
    setServiceTagsInput(parseServiceTags(service.tags).join(", "));
    setServiceImageUrl(service.image_url || "");
    setPhotoError(null);
    setCopiedPhotoPrompt(false);
    setModalError(null);
    setIsModalOpen(true);
  };

  // Preenche eyebrow, descrição técnica SEO e tags com Gemini
  const handleGenerateSeoDetails = async () => {
    const cleanName = serviceNameInput.trim();
    if (cleanName.length < 2) {
      setModalError("Digite o Nome do Serviço antes de preencher os detalhes SEO com IA.");
      return;
    }
    setModalError(null);
    setIsGeneratingSeo(true);
    try {
      const res = await generateServiceSeoDetailsAction({
        name: cleanName,
        description: serviceDescInput,
        businessCategory: tenant?.category || tenant?.segment || tenant?.theme_niche || null,
        tenantName,
      });
      if (!res.success || !res.data) {
        setModalError(res.error || "Não foi possível gerar os detalhes SEO no momento.");
        return;
      }
      setServiceEyebrowInput(res.data.eyebrow);
      setServiceDescInput(res.data.description);
      setServiceTagsInput(res.data.tags.join(", "));
    } catch {
      setModalError("Falha ao consultar a IA para preencher os detalhes SEO.");
    } finally {
      setIsGeneratingSeo(false);
    }
  };

  // Fecha modal
  const handleCloseModal = () => {
    setIsModalOpen(false);
    setEditingService(null);
    setPhotoError(null);
    setCopiedPhotoPrompt(false);
    setModalError(null);
  };

  /**
   * Comprime a foto via Canvas e salva em `establishment-photos` na pasta `services/{tenantId}/service-${Date.now()}.webp`
   */
  const processAndUploadServicePhoto = useCallback(
    async (file: File) => {
      if (isUploadingPhotoRef.current) return;
      if (!file.type || !file.type.startsWith("image/")) {
        setPhotoError("Selecione ou cole uma imagem válida (JPG, PNG ou WebP).");
        return;
      }

      isUploadingPhotoRef.current = true;
      setPhotoError(null);
      setIsUploadingPhoto(true);

      try {
        const { blob, ext, mimeType } = await compressServiceImageViaCanvas(file, 1280, 0.78);
        const safeTenant = String(tenant?.id || tenant?.slug || "tenant").replace(/[^a-zA-Z0-9_-]/g, "_");
        const filePath = `services/${safeTenant}/service-${Date.now()}.${ext}`;
        const compressedFile = new File([blob], `service-photo.${ext}`, { type: mimeType });

        // 1. Upload direto via Supabase Client para o bucket `establishment-photos`
        const supabase = createClient();
        const { error: clientUploadError } = await supabase.storage
          .from("establishment-photos")
          .upload(filePath, compressedFile, {
            contentType: mimeType,
            cacheControl: "3600",
            upsert: true,
          });

        if (!clientUploadError) {
          const {
            data: { publicUrl },
          } = supabase.storage.from("establishment-photos").getPublicUrl(filePath);
          if (publicUrl) {
            setPhotoError(null);
            setModalError(null);
            setServiceImageUrl(publicUrl);
            return;
          }
        }

        // 2. Fallback via Server Action autenticada
        const uploadForm = new FormData();
        uploadForm.append("file", compressedFile);
        const serverRes = await uploadServicePhotoAction(uploadForm);
        if (serverRes.success && serverRes.imageUrl) {
          setPhotoError(null);
          setModalError(null);
          setServiceImageUrl(serverRes.imageUrl);
        } else {
          setPhotoError(
            serverRes.error ||
              clientUploadError?.message ||
              "Não foi possível enviar a foto do serviço."
          );
        }
      } catch (err: any) {
        console.error("[ServicesManager] Erro ao enviar foto do serviço:", err);
        setPhotoError(err?.message || "Erro ao processar e enviar a foto.");
      } finally {
        isUploadingPhotoRef.current = false;
        setIsUploadingPhoto(false);
        if (serviceGalleryInputRef.current) serviceGalleryInputRef.current.value = "";
        if (serviceCameraInputRef.current) serviceCameraInputRef.current.value = "";
      }
    },
    [tenant?.id, tenant?.slug]
  );

  const handleServicePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processAndUploadServicePhoto(file);
  };

  const handlePastePhotoFromButton = async () => {
    if (isUploadingPhotoRef.current || isUploadingPhoto || isPending) return;
    setPhotoError(null);

    const permissionErrorMsg =
      "Permissão bloqueada pelo navegador. Clique no modal e pressione Ctrl+V diretamente.";

    if (typeof navigator === "undefined" || !navigator.clipboard?.read) {
      photoAreaRef.current?.focus();
      setPhotoError(permissionErrorMsg);
      return;
    }

    try {
      const clipboardItems = await navigator.clipboard.read();
      const preferredTypes = ["image/png", "image/jpeg", "image/webp"];
      const foundTypes: string[] = [];

      for (const clipItem of clipboardItems) {
        foundTypes.push(...clipItem.types);
        const imageTypes = [
          ...preferredTypes.filter((t) => clipItem.types.includes(t)),
          ...clipItem.types.filter(
            (t) => t.startsWith("image/") && !preferredTypes.includes(t)
          ),
        ];

        for (const matchedType of imageTypes) {
          try {
            const blob = await clipItem.getType(matchedType);
            if (blob && blob.size > 0) {
              const ext = matchedType.includes("png")
                ? "png"
                : matchedType.includes("webp")
                ? "webp"
                : "jpg";
              const pastedFile = new File(
                [blob],
                `pasted-service-${Date.now()}.${ext}`,
                { type: matchedType }
              );
              setPhotoError(null);
              await processAndUploadServicePhoto(pastedFile);
              return;
            }
          } catch {
            // tenta o próximo MIME type disponível no item
          }
        }
      }

      const uniqueTypes = Array.from(new Set(foundTypes.filter(Boolean)));
      photoAreaRef.current?.focus();
      if (uniqueTypes.length === 1 && uniqueTypes[0] === "text/plain") {
        setPhotoError(
          "A área de transferência contém texto, não uma imagem. Clique com o botão direito na foto e escolha 'Copiar imagem'."
        );
      } else if (uniqueTypes.length > 0 && uniqueTypes.every((t) => t.startsWith("text/"))) {
        setPhotoError(
          `A área de transferência contém texto (${uniqueTypes.join(", ")}), não uma imagem. Clique com o botão direito na foto e escolha 'Copiar imagem'.`
        );
      } else if (uniqueTypes.length > 0) {
        setPhotoError(
          `A área de transferência contém ${uniqueTypes.join(", ")}, não uma imagem. Clique com o botão direito na foto e escolha 'Copiar imagem'.`
        );
      } else {
        setPhotoError(
          "A área de transferência está vazia. Clique com o botão direito na foto e escolha 'Copiar imagem'."
        );
      }
    } catch (err: any) {
      photoAreaRef.current?.focus();
      const isPermissionError =
        err?.name === "NotAllowedError" ||
        err?.name === "SecurityError" ||
        /permission|denied|notallowed|blocked/i.test(String(err?.message || ""));
      if (!isPermissionError) {
        console.warn("[ServicesManager] Erro ao ler área de transferência via botão:", err);
      }
      setPhotoError(
        isPermissionError
          ? permissionErrorMsg
          : `Não foi possível ler a área de transferência (${err?.name || "erro"}). Clique no modal e pressione Ctrl+V diretamente.`
      );
    }
  };

  const handleCopyServicePhotoPrompt = async () => {
    const cleanName = serviceNameInput.trim();
    const cleanDesc = serviceDescInput.trim().replace(/\s+/g, " ");
    if (!cleanName && !cleanDesc) {
      setPhotoError("Preencha o Nome do Serviço antes de copiar o prompt da foto.");
      return;
    }

    setPhotoError(null);
    const descPart = cleanDesc ? ` - ${cleanDesc.slice(0, 220)}` : "";
    const promptText = `Crie uma fotografia realista, horizontal (16:9), bem iluminada e sem nenhum texto escrito, ilustrando exatamente este serviço automotivo: ${
      cleanName || "Serviço automotivo"
    }${descPart}. Estilo foto editorial de oficina mecânica profissional, foco nítido na peça ou serviço.`;

    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = promptText;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }

    setCopiedPhotoPrompt(true);
    setTimeout(() => setCopiedPhotoPrompt(false), 3500);
  };

  // Listener global de paste enquanto o modal de serviço estiver aberto
  useEffect(() => {
    if (!isModalOpen) return;

    const handleGlobalPaste = (e: ClipboardEvent) => {
      if (isUploadingPhotoRef.current) return;

      let imageFile: File | null = null;

      // 1. Verifica primeiro e.clipboardData.files
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          const candidate = files[i];
          if (candidate.type && candidate.type.startsWith("image/")) {
            imageFile = candidate;
            break;
          }
        }
      }

      // 2. Se não encontrou em files, percorre e.clipboardData.items
      if (!imageFile) {
        const items = e.clipboardData?.items;
        if (items && items.length > 0) {
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.kind === "file" && item.type && item.type.startsWith("image/")) {
              const extracted = item.getAsFile();
              if (extracted) {
                imageFile = extracted;
                break;
              }
            }
          }
        }
      }

      // Se houver apenas texto (sem imagem), não bloqueia o paste normal em inputs/textareas
      if (!imageFile) return;

      e.preventDefault();
      void processAndUploadServicePhoto(imageFile);
    };

    window.addEventListener("paste", handleGlobalPaste);
    return () => window.removeEventListener("paste", handleGlobalPaste);
  }, [isModalOpen, processAndUploadServicePhoto]);

  // Submissão do formulário (Criar ou Editar)
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isUploadingPhoto) {
      setModalError("Aguarde o envio da foto terminar antes de salvar o serviço.");
      return;
    }
    setModalError(null);
    const formData = new FormData(event.currentTarget);
    const cleanImageUrl = serviceImageUrl.trim();
    formData.set("imageUrl", cleanImageUrl);
    formData.set("image_url", cleanImageUrl);
    formData.set("eyebrow", serviceEyebrowInput.trim().toUpperCase());
    formData.set("tags", serviceTagsInput.trim());

    startTransition(async () => {
      let result;
      if (editingService) {
        formData.append("id", editingService.id);
        result = await updateServiceAction({}, formData);
      } else {
        result = await createServiceAction({}, formData);
      }

      if (result.error) {
        console.error("[ServicesManager] Erro retornado pela action:", result.error);
        // Exibe erro dentro do modal sem fechar
        setModalError(result.error);
      } else {
        if (editingService) {
          const rawPrice = formData.get("price")?.toString().trim();
          const parsedPrice = rawPrice && rawPrice !== "" ? Number(rawPrice.replace(",", ".")) : null;
          const rawDuration = formData.get("durationMinutes")?.toString().trim();
          const parsedDuration = rawDuration && rawDuration !== "" && Number(rawDuration) > 0 ? Number(rawDuration) : null;

          const updatedService: ServiceItem = {
            ...editingService,
            ...(result.data || {}),
            name: (result.data?.name ?? formData.get("name")?.toString().trim()) || editingService.name,
            description: result.data ? (result.data.description ?? null) : (formData.get("description")?.toString().trim() || null),
            price: result.data?.price !== undefined && result.data?.price !== null
              ? Number(result.data.price)
              : parsedPrice,
            duration_minutes: result.data?.duration_minutes !== undefined && result.data?.duration_minutes !== null
              ? (Number(result.data.duration_minutes) > 0 ? Number(result.data.duration_minutes) : null)
              : parsedDuration,
            show_duration: result.data?.show_duration !== undefined
              ? Boolean(result.data.show_duration)
              : (formData.get("showDuration") === "true" || formData.get("showDuration") === "on"),
            image_url: result.data?.image_url !== undefined
              ? result.data.image_url
              : (formData.get("imageUrl")?.toString().trim() || null),
            eyebrow: result.data?.eyebrow !== undefined
              ? result.data.eyebrow
              : (serviceEyebrowInput.trim().toUpperCase() || null),
            tags: result.data?.tags !== undefined
              ? parseServiceTags(result.data.tags)
              : parseServiceTags(serviceTagsInput),
            is_active: result.data?.is_active !== undefined
              ? Boolean(result.data.is_active)
              : (formData.get("isActive") === "true" || formData.get("isActive") === "on"),
          };

          setServices((prev) =>
            prev.map((s) => (s.id === updatedService.id ? { ...s, ...updatedService } : s))
          );
        } else if (result.data) {
          const rawPrice = formData.get("price")?.toString().trim();
          const parsedPrice = rawPrice && rawPrice !== "" ? Number(rawPrice.replace(",", ".")) : null;
          const rawDuration = formData.get("durationMinutes")?.toString().trim();
          const parsedDuration = rawDuration && rawDuration !== "" && Number(rawDuration) > 0 ? Number(rawDuration) : null;

          const newService: ServiceItem = {
            ...result.data,
            id: result.data.id,
            name: result.data.name || formData.get("name")?.toString().trim() || "Serviço",
            description: result.data.description ?? (formData.get("description")?.toString().trim() || null),
            price: result.data.price !== null && result.data.price !== undefined ? Number(result.data.price) : parsedPrice,
            duration_minutes:
              result.data.duration_minutes !== null && result.data.duration_minutes !== undefined && Number(result.data.duration_minutes) > 0
                ? Number(result.data.duration_minutes)
                : parsedDuration,
            show_duration: result.data.show_duration !== undefined ? Boolean(result.data.show_duration) : (formData.get("showDuration") === "true" || formData.get("showDuration") === "on"),
            image_url: result.data.image_url !== undefined ? result.data.image_url : (formData.get("imageUrl")?.toString().trim() || null),
            eyebrow: result.data.eyebrow !== undefined ? result.data.eyebrow : (serviceEyebrowInput.trim().toUpperCase() || null),
            tags: result.data.tags !== undefined ? parseServiceTags(result.data.tags) : parseServiceTags(serviceTagsInput),
            is_active: result.data.is_active !== undefined ? Boolean(result.data.is_active) : (formData.get("isActive") === "true" || formData.get("isActive") === "on"),
            created_at: result.data.created_at || new Date().toISOString(),
            tenant: { name: tenantName },
          };
          setServices((prev) => [newService, ...prev]);
        }

        setFeedback({
          type: "success",
          message: result.message || "Operação realizada com sucesso!",
        });
        handleCloseModal();
        router.refresh();
      }
    });
  };

  // Alternar status Ativo/Inativo
  const handleToggleStatus = (service: ServiceItem) => {
    setPendingItemId(service.id);
    setFeedback(null);

    startTransition(async () => {
      const result = await toggleServiceStatusAction(service.id, service.is_active);
      if (result.error) {
        console.error("[ServicesManager] Erro ao alternar status:", result.error);
        setFeedback({ type: "error", message: result.error });
      } else {
        setServices((prev) =>
          prev.map((s) =>
            s.id === service.id ? { ...s, is_active: !s.is_active } : s
          )
        );
        router.refresh();
      }
      setPendingItemId(null);
    });
  };

  // Excluir serviço
  const handleDelete = (serviceId: string, serviceName: string) => {
    if (
      !confirm(
        `Tem certeza que deseja excluir o serviço "${serviceName}"? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }

    setPendingItemId(serviceId);
    setFeedback(null);

    startTransition(async () => {
      const result = await deleteServiceAction(serviceId);
      if (result.error) {
        console.error("[ServicesManager] Erro ao excluir serviço:", result.error);
        setFeedback({ type: "error", message: result.error });
      } else {
        setServices((prev) => prev.filter((s) => s.id !== serviceId));
        setFeedback({
          type: "success",
          message: `Serviço "${serviceName}" excluído com sucesso.`,
        });
        router.refresh();
      }
      setPendingItemId(null);
    });
  };

  // Formatador de Moeda BRL
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(val);
  };

  // Identificar segmento do tenant
  const isTimeBasedNiche = ['barbearia', 'salao', 'estetica', 'salao_beleza', 'beleza'].some(n => 
    (tenant?.category || tenant?.segment || tenant?.template || tenant?.theme_niche || '').toLowerCase().includes(n)
  );

  return (
    <div className="space-y-6">
      
      {/* Top Action Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Catálogo de Serviços ({services.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Cadastre os serviços oferecidos com valores, tempo estimado e disponibilidade.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreateModal}
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600 disabled:opacity-60 transition"
        >
          <Plus className="h-4 w-4" />
          <span>Adicionar Novo Serviço</span>
        </button>
      </div>

      {/* Global Feedback Messages */}
      {feedback && (
        <div
          className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          )}
          <div className="flex-1">
            <p className="font-semibold">
              {feedback.type === "success" ? "Sucesso" : "Erro na Operação"}
            </p>
            <p className="mt-0.5 text-xs">{feedback.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Services List / Cards */}
      {services.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <Scissors className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-sm font-bold text-slate-900">
            Nenhum serviço cadastrado ainda
          </h3>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Cadastre seu primeiro serviço para que ele fique visível no catálogo e no sistema de agendamento online.
          </p>
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 transition"
          >
            <Plus className="h-4 w-4" />
            <span>Cadastrar Meu Primeiro Serviço</span>
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => {
            const isItemPending = isPending && pendingItemId === service.id;

            // Só exibir o badge de tempo se houver valor preenchido E (for nicho de agendamento OU o lojista definiu explicitamente com show_duration)
            const shouldShowDuration = service.duration_minutes && (isTimeBasedNiche || service.show_duration);

            return (
              <div
                key={service.id}
                className={`flex flex-col justify-between overflow-hidden rounded-2xl border shadow-sm transition bg-white ${
                  service.is_active
                    ? "border-slate-200 hover:border-slate-300"
                    : "border-slate-200 bg-slate-50/70 opacity-75"
                }`}
              >
                <div>
                  {/* Miniatura da Foto Ilustrativa do Serviço */}
                  {service.image_url && (
                    <div className="relative aspect-16/9 w-full overflow-hidden bg-slate-100 border-b border-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={service.image_url}
                        alt={service.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-5 pb-0">
                    {/* Header do Card */}
                    <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          service.is_active
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                            : "bg-slate-100 text-slate-600 ring-1 ring-slate-400/20"
                        }`}
                      >
                        {service.is_active ? "Ativo" : "Inativo"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(service)}
                      disabled={isPending}
                      title={
                        service.is_active
                          ? "Desativar serviço"
                          : "Ativar serviço"
                      }
                      className="text-slate-400 hover:text-slate-700 disabled:opacity-50 transition"
                    >
                      {isItemPending ? (
                        <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
                      ) : service.is_active ? (
                        <ToggleRight className="h-6 w-6 text-teal-600" />
                      ) : (
                        <ToggleLeft className="h-6 w-6 text-slate-400" />
                      )}
                    </button>
                  </div>

                  {/* Micro-título, Título & Descrição */}
                  {service?.eyebrow && (
                    <p className="mt-3 text-[10px] font-bold uppercase tracking-wider text-teal-700">
                      {service.eyebrow}
                    </p>
                  )}
                  <h3 className={`${service?.eyebrow ? "mt-0.5" : "mt-3"} text-base font-bold text-slate-900 leading-snug`}>
                    {service?.name ?? ''}
                  </h3>
                  {service?.description ? (
                    <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                      {service.description}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs italic text-slate-400">
                      Sem descrição detalhada.
                    </p>
                  )}

                  {parseServiceTags(service?.tags).length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {parseServiceTags(service?.tags).map((tag, idx) => (
                        <span
                          key={`${tag}-${idx}`}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Informações de Profissional, Categoria ou Tenant vinculados se existirem */}
                  {(service?.professional || service?.professionals || service?.category || service?.tenant) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      {(service?.professional || service?.professionals) && (
                        <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                          {service?.professional?.name ?? service?.professionals?.name ?? 'Não atribuído'}
                        </span>
                      )}
                      {service?.category && (
                        <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-slate-600">
                          {service?.category?.name ?? 'Geral'}
                        </span>
                      )}
                      {service?.tenant && (
                        <span className="text-[10px] text-slate-400">
                          • {service?.tenant?.name ?? 'Empresa'}
                        </span>
                      )}
                    </div>
                  )}
                  </div>
                </div>

                {/* Detalhes de Preço e Duração */}
                <div className="mt-5 border-t border-slate-100 px-5 pb-5 pt-4 space-y-3">
                  <div className={`flex items-center text-xs ${shouldShowDuration ? "justify-between" : "justify-start"}`}>
                    {/* Badge de Preço */}
                    <span className="bg-amber-500/10 text-amber-500 text-xs px-2.5 py-1 rounded-full font-medium">
                      {service?.price ? `R$ ${Number(service.price).toFixed(2)}` : 'Sob Consulta / Orçamento'}
                    </span>

                    {/* Badge de Tempo (Renderização condicional) */}
                    {shouldShowDuration && (
                      <span className="text-xs text-neutral-400 flex items-center gap-1">
                        <ClockIcon className="w-3.5 h-3.5"/>
                        {service?.duration_minutes} min
                      </span>
                    )}
                  </div>

                  {/* Botões de Ação */}
                  <div className="flex items-center justify-end gap-2 border-t border-slate-50 pt-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(service)}
                      disabled={isPending}
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 transition"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(service?.id || "", service?.name || "este serviço")}
                      disabled={isPending}
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 transition"
                    >
                      {isItemPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      <span>Excluir</span>
                    </button>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Criação / Edição de Serviço */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs overflow-y-auto"
        >
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {editingService ? "Editar Serviço" : "Novo Serviço"}
                </h3>
                <p className="text-xs text-slate-500">
                  Preencha as informações do serviço e seus parâmetros de atendimento.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={isPending}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mensagem de Erro Vermelha dentro do Modal */}
            {modalError && (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <div className="flex-1">
                  <p className="font-semibold">Erro ao salvar serviço:</p>
                  <p className="mt-0.5">{modalError}</p>
                </div>
              </div>
            )}

            {/* Modal Form */}
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              
              {/* Nome + Botão "Preencher Detalhes SEO com IA" */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="name"
                    className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                  >
                    Nome do Serviço *
                  </label>
                  <button
                    type="button"
                    onClick={handleGenerateSeoDetails}
                    disabled={isGeneratingSeo || isPending || serviceNameInput.trim().length < 2}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isGeneratingSeo ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>Gerando SEO...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3" />
                        <span>Preencher Detalhes SEO com IA</span>
                      </>
                    )}
                  </button>
                </div>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  disabled={isPending}
                  value={serviceNameInput}
                  onChange={(e) => setServiceNameInput(e.target.value)}
                  placeholder="Ex: Troca de Óleo e Filtros"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
              </div>

              {/* Micro-título (Eyebrow) e Tags (Peças / Sub-serviços) */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="eyebrow"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                    >
                      Micro-título (Eyebrow)
                    </label>
                    <span className="text-[10px] text-slate-400 font-medium">(Opcional)</span>
                  </div>
                  <input
                    id="eyebrow"
                    name="eyebrow"
                    type="text"
                    maxLength={80}
                    disabled={isPending}
                    value={serviceEyebrowInput}
                    onChange={(e) => setServiceEyebrowInput(e.target.value)}
                    placeholder="Ex: PROTEÇÃO DO MOTOR"
                    className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold uppercase tracking-wider text-slate-900 placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="tags"
                      className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-slate-700"
                    >
                      <Tag className="h-3 w-3 text-teal-700" />
                      <span>Peças / Sub-serviços</span>
                    </label>
                    <span className="text-[10px] text-slate-400 font-medium">(Vírgula)</span>
                  </div>
                  <input
                    id="tags"
                    name="tags"
                    type="text"
                    disabled={isPending}
                    value={serviceTagsInput}
                    onChange={(e) => setServiceTagsInput(e.target.value)}
                    placeholder="Óleo do motor, Filtro de óleo, Filtro de ar"
                    className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100"
                  />
                </div>
              </div>

              {parseServiceTags(serviceTagsInput).length > 0 && (
                <div className="flex flex-wrap gap-1.5 -mt-2">
                  {parseServiceTags(serviceTagsInput).map((tag, idx) => (
                    <span
                      key={`${tag}-${idx}`}
                      className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[10px] font-semibold text-teal-800"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Preço e Duração */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="price"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                    >
                      Preço (R$)
                    </label>
                    <span className="text-[10px] text-slate-400 font-medium">(Opcional)</span>
                  </div>
                  <div className="relative mt-1.5">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400 text-xs font-bold">
                      R$
                    </div>
                    <input
                      id="price"
                      name="price"
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={isPending}
                      defaultValue={editingService?.price && editingService.price > 0 ? editingService.price : ""}
                      placeholder="Deixe em branco para Sob Consulta"
                      className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Deixe em branco para exibir &quot;Sob Consulta / Orçamento Gratuito&quot;.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="durationMinutes"
                      className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                    >
                      Duração / Tempo Estimado
                    </label>
                    <span className="text-[10px] text-slate-400 font-medium">(Opcional)</span>
                  </div>
                  <div className="relative mt-1.5">
                    <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                      <ClockIcon className="h-4 w-4" />
                    </div>
                    <input
                      id="durationMinutes"
                      name="durationMinutes"
                      type="number"
                      min="0"
                      max="720"
                      step="5"
                      disabled={isPending}
                      defaultValue={editingService?.duration_minutes && editingService.duration_minutes > 0 ? editingService.duration_minutes : ""}
                      placeholder="Ex: 45 (opcional)"
                      className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Opcional (recomendado para barbearias, clínicas e salões).
                  </p>
                </div>
              </div>

              {/* Descrição */}
              <div>
                <label
                  htmlFor="description"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-700"
                >
                  Descrição Detalhada (Opcional)
                </label>
                <textarea
                  id="description"
                  name="description"
                  rows={3}
                  disabled={isPending}
                  value={serviceDescInput}
                  onChange={(e) => setServiceDescInput(e.target.value)}
                  placeholder="Descreva o que está incluso no procedimento, produtos utilizados, etc."
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-1 focus:ring-teal-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                />
              </div>

              {/* Foto do Serviço (Opcional) */}
              <div
                ref={photoAreaRef}
                tabIndex={0}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-100 transition"
              >
                <input type="hidden" name="imageUrl" value={serviceImageUrl} />

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                    Foto do Serviço (Opcional)
                  </label>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Escolha da galeria, tire foto pela câmera, ou copie o prompt para gerar no Gemini e cole com <strong>Ctrl+V</strong>.
                  </p>
                </div>

                {/* Opções práticas de envio */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => serviceGalleryInputRef.current?.click()}
                    disabled={isUploadingPhoto || isPending}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 px-3 py-2 text-[11px] font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                    <span>Escolher da Galeria</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => serviceCameraInputRef.current?.click()}
                    disabled={isUploadingPhoto || isPending}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-teal-800 hover:bg-teal-900 text-white px-3 py-2 text-[11px] font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    {isUploadingPhoto ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                        <span>Enviando...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="h-3.5 w-3.5 shrink-0" />
                        <span>Tirar Foto (Câmera)</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handlePastePhotoFromButton}
                    disabled={isUploadingPhoto || isPending}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-[11px] font-bold transition disabled:opacity-50 cursor-pointer"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5 shrink-0" />
                    <span>Colar Imagem (Ctrl+V)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyServicePhotoPrompt}
                    disabled={isUploadingPhoto || isPending}
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-bold transition disabled:opacity-50 cursor-pointer ${
                      copiedPhotoPrompt
                        ? "bg-emerald-600 text-white"
                        : "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white"
                    }`}
                  >
                    {copiedPhotoPrompt ? (
                      <>
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        <span>Prompt Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 shrink-0" />
                        <span>Copiar Prompt da Foto</span>
                      </>
                    )}
                  </button>
                </div>

                {copiedPhotoPrompt && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>Prompt copiado! Cole no seu gerador de imagens e depois pressione Ctrl+V aqui.</span>
                  </div>
                )}

                {photoError && (
                  <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                    <span>{photoError}</span>
                  </div>
                )}

                {/* Inputs ocultos */}
                <input
                  ref={serviceGalleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleServicePhotoFileChange}
                />
                <input
                  ref={serviceCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handleServicePhotoFileChange}
                />

                {/* Preview imediato */}
                {serviceImageUrl && (
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5">
                    <div className="relative aspect-16/9 w-28 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={serviceImageUrl}
                        alt={serviceNameInput || "Preview da foto do serviço"}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>Foto pronta para a vitrine</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => setServiceImageUrl("")}
                        disabled={isUploadingPhoto || isPending}
                        className="inline-flex items-center gap-1 rounded-md bg-red-50 hover:bg-red-100 px-2 py-1 text-[11px] font-bold text-red-600 transition cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                        <span>Remover Foto</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Opções de Exibição e Status */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center gap-2">
                  <input
                    id="showDuration"
                    name="showDuration"
                    type="checkbox"
                    disabled={isPending}
                    defaultChecked={Boolean(editingService?.show_duration)}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 disabled:cursor-not-allowed"
                  />
                  <label
                    htmlFor="showDuration"
                    className="text-xs text-slate-600 cursor-pointer"
                  >
                    Exibir tempo de duração no card do serviço na vitrine pública
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="isActive"
                    name="isActive"
                    type="checkbox"
                    disabled={isPending}
                    defaultChecked={
                      editingService !== null ? editingService.is_active : true
                    }
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 disabled:cursor-not-allowed"
                  />
                  <label
                    htmlFor="isActive"
                    className="text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    Serviço ativo e disponível para catálogo/agendamento online
                  </label>
                </div>
              </div>

              {/* Botões do Modal com Feedback de Loading */}
              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 mt-6">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={isPending}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending || isUploadingPhoto}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60 disabled:cursor-not-allowed transition"
                >
                  {isUploadingPhoto ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Enviando foto...</span>
                    </>
                  ) : isPending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Salvando no banco...</span>
                    </>
                  ) : (
                    <span>{editingService ? "Atualizar Serviço" : "Salvar Serviço"}</span>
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

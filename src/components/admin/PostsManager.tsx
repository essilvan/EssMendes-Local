"use client";

import React, { useState, useRef, useTransition, useEffect, useCallback } from "react";
import {
  createPostAction,
  updatePostAction,
  deletePostAction,
  togglePostShowOnSiteAction,
} from "@/services/post.actions";
import {
  generateLocalSeoPost,
  uploadPostCoverPhotoAction,
} from "@/services/ai-post.actions";
import { createClient } from "@/lib/supabase/client";
import { getTenantPublicUrl } from "@/utils/tenant-url";
import type { TenantPost } from "@/types";
import {
  Newspaper,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Calendar,
  MessageCircle,
  ExternalLink,
  Sparkles,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Camera,
  ClipboardPaste,
  X,
  Tag,
  Globe,
  Search,
  Copy,
  Check,
  Download,
  Pencil,
} from "lucide-react";

interface PostsManagerProps {
  initialPosts: TenantPost[];
  slug: string;
  tenantNiche?: string;
  tenantId?: string;
  tenantName?: string;
  tenantRegion?: string;
}

const GMB_MAX_CHARS = 1400;

/**
 * Formata uma publicação no padrão ideal de "Atualização" do Google Meu Negócio (máx. 1.400 caracteres).
 */
function formatPostForGmb(params: {
  title: string;
  content: string;
  ctaLabel?: string | null;
  slug: string;
  tenantName?: string;
  tenantRegion?: string;
  tenantNiche?: string;
}): string {
  const cleanTitle = (params.title || "").trim();
  const cleanContent = (params.content || "").trim();
  const publicUrl = getTenantPublicUrl(params.slug, params.tenantNiche);
  const businessName = (params.tenantName || "").trim();
  const region = (params.tenantRegion || "").trim();
  const ctaText = (params.ctaLabel || "Saiba mais e fale conosco").trim();

  const header = cleanTitle ? `🔥 ${cleanTitle.toUpperCase()}` : "";

  const regionLine =
    businessName && region
      ? `📍 ${businessName} — Atendimento em ${region}`
      : region
      ? `📍 Atendimento em ${region}`
      : businessName
      ? `📍 ${businessName}`
      : "";

  const alreadyMentionsRegion =
    region &&
    cleanContent.toLowerCase().includes(region.split(",")[0].trim().toLowerCase());

  const footerParts = [
    !alreadyMentionsRegion && regionLine ? regionLine : "",
    `👉 ${ctaText}:\n${publicUrl}`,
  ].filter(Boolean);

  const footer = footerParts.join("\n\n");
  const fixedBlocks = [header, footer].filter(Boolean).join("\n\n");

  const availableForBody = GMB_MAX_CHARS - fixedBlocks.length - (header ? 2 : 0);

  let body = cleanContent;
  if (availableForBody <= 0) {
    return fixedBlocks.slice(0, GMB_MAX_CHARS);
  }

  if (body.length > availableForBody) {
    const sliced = body.slice(0, Math.max(0, availableForBody - 3)).trimEnd();
    const lastSpace = sliced.lastIndexOf(" ");
    body = `${lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced}...`;
  }

  const fullText = [header, body, footer].filter(Boolean).join("\n\n");
  return fullText.length > GMB_MAX_CHARS
    ? fullText.slice(0, GMB_MAX_CHARS)
    : fullText;
}

/**
 * Baixa a imagem do post diretamente (ou abre em nova aba se houver bloqueio de CORS).
 */
async function downloadPostImage(imageUrl: string, title?: string) {
  const safeName = (title || "post-google-meu-negocio")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);

  try {
    const res = await fetch(imageUrl, { mode: "cors" });
    if (!res.ok) throw new Error("fetch failed");
    const blob = await res.blob();
    const ext = blob.type.includes("png")
      ? "png"
      : blob.type.includes("webp")
      ? "webp"
      : "jpg";
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `${safeName || "post-gmb"}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
  } catch {
    window.open(imageUrl, "_blank", "noopener,noreferrer");
  }
}

/**
 * Comprime a imagem no front-end via HTML5 Canvas (máximo 1280px de largura, qualidade 0.75 WebP/JPEG)
 */
async function compressImageViaCanvas(
  file: File,
  maxWidth = 1280,
  quality = 0.75
): Promise<{ blob: Blob; ext: "webp" | "jpg"; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Falha ao ler arquivo de imagem."));
    reader.onload = (event) => {
      const img = new window.Image();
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
          reject(new Error("Não foi possível inicializar o Canvas de compressão."));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        // Tenta comprimir em WebP primeiro; se o navegador não suportar, usa JPEG
        canvas.toBlob(
          (webpBlob) => {
            if (webpBlob && webpBlob.type === "image/webp") {
              resolve({ blob: webpBlob, ext: "webp", mimeType: "image/webp" });
            } else {
              canvas.toBlob(
                (jpegBlob) => {
                  if (jpegBlob) {
                    resolve({ blob: jpegBlob, ext: "jpg", mimeType: "image/jpeg" });
                  } else {
                    reject(new Error("Falha ao comprimir imagem no Canvas."));
                  }
                },
                "image/jpeg",
                quality
              );
            }
          },
          "image/webp",
          quality
        );
      };
      img.src = String(event.target?.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function PostsManager({
  initialPosts,
  slug,
  tenantNiche = "general",
  tenantId,
  tenantName = "",
  tenantRegion = "",
}: PostsManagerProps) {
  const normNiche = `${tenantNiche || "general"} ${slug || ""}`.toLowerCase();
  const isTowing =
    normNiche === "towing" ||
    normNiche.includes("guincho") ||
    normNiche.includes("reboque") ||
    normNiche.includes("socorro");
  const isCarDealership =
    !isTowing &&
    (normNiche.includes("car_dealership") ||
      normNiche.includes("veiculos") ||
      normNiche.includes("multimarcas") ||
      normNiche.includes("seminovos") ||
      normNiche.includes("motors") ||
      normNiche.includes("concessionaria") ||
      normNiche.includes("revenda"));
  const isRestaurant =
    normNiche === "restaurant" ||
    normNiche.includes("gastronomia") ||
    normNiche.includes("bar") ||
    normNiche.includes("cervej") ||
    normNiche.includes("pizz") ||
    normNiche.includes("petisc") ||
    normNiche.includes("espet");
  const isAutomotive =
    !isTowing &&
    !isCarDealership &&
    (normNiche === "automotive" ||
      normNiche === "mechanic" ||
      normNiche.includes("auto") ||
      normNiche.includes("mecanica") ||
      normNiche.includes("oficina"));

  const defaultCtaType: "booking" | "whatsapp" | "link" =
    isRestaurant || isCarDealership
      ? "link"
      : isTowing || isAutomotive
      ? "whatsapp"
      : "booking";

  const defaultCtaLabel = isRestaurant
    ? "Ver Cardápio & Pedir"
    : isCarDealership
    ? "Ver Estoque & Simular"
    : isTowing
    ? "Solicitar Guincho 24h"
    : isAutomotive
    ? "Solicitar Orçamento por Placa"
    : "Agendar Horário";

  const defaultCtaUrl = isRestaurant
    ? `/${slug}#cardapio`
    : isCarDealership
    ? `/${slug}#produtos`
    : "";

  const [posts, setPosts] = useState<TenantPost[]>(initialPosts);
  const [isAdding, setIsAdding] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);

  // Form states
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [tags, setTags] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [ctaType, setCtaType] = useState<"booking" | "whatsapp" | "link">(
    defaultCtaType
  );
  const [ctaLabel, setCtaLabel] = useState(defaultCtaLabel);
  const [ctaUrl, setCtaUrl] = useState(defaultCtaUrl);
  const [showOnSite, setShowOnSite] = useState(true);

  const [copiedGmbKey, setCopiedGmbKey] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const [isPending, startTransition] = useTransition();
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [copiedCoverPrompt, setCopiedCoverPrompt] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Histórico local da sessão para garantir deduplicação mesmo em múltiplos cliques seguidos antes de salvar
  const [sessionTitles, setSessionTitles] = useState<string[]>([]);
  const [sessionImages, setSessionImages] = useState<string[]>([]);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const handleApplyPreset = (preset: {
    title: string;
    content: string;
    tags?: string;
    metaDescription?: string;
    ctaType: "booking" | "whatsapp" | "link";
    ctaLabel: string;
    imageUrl?: string;
  }) => {
    setTitle(preset.title);
    setContent(preset.content);
    setTags(preset.tags || "");
    setMetaDescription(preset.metaDescription || "");
    setCtaType(preset.ctaType);
    setCtaLabel(preset.ctaLabel);
    if (preset.imageUrl) setImageUrl(preset.imageUrl);
    setIsAdding(true);
  };

  const handleGenerateAiPost = async () => {
    if (isGeneratingAi || isGenerating || isLoading || isPending) return;
    setIsLoading(true);
    setIsGenerating(true);
    setIsGeneratingAi(true);
    setFeedback(null);
    setImageError(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 50000);

    try {
      const customTitle = title.trim();
      const excludeTitles = Array.from(
        new Set(
          [
            ...(customTitle ? [] : [title]),
            ...sessionTitles,
            ...posts.map((p) => p.title),
          ].filter(Boolean)
        )
      );
      const excludeImageUrls = Array.from(
        new Set(
          [
            imageUrl,
            ...sessionImages,
            ...posts.map((p) => p.image_url || ""),
          ].filter(Boolean)
        )
      );

      const response = await fetch("/api/ai/generate-post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          niche: tenantNiche,
          customTitle: customTitle || undefined,
          excludeTitles,
          excludeImageUrls,
        }),
      });

      const res = await response.json().catch(() => null);
      const generated = res?.data || res?.post;

      if (response.ok && res?.success && generated) {
        const nextTitle = customTitle || generated.title || "";
        const nextContent = generated.content || "";
        const nextTags = generated.tags || generated.keywords || "";
        const nextMeta =
          generated.metaDescription || generated.meta_description || "";
        const nextCtaType =
          generated.ctaType || generated.cta_type || defaultCtaType;
        const nextCtaLabel =
          generated.ctaLabel || generated.cta_label || defaultCtaLabel;
        const nextCtaUrl =
          generated.ctaUrl ||
          generated.cta_url ||
          (nextCtaType === "link" && isRestaurant ? `/${slug}#cardapio` : "");
        const nextImage = generated.imageUrl || generated.image_url || "";

        if (!customTitle) {
          setTitle(nextTitle);
        }
        setContent(nextContent);
        setTags(nextTags);
        setMetaDescription(nextMeta);
        setCtaType(nextCtaType);
        setCtaLabel(nextCtaLabel);
        setCtaUrl(nextCtaUrl);
        if (nextTitle) {
          setSessionTitles((prev) =>
            Array.from(new Set([...prev, nextTitle]))
          );
        }
        if (nextImage) {
          const freshNextImage = /[?&]v=/.test(nextImage)
            ? nextImage
            : `${nextImage}${nextImage.includes("?") ? "&" : "?"}v=${Date.now()}`;
          setImageUrl(freshNextImage);
          setSessionImages((prev) =>
            Array.from(new Set([...prev, freshNextImage]))
          );
        }
        setIsAdding(true);
        if (customTitle) {
          setFeedback({
            type: "success",
            message:
              '✨ Conteúdo gerado com IA a partir do seu título! Revise os campos abaixo e clique em "Postar Agora".',
          });
        } else {
          const pillarInfo = generated.pillar ? ` [${generated.pillar}]` : "";
          setFeedback({
            type: "success",
            message: `✨ Publicação inédita gerada com IA${pillarInfo}! Os campos e a imagem de capa foram preenchidos abaixo. Revise e clique em "Postar Agora".`,
          });
        }
      } else {
        setFeedback({
          type: "error",
          message:
            res?.error ||
            "Não foi possível gerar no momento. Tente novamente em alguns segundos.",
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        message:
          err?.name === "AbortError"
            ? "Não foi possível gerar no momento (tempo limite excedido). Tente novamente em alguns segundos."
            : "Não foi possível gerar no momento. Tente novamente em alguns segundos.",
      });
    } finally {
      clearTimeout(timeoutId);
      setIsLoading(false);
      setIsGenerating(false);
      setIsGeneratingAi(false);
    }
  };

  /**
   * Copia para a área de transferência um prompt fotográfico otimizado em PT-BR
   * baseado no Título, Conteúdo e Palavras-chave atuais do formulário para colar no Gemini/Imagen.
   */
  const handleCopyCoverPrompt = async () => {
    const cleanTitle = title.trim();
    const cleanContent = content.trim().replace(/\s+/g, " ");
    const cleanTags = tags.trim();

    if (!cleanTitle && !cleanContent) {
      setImageError(
        'Preencha o título ou o conteúdo da publicação (ou clique em "Preencher Campos com IA") antes de copiar o prompt.'
      );
      return;
    }

    setImageError(null);
    const contentSummary =
      cleanContent.length > 240
        ? `${cleanContent.slice(0, 240).trim()}...`
        : cleanContent || cleanTitle;
    const keywordsSuffix = cleanTags ? ` (palavras-chave: ${cleanTags})` : "";

    const promptText = `Crie uma fotografia realista, horizontal (16:9), bem iluminada e sem nenhum texto escrito, ilustrando exatamente este serviço automotivo: ${
      cleanTitle || "Serviço automotivo"
    } - ${contentSummary}${keywordsSuffix}. Estilo foto editorial de oficina mecânica profissional, foco nítido na peça ou serviço.`;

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

    setCopiedCoverPrompt(true);
    setTimeout(() => setCopiedCoverPrompt(false), 3500);
  };

  /**
   * Função compartilhada de compressão inteligente via Canvas (máx 1280px, qualidade 0.75 WebP/JPEG)
   * e upload direto para o bucket `establishment-photos` na pasta `posts/`.
   * Utilizada por: Colar Imagem (Ctrl+V), Escolher da Galeria e Tirar Foto (Câmera).
   */
  const processAndUploadCoverImage = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setImageError("Selecione ou cole uma imagem válida (JPG, PNG ou WebP).");
        return;
      }

      setImageError(null);
      setIsUploadingPhoto(true);

      try {
        // 1. Compressão client-side via Canvas (máx 1280px largura, qualidade 0.75 WebP/JPEG)
        const { blob, ext, mimeType } = await compressImageViaCanvas(file, 1280, 0.75);
        const randomHash = Math.random().toString(36).substring(2, 8);
        const safeTenant = (tenantId || slug || "tenant").replace(/[^a-zA-Z0-9_-]/g, "_");
        const uploadTs = Date.now();
        const filePath = `posts/${safeTenant}-post-${uploadTs}-${randomHash}.${ext}`;

        const compressedFile = new File([blob], `post-cover.${ext}`, {
          type: mimeType,
        });

        // 2. Tenta upload direto para o bucket `establishment-photos` na pasta `posts/`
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
            setImageUrl(publicUrl);
            return;
          }
        }

        // 3. Fallback via Server Action autenticada (salva em `establishment-photos` -> `posts/`)
        const uploadForm = new FormData();
        uploadForm.append("file", compressedFile);
        const serverRes = await uploadPostCoverPhotoAction(uploadForm);

        if (serverRes.success && serverRes.imageUrl) {
          setImageUrl(serverRes.imageUrl);
        } else {
          setImageError(
            serverRes.error ||
              clientUploadError?.message ||
              "Não foi possível enviar a foto para o armazenamento."
          );
        }
      } catch (err: any) {
        console.error("[PostsManager] Erro ao comprimir/enviar foto:", err);
        setImageError(err?.message || "Erro ao processar e enviar a foto.");
      } finally {
        setIsUploadingPhoto(false);
        if (cameraInputRef.current) cameraInputRef.current.value = "";
        if (galleryInputRef.current) galleryInputRef.current.value = "";
      }
    },
    [slug, tenantId]
  );

  /**
   * Handler de input file: Tirar Foto (Câmera) ou Escolher da Galeria
   */
  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processAndUploadCoverImage(file);
  };

  /**
   * Handler de evento `onPaste` (Ctrl+V) na área da Foto de Capa (e global enquanto o formulário está aberto)
   */
  const handleClipboardImagePaste = useCallback(
    async (items: DataTransferItemList | null | undefined) => {
      if (!items || isUploadingPhoto) return false;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type && item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            await processAndUploadCoverImage(file);
            return true;
          }
        }
      }
      return false;
    },
    [isUploadingPhoto, processAndUploadCoverImage]
  );

  const handleCoverAreaPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const handled = await handleClipboardImagePaste(e.clipboardData?.items);
    if (handled) {
      e.preventDefault();
    }
  };

  /**
   * Botão "Colar Imagem (Ctrl+V)" usando Clipboard API (`navigator.clipboard.read()`)
   */
  const handlePasteImageFromButton = async () => {
    if (isUploadingPhoto || isPending) return;
    setImageError(null);

    if (typeof navigator === "undefined" || !navigator.clipboard?.read) {
      setImageError(
        "Seu navegador não permite leitura direta pelo botão. Clique na área da capa e pressione Ctrl+V para colar a imagem."
      );
      return;
    }

    try {
      const clipboardItems = await navigator.clipboard.read();
      const supportedTypes = ["image/png", "image/jpeg", "image/webp"];

      for (const clipItem of clipboardItems) {
        const matchedType =
          supportedTypes.find((t) => clipItem.types.includes(t)) ||
          clipItem.types.find((t) => t.startsWith("image/"));

        if (matchedType) {
          const blob = await clipItem.getType(matchedType);
          const ext = matchedType.includes("png")
            ? "png"
            : matchedType.includes("webp")
            ? "webp"
            : "jpg";
          const pastedFile = new File([blob], `pasted-cover-${Date.now()}.${ext}`, {
            type: matchedType,
          });
          await processAndUploadCoverImage(pastedFile);
          return;
        }
      }

      setImageError(
        "Nenhuma imagem encontrada na área de transferência. Copie uma imagem do Gemini/navegador e clique novamente ou pressione Ctrl+V."
      );
    } catch (err: any) {
      console.warn("[PostsManager] Falha ao ler imagem do clipboard:", err);
      setImageError(
        "Não foi possível acessar a área de transferência pelo botão. Pressione Ctrl+V na área de capa para colar a imagem diretamente."
      );
    }
  };

  // Permite pressionar Ctrl+V com uma imagem copiada em qualquer ponto enquanto o formulário de post estiver aberto
  useEffect(() => {
    if (!isAdding) return;
    const onWindowPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const hasImage = Array.from(items).some(
        (item) => item.type && item.type.startsWith("image/")
      );
      if (hasImage) {
        e.preventDefault();
        void handleClipboardImagePaste(items);
      }
    };
    window.addEventListener("paste", onWindowPaste);
    return () => window.removeEventListener("paste", onWindowPaste);
  }, [isAdding, handleClipboardImagePaste]);

  const handleRemoveImage = () => {
    setImageUrl("");
    setImageError(null);
    if (cameraInputRef.current) cameraInputRef.current.value = "";
    if (galleryInputRef.current) galleryInputRef.current.value = "";
  };

  const resetForm = () => {
    setEditingPostId(null);
    setTitle("");
    setContent("");
    setImageUrl("");
    setTags("");
    setMetaDescription("");
    setCtaType(defaultCtaType);
    setCtaLabel(defaultCtaLabel);
    setCtaUrl(defaultCtaUrl);
    setShowOnSite(true);
    setImageError(null);
  };

  const handleStartEdit = (post: TenantPost) => {
    setEditingPostId(post.id);
    setTitle(post.title || "");
    setContent(post.content || "");
    setImageUrl(post.image_url || "");
    setTags(Array.isArray(post.tags) ? post.tags.join(", ") : "");
    setMetaDescription(post.meta_description || "");
    setCtaType((post.cta_type as "booking" | "whatsapp" | "link") || defaultCtaType);
    setCtaLabel(post.cta_label || defaultCtaLabel);
    setCtaUrl(post.cta_url || defaultCtaUrl);
    setShowOnSite(
      typeof post.show_on_site === "boolean"
        ? post.show_on_site
        : post.is_active !== false
    );
    setFeedback(null);
    setImageError(null);
    setIsAdding(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleCopyForGmb = async (
    key: string,
    payload: { title: string; content: string; ctaLabel?: string | null }
  ) => {
    const formatted = formatPostForGmb({
      title: payload.title,
      content: payload.content,
      ctaLabel: payload.ctaLabel,
      slug,
      tenantName,
      tenantRegion,
      tenantNiche,
    });

    try {
      await navigator.clipboard.writeText(formatted);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = formatted;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }

    setCopiedGmbKey(key);
    setTimeout(() => {
      setCopiedGmbKey((prev) => (prev === key ? null : prev));
    }, 3000);
  };

  const handleCreate = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isPending || isGeneratingAi) return;
    setFeedback(null);

    const formData = new FormData();
    formData.set("title", title);
    formData.set("content", content);
    formData.set("imageUrl", imageUrl);
    formData.set("tags", tags);
    formData.set("metaDescription", metaDescription);
    formData.set("ctaType", ctaType);
    formData.set("ctaLabel", ctaLabel);
    formData.set("ctaUrl", ctaUrl);
    formData.set("showOnSite", showOnSite ? "true" : "false");

    const parsedTags = tags
      ? tags
          .split(",")
          .map((t) => t.trim())
          .filter((t) => t.length > 0)
      : [];

    startTransition(async () => {
      if (editingPostId) {
        const res = await updatePostAction(editingPostId, formData);
        if (res.error) {
          setFeedback({ type: "error", message: res.error });
        } else {
          setFeedback({
            type: "success",
            message: res.message || "Publicação atualizada com sucesso!",
          });
          setPosts((prev) =>
            prev.map((p) =>
              p.id === editingPostId
                ? res.post || {
                    ...p,
                    title,
                    content,
                    image_url: imageUrl || null,
                    tags: parsedTags,
                    meta_description: metaDescription || null,
                    cta_type: ctaType,
                    cta_label: ctaLabel,
                    cta_url: ctaUrl || null,
                    is_active: true,
                    show_on_site: showOnSite,
                    updated_at: new Date().toISOString(),
                  }
                : p
            )
          );
          resetForm();
          setIsAdding(false);
        }
        return;
      }

      const res = await createPostAction({}, formData);
      if (res.error) {
        setFeedback({ type: "error", message: res.error });
      } else {
        setFeedback({
          type: "success",
          message:
            res.message ||
            "Publicação cadastrada e estruturada para indexação no Google!",
        });
        const createdPost: TenantPost = res.post || {
          id: String(Date.now()),
          tenant_id: tenantId || "",
          title,
          content,
          image_url: imageUrl || null,
          tags: parsedTags,
          meta_description: metaDescription || null,
          cta_type: ctaType,
          cta_label: ctaLabel,
          cta_url: ctaUrl || null,
          is_active: true,
          show_on_site: showOnSite,
          published_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        setPosts((prev) => [createdPost, ...prev]);
        resetForm();
        setIsAdding(false);
      }
    });
  };

  const handleDelete = (id: string) => {
    if (!confirm("Deseja realmente remover esta publicação?")) return;
    setDeletingId(id);

    startTransition(async () => {
      const res = await deletePostAction(id);
      if (res.error) {
        setFeedback({ type: "error", message: res.error });
      } else {
        setPosts((prev) => prev.filter((p) => p.id !== id));
        setFeedback({
          type: "success",
          message: "Publicação excluída com sucesso.",
        });
      }
      setDeletingId(null);
    });
  };

  const isPostVisibleOnSite = (post: TenantPost) =>
    typeof post.show_on_site === "boolean"
      ? post.show_on_site && post.is_active !== false
      : post.is_active !== false;

  const handleToggle = (post: TenantPost) => {
    const currentVisible = isPostVisibleOnSite(post);
    setTogglingId(post.id);
    startTransition(async () => {
      const res = await togglePostShowOnSiteAction(post.id, currentVisible);
      if (res.error) {
        setFeedback({ type: "error", message: res.error });
      } else {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === post.id
              ? { ...p, show_on_site: !currentVisible, is_active: true }
              : p
          )
        );
        if (res.message) {
          setFeedback({ type: "success", message: res.message });
        }
      }
      setTogglingId(null);
    });
  };

  const visibleOnSiteCount = posts.filter((p) => isPostVisibleOnSite(p)).length;
  const formGmbPreviewText =
    title.trim() || content.trim()
      ? formatPostForGmb({
          title,
          content,
          ctaLabel,
          slug,
          tenantName,
          tenantRegion,
          tenantNiche,
        })
      : "";

  const formatDate = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  };

  return (
    <div className="space-y-6">
      {/* Header com Botões de Ação */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 ring-1 ring-teal-600/20">
            <Globe className="h-3.5 w-3.5" />
            <span>Módulo de Posts & SEO Local</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Posts, Artigos & Novidades (SEO)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Publique novidades, dicas e avisos sobre seus serviços. Cada post gera metadados ricos (Schema.org) para ranqueamento nas buscas do Google na sua cidade.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {/* Botão de Criação com IA com Estilo Padronizado e Proteção contra Duplo Clique */}
          <button
            type="button"
            onClick={handleGenerateAiPost}
            disabled={isGeneratingAi || isPending}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-lg shadow-sm transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isGeneratingAi ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Criando Post com IA...</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Criar Post Semanal com IA</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isAdding) {
                resetForm();
                setIsAdding(false);
              } else {
                resetForm();
                setIsAdding(true);
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-800 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-teal-900 transition"
          >
            <Plus className="h-4 w-4" />
            <span>{isAdding ? "Fechar Formulário" : "Nova Publicação Manual"}</span>
          </button>
        </div>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl p-4 text-xs sm:text-sm border ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Sugestões Rápidas de Publicação Otimizadas para SEO */}
      {!isAdding && (
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-purple-50/50 via-teal-50/40 to-slate-50/60 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-purple-600" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Modelos de Publicação com SEO Local (1 Clique)
              </h3>
            </div>
            <button
              type="button"
              onClick={handleGenerateAiPost}
              disabled={isGeneratingAi || isPending}
              className="text-xs font-bold text-purple-700 hover:text-purple-900 underline flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGeneratingAi ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Gerando com IA...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Gerar Post Automático com IA</span>
                </>
              )}
            </button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-3">
            {isRestaurant ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCtaUrl(`/${slug}#cardapio`);
                    handleApplyPreset({
                      title: "🍻 Happy Hour & Cerveja Trincando com Petiscos na Brasa",
                      content:
                        "Reúna os amigos hoje mesmo para aproveitar cervejas geladas, porções caprichadas feitas na hora e atendimento rápido direto na mesa via QR Code. Confira nosso cardápio digital!",
                      tags: "happy hour, cerveja gelada, petiscaria, bar, porções na brasa",
                      metaDescription:
                        "Happy hour com cerveja trincando, porções fartas e cardápio digital na mesa. Venha curtir hoje!",
                      ctaType: "link",
                      ctaLabel: "Ver Cardápio & Pedir",
                      imageUrl:
                        "https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=1200&auto=format&fit=crop&q=80",
                    });
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🍻 Happy Hour & Cerveja Gelada</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Convite para happy hour com cerveja trincando e link direto para o cardápio.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCtaUrl(`/${slug}#cardapio`);
                    handleApplyPreset({
                      title: "🔥 Destaque do Cardápio: Porções Fartas para Compartilhar",
                      content:
                        "Nosso cardápio reúne carnes na chapa, petiscos crocantes e acompanhamentos frescos perfeitos para dividir na mesa. Abra o cardápio digital e escolha seus pratos favoritos!",
                      tags: "cardápio digital, porções, carne na chapa, petiscos, onde comer",
                      metaDescription:
                        "Confira os destaques do nosso cardápio: porções fartas, carnes na chapa e bebidas geladas.",
                      ctaType: "link",
                      ctaLabel: "Ver Cardápio & Pedir",
                      imageUrl:
                        "https://images.unsplash.com/photo-1544025162-d76694265947?w=1200&auto=format&fit=crop&q=80",
                    });
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🔥 Destaque do Cardápio</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Destaca os pratos e porções mais pedidos com CTA para o cardápio digital.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCtaUrl(`/${slug}#cardapio`);
                    handleApplyPreset({
                      title: "🎉 Fim de Semana & Confraternização: Pedido Rápido na Mesa",
                      content:
                        "Ambiente descontraído, comida saborosa e pedido ágil pelo QR Code da mesa sem espera. Traga sua turma ou família para curtir o fim de semana com a gente!",
                      tags: "fim de semana, confraternização, bar e petiscaria, cardápio qr code",
                      metaDescription:
                        "Curta o fim de semana com porções fartas, bebidas geladas e pedido rápido na mesa.",
                      ctaType: "whatsapp",
                      ctaLabel: "Ver Cardápio & Pedir",
                      imageUrl:
                        "https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=1200&auto=format&fit=crop&q=80",
                    });
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🎉 Fim de Semana & Galera</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Chamada para confraternizações com destaque ao atendimento ágil na mesa.
                  </p>
                </button>
              </>
            ) : isTowing ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    handleApplyPreset({
                      title: "🚨 Guincho & Socorro Veicular 24 Horas: Chegada Rápida",
                      content:
                        "Ficou na mão com pane elétrica, bateria descarregada ou pneu furado? Envie sua localização no WhatsApp e acione nosso caminhão plataforma 24 horas com segurança e agilidade.",
                      tags: "guincho 24h, reboque, auto socorro, caminhão plataforma, resgate veicular",
                      metaDescription:
                        "Precisa de guincho 24h? Atendimento rápido em caminhão plataforma pelo WhatsApp.",
                      ctaType: "whatsapp",
                      ctaLabel: "Solicitar Guincho 24h",
                      imageUrl:
                        "https://images.unsplash.com/photo-1580273916550-e323be2ae537?w=1200&auto=format&fit=crop&q=80",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🚨 Socorro Guincho 24h</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Chamada direta para resgate 24 horas com envio de localização no WhatsApp.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleApplyPreset({
                      title: "🛻 Transporte Seguro em Caminhão Plataforma para Carros e Motos",
                      content:
                        "O transporte em plataforma evita danos ao câmbio automático, suspensão e para-choque. Atendemos veículos leves, SUVs e motos com cintas certificadas e preço combinado antes da saída.",
                      tags: "caminhão plataforma, guincho carro automático, transporte de motos, reboque seguro",
                      metaDescription:
                        "Transporte seguro em caminhão plataforma 24h para carros, SUVs e motos.",
                      ctaType: "whatsapp",
                      ctaLabel: "Solicitar Guincho 24h",
                      imageUrl:
                        "https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?w=1200&auto=format&fit=crop&q=80",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🛻 Caminhão Plataforma</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Destaca a segurança da plataforma para câmbio automático e carros baixos.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleApplyPreset({
                      title: "⚡ Pane Elétrica ou Bateria Descarregada? Saiba o que Fazer",
                      content:
                        "Sinalize o local com o triângulo, mantenha-se em segurança fora da pista e envie sua localização pelo WhatsApp para receber socorro rápido 24 horas.",
                      tags: "pane elétrica, bateria descarregada, socorro mecânico, guincho rápido",
                      metaDescription:
                        "Dicas de segurança em caso de pane elétrica ou seca e acionamento rápido de guincho 24h.",
                      ctaType: "whatsapp",
                      ctaLabel: "Solicitar Guincho 24h",
                      imageUrl:
                        "https://images.unsplash.com/photo-1632823471565-1ecdf5c6da35?w=1200&auto=format&fit=crop&q=80",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">⚡ Pane Elétrica / Seca</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Conteúdo educativo de emergência com botão direto de socorro 24h.
                  </p>
                </button>
              </>
            ) : isCarDealership ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setCtaUrl(`/${slug}#produtos`);
                    handleApplyPreset({
                      title: "🚘 Seminovos com Laudo Cautelar Aprovado e Garantia",
                      content:
                        "Todos os veículos do nosso estoque passam por inspeção rigorosa, laudo cautelar aprovado e revisão pré-entrega com garantia de motor e câmbio. Confira os modelos disponíveis e simule agora!",
                      tags: "seminovos, laudo cautelar aprovado, multimarcas, carros revisados, garantia",
                      metaDescription:
                        "Seminovos selecionados com laudo cautelar aprovado e garantia de motor e câmbio. Veja o estoque!",
                      ctaType: "link",
                      ctaLabel: "Ver Estoque & Simular",
                      imageUrl:
                        "https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?w=1200&auto=format&fit=crop&q=80",
                    });
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🚘 Laudo Cautelar & Garantia</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Destaca procedência, revisão pré-entrega e link direto para o estoque.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCtaUrl(`/${slug}#produtos`);
                    handleApplyPreset({
                      title: "💳 Financiamento Facilitado em até 60x: Simule no WhatsApp",
                      content:
                        "Aprovação ágil com as melhores financeiras do mercado e parcelas planejadas para caber no seu bolso. Escolha seu próximo seminovo no nosso estoque e faça uma simulação sem compromisso!",
                      tags: "financiamento de carros, até 60x, aprovação rápida, seminovos, multimarcas",
                      metaDescription:
                        "Simule o financiamento do seu seminovo em até 60x com aprovação rápida pelo WhatsApp.",
                      ctaType: "link",
                      ctaLabel: "Ver Estoque & Simular",
                      imageUrl:
                        "https://images.unsplash.com/photo-1555215695-3004980ad54e?w=1200&auto=format&fit=crop&q=80",
                    });
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">💳 Financiamento em até 60x</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Chamada de conversão para simulação rápida de parcelas pelo WhatsApp.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCtaUrl(`/${slug}#produtos`);
                    handleApplyPreset({
                      title: "🔄 Troca com Troco: Melhor Avaliação no Seu Usado",
                      content:
                        "Quer trocar de veículo com agilidade? Avaliamos seu usado com valor justo na troca e você já sai dirigindo um seminovo revisado e com garantia. Fale com nossa equipe hoje!",
                      tags: "troca com troco, avaliação de usado, revenda de veículos, seminovos",
                      metaDescription:
                        "Avalie seu carro usado na troca e saia de seminovo revisado com garantia e financiamento facilitado.",
                      ctaType: "whatsapp",
                      ctaLabel: "Ver Estoque & Simular",
                      imageUrl:
                        "https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=1200&auto=format&fit=crop&q=80",
                    });
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🔄 Troca com Troco</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Atrai clientes interessados em dar o carro atual como entrada na troca.
                  </p>
                </button>
              </>
            ) : isAutomotive ? (
              <>
                <button
                  type="button"
                  onClick={() =>
                    handleApplyPreset({
                      title: "🔧 Troca de Óleo e Filtros: Evite o Desgaste Prematuro do Motor",
                      content:
                        "Manter o óleo lubrificante e os filtros em dia é essencial para proteger o motor contra superaquecimento e formação de borra. Traga seu veículo para uma avaliação preventiva rápida com nossa equipe.",
                      tags: "troca de óleo, filtro de óleo, revisão preventiva, oficina mecânica, manutenção automotiva",
                      metaDescription:
                        "Saiba quando realizar a troca de óleo e filtros do seu carro e proteja o motor contra desgaste prematuro.",
                      ctaType: "whatsapp",
                      ctaLabel: "Solicitar Orçamento no WhatsApp",
                      imageUrl:
                        "https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?w=1200&auto=format&fit=crop&q=80",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🔧 Dica de Troca de Óleo</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Alerta preventivo sobre lubrificação do motor com chamada para orçamento.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleApplyPreset({
                      title: "🛑 Barulho ao Frear ou Pedal Baixo? Confira o Sistema de Freios",
                      content:
                        "Chiados nas rodas, trepidação no volante ao frear ou pedal fundo são sinais claros de desgaste nas pastilhas e discos de freio. Faça um check-up de segurança antes de pegar a estrada.",
                      tags: "freios, pastilha de freio, disco de freio, revisão de segurança, mecânica automotiva",
                      metaDescription:
                        "Identifique os sinais de desgaste nas pastilhas e discos de freio e agende uma revisão de segurança.",
                      ctaType: "whatsapp",
                      ctaLabel: "Avaliar Freios Agora",
                      imageUrl:
                        "https://images.unsplash.com/photo-1486262715619-67b85e0b08d3?w=1200&auto=format&fit=crop&q=80",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🛑 Alerta de Freios & Suspensão</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Post educativo sobre segurança veicular com botão direto para WhatsApp.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleApplyPreset({
                      title: "🚗 Revisão Preventiva Completa: Viaje com Tranquilidade",
                      content:
                        "Vai viajar ou atingir a quilometragem de revisão? Realizamos diagnóstico computadorizado de injeção, suspensão, bateria, arrefecimento e ar-condicionado automotivo com transparência total.",
                      tags: "revisão preventiva, check-up automotivo, suspensão, alinhamento, injeção eletrônica",
                      metaDescription:
                        "Revisão preventiva completa com diagnóstico eletrônico, freios, suspensão e arrefecimento.",
                      ctaType: "whatsapp",
                      ctaLabel: "Agendar Revisão pelo WhatsApp",
                      imageUrl:
                        "https://images.unsplash.com/photo-1625047509168-a7026f36de04?w=1200&auto=format&fit=crop&q=80",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🚗 Revisão Preventiva</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Chamada para check-up completo e orçamento rápido por placa ou WhatsApp.
                  </p>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    handleApplyPreset({
                      title: "🎉 Condição Especial de Boas-Vindas: 15% OFF",
                      content:
                        "Agende seu primeiro atendimento online e garanta 15% de desconto especial. Vagas limitadas para horários agendados nesta semana.",
                      tags: "desconto, boas vindas, agendamento online, promoção local, atendimento de excelência",
                      metaDescription:
                        "Ganhe 15% OFF no seu primeiro atendimento agendado online. Atendimento de excelência e pontualidade.",
                      ctaType: "booking",
                      ctaLabel: "Agendar com Desconto",
                      imageUrl:
                        "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=800&auto=format&fit=crop&q=80",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">🎉 Oferta de Boas-Vindas</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Post promocional com chamada para agendamento online e palavras-chave de conversão.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleApplyPreset({
                      title: "✨ Novos Serviços & Procedimentos Especializados",
                      content:
                        "Atualizamos nosso catálogo com técnicas modernas e produtos de altíssimo padrão para garantir a melhor experiência e resultado impecável.",
                      tags: "novos serviços, qualidade premium, catálogo atualizado, atendimento, procedimentos",
                      metaDescription:
                        "Conheça as novas opções de serviços e tratamentos disponíveis com produtos e técnicas modernas.",
                      ctaType: "booking",
                      ctaLabel: "Conhecer Serviços",
                      imageUrl:
                        "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=800&auto=format&fit=crop&q=80",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">✨ Lançamento de Serviços</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Aviso de novidades no catálogo com chamada para agendamento.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    handleApplyPreset({
                      title: "⏰ Atendimento aos Finais de Semana & Dúvidas Rápidas",
                      content:
                        "Consulte nossos horários especiais de atendimento e tire dúvidas diretamente com nossa equipe no WhatsApp para reservar seu horário com conforto.",
                      tags: "horario de atendimento, agendamento de sabado, whatsapp direto, tirar duvidas",
                      metaDescription:
                        "Informações sobre horários de atendimento, agendamento aos finais de semana e contato WhatsApp.",
                      ctaType: "whatsapp",
                      ctaLabel: "Falar no WhatsApp",
                      imageUrl:
                        "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?w=800&auto=format&fit=crop&q=80",
                    })
                  }
                  className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-teal-400 hover:shadow-xs transition"
                >
                  <p className="text-xs font-bold text-slate-900">⏰ Comunicado & WhatsApp</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                    Informações de atendimento com botão direto para WhatsApp.
                  </p>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Formulário de Criação com Suporte a SEO */}
      {isAdding && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl border-2 border-indigo-500/30 bg-white p-6 sm:p-7 shadow-sm space-y-5"
        >
          <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <span>
                  {editingPostId
                    ? "Editar Publicação & SEO Local"
                    : "Publicação Otimizada para SEO Local"}
                </span>
                <span className="text-[10px] font-extrabold text-purple-700 bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-full">
                  Schema.org JSON-LD
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Escolha se o post aparece na vitrine do site ou fica apenas no painel para copiar no Google Meu Negócio.
              </p>
            </div>

            {/* Botão de Preenchimento com IA direto no Formulário */}
            <button
              type="button"
              onClick={handleGenerateAiPost}
              disabled={isGeneratingAi || isPending}
              className="flex items-center gap-2 px-3.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-lg shadow-sm transition-all text-xs disabled:opacity-50 disabled:cursor-not-allowed self-start sm:self-auto"
            >
              {isGeneratingAi ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Criando Post...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Preencher Campos com IA</span>
                </>
              )}
            </button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            {/* Título */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Título do Artigo / Publicação *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isAutomotive
                    ? "Ex: 5 Sinais de que o Freio do seu Carro Precisa de Revisão"
                    : "Ex: Dicas de Cuidados, Promoção da Semana ou Lançamento de Serviço"
                }
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            {/* Conteúdo */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Conteúdo da Publicação / Artigo *
              </label>
              <textarea
                required
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Descreva a novidade, dicas especializadas ou a oferta com clareza..."
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white p-3 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none leading-relaxed"
              />
            </div>

            {/* Tags de SEO Local */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5 text-indigo-700" />
                <span>Palavras-chave de SEO Local (Separadas por vírgula)</span>
              </label>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder={
                  isAutomotive
                    ? "Ex: revisão automotiva, troca de óleo, freios, suspensão, oficina mecânica"
                    : "Ex: corte degradê, são paulo, estética, horário marcado, promoção"
                }
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Termos que seus clientes buscam no Google para encontrar seu estabelecimento na região.
              </p>
            </div>

            {/* Meta Descrição */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Search className="h-3.5 w-3.5 text-indigo-700" />
                <span>Resumo para o Google / Meta Descrição (Opcional)</span>
              </label>
              <input
                type="text"
                maxLength={160}
                value={metaDescription}
                onChange={(e) => setMetaDescription(e.target.value)}
                placeholder="Breve resumo que aparece abaixo do link no Google (até 160 caracteres)"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            {/* FOTO DE CAPA / BANNER ILUSTRATIVO (COPIAR PROMPT, COLAR CTRL+V, GALERIA, CÂMERA) */}
            <div
              tabIndex={0}
              onPaste={handleCoverAreaPaste}
              className="sm:col-span-2 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition"
            >
              <input type="hidden" name="imageUrl" value={imageUrl} />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-800">
                    Foto de Capa / Banner Ilustrativo (Opcional)
                  </label>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Copie o prompt pronto para o Gemini/Imagen, cole a imagem com <strong>Ctrl+V</strong>, escolha da galeria ou tire uma foto pela câmera (compressão inteligente automática).
                  </p>
                </div>
              </div>

              {/* Grade limpa com 4 opções diretas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {/* 1) BOTÃO "Copiar Prompt da Capa" */}
                <button
                  type="button"
                  onClick={handleCopyCoverPrompt}
                  disabled={isUploadingPhoto || isPending}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3.5 py-3 text-xs font-bold shadow-xs transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                    copiedCoverPrompt
                      ? "bg-emerald-600 text-white"
                      : "bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white"
                  }`}
                >
                  {copiedCoverPrompt ? (
                    <>
                      <Check className="h-4 w-4 shrink-0" />
                      <span>Prompt Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 shrink-0" />
                      <span>Copiar Prompt da Capa</span>
                    </>
                  )}
                </button>

                {/* 2) BOTÃO "Colar Imagem (Ctrl+V)" */}
                <button
                  type="button"
                  onClick={handlePasteImageFromButton}
                  disabled={isUploadingPhoto || isPending}
                  className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-3 text-xs font-bold shadow-xs transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isUploadingPhoto ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                      <span>Enviando...</span>
                    </>
                  ) : (
                    <>
                      <ClipboardPaste className="h-4 w-4 shrink-0" />
                      <span>Colar Imagem (Ctrl+V)</span>
                    </>
                  )}
                </button>

                {/* 3) BOTÃO "Escolher da Galeria" */}
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  disabled={isUploadingPhoto || isPending}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 px-3.5 py-3 text-xs font-bold shadow-2xs transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ImageIcon className="h-4 w-4 text-indigo-600 shrink-0" />
                  <span>Escolher da Galeria</span>
                </button>

                {/* 4) BOTÃO "Tirar Foto (Câmera)" */}
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={isUploadingPhoto || isPending}
                  className="flex items-center justify-center gap-2 rounded-xl bg-teal-800 hover:bg-teal-900 text-white px-3.5 py-3 text-xs font-bold shadow-xs transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isUploadingPhoto ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                      <span>Processando...</span>
                    </>
                  ) : (
                    <>
                      <Camera className="h-4 w-4 shrink-0" />
                      <span>Tirar Foto (Câmera)</span>
                    </>
                  )}
                </button>
              </div>

              {/* Feedback visual ao copiar o prompt */}
              {copiedCoverPrompt && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Prompt copiado! Cole no seu gerador de imagens e depois pressione Ctrl+V aqui.</span>
                </div>
              )}

              {/* Inputs ocultos de Câmera e Galeria */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                id="camera-input"
                className="hidden"
                onChange={handlePhotoFileChange}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                id="gallery-input"
                className="hidden"
                onChange={handlePhotoFileChange}
              />

              {/* Alerta de erro de imagem */}
              {imageError && (
                <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>{imageError}</span>
                </div>
              )}

              {/* Preview imediato da imagem carregada com botão para remover/trocar */}
              {imageUrl ? (
                <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    <div className="relative aspect-16/9 w-full sm:w-48 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        key={imageUrl}
                        src={imageUrl}
                        alt={title || "Preview da capa do post"}
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-2 w-full">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>Foto de capa pronta para publicação</span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate font-mono">
                        {imageUrl}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handlePasteImageFromButton}
                          disabled={isUploadingPhoto}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer"
                        >
                          <ClipboardPaste className="h-3 w-3" />
                          <span>Colar Nova (Ctrl+V)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => galleryInputRef.current?.click()}
                          disabled={isUploadingPhoto}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer"
                        >
                          <ImageIcon className="h-3 w-3" />
                          <span>Trocar Foto</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleRemoveImage}
                          disabled={isUploadingPhoto}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Remover Imagem</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-4 py-4 text-center text-xs text-slate-500">
                  Nenhuma imagem selecionada. Use um dos 3 botões acima para gerar com IA, tirar uma foto com a câmera ou escolher da galeria.
                </div>
              )}
            </div>

            {/* Tipo de Chamada para Ação */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Ação do Botão (CTA)
              </label>
              <select
                value={ctaType}
                onChange={(e) => {
                  const val = e.target.value as "booking" | "whatsapp" | "link";
                  setCtaType(val);
                  if (isRestaurant) {
                    if (val === "link") {
                      setCtaLabel("Ver Cardápio & Pedir");
                      if (!ctaUrl) setCtaUrl(`/${slug}#cardapio`);
                    }
                    if (val === "whatsapp") setCtaLabel("Ver Cardápio & Pedir");
                    if (val === "booking") setCtaLabel("Reservar Mesa");
                  } else {
                    if (val === "booking") setCtaLabel("Agendar Horário Online");
                    if (val === "whatsapp") {
                      setCtaLabel(
                        isTowing
                          ? "Solicitar Guincho 24h"
                          : isAutomotive
                          ? "Solicitar Orçamento por Placa"
                          : "Chamar no WhatsApp"
                      );
                    }
                    if (val === "link") setCtaLabel("Saiba Mais");
                  }
                }}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
              >
                {isRestaurant ? (
                  <>
                    <option value="link">🍽️ Abrir Cardápio Digital</option>
                    <option value="whatsapp">💬 Chamar no WhatsApp</option>
                    <option value="booking">📅 Reservar Mesa / Horário</option>
                  </>
                ) : isCarDealership ? (
                  <>
                    <option value="link">🚘 Ver Estoque & Simular</option>
                    <option value="whatsapp">💬 Simular no WhatsApp</option>
                    <option value="booking">📅 Agendar Visita / Test-Drive</option>
                  </>
                ) : (
                  <>
                    <option value="booking">📅 Abrir Agendamento Online</option>
                    <option value="whatsapp">💬 Iniciar Conversa no WhatsApp</option>
                    <option value="link">🔗 Abrir Link Externo</option>
                  </>
                )}
              </select>
            </div>

            {/* Rótulo do Botão */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Texto do Botão
              </label>
              <input
                type="text"
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                placeholder={defaultCtaLabel}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs sm:text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>

            {/* URL Externa / Cardápio (se ctaType === link) */}
            {ctaType === "link" && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  {isRestaurant ? "Link do Cardápio Digital / Destino" : "Link de Destino"}
                </label>
                <input
                  type="text"
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  placeholder={
                    isRestaurant
                      ? `/${slug}#cardapio`
                      : "Ex: https://instagram.com/seu-perfil"
                  }
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
                />
              </div>
            )}
            {/* Controle de Visibilidade na Vitrine (show_on_site) */}
            <div className="sm:col-span-2 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  {showOnSite ? (
                    <Eye className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <EyeOff className="h-4 w-4 text-amber-600 shrink-0" />
                  )}
                  <span className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                    Exibir na Vitrine
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      showOnSite
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {showOnSite ? "Ativo no Site" : "Oculto (Apenas Google)"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  {showOnSite
                    ? 'Aparece automaticamente na seção "Blog & Conteúdo Especializado" da vitrine pública e no painel.'
                    : "Fica salvo apenas neste painel para copiar e publicar no Google Meu Negócio (não aparece no site)."}
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={showOnSite}
                onClick={() => setShowOnSite((prev) => !prev)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-1 ${
                  showOnSite ? "bg-emerald-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                    showOnSite ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {/* Bloco de Exportação Rápida para o Google Meu Negócio (GMB) */}
            {(title.trim() || content.trim()) && (
              <div className="sm:col-span-2 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5 text-blue-600" />
                      <span>Exportar para o Google Meu Negócio (Atualização)</span>
                    </h4>
                    <p className="text-[11px] text-blue-800/80 mt-0.5">
                      Texto formatado automaticamente no padrão do Google Business Profile com região, CTA e link oficial da vitrine ({formGmbPreviewText.length}/{GMB_MAX_CHARS} caracteres).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyForGmb("form", {
                          title,
                          content,
                          ctaLabel,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-xs transition cursor-pointer ${
                        copiedGmbKey === "form"
                          ? "bg-emerald-600 text-white"
                          : "bg-blue-600 hover:bg-blue-700 text-white"
                      }`}
                    >
                      {copiedGmbKey === "form" ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Copiado para colar no Google!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copiar para Google Meu Negócio</span>
                        </>
                      )}
                    </button>

                    {imageUrl && (
                      <button
                        type="button"
                        onClick={() => downloadPostImage(imageUrl, title)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-300 bg-white hover:bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 transition cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Baixar Imagem do Post</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setIsAdding(false);
              }}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={isPending || isGeneratingAi}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-800 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-teal-900 disabled:opacity-60 disabled:cursor-not-allowed transition"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{editingPostId ? "Salvando alterações..." : "Salvando publicação..."}</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>{editingPostId ? "Salvar Alterações" : "Postar Agora"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Lista de Publicações */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">
            Publicações ({posts.length})
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            {visibleOnSiteCount} na vitrine pública • {posts.length - visibleOnSiteCount} somente para Google Meu Negócio
          </span>
        </div>

        {posts.length === 0 ? (
          <div className="text-center py-10 space-y-3">
            <Newspaper className="mx-auto h-8 w-8 text-slate-300" />
            <p className="text-xs font-semibold text-slate-600">
              Nenhuma publicação cadastrada no momento.
            </p>
            <div>
              <button
                type="button"
                onClick={handleGenerateAiPost}
                disabled={isGeneratingAi || isPending}
                className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-medium rounded-lg shadow-sm transition-all text-xs disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isGeneratingAi ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Criando Post com IA...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Criar Primeiro Post com IA</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => {
              const visibleOnSite = isPostVisibleOnSite(post);
              const isCopied = copiedGmbKey === post.id;
              const isToggling = togglingId === post.id;

              return (
                <div
                  key={post.id}
                  className={`rounded-2xl border flex flex-col justify-between overflow-hidden transition shadow-2xs ${
                    visibleOnSite
                      ? "border-slate-200 bg-white"
                      : "border-amber-200/80 bg-amber-50/20"
                  }`}
                >
                  {/* Imagem do Post se houver */}
                  {post.image_url && (
                    <div className="relative aspect-16/9 w-full bg-slate-100 overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={post.image_url}
                        alt={post.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span>{formatDate(post.published_at)}</span>

                        {/* Switch rápido de 1 clique: Exibir na Vitrine */}
                        <button
                          type="button"
                          onClick={() => handleToggle(post)}
                          disabled={isToggling}
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold transition cursor-pointer disabled:opacity-60 ${
                            visibleOnSite
                              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                              : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                          }`}
                          title={
                            visibleOnSite
                              ? "Clique para ocultar do site (manter só para Google Meu Negócio)"
                              : "Clique para exibir na vitrine pública"
                          }
                        >
                          {isToggling ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : visibleOnSite ? (
                            <Eye className="h-3 w-3" />
                          ) : (
                            <EyeOff className="h-3 w-3" />
                          )}
                          <span>
                            {visibleOnSite ? "Exibir na Vitrine: Ativo" : "Oculto (Só Google)"}
                          </span>
                        </button>
                      </div>

                      <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 leading-snug">
                        {post.title}
                      </h4>

                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {post.content}
                      </p>

                      {/* Tags de SEO */}
                      {post.tags && post.tags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-1">
                          {post.tags.map((tag, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600"
                            >
                              <Tag className="h-2.5 w-2.5 text-slate-400" />
                              <span>{tag}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-slate-100">
                      {/* Ações de Exportação para Google Meu Negócio */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyForGmb(post.id, {
                              title: post.title,
                              content: post.content,
                              ctaLabel: post.cta_label,
                            })
                          }
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[11px] font-bold transition cursor-pointer ${
                            isCopied
                              ? "bg-emerald-600 text-white"
                              : "bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200"
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">Copiado para colar no Google!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">Copiar para Google Meu Negócio</span>
                            </>
                          )}
                        </button>

                        {post.image_url && (
                          <button
                            type="button"
                            onClick={() => downloadPostImage(post.image_url!, post.title)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 px-2.5 py-2 text-[11px] font-bold text-slate-700 transition cursor-pointer"
                            title="Baixar imagem do post para subir no Google Meu Negócio"
                          >
                            <Download className="h-3.5 w-3.5 shrink-0" />
                            <span>Baixar Imagem</span>
                          </button>
                        )}
                      </div>

                      {/* Footer do Card com CTA, Editar e Excluir */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-800 bg-teal-50 px-2.5 py-1 rounded-lg truncate">
                          {post.cta_type === "whatsapp" && (
                            <MessageCircle className="h-3 w-3 text-emerald-600 shrink-0" />
                          )}
                          {post.cta_type === "booking" && (
                            <Calendar className="h-3 w-3 text-teal-600 shrink-0" />
                          )}
                          {post.cta_type === "link" && (
                            <ExternalLink className="h-3 w-3 text-slate-500 shrink-0" />
                          )}
                          <span className="truncate">{post.cta_label || "Ação"}</span>
                        </span>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(post)}
                            className="p-1.5 text-slate-400 hover:text-indigo-700 rounded-lg hover:bg-indigo-50 transition cursor-pointer"
                            title="Editar publicação"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(post.id)}
                            disabled={deletingId === post.id}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition cursor-pointer"
                            title="Excluir post"
                          >
                            {deletingId === post.id ? (
                              <Loader2 className="h-4 w-4 animate-spin text-red-600" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

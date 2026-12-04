export type StoreEventType = "page_view" | "whatsapp_click" | "map_click";

/**
 * Dispara um evento leve para POST /api/track com keepalive: true
 * para garantir envio mesmo quando o clique abre uma nova aba (WhatsApp/Maps).
 * Cliques (whatsapp_click e map_click) nunca são bloqueados por sessionStorage.
 */
export function trackStoreEvent(
  storeId?: string | null,
  eventType?: StoreEventType,
  metadata?: string | null
): void {
  if (typeof window === "undefined" || !storeId || !eventType) return;

  try {
    void fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        store_id: storeId,
        event_type: eventType,
        metadata: metadata ? metadata.trim().slice(0, 200) : null,
      }),
      keepalive: true,
    })
      .then((res) => {
        if (!res.ok) {
          return res
            .json()
            .then((body) => {
              console.warn("[trackStoreEvent] Erro em /api/track:", res.status, body);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  } catch {
    // Nunca interrompe a navegação do usuário
  }
}

/**
 * Dispara page_view uma vez por sessão do navegador para cada loja
 * (evita contar múltiplos F5 seguidos sem bloquear cliques).
 */
export function trackStorePageViewOnce(storeId?: string | null): void {
  if (typeof window === "undefined" || !storeId) return;

  const storageKey = `em_store_pv_${storeId}`;
  try {
    if (window.sessionStorage.getItem(storageKey) === "1") {
      return;
    }
    window.sessionStorage.setItem(storageKey, "1");
  } catch {
    // Se sessionStorage estiver indisponível, dispara normalmente
  }

  trackStoreEvent(storeId, "page_view", null);
}

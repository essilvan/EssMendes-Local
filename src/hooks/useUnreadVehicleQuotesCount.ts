"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export const QUOTES_UNREAD_EVENT = "essmendes:quotes-unread-updated";

export function dispatchUnreadQuotesUpdate(count?: number) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(QUOTES_UNREAD_EVENT, {
      detail: typeof count === "number" ? { count } : undefined,
    })
  );
}

/**
 * Mantém o contador de orçamentos por placa não lidos sincronizado em tempo real:
 * - Consulta imediata ao montar
 * - Polling leve a cada 10 segundos (sem depender apenas de Realtime)
 * - Revalidação ao focar na aba do navegador
 * - Supabase Realtime (INSERT/UPDATE em vehicle_quotes)
 * - Evento instantâneo ao clicar na aba Orçamentos por Placa
 */
export function useUnreadVehicleQuotesCount(
  tenantId?: string | null,
  enabled = false,
  initialCount = 0
): number {
  const [count, setCount] = useState<number>(initialCount);

  useEffect(() => {
    setCount(initialCount);
  }, [initialCount, tenantId]);

  const fetchLatestCount = useCallback(async () => {
    if (!tenantId || !enabled) return;
    try {
      const res = await fetch(
        `/api/admin/quotes-unread-count?tenantId=${encodeURIComponent(tenantId)}`,
        { cache: "no-store" }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data?.count === "number") {
        setCount(data.count);
      }
    } catch {
      // Silencioso em falhas transitórias de rede
    }
  }, [tenantId, enabled]);

  useEffect(() => {
    if (!tenantId || !enabled) return;

    // 1. Consulta imediata ao montar/trocar de loja
    void fetchLatestCount();

    // 2. Polling automático a cada 10 segundos
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchLatestCount();
      }
    }, 10000);

    // 3. Revalida ao focar a aba do navegador
    const handleFocus = () => {
      void fetchLatestCount();
    };
    window.addEventListener("focus", handleFocus);

    // 4. Atualização imediata via evento customizado (ex: ao clicar em Orçamentos por Placa)
    const handleCustomEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ count?: number }>).detail;
      if (typeof detail?.count === "number") {
        setCount(detail.count);
      } else {
        void fetchLatestCount();
      }
    };
    window.addEventListener(QUOTES_UNREAD_EVENT, handleCustomEvent);

    // 5. Supabase Realtime escutando INSERT e UPDATE em vehicle_quotes para o tenant atual
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    try {
      const supabase = createClient();
      channel = supabase
        .channel(`vehicle-quotes-unread-${tenantId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "vehicle_quotes",
            filter: `tenant_id=eq.${tenantId}`,
          },
          () => {
            void fetchLatestCount();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "vehicle_quotes",
            filter: `tenant_id=eq.${tenantId}`,
          },
          () => {
            void fetchLatestCount();
          }
        )
        .subscribe();
    } catch {
      // Fallback garantido pelo polling de 10s + foco
    }

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener(QUOTES_UNREAD_EVENT, handleCustomEvent);
      if (channel) {
        try {
          const supabase = createClient();
          void supabase.removeChannel(channel);
        } catch {}
      }
    };
  }, [tenantId, enabled, fetchLatestCount]);

  return count;
}

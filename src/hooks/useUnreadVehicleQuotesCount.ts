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
 * Mantém o contador de orçamentos por placa não lidos sincronizado em tempo real
 * via Supabase Realtime (INSERT/UPDATE em vehicle_quotes) + revalidação ao focar janela.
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
      const res = await fetch("/api/admin/quotes-unread-count", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (typeof data?.count === "number") {
        setCount(data.count);
      }
    } catch {
      // Silencioso para não poluir console em desconexões momentâneas
    }
  }, [tenantId, enabled]);

  useEffect(() => {
    if (!tenantId || !enabled) return;

    // 1. Revalida ao focar a aba do navegador
    const handleFocus = () => {
      void fetchLatestCount();
    };
    window.addEventListener("focus", handleFocus);

    // 2. Atualização imediata via evento customizado (ex: ao clicar em Orçamentos por Placa)
    const handleCustomEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ count?: number }>).detail;
      if (typeof detail?.count === "number") {
        setCount(detail.count);
      } else {
        void fetchLatestCount();
      }
    };
    window.addEventListener(QUOTES_UNREAD_EVENT, handleCustomEvent);

    // 3. Supabase Realtime escutando INSERT e UPDATE em vehicle_quotes para o tenant atual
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
      // Fallback garantido pelo listener de foco caso Realtime não esteja habilitado
    }

    return () => {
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

"use client";

import React, { useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function AccessPanelButton() {
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleAccessPanel = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);

    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch (err) {
      console.warn("[AccessPanelButton] Aviso ao encerrar sessão anterior:", err);
    } finally {
      window.location.href = "/login";
    }
  };

  return (
    <button
      type="button"
      onClick={handleAccessPanel}
      disabled={isSigningOut}
      className="inline-flex items-center gap-2 rounded-xl bg-[#1A73E8] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1557B0] transition cursor-pointer disabled:opacity-70"
    >
      {isSigningOut ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Redirecionando...</span>
        </>
      ) : (
        <>
          <span>Acessar Painel</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </>
      )}
    </button>
  );
}

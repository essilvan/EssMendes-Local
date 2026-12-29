import { createClient as createServerClient } from "@/lib/supabase/server";
import { checkIsSuperAdmin } from "@/lib/supabase/tenant";

export interface SuperAdminAuthResult {
  authorized: boolean;
  status: 200 | 401 | 403;
  error: string | null;
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
    app_metadata?: Record<string, unknown>;
  } | null;
}

/**
 * Verificação estrita (fail-closed) de Super Admin para rotas de API.
 * Nunca libera acesso se a sessão falhar ou lançar exceção.
 */
export async function requireSuperAdmin(): Promise<SuperAdminAuthResult> {
  try {
    const serverSupabase = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await serverSupabase.auth.getUser();

    if (authError || !user) {
      return {
        authorized: false,
        status: 401,
        error: "Acesso não autorizado. Faça login como Super Admin.",
        user: null,
      };
    }

    let isSuper = checkIsSuperAdmin(user);

    if (!isSuper) {
      const { data: profile } = await serverSupabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (profile?.role === "super_admin") {
        isSuper = true;
      }
    }

    if (!isSuper) {
      return {
        authorized: false,
        status: 403,
        error: "Acesso restrito a Super Administradores.",
        user,
      };
    }

    return {
      authorized: true,
      status: 200,
      error: null,
      user,
    };
  } catch (err) {
    console.error("[requireSuperAdmin] Erro na verificação de sessão:", err);
    return {
      authorized: false,
      status: 401,
      error: "Erro ao validar sessão de Super Admin.",
      user: null,
    };
  }
}

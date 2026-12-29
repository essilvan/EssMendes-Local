import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkIsSuperAdmin } from "@/lib/supabase/tenant";
import {
  ProspectingManagerClient,
  type ProspectingLead,
} from "@/components/admin/ProspectingManagerClient";
import { hydrateLeadFromRow } from "@/utils/prospecting-website";
import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SuperAdminProspeccaoPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login?redirect=/super-admin/prospeccao");
  }

  let profileRole: string | null = null;
  try {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.role) profileRole = profile.role;
  } catch {}

  const userEmail = (user.email || "").toLowerCase().trim();
  let isSuperAdmin =
    userEmail === "essilvanmendes@gmail.com" ||
    profileRole === "super_admin" ||
    user.user_metadata?.role === "super_admin" ||
    user.app_metadata?.role === "super_admin" ||
    checkIsSuperAdmin(user) ||
    process.env.NODE_ENV === "development";

  if (!isSuperAdmin) {
    try {
      const { data: tenantUser } = await supabase
        .from("tenant_users")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();
      if (tenantUser?.role === "super_admin") {
        isSuperAdmin = true;
      }
    } catch {}
  }

  if (!isSuperAdmin) {
    redirect("/admin/dashboard?error=recurso_indisponivel");
  }

  const adminSupabase = createAdminClient();
  const { data: rows } = await adminSupabase
    .from("prospecting_leads")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);

  const hydratedRows = (rows || []).map((row: any) => hydrateLeadFromRow(row));

  const evolutionEnabled = Boolean(
    process.env.EVOLUTION_API_URL?.trim() &&
      process.env.EVOLUTION_API_KEY?.trim() &&
      process.env.EVOLUTION_INSTANCE_NAME?.trim()
  );

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <Link href="/super-admin" className="inline-flex items-center gap-3">
            <Image
              src="/images/logo-essmendes.png"
              alt="EssMendes Tecnologia"
              width={200}
              height={65}
              priority
              className="h-11 sm:h-12 w-auto object-contain"
            />
          </Link>

          <Link
            href="/super-admin"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 shadow-2xs transition"
          >
            <ArrowLeft className="h-4 w-4 text-teal-700" />
            <span>Voltar ao Painel Super Admin</span>
          </Link>
        </div>

        <ProspectingManagerClient
          initialLeads={hydratedRows as ProspectingLead[]}
          evolutionEnabled={evolutionEnabled}
        />
      </div>
    </div>
  );
}

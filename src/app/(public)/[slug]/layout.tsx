import React from "react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildTenantIconsMetadata } from "@/lib/favicon";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface PublicLayoutProps {
  children: React.ReactNode;
  params: Promise<{
    slug: string;
  }>;
}

async function resolveSlug(slugParam: string): Promise<string> {
  let cleanSlug =
    typeof slugParam === "string" ? decodeURIComponent(slugParam).trim() : "";
  if (!cleanSlug) {
    try {
      const headerList = await headers();
      const rawHost =
        headerList.get("x-forwarded-host") || headerList.get("host") || "";
      const host = rawHost.toLowerCase().split(":")[0];
      if (host.endsWith(".localhost")) {
        cleanSlug = host.replace(".localhost", "").trim();
      } else if (host.endsWith(".oficinatec.com.br")) {
        cleanSlug = host.replace(".oficinatec.com.br", "").trim();
      } else if (host.endsWith(".essmendes.com.br")) {
        cleanSlug = host.replace(".essmendes.com.br", "").trim();
      }
    } catch {
      // Ignora se headers não estiver disponível
    }
  }
  return cleanSlug;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cleanSlug = await resolveSlug(slug);
  const supabase = createAdminClient();

  let { data: tenant } = await supabase
    .from("tenants")
    .select("*")
    .or(`slug.eq.${cleanSlug},custom_domain.eq.${cleanSlug}`)
    .maybeSingle();

  if (!tenant) {
    const directRes = await supabase
      .from("tenants")
      .select("*")
      .eq("slug", cleanSlug)
      .maybeSingle();
    tenant = directRes.data;
  }

  if (!tenant) {
    return {
      icons: buildTenantIconsMetadata({ niche: "automotive" }),
    };
  }

  const { data: profile } = await supabase
    .from("tenant_profiles")
    .select("logo_url, business_category")
    .eq("tenant_id", tenant.id)
    .maybeSingle();

  return {
    icons: buildTenantIconsMetadata({
      logoUrl: profile?.logo_url || (tenant as any)?.logo_url || null,
      niche:
        (tenant as any)?.niche ||
        (tenant as any)?.theme_niche ||
        profile?.business_category ||
        (tenant as any)?.category ||
        "automotive",
      primaryColor: (tenant as any)?.theme_settings?.primaryColor || null,
    }),
  };
}

export default function PublicShowcaseLayout({ children }: PublicLayoutProps) {
  return (
    <div className="w-full max-w-full overflow-x-hidden">{children}</div>
  );
}

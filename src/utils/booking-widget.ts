export function isAutomotiveNiche(raw?: string | null): boolean {
  const norm = String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (!norm) return false;
  return /(auto|oficina|mecan|motor|freio|pneu|funilar|dealership|guincho|reboque)/.test(
    norm
  );
}

export function isAppointmentBasedNiche(raw?: string | null): boolean {
  const norm = String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (!norm) return false;
  return /(barbear|barber|salao|beleza|estetica|clinica|saude|odonto|dentist|spa|pet|veterin|tosa)/.test(
    norm
  );
}

/**
 * Resolve se o bloco "Faça seu Agendamento" deve ser exibido na vitrine pública.
 * Prioridade:
 * 1. Coluna explícita `tenants.show_booking_widget`
 * 2. Fallback em `tenants.theme_settings.show_booking_widget`
 * 3. Flags legadas (`hide_booking_widget`, `whatsapp_direct_only`, `permissions.bookings === false`)
 * 4. Padrão por nicho: `false` para automotivo/oficina, `true` para barbearia/salão/clínica, `false` nos demais.
 */
export function resolveShowBookingWidget(
  tenant?: Record<string, any> | null,
  profile?: Record<string, any> | null
): boolean {
  if (typeof tenant?.show_booking_widget === "boolean") {
    return tenant.show_booking_widget;
  }

  if (typeof tenant?.theme_settings?.show_booking_widget === "boolean") {
    return tenant.theme_settings.show_booking_widget;
  }

  if (
    tenant?.theme_settings?.hide_booking_widget === true ||
    tenant?.theme_settings?.whatsapp_direct_only === true ||
    tenant?.permissions?.bookings === false
  ) {
    return false;
  }

  const nicheCandidate =
    tenant?.niche ||
    tenant?.theme_niche ||
    tenant?.theme_settings?.niche ||
    tenant?.category ||
    tenant?.segment ||
    tenant?.template ||
    profile?.business_category ||
    profile?.template_id ||
    "";

  if (isAutomotiveNiche(nicheCandidate)) {
    return false;
  }

  if (isAppointmentBasedNiche(nicheCandidate)) {
    return true;
  }

  return false;
}

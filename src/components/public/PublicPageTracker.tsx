"use client";

import { useEffect } from "react";
import { recordAnalyticsEvent } from "@/actions/analytics";
import { trackStorePageViewOnce } from "@/utils/track-store-event";

interface PublicPageTrackerProps {
  tenantId: string;
}

export function PublicPageTracker({ tenantId }: PublicPageTrackerProps) {
  useEffect(() => {
    if (!tenantId) return;
    trackStorePageViewOnce(tenantId);
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    recordAnalyticsEvent(tenantId, "page_view", isMobile ? "mobile" : "desktop");
  }, [tenantId]);

  return null;
}

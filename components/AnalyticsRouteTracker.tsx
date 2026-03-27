import { usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { trackScreen } from "@/lib/analytics";

export function AnalyticsRouteTracker() {
  const pathname = usePathname();
  const lastTracked = useRef("");

  useEffect(() => {
    if (!pathname || pathname === lastTracked.current) return;
    lastTracked.current = pathname;
    trackScreen(pathname).catch(() => {});
  }, [pathname]);

  return null;
}

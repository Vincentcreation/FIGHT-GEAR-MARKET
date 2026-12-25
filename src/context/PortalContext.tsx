"use client";

import { useContext, type ReactNode } from "react";
import { connectedPortal } from "@/lib/supabase/client";
import { DemoPortalProvider } from "./DemoPortalProvider";
import { SupabasePortalProvider } from "./SupabasePortalProvider";
import { PortalContext } from "./portal-context";

export function PortalProvider({ children }: { children: ReactNode }) {
  return connectedPortal ? (
    <SupabasePortalProvider>{children}</SupabasePortalProvider>
  ) : (
    <DemoPortalProvider>{children}</DemoPortalProvider>
  );
}

export function usePortal() {
  const context = useContext(PortalContext);
  if (!context) throw new Error("usePortal must be used within PortalProvider");
  return context;
}

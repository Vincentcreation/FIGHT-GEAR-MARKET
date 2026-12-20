"use client";

import { usePortal } from "@/context/PortalContext";

export function DemoBanner() {
  const { mode } = usePortal();
  return (
    <div className="demo-banner" role="status">
      <span className="demo-banner__mark">DEMO</span>
      <p>
        {mode === "demo"
          ? "Preview collection · Sample products · No real payments"
          : "Marketplace preview · Orders and payments are simulated"}
      </p>
    </div>
  );
}

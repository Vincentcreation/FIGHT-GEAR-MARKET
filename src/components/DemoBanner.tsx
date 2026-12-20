"use client";

import { usePortal } from "@/context/PortalContext";

export function DemoBanner() {
  const { mode } = usePortal();
  return (
    <div className="demo-banner" role="status">
      <span className="demo-banner__mark">DEMO</span>
      <p>
        {mode === "demo"
          ? "Local marketplace demo with fictional brands and simulated orders."
          : "Marketplace preview. Orders, payments, and shipping are simulated."}
      </p>
    </div>
  );
}

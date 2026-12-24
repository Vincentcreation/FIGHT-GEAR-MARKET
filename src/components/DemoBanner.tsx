"use client";

import { usePortal } from "@/context/PortalContext";
import { useMarketplace } from "@/context/MarketplaceContext";

export function DemoBanner() {
  const { mode, storageWarning: portalWarning } = usePortal();
  const { storageWarning, storageRecovered } = useMarketplace();
  return (
    <>
      <div className="demo-banner" role="status">
        <span className="demo-banner__mark">DEMO</span>
        <p>
          {mode === "demo"
            ? "Preview collection · Sample products · No real payments"
            : "Marketplace preview · Orders and payments are simulated"}
        </p>
      </div>
      {portalWarning || storageWarning ? (
        <aside
          className="storage-notice"
          role="alert"
          aria-label="Browser storage notice"
        >
          {portalWarning || storageWarning}
        </aside>
      ) : null}
      {storageRecovered ? (
        <p className="storage-notice" role="status">
          Some saved cart or demo order data could not be loaded. Valid items
          and orders were kept.
        </p>
      ) : null}
    </>
  );
}

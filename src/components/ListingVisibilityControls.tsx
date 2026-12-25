"use client";

import { useState } from "react";
import { usePortal } from "@/context/PortalContext";
import type { PortalListing } from "@/lib/portal";

export function ListingVisibilityControls({
  listing,
}: {
  listing: PortalListing;
}) {
  const { setListingVisibility, refresh } = usePortal();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (listing.status !== "published") return null;
  async function change() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const saved = await setListingVisibility(
        listing.id,
        listing.revision ?? 1,
        !listing.paused,
      );
      setMessage(
        saved
          ? saved.paused
            ? "Product paused in the shop."
            : "Product is live in the shop."
          : "Visibility could not be confirmed. Refresh to check the current state before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="listing-visibility"
      aria-label="Shop visibility"
      data-shop-visibility={listing.paused ? "paused" : "live"}
    >
      <div>
        <h2>{listing.paused ? "Paused in shop" : "Live in shop"}</h2>
        <p>
          {listing.paused
            ? "This product is hidden from shoppers. Keep managing its stock and reviewed content, then resume it when ready."
            : "Pause this product to hide it from the shop and prevent new orders while it is unavailable."}
        </p>
        <p className="muted">
          Existing accepted orders and support cases remain available. A content
          approval keeps your current visibility choice.
        </p>
      </div>
      <div className="action-row">
        <button
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void change()}
        >
          {listing.paused ? "Resume product" : "Pause product"}
        </button>
        <button
          className="text-btn"
          disabled={busy}
          onClick={() => {
            setMessage("");
            void refresh();
          }}
        >
          Refresh visibility
        </button>
      </div>
      {message ? <p role="status">{message}</p> : null}
    </section>
  );
}

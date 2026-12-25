"use client";

import { useState } from "react";
import { usePortal } from "@/context/PortalContext";
import {
  listingChangeIsStale,
  listingContent,
  type ListingChange,
} from "@/lib/listing-changes";
import type { PortalListing } from "@/lib/portal";
import { ListingContentPreview } from "./ListingContentPreview";

function ContentReview({
  change,
  listing,
}: {
  change: ListingChange;
  listing: PortalListing;
}) {
  const { advanceContentUpdate, brands } = usePortal();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const stale = listingChangeIsStale(change, listing);
  async function decide(action: "approve" | "reject") {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (
        !(await advanceContentUpdate(change.id, change.revision, action, {
          note,
        }))
      )
        setMessage(
          "Decision could not be confirmed. Refresh to check the update before retrying.",
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article
      className="content-update-review"
      aria-label={`Review content update for ${listing.name}`}
    >
      <h3>{listing.name}</h3>
      {listing.paused ? (
        <p className="callout">
          Paused in shop. Approving this correction keeps the product paused
          until the supplier resumes it.
        </p>
      ) : null}
      <p className="muted">
        {brands.find((item) => item.id === change.brandId)?.name ??
          change.brandId}{" "}
        · Reference {change.id} · Revision {change.revision}
      </p>
      {stale ? (
        <p className="callout" role="alert">
          This proposal is based on older content. Request a fresh update from
          the supplier.
        </p>
      ) : null}
      <details className="review-details">
        <summary>Compare published and proposed content</summary>
        <div className="content-update-comparison">
          <ListingContentPreview
            listing={listing}
            content={listingContent(listing)}
            label="Published content"
            reference={`${change.id}-current`}
          />
          <ListingContentPreview
            listing={listing}
            content={change.proposedContent}
            label="Proposed content"
            reference={`${change.id}-proposal`}
          />
        </div>
      </details>
      <label className="content-update-note">
        <span id={`decision-${change.id}`}>Content review note</span>
        <textarea
          aria-labelledby={`decision-${change.id}`}
          rows={3}
          maxLength={2000}
          disabled={busy}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <p className="muted">
        Add a note when requesting changes. Approval publishes the proposed text
        and details together and preserves current stock.
      </p>
      <div className="action-row">
        <button
          className="btn btn-primary"
          disabled={busy || stale}
          onClick={() => void decide("approve")}
        >
          Approve content update
        </button>
        <button
          className="btn btn-secondary"
          disabled={busy || !note.trim()}
          onClick={() => void decide("reject")}
        >
          Request content changes
        </button>
      </div>
      {message ? (
        <p className="form-feedback" role="status">
          {message}
        </p>
      ) : null}
    </article>
  );
}
export function ListingChangeQueue() {
  const { account, listingChanges, listings, error, refresh } = usePortal();
  if (account?.role !== "admin") return null;
  const pending = listingChanges
    .filter((change) => change.status === "pending_review")
    .sort((a, b) =>
      (a.submittedAt ?? a.updatedAt).localeCompare(
        b.submittedAt ?? b.updatedAt,
      ),
    );
  return (
    <section
      className="section content-update-queue"
      id="content-review"
      aria-label="Published content updates"
    >
      <div className="section__head">
        <h2>Published content updates</h2>
        <button className="btn btn-secondary" onClick={() => void refresh()}>
          Refresh content queue
        </button>
      </div>
      <p className="muted">
        Review corrections to products already available in the shop.
      </p>
      {error ? (
        <p className="callout" role="alert">
          {error}
        </p>
      ) : null}
      {!pending.length ? (
        <p className="muted">
          No published content updates waiting for review.
        </p>
      ) : (
        pending.map((change) => {
          const listing = listings.find((item) => item.id === change.listingId);
          return listing ? (
            <ContentReview
              key={`${change.id}:${change.revision}`}
              change={change}
              listing={listing}
            />
          ) : (
            <p className="callout" key={change.id}>
              Product unavailable. Refresh before reviewing.
            </p>
          );
        })
      )}
    </section>
  );
}

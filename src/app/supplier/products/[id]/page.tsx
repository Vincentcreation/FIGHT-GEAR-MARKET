"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PortalGate } from "@/components/PortalGate";
import { usePortal } from "@/context/PortalContext";
import { LISTING_STATUS_LABELS, type PortalListing } from "@/lib/portal";
import { CATEGORY_LABELS } from "@/lib/types";
import type { DraftInput } from "@/context/portal-context";
import { formatUsd } from "@/lib/money";

function ListingEditor({ listing }: { listing: PortalListing }) {
  const { updateDraft, submitForReview } = usePortal();
  const [fields, setFields] = useState<DraftInput>({
    name: listing.name,
    summary: listing.summary,
    description: listing.description,
    category: listing.category,
    color: listing.color,
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const editable = listing.status === "draft" || listing.status === "rejected";
  const dirty = Object.entries(fields).some(
    ([key, value]) => value !== listing[key as keyof DraftInput],
  );

  async function save(submit: boolean) {
    if (busy || !editable) return;
    setMessage(null);
    if (!fields.name.trim()) {
      setMessage("Product name is required.");
      return;
    }
    setBusy(true);
    const saved = dirty ? await updateDraft(listing.id, fields) : listing;
    if (!saved) {
      setMessage("Could not save this draft. Check the listing and try again.");
      setBusy(false);
      return;
    }
    const updated = submit ? await submitForReview(listing.id) : saved;
    if (!updated) setMessage("Could not submit this listing.");
    else setMessage(submit ? "Submitted for admin review." : "Draft saved.");
    setBusy(false);
  }

  return (
    <div className="portal-page" data-listing-status={listing.status}>
      <header className="page-intro">
        <p className="eyebrow" data-testid="listing-status">
          {LISTING_STATUS_LABELS[listing.status]}
        </p>
        <h1>{listing.name}</h1>
        <p>
          {editable
            ? "Save your changes, then submit the draft for review."
            : "Your listing is locked during review and after publication."}
        </p>
      </header>
      <form
        className="portal-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
      >
        <label>
          Product name
          <input
            value={fields.name}
            disabled={!editable || busy}
            required
            onChange={(event) =>
              setFields({ ...fields, name: event.target.value })
            }
          />
        </label>
        <label>
          Summary
          <input
            value={fields.summary}
            disabled={!editable || busy}
            onChange={(event) =>
              setFields({ ...fields, summary: event.target.value })
            }
          />
        </label>
        <label>
          Description
          <textarea
            rows={4}
            value={fields.description}
            disabled={!editable || busy}
            onChange={(event) =>
              setFields({ ...fields, description: event.target.value })
            }
          />
        </label>
        <label>
          Category
          <select
            value={fields.category}
            disabled={!editable || busy}
            onChange={(event) =>
              setFields({
                ...fields,
                category: event.target.value as DraftInput["category"],
              })
            }
          >
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {editable ? (
          <button
            type="submit"
            className="btn btn-secondary"
            disabled={busy || !dirty}
          >
            Save changes
          </button>
        ) : null}
      </form>
      <section className="brand-cart">
        <h2>Variants</h2>
        <ul className="cart-lines">
          {listing.variants.map((variant) => (
            <li key={variant.id}>
              <div>
                <p className="cart-lines__name">{variant.label}</p>
                <p className="muted">
                  SKU {variant.sku} · stock {variant.stock}
                </p>
              </div>
              <p>{formatUsd(variant.priceUsd)}</p>
            </li>
          ))}
        </ul>
      </section>
      {listing.reviewNote ? (
        <aside className="callout" role="note" data-testid="admin-note">
          Admin note: {listing.reviewNote}
        </aside>
      ) : null}
      <div className="action-row">
        {editable ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void save(true)}
          >
            {busy ? "Saving…" : "Submit for review"}
          </button>
        ) : null}
        {listing.status === "published" ? (
          <Link href={"/products/" + listing.slug} className="btn btn-primary">
            View in catalog
          </Link>
        ) : null}
        <Link href="/supplier" className="btn btn-secondary">
          Back
        </Link>
      </div>
      {message ? (
        <p
          className="form-feedback"
          role="status"
          data-testid="listing-feedback"
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}

function SupplierListingEditor() {
  const params = useParams<{ id: string }>();
  const { getListing, account } = usePortal();
  const listing = getListing(params.id);
  if (!listing || listing.brandId !== account?.brandId) {
    return (
      <div className="empty-state">
        <h1>Listing not found</h1>
        <p>You can manage listings for your own brand.</p>
        <Link href="/supplier">Back to supplier home</Link>
      </div>
    );
  }
  return <ListingEditor key={listing.id} listing={listing} />;
}

export default function SupplierProductPage() {
  return (
    <PortalGate role="supplier">
      <SupplierListingEditor />
    </PortalGate>
  );
}

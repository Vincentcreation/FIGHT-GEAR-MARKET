"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import { PortalGate } from "@/components/PortalGate";
import { ProductDetailsEditor } from "@/components/ProductDetailsEditor";
import { ListingContentPreview } from "@/components/ListingContentPreview";
import { usePortal } from "@/context/PortalContext";
import {
  activeListingChange,
  CHANGE_STATUS_LABELS,
  listingChangeIsStale,
  listingContent,
  normalizeListingContent,
  type ListingChange,
  type ListingContent,
} from "@/lib/listing-changes";
import type { PortalListing } from "@/lib/portal";

function ChangeEditor({
  listing,
  change,
}: {
  listing: PortalListing;
  change: ListingChange;
}) {
  const { advanceContentUpdate, error } = usePortal();
  const [content, setContent] = useState<ListingContent>(() =>
    structuredClone(change.proposedContent),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const stale = listingChangeIsStale(change, listing);
  const editable = ["draft", "rejected"].includes(change.status) && !stale;
  const dirty =
    JSON.stringify(content) !== JSON.stringify(change.proposedContent);
  const unchanged =
    JSON.stringify(change.baseContent) ===
    JSON.stringify(change.proposedContent);
  async function act(action: "save" | "submit" | "withdraw") {
    if (busy) return;
    let normalized: ListingContent | undefined;
    try {
      if (action === "save")
        normalized = normalizeListingContent(content, listing);
    } catch (error) {
      setMessage((error as Error).message);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const result = await advanceContentUpdate(
        change.id,
        change.revision,
        action,
        normalized ? { content: normalized } : {},
      );
      if (!result)
        setMessage(
          "The action could not be confirmed. Refresh to check this update before retrying.",
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="content-update-editor"
      aria-label="Content update draft"
      data-change-status={change.status}
      data-change-revision={change.revision}
    >
      <h2>{CHANGE_STATUS_LABELS[change.status]}</h2>
      <p className="muted">
        Reference {change.id} · Revision {change.revision}
      </p>
      {change.reviewNote ? (
        <p className="callout">
          <strong>Review note: </strong>
          {change.reviewNote}
        </p>
      ) : null}
      {stale ? (
        <p className="callout" role="alert">
          The published content changed since this draft was started. Withdraw
          this update and start a fresh one.
        </p>
      ) : null}
      {error ? (
        <p className="callout" role="alert">
          {error}
        </p>
      ) : null}
      <form
        className="portal-form"
        onSubmit={(event) => {
          event.preventDefault();
          void act("save");
        }}
      >
        <label>
          <span id="update-product-name">Product name</span>
          <input
            aria-labelledby="update-product-name"
            required
            maxLength={200}
            value={content.name}
            disabled={!editable || busy}
            onChange={(e) => setContent({ ...content, name: e.target.value })}
          />
        </label>
        <label>
          <span id="update-summary">Summary</span>
          <textarea
            aria-labelledby="update-summary"
            rows={3}
            maxLength={500}
            value={content.summary}
            disabled={!editable || busy}
            onChange={(e) =>
              setContent({ ...content, summary: e.target.value })
            }
          />
        </label>
        <label>
          <span id="update-description">Description</span>
          <textarea
            aria-labelledby="update-description"
            rows={5}
            maxLength={10000}
            value={content.description}
            disabled={!editable || busy}
            onChange={(e) =>
              setContent({ ...content, description: e.target.value })
            }
          />
        </label>
        <ProductDetailsEditor
          value={content.details}
          onChange={(details) => setContent({ ...content, details })}
          labels={listing.variants.map((item) => item.label)}
          disabled={!editable || busy}
        />
        {editable ? (
          <>
            <p className="muted">
              Save your draft, then submit the saved version for review. The
              published product stays available while you work.
            </p>
            <div className="action-row">
              <button
                type="submit"
                className="btn btn-secondary"
                disabled={busy || !dirty}
              >
                Save content draft
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || dirty || unchanged}
                onClick={() => void act("submit")}
              >
                Submit content update
              </button>
            </div>
          </>
        ) : null}
      </form>
      <div className="action-row">
        <button
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void act("withdraw")}
        >
          Withdraw update
        </button>
      </div>
      {message ? (
        <p className="form-feedback" role="status">
          {message}
        </p>
      ) : null}
      {change.status === "pending_review" ? (
        <p className="callout">
          Your saved update is in review. You can withdraw it if further
          corrections are needed.
        </p>
      ) : null}
      <div className="content-update-comparison">
        <ListingContentPreview
          listing={listing}
          content={listingContent(listing)}
          label="Published content"
          reference="current"
        />
        <ListingContentPreview
          listing={listing}
          content={change.proposedContent}
          label="Proposed content"
          reference="proposal"
        />
      </div>
    </section>
  );
}

function ContentWorkspace() {
  const params = useParams<{ id: string }>();
  const {
    account,
    getListing,
    listingChanges,
    createContentUpdate,
    refresh,
    error,
  } = usePortal();
  const listing = getListing(params.id);
  const [busy, setBusy] = useState(false);
  const requestId = useRef<string | null>(null);
  if (
    !listing ||
    listing.brandId !== account?.brandId ||
    listing.status !== "published"
  )
    return (
      <div className="empty-state">
        <h1>Published product unavailable</h1>
        <Link href="/supplier">Back to supplier home</Link>
      </div>
    );
  const changes = listingChanges
    .filter((item) => item.listingId === listing.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const active = changes.find(activeListingChange);
  const history = changes.filter((item) => !activeListingChange(item));
  async function start() {
    if (busy || !listing) return;
    if (
      !requestId.current ||
      changes.some((change) => change.id === requestId.current)
    )
      requestId.current = crypto.randomUUID();
    setBusy(true);
    try {
      if (await createContentUpdate(listing.id, requestId.current))
        requestId.current = null;
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="portal-page content-update-page">
      <header className="page-intro">
        <p className="eyebrow">Published product</p>
        <h1>Update product content</h1>
        <p>
          Propose corrections to the name, descriptions, specifications, care
          instructions and size guide. An admin reviews your saved proposal
          before it appears in the shop.
        </p>
      </header>
      <div className="action-row">
        <Link
          className="btn btn-secondary"
          href={`/supplier/products/${listing.id}`}
        >
          Product &amp; stock
        </Link>
        {!listing.paused ? (
          <Link
            className="btn btn-secondary"
            href={`/products/${listing.slug}`}
          >
            View in shop
          </Link>
        ) : (
          <p className="muted">
            Paused in shop · You can continue this content update.
          </p>
        )}
        <button
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void refresh()}
        >
          Refresh updates
        </button>
      </div>
      {!active && error ? (
        <p className="callout" role="alert">
          {error}
        </p>
      ) : null}
      {active ? (
        <ChangeEditor
          key={`${active.id}:${active.revision}`}
          listing={listing}
          change={active}
        />
      ) : (
        <section className="summary-card">
          <h2>Start a content update</h2>
          <p>
            Create one private draft for this published product. You can
            continue updating its stock from the product editor.
          </p>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void start()}
          >
            Create content draft
          </button>
        </section>
      )}
      {history.length ? (
        <section className="section" aria-label="Content update history">
          <h2>Content update history</h2>
          {history.map((change) => (
            <details className="content-update-history" key={change.id}>
              <summary>
                {CHANGE_STATUS_LABELS[change.status]} ·{" "}
                {new Date(change.updatedAt).toLocaleDateString("en-CA")} ·{" "}
                {change.proposedContent.name}
              </summary>
              <p className="muted">
                Reference {change.id} · Revision {change.revision}
              </p>
              {change.reviewNote ? (
                <p className="callout">Review note: {change.reviewNote}</p>
              ) : null}
              <ListingContentPreview
                listing={listing}
                content={change.proposedContent}
                label="Saved proposal"
                reference={change.id}
              />
            </details>
          ))}
        </section>
      ) : null}
    </div>
  );
}
export default function ListingChangesPage() {
  return (
    <PortalGate role="supplier">
      <ContentWorkspace />
    </PortalGate>
  );
}

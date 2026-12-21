"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { PortalGate } from "@/components/PortalGate";
import { usePortal } from "@/context/PortalContext";
import {
  defaultVariantsForCategory,
  LISTING_STATUS_LABELS,
  type PortalListing,
} from "@/lib/portal";
import { CATEGORY_LABELS } from "@/lib/types";
import type { DraftInput } from "@/context/portal-context";
import { ProductPhoto } from "@/components/ProductPhoto";
import type { Variant } from "@/lib/types";
import { ProductInputError, validateVariants } from "@/lib/product-validation";
import { normalizeProductDetails } from "@/lib/product-details";
import { ProductDetailsEditor } from "@/components/ProductDetailsEditor";
import { ListingVisibilityControls } from "@/components/ListingVisibilityControls";

type VariantFields = Omit<Variant, "priceUsd" | "stock"> & {
  priceUsd: string;
  stock: string;
};
const variantFields = (variants: Variant[]): VariantFields[] =>
  variants.map((variant) => ({
    ...variant,
    priceUsd: String(variant.priceUsd),
    stock: String(variant.stock),
  }));
function parseVariants(fields: VariantFields[]): Variant[] {
  if (fields.some((field) => !field.stock.trim() || !field.priceUsd.trim()))
    throw new ProductInputError("Enter a price and stock for every variant.");
  const variants = fields.map((field) => ({
    ...field,
    label: field.label.trim(),
    sku: field.sku.trim(),
    priceUsd: Number(field.priceUsd),
    stock: Number(field.stock),
  }));
  validateVariants(variants);
  return variants;
}

function ListingEditor({ listing }: { listing: PortalListing }) {
  const { updateDraft, submitForReview, addPhoto, removePhoto, updateStock } =
    usePortal();
  const [fields, setFields] = useState<DraftInput>({
    name: listing.name,
    summary: listing.summary,
    description: listing.description,
    category: listing.category,
    color: listing.color,
  });
  const [variants, setVariants] = useState(() =>
    variantFields(listing.variants),
  );
  const [details, setDetails] = useState(() =>
    normalizeProductDetails(listing.details, listing.variants),
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const editable = listing.status === "draft" || listing.status === "rejected";
  const variantsDirty =
    JSON.stringify(variants) !==
    JSON.stringify(variantFields(listing.variants));
  const dirty =
    JSON.stringify(details) !==
      JSON.stringify(
        normalizeProductDetails(listing.details, listing.variants),
      ) ||
    variantsDirty ||
    Object.entries(fields).some(
      ([key, value]) => value !== listing[key as keyof DraftInput],
    );

  async function save(submit: boolean) {
    if (busy || !editable) return;
    setMessage(null);
    if (!fields.name.trim()) {
      setMessage("Product name is required.");
      return;
    }
    let parsed: Variant[];
    let parsedDetails;
    try {
      parsed = parseVariants(variants);
      parsedDetails = normalizeProductDetails(details, parsed);
    } catch (error) {
      setMessage((error as Error).message);
      return;
    }
    setBusy(true);
    const saved = dirty
      ? await updateDraft(listing.id, {
          ...fields,
          variants: parsed,
          details: parsedDetails,
        })
      : listing;
    if (!saved) {
      setMessage("Could not save this draft. Check the listing and try again.");
      setBusy(false);
      return;
    }
    setFields({
      ...fields,
      name: saved.name,
      summary: saved.summary,
      description: saved.description,
    });
    setVariants(variantFields(saved.variants));
    setDetails(normalizeProductDetails(saved.details, saved.variants));
    const updated = submit ? await submitForReview(listing.id) : saved;
    if (!updated) setMessage("Could not submit this listing.");
    else setMessage(submit ? "Submitted for admin review." : "Draft saved.");
    setBusy(false);
  }

  async function photoChange(operation: () => Promise<PortalListing | null>) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await operation();
      setMessage(
        result
          ? "Photos saved."
          : "Could not save the photo. Check the message above and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveInventory() {
    if (busy) return;
    let parsed: Variant[];
    try {
      parsed = parseVariants(variants);
    } catch (error) {
      setMessage((error as Error).message);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const saved = await updateStock(listing.id, parsed);
      if (saved) setVariants(variantFields(saved.variants));
      setMessage(
        saved
          ? "Stock saved."
          : "Could not save stock. Refresh the listing and try again.",
      );
    } finally {
      setBusy(false);
    }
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
            : listing.status === "published"
              ? "Your listing is published. You can update stock for each variant below."
              : "Your listing is locked during review."}
        </p>
      </header>
      <ListingVisibilityControls listing={listing} />
      {listing.status === "published" ? (
        <p className="callout">
          <Link href={`/supplier/products/${listing.id}/changes`}>
            Propose a content update
          </Link>{" "}
          for the product texts, specifications and size guide. Your saved
          proposal will be reviewed before publication.
        </p>
      ) : null}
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
            maxLength={200}
            onChange={(event) =>
              setFields({ ...fields, name: event.target.value })
            }
          />
        </label>
        <label>
          Summary
          <input
            maxLength={500}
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
            maxLength={10000}
            value={fields.description}
            disabled={!editable || busy}
            onChange={(event) =>
              setFields({ ...fields, description: event.target.value })
            }
          />
        </label>
        <label>
          <span id="product-category-label">Category</span>
          <select
            aria-labelledby="product-category-label"
            value={fields.category}
            disabled={!editable || busy}
            onChange={(event) => {
              const category = event.target.value as DraftInput["category"];
              setFields({ ...fields, category });
              setVariants(variantFields(defaultVariantsForCategory(category)));
              setDetails({ ...details, sizeGuide: null });
            }}
          >
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {editable ? (
          <p className="muted">
            Changing category resets the default variants and clears the size
            guide.
          </p>
        ) : null}
        <section aria-labelledby="variants-title">
          <h2 id="variants-title">Variants</h2>
          <p className="muted">
            Set a label, SKU, price in USD and available stock for each option.
          </p>
          <div className="variant-editor">
            {variants.map((variant, index) => (
              <fieldset
                key={variant.id}
                className="variant-editor__row"
                data-testid="variant-row"
              >
                <legend>Variant {index + 1}</legend>
                <label>
                  Label
                  <input
                    value={variant.label}
                    maxLength={100}
                    required
                    disabled={!editable || busy}
                    onChange={(event) =>
                      setVariants(
                        variants.map((row, i) =>
                          i === index
                            ? { ...row, label: event.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  SKU
                  <input
                    value={variant.sku}
                    maxLength={100}
                    required
                    disabled={!editable || busy}
                    onChange={(event) =>
                      setVariants(
                        variants.map((row, i) =>
                          i === index
                            ? { ...row, sku: event.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Price (USD)
                  <input
                    type="number"
                    min="0.01"
                    max="1000000"
                    step="0.01"
                    required
                    value={variant.priceUsd}
                    disabled={!editable || busy}
                    onChange={(event) =>
                      setVariants(
                        variants.map((row, i) =>
                          i === index
                            ? { ...row, priceUsd: event.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                </label>
                <label>
                  Stock
                  <input
                    type="number"
                    min="0"
                    max="1000000"
                    step="1"
                    required
                    value={variant.stock}
                    disabled={
                      busy || (!editable && listing.status !== "published")
                    }
                    onChange={(event) =>
                      setVariants(
                        variants.map((row, i) =>
                          i === index
                            ? { ...row, stock: event.target.value }
                            : row,
                        ),
                      )
                    }
                  />
                </label>
                {editable ? (
                  <button
                    className="text-btn"
                    type="button"
                    aria-label={`Remove variant ${index + 1}`}
                    disabled={busy || variants.length === 1}
                    onClick={() =>
                      setVariants(variants.filter((_, i) => i !== index))
                    }
                  >
                    Remove
                  </button>
                ) : null}
              </fieldset>
            ))}
          </div>
          {editable ? (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || variants.length >= 100}
              onClick={() =>
                setVariants([
                  ...variants,
                  {
                    id: crypto.randomUUID(),
                    label: "",
                    sku: "",
                    priceUsd: "",
                    stock: "0",
                  },
                ])
              }
            >
              Add variant
            </button>
          ) : null}
        </section>
        <ProductDetailsEditor
          value={details}
          onChange={setDetails}
          labels={variants.map((variant) => variant.label)}
          disabled={!editable || busy}
        />
        {editable ? (
          <button
            type="submit"
            className="btn btn-secondary"
            disabled={busy || !dirty}
          >
            Save changes
          </button>
        ) : null}
        {listing.status === "published" ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !variantsDirty}
            onClick={() => void saveInventory()}
          >
            Save stock
          </button>
        ) : null}
      </form>
      <section className="portal-form" aria-labelledby="photos-title">
        <h2 id="photos-title">Product photos</h2>
        <p className="muted">
          Up to six JPEG, PNG or WebP photos (12 MB each). The first photo is
          your catalog cover.
        </p>
        <div className="photo-editor">
          {(listing.images ?? []).map((image, index) => (
            <div key={image.path} className="photo-editor__item">
              <ProductPhoto
                image={image}
                name={listing.name}
                color={listing.color}
              />
              <p>{index === 0 ? "Cover photo" : `Photo ${index + 1}`}</p>
              {editable ? (
                <div className="action-row">
                  {index > 0 ? (
                    <button
                      type="button"
                      className="text-btn"
                      disabled={busy}
                      aria-label={`Set photo ${index + 1} as cover`}
                      onClick={() =>
                        void photoChange(() =>
                          updateDraft(listing.id, {
                            images: [
                              image,
                              ...(listing.images ?? []).filter(
                                (item) => item.path !== image.path,
                              ),
                            ],
                          }),
                        )
                      }
                    >
                      Set as cover
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="text-btn"
                    disabled={busy}
                    aria-label={`Remove photo ${index + 1}`}
                    onClick={() =>
                      void photoChange(() =>
                        removePhoto(listing.id, image.path),
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
        {!listing.images?.length ? (
          <p className="muted">
            No photos yet. The catalog will show a placeholder.
          </p>
        ) : null}
        {editable ? (
          <label>
            Add photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              data-testid="photo-upload"
              disabled={busy || (listing.images?.length ?? 0) >= 6}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void photoChange(() => addPhoto(listing.id, file));
              }}
            />
          </label>
        ) : null}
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
        {listing.status === "published" && !listing.paused ? (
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

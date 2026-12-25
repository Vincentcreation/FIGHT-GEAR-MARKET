"use client";

import Link from "next/link";
import { PortalGate } from "@/components/PortalGate";
import { LaunchPreparation } from "@/components/LaunchPreparation";
import { SupplierApplicationQueue } from "@/components/SupplierApplicationQueue";
import { usePortal } from "@/context/PortalContext";
import { LISTING_STATUS_LABELS } from "@/lib/portal";
import { formatUsd } from "@/lib/money";
import { ProductPhoto } from "@/components/ProductPhoto";
import { OperationsDashboard } from "@/components/OperationsDashboard";
import { ProductDetailsView } from "@/components/ProductDetailsView";
import { ListingChangeQueue } from "@/components/ListingChangeQueue";

function AdminReviewBoard() {
  const {
    pendingReviews,
    listings,
    listingChanges,
    reviewListing,
    signOut,
    brands,
  } = usePortal();

  return (
    <div className="portal-page">
      <header className="page-intro">
        <p className="eyebrow">Marketplace operations</p>
        <h1>FGM dashboard</h1>
        <p>
          Review supplier applications and products ready for publication, then
          follow demo orders, commission estimates and customer cases.
        </p>
      </header>

      <div className="action-row" style={{ marginBottom: "1.25rem" }}>
        <button type="button" className="btn btn-secondary" onClick={signOut}>
          Sign out
        </button>
        <Link href="/portal" className="btn btn-secondary">
          Switch account
        </Link>
        <Link href="/catalog" className="btn btn-secondary">
          Open catalog
        </Link>
        <Link href="/admin/requests" className="btn btn-secondary">
          Delivery oversight
        </Link>
        <Link href="/admin/support" className="btn btn-secondary">
          Customer support
        </Link>
        <a href="#content-review" className="btn btn-secondary">
          Content updates (
          {
            listingChanges.filter(
              (change) => change.status === "pending_review",
            ).length
          }
          )
        </a>
      </div>

      <SupplierApplicationQueue />
      <ListingChangeQueue />
      <section className="section" id="publication-review">
        <div className="section__head">
          <h2>Pending review</h2>
        </div>
        {pendingReviews.length === 0 ? (
          <p className="muted">No listings waiting for approval.</p>
        ) : (
          <ul className="listing-table">
            {pendingReviews.map((listing) => {
              const brand = brands.find(
                (entry) => entry.id === listing.brandId,
              );
              const fromPrice = Math.min(
                ...listing.variants.map((variant) => variant.priceUsd),
              );
              return (
                <li key={listing.id}>
                  <div>
                    <p className="cart-lines__name">{listing.name}</p>
                    <p className="muted">
                      {brand?.name ?? listing.brandId} · {listing.category} ·
                      from {formatUsd(fromPrice)}
                    </p>
                    <details className="review-details">
                      <summary>Review product details</summary>
                      <p>{listing.summary}</p>
                      <p>{listing.description}</p>
                      <ProductDetailsView product={listing} />
                      <div className="photo-editor">
                        {(listing.images ?? []).map((image) => (
                          <ProductPhoto
                            key={image.path}
                            image={image}
                            name={listing.name}
                            color={listing.color}
                          />
                        ))}
                      </div>
                      {listing.variants.map((variant) => (
                        <p key={variant.id}>
                          {variant.label} · SKU {variant.sku} ·{" "}
                          {formatUsd(variant.priceUsd)} · Stock {variant.stock}
                        </p>
                      ))}
                    </details>
                  </div>
                  <div className="action-row">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() =>
                        reviewListing(
                          listing.id,
                          "published",
                          "Approved for catalog.",
                        )
                      }
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() =>
                        reviewListing(
                          listing.id,
                          "rejected",
                          "Please revise details, then resubmit.",
                        )
                      }
                    >
                      Reject
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="section">
        <div className="section__head">
          <h2>All supplier listings</h2>
        </div>
        {listings.length === 0 ? (
          <p className="muted">
            No supplier-created listings in this browser yet.
          </p>
        ) : (
          <ul className="listing-table">
            {listings.map((listing) => {
              const brand = brands.find(
                (entry) => entry.id === listing.brandId,
              );
              return (
                <li key={listing.id}>
                  <div>
                    <p className="cart-lines__name">{listing.name}</p>
                    <p className="muted">
                      {brand?.name ?? listing.brandId} ·{" "}
                      {LISTING_STATUS_LABELS[listing.status]}
                      {listing.status === "published"
                        ? listing.paused
                          ? " · Paused in shop"
                          : " · Live in shop"
                        : ""}
                    </p>
                  </div>
                  {listing.status === "published" && !listing.paused ? (
                    <Link
                      href={`/products/${listing.slug}`}
                      className="btn btn-secondary"
                    >
                      View
                    </Link>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <OperationsDashboard />
      <LaunchPreparation />
    </div>
  );
}

export default function AdminPage() {
  return (
    <PortalGate role="admin">
      <AdminReviewBoard />
    </PortalGate>
  );
}

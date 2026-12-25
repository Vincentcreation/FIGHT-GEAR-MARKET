"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { usePortal } from "@/context/PortalContext";
import { CATEGORY_LABELS } from "@/lib/types";
import { LISTING_STATUS_LABELS } from "@/lib/portal";
import { formatUsd } from "@/lib/money";
import {
  activeListingChange,
  CHANGE_STATUS_LABELS,
} from "@/lib/listing-changes";
import {
  buildSupplierCatalog,
  CATALOG_PAGE_SIZE,
  CONTENT_CHECKS,
  defaultCatalogFilters,
  filterSupplierCatalog,
  LOW_STOCK_THRESHOLD,
  supplierCatalogPage,
  supplierInventoryCsv,
  type SupplierCatalogFilters,
} from "@/lib/supplier-catalog";

export function SupplierCatalog() {
  const { account, identity, mode, hydrated, error, refresh } = usePortal();
  if (!hydrated) return <p className="muted">Loading supplier catalog…</p>;
  if (!account || account.id !== identity?.id || account.role !== "supplier")
    return null;
  if (error)
    return (
      <section
        className="callout"
        role="alert"
        data-testid="supplier-catalog-error"
      >
        <h2>Catalog unavailable</h2>
        <p>Refresh your workspace before reviewing or exporting inventory.</p>
        <button className="btn btn-secondary" onClick={() => void refresh()}>
          Refresh catalog
        </button>
      </section>
    );
  return (
    <SupplierCatalogWorkspace
      key={`${mode}:${account.id}:${account.brandId}`}
    />
  );
}

function SupplierCatalogWorkspace() {
  const { account, listings, listingChanges, refresh } = usePortal();
  const [filters, setFilters] = useState(defaultCatalogFilters);
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState("");
  const catalog = useMemo(
    () => buildSupplierCatalog(account, listings),
    [account, listings],
  );
  const matching = useMemo(
    () => filterSupplierCatalog(catalog?.entries ?? [], filters),
    [catalog, filters],
  );
  const activeFilterCount = [
    filters.status, filters.category, filters.visibility,
    filters.inventory, filters.content,
  ].filter(Boolean).length;
  const current = supplierCatalogPage(matching, page);
  if (!catalog) return null;
  if (!catalog.entries.length)
    return (
      <section
        className="supplier-catalog supplier-catalog-start"
        aria-labelledby="supplier-listings"
      >
        <p className="eyebrow">Your supplier workspace</p>
        <h2 id="supplier-listings">Your products</h2>
        <h3>Build your first collection</h3>
        <p>
          Start with one product, or import several drafts from a CSV. Add your
          own photos, variants, prices and stock, then submit the completed
          listings for FGM review.
        </p>
        <div className="action-row">
          <Link className="btn btn-primary" href="/supplier/products/new">
            Create your first product
          </Link>
          <Link className="btn btn-secondary" href="/supplier/import">
            Start from a CSV
          </Link>
        </div>
      </section>
    );
  const update = <K extends keyof SupplierCatalogFilters>(
    key: K,
    value: SupplierCatalogFilters[K],
  ) => {
    setFilters({ ...filters, [key]: value });
    setPage(1);
    setNotice("");
  };
  const clear = () => {
    setFilters(defaultCatalogFilters());
    setPage(1);
    setNotice("");
  };
  async function reload() {
    if (refreshing) return;
    setRefreshing(true);
    setNotice("");
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  }
  function exportInventory() {
    const csv = supplierInventoryCsv(account, listings, filters);
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "fgm-catalog-inventory.csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    setNotice(
      `Inventory export prepared for ${matching.length} matching product${matching.length === 1 ? "" : "s"}.`,
    );
  }
  return (
    <section className="supplier-catalog" aria-labelledby="supplier-listings">
      <div className="section__head">
        <div>
          <p className="eyebrow">Catalog workspace</p>
          <h2 id="supplier-listings">Your products</h2>
        </div>
        <button
          className="btn btn-secondary"
          disabled={refreshing}
          onClick={() => void reload()}
        >
          {refreshing ? "Refreshing…" : "Refresh catalog"}
        </button>
      </div>
      <p className="muted">
        Review your products, check stock and find listings to complete. Public
        sample products are separate from your own collection.
      </p>
      <dl className="supplier-catalog-metrics">
        <div data-testid="supplier-catalog-loaded">
          <dt>Loaded products</dt>
          <dd>{catalog.totals.loaded}</dd>
        </div>
        <div data-testid="supplier-catalog-gaps">
          <dt>With content gaps</dt>
          <dd>{catalog.totals.contentGaps}</dd>
        </div>
        <div data-testid="supplier-catalog-out">
          <dt>Fully out of stock</dt>
          <dd>{catalog.totals.outOfStock}</dd>
        </div>
      </dl>
      <div className="supplier-catalog-filters supplier-catalog-search">
        <label htmlFor="supplier-catalog-search">
          Search products or SKUs
          <input
            id="supplier-catalog-search"
            type="search"
            maxLength={100}
            value={filters.search}
            onChange={(e) => update("search", e.target.value)}
          />
        </label>
      </div>
      <details className="supplier-catalog-refinements">
        <summary>
          Filter products{activeFilterCount ? ` (${activeFilterCount} active)` : ""}
        </summary>
        <div
          className="supplier-catalog-filters"
          role="group"
          aria-label="Supplier catalog filters"
        >
          <label htmlFor="supplier-catalog-status">
            <span id="supplier-catalog-status-label">Listing status</span>
            <select
              aria-labelledby="supplier-catalog-status-label"
              id="supplier-catalog-status"
              value={filters.status}
              onChange={(e) =>
                update(
                  "status",
                  e.target.value as SupplierCatalogFilters["status"],
                )
              }
            >
              <option value="">All statuses</option>
              {Object.entries(LISTING_STATUS_LABELS).map(([value, label]) => (
                <option value={value} key={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="supplier-catalog-category">
            <span id="supplier-catalog-category-label">Product category</span>
            <select
              aria-labelledby="supplier-catalog-category-label"
              id="supplier-catalog-category"
              value={filters.category}
              onChange={(e) =>
                update(
                  "category",
                  e.target.value as SupplierCatalogFilters["category"],
                )
              }
            >
              <option value="">All categories</option>
              {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="supplier-catalog-visibility">
            <span id="supplier-catalog-visibility-label">Shop visibility</span>
            <select
              id="supplier-catalog-visibility"
              aria-labelledby="supplier-catalog-visibility-label"
              value={filters.visibility}
              onChange={(e) =>
                update(
                  "visibility",
                  e.target.value as SupplierCatalogFilters["visibility"],
                )
              }
            >
              <option value="">All visibility</option>
              <option value="live">Live in shop</option>
              <option value="paused">Paused in shop</option>
            </select>
          </label>
          <label htmlFor="supplier-catalog-inventory">
            <span id="supplier-catalog-inventory-label">Inventory filter</span>
            <select
              aria-labelledby="supplier-catalog-inventory-label"
              id="supplier-catalog-inventory"
              value={filters.inventory}
              onChange={(e) =>
                update(
                  "inventory",
                  e.target.value as SupplierCatalogFilters["inventory"],
                )
              }
            >
              <option value="">All inventory</option>
              <option value="out">Fully out of stock</option>
              <option value="low">
                A variant has 1–{LOW_STOCK_THRESHOLD} units
              </option>
              <option value="partial">Some variants unavailable</option>
            </select>
          </label>
          <label htmlFor="supplier-catalog-content">
            <span id="supplier-catalog-content-label">Content filter</span>
            <select
              aria-labelledby="supplier-catalog-content-label"
              id="supplier-catalog-content"
              value={filters.content}
              onChange={(e) =>
                update(
                  "content",
                  e.target.value as SupplierCatalogFilters["content"],
                )
              }
            >
              <option value="">All content</option>
              <option value="gaps">With content gaps</option>
              <option value="photos">Missing product photos</option>
              <option value="size-guide">Missing size guide</option>
              <option value="complete">All content checks filled</option>
            </select>
          </label>
          <label htmlFor="supplier-catalog-sort">
            <span id="supplier-catalog-sort-label">Sort supplier products</span>
            <select
              aria-labelledby="supplier-catalog-sort-label"
              id="supplier-catalog-sort"
              value={filters.sort}
              onChange={(e) =>
                update("sort", e.target.value as SupplierCatalogFilters["sort"])
              }
            >
              <option value="recent">Recently updated</option>
              <option value="oldest">Oldest update first</option>
              <option value="name">Product name</option>
              <option value="stock">Lowest total stock</option>
              <option value="price">Lowest starting price</option>
            </select>
          </label>
        </div>
      </details>
      {activeFilterCount || filters.search || filters.sort !== "recent" ? (
        <div className="action-row">
          <button className="btn btn-secondary" onClick={clear}>
            Clear catalog filters
          </button>
        </div>
      ) : null}

      {notice ? (
        <p className="callout" role="status">
          {notice}
        </p>
      ) : null}
      <p role="status" className="supplier-catalog-result">
        {matching.length} matching product{matching.length === 1 ? "" : "s"} ·{" "}
        {CATALOG_PAGE_SIZE} per page
      </p>
      {!catalog.entries.length ? (
        <div className="empty-state">
          <h2>No listings yet</h2>
          <p>
            Start with a draft or import your catalog. Listings stay private
            until an admin publishes them.
          </p>
          <Link href="/supplier/products/new" className="btn btn-primary">
            Create your first product
          </Link>
        </div>
      ) : !matching.length ? (
        <div className="empty-state">
          <h3>No matching supplier products</h3>
          <p>Try another product name, SKU or filter.</p>
          <button className="btn btn-secondary" onClick={clear}>
            Show all supplier products
          </button>
        </div>
      ) : (
        <>
          <ul
            className="listing-table supplier-catalog-list"
            aria-label="Supplier product results"
          >
            {current.entries.map(({ listing, missing, stock, hasLowStock }) => (
              <li key={listing.id}>
                <div>
                  <p className="cart-lines__name">{listing.name}</p>
                  <p className="muted">
                    {LISTING_STATUS_LABELS[listing.status]} ·{" "}
                    {CATEGORY_LABELS[listing.category]} ·{" "}
                    {listing.variants.length} variant
                    {listing.variants.length === 1 ? "" : "s"}
                    {listing.status === "published"
                      ? listing.paused
                        ? " · Paused in shop"
                        : " · Live in shop"
                      : ""}
                  </p>
                  {listingChanges
                    .filter(
                      (change) =>
                        change.listingId === listing.id &&
                        activeListingChange(change),
                    )
                    .map((change) => (
                      <p className="muted" key={change.id}>
                        <Link href={`/supplier/products/${listing.id}/changes`}>
                          Content update: {CHANGE_STATUS_LABELS[change.status]}
                        </Link>
                      </p>
                    ))}
                  <p>
                    {stock} units total · From{" "}
                    {formatUsd(
                      Math.min(
                        ...listing.variants.map((variant) => variant.priceUsd),
                      ),
                    )}{" "}
                    USD{hasLowStock ? " · Low-stock variant" : ""}
                  </p>
                  <details className="catalog-content-checklist">
                    <summary>
                      {missing.length
                        ? `${missing.length} content gap${missing.length === 1 ? "" : "s"}`
                        : "All content checks filled"}
                    </summary>
                    <p className="muted">
                      These fields help prepare your listing. An admin still
                      reviews publication.
                    </p>
                    {missing.length ? (
                      <ul>
                        {missing.map((key) => (
                          <li key={key}>{CONTENT_CHECKS[key]}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>
                        Summary, description, photos, product facts, care and
                        fit information are filled
                        {listing.variantKind === "size"
                          ? ", including a matching size guide"
                          : ""}
                        .
                      </p>
                    )}
                  </details>
                </div>
                <div className="action-row">
                  <Link
                    href={`/supplier/products/${listing.id}`}
                    className="btn btn-secondary"
                  >
                    Open
                  </Link>
                  {listing.status === "published" && !listing.paused ? (
                    <Link
                      href={`/products/${listing.slug}`}
                      className="text-btn"
                    >
                      View product
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <nav
            className="supplier-catalog-pagination action-row"
            aria-label="Supplier catalog pages"
          >
            <button
              className="btn btn-secondary"
              disabled={current.page === 1}
              onClick={() => setPage(current.page - 1)}
            >
              Previous products
            </button>
            <span>
              Page {current.page} of {current.pages}
            </span>
            <button
              className="btn btn-secondary"
              disabled={current.page === current.pages}
              onClick={() => setPage(current.page + 1)}
            >
              Next products
            </button>
          </nav>
        </>
      )}
      <div className="action-row supplier-catalog-actions">
        <button
          className="btn btn-secondary"
          disabled={!matching.length || refreshing}
          onClick={exportInventory}
        >
          Export matching inventory CSV
        </button>
      </div>
      <details className="supplier-catalog-help">
        <summary>About content checks and exports</summary>
        <p className="muted">
          The content checklist is a preparation aid, not publication approval.
          Size-guide checks apply to size-based products. Exports cover all
          matching loaded products and are for inventory review; use the separate
          import template to create new drafts.
        </p>
      </details>
    </section>
  );
}

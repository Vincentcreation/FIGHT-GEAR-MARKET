"use client";

import Link from "next/link";
import { CatalogFilters } from "@/components/CatalogFilters";
import { ProductCard } from "@/components/ProductCard";
import { usePortal } from "@/context/PortalContext";
import { browseProducts, type BrowseFilters } from "@/lib/catalog-browse";

export function CatalogView({ filters }: { filters: BrowseFilters }) {
  const { catalogProducts, hydrated, error, refresh, brands } = usePortal();
  const filtered = browseProducts(catalogProducts, brands, filters);
  const hasFilters = Object.entries(filters).some(
    ([key, value]) => value && !(key === "sort" && value === "featured"),
  );
  return (
    <div>
      <header className="page-intro catalog-intro">
        <div>
          <p className="eyebrow">Find your next training kit</p>
          <h1>Martial arts gear</h1>
          <p>
            From Thailand to your next session. Explore gear from Thailand-based
            suppliers by discipline, category and brand.
          </p>
        </div>
        <Link href="/help" className="section-link">
          How shopping works
        </Link>
      </header>
      <CatalogFilters filters={filters} />
      {error ? (
        <div className="callout" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void refresh()}
          >
            Try again
          </button>
        </div>
      ) : null}
      <div className="catalog-results">
        <p className="muted" role="status">
          {hydrated
            ? `${filtered.length} product${filtered.length === 1 ? "" : "s"}`
            : "Loading products…"}
          {filters.q ? ` matching “${filters.q}”` : ""}
        </p>
        <div>
          {hasFilters ? (
            <Link href="/catalog" className="section-link">
              Clear filters
            </Link>
          ) : null}
          <span className="muted">Prices in USD</span>
        </div>
      </div>
      {hydrated && filtered.length === 0 ? (
        <div className="empty-state">
          <h2>No products match</h2>
          <p>Try another search or clear a filter to explore the collection.</p>
          <Link href="/catalog" className="btn btn-primary">
            Browse all gear
          </Link>
        </div>
      ) : (
        <div className="product-grid" data-testid="catalog-products">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}

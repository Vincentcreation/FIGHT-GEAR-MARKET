"use client";

import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";
import { usePortal } from "@/context/PortalContext";

export function BrandPageClient({ slug }: { slug: string }) {
  const { catalogProducts, hydrated, brands, error, refresh } = usePortal();
  const brand = brands.find((entry) => entry.slug === slug);
  if (!hydrated && !brand) return <p className="muted">Loading brand…</p>;
  if (error && !brand)
    return (
      <div className="callout" role="alert">
        <p>{error}</p>
        <button
          className="btn btn-secondary"
          type="button"
          onClick={() => void refresh()}
        >
          Try again
        </button>
      </div>
    );

  if (!brand) {
    return (
      <div className="empty-state">
        <h1>Brand not found</h1>
        <Link href="/catalog" className="btn btn-primary">
          Back to catalog
        </Link>
      </div>
    );
  }

  const brandProducts = catalogProducts.filter(
    (product) => product.brandId === brand.id,
  );

  return (
    <div>
      <header className="page-intro">
        <p className="eyebrow">{brand.origin}</p>
        <h1>{brand.name}</h1>
        <p>{brand.description}</p>
        <p className="muted">{brand.tagline}</p>
        {brand.website ? (
          <a href={brand.website} target="_blank" rel="noopener noreferrer">
            Visit brand website
          </a>
        ) : null}
      </header>

      <div className="action-row" style={{ marginBottom: "1.5rem" }}>
        <Link
          href={`/catalog?brand=${brand.slug}`}
          className="btn btn-secondary"
        >
          Filter catalog to this brand
        </Link>
      </div>

      {!hydrated ? <p className="muted">Loading products…</p> : null}

      {hydrated && !brandProducts.length ? (
        <p className="muted">
          This brand is preparing its first collection. Check back for approved
          products.
        </p>
      ) : null}
      <div className="product-grid">
        {brandProducts.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </div>
  );
}

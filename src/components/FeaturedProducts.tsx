"use client";

import { usePortal } from "@/context/PortalContext";
import { ProductCard } from "@/components/ProductCard";

export function FeaturedProducts() {
  const { catalogProducts, hydrated } = usePortal();
  if (!hydrated) return <p className="muted">Loading products…</p>;
  if (catalogProducts.length === 0)
    return <p className="muted">Published products will appear here.</p>;
  return (
    <div className="product-grid">
      {catalogProducts.slice(0, 6).map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

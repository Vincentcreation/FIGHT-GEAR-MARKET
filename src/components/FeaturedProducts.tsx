"use client";

import { usePortal } from "@/context/PortalContext";
import { ProductCard } from "@/components/ProductCard";
import type { Product } from "@/lib/types";

export function FeaturedProducts() {
  const { catalogProducts, hydrated } = usePortal();
  if (!hydrated) return <p className="muted">Loading products…</p>;
  if (catalogProducts.length === 0)
    return <p className="muted">Published products will appear here.</p>;
  const selected = new Map<string, Product>();
  for (const category of ["gloves", "shorts", "gis", "rashguards"]) {
    const product = catalogProducts.find(
      (entry) => entry.category === category,
    );
    if (product) selected.set(product.id, product);
  }
  for (const product of catalogProducts) {
    if (selected.size >= 4) break;
    selected.set(product.id, product);
  }
  return (
    <div className="product-grid">
      {[...selected.values()].map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

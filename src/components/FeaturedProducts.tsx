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
  // Keep the home selection presentable when an optional-photo CSV listing is
  // approved. Never borrow a demo image for that supplier's own product card.
  const hasVisual = (product: Product) =>
    !!(product.demoImage || product.images?.length);
  const candidates = [
    ...catalogProducts.filter(hasVisual),
    ...catalogProducts.filter((product) => !hasVisual(product)),
  ];
  for (const category of ["gloves", "shorts", "gis", "rashguards"]) {
    const product = candidates.find((entry) => entry.category === category);
    if (product) selected.set(product.id, product);
  }
  for (const product of candidates) {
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

"use client";

import Link from "next/link";
import { ProductGallery } from "./ProductGallery";
import { AddToCartForm } from "@/components/AddToCartForm";
import { getProductBySlug as getSeedProduct } from "@/data/catalog";
import { usePortal } from "@/context/PortalContext";
import { CATEGORY_LABELS } from "@/lib/types";

export function ProductPageClient({ slug }: { slug: string }) {
  const { getProductBySlug, hydrated, mode, brands } = usePortal();
  const seedProduct = mode === "demo" ? getSeedProduct(slug) : undefined;
  const product =
    seedProduct ?? (hydrated ? getProductBySlug(slug) : undefined);

  if (!hydrated && !seedProduct) {
    return <p className="muted">Loading product…</p>;
  }

  if (!product) {
    return (
      <div className="empty-state">
        <h1>Product not found</h1>
        <p>This listing is unavailable or still waiting for admin approval.</p>
        <Link href="/catalog" className="btn btn-primary">
          Back to catalog
        </Link>
      </div>
    );
  }

  const brand = brands.find((entry) => entry.id === product.brandId);

  return (
    <>
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/catalog">Catalog</Link>
        <span>/</span>
        <Link href={`/catalog?category=${product.category}`}>
          {CATEGORY_LABELS[product.category]}
        </Link>
      </nav>
      <div className="product-layout">
        <ProductGallery product={product} />
        <div>
          <header className="page-intro">
            <p className="eyebrow">{CATEGORY_LABELS[product.category]}</p>
            <h1>{product.name}</h1>
            {brand ? (
              <p>
                By{" "}
                <Link href={`/brands/${brand.slug}`}>
                  <strong>{brand.name}</strong>
                </Link>
              </p>
            ) : null}
            <p>{product.description}</p>
          </header>
          <AddToCartForm product={product} />
          <div className="product-information">
            <details>
              <summary>Choosing your size</summary>
              <p>
                Check the available sizes, weights or lengths for this item.
                Labels vary by brand; confirmed brand size charts will be needed
                for live collections.
              </p>
            </details>
            <details>
              <summary>Delivery &amp; returns</summary>
              <p>
                This preview uses simulated orders. Real delivery options and
                return conditions will be confirmed with each supplier before
                launch.
              </p>
              <Link href="/help">Read shopping information</Link>
            </details>
          </div>
        </div>
      </div>
    </>
  );
}

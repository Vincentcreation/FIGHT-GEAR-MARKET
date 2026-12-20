"use client";

import Link from "next/link";
import { ProductPhoto } from "./ProductPhoto";
import { usePortal } from "@/context/PortalContext";
import { CATEGORY_LABELS, type Product } from "@/lib/types";
import { formatUsd } from "@/lib/money";

export function ProductCard({ product }: { product: Product }) {
  const { brands } = usePortal();
  const brand = brands.find((entry) => entry.id === product.brandId);
  const fromPrice = Math.min(
    ...product.variants.map((variant) => variant.priceUsd),
  );

  return (
    <article className="product-card">
      <Link href={`/products/${product.slug}`} className="product-card__media">
        <ProductPhoto
          image={product.images?.[0]}
          demoSrc={product.demoImage}
          name={product.name}
          color={product.color}
          label={CATEGORY_LABELS[product.category]}
        />
      </Link>
      <div className="product-card__body">
        <p className="product-card__category">
          {CATEGORY_LABELS[product.category]}
        </p>
        {brand ? (
          <Link href={`/brands/${brand.slug}`} className="product-card__brand">
            {brand.name}
          </Link>
        ) : null}
        <h3>
          <Link href={`/products/${product.slug}`}>{product.name}</Link>
        </h3>
        <p>{product.summary}</p>
        <p className="product-card__price">
          From {formatUsd(fromPrice)}{" "}
          <span className="currency-label">USD</span>
        </p>
        {product.variants.every((variant) => variant.stock === 0) ? (
          <p className="muted">Out of stock</p>
        ) : null}
      </div>
    </article>
  );
}

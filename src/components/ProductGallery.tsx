"use client";

import { useState } from "react";
import { ProductPhoto } from "./ProductPhoto";
import { CATEGORY_LABELS, type Product } from "@/lib/types";

export function ProductGallery({ product }: { product: Product }) {
  const [selected, setSelected] = useState<string | null>(null);
  const images = product.images ?? [];
  const current = images.find((image) => image.path === selected) ?? images[0];
  return (
    <div className="product-gallery">
      <ProductPhoto
        image={current}
        demoSrc={product.demoImage}
        name={product.name}
        color={product.color}
        label={CATEGORY_LABELS[product.category]}
        className="product-photo--hero"
      />
      {product.demoImage ? (
        <p className="photo-caption">
          Illustrative demo imagery. This is a fictional product.
        </p>
      ) : null}
      {images.length > 1 ? (
        <div
          className="photo-thumbnails"
          role="group"
          aria-label="Product photos"
        >
          {images.map((image, index) => (
            <button
              key={image.path}
              type="button"
              className="photo-thumbnail"
              aria-label={`View photo ${index + 1}`}
              aria-pressed={image.path === current?.path}
              onClick={() => setSelected(image.path)}
            >
              <ProductPhoto
                image={image}
                name={product.name}
                color={product.color}
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

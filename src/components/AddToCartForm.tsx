"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMarketplace } from "@/context/MarketplaceContext";
import { formatUsd } from "@/lib/money";
import type { Product } from "@/lib/types";

export function AddToCartForm({
  product,
  onVariantChange,
}: {
  product: Product;
  onVariantChange?: (label: string) => void;
}) {
  const router = useRouter();
  const { addToCart, cart } = useMarketplace();
  const [variantId, setVariantId] = useState(
    (
      product.variants.find((variant) => variant.stock > 0) ??
      product.variants[0]
    )?.id ?? "",
  );
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState<string | null>(null);

  const selected = useMemo(
    () => product.variants.find((variant) => variant.id === variantId),
    [product.variants, variantId],
  );

  const alreadyInCart =
    cart.find(
      (item) =>
        item.productId === product.id && item.variantId === selected?.id,
    )?.quantity ?? 0;
  useEffect(() => {
    if (selected && onVariantChange) onVariantChange(selected.label);
  }, [selected, onVariantChange]);
  const remaining = Math.max(0, (selected?.stock ?? 0) - alreadyInCart);
  const canAdd =
    !!selected &&
    Number.isSafeInteger(quantity) &&
    quantity > 0 &&
    quantity <= remaining;

  const variantHeading =
    product.variantKind === "weight"
      ? "Glove weight"
      : product.variantKind === "size"
        ? "Size"
        : "Wrap length";

  function handleAddToCart() {
    if (!selected) return;
    if (!addToCart(product.id, selected.id, quantity)) {
      setMessage(
        "This quantity exceeds the available stock. Check your cart and try again.",
      );
      return;
    }
    setMessage(
      `Added ${quantity} × ${product.name} (${selected.label}) to cart.`,
    );
  }

  return (
    <div className="add-form">
      {selected ? (
        <p
          className="product-selected-price"
          data-testid="selected-variant-price"
          aria-live="polite"
        >
          <strong>{formatUsd(selected.priceUsd)}</strong>{" "}
          <span className="currency-label">USD</span>
        </p>
      ) : null}
      <div>
        <p className="add-form__legend">{variantHeading}</p>
        <div className="variant-row" role="group" aria-label={variantHeading}>
          {product.variants.map((variant) => (
            <button
              key={variant.id}
              type="button"
              className={
                variant.id === variantId
                  ? "variant-option is-active"
                  : "variant-option"
              }
              aria-pressed={variant.id === variantId}
              onClick={() => {
                setVariantId(variant.id);
                setQuantity(1);
                setMessage(null);
              }}
            >
              <span>
                {variant.label}
                {variant.stock === 0 ? " · Out of stock" : ""}
              </span>
              <span className="variant-option__price">
                {formatUsd(variant.priceUsd)}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="add-form__qty">
        <label htmlFor="qty">Quantity</label>
        <input
          id="qty"
          type="number"
          min={1}
          max={remaining}
          step={1}
          disabled={remaining === 0}
          value={quantity}
          onChange={(event) => setQuantity(Number(event.target.value) || 1)}
        />
        <p className="muted">
          {selected
            ? `${selected.stock} in stock · SKU ${selected.sku}${alreadyInCart ? ` · ${alreadyInCart} in your cart` : ""}`
            : "Select a variant"}
        </p>
      </div>

      <div className="add-form__actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canAdd}
          onClick={handleAddToCart}
        >
          {selected?.stock === 0
            ? "Out of stock"
            : remaining === 0 && alreadyInCart > 0
              ? "All stock is in your cart"
              : `Add to cart · ${selected ? formatUsd(selected.priceUsd * quantity) : "—"}`}
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => router.push("/cart")}
        >
          View cart
        </button>
      </div>
      {message ? (
        <p className="form-feedback" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}

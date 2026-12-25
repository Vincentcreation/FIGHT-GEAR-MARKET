"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMarketplace } from "@/context/MarketplaceContext";
import { CommissionControls } from "@/components/CommissionControls";
import { formatUsd } from "@/lib/money";
import { usePortal } from "@/context/PortalContext";
import { ProductPhoto } from "@/components/ProductPhoto";

export function CartView() {
  const router = useRouter();
  const { catalogProducts } = usePortal();
  const {
    brandGroups,
    unavailableCart,
    cartSubtotalUsd,
    hydrated,
    storageWarning,
    updateQuantity,
    removeFromCart,
    placeOrderForBrand,
  } = useMarketplace();
  const [buyerName, setBuyerName] = useState("Alex Demo");
  const [destination, setDestination] = useState("Canada");
  const [error, setError] = useState<string | null>(null);

  if (!hydrated) {
    return <p className="muted">Loading cart…</p>;
  }

  if (brandGroups.length === 0 && unavailableCart.length === 0) {
    return (
      <div className="empty-state">
        <h1>Cart is empty</h1>
        <p>
          Explore martial arts equipment and apparel, then add your gear to
          simulate an order.
        </p>
        <Link href="/catalog" className="btn btn-primary">
          Browse catalog
        </Link>
      </div>
    );
  }

  function checkoutBrand(brandId: string) {
    setError(null);
    const order = placeOrderForBrand({ brandId, buyerName, destination });
    if (!order) {
      setError("Could not place the simulated order for that brand.");
      return;
    }
    router.push(`/order/${order.id}`);
  }

  return (
    <div className="cart-layout">
      <div className="cart-main">
        <header className="page-intro">
          <p className="eyebrow">Simulated checkout</p>
          <h1>Cart</h1>
          <p>
            One brand per order. If your cart has products from multiple brands,
            place a separate simulated order for each brand.
          </p>
          <Link href="/catalog" className="section-link">
            Continue shopping
          </Link>
        </header>
        {unavailableCart.length ? (
          <section
            className="unavailable-cart"
            aria-label="Unavailable cart items"
          >
            <h2>Some items are unavailable</h2>
            <p>
              These saved items are excluded from totals and checkout. Remove
              them or return later to check availability.
            </p>
            <ul>
              {unavailableCart.map((item, index) => (
                <li key={`${item.productId}:${item.variantId}`}>
                  <span>Unavailable product · Quantity {item.quantity}</span>
                  <button
                    className="text-btn"
                    aria-label={`Remove unavailable item ${index + 1}`}
                    onClick={() =>
                      removeFromCart(item.productId, item.variantId)
                    }
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {brandGroups.length > 1 ? (
          <aside className="callout" role="note">
            <strong>Multiple brands in cart.</strong> Checkout below places one
            brand order at a time. Remaining brands stay in the cart so you can
            order them separately.
          </aside>
        ) : null}

        <div className="buyer-fields">
          <label>
            Buyer name
            <input
              value={buyerName}
              onChange={(event) => setBuyerName(event.target.value)}
            />
          </label>
          <label>
            Destination
            <input
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
            />
          </label>
        </div>

        {brandGroups.map((group) => {
          return (
            <section key={group.brandId} className="brand-cart">
              <div className="brand-cart__head">
                <div>
                  <h2>{group.brandName}</h2>
                  <p className="muted">
                    Items subtotal {formatUsd(group.subtotalUsd)} · Demo
                    shipping $18.00
                  </p>
                  <p className="brand-cart__total">
                    Demo total {formatUsd(group.subtotalUsd + 18)}{" "}
                    <span className="currency-label">USD</span>
                  </p>
                </div>
              </div>
              {group.items.some((item) => item.quantity > item.stock) ? (
                <p className="form-error" role="alert">
                  Stock has changed. Reduce the quantity or remove unavailable
                  items before ordering.
                </p>
              ) : null}
              <ul className="cart-lines">
                {group.items.map((item) => {
                  const product = catalogProducts.find(
                    (entry) => entry.id === item.productId,
                  );
                  return (
                    <li key={`${item.productId}-${item.variantId}`}>
                      <div className="cart-line-product">
                        {product ? (
                          <Link
                            href={`/products/${product.slug}`}
                            className="cart-line-photo"
                            aria-label={`View ${item.productName}`}
                          >
                            <ProductPhoto
                              image={product.images?.[0]}
                              demoSrc={product.demoImage}
                              name={product.name}
                              color={product.color}
                            />
                          </Link>
                        ) : null}
                        <div>
                          <p className="cart-lines__name">
                            {product ? (
                              <Link href={`/products/${product.slug}`}>
                                {item.productName}
                              </Link>
                            ) : (
                              item.productName
                            )}
                          </p>
                          <p className="muted">
                            {item.variantLabel} · {formatUsd(item.unitPriceUsd)}{" "}
                            each ·{" "}
                            {item.stock === 0
                              ? "Out of stock"
                              : `${item.stock} available`}
                          </p>
                        </div>
                      </div>
                      <div className="cart-lines__controls">
                        <label>
                          Qty
                          <input
                            type="number"
                            min={1}
                            max={item.stock}
                            step={1}
                            aria-label={`Quantity for ${item.productName} (${item.variantLabel})`}
                            disabled={item.stock === 0}
                            value={item.quantity}
                            onChange={(event) => {
                              const saved = updateQuantity(
                                item.productId,
                                item.variantId,
                                Number(event.target.value) || 1,
                              );
                              setError(
                                saved ? null : "Choose a whole quantity within the available stock.",
                              );
                            }}
                          />
                        </label>
                        <p>{formatUsd(item.lineTotalUsd)}</p>
                        <button
                          type="button"
                          className="text-btn"
                          aria-label={`Remove ${item.productName} (${item.variantLabel})`}
                          onClick={() =>
                            removeFromCart(item.productId, item.variantId)
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="action-row brand-cart__checkout">
                <Link
                  href={`/requests/new?brand=${encodeURIComponent(group.brandId)}`}
                  className="btn btn-secondary"
                >
                  Request demo shipping quote
                </Link>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!!storageWarning || group.items.some(
                    (item) => item.quantity > item.stock || item.stock === 0,
                  )}
                  onClick={() => checkoutBrand(group.brandId)}
                >
                  Place simulated order
                </button>
              </div>
            </section>
          );
        })}
        {error ? (
          <p className="form-error" role="alert">{error}</p>
        ) : null}
      </div>

      <aside className="cart-aside">
        <div className="summary-card">
          <h2>Cart summary</h2>
          <dl className="money-grid">
            <div>
              <dt>All brands items subtotal</dt>
              <dd>{formatUsd(cartSubtotalUsd)}</dd>
            </div>
            <div>
              <dt>Brands in cart</dt>
              <dd>{brandGroups.length}</dd>
            </div>
          </dl>
          <p className="muted">
            Shipping is estimated per brand order in this demo ($18 flat).
          </p>
        </div>
        <details className="commission-disclosure">
          <summary>Commission demo</summary>
          <CommissionControls itemsSubtotalUsd={cartSubtotalUsd} />
        </details>
      </aside>
    </div>
  );
}

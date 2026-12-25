import assert from "node:assert/strict";
import test from "node:test";
import { restoreCart, restoreOrders } from "../src/lib/marketplace-storage";
import type { SimulatedOrder } from "../src/lib/types";

const line = { productId: "gloves", variantId: "12oz", quantity: 2 };
const order: SimulatedOrder = {
  id: "DEMO-CACHE",
  createdAt: "2026-12-24T12:00:00Z",
  brandId: "brand",
  brandName: "Demo brand",
  buyerName: "Demo buyer",
  destination: "Canada",
  status: "simulated",
  items: [{
    productId: "gloves", productName: "Gloves", variantId: "12oz",
    variantLabel: "12 oz", quantity: 2, unitPriceUsd: 50, lineTotalUsd: 100,
  }],
  itemsSubtotalUsd: 100, shippingUsd: 18, commissionRate: 0.05,
  commissionUsd: 5, sellerPayoutUsd: 95,
};

test("missing browser data is an ordinary empty cart and order history", () => {
  assert.deepEqual(restoreCart(null), { value: [], recovered: false });
  assert.deepEqual(restoreOrders(null), { value: [], recovered: false });
});

test("broken JSON and valid JSON of the wrong shape cannot become cart/history arrays", () => {
  for (const raw of ["{", "null", "{}", '"cart"', "123"]) {
    assert.deepEqual(restoreCart(raw), { value: [], recovered: true });
    assert.deepEqual(restoreOrders(raw), { value: [], recovered: true });
  }
});

test("cart recovery keeps usable variants without trusting cached product fields", () => {
  const valid = { ...line, priceUsd: 0, productName: "Forged cached price" };
  const unknown = { productId: "removed-product", variantId: "old", quantity: 1 };
  const input = [valid, null, {}, { ...line, quantity: "2" }, unknown];
  const before = JSON.stringify(input);
  assert.deepEqual(restoreCart(before), { value: [line, unknown], recovered: true });
  assert.equal(JSON.stringify(input), before);
});

test("nonpositive, fractional and excessive saved quantities are rejected", () => {
  const invalid = [0, -1, 1.5, null, 1_000_001, Number.MAX_SAFE_INTEGER];
  assert.deepEqual(restoreCart(JSON.stringify(invalid.map(quantity => ({ ...line, quantity })))), {
    value: [], recovered: true,
  });
});

test("duplicate cart variants become one quantity, with bounded overflow", () => {
  assert.deepEqual(restoreCart(JSON.stringify([line, line])), {
    value: [{ ...line, quantity: 4 }], recovered: true,
  });
  assert.deepEqual(restoreCart(JSON.stringify([{ ...line, quantity: 1_000_000 }, line])), {
    value: [{ ...line, quantity: 1_000_000 }], recovered: true,
  });
});

test("valid frozen order amounts and dates survive recovery unchanged", () => {
  assert.deepEqual(restoreOrders(JSON.stringify([order])), { value: [order], recovered: false });
});

test("a broken order cannot discard another order or crash its confirmation", () => {
  const bad = [null, {}, { ...order, items: null }, { ...order, createdAt: "invalid" },
    { ...order, shippingUsd: "18" }, { ...order, commissionRate: 2 },
    { ...order, items: [{ ...order.items[0], quantity: -1 }] }];
  assert.deepEqual(restoreOrders(JSON.stringify([...bad, order])), {
    value: [order], recovered: true,
  });
});

test("duplicate confirmations preserve the first saved snapshot", () => {
  assert.deepEqual(restoreOrders(JSON.stringify([order, { ...order, buyerName: "Other" }])), {
    value: [order], recovered: true,
  });
});

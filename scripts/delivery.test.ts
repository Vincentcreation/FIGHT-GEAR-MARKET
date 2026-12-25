import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceDelivery,
  canReadDelivery,
  createDeliveryRequest,
  quoteExpired,
  validateDeliveryInput,
  validateDeliveryQuote,
  type DeliveryInput,
  type DeliveryQuote,
} from "../src/lib/delivery";
import type { Product } from "../src/lib/types";

const products = [
  {
    id: "gloves",
    brandId: "nak",
    name: "Demo gloves",
    variants: [
      { id: "12", label: "12 oz", sku: "DEMO-12", priceUsd: 79.99, stock: 5 },
    ],
  },
] as Product[];
const input: DeliveryInput = {
  id: "11111111-1111-4111-8111-111111111111",
  brandId: "nak",
  buyerName: " Alex ",
  country: "Canada",
  city: "Toronto",
  postalCode: "",
  items: [{ productId: "gloves", variantId: "12", quantity: 2 }],
  commissionRate: 0.05,
};
const quote: DeliveryQuote = {
  shippingUsd: 24.5,
  carrier: "Demo Express",
  etaMinDays: 5,
  etaMaxDays: 10,
  validDays: 7,
  dutiesNote: "Demo duties excluded",
  note: "",
};
const now = new Date("2026-12-20T12:00:00Z");
const buyer = { id: "buyer" };
const supplier = { id: "supplier", role: "supplier" as const, brandId: "nak" };
const create = () => createDeliveryRequest(input, buyer.id, products, now);
const quoted = () =>
  advanceDelivery(
    create(),
    supplier,
    1,
    { action: "quote", data: quote },
    products,
    now,
  );

test("Canonical snapshot ignores client prices; quantities and cents total are preserved", () => {
  const request = createDeliveryRequest(
    {
      ...input,
      items: [
        {
          ...input.items[0],
          unitPriceUsd: 0.01,
        } as DeliveryInput["items"][number],
      ],
    },
    buyer.id,
    products,
    now,
  );
  assert.equal(request.itemsSubtotalUsd, 159.98);
  assert.equal(request.items[0].unitPriceUsd, 79.99);
  assert.equal(request.buyerName, "Alex");
  assert.equal(request.simulation, true);
  assert.equal(request.status, "requested");
  assert.equal(request.history.length, 1);
});
test("Only participants and admins can read; admin does not acquire supplier write rights", () => {
  const request = create();
  assert(canReadDelivery(request, buyer));
  assert(canReadDelivery(request, supplier));
  assert(canReadDelivery(request, { id: "admin", role: "admin" }));
  assert(!canReadDelivery(request, null));
  assert(!canReadDelivery(request, { id: "outsider" }));
  assert(
    !canReadDelivery(request, {
      id: "other",
      role: "supplier",
      brandId: "siam",
    }),
  );
  assert.throws(() =>
    advanceDelivery(
      request,
      { id: "admin", role: "admin" },
      1,
      { action: "quote", data: quote },
      products,
      now,
    ),
  );
});
test("Complete demo fulfilment retains snapshots and never mutates catalog stock", () => {
  const before = structuredClone(products);
  const request = create();
  const q = quoted();
  const accepted = advanceDelivery(
    q,
    buyer,
    2,
    { action: "accept" },
    products,
    now,
  );
  const shipped = advanceDelivery(
    accepted,
    supplier,
    3,
    { action: "ship", data: { carrier: "Demo", trackingNumber: "FGM-DEMO-1" } },
    products,
    now,
  );
  const delivered = advanceDelivery(
    shipped,
    buyer,
    4,
    { action: "receive" },
    products,
    now,
  );
  assert.equal(delivered.status, "delivered");
  assert.equal(delivered.history.length, 5);
  assert.equal(delivered.revision, 5);
  assert.deepEqual(delivered.items, request.items);
  assert.deepEqual(products, before);
  assert.equal(request.status, "requested");
  assert.throws(() =>
    advanceDelivery(delivered, buyer, 5, { action: "cancel" }, products, now),
  );
});
test("Wrong actor, out-of-order transitions and stale revisions are rejected", () => {
  assert.throws(() =>
    advanceDelivery(create(), buyer, 1, { action: "accept" }, products, now),
  );
  assert.throws(() =>
    advanceDelivery(
      create(),
      buyer,
      1,
      { action: "quote", data: quote },
      products,
      now,
    ),
  );
  assert.throws(() =>
    advanceDelivery(quoted(), supplier, 2, { action: "accept" }, products, now),
  );
  assert.throws(() =>
    advanceDelivery(quoted(), buyer, 1, { action: "accept" }, products, now),
  );
  assert.throws(() =>
    advanceDelivery(
      quoted(),
      { id: "other", role: "supplier", brandId: "siam" },
      2,
      { action: "quote", data: quote },
      products,
      now,
    ),
  );
});
test("Expired quotes require supplier renewal, then buyer acceptance", () => {
  const later = new Date(now.getTime() + 7 * 86400000);
  const q = quoted();
  assert(quoteExpired(q, later.getTime()));
  assert.throws(
    () => advanceDelivery(q, buyer, 2, { action: "accept" }, products, later),
    /expired/,
  );
  const renewed = advanceDelivery(
    q,
    supplier,
    2,
    { action: "quote", data: { ...quote, shippingUsd: 25 } },
    products,
    later,
  );
  assert.equal(
    advanceDelivery(renewed, buyer, 3, { action: "accept" }, products, later)
      .status,
    "accepted",
  );
});
test("Availability is checked at creation and again at acceptance", () => {
  const unavailable = structuredClone(products);
  unavailable[0].variants[0].stock = 1;
  assert.throws(() => createDeliveryRequest(input, buyer.id, unavailable, now));
  assert.throws(() =>
    advanceDelivery(quoted(), buyer, 2, { action: "accept" }, unavailable, now),
  );
  assert.throws(() =>
    createDeliveryRequest(
      { ...input, brandId: "siam" },
      buyer.id,
      products,
      now,
    ),
  );
});
test("Cancel and decline are terminal; decline needs a reason", () => {
  const cancelled = advanceDelivery(
    create(),
    buyer,
    1,
    { action: "cancel" },
    products,
    now,
  );
  assert.equal(cancelled.status, "cancelled");
  assert.throws(() =>
    advanceDelivery(
      cancelled,
      supplier,
      2,
      { action: "quote", data: quote },
      products,
      now,
    ),
  );
  assert.throws(() =>
    advanceDelivery(
      create(),
      supplier,
      1,
      { action: "decline", data: { note: "" } },
      products,
      now,
    ),
  );
  const declined = advanceDelivery(
    create(),
    supplier,
    1,
    { action: "decline", data: { note: "No demo route" } },
    products,
    now,
  );
  assert.equal(declined.status, "declined");
  assert.throws(() =>
    advanceDelivery(declined, buyer, 2, { action: "accept" }, products, now),
  );
});
for (const [label, patch] of Object.entries({
  emptyItems: { items: [] },
  duplicate: { items: [input.items[0], input.items[0]] },
  fractional: { items: [{ ...input.items[0], quantity: 1.5 }] },
  tooMany: { items: [{ ...input.items[0], quantity: 100 }] },
  commission: { commissionRate: 0.5 },
  name: { buyerName: " " },
}))
  test("Invalid request rejected: " + label, () =>
    assert.throws(() => validateDeliveryInput({ ...input, ...patch })),
  );
for (const [label, patch] of Object.entries({
  negative: { shippingUsd: -1 },
  fractionalCents: { shippingUsd: 1.001 },
  nonfinite: { shippingUsd: Infinity },
  missingDuties: { dutiesNote: "" },
  reversedETA: { etaMinDays: 11 },
  etaLimit: { etaMaxDays: 121 },
  expiryLimit: { validDays: 31 },
}))
  test("Invalid quote rejected: " + label, () =>
    assert.throws(() => validateDeliveryQuote({ ...quote, ...patch })),
  );

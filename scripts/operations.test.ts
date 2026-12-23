import assert from "node:assert/strict";
import test from "node:test";
import {
  buildOperationsDashboard,
  filterOperationsOrders,
  type ReportingPeriod,
} from "../src/lib/operations";
import {
  createDeliveryRequest,
  advanceDelivery,
  type DeliveryRequest,
} from "../src/lib/delivery";
import { createSupportCase, type SupportCase } from "../src/lib/support";
import type { PortalAccount, PortalListing } from "../src/lib/portal";
import type { SupplierApplication } from "../src/lib/supplier-applications";
import type { Brand, Product } from "../src/lib/types";
import type { ListingChange } from "../src/lib/listing-changes";

const now = Date.parse("2026-12-20T12:00:00Z");
const day = 86400000;
const admin: PortalAccount = { id: "admin", role: "admin", name: "FGM" };
const supplier: PortalAccount = {
  id: "supplier",
  role: "supplier",
  name: "Nak",
  brandId: "nak",
};
const brands = [
  { id: "nak", name: "Nak Gear" },
  { id: "siam", name: "Siam Gear" },
] as Brand[];
function order(
  n: number,
  {
    brandId = "nak",
    price = 100,
    rate = 0.05,
    accepted = now - 1000,
    created = now - 10 * day,
    status = "delivered" as DeliveryRequest["status"],
  } = {},
) {
  const id = `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const products = [
    {
      id: "gear-" + n,
      brandId,
      name: "Training gi " + n,
      variants: [
        { id: "a2", label: "A2", sku: "GI-" + n, priceUsd: price, stock: 10 },
      ],
    },
  ] as Product[];
  let request = createDeliveryRequest(
    {
      id,
      brandId,
      buyerName: "Buyer " + n,
      country: "Canada",
      city: "Toronto",
      postalCode: "",
      commissionRate: rate,
      items: [{ productId: products[0].id, variantId: "a2", quantity: 1 }],
    },
    "buyer",
    products,
    new Date(created),
  );
  const actor = { id: "supplier", role: "supplier" as const, brandId };
  request = advanceDelivery(
    request,
    actor,
    1,
    {
      action: "quote",
      data: {
        shippingUsd: 18,
        carrier: "Demo",
        etaMinDays: 5,
        etaMaxDays: 10,
        validDays: 7,
        dutiesNote: "Demo duties excluded.",
        note: "",
      },
    },
    products,
    new Date(accepted - 1000),
  );
  request = advanceDelivery(
    request,
    { id: "buyer" },
    2,
    { action: "accept" },
    products,
    new Date(accepted),
  );
  if (status === "shipped" || status === "delivered")
    request = advanceDelivery(
      request,
      actor,
      3,
      { action: "ship", data: { carrier: "Demo", trackingNumber: "DEMO" } },
      products,
      new Date(accepted + 1),
    );
  if (status === "delivered")
    request = advanceDelivery(
      request,
      { id: "buyer" },
      4,
      { action: "receive" },
      products,
      new Date(accepted + 2),
    );
  return { ...request, status };
}
function support(
  request: DeliveryRequest,
  n = 1,
  patch: Partial<SupportCase> = {},
) {
  const row = createSupportCase(
    {
      id: `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`,
      deliveryId: request.id,
      kind: "issue",
      reason: "other",
      description: "A sample order question for review.",
      items: [],
    },
    { id: request.buyerId },
    request,
    [],
    new Date(now - 100),
  );
  return { ...row, ...patch };
}
function build(
  requests: DeliveryRequest[] = [],
  cases: SupportCase[] = [],
  period: ReportingPeriod = "all",
  account: PortalAccount | null = admin,
  listings: PortalListing[] = [],
  applications: SupplierApplication[] = [],
  listingChanges: ListingChange[] = [],
) {
  return buildOperationsDashboard({
    account,
    requests,
    cases,
    period,
    now,
    brands,
    listings,
    applications,
    listingChanges,
  });
}
test("Empty workspaces show zero demo totals without inventing orders", () => {
  const result = build()!;
  assert.deepEqual(result.totals, {
    orders: 0,
    gearUsd: 0,
    shippingUsd: 0,
    commissionUsd: 0,
    supplierShareUsd: 0,
    refundOrders: 0,
  });
  assert.equal(result.queue.length, 0);
  assert.equal(result.byBrand.length, 0);
});
test("Per-order frozen rates and rounding determine commission; shipping stays separate", () => {
  const result = build([
    order(1, { price: 1.49, rate: 0.01 }),
    order(2, { price: 1.49, rate: 0.01 }),
    order(3, { brandId: "siam", price: 10.01, rate: 0.05 }),
  ])!;
  assert.equal(result.totals.gearUsd, 12.99);
  assert.equal(result.totals.commissionUsd, 0.52);
  assert.equal(result.totals.supplierShareUsd, 12.47);
  assert.equal(result.totals.shippingUsd, 54);
  assert.equal(result.totals.orders, 3);
  assert.equal(
    result.byBrand.find((row) => row.id === "nak")!.commissionUsd,
    0.02,
    "Round each order before summing, rather than applying a rate to the brand aggregate",
  );
});
test("The 2% snapshot is retained independently of other orders", () => {
  const result = build([
    order(1, { price: 50, rate: 0.02 }),
    order(2, { price: 50, rate: 0.05 }),
  ])!;
  assert.equal(result.totals.commissionUsd, 3.5);
  assert.equal(result.totals.supplierShareUsd, 96.5);
});
test("Integer-cent totals remain stable across many orders", () => {
  const result = build(
    Array.from({ length: 100 }, (_, i) =>
      order(i + 1, { price: 99.99, rate: 0.02 }),
    ),
  )!;
  assert.equal(result.totals.gearUsd, 9999);
  assert.equal(result.totals.commissionUsd, 200);
  assert.equal(result.totals.supplierShareUsd, 9799);
});
test("Only accepted, shipped and received quotes enter order figures", () => {
  const requests = [
    "requested",
    "quoted",
    "declined",
    "cancelled",
    "accepted",
    "shipped",
    "delivered",
  ].map((status, i) =>
    order(i + 1, { status: status as DeliveryRequest["status"] }),
  );
  const result = build(requests)!;
  assert.equal(result.totals.orders, 3);
  assert.deepEqual(result.progress, { accepted: 1, shipped: 1, delivered: 1 });
  assert.equal(result.counts.quotesNeeded, 1);
  assert.equal(result.counts.awaitingDispatch, 1);
});
test("Reporting uses acceptance time rather than request creation time", () => {
  const request = order(1, { created: now - 365 * day, accepted: now - 1000 });
  assert.equal(build([request], [], "7d")!.totals.orders, 1);
});
test("Seven-day boundary is inclusive and excludes older and future confirmations", () => {
  const requests = [
    order(1, { accepted: now - 7 * day }),
    order(2, { accepted: now - 7 * day - 1 }),
    order(3, { accepted: now + day }),
  ];
  const result = build(requests, [], "7d")!;
  assert.equal(result.totals.orders, 1);
  assert.equal(result.orders[0].request.id, requests[0].id);
});
test("Thirty-day and all-time windows include the correct accepted cohorts", () => {
  const requests = [
    order(1, { accepted: now - 8 * day }),
    order(2, { accepted: now - 30 * day }),
    order(3, { accepted: now - 31 * day }),
  ];
  assert.equal(build(requests, [], "7d")!.totals.orders, 0);
  assert.equal(build(requests, [], "30d")!.totals.orders, 2);
  assert.equal(build(requests)!.totals.orders, 3);
});
test("Incomplete confirmed financial records are flagged instead of counted as zero", () => {
  const base = order(1);
  const bad = [
    { ...base, history: [] },
    { ...order(2), itemsSubtotalUsd: NaN },
    { ...order(3), commissionRate: 0.5 },
    { ...order(4), shippingUsd: null },
  ];
  const result = build(bad)!;
  assert.equal(result.excludedOrders, 4);
  assert.equal(result.totals.orders, 0);
});
test("Refund agreements flag each order once without reducing gross estimates", () => {
  const request = order(1);
  const cases = [
    support(request, 1, { status: "resolved", resolution: "refund_demo" }),
    support(request, 2, { status: "resolved", resolution: "refund_demo" }),
  ];
  const result = build([request], cases)!;
  assert.equal(result.totals.refundOrders, 1);
  assert.equal(result.totals.gearUsd, 100);
  assert.equal(result.totals.commissionUsd, 5);
  assert.equal(result.totals.supplierShareUsd, 95);
  assert.equal(result.counts.activeCases, 0);
});
test("Operational queues and active cases span all dates regardless of the report period", () => {
  const request = order(1, { accepted: now - 100 * day, status: "accepted" });
  const result = build([request], [support(request)], "7d")!;
  assert.equal(result.totals.orders, 0);
  assert.equal(result.counts.awaitingDispatch, 1);
  assert.equal(result.counts.activeCases, 1);
  assert.equal(result.queue.length, 2);
});
test("Brand rollups reconcile exactly to the summary", () => {
  const result = build([
    order(1, { price: 88, brandId: "siam" }),
    order(2, { price: 14 }),
    order(3, { price: 50, rate: 0.01 }),
  ])!;
  assert.deepEqual(
    result.byBrand.map((row) => row.name),
    ["Nak Gear", "Siam Gear"],
  );
  assert.equal(
    result.byBrand.reduce((sum, row) => sum + row.orders, 0),
    result.totals.orders,
  );
  assert.equal(
    result.byBrand.reduce(
      (sum, row) => sum + Math.round(row.commissionUsd * 100),
      0,
    ),
    Math.round(result.totals.commissionUsd * 100),
  );
});
test("Supplier scope excludes every other brand, including orders the supplier bought personally", () => {
  const own = order(1);
  const foreign = {
    ...order(2, { brandId: "siam", price: 999 }),
    buyerId: supplier.id,
  };
  const result = build(
    [own, foreign],
    [support(own), support(foreign, 2, { escalated: true })],
    "all",
    supplier,
  )!;
  assert.equal(result.totals.orders, 1);
  assert.equal(result.totals.gearUsd, 100);
  assert.equal(result.counts.activeCases, 1);
  assert(!JSON.stringify(result).includes("999"));
  assert(result.orders.every((row) => row.request.brandId === "nak"));
});
test("Unauthenticated and unassigned supplier accounts have no dashboard model", () => {
  assert.equal(build([order(1)], [], "all", null), null);
  assert.equal(
    build([order(1)], [], "all", {
      id: "invalid",
      role: "supplier",
      name: "Unassigned",
    }),
    null,
  );
});
test("Simulation flags guard both financial and operational records", () => {
  const request = {
    ...order(1),
    simulation: false,
  } as unknown as DeliveryRequest;
  const row = {
    ...support(order(2)),
    simulation: false,
  } as unknown as SupportCase;
  const result = build([request], [row])!;
  assert.equal(result.totals.orders, 0);
  assert.equal(result.counts.activeCases, 0);
});
test("Admin escalation ranks ahead of older cases; waiting buyers remain visible without a supplier action", () => {
  const request = order(1);
  const waiting = support(request, 1, {
    status: "waiting_on_buyer",
    escalated: true,
  });
  const ordinary = support(request, 2, {
    updatedAt: new Date(now - 20 * day).toISOString(),
  });
  const result = build([request], [ordinary, waiting])!;
  assert.equal(result.queue[0].key, "case:" + waiting.id);
  assert.equal(result.counts.fgmReviews, 1);
  assert.equal(result.activeCases.length, 2);
  const supplierResult = build([request], [waiting], "all", supplier)!;
  assert.equal(supplierResult.queue.length, 0);
  assert.equal(supplierResult.counts.activeCases, 1);
});
test("Resolved and withdrawn conversations do not inflate open work", () => {
  const request = order(1);
  const result = build(
    [request],
    [
      support(request, 1, { status: "resolved" }),
      support(request, 2, { status: "withdrawn" }),
    ],
  )!;
  assert.equal(result.counts.activeCases, 0);
  assert.equal(result.queue.length, 0);
});
test("Expired quotes remain actionable outside the reporting window", () => {
  const request = {
    ...order(1, { status: "quoted", accepted: now - 100 * day }),
    expiresAt: new Date(now - 1).toISOString(),
  };
  const result = build([request], [], "7d")!;
  assert.equal(result.totals.orders, 0);
  assert.equal(result.counts.expiredQuotes, 1);
  assert.equal(result.queue[0].label, "Expired shipping quote");
});
test("Admin review queues include pending applications/products; supplier queues include own drafts only", () => {
  const listings = [
    {
      id: "pending",
      name: "Pending gear",
      brandId: "nak",
      status: "pending_review",
      updatedAt: new Date(now).toISOString(),
    },
    {
      id: "draft",
      name: "Draft gear",
      brandId: "nak",
      status: "draft",
      updatedAt: new Date(now).toISOString(),
    },
    {
      id: "foreign",
      name: "Foreign draft",
      brandId: "siam",
      status: "rejected",
      updatedAt: new Date(now).toISOString(),
    },
  ] as PortalListing[];
  const applications = [
    {
      id: "app",
      brandName: "New brand",
      status: "pending",
      createdAt: new Date(now).toISOString(),
    },
  ] as SupplierApplication[];
  const a = build([], [], "all", admin, listings, applications)!;
  assert.equal(a.counts.applications, 1);
  assert.equal(a.queue.length, 2);
  const s = build([], [], "all", supplier, listings, applications)!;
  assert.equal(s.counts.applications, 0);
  assert.equal(s.counts.drafts, 1);
  assert.equal(s.queue.length, 1);
  assert.equal(s.queue[0].href, "/supplier/products/draft");
});
test("Pending content reviews remain actionable outside the reporting period and disappear when applied", () => {
  const listings = [
    { id: "own", name: "Own product", brandId: "nak", status: "published" },
    { id: "foreign", name: "Other product", brandId: "siam", status: "published" },
  ] as PortalListing[];
  const changes = ["pending_review", "draft", "rejected", "applied", "withdrawn"].map((status) => ({
    id: "own-" + status, listingId: "own", brandId: "nak", status,
    submittedAt: new Date(now - 90 * day).toISOString(),
    updatedAt: new Date(now - 90 * day).toISOString(),
  })) as ListingChange[];
  changes.push({ ...changes[0], id: "foreign", listingId: "foreign", brandId: "siam" });
  const report = build([], [], "7d", admin, listings, [], changes)!;
  assert.equal(report.counts.contentUpdates, 2);
  assert.equal(report.queue.length, 2);
  assert(report.queue.every((action) => action.href === "/admin#content-review"));
  assert(report.queue.every((action) => action.label === "Published content awaiting review"));
  const applied = changes.map((change) => ({ ...change, status: "applied" as const }));
  assert.equal(build([], [], "all", admin, listings, [], applied)!.queue.length, 0);
});
test("Supplier content tasks exclude foreign, mismatched, orphaned and completed updates", () => {
  const listings = [
    { id: "own", name: "Own product", brandId: "nak", status: "published" },
    { id: "foreign", name: "Private other product", brandId: "siam", status: "published" },
  ] as PortalListing[];
  const change = { id: "revision", listingId: "own", brandId: "nak", status: "rejected", updatedAt: new Date(now).toISOString() } as ListingChange;
  const changes: ListingChange[] = [
    change,
    { ...change, id: "draft", status: "draft" },
    { ...change, id: "pending", status: "pending_review" },
    { ...change, id: "applied", status: "applied" },
    { ...change, id: "withdrawn", status: "withdrawn" },
    { ...change, id: "foreign", brandId: "siam", listingId: "foreign" },
    { ...change, id: "mismatched", listingId: "foreign" },
    { ...change, id: "orphaned", listingId: "missing" },
  ];
  const report = build([], [], "all", supplier, listings, [], changes)!;
  assert.equal(report.counts.contentUpdates, 2);
  assert.deepEqual(report.queue.map((action) => action.key).sort(), ["content:draft", "content:revision"]);
  assert(report.queue.every((action) => action.href === "/supplier/products/own/changes"));
  assert(!JSON.stringify(report).includes("Private other product"));
});
test("Register search handles buyer, brand, reference, SKU and status without changing totals", () => {
  const result = build([
    order(1, { brandId: "nak", status: "accepted" }),
    order(2, { brandId: "siam" }),
  ])!;
  for (const search of [" buyer 1 ", "NAK GEAR", "GI-1", "000000000001"]) {
    assert.equal(
      filterOperationsOrders(result.orders, { search, brandId: "", status: "" })
        .length,
      1,
    );
  }
  assert.equal(
    filterOperationsOrders(result.orders, {
      search: "",
      brandId: "nak",
      status: "delivered",
    }).length,
    0,
  );
  assert.equal(
    filterOperationsOrders(result.orders, {
      search: "",
      brandId: "siam",
      status: "delivered",
    }).length,
    1,
  );
  assert.equal(result.totals.orders, 2);
});
test("Model derivation never mutates source orders, cases, listings or applications", () => {
  const request = order(1);
  const row = support(request);
  const before = JSON.stringify({ request, row });
  Object.freeze(request.history);
  Object.freeze(request);
  Object.freeze(row);
  build([request], [row]);
  assert.equal(JSON.stringify({ request, row }), before);
});

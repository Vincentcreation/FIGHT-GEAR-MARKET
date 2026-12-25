import assert from "node:assert/strict";
import test from "node:test";
import { products } from "../src/data/catalog";
import {
  activeListingChange,
  advanceListingChange,
  createListingChange,
  listingChangeIsStale,
  listingContent,
  normalizeListingContent,
  type ListingChange,
} from "../src/lib/listing-changes";
import type { PortalAccount, PortalListing } from "../src/lib/portal";
import { ProductInputError } from "../src/lib/product-validation";
const now = "2026-12-21T16:00:00Z";
const supplier: PortalAccount = {
  id: "supplier",
  name: "Supplier",
  role: "supplier",
  brandId: products[0].brandId,
};
const admin: PortalAccount = { id: "admin", name: "Admin", role: "admin" };
const listing = (): PortalListing => ({
  ...structuredClone(products[0]),
  status: "published",
  revision: 7,
  contentVersion: 1,
  source: "supplier",
  createdAt: now,
  updatedAt: now,
});
const draft = (product = listing()) =>
  createListingChange(
    "11111111-1111-4111-8111-111111111111",
    product,
    supplier,
    now,
  );
const advance = (
  change: ListingChange,
  action: Parameters<typeof advanceListingChange>[0]["action"],
  extra: Partial<Parameters<typeof advanceListingChange>[0]> = {},
) =>
  advanceListingChange({
    account: supplier,
    change,
    listing: listing(),
    revision: change.revision,
    action,
    now,
    ...extra,
  });
const saved = () =>
  advance(draft(), "save", {
    content: { ...listingContent(listing()), name: "Corrected gloves" },
  }).change;
const pending = () => advance(saved(), "submit").change;
const denied = (fn: () => unknown) => assert.throws(fn, ProductInputError);

test("a published supplier product starts a private draft with a frozen base", () => {
  const product = listing(),
    change = draft(product);
  assert.equal(change.status, "draft");
  assert.equal(change.revision, 1);
  assert.equal(change.baseContentVersion, 1);
  change.proposedContent.details.careInstructions = "changed";
  assert.notEqual(change.baseContent.details.careInstructions, "changed");
  assert.deepEqual(product, listing());
});
test("only the owning supplier can start a published content draft", () => {
  for (const account of [null, admin, { ...supplier, brandId: "foreign" }])
    denied(() => createListingChange(draft().id, listing(), account, now));
  for (const status of ["draft", "pending_review", "rejected"] as const)
    denied(() => draft({ ...listing(), status }));
});
test("stable UUID references and top-level text bounds are enforced", () => {
  denied(() =>
    createListingChange("not-a-reference", listing(), supplier, now),
  );
  for (const content of [
    { ...listingContent(listing()), name: " " },
    { ...listingContent(listing()), summary: "x".repeat(501) },
    { ...listingContent(listing()), description: "x".repeat(10001) },
  ])
    denied(() => normalizeListingContent(content, listing()));
});
test("proposals cannot carry stock, price, photos, ownership or status patches", () => {
  for (const key of [
    "variants",
    "stock",
    "priceUsd",
    "images",
    "brandId",
    "status",
    "contentVersion",
  ])
    denied(() =>
      normalizeListingContent(
        { ...listingContent(listing()), [key]: "forged" },
        listing(),
      ),
    );
});
test("save normalizes content and leaves the published row untouched", () => {
  const before = draft(),
    next = advance(before, "save", {
      content: { ...listingContent(listing()), name: "  Corrected gloves  " },
    });
  assert.equal(next.change.proposedContent.name, "Corrected gloves");
  assert.equal(next.change.revision, 2);
  assert.deepEqual(next.listing, listing());
  assert.equal(before.revision, 1);
});
test("invalid product-specific sizing blocks a content save", () => {
  const details = {
    ...listingContent(listing()).details,
    sizeGuide: {
      basis: "body",
      instructions: "",
      columns: [{ name: "Height", unit: "cm" }],
      rows: [{ label: "foreign size", values: ["170"] }],
    },
  };
  denied(() =>
    advance(draft(), "save", {
      content: { ...listingContent(listing()), details },
    }),
  );
});
test("an unchanged draft cannot be submitted", () => {
  denied(() => advance(draft(), "submit"));
});
test("submitting saved content freezes it for review", () => {
  const change = pending();
  assert.equal(change.status, "pending_review");
  assert.equal(change.submittedAt, now);
  denied(() => advance(change, "save", { content: listingContent(listing()) }));
  denied(() => advance(change, "submit"));
});
test("suppliers cannot review proposals and admins cannot edit supplier drafts", () => {
  denied(() => advance(pending(), "approve"));
  denied(() => advance(pending(), "reject", { note: "Change it" }));
  denied(() =>
    advance(saved(), "save", {
      account: admin,
      content: listingContent(listing()),
    }),
  );
  denied(() => advance(saved(), "submit", { account: admin }));
});
test("unrelated accounts and mismatched product references cannot mutate a proposal", () => {
  denied(() => advance(saved(), "submit", { account: null }));
  denied(() =>
    advance(saved(), "submit", {
      account: { ...supplier, brandId: "foreign" },
    }),
  );
  denied(() =>
    advance(saved(), "submit", { listing: { ...listing(), id: "other" } }),
  );
});
test("every command requires the exact current proposal revision", () => {
  for (const revision of [0, 1, 2.5, Number.NaN])
    denied(() => advance(pending(), "withdraw", { revision }));
});
test("requesting changes requires actionable bounded feedback", () => {
  for (const note of ["", " ", "x".repeat(2001)])
    denied(() => advance(pending(), "reject", { account: admin, note }));
  const change = advance(pending(), "reject", {
    account: admin,
    note: " Confirm care instructions ",
  }).change;
  assert.equal(change.status, "rejected");
  assert.equal(change.reviewNote, "Confirm care instructions");
  assert.equal(change.reviewedBy, admin.id);
});
test("a rejected update can be corrected and resubmitted with its review note", () => {
  const rejected = advance(pending(), "reject", {
    account: admin,
    note: "Confirm care",
  }).change;
  const corrected = advance(rejected, "save", {
    content: {
      ...rejected.proposedContent,
      summary: "Confirmed with supplier",
    },
  }).change;
  const resubmitted = advance(corrected, "submit").change;
  assert.equal(resubmitted.status, "pending_review");
  assert.equal(resubmitted.reviewNote, "Confirm care");
  assert.equal(resubmitted.revision, 6);
});
test("approval publishes texts and product details without replacing stock or variants", () => {
  const current = listing();
  current.variants[0].stock = 3;
  current.revision = 9;
  const next = advance(pending(), "approve", {
    account: admin,
    listing: current,
    note: "Approved",
  });
  assert.equal(next.listing.name, "Corrected gloves");
  assert.equal(next.listing.variants[0].stock, 3);
  assert.equal(next.listing.contentVersion, 2);
  assert.equal(next.listing.revision, 10);
  for (const key of [
    "id",
    "slug",
    "brandId",
    "category",
    "color",
    "variantKind",
    "images",
    "variants",
    "status",
    "createdAt",
  ] as const)
    assert.deepEqual(next.listing[key], current[key]);
  assert.equal(next.change.status, "applied");
  assert.equal(next.change.reviewedBy, admin.id);
  assert.equal(next.change.reviewNote, "Approved");
});
test("stock-only updates do not make a saved content proposal stale", () => {
  const current = listing();
  current.variants[0].stock = 0;
  current.revision = 42;
  current.updatedAt = "2026-12-22T01:00:00Z";
  assert.equal(listingChangeIsStale(saved(), current), false);
});
test("a changed content version or content snapshot blocks submission and approval", () => {
  for (const product of [
    { ...listing(), contentVersion: 2 },
    { ...listing(), summary: "Another version" },
  ]) {
    assert.equal(listingChangeIsStale(saved(), product), true);
    denied(() => advance(saved(), "submit", { listing: product }));
    denied(() =>
      advance(pending(), "approve", { account: admin, listing: product }),
    );
  }
});
test("a supplier can withdraw a draft, pending review or rejected proposal", () => {
  const rejected = advance(pending(), "reject", {
    account: admin,
    note: "Confirm",
  }).change;
  for (const change of [draft(), pending(), rejected]) {
    const next = advance(change, "withdraw");
    assert.equal(next.change.status, "withdrawn");
    assert.deepEqual(next.listing, listing());
  }
});
test("applied and withdrawn updates are immutable and cannot be replayed", () => {
  const applied = advance(pending(), "approve", { account: admin }).change;
  const withdrawn = advance(saved(), "withdraw").change;
  for (const change of [applied, withdrawn]) {
    assert.equal(activeListingChange(change), false);
    denied(() => advance(change, "withdraw"));
    denied(() => advance(change, "approve", { account: admin }));
  }
});
test("approval does not mutate old order snapshots or input objects", () => {
  const product = listing(),
    change = pending(),
    before = structuredClone(change);
  const order = {
    productName: product.name,
    sku: product.variants[0].sku,
    unitPriceUsd: product.variants[0].priceUsd,
    quantity: 1,
  };
  const frozen = structuredClone(order);
  advance(change, "approve", { account: admin, listing: product });
  assert.deepEqual(change, before);
  assert.deepEqual(order, frozen);
  assert.deepEqual(product, listing());
});
test("withdrawn stale content can be replaced by a fresh draft of the current version", () => {
  const product = {
    ...listing(),
    name: "New published name",
    contentVersion: 2,
  };
  const withdrawn = advance(saved(), "withdraw", { listing: product }).change;
  assert.equal(withdrawn.status, "withdrawn");
  assert.equal(draft(product).baseContent.name, product.name);
  assert.equal(draft(product).baseContentVersion, 2);
});

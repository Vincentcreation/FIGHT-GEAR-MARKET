import assert from "node:assert/strict";
import test from "node:test";
import Papa from "papaparse";
import { products } from "../src/data/catalog";
import type { PortalAccount, PortalListing } from "../src/lib/portal";
import {
  changeListingVisibility,
  isListingLive,
  listingShopVisibility,
} from "../src/lib/listing-visibility";
import {
  advanceListingChange,
  createListingChange,
} from "../src/lib/listing-changes";
import {
  buildSupplierCatalog,
  defaultCatalogFilters,
  filterSupplierCatalog,
  supplierInventoryCsv,
} from "../src/lib/supplier-catalog";
import { ProductInputError } from "../src/lib/product-validation";
const now = "2026-12-21T18:00:00Z";
const listing = (): PortalListing => ({
  ...structuredClone(products[0]),
  status: "published",
  source: "supplier",
  revision: 8,
  contentVersion: 2,
  createdAt: now,
  updatedAt: now,
});
const owner: PortalAccount = {
  id: "supplier",
  role: "supplier",
  name: "Supplier",
  brandId: products[0].brandId,
};
const pause = (product = listing(), revision = product.revision ?? 1) =>
  changeListingVisibility(owner, product, revision, true, now);
const denied = (fn: () => unknown) => assert.throws(fn, ProductInputError);

test("legacy published rows remain live without a pause field", () => {
  assert(isListingLive(listing()));
  assert.equal(listingShopVisibility(listing()), "live");
});
test("paused products remain published but are excluded from live shopping", () => {
  const row = pause();
  assert.equal(row.status, "published");
  assert.equal(isListingLive(row), false);
  assert.equal(listingShopVisibility(row), "paused");
});
test("unreviewed and rejected products never become live through a missing pause flag", () => {
  for (const status of ["draft", "pending_review", "rejected"] as const) {
    assert(!isListingLive({ ...listing(), status }));
    assert.equal(
      listingShopVisibility({ ...listing(), status }),
      "unpublished",
    );
  }
});
test("pausing changes visibility, revision and update time only", () => {
  const original = listing(),
    saved = pause(original);
  assert.deepEqual(
    {
      ...saved,
      paused: undefined,
      revision: original.revision,
      updatedAt: original.updatedAt,
    },
    { ...original, paused: undefined },
  );
  assert.equal(saved.revision, 9);
  assert.deepEqual(original, listing());
});
test("resuming keeps reviewed content, stock, prices and identifiers", () => {
  const paused = pause(),
    resumed = changeListingVisibility(owner, paused, 9, false, now);
  assert(isListingLive(resumed));
  assert.equal(resumed.revision, 10);
  assert.equal(resumed.contentVersion, 2);
  assert.deepEqual(resumed.variants, listing().variants);
  assert.equal(resumed.slug, listing().slug);
});
test("only the owning supplier can change shop visibility", () => {
  for (const account of [
    null,
    { ...owner, brandId: "foreign" },
    { ...owner, brandId: undefined },
    { id: "admin", name: "Admin", role: "admin" as const },
  ])
    denied(() => changeListingVisibility(account, listing(), 8, true, now));
});
test("draft, pending and rejected listings cannot use pause or resume to publish themselves", () => {
  for (const status of ["draft", "pending_review", "rejected"] as const)
    denied(() => pause({ ...listing(), status }));
});
test("stale, fractional, nonfinite and negative revisions are rejected", () => {
  for (const revision of [1, 7, 8.1, 0, -1, NaN, Infinity])
    denied(() => pause(listing(), revision));
});
test("a repeated pause or a stale resume cannot toggle the product back accidentally", () => {
  const row = pause();
  denied(() => pause(row, 9));
  denied(() => changeListingVisibility(owner, row, 8, false, now));
  denied(() => changeListingVisibility(owner, listing(), 8, false, now));
});
test("visibility accepts only a boolean target state", () => {
  for (const value of [null, undefined, "false", 0, {}, []])
    denied(() =>
      changeListingVisibility(owner, listing(), 8, value as boolean, now),
    );
});
test("pause and resume leave pending content updates current", () => {
  const product = listing(),
    draft = createListingChange(
      "88888888-8888-4888-8888-888888888881",
      product,
      owner,
      now,
    );
  const saved = advanceListingChange({
    account: owner,
    listing: product,
    change: draft,
    revision: 1,
    action: "save",
    content: { ...draft.proposedContent, name: "Reviewed correction" },
    now,
  }).change;
  const paused = pause(product);
  const submitted = advanceListingChange({
    account: owner,
    listing: paused,
    change: saved,
    revision: 2,
    action: "submit",
    now,
  }).change;
  assert.equal(submitted.status, "pending_review");
  assert.equal(submitted.baseContentVersion, paused.contentVersion);
});
test("content approval while paused preserves the supplier's visibility choice", () => {
  const product = listing(),
    draft = createListingChange(
      "88888888-8888-4888-8888-888888888881",
      product,
      owner,
      now,
    );
  const saved = advanceListingChange({
    account: owner,
    listing: product,
    change: draft,
    revision: 1,
    action: "save",
    content: { ...draft.proposedContent, name: "Reviewed correction" },
    now,
  }).change;
  const pending = advanceListingChange({
    account: owner,
    listing: product,
    change: saved,
    revision: 2,
    action: "submit",
    now,
  }).change;
  const result = advanceListingChange({
    account: { id: "admin", name: "Admin", role: "admin" },
    listing: pause(product),
    change: pending,
    revision: 3,
    action: "approve",
    now,
  });
  assert.equal(result.listing.name, "Reviewed correction");
  assert.equal(result.listing.paused, true);
  assert(!isListingLive(result.listing));
  assert.equal(result.listing.contentVersion, 3);
});
test("supplier filters combine publication status with independent live and paused visibility", () => {
  const live = listing(),
    paused = { ...pause(), id: "paused" },
    draft = { ...listing(), id: "draft", status: "draft" as const },
    foreign = { ...pause(), id: "foreign", brandId: "foreign" };
  const entries = buildSupplierCatalog(owner, [
    live,
    paused,
    draft,
    foreign,
  ])!.entries;
  assert.equal(entries.length, 3);
  assert.deepEqual(
    filterSupplierCatalog(entries, {
      ...defaultCatalogFilters(),
      visibility: "paused",
      status: "published",
    }).map((row) => row.listing.id),
    ["paused"],
  );
  assert.deepEqual(
    filterSupplierCatalog(entries, {
      ...defaultCatalogFilters(),
      visibility: "live",
    }).map((row) => row.listing.id),
    [live.id],
  );
});
test("inventory CSV distinguishes live, paused and unpublished products", () => {
  const rows = [
    listing(),
    { ...pause(), id: "paused" },
    { ...listing(), id: "draft", status: "draft" as const },
  ];
  const parsed = Papa.parse<Record<string, string>>(
    supplierInventoryCsv(owner, rows, defaultCatalogFilters()),
    { header: true },
  ).data;
  assert.deepEqual(
    [...new Set(parsed.map((row) => row.shop_visibility))].sort(),
    ["live", "paused", "unpublished"],
  );
  assert(
    parsed
      .filter((row) => row.listing_id === "paused")
      .every(
        (row) => row.status === "published" && row.shop_visibility === "paused",
      ),
  );
});

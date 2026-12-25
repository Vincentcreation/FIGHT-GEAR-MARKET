import assert from "node:assert/strict";
import test from "node:test";
import Papa from "papaparse";
import type { PortalAccount, PortalListing } from "../src/lib/portal";
import {
  buildSupplierCatalog,
  catalogContentGaps,
  defaultCatalogFilters,
  filterSupplierCatalog,
  supplierCatalogPage,
  supplierInventoryCsv,
} from "../src/lib/supplier-catalog";

const account: PortalAccount = {
  id: "supplier-a",
  role: "supplier",
  brandId: "brand-a",
  name: "Supplier A",
};
const listing = (
  id: string,
  patch: Partial<PortalListing> = {},
): PortalListing => ({
  id,
  slug: id,
  brandId: "brand-a",
  name: "Training gloves " + id,
  category: "gloves",
  variantKind: "weight",
  summary: "Training collection",
  description: "A supplier product.",
  color: "#222222",
  variants: [
    { id: "12", label: "12 oz", sku: "SKU-" + id, priceUsd: 80, stock: 10 },
  ],
  images: [{ path: "brand-a/" + id + "/sample.webp", alt: "Product" }],
  details: {
    specifications: [{ label: "Material", value: "Supplier fabric" }],
    careInstructions: "Read the label.",
    fitNotes: "Supplier fit note.",
    sizeGuide: null,
  },
  status: "draft",
  source: "supplier",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  ...patch,
});
const rows = (items: PortalListing[]) =>
  buildSupplierCatalog(account, items)!.entries;

test("only the assigned supplier's listings contribute rows and totals", () => {
  const data = buildSupplierCatalog(account, [
    listing("a"),
    listing("b", { brandId: "brand-b" }),
  ])!;
  assert.equal(data.totals.loaded, 1);
  assert.equal(data.entries[0].listing.id, "a");
});
test("admin, buyer, signed-out and unassigned identities cannot build supplier exports", () => {
  for (const actor of [
    null,
    { ...account, role: "admin" as const },
    { ...account, brandId: undefined },
  ]) {
    assert.equal(buildSupplierCatalog(actor, [listing("a")]), null);
    assert.throws(() =>
      supplierInventoryCsv(actor, [listing("a")], defaultCatalogFilters()),
    );
  }
});
test("empty workspaces return actual zero loaded counts", () => {
  assert.deepEqual(buildSupplierCatalog(account, [])!.totals, {
    loaded: 0,
    contentGaps: 0,
    outOfStock: 0,
    variants: 0,
  });
});
test("blank content produces optional preparation gaps without changing publication status", () => {
  const item = listing("a", {
    status: "published",
    summary: " ",
    description: "",
    images: [],
    details: undefined,
  });
  assert.deepEqual(catalogContentGaps(item), [
    "summary",
    "description",
    "photos",
    "specifications",
    "care",
    "fit",
  ]);
  assert.equal(item.status, "published");
});
test("a size guide is checked for size-based products and never borrowed from other products", () => {
  const item = listing("gi", { category: "gis", variantKind: "size" });
  assert(catalogContentGaps(item).includes("size-guide"));
  assert(!catalogContentGaps(listing("gloves")).includes("size-guide"));
});
test("invalid product metadata is flagged rather than counted as filled content", () => {
  const item = listing("a");
  item.details = {
    ...item.details!,
    sizeGuide: {
      basis: "body",
      instructions: "",
      columns: [{ name: "Height", unit: "cm" }],
      rows: [{ label: "OTHER", values: ["170"] }],
    },
  };
  assert(catalogContentGaps(item).includes("specifications"));
});
test("fully unavailable, low and partially unavailable inventory remain distinct", () => {
  const items = [
    listing("out", {
      variants: [{ id: "1", label: "12 oz", sku: "O", priceUsd: 10, stock: 0 }],
    }),
    listing("low", {
      variants: [{ id: "1", label: "12 oz", sku: "L", priceUsd: 10, stock: 3 }],
    }),
    listing("partial", {
      variants: [
        { id: "1", label: "12 oz", sku: "P1", priceUsd: 10, stock: 0 },
        { id: "2", label: "14 oz", sku: "P2", priceUsd: 20, stock: 8 },
      ],
    }),
  ];
  for (const [inventory, expected] of [
    ["out", ["out"]],
    ["low", ["low"]],
    ["partial", ["partial"]],
  ] as const)
    assert.deepEqual(
      filterSupplierCatalog(rows(items), {
        ...defaultCatalogFilters(),
        inventory,
      }).map((row) => row.listing.id),
      expected,
    );
});
test("search matches multiple product/SKU terms without exposing review notes or contacts", () => {
  const item = listing("speed", {
    variants: [{ id: "1", label: "M", sku: "000123", priceUsd: 20, stock: 4 }],
    reviewNote: "private-review-needle",
  });
  assert.equal(
    filterSupplierCatalog(rows([item]), {
      ...defaultCatalogFilters(),
      search: " GLOVES 000123 ",
    }).length,
    1,
  );
  assert.equal(
    filterSupplierCatalog(rows([item]), {
      ...defaultCatalogFilters(),
      search: "private-review-needle",
    }).length,
    0,
  );
});
test("status, category, stock and content filters combine", () => {
  const item = listing("draft-gi", {
    category: "gis",
    variantKind: "size",
    images: [],
    variants: [{ id: "1", label: "A1", sku: "GI", priceUsd: 100, stock: 2 }],
  });
  assert.equal(
    filterSupplierCatalog(rows([item, listing("other")]), {
      ...defaultCatalogFilters(),
      status: "draft",
      category: "gis",
      inventory: "low",
      content: "photos",
    }).length,
    1,
  );
});
test("complete and missing-content filters describe the loaded records", () => {
  const items = rows([listing("complete"), listing("missing", { images: [] })]);
  assert.deepEqual(
    filterSupplierCatalog(items, {
      ...defaultCatalogFilters(),
      content: "complete",
    }).map((row) => row.listing.id),
    ["complete"],
  );
  assert.deepEqual(
    filterSupplierCatalog(items, {
      ...defaultCatalogFilters(),
      content: "gaps",
    }).map((row) => row.listing.id),
    ["missing"],
  );
});
test("sorting uses stable IDs as a tie break and does not mutate source order", () => {
  const items = rows([
    listing("b"),
    listing("a"),
    listing("new", { updatedAt: "2026-02-01T00:00:00Z" }),
  ]);
  const before = items.map((row) => row.listing.id);
  assert.deepEqual(
    filterSupplierCatalog(items, defaultCatalogFilters()).map(
      (row) => row.listing.id,
    ),
    ["new", "a", "b"],
  );
  assert.deepEqual(
    filterSupplierCatalog(items, {
      ...defaultCatalogFilters(),
      sort: "oldest",
    }).map((row) => row.listing.id),
    ["a", "b", "new"],
  );
  assert.deepEqual(
    items.map((row) => row.listing.id),
    before,
  );
});
test("price and total-stock sorting use variants, not arbitrary first-row values", () => {
  const items = rows([
    listing("high"),
    listing("cheap", {
      variants: [
        { id: "1", label: "S", sku: "1", priceUsd: 100, stock: 1 },
        { id: "2", label: "M", sku: "2", priceUsd: 12, stock: 2 },
      ],
    }),
  ]);
  assert.equal(
    filterSupplierCatalog(items, {
      ...defaultCatalogFilters(),
      sort: "price",
    })[0].listing.id,
    "cheap",
  );
  assert.equal(
    filterSupplierCatalog(items, {
      ...defaultCatalogFilters(),
      sort: "stock",
    })[0].listing.id,
    "cheap",
  );
});
test("pagination bounds empty, invalid and stale pages without dropping rows", () => {
  const items = rows(Array.from({ length: 23 }, (_, i) => listing(String(i))));
  assert.equal(supplierCatalogPage(items, 1).entries.length, 10);
  assert.equal(supplierCatalogPage(items, 99).entries.length, 3);
  assert.equal(supplierCatalogPage(items, 99).page, 3);
  assert.equal(supplierCatalogPage(items, NaN).page, 1);
  assert.deepEqual(supplierCatalogPage([], 5), {
    page: 1,
    pages: 1,
    entries: [],
  });
});
test("inventory export covers all filtered loaded pages and only the current brand", () => {
  const items = [
    ...Array.from({ length: 13 }, (_, i) => listing("own-" + i)),
    listing("foreign", { brandId: "brand-b" }),
  ];
  const text = supplierInventoryCsv(account, items, defaultCatalogFilters());
  const parsed = Papa.parse<Record<string, string>>(text, { header: true });
  assert.equal(parsed.data.length, 13);
  assert(!text.includes("foreign"));
  assert(text.startsWith("\ufeff"));
});
test("CSV output preserves quotes, commas, newlines, Unicode and text SKU zeros", () => {
  const item = listing("a", {
    name: 'Gi "Élite", test\ncollection',
    variants: [{ id: "1", label: "A1", sku: "000123", priceUsd: 98, stock: 8 }],
  });
  const data = Papa.parse<Record<string, string>>(
    supplierInventoryCsv(account, [item], defaultCatalogFilters()),
    { header: true },
  ).data[0];
  assert.equal(data.product_name, item.name);
  assert.equal(data.sku, "000123");
  assert.equal(data.price_usd, "98.00");
});
test("spreadsheet formula prefixes, including leading whitespace, are exported as text", () => {
  for (const name of [
    "=1+1",
    "+SUM(1,2)",
    "-1+2",
    "@SUM(1,2)",
    "  =1+1",
    "\t=1+1",
    "\r=1+1",
    "\u00a0=1+1",
  ]) {
    const csv = supplierInventoryCsv(
      account,
      [listing("a", { name })],
      defaultCatalogFilters(),
    );
    const value = Papa.parse<Record<string, string>>(csv, { header: true })
      .data[0].product_name;
    assert.equal(value, "'" + name);
  }
});
test("exports omit review comments, contact data, private image paths and unrelated records", () => {
  const item = listing("a", {
    reviewNote: "PRIVATE_REVIEW",
    images: [{ path: "PRIVATE_PHOTO_PATH", alt: "Private photo" }],
  });
  const csv = supplierInventoryCsv(
    account,
    [item, listing("PRIVATE_OTHER", { brandId: "brand-b" })],
    defaultCatalogFilters(),
  );
  for (const secret of [
    "PRIVATE_REVIEW",
    "PRIVATE_PHOTO_PATH",
    "PRIVATE_OTHER",
    "email",
    "review_note",
  ])
    assert(!csv.includes(secret));
});
test("empty filtered exports retain only a fixed inventory header", () => {
  const csv = supplierInventoryCsv(account, [listing("a")], {
    ...defaultCatalogFilters(),
    search: "no-match",
  });
  assert.equal(Papa.parse(csv, { header: true }).data.length, 0);
  assert(csv.includes("listing_id") && !csv.includes("product_key"));
});

import Papa from "papaparse";
import type { PortalAccount, PortalListing } from "./portal";
import { normalizeProductDetails } from "./product-details";
import { CATEGORY_LABELS, type Category } from "./types";
import { listingShopVisibility } from "./listing-visibility";

export const LOW_STOCK_THRESHOLD = 3;
export const CATALOG_PAGE_SIZE = 10;
export const CONTENT_CHECKS = {
  summary: "Summary",
  description: "Description",
  photos: "Product photos",
  specifications: "Specifications",
  care: "Care instructions",
  fit: "Fit notes",
  "size-guide": "Size guide",
} as const;
export type ContentCheck = keyof typeof CONTENT_CHECKS;
export type SupplierCatalogEntry = {
  listing: PortalListing;
  missing: ContentCheck[];
  stock: number;
  hasLowStock: boolean;
  hasUnavailable: boolean;
  priceUsd: number;
};
export type SupplierCatalogFilters = {
  search: string;
  status: "" | PortalListing["status"];
  visibility: "" | "live" | "paused";
  category: "" | Category;
  inventory: "" | "out" | "low" | "partial";
  content: "" | "gaps" | "photos" | "size-guide" | "complete";
  sort: "recent" | "oldest" | "name" | "stock" | "price";
};
export const defaultCatalogFilters = (): SupplierCatalogFilters => ({
  search: "",
  status: "",
  visibility: "",
  category: "",
  inventory: "",
  content: "",
  sort: "recent",
});

export function catalogContentGaps(listing: PortalListing): ContentCheck[] {
  let details;
  try {
    details = normalizeProductDetails(listing.details, listing.variants);
  } catch {
    details = null;
  }
  const checks: Array<[ContentCheck, boolean]> = [
    ["summary", !!listing.summary.trim()],
    ["description", !!listing.description.trim()],
    ["photos", !!listing.images?.length],
    ["specifications", !!details?.specifications.length],
    ["care", !!details?.careInstructions],
    ["fit", !!details?.fitNotes],
  ];
  if (listing.variantKind === "size")
    checks.push(["size-guide", !!details?.sizeGuide]);
  return checks.filter(([, present]) => !present).map(([key]) => key);
}

export function buildSupplierCatalog(
  account: PortalAccount | null,
  listings: PortalListing[],
) {
  if (account?.role !== "supplier" || !account.brandId) return null;
  // Explicitly scope every count, row and export before deriving any figures.
  const entries: SupplierCatalogEntry[] = listings
    .filter((listing) => listing.brandId === account.brandId)
    .map((listing) => ({
      listing,
      missing: catalogContentGaps(listing),
      stock: listing.variants.reduce((sum, variant) => sum + variant.stock, 0),
      hasLowStock: listing.variants.some(
        (variant) => variant.stock > 0 && variant.stock <= LOW_STOCK_THRESHOLD,
      ),
      hasUnavailable: listing.variants.some((variant) => variant.stock === 0),
      priceUsd: Math.min(
        ...listing.variants.map((variant) => variant.priceUsd),
      ),
    }));
  return {
    entries,
    totals: {
      loaded: entries.length,
      contentGaps: entries.filter((row) => row.missing.length).length,
      outOfStock: entries.filter((row) => row.stock === 0).length,
      variants: entries.reduce(
        (sum, row) => sum + row.listing.variants.length,
        0,
      ),
    },
  };
}

export function filterSupplierCatalog(
  entries: SupplierCatalogEntry[],
  filters: SupplierCatalogFilters,
): SupplierCatalogEntry[] {
  const terms = filters.search
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return entries
    .filter((row) => {
      const listing = row.listing;
      const text = [
        listing.name,
        listing.id,
        listing.summary,
        CATEGORY_LABELS[listing.category],
        ...listing.variants.flatMap((variant) => [variant.label, variant.sku]),
      ]
        .join(" ")
        .toLowerCase();
      return (
        terms.every((term) => text.includes(term)) &&
        (!filters.status || listing.status === filters.status) &&
        (!filters.visibility ||
          listingShopVisibility(listing) === filters.visibility) &&
        (!filters.category || listing.category === filters.category) &&
        (!filters.inventory ||
          (filters.inventory === "out"
            ? row.stock === 0
            : filters.inventory === "low"
              ? row.hasLowStock
              : row.hasUnavailable && row.stock > 0)) &&
        (!filters.content ||
          (filters.content === "gaps"
            ? row.missing.length > 0
            : filters.content === "photos"
              ? row.missing.includes("photos")
              : filters.content === "size-guide"
                ? row.missing.includes("size-guide")
                : row.missing.length === 0))
      );
    })
    .sort((a, b) => {
      const timestamp = (value: string) => {
        const date = Date.parse(value);
        return Number.isFinite(date) ? date : 0;
      };
      const time =
        timestamp(b.listing.updatedAt) - timestamp(a.listing.updatedAt);
      const compared =
        filters.sort === "oldest"
          ? -time
          : filters.sort === "name"
            ? a.listing.name.localeCompare(b.listing.name, "en")
            : filters.sort === "stock"
              ? a.stock - b.stock
              : filters.sort === "price"
                ? a.priceUsd - b.priceUsd
                : time;
      return compared || a.listing.id.localeCompare(b.listing.id, "en");
    });
}

export function supplierCatalogPage(
  entries: SupplierCatalogEntry[],
  requestedPage: number,
) {
  const pages = Math.max(1, Math.ceil(entries.length / CATALOG_PAGE_SIZE));
  const page = Math.min(
    pages,
    Math.max(1, Number.isSafeInteger(requestedPage) ? requestedPage : 1),
  );
  return {
    page,
    pages,
    entries: entries.slice(
      (page - 1) * CATALOG_PAGE_SIZE,
      page * CATALOG_PAGE_SIZE,
    ),
  };
}

export function supplierInventoryCsv(
  account: PortalAccount | null,
  listings: PortalListing[],
  filters: SupplierCatalogFilters,
) {
  const catalog = buildSupplierCatalog(account, listings);
  if (!catalog)
    throw new Error(
      "A supplier workspace is required to export its inventory.",
    );
  const rows = filterSupplierCatalog(catalog.entries, filters).flatMap(
    ({ listing, missing }) =>
      listing.variants.map((variant) => [
        listing.id,
        listing.name,
        CATEGORY_LABELS[listing.category],
        listing.status,
        listingShopVisibility(listing),
        variant.label,
        variant.sku,
        variant.priceUsd.toFixed(2),
        String(variant.stock),
        missing.map((key) => CONTENT_CHECKS[key]).join(" | "),
      ]),
  );
  // Treat spreadsheet formula prefixes as text, including prefixes after whitespace.
  // This is an inventory-review file, not the insert-only catalog import template.
  const csv = Papa.unparse(
    {
      fields: [
        "listing_id",
        "product_name",
        "category",
        "status",
        "shop_visibility",
        "variant_label",
        "sku",
        "price_usd",
        "stock",
        "content_gaps",
      ],
      data: rows,
    },
    {
      quotes: true,
      newline: "\r\n",
      escapeFormulae: /^\s*[=+\-@]|^[\t\r\n]/,
    },
  );
  return "\ufeff" + (rows.length ? csv : csv.replace(/\r?\n$/, ""));
}

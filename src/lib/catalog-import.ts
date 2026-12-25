import Papa from "papaparse";
import {
  CATEGORY_LABELS,
  type Category,
  type Product,
  type Variant,
} from "./types";
import { ProductInputError, validateVariants } from "./product-validation";
import { defaultVariantKind, slugify, type PortalListing } from "./portal";

export const MAX_IMPORT_BYTES = 512 * 1024;
export const MAX_IMPORT_PRODUCTS = 25;
export const MAX_IMPORT_ROWS = 250;
export const IMPORT_COLUMNS = [
  "product_key",
  "name",
  "category",
  "summary",
  "description",
  "variant_label",
  "sku",
  "price_usd",
  "stock",
  "color",
] as const;

export type CatalogImportProduct = {
  key: string;
  name: string;
  category: Category;
  summary: string;
  description: string;
  color: string;
  variants: Variant[];
};
export type CatalogImportIssue = { row?: number; message: string };
export type CatalogImportPreview = {
  products: CatalogImportProduct[];
  issues: CatalogImportIssue[];
  variantCount: number;
};

function validateProductFields(product: CatalogImportProduct) {
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(product.key))
    throw new ProductInputError(
      "Product keys need 1–64 letters, digits, hyphens or underscores.",
    );
  if (!product.name.trim() || product.name.length > 200)
    throw new ProductInputError("Product names need 1–200 characters.");
  if (!Object.hasOwn(CATEGORY_LABELS, product.category))
    throw new ProductInputError(
      "Choose a supported category: gloves, shorts, hand-wraps, shin-guards, gis or rashguards.",
    );
  if (product.summary.length > 500 || product.description.length > 10000)
    throw new ProductInputError(
      "Summaries allow 500 characters and descriptions allow 10,000.",
    );
  if (!/^#[0-9a-f]{6}$/i.test(product.color))
    throw new ProductInputError(
      "Use a six-digit hex color, or leave color empty.",
    );
  if (
    [
      product.name,
      product.summary,
      product.description,
      ...product.variants.flatMap((v) => [v.label, v.sku]),
    ].some((value) => value.includes("\0") || value.includes("\uFFFD"))
  )
    throw new ProductInputError("Use UTF-8 text without null characters.");
}

export function validateCatalogImport(products: CatalogImportProduct[]): void {
  if (!products.length || products.length > MAX_IMPORT_PRODUCTS)
    throw new ProductInputError(
      `Import between 1 and ${MAX_IMPORT_PRODUCTS} products at a time.`,
    );
  if (
    products.reduce((count, product) => count + product.variants.length, 0) >
    MAX_IMPORT_ROWS
  )
    throw new ProductInputError(
      `Import at most ${MAX_IMPORT_ROWS} variant rows at a time.`,
    );
  const keys = new Set<string>();
  const skus = new Set<string>();
  for (const product of products) {
    validateProductFields(product);
    if (keys.has(product.key))
      throw new ProductInputError(`Product key "${product.key}" is repeated.`);
    keys.add(product.key);
    validateVariants(product.variants);
    const labels = new Set<string>();
    for (const variant of product.variants) {
      const sku = variant.sku.trim().toLowerCase();
      const label = variant.label.trim().toLowerCase();
      if (skus.has(sku))
        throw new ProductInputError(
          `SKU "${variant.sku}" is repeated in this file.`,
        );
      if (labels.has(label))
        throw new ProductInputError(
          `Variant "${variant.label}" is repeated for "${product.name}".`,
        );
      skus.add(sku);
      labels.add(label);
    }
  }
}

export function parseCatalogCsv(text: string): CatalogImportPreview {
  const preview: CatalogImportPreview = {
    products: [],
    issues: [],
    variantCount: 0,
  };
  const issue = (message: string, row?: number) => {
    if (preview.issues.length < 30) preview.issues.push({ row, message });
  };
  if (!text.trim()) {
    issue("Choose a CSV file or paste its contents first.");
    return preview;
  }
  if (new TextEncoder().encode(text).byteLength > MAX_IMPORT_BYTES) {
    issue("Choose a CSV smaller than 512 KB.");
    return preview;
  }
  const result = Papa.parse<string[]>(text, {
    header: false,
    dynamicTyping: false,
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t"],
    preview: MAX_IMPORT_ROWS + 2,
  });
  for (const error of result.errors)
    issue(
      `CSV format: ${error.message}`,
      error.row === undefined ? undefined : error.row + 1,
    );
  if (preview.issues.length) return preview;
  const [header, ...rows] = result.data;
  const columns =
    header?.map((value) =>
      value
        .replace(/^\uFEFF/, "")
        .trim()
        .toLowerCase(),
    ) ?? [];
  if (new Set(columns).size !== columns.length)
    issue("Column names must be unique.");
  for (const name of IMPORT_COLUMNS)
    if (!columns.includes(name)) issue(`Missing column: ${name}.`);
  for (const name of columns)
    if (!(IMPORT_COLUMNS as readonly string[]).includes(name))
      issue(`Unsupported column: ${name}. Use the CSV template.`);
  if (preview.issues.length) return preview;
  if (!rows.length) {
    issue("Add at least one product row below the header.");
    return preview;
  }
  if (rows.length > MAX_IMPORT_ROWS || result.meta.truncated) {
    issue(`Import at most ${MAX_IMPORT_ROWS} variant rows at a time.`);
    return preview;
  }
  const groups = new Map<string, CatalogImportProduct>();
  rows.forEach((cells, index) => {
    const row = index + 1; // Data-record number; the header is excluded.
    if (cells.length !== columns.length) {
      issue(
        "The number of fields does not match the header. Quote values that contain commas.",
        row,
      );
      return;
    }
    const value = Object.fromEntries(
      columns.map((name, i) => [name, cells[i].trim()]),
    ) as Record<(typeof IMPORT_COLUMNS)[number], string>;
    const product: CatalogImportProduct = {
      key: value.product_key.toLowerCase(),
      name: value.name,
      category: value.category.toLowerCase() as Category,
      summary: value.summary,
      description: value.description,
      color: value.color || "#9A1C23",
      variants: [],
    };
    const variant: Variant = {
      id: `v-import-${row}`,
      label: value.variant_label,
      sku: value.sku,
      priceUsd: /^\d+(\.\d{1,2})?$/.test(value.price_usd)
        ? Number(value.price_usd)
        : NaN,
      stock: /^\d+$/.test(value.stock) ? Number(value.stock) : NaN,
    };
    try {
      validateProductFields({ ...product, variants: [variant] });
      validateVariants([variant]);
    } catch (error) {
      issue(
        error instanceof ProductInputError
          ? error.message
          : "This row is invalid.",
        row,
      );
      return;
    }
    const current = groups.get(product.key);
    if (
      current &&
      (["name", "category", "summary", "description", "color"] as const).some(
        (key) => current[key] !== product[key],
      )
    ) {
      issue(
        `Product details must match on every row with key "${product.key}".`,
        row,
      );
      return;
    }
    if (current) current.variants.push(variant);
    else groups.set(product.key, { ...product, variants: [variant] });
  });
  preview.products = [...groups.values()];
  preview.variantCount = preview.products.reduce(
    (count, product) => count + product.variants.length,
    0,
  );
  if (!preview.issues.length) {
    try {
      validateCatalogImport(preview.products);
    } catch (error) {
      issue(
        error instanceof ProductInputError
          ? error.message
          : "This import is invalid.",
      );
    }
  }
  return preview;
}

export function assertImportConflicts(
  drafts: PortalListing[],
  existing: Pick<Product, "id" | "variants">[],
) {
  const ids = new Set(existing.map((product) => product.id));
  const skus = new Set(
    existing.flatMap((product) =>
      product.variants.map((variant) => variant.sku.trim().toLowerCase()),
    ),
  );
  for (const draft of drafts) {
    if (ids.has(draft.id))
      throw new ProductInputError(
        `A product key for "${draft.name}" was already imported. Edit its existing listing instead.`,
      );
    for (const variant of draft.variants)
      if (skus.has(variant.sku.trim().toLowerCase()))
        throw new ProductInputError(
          `SKU "${variant.sku}" already exists for this brand. Edit its existing listing instead.`,
        );
  }
}

export async function prepareImportedDrafts(
  brandId: string,
  products: CatalogImportProduct[],
): Promise<PortalListing[]> {
  validateCatalogImport(products);
  const now = new Date().toISOString();
  return Promise.all(
    products.map(async (product) => {
      // Stable brand/key IDs make repeats and uncertain-network retries insert-only.
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify([brandId, product.key])),
      );
      const id =
        "csv-" +
        Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("");
      return {
        id,
        slug: `${slugify(product.name) || "product"}-${crypto.randomUUID()}`,
        brandId,
        name: product.name.trim(),
        summary: product.summary.trim(),
        description: product.description.trim(),
        category: product.category,
        color: product.color,
        variantKind: defaultVariantKind(product.category),
        variants: product.variants.map((variant, i) => ({
          ...variant,
          id: `v-import-${i + 1}`,
          label: variant.label.trim(),
          sku: variant.sku.trim(),
        })),
        images: [],
        status: "draft",
        revision: 1,
        createdAt: now,
        updatedAt: now,
        source: "supplier",
      };
    }),
  );
}

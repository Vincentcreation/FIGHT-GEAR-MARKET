import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Papa from "papaparse";
import {
  parseCatalogCsv,
  prepareImportedDrafts,
  assertImportConflicts,
} from "../src/lib/catalog-import";

const columns = [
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
];
const row = (patch: Record<string, string> = {}) => {
  const values = {
    product_key: "matwork",
    name: "Matwork Gi",
    category: "gis",
    summary: "Training gi",
    description: "A sample product.",
    variant_label: "A2",
    sku: "00123",
    price_usd: "98.00",
    stock: "6",
    color: "",
    ...patch,
  };
  return columns.map((column) => values[column as keyof typeof values]);
};
const csv = (rows: string[][], delimiter = ",") =>
  Papa.unparse([columns, ...rows], { delimiter });
function rejects(text: string, message?: RegExp) {
  const result = parseCatalogCsv(text);
  assert.ok(result.issues.length, "Invalid import must have an issue");
  if (message)
    assert.ok(
      result.issues.some((issue) => message.test(issue.message)),
      JSON.stringify(result.issues),
    );
}

test("the downloadable template groups three variants into two products", async () => {
  const text = await readFile(
    new URL("../public/templates/fgm-catalog-template.csv", import.meta.url),
    "utf8",
  );
  const result = parseCatalogCsv(text);
  assert.deepEqual(result.issues, []);
  assert.equal(result.products.length, 2);
  assert.equal(result.variantCount, 3);
  assert.deepEqual(
    result.products[0].variants.map((variant) => variant.label),
    ["12 oz", "14 oz"],
  );
});

test("quoted commas, quotes, newlines, Unicode and leading-zero SKUs survive parsing", () => {
  const result = parseCatalogCsv(
    csv([
      row({
        name: 'Gi, "Matwork"',
        description: "Première ligne\nSecond line, with a comma.",
      }),
    ]),
  );
  assert.deepEqual(result.issues, []);
  assert.equal(result.products[0].name, 'Gi, "Matwork"');
  assert.equal(
    result.products[0].description,
    "Première ligne\nSecond line, with a comma.",
  );
  assert.equal(result.products[0].variants[0].sku, "00123");
  assert.equal(result.products[0].variants[0].priceUsd, 98);
});

test("BOM, semicolon and tab exports and empty lines are accepted", () => {
  for (const delimiter of [",", ";", "\t"]) {
    const result = parseCatalogCsv(
      "\uFEFF" + csv([row()], delimiter) + "\r\n\r\n",
    );
    assert.deepEqual(result.issues, []);
    assert.equal(result.products[0].variants[0].stock, 6);
  }
});

test("all six gear categories and zero stock are supported", () => {
  const categories = [
    "gloves",
    "shorts",
    "hand-wraps",
    "shin-guards",
    "gis",
    "rashguards",
  ];
  const result = parseCatalogCsv(
    csv(
      categories.map((category) =>
        row({ product_key: category, category, sku: category, stock: "0" }),
      ),
    ),
  );
  assert.deepEqual(result.issues, []);
  assert.equal(result.products.length, 6);
  assert.ok(
    result.products.every((product) => product.variants[0].stock === 0),
  );
});

test("same-key rows must have matching product details", () => {
  const result = parseCatalogCsv(
    csv([
      row(),
      row({ name: "A different product", variant_label: "A3", sku: "00234" }),
    ]),
  );
  assert.match(result.issues[0].message, /details must match/);
  assert.equal(result.issues[0].row, 2);
});

test("duplicate SKUs and size labels are blocked without case sensitivity", () => {
  rejects(
    csv([row({ sku: "GI-A2" }), row({ product_key: "other", sku: "gi-a2" })]),
    /SKU/,
  );
  rejects(
    csv([row(), row({ variant_label: "a2", sku: "OTHER-SKU" })]),
    /Variant/,
  );
});

test("file columns cannot set brand, publication status or photos", () => {
  for (const name of ["brand_id", "status", "images", "__proto__"])
    rejects(
      Papa.unparse([
        [...columns, name],
        [...row(), "published"],
      ]),
      /Unsupported column/,
    );
  rejects(
    Papa.unparse([
      [...columns, "name"],
      [...row(), "duplicate"],
    ]),
    /unique/,
  );
  rejects(Papa.unparse([columns.slice(1), row().slice(1)]), /Missing column/);
});

test("malformed and empty files cannot create an import", () => {
  rejects("");
  rejects(columns.join(","), /at least one product/);
  rejects(columns.join(",") + '\n"unclosed quote');
  rejects(
    columns.join(",") + "\n" + row().slice(1).join(","),
    /number of fields/,
  );
});

for (const [field, values] of Object.entries({
  price_usd: [
    "0",
    "-1",
    "98.001",
    "1e2",
    "NaN",
    "Infinity",
    "$98",
    "98,50",
    "1000001",
  ],
  stock: ["-1", "1.5", "1e2", "NaN", "1000001"],
  category: ["constructor", "__proto__", "unsupported"],
  product_key: ["", "../product", "a".repeat(65)],
  name: ["", "a".repeat(201)],
  color: ["red", "#fff", "#GGGGGG"],
  variant_label: [""],
  sku: [""],
})) {
  test(`invalid ${field} values are rejected before persistence`, () => {
    for (const value of values) rejects(csv([row({ [field]: value })]));
  });
}

test("UTF-8, text and volume limits are enforced", () => {
  rejects(csv([row({ description: "bad\0text" })]), /UTF-8/);
  rejects(csv([row({ name: "bad\uFFFDtext" })]), /UTF-8/);
  rejects(csv([row({ summary: "x".repeat(501) })]), /500/);
  rejects(csv([row({ description: "x".repeat(10001) })]), /10,000/);
  rejects(
    csv(
      Array.from({ length: 26 }, (_, i) =>
        row({ product_key: "p" + i, sku: "SKU" + i }),
      ),
    ),
    /25/,
  );
  rejects(
    csv(
      Array.from({ length: 251 }, (_, i) =>
        row({ variant_label: "size" + i, sku: "SKU" + i }),
      ),
    ),
    /250/,
  );
  rejects(
    csv(
      Array.from({ length: 101 }, (_, i) =>
        row({ variant_label: "size" + i, sku: "SKU" + i }),
      ),
    ),
    /100 variants/,
  );
  rejects(csv([row({ description: "é".repeat(300000) })]), /512 KB/);
});

test("stable import identities prevent a changed-file replay from overwriting drafts", async () => {
  const product = parseCatalogCsv(csv([row()])).products;
  const first = await prepareImportedDrafts("brand-one", product);
  const same = await prepareImportedDrafts(
    "brand-one",
    parseCatalogCsv(csv([row({ name: "Revised name", sku: "DIFFERENT" })]))
      .products,
  );
  const other = await prepareImportedDrafts("brand-two", product);
  assert.equal(first[0].id, same[0].id);
  assert.notEqual(first[0].id, other[0].id);
  assert.equal(first[0].status, "draft");
  assert.equal(first[0].brandId, "brand-one");
  assert.equal(first[0].variantKind, "size");
  assert.deepEqual(first[0].images, []);
  assert.equal(first[0].demoImage, undefined);
  assert.ok(first[0].slug.length <= 150);
  assert.throws(() => assertImportConflicts(same, first), /already imported/);
});

test("an existing brand SKU is blocked even when a new product key is used", async () => {
  const drafts = await prepareImportedDrafts(
    "brand-one",
    parseCatalogCsv(csv([row()])).products,
  );
  assert.throws(
    () =>
      assertImportConflicts(drafts, [
        {
          id: "manual-draft",
          variants: [
            { id: "manual", label: "A2", sku: "00123", priceUsd: 80, stock: 3 },
          ],
        },
      ]),
    /SKU/,
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  alignSizeGuide,
  emptyProductDetails,
  normalizeProductDetails,
} from "../src/lib/product-details";
import { ProductInputError } from "../src/lib/product-validation";
import { products } from "../src/data/catalog";
import type { ProductDetails } from "../src/lib/types";

const variants = [{ label: "S" }, { label: "M" }];
const sample = (): ProductDetails => ({
  specifications: [{ label: "Material", value: "Supplier test fabric" }],
  careInstructions: "Follow the label.\nAir dry.",
  fitNotes: "Product-specific fit notes.",
  sizeGuide: {
    basis: "body",
    instructions: "Measure at the indicated point.",
    columns: [
      { name: "Waist", unit: "cm" },
      { name: "Height", unit: "in" },
    ],
    rows: [
      { label: "S", values: ["70–76", "62–65"] },
      { label: "M", values: ["77–84", "65–68"] },
    ],
  },
});
const invalid = (input: unknown) =>
  assert.throws(
    () => normalizeProductDetails(input, variants),
    ProductInputError,
  );

test("legacy listings without metadata get empty details, never a borrowed size guide", () => {
  assert.deepEqual(
    normalizeProductDetails(undefined, variants),
    emptyProductDetails(),
  );
  assert.deepEqual(
    normalizeProductDetails({}, variants),
    emptyProductDetails(),
  );
});
test("complete product-specific measurements and multiline care round-trip", () => {
  assert.deepEqual(normalizeProductDetails(sample(), variants), sample());
});
test("normalization trims copy without mutating the source or sharing nested rows", () => {
  const value = sample();
  value.fitNotes = "  Training fit  ";
  const before = structuredClone(value);
  const normalized = normalizeProductDetails(value, variants);
  assert.equal(normalized.fitNotes, "Training fit");
  normalized.sizeGuide!.rows[0].values[0] = "changed";
  assert.deepEqual(value, before);
});
test("unknown metadata fields cannot carry a verification or publication flag", () => {
  invalid({ ...sample(), verified: true });
  invalid({
    ...sample(),
    sizeGuide: { ...sample().sizeGuide, approved: true },
  });
});
test("invalid top-level values and explicit null text fields are rejected", () => {
  for (const value of [
    null,
    [],
    "chart",
    { specifications: null },
    { fitNotes: null },
    { careInstructions: 42 },
  ])
    invalid(value);
});
test("specifications need nonempty labels and values, without duplicate labels", () => {
  invalid({ specifications: [{ label: "", value: "fabric" }] });
  invalid({ specifications: [{ label: "Material", value: "" }] });
  invalid({
    specifications: [
      { label: "Material", value: "a" },
      { label: " material ", value: "b" },
    ],
  });
});
test("specification count and field bounds are enforced", () => {
  const specs = Array.from({ length: 8 }, (_, index) => ({
    label: "Fact " + index,
    value: "x".repeat(250),
  }));
  assert.equal(
    normalizeProductDetails({ specifications: specs }, variants).specifications
      .length,
    8,
  );
  invalid({ specifications: [...specs, { label: "Extra", value: "no" }] });
  invalid({ specifications: [{ label: "a".repeat(61), value: "x" }] });
  invalid({ specifications: [{ label: "Material", value: "x".repeat(251) }] });
});
test("care, fit and measurement instructions have independent bounds", () => {
  invalid({ careInstructions: "a".repeat(2001) });
  invalid({ fitNotes: "a".repeat(1501) });
  const value = sample();
  value.sizeGuide!.instructions = "a".repeat(1001);
  invalid(value);
});
test("body and product measurements stay distinct", () => {
  const value = sample();
  value.sizeGuide!.basis = "product";
  assert.equal(
    normalizeProductDetails(value, variants).sizeGuide!.basis,
    "product",
  );
  invalid({
    ...sample(),
    sizeGuide: { ...sample().sizeGuide, basis: "universal" },
  });
});
test("every measurement has an explicit supported unit", () => {
  const value = sample();
  value.sizeGuide!.columns[1].unit = "kg";
  assert.equal(
    normalizeProductDetails(value, variants).sizeGuide!.columns[1].unit,
    "kg",
  );
  invalid({
    ...sample(),
    sizeGuide: {
      ...sample().sizeGuide,
      columns: [{ name: "Waist", unit: "unknown" }],
    },
  });
});
test("one to four distinct measurement columns are allowed", () => {
  invalid({ ...sample(), sizeGuide: { ...sample().sizeGuide, columns: [] } });
  invalid({
    ...sample(),
    sizeGuide: {
      ...sample().sizeGuide,
      columns: Array.from({ length: 5 }, () => ({ name: "Waist", unit: "cm" })),
    },
  });
  const value = sample();
  value.sizeGuide!.columns = [
    { name: "Waist", unit: "cm" },
    { name: " waist ", unit: "cm" },
  ];
  invalid(value);
});
test("the same measurement may be explicitly supplied in two units", () => {
  const value = sample();
  value.sizeGuide!.columns = [
    { name: "Waist", unit: "cm" },
    { name: "Waist", unit: "in" },
  ];
  assert.equal(
    normalizeProductDetails(value, variants).sizeGuide!.columns.length,
    2,
  );
});
test("missing sizes, obsolete sizes and duplicate rows block saves", () => {
  const value = sample();
  value.sizeGuide!.rows.pop();
  invalid(value);
  const obsolete = sample();
  obsolete.sizeGuide!.rows[1].label = "L";
  invalid(obsolete);
  const duplicate = sample();
  duplicate.sizeGuide!.rows[1].label = "S";
  invalid(duplicate);
});
test("each row must contain one nonblank bounded value per column", () => {
  for (const values of [["70"], ["70", ""], ["70", "x".repeat(61)]]) {
    const value = sample();
    value.sizeGuide!.rows[0].values = values;
    invalid(value);
  }
});
test("numeric-looking cells remain source text instead of automatic size recommendations", () => {
  const value = sample();
  value.sizeGuide!.rows[0].values = ["70.0–76.5", "Not measured"];
  assert.deepEqual(
    normalizeProductDetails(value, variants).sizeGuide!.rows[0].values,
    ["70.0–76.5", "Not measured"],
  );
});
test("repeated variant labels share exactly one size row", () => {
  assert.equal(
    normalizeProductDetails(sample(), [...variants, { label: "M" }]).sizeGuide!
      .rows.length,
    2,
  );
});
test("removing a guide does not discard specifications or care", () => {
  const value = sample();
  value.sizeGuide = null;
  assert.equal(
    normalizeProductDetails(value, variants).careInstructions,
    value.careInstructions,
  );
});
test("aligning changed variants preserves matching measurements and adds empty new rows", () => {
  const value = sample().sizeGuide!;
  const before = structuredClone(value);
  const aligned = alignSizeGuide(value, ["M", "L", " L ", ""]);
  assert.deepEqual(aligned.rows, [
    { label: "M", values: ["77–84", "65–68"] },
    { label: "L", values: ["", ""] },
  ]);
  assert.deepEqual(value, before);
  invalid({ ...sample(), sizeGuide: aligned });
});
test("an oversized guide is rejected before matching variant labels", () => {
  const value = sample();
  value.sizeGuide!.rows = Array.from({ length: 101 }, (_, i) => ({
    label: String(i),
    values: ["1", "2"],
  }));
  invalid(value);
});
test("all fictional seed details match their own product variants", () => {
  for (const product of products) {
    assert.deepEqual(
      normalizeProductDetails(product.details, product.variants),
      product.details,
    );
    assert.equal(!!product.details!.sizeGuide, product.variantKind === "size");
  }
});

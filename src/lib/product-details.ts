import type { ProductDetails, ProductSizeGuide, Variant } from "./types";
import { ProductInputError } from "./product-validation";

export const MEASUREMENT_UNITS = ["cm", "in", "kg", "lb"] as const;
export const emptyProductDetails = (): ProductDetails => ({
  specifications: [],
  careInstructions: "",
  fitNotes: "",
  sizeGuide: null,
});

function object(
  value: unknown,
  keys: string[],
  message: string,
): Record<string, unknown> {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw new ProductInputError(message);
  return value as Record<string, unknown>;
}
function text(
  value: unknown,
  maximum: number,
  label: string,
  required = false,
): string {
  if (
    typeof value !== "string" ||
    value.length > maximum ||
    (required && !value.trim())
  )
    throw new ProductInputError(
      `${label}: ${required ? `enter 1–${maximum}` : `use up to ${maximum}`} characters.`,
    );
  return value.trim();
}

export function normalizeProductDetails(
  input: unknown,
  variants: Pick<Variant, "label">[],
): ProductDetails {
  const raw: Record<string, unknown> =
    input === undefined
      ? {}
      : object(
          input,
          ["specifications", "careInstructions", "fitNotes", "sizeGuide"],
          "Product details must contain only specifications, care, fit and a size guide.",
        );
  const specifications =
    raw.specifications === undefined ? [] : raw.specifications;
  if (!Array.isArray(specifications) || specifications.length > 8)
    throw new ProductInputError("Add up to eight product specifications.");
  const parsed = specifications.map((row) => {
    const item = object(
      row,
      ["label", "value"],
      "Each specification needs a label and value.",
    );
    return {
      label: text(item.label, 60, "Specification label", true),
      value: text(item.value, 250, "Specification value", true),
    };
  });
  if (
    new Set(parsed.map((row) => row.label.toLowerCase())).size !== parsed.length
  )
    throw new ProductInputError(
      "Use a different label for each specification.",
    );
  const details: ProductDetails = {
    specifications: parsed,
    careInstructions: text(
      raw.careInstructions === undefined ? "" : raw.careInstructions,
      2000,
      "Care instructions",
    ),
    fitNotes: text(
      raw.fitNotes === undefined ? "" : raw.fitNotes,
      1500,
      "Fit notes",
    ),
    sizeGuide: null,
  };
  if (raw.sizeGuide === undefined || raw.sizeGuide === null) return details;
  const guide = object(
    raw.sizeGuide,
    ["basis", "instructions", "columns", "rows"],
    "Use a supported size guide structure.",
  );
  if (guide.basis !== "body" && guide.basis !== "product")
    throw new ProductInputError("Choose body or product measurements.");
  if (
    !Array.isArray(guide.columns) ||
    guide.columns.length < 1 ||
    guide.columns.length > 4
  )
    throw new ProductInputError(
      "A size guide needs between one and four measurement columns.",
    );
  const columns = guide.columns.map((value) => {
    const column = object(
      value,
      ["name", "unit"],
      "Each measurement needs a name and unit.",
    );
    if (
      !MEASUREMENT_UNITS.includes(
        column.unit as (typeof MEASUREMENT_UNITS)[number],
      )
    )
      throw new ProductInputError("Use cm, in, kg or lb for each measurement.");
    return {
      name: text(column.name, 60, "Measurement name", true),
      unit: column.unit,
    } as ProductSizeGuide["columns"][number];
  });
  if (
    new Set(
      columns.map((column) => column.name.toLowerCase() + ":" + column.unit),
    ).size !== columns.length
  )
    throw new ProductInputError(
      "Measurement names and units must be distinct.",
    );
  if (
    !Array.isArray(guide.rows) ||
    guide.rows.length < 1 ||
    guide.rows.length > 100
  )
    throw new ProductInputError("A size guide needs between one and 100 rows.");
  const rows = guide.rows.map((value) => {
    const row = object(
      value,
      ["label", "values"],
      "Each size row needs a label and measurements.",
    );
    if (!Array.isArray(row.values) || row.values.length !== columns.length)
      throw new ProductInputError(
        "Complete every measurement cell in each size row.",
      );
    return {
      label: text(row.label, 100, "Size label", true),
      values: row.values.map((value) =>
        text(value, 60, "Measurement value", true),
      ),
    };
  });
  const expected = new Set(variants.map((variant) => variant.label.trim()));
  if (
    new Set(rows.map((row) => row.label)).size !== rows.length ||
    rows.length !== expected.size ||
    rows.some((row) => !expected.has(row.label))
  )
    throw new ProductInputError(
      "The size guide must contain one row for every current variant label, without duplicates or extra sizes.",
    );
  details.sizeGuide = {
    basis: guide.basis,
    instructions: text(
      guide.instructions === undefined ? "" : guide.instructions,
      1000,
      "Measurement instructions",
    ),
    columns,
    rows,
  };
  return details;
}

export function alignSizeGuide(
  guide: ProductSizeGuide,
  labels: string[],
): ProductSizeGuide {
  return {
    ...guide,
    columns: guide.columns.map((column) => ({ ...column })),
    rows: [...new Set(labels.map((label) => label.trim()).filter(Boolean))].map(
      (label) => ({
        label,
        values:
          guide.rows.find((row) => row.label === label)?.values.slice() ??
          guide.columns.map(() => ""),
      }),
    ),
  };
}

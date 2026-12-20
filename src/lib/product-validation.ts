import type { ProductImage, Variant } from "./types";

export class ProductInputError extends Error {}

export function validateVariants(variants: Variant[]): void {
  if (variants.length < 1 || variants.length > 100)
    throw new ProductInputError("Add between 1 and 100 variants.");
  const ids = new Set<string>();
  for (const variant of variants) {
    if (
      [variant.id, variant.label, variant.sku].some(
        (value) => !value.trim() || value.length > 100,
      )
    )
      throw new ProductInputError(
        "Each variant needs a label and SKU (100 characters maximum).",
      );
    if (ids.has(variant.id))
      throw new ProductInputError("Each variant needs a unique ID.");
    ids.add(variant.id);
    if (
      !Number.isFinite(variant.priceUsd) ||
      variant.priceUsd < 0.01 ||
      variant.priceUsd > 1_000_000 ||
      Math.round(variant.priceUsd * 100) / 100 !== variant.priceUsd
    )
      throw new ProductInputError(
        "Prices must be between $0.01 and $1,000,000, with at most two decimals.",
      );
    if (
      !Number.isSafeInteger(variant.stock) ||
      variant.stock < 0 ||
      variant.stock > 1_000_000
    )
      throw new ProductInputError(
        "Stock must be a whole number between 0 and 1,000,000.",
      );
  }
}

export function validateStockChange(current: Variant[], next: Variant[]): void {
  validateVariants(next);
  if (
    current.length !== next.length ||
    current.some(
      (variant, index) =>
        variant.id !== next[index].id ||
        variant.label !== next[index].label ||
        variant.sku !== next[index].sku ||
        variant.priceUsd !== next[index].priceUsd,
    )
  )
    throw new ProductInputError("Only stock can change after publication.");
}

export function validateImages(
  id: string,
  brandId: string,
  images: ProductImage[],
): void {
  const prefix = `${brandId}/${id}/`;
  if (
    images.length > 6 ||
    new Set(images.map((image) => image.path)).size !== images.length ||
    images.some(
      (image) =>
        !image.path.startsWith(prefix) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/.test(
          image.path.slice(prefix.length),
        ) ||
        image.alt.length > 200,
    )
  )
    throw new ProductInputError(
      "Use up to six photos belonging to this listing.",
    );
}

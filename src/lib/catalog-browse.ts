import {
  CATEGORY_LABELS,
  type Brand,
  type Category,
  type Product,
} from "./types";

export type Discipline = "striking" | "grappling" | "training";
export type BrowseFilters = {
  brand?: string;
  category?: string;
  discipline?: string;
  q?: string;
  sort?: string;
  stock?: string;
};
export const DISCIPLINES: Record<
  Discipline,
  { label: string; description: string; categories: Category[]; image: string }
> = {
  striking: {
    label: "Striking",
    description: "Gloves, wraps and protection for your rounds.",
    categories: ["gloves", "hand-wraps", "shin-guards", "shorts"],
    image: "/images/demo/gloves.webp",
  },
  grappling: {
    label: "Grappling",
    description: "Gi and no-gi essentials for the mats.",
    categories: ["gis", "rashguards"],
    image: "/images/demo/gi.webp",
  },
  training: {
    label: "Training",
    description: "Apparel and essentials for everyday sessions.",
    categories: ["shorts", "rashguards", "hand-wraps"],
    image: "/images/demo/rashguard.webp",
  },
};
export const DEMO_CATEGORY_IMAGES: Record<Category, string> = {
  gloves: "/images/demo/gloves.webp",
  shorts: "/images/demo/shorts.webp",
  "hand-wraps": "/images/demo/wraps.webp",
  "shin-guards": "/images/demo/shin-guards.webp",
  gis: "/images/demo/gi.webp",
  rashguards: "/images/demo/rashguard.webp",
};
export function catalogHref(filters: BrowseFilters = {}): string {
  const parameters = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value) parameters.set(key, value);
  return parameters.size ? `/catalog?${parameters}` : "/catalog";
}
export function browseProducts(
  products: Product[],
  brands: Brand[],
  filters: BrowseFilters,
): Product[] {
  const query = filters.q?.trim().toLowerCase() ?? "";
  const discipline = Object.hasOwn(DISCIPLINES, filters.discipline ?? "")
    ? DISCIPLINES[filters.discipline as Discipline]
    : undefined;
  const filtered = products.filter((product) => {
    const brand = brands.find((entry) => entry.id === product.brandId);
    const text = [
      product.name,
      product.summary,
      brand?.name,
      CATEGORY_LABELS[product.category],
      ...product.variants.map((variant) => variant.sku),
    ]
      .join(" ")
      .toLowerCase();
    return (
      (!filters.brand ||
        brand?.slug === filters.brand ||
        product.brandId === filters.brand) &&
      (!filters.category || product.category === filters.category) &&
      (!filters.discipline ||
        !!discipline?.categories.includes(product.category)) &&
      (!query || text.includes(query)) &&
      (filters.stock !== "1" ||
        product.variants.some((variant) => variant.stock > 0))
    );
  });
  const price = (product: Product) =>
    Math.min(...product.variants.map((variant) => variant.priceUsd));
  if (filters.sort === "price-asc")
    filtered.sort((a, b) => price(a) - price(b));
  else if (filters.sort === "price-desc")
    filtered.sort((a, b) => price(b) - price(a));
  else if (filters.sort === "name")
    filtered.sort((a, b) => a.name.localeCompare(b.name));
  return filtered;
}

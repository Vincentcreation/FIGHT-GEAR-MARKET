import { CatalogView } from "@/components/CatalogView";
import type { BrowseFilters } from "@/lib/catalog-browse";

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const parameters = await searchParams;
  const filters: BrowseFilters = {};
  for (const key of [
    "brand",
    "category",
    "discipline",
    "q",
    "sort",
    "stock",
  ] as const) {
    const value = parameters[key];
    filters[key] = (Array.isArray(value) ? value[0] : value)?.slice(0, 200);
  }
  return <CatalogView key={JSON.stringify(filters)} filters={filters} />;
}

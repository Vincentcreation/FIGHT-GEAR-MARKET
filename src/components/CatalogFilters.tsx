"use client";

import Link from "next/link";
import { usePortal } from "@/context/PortalContext";
import { CATEGORY_LABELS } from "@/lib/types";
import {
  DISCIPLINES,
  catalogHref,
  type BrowseFilters,
} from "@/lib/catalog-browse";

export function CatalogFilters({ filters }: { filters: BrowseFilters }) {
  const { brands } = usePortal();
  return (
    <div className="catalog-controls">
      <form
        action="/catalog"
        role="search"
        className="catalog-search"
        aria-label="Search the catalog"
      >
        {(["brand", "category", "discipline"] as const).map((key) =>
          filters[key] ? (
            <input key={key} type="hidden" name={key} value={filters[key]} />
          ) : null,
        )}
        <label className="catalog-search__query" htmlFor="catalog-search">
          Search gear
          <input
            id="catalog-search"
            name="q"
            type="search"
            placeholder="Gloves, gi, brand or SKU"
            maxLength={200}
            defaultValue={filters.q ?? ""}
          />
        </label>
        <label>
          <span id="catalog-sort-label">Sort by</span>
          <select
            aria-labelledby="catalog-sort-label"
            name="sort"
            defaultValue={filters.sort ?? "featured"}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
          >
            <option value="featured">Featured</option>
            <option value="price-asc">Price: low to high</option>
            <option value="price-desc">Price: high to low</option>
            <option value="name">Name: A to Z</option>
          </select>
        </label>
        <label className="catalog-stock">
          <input
            name="stock"
            type="checkbox"
            value="1"
            defaultChecked={filters.stock === "1"}
            onChange={(event) => event.currentTarget.form?.requestSubmit()}
          />{" "}
          In stock only
        </label>
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>
      <div className="filters">
        <div className="filters__group">
          <p className="filters__label">Discipline</p>
          <div className="filter-row">
            <Link
              href={catalogHref({ ...filters, discipline: undefined })}
              className={
                !filters.discipline ? "filter-chip is-active" : "filter-chip"
              }
            >
              All disciplines
            </Link>
            {Object.entries(DISCIPLINES).map(([key, value]) => (
              <Link
                key={key}
                href={catalogHref({
                  ...filters,
                  discipline: key,
                  category: undefined,
                })}
                className={
                  filters.discipline === key
                    ? "filter-chip is-active"
                    : "filter-chip"
                }
              >
                {value.label}
              </Link>
            ))}
          </div>
        </div>
        <div className="filters__group">
          <p className="filters__label">Category</p>
          <div className="filter-row">
            <Link
              href={catalogHref({ ...filters, category: undefined })}
              className={
                !filters.category ? "filter-chip is-active" : "filter-chip"
              }
            >
              All categories
            </Link>
            {Object.entries(CATEGORY_LABELS).map(([key, value]) => (
              <Link
                key={key}
                href={catalogHref({ ...filters, category: key })}
                className={
                  filters.category === key
                    ? "filter-chip is-active"
                    : "filter-chip"
                }
              >
                {value}
              </Link>
            ))}
          </div>
        </div>
        <div className="filters__group">
          <p className="filters__label">Brand</p>
          <div className="filter-row">
            <Link
              href={catalogHref({ ...filters, brand: undefined })}
              className={
                !filters.brand ? "filter-chip is-active" : "filter-chip"
              }
            >
              All brands
            </Link>
            {brands.map((brand) => (
              <Link
                key={brand.id}
                href={catalogHref({ ...filters, brand: brand.slug })}
                className={
                  filters.brand === brand.slug
                    ? "filter-chip is-active"
                    : "filter-chip"
                }
              >
                {brand.name}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

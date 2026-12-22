"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePortal } from "@/context/PortalContext";
import { CATEGORY_LABELS } from "@/lib/types";
import {
  DISCIPLINES,
  catalogHref,
  type BrowseFilters,
} from "@/lib/catalog-browse";

export function CatalogFilters({ filters }: { filters: BrowseFilters }) {
  const { brands } = usePortal();
  const filterKey = catalogHref(filters);
  const [fields, setFields] = useState({
    q: filters.q ?? "",
    sort: filters.sort ?? "featured",
    stock: filters.stock === "1",
  });
  useEffect(() => {
    setFields({
      q: filters.q ?? "",
      sort: filters.sort ?? "featured",
      stock: filters.stock === "1",
    });
  }, [filterKey, filters.q, filters.sort, filters.stock]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterButton = useRef<HTMLButtonElement>(null);
  const activeCount = [
    filters.discipline,
    filters.category,
    filters.brand,
  ].filter(Boolean).length;
  return (
    <div
      className="catalog-controls"
      onKeyDown={(event) => {
        if (event.key === "Escape" && filtersOpen) {
          setFiltersOpen(false);
          filterButton.current?.focus();
        }
      }}
    >
      {/* The URL owns these values; native history must not restore stale input. */}
      <form
        key={filterKey}
        action="/catalog"
        autoComplete="off"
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
            value={fields.q}
            onChange={(event) =>
              setFields({ ...fields, q: event.target.value })
            }
          />
        </label>
        <label>
          <span id="catalog-sort-label">Sort by</span>
          <select
            aria-labelledby="catalog-sort-label"
            name="sort"
            value={fields.sort}
            onChange={(event) => {
              setFields({ ...fields, sort: event.target.value });
              event.currentTarget.form?.requestSubmit();
            }}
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
            checked={fields.stock}
            onChange={(event) => {
              setFields({ ...fields, stock: event.target.checked });
              event.currentTarget.form?.requestSubmit();
            }}
          />{" "}
          In stock only
        </label>
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>
      <button
        ref={filterButton}
        type="button"
        className="catalog-filter-toggle btn btn-secondary"
        aria-expanded={filtersOpen}
        aria-controls="catalog-refinements"
        onClick={() => setFiltersOpen((open) => !open)}
      >
        Filters{activeCount ? ` (${activeCount} active)` : ""}
        <span aria-hidden="true">{filtersOpen ? "−" : "+"}</span>
      </button>
      <div
        id="catalog-refinements"
        className={`filters catalog-refinements${filtersOpen ? " is-open" : ""}`}
      >
        <div className="filters__group">
          <p className="filters__label">Discipline</p>
          <div className="filter-row">
            <Link
              href={catalogHref({ ...filters, discipline: undefined })}
              aria-current={!filters.discipline ? "true" : undefined}
              className={
                !filters.discipline ? "filter-chip is-active" : "filter-chip"
              }
            >
              All disciplines
            </Link>
            {Object.entries(DISCIPLINES).map(([key, value]) => (
              <Link
                key={key}
                aria-current={filters.discipline === key ? "true" : undefined}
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
              aria-current={!filters.category ? "true" : undefined}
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
                aria-current={filters.category === key ? "true" : undefined}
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
              aria-current={!filters.brand ? "true" : undefined}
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
                aria-current={filters.brand === brand.slug ? "true" : undefined}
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

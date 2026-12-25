"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { usePortal } from "@/context/PortalContext";

export function BrandsSection({ featured = false }: { featured?: boolean }) {
  const { brands, hydrated, error, refresh } = usePortal();
  const visible = featured ? brands.slice(0, 3) : brands;
  return (
    <section className="section">
      <div className="section__head">
        <div>
          <p className="eyebrow">Marketplace brands</p>
          <h2>Meet the brands</h2>
        </div>
        {featured ? (
          <Link href="/brands">View all brands</Link>
        ) : (
          <Link href="/sell">Bring your brand to FGM</Link>
        )}
      </div>
      {!hydrated ? <p className="muted">Loading brands…</p> : null}
      {error ? (
        <div className="callout" role="alert">
          <p>{error}</p>
          <button
            className="text-btn"
            type="button"
            onClick={() => void refresh()}
          >
            Try again
          </button>
        </div>
      ) : null}
      <div className="brand-grid">
        {visible.map((brand) => (
          <Link
            key={brand.id}
            href={`/brands/${brand.slug}`}
            className="brand-tile"
            style={{ "--brand-accent": brand.accent } as CSSProperties}
          >
            <div className="brand-tile__accent" />
            <h3>{brand.name}</h3>
            <p>{brand.tagline}</p>
            <p className="muted">{brand.origin}</p>
          </Link>
        ))}
      </div>
      {hydrated && !visible.length && !error ? (
        <p className="muted">
          Brands will appear here after marketplace approval.
        </p>
      ) : null}
    </section>
  );
}

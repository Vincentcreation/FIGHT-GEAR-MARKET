import Image from "next/image";
import Link from "next/link";
import { FeaturedProducts } from "@/components/FeaturedProducts";
import { BrandsSection } from "@/components/BrandsSection";

export default function HomePage() {
  return (
    <>
      <section className="hero" aria-label="Fight Gear Market hero">
        <div className="hero__inner">
          <Image
            src="/branding/fgm-logo.png"
            alt="Fight Gear Market"
            width={2172}
            height={724}
            className="hero__logo"
            priority
          />
          <h1>Fight gear for every discipline.</h1>
          <p>
            A marketplace for martial arts equipment and apparel, from striking
            to grappling. Our first collection features Muay Thai gloves,
            shorts, and hand wraps.
          </p>
          <div className="hero__actions">
            <Link href="/catalog" className="btn btn-primary">
              Shop the catalog
            </Link>
            <Link href="/commission" className="btn btn-secondary">
              Open commission demo
            </Link>
          </div>
        </div>
      </section>

      <BrandsSection featured />

      <section className="section">
        <div className="section__head">
          <div>
            <p className="eyebrow">Featured kit</p>
            <h2>Start with these pieces</h2>
          </div>
        </div>
        <FeaturedProducts />
      </section>
    </>
  );
}

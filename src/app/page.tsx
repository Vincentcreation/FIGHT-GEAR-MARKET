import Image from "next/image";
import Link from "next/link";
import { FeaturedProducts } from "@/components/FeaturedProducts";
import { BrandsSection } from "@/components/BrandsSection";
import { DISCIPLINES, catalogHref } from "@/lib/catalog-browse";

export default function HomePage() {
  return (
    <div className="home-page">
      <section className="hero" aria-label="Fight Gear Market hero">
        <Image
          src="/images/demo/hero.webp"
          alt="A fighter preparing for a training session"
          fill
          priority
          sizes="100vw"
          className="hero__image"
        />
        <div className="hero__inner">
          <p className="hero__eyebrow">
            From Thailand. For every round.
          </p>
          <h1>
            Fight gear.
            <br />
            Every discipline.
          </h1>
          <p>
            Gear from Thailand-based suppliers for striking, grappling and
            daily training. Our model: direct shipping from Thailand to North
            America and beyond.
          </p>
          <div className="hero__actions">
            <Link href="/catalog" className="btn btn-primary">
              Shop the catalog
            </Link>
            <Link href="/brands" className="btn btn-hero-secondary">
              Explore brands
            </Link>
          </div>
        </div>
      </section>

      <section
        className="section discipline-section"
        aria-labelledby="discipline-heading"
      >
        <div className="section__head">
          <div>
            <p className="eyebrow">Your training. Your gear.</p>
            <h2 id="discipline-heading">Find your discipline</h2>
          </div>
        </div>
        <div className="discipline-grid">
          {Object.entries(DISCIPLINES).map(([key, discipline]) => (
            <Link
              key={key}
              href={catalogHref({ discipline: key })}
              className="discipline-card"
            >
              <div className="discipline-card__image">
                <Image
                  src={discipline.image}
                  alt=""
                  fill
                  sizes="(max-width: 700px) 90vw, 32vw"
                />
              </div>
              <div className="discipline-card__body">
                <h3>{discipline.label}</h3>
                <p>{discipline.description}</p>
                <span>Explore {discipline.label.toLowerCase()}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section__head">
          <div>
            <p className="eyebrow">Build your training kit</p>
            <h2>Gear for your next session</h2>
          </div>
          <Link href="/catalog" className="section-link">
            Browse all gear
          </Link>
        </div>
        <FeaturedProducts />
      </section>

      <BrandsSection featured />
      <section className="store-principles" aria-label="Shopping on FGM">
        <div>
          <h3>Choose your discipline</h3>
          <p>Explore striking, grappling and training essentials.</p>
        </div>
        <div>
          <h3>Find your fit</h3>
          <p>
            Compare sizes, weights and available variants before adding to your
            bag.
          </p>
        </div>
        <div>
          <h3>Direct from Thailand</h3>
          <p>
            Our launch model ships from each supplier in Thailand, with
            delivery details confirmed for each destination.
          </p>
        </div>
      </section>
      <section className="supplier-invitation">
        <div>
          <p className="eyebrow">For Thailand-based martial arts brands</p>
          <h2>
            Your brand.
            <br />
            Our next chapter.
          </h2>
          <p>
            Based in Thailand and able to ship from Thailand? Introduce your
            brand and help shape our first collection for fighters in North
            America and beyond.
          </p>
        </div>
        <Link href="/sell" className="btn btn-primary">
          Become a supplier
        </Link>
      </section>
    </div>
  );
}

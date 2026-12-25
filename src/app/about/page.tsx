import Image from "next/image";
import Link from "next/link";

export default function AboutPage() {
  return (
    <div className="information-page">
      <header className="page-intro">
        <p className="eyebrow">Fight Gear Market</p>
        <h1>Built around the way you train.</h1>
        <p>
          FGM is being built for the people who show up for another round,
          another drill and another session on the mats.
        </p>
      </header>
      <div className="about-image">
        <Image
          src="/images/demo/hero.webp"
          alt="A fighter preparing for training"
          fill
          sizes="(max-width: 800px) 100vw, 900px"
        />
      </div>
      <section className="information-copy">
        <h2>One place. More disciplines.</h2>
        <p>
          The goal is a focused marketplace for martial arts equipment and
          apparel from suppliers based in Thailand: striking essentials,
          grappling gear and everyday training kit, under each
          supplier&apos;s own brand.
        </p>
        <h2>From Thailand to your training.</h2>
        <p>
          Our launch model is direct shipping from Thailand to North America
          and other confirmed destinations. Every supplier will be based in
          Thailand and dispatch its FGM orders from Thailand. A product&apos;s
          country of manufacture is separate and must be confirmed individually.
        </p>
        <h2>Clear delivery information.</h2>
        <p>
          Before live sales, we will confirm dispatch locations, carriers,
          tracking, estimated delivery times, shipping costs and responsibility
          for import charges with each supplier. These details will be shown
          before a live order is placed. Routes and delivery commitments are
          still being prepared.
        </p>
        <h2>A careful first collection.</h2>
        <p>
          We are preparing the first supplier partnerships and confirming
          product information, availability, delivery and after-sales
          arrangements. The current collection is a demonstration of that
          experience, with fictional brands and illustrative imagery.
        </p>
        <h2>For the brands behind the gear.</h2>
        <p>
          Suppliers can introduce their brand, prepare product listings and
          submit them for review. The first partnerships will help establish the
          commercial conditions for a live launch.
        </p>
      </section>
      <div className="action-row">
        <Link href="/catalog" className="btn btn-primary">
          Explore the collection
        </Link>
        <Link href="/sell" className="btn btn-secondary">
          Bring your brand to FGM
        </Link>
      </div>
    </div>
  );
}

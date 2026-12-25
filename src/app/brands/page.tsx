import { BrandsSection } from "@/components/BrandsSection";

export default function BrandsPage() {
  return (
    <>
      <header className="page-intro">
        <p className="eyebrow">Fight Gear Market</p>
        <h1>Brands for every discipline</h1>
        <p>
          Discover martial arts equipment and apparel from the brands on our
          marketplace.
        </p>
      </header>
      <BrandsSection />
    </>
  );
}
